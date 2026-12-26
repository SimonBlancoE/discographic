import type { ReleaseRow } from '../db.js';
import { errorMessage } from '../services/errors.js';
import express from 'express';
import db, { getCollectionFieldMap } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import {
  ensureCachedCover,
  fetchRemoteImage,
  generateTapeteImage,
  isAllowedRemoteImageUrl,
  isCoverVariant
} from '../services/coverMedia.js';
import { createUserJobScope } from '../services/userJobs.js';
import { buildReleaseFilterWhere } from '../services/releaseFilters.js';

const router = express.Router();

// All handlers below run after requireAuth verifies userId and the current auth epoch.
router.use(requireAuth);

router.get('/proxy-image', async (req, res) => {
  const target = String(req.query.url || '');

  if (!target || !isAllowedRemoteImageUrl(target)) {
    return res.status(400).json({ error: req.t('backend.media.urlNotAllowed') });
  }

  const scope = createUserJobScope(req.session.userId!);
  try {
    const { contentType, buffer } = await fetchRemoteImage(target, { signal: scope.signal });
    scope.assertCurrent();
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.send(buffer);
  } catch {
    return res.status(502).json({ error: req.t('backend.media.remoteFetchFailed') });
  }
});

router.get('/cover/:id', async (req, res) => {
  const variant = String(req.query.variant || 'wall');
  if (!isCoverVariant(variant)) {
    return res.status(400).json({ error: 'Invalid cover variant' });
  }

  const release = db.prepare<unknown[], Pick<ReleaseRow, 'id' | 'cover_url'>>(`
    SELECT id, cover_url
    FROM releases
    WHERE id = ? AND user_id = ?
  `).get(req.params.id, req.session.userId!);

  if (!release) {
    return res.status(404).json({ error: req.t('backend.media.releaseNotFound') });
  }

  if (!release.cover_url) return res.status(404).json({ error: req.t('backend.media.coverUnavailable') });

  try {
    const cachePath = await ensureCachedCover({
      release,
      userId: req.session.userId!,
      variant,
      t: req.t
    });

    res.setHeader('Cache-Control', 'private, no-cache');
    // The path is built from validated ids; allow a data directory below a hidden folder.
    return res.sendFile(cachePath, { dotfiles: 'allow' });
  } catch (error) {
    return res.status(404).json({ error: errorMessage(error) });
  }
});

router.get('/tapete', async (req, res) => {
  const userId = req.session.userId!;
  const poster = req.query.layout === 'poster';
  const requestedMaxSize = Number.parseInt(String(req.query.maxSize ?? ''), 10);
  const maxSize = Math.min(poster ? 3600 : 10000, Math.max(1000, Number.isFinite(requestedMaxSize) ? requestedMaxSize : 7200));
  const { clause, params } = buildReleaseFilterWhere({
    userId,
    filters: req.query,
    baseClauses: poster ? [] : ["cover_url IS NOT NULL", "cover_url != ''"],
    mediaFieldId: getCollectionFieldMap(userId).mediaFieldId
  });

  const releases = db.prepare<unknown[], Pick<ReleaseRow, 'id' | 'cover_url'>>(`
    SELECT id, cover_url
    FROM releases
    ${clause}
    ORDER BY date_added DESC, artist COLLATE NOCASE, title COLLATE NOCASE, id
  `).all(...params);

  if (!releases.length) {
    return res.status(404).json({ error: req.t('backend.media.noCovers') });
  }

  const scope = createUserJobScope(userId);
  res.once('close', scope.cancel);
  try {
    const result = await generateTapeteImage({ releases, userId, maxSize, scope, poster });

    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Content-Disposition', `attachment; filename="discographic-mat-${new Date().toISOString().slice(0, 10)}.jpg"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(result);
  } catch (error) {
    if (res.destroyed) return;
    if (scope.stopped) return res.status(409).json({ error: req.t('backend.media.cancelled') });
    console.log('[tapete] error:', errorMessage(error));
    return res.status(500).json({ error: req.t('backend.media.tapeteFailed', { error: errorMessage(error) }) });
  }
});

export default router;
