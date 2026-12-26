/** @vitest-environment jsdom */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SyncButton from '../src/components/SyncButton';
import { normalizeSyncStatus } from '../shared/contracts/syncStatus.js';
import { api } from '../src/lib/api';

const toastSuccess = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());
const translate = vi.hoisted(() => (key: string, vars?: Record<string, string | number>) => {
  if (key === 'sync.statusError') {
    return `Sync status unavailable: ${vars?.error}`;
  }

  if (key === 'sync.retryStatus') {
    return 'Retry status';
  }

  if (key === 'client.networkError') {
    return 'Network error';
  }

  return key;
});
const i18n = vi.hoisted(() => ({
  locale: 'en',
  t: translate,
}));
const toast = vi.hoisted(() => ({
  success: toastSuccess,
  error: toastError,
}));

vi.mock('../src/lib/api', () => ({
  api: {
    getSyncStatus: vi.fn(),
    startSync: vi.fn(),
    enrichValues: vi.fn(),
    stopEnrich: vi.fn(),
  },
}));

vi.mock('../src/lib/I18nContext', () => ({
  useI18n: () => i18n,
}));

vi.mock('../src/lib/ToastContext', () => ({
  useToast: () => toast,
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function renderSyncButton(onSyncComplete?: () => void) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);

  await act(async () => {
    root?.render(<SyncButton onSyncComplete={onSyncComplete} />);
    await Promise.resolve();
    await Promise.resolve();
  });

  return container;
}

function textContent() {
  return container?.textContent || '';
}

function requireButton(label: string) {
  const button = Array.from(container?.querySelectorAll('button') || [])
    .find((candidate) => candidate.textContent === label);

  if (!button) {
    throw new Error(`Expected button "${label}" to exist`);
  }

  return button;
}

describe('SyncButton', () => {
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.mocked(api.getSyncStatus).mockReset();
    vi.mocked(api.startSync).mockReset();
    vi.mocked(api.enrichValues).mockReset();
    vi.mocked(api.stopEnrich).mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  afterEach(async () => {
    await act(async () => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps checking a confirmed start if its first status request fails and prevents a duplicate start', async () => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    vi.mocked(api.getSyncStatus)
      .mockResolvedValueOnce(normalizeSyncStatus())
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce(normalizeSyncStatus({ status: 'completed', message: 'Done' }));
    await renderSyncButton(refresh);
    await act(async () => { requireButton('sync.start').click(); });
    expect(toastError).not.toHaveBeenCalled();
    expect(container?.querySelector('button')?.disabled).toBe(true);
    await act(async () => { container?.querySelector('button')?.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(api.startSync).toHaveBeenCalledTimes(1);
    expect(api.getSyncStatus).toHaveBeenCalledTimes(3);
    expect(toastSuccess).toHaveBeenCalledWith('Done');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(requireButton('sync.start').disabled).toBe(false);
  });

  it('shares one status request across two jobs and follows thumbnail progress', async () => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    const status = normalizeSyncStatus({ status: 'running', phase: 'thumbnails', current: 200, total: 200,
      thumbnails: { status: 'running', current: 2, total: 8 },
      enrichment: { status: 'running', total: 10, current: 1 } });
    vi.mocked(api.getSyncStatus).mockResolvedValue(status);
    await renderSyncButton(refresh);
    expect(container?.querySelector('progress')?.value).toBe(25);
    expect(textContent()).toContain('2 / 8');
    expect(requireButton('sync.stop').disabled).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    expect(api.getSyncStatus).toHaveBeenCalledTimes(3);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('refreshes committed records on a later inventory or artwork failure, without a success notice', async () => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    vi.mocked(api.getSyncStatus)
      .mockResolvedValueOnce(normalizeSyncStatus({ status: 'running', phase: 'inventory' }))
      .mockResolvedValueOnce(normalizeSyncStatus({ status: 'failed', recordsSynced: 531, message: 'Inventory failed' }));
    await renderSyncButton(refresh);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(container?.querySelector('[role="alert"]')?.textContent).toContain('Inventory failed');
    expect(requireButton('sync.start').disabled).toBe(false);
  });

  it('limits automatic retries during a job and resumes observation without reposting', async () => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    vi.mocked(api.getSyncStatus).mockResolvedValueOnce(normalizeSyncStatus({
      enrichment: { status: 'running', current: 0, total: 10 },
    })).mockRejectedValue(new Error('Unavailable'));
    await renderSyncButton(refresh);
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(api.getSyncStatus).toHaveBeenCalledTimes(4);
    expect(textContent()).toContain('Sync status unavailable: Unavailable');
    vi.mocked(api.getSyncStatus).mockResolvedValueOnce(normalizeSyncStatus({
      enrichment: { status: 'completed', message: 'Reviewed' },
    }));
    await act(async () => { requireButton('Retry status').click(); });
    expect(api.enrichValues).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith('Reviewed');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('keeps an initial status-load failure visible and retryable after a failed retry', async () => {
    vi.mocked(api.getSyncStatus)
      .mockRejectedValueOnce(new Error('Initial status failed'))
      .mockRejectedValueOnce(new Error('Retry status failed'));

    await renderSyncButton();

    expect(textContent()).toContain('Sync status unavailable: Initial status failed');
    const retryButton = requireButton('Retry status');

    await act(async () => {
      retryButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(api.getSyncStatus).toHaveBeenCalledTimes(2);
    expect(textContent()).toContain('Sync status unavailable: Retry status failed');
    expect(requireButton('Retry status')).toBeInstanceOf(HTMLButtonElement);
  });
});
