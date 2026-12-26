export const DISCOGS_USER_AGENT = 'Discographic/0.5 (+https://github.com/SimonBlancoE/discographic)';

// Discogs allows 60 requests/minute for authenticated users; retain a safety margin.
const SAFE_RPM = 55;
const WINDOW_MS = 60_000;
const RETRY_AFTER_DEFAULT_MS = 30_000;
const RETRY_AFTER_MAX_MS = 60_000;

type RetryAfterResponse = { headers?: { get?: (header: string) => string | null } | null };
export type DiscogsRateLimiter = ((signal?: AbortSignal) => Promise<void>) & {
  observe?: (response: Response) => void;
};
type Waiter = { signal?: AbortSignal; resolve: () => void; reject: (reason: unknown) => void; abort: () => void };

export function createDiscogsRateLimiter(): DiscogsRateLimiter {
  const timestamps: number[] = [];
  const queue: Waiter[] = [];
  let blockedUntil = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function drain(): void {
    clearTimeout(timer);
    timer = undefined;
    const now = Date.now();
    if (now < blockedUntil) {
      if (queue.length) timer = setTimeout(drain, Math.min(blockedUntil - now, WINDOW_MS));
      return;
    }
    while (timestamps.length && now - timestamps[0] >= WINDOW_MS) timestamps.shift();
    while (queue.length && timestamps.length < SAFE_RPM) {
      const waiter = queue.shift()!;
      waiter.signal?.removeEventListener('abort', waiter.abort);
      timestamps.push(now);
      waiter.resolve();
    }
    if (queue.length) timer = setTimeout(drain, WINDOW_MS - (now - timestamps[0]) + 200);
  }

  const waitTurn: DiscogsRateLimiter = (signal) => new Promise<void>((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const waiter: Waiter = {
      signal, resolve, reject,
      abort() {
        const index = queue.indexOf(waiter);
        if (index < 0) return;
        queue.splice(index, 1);
        signal?.removeEventListener('abort', waiter.abort);
        reject(signal?.reason);
        drain();
      },
    };
    queue.push(waiter);
    signal?.addEventListener('abort', waiter.abort, { once: true });
    drain();
  });
  // A 429 applies to other callers too. A long Retry-After spans bounded
  // timers, while each request retains its own deadline and cancellation.
  waitTurn.observe = (response) => {
    const exhausted = response.headers.get('X-Discogs-Ratelimit-Remaining') === '0';
    if (response.status !== 429 && !exhausted) return;
    const wait = response.status === 429 ? retryAfterDuration(response) : WINDOW_MS;
    blockedUntil = Math.max(blockedUntil, Date.now() + wait);
    drain();
  };
  return waitTurn;
}

function retryAfterDuration(response: RetryAfterResponse): number {
  const header = response.headers?.get?.('Retry-After');
  if (header?.trim()) {
    const seconds = Number(header);
    const ms = Number.isNaN(seconds) ? Date.parse(header) - Date.now() : seconds * 1000;
    if (!Number.isNaN(ms) && ms >= 0) return Math.min(ms, 2_147_483_647);
  }
  return RETRY_AFTER_DEFAULT_MS;
}

export function parseRetryAfter(response: RetryAfterResponse): number {
  return Math.min(retryAfterDuration(response), RETRY_AFTER_MAX_MS);
}
