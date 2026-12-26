import { DISCOGS_USER_AGENT } from '../middleware/rateLimit.js';
import { existsSync, mkdirSync, renameSync } from 'fs';
import { randomUUID } from 'node:crypto';
import { createUserJobScope, type UserJobScope } from './userJobs.js';
import { access, readFile, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';
import { resolveRuntimePaths } from '../runtimePaths.js';
import { deadlineSignal, responseBodyChunks, withAbort } from '../requestCancellation.js';

const { dataDir } = resolveRuntimePaths(import.meta.url);
const coversDir = join(dataDir, 'covers');
const REMOTE_IMAGE_HOSTS = new Set(['i.discogs.com', 'img.discogs.com']);

const COVER_VARIANTS = {
  detail: { width: 720, quality: 84 },
  wall: { width: 320, quality: 78 },
  tapete: { width: 220, quality: 88 },
  poster: { width: 96, quality: 58 }
};

type CoverVariant = keyof typeof COVER_VARIANTS;
type ReleaseCover = {
  id: string | number;
  cover_url?: string | null;
};
type Translate = (key: string) => string;
type RemoteImage = {
  contentType: string;
  buffer: Buffer;
};

if (!existsSync(coversDir)) {
  mkdirSync(coversDir, { recursive: true });
}

function getUserCoverDir(userId: string | number): string {
  return join(coversDir, String(userId));
}

function getCachePath(userId: string | number, releaseId: string | number, variant: string): string {
  return join(getUserCoverDir(userId), `${releaseId}-${variant}.jpg`);
}

function ensureDir(path: string): void {
  if (!existsSync(path)) {
    mkdirSync(path, { recursive: true });
  }
}

export function isCoverVariant(variant: unknown): variant is CoverVariant {
  return typeof variant === 'string' && Object.hasOwn(COVER_VARIANTS, variant);
}

function hasErrorCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

export function isAllowedRemoteImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && REMOTE_IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export async function fetchRemoteImage(url: string, {
  signal,
  deadlineMs = 30_000,
}: { signal?: AbortSignal; deadlineMs?: number } = {}): Promise<RemoteImage> {
  if (!Number.isFinite(deadlineMs) || deadlineMs <= 0 || deadlineMs > 2_147_483_647) {
    throw new RangeError('Cover deadline must be a positive bounded duration');
  }
  const operation = deadlineSignal(deadlineMs, 'Cover download deadline exceeded', signal ? [signal] : []);
  let response: Response | undefined;
  const disposeBody = (received: Response) => { void received.body?.cancel().catch(() => {}); };
  try {
    operation.signal.throwIfAborted();
    // A transport adapter can ignore abort. Dispose any response arriving after the
    // caller has left rather than starting a late read or retaining its body.
    const pending = fetch(url, {
      headers: { 'User-Agent': DISCOGS_USER_AGENT },
      redirect: 'error',
      signal: operation.signal,
    }).then(received => {
      // Own cleanup before withAbort can lose the settlement race to cancellation.
      response = received;
      if (operation.signal.aborted) disposeBody(received);
      return received;
    });
    response = await withAbort(pending, operation.signal);
    operation.signal.throwIfAborted();
    if (!response.ok) {
      if (response.body) await withAbort(response.body.cancel(), operation.signal);
      throw new Error(`Remote fetch failed: HTTP ${response.status}`);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of responseBodyChunks(response, operation.signal)) {
      size += chunk.byteLength;
      if (size > 16 * 1024 * 1024) throw new Error('Remote cover too large');
      chunks.push(Buffer.from(chunk));
    }
    return {
      contentType: response.headers.get('content-type') || 'image/jpeg',
      buffer: Buffer.concat(chunks),
    };
  } finally {
    // Includes cancellation between fetch settlement and acquiring a body reader.
    if (response?.body && !response.body.locked) disposeBody(response);
    operation.dispose();
  }
}

// Share only concurrent work for the same account, row, source and variant.
// A changed cover invalidates in-flight writers before removing the old files.
const building = new Map<string, { url: string; scope: UserJobScope; result: Promise<string> }>();

export async function ensureCachedCover({
  release,
  userId,
  variant,
  t = null,
  scope = createUserJobScope(Number(userId)),
}: {
  release: ReleaseCover;
  userId: string | number;
  variant: string;
  t?: Translate | null;
  scope?: UserJobScope;
}): Promise<string> {
  // The variant ends up in a file path, so only known variant names are accepted.
  if (!isCoverVariant(variant)) {
    throw new Error(`Unknown cover variant: ${variant}`);
  }

  scope.assertCurrent();
  const variantConfig = COVER_VARIANTS[variant];
  const cachePath = getCachePath(userId, release.id, variant);
  if (!release.cover_url) {
    throw new Error(t ? t('backend.media.coverUnavailable') : 'Cover image is not available');
  }

  const url = release.cover_url;
  const active = building.get(cachePath);
  if (active && !active.scope.stopped && active.url === url) {
    return withAbort(active.result, scope.signal);
  }

  const result = build();
  building.set(cachePath, { url, scope, result });
  try {
    return await result;
  } finally {
    if (building.get(cachePath)?.result === result) building.delete(cachePath);
  }

  async function build() {
    ensureDir(getUserCoverDir(userId));
    const cached = await access(cachePath).then(() => true, () => false);
    scope.assertCurrent();
    if (building.get(cachePath)?.result !== result) throw new Error('Cover source changed');
    if (cached) return cachePath;

    // Prefer a warmed wall image for either smaller variant. Wait for an
    // in-flight wall download instead of requesting the same URL twice.
    let source: Buffer | null = null;
    if (variant === 'poster' || variant === 'tapete') {
      const wallPath = getCachePath(userId, release.id, 'wall');
      const wall = building.get(wallPath);
      if (wall && wall.url === url && !wall.scope.stopped) {
        await withAbort(wall.result, scope.signal);
      }
      source = await readFile(wallPath).catch(() => null);
    }
    scope.assertCurrent();
    if (!source) {
      // Keep locally cached covers from legacy installations usable offline.
      // Only a new upstream request requires a currently supported Discogs host.
      if (!isAllowedRemoteImageUrl(url)) {
        throw new Error(t ? t('backend.media.coverUnavailable') : 'Cover image is not available');
      }
      try {
        source = (await fetchRemoteImage(url, { signal: scope.signal })).buffer;
      } catch {
        scope.assertCurrent();
        throw new Error(t ? t('backend.media.coverDownloadFailed') : 'Could not download cover image');
      }
    }

    scope.assertCurrent();
    const resized = await sharp(source)
      .rotate()
      .resize({ width: variantConfig.width, withoutEnlargement: true })
      .jpeg({ quality: variantConfig.quality, mozjpeg: true })
      .toBuffer();

    scope.assertCurrent();
    const temporaryPath = `${cachePath}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryPath, resized);
      scope.assertCurrent();
      if (building.get(cachePath)?.result !== result) throw new Error('Cover source changed');
      // Commit synchronously with the ownership check: a reset cannot interleave here.
      renameSync(temporaryPath, cachePath);
      return cachePath;
    } finally {
      await unlink(temporaryPath).catch(error => {
        if (!hasErrorCode(error, 'ENOENT')) throw error;
      });
    }
  }
}

export async function removeCachedCovers({
  userId,
  releaseIds
}: {
  userId: string | number;
  releaseIds?: Array<string | number> | null;
}): Promise<void> {
  if (!releaseIds?.length) {
    return;
  }

  const variants = Object.keys(COVER_VARIANTS) as CoverVariant[];

  for (const id of releaseIds) {
    for (const variant of variants) building.delete(getCachePath(userId, id, variant));
  }
  for (let start = 0; start < releaseIds.length; start += 32) {
    await Promise.all(releaseIds.slice(start, start + 32).flatMap(id =>
      variants.map(variant => unlink(getCachePath(userId, id, variant)).catch(error => {
        if (!hasErrorCode(error, 'ENOENT')) throw error;
      }))
    ));
  }
}

function computeOptimalTileSize(numItems: number, canvasWidth: number, canvasHeight: number): number {
  const candidateColumns = Math.ceil(Math.sqrt(numItems * canvasWidth / canvasHeight));
  const tileSizeByColumns = (Math.floor(candidateColumns * canvasHeight / canvasWidth) * candidateColumns < numItems)
    ? canvasHeight / Math.ceil(candidateColumns * canvasHeight / canvasWidth)
    : canvasWidth / candidateColumns;

  const candidateRows = Math.ceil(Math.sqrt(numItems * canvasHeight / canvasWidth));
  const tileSizeByRows = (Math.floor(candidateRows * canvasWidth / canvasHeight) * candidateRows < numItems)
    ? canvasWidth / Math.ceil(canvasWidth * candidateRows / canvasHeight)
    : canvasHeight / candidateRows;

  return Math.max(tileSizeByColumns, tileSizeByRows);
}

export function selectTapeteVariant(rawTileSize: number): CoverVariant {
  if (rawTileSize > COVER_VARIANTS.wall.width) {
    return 'detail';
  }

  if (rawTileSize > COVER_VARIANTS.tapete.width) {
    return 'wall';
  }

  return 'tapete';
}

export async function generateTapeteImage({
  releases,
  userId,
  maxSize,
  poster = false,
  scope = createUserJobScope(Number(userId)),
}: {
  releases: ReleaseCover[];
  userId: string | number;
  maxSize: number;
  poster?: boolean;
  scope?: UserJobScope;
}): Promise<Buffer> {
  scope.assertCurrent();
  if (!releases.length) throw new Error('No covers available');
  const rawTileSize = Math.max(1, Math.floor(computeOptimalTileSize(releases.length, maxSize, maxSize)));
  const variant = poster && rawTileSize <= COVER_VARIANTS.poster.width ? 'poster' : selectTapeteVariant(rawTileSize);
  const pitch = Math.min(rawTileSize, COVER_VARIANTS[variant].width);
  const tileSize = poster ? Math.max(1, Math.floor(pitch * 0.94)) : pitch;
  const cols = Math.min(releases.length, Math.max(1, Math.floor(maxSize / pitch)));
  const width = (cols - 1) * pitch + tileSize;
  const height = (Math.ceil(releases.length / cols) - 1) * pitch + tileSize;
  // Hold a single output raster and one decoded tile, not thousands of JPEG
  // buffers and libvips compositing layers. Missing images keep their slot.
  const pixels = Buffer.alloc(width * height * 3, Buffer.from(poster ? [20, 20, 19] : [3, 7, 18]));
  const placeholder = poster ? await sharp(Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${tileSize}" height="${tileSize}" viewBox="0 0 100 100">
      <rect width="100" height="100" fill="#282521"/>
      <circle cx="50" cy="50" r="40" fill="#10100f" stroke="#413d33"/>
      <circle cx="50" cy="50" r="13" fill="#d1a45a"/>
      <circle cx="50" cy="50" r="2" fill="#10100f"/>
    </svg>`)).removeAlpha().raw().toBuffer() : null;
  let drawn = 0;
  for (const [index, release] of releases.entries()) {
    scope.assertCurrent();
    let tile = placeholder;
    if (release.cover_url) {
      try {
        const path = await ensureCachedCover({ release, userId, variant, scope });
        tile = await sharp(path).resize(tileSize, tileSize, { fit: 'cover' })
          .toColourspace('srgb').removeAlpha().raw().toBuffer();
        drawn++;
      } catch {
        scope.assertCurrent();
      }
    }
    if (!tile) continue;
    const left = (index % cols) * pitch;
    const top = Math.floor(index / cols) * pitch;
    for (let y = 0; y < tileSize; y++) {
      const offset = y * tileSize * 3;
      tile.copy(pixels, ((top + y) * width + left) * 3, offset, offset + tileSize * 3);
    }
  }
  if (!drawn && !poster) throw new Error('No covers available');
  scope.assertCurrent();
  const output = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 96 }).toBuffer();
  scope.assertCurrent();
  return output;
}
