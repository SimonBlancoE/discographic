import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import CoverWall from '../components/CoverWall';
import { api } from '../lib/api';
import { useAuth } from '../lib/AuthContext';
import { getErrorMessage } from '../lib/errors';
import { useI18n } from '../lib/I18nContext';
import { useListPosition } from '../hooks/useListPosition';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { createCollectionFilters, getActiveCollectionFilters } from '../../shared/collectionFilters.js';
import type { WallCollectionResponse } from '../lib/types';

function CollectionWall() {
  const { accountUnavailable, discogsConfigured } = useAuth();
  const { t } = useI18n();
  useDocumentTitle(t('nav.wall'));
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => createCollectionFilters(params), [params]);
  const [wall, setWall] = useState<WallCollectionResponse>({
    releases: [], filters: { genres: [], styles: [], decades: [], formats: [], labels: [] },
  });
  const hasFacets = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  useListPosition(!loading);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!discogsConfigured || accountUnavailable) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api.getCollectionCovers({
      ...getActiveCollectionFilters(filters), ...(hasFacets.current ? { facets: 0 } : {}),
    }, controller.signal)
      .then(payload => {
        if (controller.signal.aborted) return;
        if (payload.filters) hasFacets.current = true;
        setWall(current => ({ releases: payload.releases, filters: payload.filters ?? current.filters }));
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(getErrorMessage(reason, t('client.networkError')));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [discogsConfigured, accountUnavailable, filters, attempt]);

  if (accountUnavailable || !discogsConfigured) {
    return (
      <div className="glass-panel space-y-4 p-8 text-center text-slate-300">
        <p>{t(accountUnavailable ? 'wall.accountUnavailable' : 'wall.configure')}</p>
        <Link to="/settings" className="secondary-button">{t('nav.settings')}</Link>
      </div>
    );
  }

  return (
    <CoverWall wall={wall} filters={filters} onChange={next => setParams(getActiveCollectionFilters(next), { replace: true })}
      loading={loading} error={error} onRetry={() => setAttempt(value => value + 1)} />
  );
}

export default CollectionWall;
