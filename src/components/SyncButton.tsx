import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { getErrorMessage } from '../lib/errors';
import { formatNumber } from '../lib/format';
import { useI18n } from '../lib/I18nContext';
import { useToast } from '../lib/ToastContext';
import type { SyncCompleteHandler } from '../lib/types';
import type { SyncStatusState } from '../../shared/contracts/syncStatus.js';

const POLL_MS = 2000;
const MAX_POLL_ERRORS = 3;
type Action = 'sync' | 'enrich' | 'stop';

function SyncButton({ onSyncComplete, disabled = false }: { onSyncComplete?: SyncCompleteHandler; disabled?: boolean }) {
  const { t } = useI18n();
  const toast = useToast();
  const [status, setStatus] = useState<SyncStatusState | null>(null);
  const [statusError, setStatusError] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [checking, setChecking] = useState(true);
  const [request, setRequest] = useState(0);
  const watching = useRef({ sync: false, enrich: false });
  const onSyncCompleteRef = useRef(onSyncComplete);

  useEffect(() => {
    onSyncCompleteRef.current = onSyncComplete;
  }, [onSyncComplete]);

  // Both jobs share one status endpoint. A missed poll after an accepted
  // command should retry the read, never repeat the write.
  useEffect(() => {
    if (action) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;

    async function poll() {
      let next: SyncStatusState;
      try {
        next = await api.getSyncStatus(controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        if ((watching.current.sync || watching.current.enrich) && ++failures < MAX_POLL_ERRORS) {
          timer = setTimeout(poll, POLL_MS);
          return;
        }
        setStatusError(t('sync.statusError', { error: getErrorMessage(error, t('client.networkError')) }));
        setChecking(false);
        return;
      }
      if (controller.signal.aborted) return;
      failures = 0;
      setChecking(false);
      setStatusError('');
      setStatus(next);

      const sync = next.isRunning;
      const enrich = next.enrichment.status === 'running';
      const syncEnded = watching.current.sync && !sync;
      const enrichEnded = watching.current.enrich && !enrich;
      watching.current = { sync, enrich };
      if (syncEnded && next.status === 'completed') toast.success(next.message || t('sync.completed'));
      if (enrichEnded && next.enrichment.status === 'completed') {
        toast.success(next.enrichment.message || t('sync.enrichCompleted'));
      }
      // A failure in inventory or thumbnail preparation can follow a committed collection.
      if (syncEnded || enrichEnded) onSyncCompleteRef.current?.();
      if (sync || enrich) timer = setTimeout(poll, POLL_MS);
    }

    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [action, request, t, toast]);

  function checkStatus() {
    setChecking(true);
    setStatusError('');
    setRequest(value => value + 1);
  }

  async function run(command: Action) {
    setAction(command);
    try {
      if (command === 'sync') await api.startSync();
      else if (command === 'enrich') await api.enrichValues();
      else await api.stopEnrich();
      if (command !== 'stop') watching.current[command] = true;
    } catch (error) {
      const key = command === 'sync' ? 'sync.startError' : command === 'enrich' ? 'sync.enrichStartError' : 'sync.stopError';
      toast.error(t(key, { error: getErrorMessage(error, t('client.networkError')) }));
    } finally {
      setAction(null);
      checkStatus();
    }
  }

  const syncing = status?.isRunning || action === 'sync' || (checking && watching.current.sync);
  const reviewing = status?.enrichment.status === 'running' || action === 'enrich' || (checking && watching.current.enrich);
  const failed = status?.status === 'failed' || status?.status === 'stalled';
  const reviewFailed = status?.enrichment.status === 'failed';
  const pending = status?.enrichment.pending ?? 0;
  const phase = status?.phase ?? 'initializing';
  const progress = phase === 'thumbnails' ? status?.thumbnails : phase === 'inventory' ? status?.inventory : status;
  const locked = disabled || action !== null || checking || Boolean(statusError);

  return (
    <section className="glass-panel flex min-w-0 flex-col justify-center gap-4 p-4 sm:p-5" aria-labelledby="sync-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between xl:flex-col xl:items-stretch">
        <div className="min-w-0 space-y-1">
          <h2 id="sync-title" className="text-xs font-medium uppercase tracking-[0.14em] text-brand-300">{t('sync.title')}</h2>
          <p role={failed ? 'alert' : 'status'} className={`text-sm [overflow-wrap:anywhere] ${failed ? 'text-rose-200' : 'text-slate-300'}`}>
            {checking ? t('sync.checking') : !status || status.status === 'idle' ? t('sync.scope') : status.message}
            {failed && status.recordsSynced > 0 ? ` ${t('sync.kept')}` : null}
          </p>
        </div>
        <button type="button" onClick={() => run('sync')} disabled={syncing || locked} className="primary-button shrink-0 disabled:opacity-60">
          {syncing ? t('sync.running') : t('sync.start')}
        </button>
      </div>

      {status?.isRunning && progress && (
        <div className="space-y-1">
          <progress aria-label={t('sync.running')} className="block h-1.5 w-full overflow-hidden rounded-full accent-brand-400"
            value={progress.total ? progress.progressPercent : undefined} max={100} />
          <div className="flex justify-between gap-2 text-xs text-slate-300">
            <span>{t(`sync.phase.${phase}`)}</span>
            {progress.total > 0 && <span className="tabular-nums">{formatNumber(progress.current)} / {formatNumber(progress.total)}</span>}
          </div>
        </div>
      )}

      {statusError && (
        <div role="alert" className="space-y-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-100">
          <p className="[overflow-wrap:anywhere]">{statusError}</p>
          <button type="button" onClick={checkStatus} className="secondary-button">{t('sync.retryStatus')}</button>
        </div>
      )}

      {(reviewing || reviewFailed || (pending > 0 && !syncing)) && (
        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p role={reviewFailed ? 'alert' : 'status'} className={`min-w-0 text-sm [overflow-wrap:anywhere] ${reviewFailed ? 'text-rose-200' : 'text-slate-300'}`}>
              {reviewing || reviewFailed ? status?.enrichment.message || t('sync.checking') : t('sync.pendingEnrich', { count: formatNumber(pending) })}
            </p>
            {reviewing ? (
              <button type="button" onClick={() => run('stop')} disabled={action !== null || checking} className="secondary-button shrink-0 disabled:opacity-50">
                {t('sync.stop')}
              </button>
            ) : (
              <button type="button" onClick={() => run('enrich')} disabled={locked} className="secondary-button shrink-0 disabled:opacity-50">
                {t('sync.enrichValues')}
              </button>
            )}
          </div>
          {reviewing && (
            <progress aria-label={t('sync.enrichValues')} className="block h-1.5 w-full overflow-hidden rounded-full accent-brand-400"
              value={status?.enrichment.progressPercent} max={100} />
          )}
        </div>
      )}
    </section>
  );
}

export default SyncButton;
