import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams, useNavigate } from 'react-router';
import { api } from '../lib/api';
import { useI18n } from '../lib/I18nContext';
import { getErrorMessage } from '../lib/errors';
import { joinNames } from '../lib/format';
import type { CollectionRelease } from '../../shared/contracts/release.js';
import { conditionShortLabel } from '../../shared/contracts/collectionFields.js';
import CoverImage from '../components/CoverImage';

// The collection endpoint caps page size at 100, so the catalog walks every page.
const PRINT_PAGE_SIZE = 100;

export default function PrintCatalog() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, locale } = useI18n();
  const list = useRef<HTMLDivElement>(null);
  const printed = useRef(false);
  const [releases, setReleases] = useState<CollectionRelease[]>([]);
  const [loading, setLoading] = useState(true);
  const [hideAttribution, setHideAttribution] = useState(false);

  const [includeCovers, setIncludeCovers] = useState(false);
  const [imagesReady, setImagesReady] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const [attempt, setAttempt] = useState(0);

  function backToCollection() {
    if (location.key !== 'default') {
      navigate(-1);
      return;
    }
    const { sortBy, sortOrder, ...filters } = Object.fromEntries(searchParams);
    const params = new URLSearchParams(filters);
    if (sortBy) params.set('sort', sortBy);
    if (sortOrder) params.set('order', sortOrder);
    navigate({ pathname: '/collection', search: params.toString() }, { replace: true });
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadCatalog() {
      setLoading(true);
      setError('');
      setProgress('');
      setImagesReady(false);
      printed.current = false;
      try {
        const params = Object.fromEntries(searchParams);
        const collected: CollectionRelease[] = [];
        let expected = 0;
        for (let page = 1; !signal.aborted; page++) {
          const { pagination, releases } = await api.getCollection({
            ...params, page, limit: PRINT_PAGE_SIZE, facets: 0,
          }, signal);
          if (signal.aborted) return;
          if (page === 1) expected = pagination.total;
          collected.push(...releases);
          if (pagination.page !== page || pagination.total !== expected || (!releases.length && expected > 0)) {
            throw new Error(t('collection.catalogChanged'));
          }
          setProgress(t('collection.printProgress', { count: collected.length, total: expected }));
          if (page >= pagination.totalPages) break;
        }
        if (expected !== collected.length || new Set(collected.map(row => row.id)).size !== expected) {
          throw new Error(t('collection.catalogChanged'));
        }
        setReleases(collected);
        // Keep full catalogs printable without launching thousands of
        // downloads unless the collector explicitly asks for the covers.
        setIncludeCovers(expected <= PRINT_PAGE_SIZE);
      } catch (reason) {
        if (!signal.aborted) setError(getErrorMessage(reason, t('client.networkError')));
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    void loadCatalog();
    return () => controller.abort();
  }, [searchParams, attempt]);

  useEffect(() => {
    if (loading || error || !releases.length) return;
    let cancelled = false;
    const images = list.current?.querySelectorAll('img') ?? [];
    const ready = Array.from(images, image => image.decode?.());
    void Promise.allSettled(ready).then(() => {
      if (cancelled) return;
      setImagesReady(true);
      // A filtered catalog retains the original auto-print flow.
      if (!printed.current && includeCovers && releases.length <= PRINT_PAGE_SIZE) {
        printed.current = true;
        window.print();
      }
    });
    return () => { cancelled = true; };
  }, [loading, error, releases, includeCovers]);

  if (loading || error || !releases.length) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white p-5 text-center text-slate-800">
        <p role={error ? 'alert' : 'status'}>{error || (loading ? progress || t('collection.catalogLoading') : t('collection.emptyFiltered'))}</p>
        {error && <button className="underline" onClick={() => setAttempt(value => value + 1)}>{t('app.errorRetry')}</button>}
        <button className="underline" onClick={backToCollection}>{t('collection.backToCollection')}</button>
      </div>
    );
  }

  const currentDate = new Date().toLocaleDateString(locale === 'en' ? 'en-GB' : 'es-ES');

  return (
    <div className="min-h-screen bg-white p-4 text-slate-900 font-sans sm:p-8 print:p-0">
      {/* Floating Control Panel - Hidden in Print */}
      <div className="sticky top-2 z-50 mx-auto mb-6 flex w-fit flex-wrap items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-6 py-3 shadow-xl backdrop-blur-md print:hidden">
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 select-none">
          <input
            type="checkbox"
            checked={hideAttribution}
            onChange={(e) => setHideAttribution(e.target.checked)}
            className="h-4 w-4 rounded-sm border-slate-300 text-brand-500 focus:ring-brand-500"
          />
          {t('collection.hideAttribution')}
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={includeCovers} onChange={event => {
            setImagesReady(false);
            setIncludeCovers(event.target.checked);
          }} />
          {t('collection.printCovers')}
        </label>
        <button
          disabled={!imagesReady}
          onClick={() => window.print()}
          className="rounded-full bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition"
        >
          {imagesReady ? t('collection.print') : t('collection.catalogLoading')}
        </button>
        <button
          onClick={backToCollection}
          className="rounded-full border border-slate-200 px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition"
        >
          {t('collection.backToCollection')}
        </button>
      </div>

      {/* Printable Catalog Page Header */}
      <header className="mb-6 flex items-baseline justify-between border-b border-slate-300 pb-3">
        <div>
          <h1 className="text-2xl font-bold uppercase tracking-wide text-slate-900">
            {t('collection.catalogTitle')}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {t('collection.catalogTotal', { count: releases.length, date: currentDate })}
          </p>
        </div>
      </header>

      {/* Catalog Items - Printable Grid/Table */}
      <div ref={list} className="divide-y divide-slate-200">
        {releases.map((release) => {
          const coverUrl = release.id && release.cover_url ? `/api/media/cover/${release.id}?variant=wall` : null;
          return (
            <div
              key={release.id}
              className="flex items-center py-2 gap-4 break-inside-avoid print:break-inside-avoid"
            >
              {includeCovers && <div className="h-12 w-12 shrink-0 bg-slate-100 rounded-sm border border-slate-200 overflow-hidden">
                <CoverImage src={coverUrl} alt="" className="h-full w-full object-cover" placeholderClassName="h-full w-full" />
              </div>}
              <div className="grow min-w-0">
                <div className="flex items-baseline justify-between">
                  <h2 className="min-w-0 wrap-anywhere text-sm font-semibold text-slate-900">
                    {release.artist} - {release.title}
                  </h2>
                  <span className="text-xs text-slate-500 font-mono whitespace-nowrap ml-2">
                    {release.year || '-'}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 wrap-anywhere text-xs text-slate-600">
                  <span>
                    {joinNames(release.labels)}
                  </span>
                  {release.formats.length > 0 && (
                    <span className="text-slate-500">
                      • {joinNames(release.formats)}
                    </span>
                  )}
                  {release.rating > 0 && <span>{'★'.repeat(Math.min(5, release.rating))}</span>}
                  {release.country && (
                    <span className="text-slate-500">• {release.country}</span>
                  )}
                  {release.media_condition && (
                    <span className="text-slate-500">• {conditionShortLabel(release.media_condition)}{release.sleeve_condition ? `/${conditionShortLabel(release.sleeve_condition)}` : ''}</span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* GitHub Repository Attribution Footer */}
      {!hideAttribution && (
        <footer className="mt-8 border-t border-slate-200 pt-3 text-center text-[10px] text-slate-400 font-mono">
          {t('collection.catalogFooter')}
        </footer>
      )}
    </div>
  );
}
