/** @vitest-environment jsdom */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Dashboard from '../src/pages/Dashboard';
import type { DashboardStats } from '../shared/contracts/dashboardStats.js';

const authState = vi.hoisted(() => ({
  accountUnavailable: false,
  discogsConfigured: true,
  currency: 'EUR',
}));

const dashboardStatsState = vi.hoisted(() => ({
  stats: null as DashboardStats | null,
  loading: false,
  error: null as Error | null,
  refresh: vi.fn(),
}));

const getCommunityStatus = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/api', () => ({ api: { getCommunityStatus } }));
const toastError = vi.hoisted(() => vi.fn());

const messages = {
  'dashboard.radarTitle': 'Wantlist',
  'dashboard.radarBody': 'Check the current pulse of your Wantlist without moving the full workflow into the Dashboard.',
  'dashboard.radarOpen': 'Open Wantlist',
  'dashboard.radar.totalWanted': 'Wanted',
  'dashboard.radar.activeOpportunities': 'Active',
  'dashboard.radar.belowTarget': 'High priority',
  'dashboard.radar.alreadyOwned': 'Already owned',
} satisfies Record<string, string>;

vi.mock('../src/lib/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('../src/lib/DashboardStatsContext', () => ({
  useDashboardStats: () => dashboardStatsState,
}));

vi.mock('../src/lib/I18nContext', () => ({
  useI18n: () => ({
    locale: 'en',
    t: (key: string) => messages[key as keyof typeof messages] ?? key,
  }),
}));

vi.mock('../src/lib/ToastContext', () => ({
  useToast: () => ({
    error: toastError,
  }),
}));

vi.mock('../src/lib/achievements', () => ({
  buildAchievements: () => [],
}));

vi.mock('../src/components/ConfettiBurst', () => ({
  default: () => null,
}));

vi.mock('../src/components/AchievementsPanel', () => ({
  default: () => <div>Achievements</div>,
}));

vi.mock('../src/components/LoadingSkeletons', () => ({
  DashboardSkeleton: () => <div>Loading</div>,
}));

vi.mock('../src/components/RandomReleaseCard', () => ({
  default: () => <div>Random release</div>,
}));

vi.mock('../src/components/SyncButton', () => ({
  default: () => <button type="button">Sync</button>,
}));

vi.mock('../src/components/charts/StylesChart', () => ({
  default: () => <div>Styles chart</div>,
}));

vi.mock('../src/components/charts/DecadeChart', () => ({
  default: () => <div>Decades chart</div>,
}));

vi.mock('../src/components/charts/FormatChart', () => ({
  default: () => <div>Formats chart</div>,
}));

vi.mock('../src/components/charts/GenreChart', () => ({
  default: () => <div>Genres chart</div>,
}));

vi.mock('../src/components/charts/GrowthChart', () => ({
  default: () => <div>Growth chart</div>,
}));

vi.mock('../src/components/charts/LabelChart', () => ({
  default: () => <div>Labels chart</div>,
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function renderDashboard() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async () => {
    root?.render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>,
    );
    await Promise.resolve();
    await Promise.resolve();
  });

  return container;
}

function requireElement<T extends Element>(element: T | null | undefined, description: string) {
  if (!element) {
    throw new Error(`Expected ${description} to exist`);
  }

  return element;
}

describe('Dashboard page', () => {
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    getCommunityStatus.mockReset();
    authState.accountUnavailable = false;
    authState.discogsConfigured = true;
    authState.currency = 'EUR';
    dashboardStatsState.loading = false;
    dashboardStatsState.error = null;
    dashboardStatsState.refresh.mockReset();
    dashboardStatsState.stats = {
      totals: {
        total_records: 20,
        total_value: 90,
        rated_records: 4,
        notes_records: 5,
        priced_records: 6,
        value_pending_records: 1,
        value_failed_records: 0,
        value_unavailable_records: 2,
      },
      recentCoverIds: [],
      ratings: [16, 0, 0, 0, 1, 3],
      genres: [{ name: 'Techno', count: 8 }],
      decades: [{ name: '1990s', count: 7 }],
      formats: [{ name: 'Vinyl', count: 20 }],
      labels: [{ name: 'Warp', count: 3 }],
      styles: [{ name: 'Dub Techno', count: 4 }],
      growth: [{ month: '2026-04', count: 2 }],
      topValue: [],
      artists: [{ artist: 'Basic Channel', count: 2 }],
      conditions: [],
      folders: [],
      community: { covered: 0, pending: 0, mostWanted: [], rarest: [], hotRatio: [] },
      collectionValue: { currency: null, history: [] },
      radar: {
        totalWanted: 4,
        activeOpportunities: 2,
        belowTarget: 1,
        alreadyOwned: 1,
      },
      lastSync: {
        started_at: '2026-05-10T00:00:00Z',
        finished_at: '2026-05-10T00:01:00Z',
        records_synced: 20,
        status: 'completed',
      },
      displayCurrency: 'EUR',
    };
    toastError.mockReset();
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

  it('shows a retryable error instead of "no statistics" when the dashboard fails to load', async () => {
    dashboardStatsState.stats = null;
    dashboardStatsState.error = new Error('offline');

    const rendered = await renderDashboard();
    const alert = requireElement(rendered.querySelector('[role="alert"]'), 'load error panel');
    expect(alert.textContent).toContain('dashboard.loadError');
    expect(rendered.textContent).not.toContain('dashboard.noStats');

    const retry = requireElement(
      Array.from(alert.querySelectorAll('button')).find((button) => button.textContent === 'app.errorRetry'),
      'retry button',
    );
    await act(async () => {
      retry.click();
    });
    expect(dashboardStatsState.refresh).toHaveBeenCalledTimes(1);
  });

  it('loads the chart grid separately from the first paint', async () => {
    const rendered = await renderDashboard();
    // The greeting and stat cards render immediately; charts arrive from their own lazy chunk.
    expect(rendered.querySelector('#welcome-title')).not.toBeNull();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await vi.waitFor(() => expect(rendered.textContent).toContain('Genres chart'));
    expect(rendered.textContent).toContain('Growth chart');
  });

  it('guides a first sync with no misleading statistics or empty charts', async () => {
    dashboardStatsState.stats!.totals.total_records = 0;
    dashboardStatsState.stats!.lastSync = null;
    const rendered = await renderDashboard();
    expect(rendered.querySelector('#welcome-title')?.textContent).toBe('dashboard.firstSyncTitle');
    expect(rendered.textContent).toContain('Sync');
    expect(rendered.querySelector('a[href="/radar"]')).not.toBeNull();
    expect(rendered.querySelector('.stat-card')).toBeNull();
    expect(rendered.querySelector('#ratings-title')).toBeNull();
    expect(rendered.textContent).not.toContain('dashboard.ratingsDone');
  });

  it('offers community refresh again when the next sync adds copies', async () => {
    const stats = dashboardStatsState.stats!;
    stats.community.pending = 1;
    const status = { status: 'completed', running: false, current: 1, total: 1, pending: 0 };
    getCommunityStatus.mockResolvedValueOnce(status).mockResolvedValueOnce({ ...status, pending: 2 });
    const rendered = await renderDashboard();
    expect(dashboardStatsState.refresh).toHaveBeenCalledTimes(1);
    for (const pending of [0, 2]) {
      stats.community.pending = pending;
      await act(async () => root?.render(<MemoryRouter><Dashboard /></MemoryRouter>));
    }
    expect(rendered.textContent).toContain('community.start');
    expect(getCommunityStatus).toHaveBeenCalledTimes(2);
    expect(dashboardStatsState.refresh).toHaveBeenCalledTimes(1);
  });

  it('links each personal rating to its copies, excluding unrated records from the average', async () => {
    dashboardStatsState.stats!.recentCoverIds = [14, 33, 6];
    const rendered = await renderDashboard();
    const group = requireElement(rendered.querySelector('a[href="/collection?rating=5"]'), 'Five stars');
    expect(group.textContent).toContain('3');
    expect(group.closest('section')?.textContent).toContain('4.75');
    expect(rendered.querySelector('a[href="/collection?rating=0"]')?.textContent).toContain('16');
    expect(rendered.querySelector('a.stat-card[href="/collection?artist=Basic+Channel"]')).not.toBeNull();
    expect(rendered.querySelector('a.stat-card[href="/collection?genre=Techno"]')).not.toBeNull();
    expect(rendered.querySelector('a.stat-card[href="/collection?sort=estimated_value&order=desc"]')).not.toBeNull();
    expect(rendered.querySelector('a.stat-card[href="/collection?sort=date_added&order=desc"]')).not.toBeNull();
    expect(rendered.querySelector('a:not(.stat-card)[href="/collection?artist=Basic+Channel"]')).not.toBeNull();
    expect(rendered.querySelector('img[src="/api/media/cover/14?variant=wall"]')).not.toBeNull();
  });

  it('distinguishes a missing or incomplete sync from a successful refresh', async () => {
    dashboardStatsState.stats!.lastSync!.status = 'failed';
    dashboardStatsState.stats!.ratings = [20, 0, 0, 0, 0, 0];
    const rendered = await renderDashboard();
    expect(rendered.textContent).toContain('dashboard.syncInterrupted');
    expect(rendered.textContent).toContain('dashboard.firstRating');
    expect(rendered.textContent).not.toContain('NaN');
  });

  it('shows a compact Wantlist summary with a link to the Wantlist page', async () => {
    const rendered = await renderDashboard();
    const radarLink = requireElement(rendered.querySelector('a[href="/radar"]'), 'Radar link');
    const radarSection = requireElement(radarLink.closest('section'), 'Radar summary section');
    const text = radarSection.textContent ?? '';

    expect(radarLink.textContent).toBe(messages['dashboard.radarOpen']);
    expect(text).toContain(messages['dashboard.radarTitle']);
    expect(text).toContain(messages['dashboard.radar.totalWanted']);
    expect(text).toContain(messages['dashboard.radar.activeOpportunities']);
    expect(text).toContain(messages['dashboard.radar.belowTarget']);
    expect(text).toContain(messages['dashboard.radar.alreadyOwned']);
    expect(radarSection.querySelector('a[href="/radar?filter=high_priority"]')?.textContent).toContain('1');
    expect(radarSection.querySelector('a[href="/radar?filter=in_collection"]')?.textContent).toContain('1');
    expect(radarSection.querySelector('a[href="/radar?filter=everything"]')?.textContent).toContain('4');
    expect(text).toContain('4');
    expect(text).toContain('2');
    expect(text).toContain('1');
  });
});
