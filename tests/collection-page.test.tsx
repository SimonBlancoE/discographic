/** @vitest-environment jsdom */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Collection from '../src/pages/Collection';
import PrintCatalog from '../src/pages/PrintCatalog';
import type { CollectionPageResponse } from '../src/lib/types';
import type { CollectionRelease } from '../shared/contracts/release.js';

const authState = vi.hoisted(() => ({
  accountUnavailable: false,
  discogsConfigured: true,
  currency: 'EUR',
  setCurrencyPreference: vi.fn(),
}));

const getCollection = vi.hoisted(() => vi.fn());
const getPreference = vi.hoisted(() => vi.fn());
const setPreference = vi.hoisted(() => vi.fn());
const updateRelease = vi.hoisted(() => vi.fn());

vi.mock('../src/lib/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('../src/lib/I18nContext', () => ({
  useI18n: () => ({
    t: (key: string, values?: Record<string, string | number>) => {
      if (key === 'collection.results') {
        return `${values?.count ?? 0} results`;
      }
      if (key === 'collection.activeFilters') {
        return `${values?.count ?? 0} filters`;
      }
      if (key === 'collection.page') {
        return `Page ${values?.page ?? 1} of ${values?.total ?? 1}`;
      }
      return key;
    },
  }),
}));

vi.mock('../src/lib/ToastContext', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock('../src/lib/api', () => ({
  api: {
    getCollection,
    getPreference,
    setPreference,
    updateRelease,
  },
}));

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((innerResolve, innerReject) => {
    resolve = innerResolve;
    reject = innerReject;
  });
  return { promise, resolve, reject };
}

function createRelease(overrides: Partial<CollectionRelease>): CollectionRelease {
  return {
    id: overrides.id ?? 1,
    user_id: 1,
    release_id: overrides.release_id ?? overrides.id ?? 1,
    instance_id: overrides.instance_id ?? overrides.id ?? 1,
    title: overrides.title ?? 'Test Release',
    artist: overrides.artist ?? 'Test Artist',
    year: overrides.year ?? 2026,
    genres: [],
    styles: [],
    formats: [],
    labels: [],
    country: null,
    cover_url: null,
    rating: 0,
    notes: [],
    notes_text: '',
    media_condition: null,
    sleeve_condition: null,
    date_added: null,
    estimated_value: null,
    marketplace_status: 'pending',
    listing_status: null,
    listing_price: null,
    listing_currency: null,
    listing_price_eur: null,
    folder_id: 0,
    master_id: null,
    community_have: null,
    community_want: null,
    community_rating: null,
    community_rating_count: null,
    num_for_sale: null,
    synced_at: null,
    display_currency: overrides.display_currency ?? null,
    ...overrides,
  };
}

function createCollectionResponse(
  title: string,
  page: number,
  displayCurrency: CollectionPageResponse['displayCurrency'],
): CollectionPageResponse {
  return {
    releases: [createRelease({ id: page, title, display_currency: displayCurrency })],
    displayCurrency,
    pagination: {
      page,
      limit: 20,
      total: 1,
      totalPages: 1,
    },
    filters: {
      genres: [],
      styles: [],
      decades: [],
      formats: [],
      labels: [],
    },
  };
}

function typeSearch(input: HTMLInputElement, text: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function renderCollection(path = '/collection', page = <Collection />) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async () => {
    root?.render(
      <MemoryRouter initialEntries={[path]}>
        {page}
      </MemoryRouter>,
    );
    await Promise.resolve();
  });

  return container;
}

function getCurrencySelect(rendered: HTMLDivElement): HTMLSelectElement {
  const select = rendered.querySelector('select') as HTMLSelectElement | null;

  if (!select) {
    throw new Error('Missing collection currency select');
  }

  return select;
}

async function changeCurrency(rendered: HTMLDivElement, value: string) {
  const select = getCurrencySelect(rendered);
  select.value = value;

  await act(async () => {
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('Collection page', () => {
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    authState.accountUnavailable = false;
    authState.discogsConfigured = true;
    authState.currency = 'EUR';
    authState.setCurrencyPreference.mockReset();
    authState.setCurrencyPreference.mockResolvedValue('EUR');
    getCollection.mockReset();
    getPreference.mockReset();
    setPreference.mockReset();
    updateRelease.mockReset();
    getPreference.mockResolvedValue({ value: null });
    setPreference.mockResolvedValue({ ok: true });
  });

  afterEach(async () => {
    await act(async () => {
      root?.unmount();
    });
    root = null;
    container?.remove();
    container = null;
    vi.unstubAllGlobals();
  });

  it('does not print a partial or changing catalog and retries from the first page', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    function BackLink() {
      return <output>{useLocation().search}</output>;
    }
    const first = {
      releases: Array.from({ length: 100 }, (_, index) => createRelease({ id: index + 1 })),
      pagination: { page: 1, totalPages: 2, total: 101, limit: 100 },
    };
    const last = {
      releases: [createRelease({ id: 101 })],
      pagination: { ...first.pagination, page: 2 },
    };
    getCollection.mockResolvedValueOnce(first).mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(first).mockResolvedValueOnce({ ...last, releases: [first.releases[99]] })
      .mockResolvedValueOnce(first).mockResolvedValueOnce(last);
    const rendered = await renderCollection('/collection/print?rating=0&sortBy=year&sortOrder=desc',
      <Routes>
        <Route path="/collection/print" element={<PrintCatalog />} />
        <Route path="/collection" Component={BackLink} />
      </Routes>);
    for (const message of ['offline', 'collection.catalogChanged']) {
      expect(rendered.querySelector('[role="alert"]')?.textContent).toBe(message);
      expect(rendered.querySelector('h2')).toBeNull();
      await act(async () => rendered.querySelector('button')?.click());
    }
    expect(getCollection.mock.calls.map(([params]) => params.page)).toEqual([1, 2, 1, 2, 1, 2]);
    expect(rendered.querySelectorAll('h2')).toHaveLength(101);
    expect(rendered.querySelector('img')).toBeNull();
    expect(print).not.toHaveBeenCalled();
    const back = Array.from(rendered.querySelectorAll('button')).find(b => b.textContent === 'collection.backToCollection');
    await act(async () => back?.click());
    expect(rendered.querySelector('output')?.textContent).toBe('?rating=0&sort=year&order=desc');
  });

  it('shows a retryable error instead of the empty-collection state when loading fails', async () => {
    getCollection
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(createCollectionResponse('Recovered collection', 1, 'EUR'));

    const rendered = await renderCollection();
    await act(async () => {
      await Promise.resolve();
    });

    const alert = rendered.querySelector('[role="alert"]');
    expect(alert?.textContent ?? '').toContain('collection.loadError');
    expect(rendered.textContent ?? '').not.toContain('collection.emptyTitle');

    const retry = Array.from(alert?.querySelectorAll('button') ?? []).find((button) => button.textContent === 'app.errorRetry');
    await act(async () => {
      retry?.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getCollection).toHaveBeenCalledTimes(2);
    expect(rendered.textContent ?? '').toContain('Recovered collection');
    expect(rendered.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps current results visible while a later page loads and scrolls back to the results', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const firstPage = { ...createCollectionResponse('First page record', 1, 'EUR'), pagination: { page: 1, limit: 20, total: 40, totalPages: 2 } };
    const secondLoad = createDeferred<CollectionPageResponse>();
    getCollection.mockResolvedValueOnce(firstPage).mockReturnValueOnce(secondLoad.promise);

    const rendered = await renderCollection();
    await act(async () => {
      await Promise.resolve();
    });

    const next = Array.from(rendered.querySelectorAll('button')).find((button) => button.textContent?.includes('collection.next'));
    await act(async () => {
      next?.click();
      await Promise.resolve();
    });

    // While page 2 loads, page 1 stays on screen (no table skeleton) and the region is marked busy.
    expect(rendered.textContent ?? '').toContain('First page record');
    expect(rendered.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);

    await act(async () => {
      secondLoad.resolve({ ...createCollectionResponse('Second page record', 2, 'EUR'), pagination: { page: 2, limit: 20, total: 40, totalPages: 2 } });
      await secondLoad.promise;
    });

    expect(rendered.textContent ?? '').toContain('Second page record');
    expect(rendered.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('keeps stale collection loads from replacing the latest response', async () => {
    const usdLoad = createDeferred<CollectionPageResponse>();
    const gbpLoad = createDeferred<CollectionPageResponse>();

    getCollection
      .mockResolvedValueOnce(createCollectionResponse('Initial collection', 1, 'EUR'))
      .mockReturnValueOnce(usdLoad.promise)
      .mockReturnValueOnce(gbpLoad.promise);

    const rendered = await renderCollection();

    await act(async () => {
      await Promise.resolve();
    });

    await changeCurrency(rendered, 'USD');
    await changeCurrency(rendered, 'GBP');

    await act(async () => {
      gbpLoad.resolve(createCollectionResponse('Newest GBP collection', 2, 'GBP'));
      await gbpLoad.promise;
    });

    expect(rendered.textContent ?? '').toContain('Newest GBP collection');

    await act(async () => {
      usdLoad.resolve(createCollectionResponse('Stale USD collection', 3, 'USD'));
      await usdLoad.promise;
    });

    const text = rendered.textContent ?? '';
    expect(text).toContain('Newest GBP collection');
    expect(text).not.toContain('Stale USD collection');
    expect(text).toContain('Page 2 of 1');
  });

  it('uses the URL once per change, preserves facets and jumps directly into a 12,037-copy collection', async () => {
    const first = createCollectionResponse('Rating results', 14, 'EUR');
    first.pagination = { page: 14, total: 12_037, totalPages: 241, limit: 50 };
    first.filters.labels = Array.from({ length: 3_200 }, (_, index) => 'Label ' + index);
    const last = { ...first, filters: undefined, pagination: { ...first.pagination, page: 241 } };
    getCollection.mockResolvedValueOnce(first).mockResolvedValueOnce(last).mockResolvedValueOnce(first);
    const rendered = await renderCollection('/collection?rating=0&sort=community_have&order=desc&page=14&limit=50');
    expect(getCollection).toHaveBeenCalledTimes(1);
    expect(getCollection.mock.calls[0][0]).toEqual({
      page: 14, limit: 50, currency: 'EUR', rating: '0', sortBy: 'community_have', sortOrder: 'desc',
    });
    const page = rendered.querySelector<HTMLInputElement>('input[name="page"]')!;
    page.value = '999';
    await act(async () => { page.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(getCollection).toHaveBeenCalledTimes(2);
    expect(getCollection.mock.calls[1][0]).toMatchObject({ page: 241, limit: 50, facets: 0, rating: '0' });
    expect(rendered.textContent).toContain('Page 241 of 241');
    const toggle = rendered.querySelector<HTMLButtonElement>('[aria-controls="collection-filters"]')!;
    await act(async () => { toggle.click(); });
    expect(rendered.querySelectorAll('datalist option').length).toBe(60);
    const input = rendered.querySelector<HTMLInputElement>('input[list]')!;
    await act(async () => { typeSearch(input, 'Label 3199'); });
    expect(getCollection).toHaveBeenCalledTimes(3);
    expect(getCollection.mock.calls[2][0]).toMatchObject({ page: 1, facets: 0, label: 'Label 3199', rating: '0' });
    const print = rendered.querySelector<HTMLAnchorElement>('a[href^="/collection/print"]')!;
    expect(print.search).toContain('rating=0');
    expect(print.search).toContain('sortBy=community_have');
  });

  it('accepts a unique name without diacritics and does not guess between similar artists', async () => {
    const first = createCollectionResponse('Personal copy', 1, 'EUR');
    first.filters.artists = [...Array.from({ length: 700 }, (_, i) => 'Artist ' + i), 'Björk', 'Ángel', 'Àngel'];
    getCollection.mockResolvedValue(first);
    const rendered = await renderCollection();
    await act(async () => { rendered.querySelector<HTMLButtonElement>('[aria-controls="collection-filters"]')!.click(); });
    const input = rendered.querySelector<HTMLInputElement>('input[name="artist"]')!;
    const enter = () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await act(async () => { typeSearch(input, 'angel'); });
    expect(rendered.querySelectorAll('datalist option').length).toBe(2);
    await act(async () => { enter(); });
    expect(getCollection).toHaveBeenCalledTimes(1);
    await act(async () => { typeSearch(input, 'BJORK'); });
    await act(async () => { enter(); });
    expect(getCollection.mock.calls[1][0]).toMatchObject({ artist: 'Björk' });
    expect(input.value).toBe('Björk');
  });

  it('debounces a search, retains a newly applied filter and aborts the previous request', async () => {
    vi.useFakeTimers();
    try {
      const first = createCollectionResponse('Search results', 1, 'EUR');
      first.filters.genres = ['Jazz'];
      getCollection.mockResolvedValue(first);
      const rendered = await renderCollection();
      const search = rendered.querySelector<HTMLInputElement>('input[type=search]')!;
      await act(async () => { typeSearch(search, 'angela verano'); });
      await act(async () => { rendered.querySelector<HTMLButtonElement>('[aria-controls="collection-filters"]')!.click(); });
      const genre = rendered.querySelector<HTMLSelectElement>('#collection-filters select[name="genre"]')!;
      await act(async () => { genre.value = 'Jazz'; genre.dispatchEvent(new Event('change', { bubbles: true })); });
      expect(getCollection).toHaveBeenCalledTimes(2);
      await act(async () => { await vi.advanceTimersByTimeAsync(310); });
      expect(getCollection).toHaveBeenCalledTimes(3);
      expect(getCollection.mock.calls[1][1].aborted).toBe(true);
      expect(getCollection.mock.calls[2][0]).toMatchObject({ search: 'angela verano', genre: 'Jazz' });
      await act(async () => { search.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' })); });
      expect(getCollection.mock.calls[3][0]).not.toHaveProperty('search');
      expect(getCollection.mock.calls[3][0]).toMatchObject({ genre: 'Jazz' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears a rating from the grid, locks while saving and refills the filtered page after confirmation', async () => {
    const first = createCollectionResponse('Rated copy', 1, 'EUR');
    first.releases[0].rating = 4;
    const saved = createDeferred<CollectionRelease>();
    updateRelease.mockReturnValueOnce(saved.promise);
    getCollection.mockResolvedValueOnce(first).mockResolvedValueOnce(createCollectionResponse('Another copy', 1, 'EUR'));
    const rendered = await renderCollection('/collection?rating=4');
    const clear = rendered.querySelector<HTMLButtonElement>('article [aria-label="collection.clearRating"]')!;
    expect(clear.closest('a')).toBeNull();
    await act(async () => { clear.click(); });
    expect(clear.disabled).toBe(true);
    expect(updateRelease).toHaveBeenCalledWith(1, { rating: 0 });
    expect(getCollection).toHaveBeenCalledTimes(1);
    await act(async () => { saved.resolve({ ...first.releases[0], rating: 0 }); await saved.promise; });
    expect(getCollection).toHaveBeenCalledTimes(2);
    expect(rendered.textContent).toContain('Another copy');
  });

  it('keeps multiline table notes editable on failure and retries them only once', async () => {
    const row = createCollectionResponse('First pressing', 1, 'EUR');
    row.releases[0].notes_text = 'Kept';
    getCollection.mockResolvedValue(row);
    getPreference.mockImplementation(async key => ({ value: key === 'collection_view_mode' ? 'table' : null }));
    const saved = createDeferred<CollectionRelease>();
    updateRelease.mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(saved.promise);
    const rendered = await renderCollection();
    const notes = rendered.querySelector('textarea')!;
    const draft = 'Keep\ninner sleeve';
    await act(async () => { notes.focus(); notes.blur(); });
    expect(updateRelease).not.toHaveBeenCalled();
    await act(async () => {
      notes.focus();
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(notes, draft);
      notes.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { notes.blur(); });
    expect(updateRelease).toHaveBeenCalledWith(1, { notes: draft });
    expect(notes.value).toBe(draft);
    expect(notes.getAttribute('aria-invalid')).toBe('true');
    const retry = rendered.querySelector<HTMLButtonElement>('td button[type="button"]:not([aria-label])')!;
    expect(retry.textContent).toBe('app.errorRetry');
    await act(async () => { notes.focus(); notes.blur(); retry.click(); });
    expect(notes.readOnly).toBe(true);
    expect(updateRelease).toHaveBeenCalledTimes(2);
    expect(updateRelease).toHaveBeenLastCalledWith(1, { notes: draft });
    await act(async () => { saved.resolve({ ...row.releases[0], notes_text: draft }); await saved.promise; });
    expect(notes.value).toBe(draft);
    expect(notes.readOnly).toBe(false);
    expect(rendered.textContent).not.toContain('release.notesRetry');
    await act(async () => { notes.focus(); notes.blur(); });
    expect(updateRelease).toHaveBeenCalledTimes(2);
  });

  it('restores a rejected rating without loading remote detail or losing another edit', async () => {
    const first = createCollectionResponse('Two copies', 1, 'EUR');
    first.releases.push(createRelease({ id: 2, rating: 1 }));
    getCollection.mockResolvedValue(first);
    updateRelease.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(createRelease({ id: 2, rating: 5 }));
    const rendered = await renderCollection();
    const stars = rendered.querySelectorAll<HTMLButtonElement>('article button[aria-pressed]');
    await act(async () => { stars[4].click(); stars[9].click(); });
    expect(stars[4].getAttribute('aria-pressed')).toBe('false');
    expect(stars[9].getAttribute('aria-pressed')).toBe('true');
    expect(getCollection).toHaveBeenCalledTimes(1);
  });
});
