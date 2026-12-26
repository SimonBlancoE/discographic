/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CollectionRelease } from '../shared/contracts/release.js';
import { messages } from '../shared/i18n.js';
import CollectionTable from '../src/components/CollectionTable';
import StarRating from '../src/components/StarRating';
import { useDocumentTitle } from '../src/hooks/useDocumentTitle';

vi.mock('../src/lib/I18nContext', () => ({
  useI18n: () => ({
    t: (key: string, values?: Record<string, string | number>) => (
      values ? `${key}:${JSON.stringify(values)}` : key
    ),
  }),
}));

// jsdom replaces the global URL class, so resolve repository files from a plain path.
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function render(node: React.ReactNode) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async () => {
    root?.render(node);
  });

  return container;
}

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  container?.remove();
  container = null;
});

function TitleProbe({ title }: { title?: string | null }) {
  useDocumentTitle(title);
  return null;
}

const release = {
  id: 1,
  instance_id: 10,
  artist: 'Artist',
  title: 'Album',
  year: 1999,
  genres: [],
  styles: [],
  formats: [],
  labels: [],
  rating: 2,
  notes_text: '',
  cover_url: null,
  marketplace_status: 'pending',
  estimated_value: null,
} as unknown as CollectionRelease;

describe('StarRating accessibility', () => {
  it('exposes a labelled group and a pressed state with a value label per star', async () => {
    const rendered = await render(<StarRating value={3} onChange={() => {}} />);
    const group = rendered.querySelector('[role="group"]');
    const stars = Array.from(rendered.querySelectorAll('button[aria-pressed]'));
    expect(rendered.querySelector('button[aria-label="collection.clearRating"]')).not.toBeNull();

    expect(group?.getAttribute('aria-label')).toBe('collection.rating');
    expect(stars).toHaveLength(5);
    expect(stars.map((star) => star.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true', 'false', 'false']);
    expect(stars[3].getAttribute('aria-label')).toBe('collection.ratingValue:{"value":4}');
  });

  it('uses a readable color for empty stars', async () => {
    const rendered = await render(<StarRating value={0} />);

    expect(rendered.innerHTML).not.toContain('text-slate-600');
    expect(rendered.querySelector('button span')?.className).toContain('text-slate-500');
  });
});

describe('CollectionTable sort semantics', () => {
  it('marks only the active sortable header with aria-sort and hides the arrow glyph', async () => {
    const rendered = await render(
      <MemoryRouter>
        <CollectionTable
          releases={[release]}
          sortBy="year"
          sortOrder="desc"
          onSort={() => {}}
          onUpdate={async () => true}
          visibleColumns={['cover', 'artist', 'title', 'year']}
        />
      </MemoryRouter>,
    );
    const headers = Array.from(rendered.querySelectorAll('th'));
    const sorted = headers.filter((header) => header.hasAttribute('aria-sort'));

    expect(sorted).toHaveLength(1);
    expect(sorted[0].textContent).toContain('collection.year');
    expect(sorted[0].getAttribute('aria-sort')).toBe('descending');
    expect(sorted[0].querySelector('[aria-hidden="true"]')?.textContent).toBe('↓');
  });

  it('reports ascending order for the active column', async () => {
    const rendered = await render(
      <MemoryRouter>
        <CollectionTable
          releases={[]}
          sortBy="artist"
          sortOrder="asc"
          onSort={() => {}}
          onUpdate={async () => true}
          visibleColumns={['artist', 'title']}
        />
      </MemoryRouter>,
    );

    expect(rendered.querySelector('th[aria-sort]')?.getAttribute('aria-sort')).toBe('ascending');
  });
});

describe('useDocumentTitle', () => {
  it('suffixes the page title with the app name and falls back to the app name', async () => {
    await render(<TitleProbe title="Colección" />);
    expect(document.title).toBe('Colección · Discographic');

    await act(async () => {
      root?.render(<TitleProbe title={null} />);
    });
    expect(document.title).toBe('Discographic');
  });
});

describe('i18n for new form hints', () => {
  it('defines the admin username placeholder in both locales', () => {
    expect(messages.es['settings.newUserPlaceholder']).toBeTruthy();
    expect(messages.en['settings.newUserPlaceholder']).toBeTruthy();
  });
});

describe('index.html and global styles', () => {
  const html = readRepoFile('index.html');
  const css = readRepoFile('src/index.css');

  it('declares the SVG favicon, theme color and description', () => {
    expect(html).toContain('href="/favicon.svg"');
    expect(html).not.toContain('favicon.ico');
    expect(html).toMatch(/<meta name="theme-color" content="#0c0c0b"/);
    expect(html).toMatch(/<meta name="description" content="[^"]+"/);
    expect(html).not.toContain('bg-dark-bg');
  });

  it('preloads both original typefaces locally and ships their licenses without an external stylesheet', () => {
    const faces = readRepoFile('src/fonts.css');
    for (const font of ['outfit', 'space-grotesk']) {
      expect(html).toContain(`rel="preload" href="/fonts/${font}-latin.woff2" as="font" type="font/woff2" crossorigin`);
      expect(faces).toContain(`/fonts/${font}-latin.woff2`);
      expect(readRepoFile(`public/fonts/${font}-LICENSE.txt`)).toContain('SIL Open Font License');
    }
    for (const [, url] of faces.matchAll(/url\(([^)]+)\)/g)) {
      expect(readRepoFile(`public${url}`).slice(0, 4)).toBe('wOF2');
    }
    expect(html + css + faces).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/);
    expect(css).toContain("@import './fonts.css';");
    expect(css.trimStart().startsWith("@import 'tailwindcss';")).toBe(true);
  });

  it('keeps a visible keyboard focus ring on field inputs', () => {
    expect(css).toMatch(/\.field-input:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--brand\)/);
  });

  it('ships a standalone SVG favicon', () => {
    const svg = readRepoFile('public/favicon.svg');

    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('#d1a45a');
  });
});
