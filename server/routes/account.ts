import { record } from '../discogsPagination.js';
import express from 'express';
import { normalizeAccountResponse } from '../../shared/contracts/account.js';
import db, { clearUserCollectionData, getDiscogsAccount, getSettingForUser, setSettingForUser, upsertDiscogsAccount } from '../db.js';
import { USER_PREFERENCE_KEYS } from '../../shared/contracts/preferences.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeCurrency } from '../../shared/currency.js';

const router = express.Router();

// All handlers below run after requireAuth verifies userId and the current auth epoch.
router.use(requireAuth);

function maskToken(token: string) {
  if (!token || token.length <= 8) {
    return null;
  }

  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}

function serializeAccount(account: ReturnType<typeof getDiscogsAccount>, userId: number) {
  return normalizeAccountResponse({
    discogsUsername: account?.discogs_username || '',
    tokenConfigured: Boolean(account?.discogs_token),
    tokenPreview: account?.discogs_token ? maskToken(account.discogs_token) : null,
    currency: normalizeCurrency(getSettingForUser(userId, 'currency', 'EUR'))
  });
}

router.get('/', (req, res) => {
  const account = getDiscogsAccount(req.session.userId!);
  res.json(serializeAccount(account, req.session.userId!));
});

router.put('/', (req, res) => {
  const body = record(req.body) ?? {};
  const discogsUsername = typeof body.discogsUsername === 'string' ? body.discogsUsername.trim() : '';
  const discogsToken = typeof body.discogsToken === 'string' ? body.discogsToken.trim() : '';
  const currentAccount = getDiscogsAccount(req.session.userId!);

  if (!discogsUsername) {
    return res.status(400).json({ error: req.t('backend.account.userRequired') });
  }

  if ((!discogsToken && !currentAccount?.discogs_token)
      || (body.discogsToken != null && typeof body.discogsToken !== 'string')) {
    return res.status(400).json({ error: req.t('backend.account.tokenRequired') });
  }

  // Bootstrap assigns legacy copies to the first user before a Discogs account
  // exists. Only switching an existing connection resets this user's data.
  const tokenChanged = Boolean(discogsToken) && discogsToken !== currentAccount?.discogs_token;
  const shouldClearLocalData = Boolean(currentAccount && (currentAccount.discogs_username !== discogsUsername || tokenChanged));
  const userId = req.session.userId!;
  const account = db.transaction(() => {
    const saved = upsertDiscogsAccount(userId, discogsUsername, discogsToken || undefined);
    if (shouldClearLocalData) clearUserCollectionData(userId);
    if (body.currency) setSettingForUser(userId, 'currency', normalizeCurrency(body.currency));
    return saved;
  })();
  return res.json({
    ...serializeAccount(account, req.session.userId!),
    cacheReset: shouldClearLocalData,
    message: shouldClearLocalData
      ? req.t('backend.account.updatedReset')
      : req.t('backend.account.updated')
  });
});

router.post('/reset', (req, res) => {
  db.transaction(clearUserCollectionData)(req.session.userId!);
  return res.json({ ok: true, message: req.t('backend.account.reset') });
});

// Whitelist of valid preference keys. Add new entries here when introducing
// new user-facing preferences that should be persisted via the API.
const ALLOWED_PREFERENCE_KEYS = new Set<string>(USER_PREFERENCE_KEYS);

router.get('/preferences/:key', (req, res) => {
  if (!ALLOWED_PREFERENCE_KEYS.has(req.params.key)) {
    return res.status(400).json({ error: 'Unknown preference key' });
  }
  const value = getSettingForUser(req.session.userId!, req.params.key);
  res.json({ value });
});

router.put('/preferences/:key', (req, res) => {
  const body = record(req.body) ?? {};
  if (!ALLOWED_PREFERENCE_KEYS.has(req.params.key)) {
    return res.status(400).json({ error: 'Unknown preference key' });
  }
  const { value } = body;
  if (value === undefined) {
    return res.status(400).json({ error: 'value is required' });
  }
  const nextValue = req.params.key === 'currency'
    ? normalizeCurrency(value)
    : typeof value === 'string' ? value : JSON.stringify(value);
  setSettingForUser(req.session.userId!, req.params.key, nextValue);
  res.json({ ok: true });
});

export default router;
