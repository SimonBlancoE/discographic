import type { UserJobScope } from './userJobs.js';

// All outbound writes for a collection copy share a lane. A cancelled writer keeps its
// lane until its request settles; releasing it early would permit remote write reordering.
const lanes = new Map<string, Promise<void>>();
export async function withCollectionWriter<T>(
  userId: number, instanceId: number, scope: UserJobScope, work: () => Promise<T>,
): Promise<T> {
  const key = `${userId}:${instanceId}`;
  const previous = lanes.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  const tail = previous.then(() => current);
  lanes.set(key, tail);
  try {
    await previous;
    scope.assertCurrent();
    return await work();
  } finally {
    release();
    if (lanes.get(key) === tail) lanes.delete(key);
  }
}

// A page downloaded early in a long sync can predate an accepted edit. Keep
// just those fields until the validated snapshot is applied, scoped to this run.
export type SnapshotEdits = Map<number, Map<number | 'folder', string | number>>;
const downloading = new Map<number, SnapshotEdits>();

export function watchCollectionWrites(userId: number) {
  const edits: SnapshotEdits = new Map();
  downloading.set(userId, edits);
  return {
    edits,
    close() {
      if (downloading.get(userId) === edits) downloading.delete(userId);
    },
  };
}

export function recordAcceptedWrite(userId: number, instanceId: number, field: number | 'folder', value: string | number) {
  const edits = downloading.get(userId);
  if (!edits) return;
  const fields = edits.get(instanceId) ?? new Map<number | 'folder', string | number>();
  fields.set(field, value);
  edits.set(instanceId, fields);
}
