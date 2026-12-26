import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Link, useBeforeUnload, useBlocker, useLocation, useNavigate, useParams } from 'react-router';
import {
  type RadarCollectionMatch,
  type RadarMinimumCondition,
  type RadarPriority,
  type RadarRelease,
} from '../../shared/contracts/radar.js';
import CoverImage from '../components/CoverImage';
import { api } from '../lib/api';
import { useI18n } from '../lib/I18nContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import {
  RADAR_MINIMUM_CONDITION_OPTIONS,
  RADAR_PRIORITY_OPTIONS,
  areRadarReleaseDraftsEqual,
  createRadarReleaseDraft,
  createRadarReleasePayload,
  collectionMatchPath,
  getRadarCollectionMatchLabelKey,
  getRadarSourceOriginLabelKey,
  getRadarSourceStatusLabelKey,
  getRadarStateLabelKeys,
  type RadarReleaseDraft,
} from '../lib/radarPresentation';
import type { ApiError, Translate } from '../lib/types';

function getCollectionLink(item: RadarRelease, collectionMatch: RadarCollectionMatch | null, t: Translate) {
  if (collectionMatch?.primary_release_id == null) {
    return null;
  }

  return (
    <Link
      to={collectionMatchPath(item, collectionMatch)}
      data-radar-collection={String(item.id ?? item.release_id ?? 0)}
      className="inline-flex items-center text-sm text-brand-200 no-underline transition hover:text-brand-100"
    >
      {t(getRadarCollectionMatchLabelKey(collectionMatch.copy_count), {
        count: collectionMatch.copy_count,
      })}
    </Link>
  );
}

type RadarDetailFrameProps = {
  children: ReactNode;
  t: Translate;
};

function RadarDetailFrame({ children, t }: RadarDetailFrameProps) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const backClass = 'inline-flex items-center gap-2 text-sm text-brand-200 hover:text-brand-100';
  return (
    <section className="mx-auto max-w-5xl space-y-5 wrap-anywhere">
      {typeof state?.search === 'string' ? (
        <button type="button" onClick={() => navigate(-1)} data-radar-detail-back="true" className={backClass}>
          {t('radar.detailBack')}
        </button>
      ) : (
        <Link to="/radar" data-radar-detail-back="true" className={backClass}>{t('radar.detailBack')}</Link>
      )}
      {children}
    </section>
  );
}

type RadarSaveStatusLabelKey =
  | 'radar.saving'
  | 'radar.saveStatus.saved'
  | 'radar.saveStatus.unsaved'
  | 'radar.saveStatus.failed';

type RadarSaveStatus = {
  labelKey: RadarSaveStatusLabelKey;
  className: string;
};

type RadarSaveStatusInput = {
  saving: boolean;
  saveFailed: boolean;
  hasUnsavedChanges: boolean;
};

function getRadarSaveStatus({ saving, saveFailed, hasUnsavedChanges }: RadarSaveStatusInput): RadarSaveStatus {
  let labelKey: RadarSaveStatusLabelKey;

  if (saving) {
    labelKey = 'radar.saving';
  } else if (saveFailed) {
    labelKey = 'radar.saveStatus.failed';
  } else if (hasUnsavedChanges) {
    labelKey = 'radar.saveStatus.unsaved';
  } else {
    labelKey = 'radar.saveStatus.saved';
  }

  let className = 'text-emerald-100';

  if (saveFailed) {
    className = 'text-rose-200';
  } else if (hasUnsavedChanges) {
    className = 'text-amber-100';
  }

  return { labelKey, className };
}

function useUnsavedRadarChangesWarning(hasUnsavedChanges: boolean, confirmMessage: string) {
  const handleBeforeUnload = useCallback((event: BeforeUnloadEvent) => {
    if (!hasUnsavedChanges) {
      return;
    }

    event.preventDefault();
    event.returnValue = '';
  }, [hasUnsavedChanges]);

  useBeforeUnload(handleBeforeUnload);

  // Covers every in-app navigation: links, the sidebar and the browser Back/Forward buttons.
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (
    hasUnsavedChanges && currentLocation.pathname !== nextLocation.pathname
  ));

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      return;
    }

    if (window.confirm(confirmMessage)) {
      blocker.proceed();
    } else {
      blocker.reset();
    }
  }, [blocker, confirmMessage]);
}

function RadarReleaseDetail() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const [release, setRelease] = useState<RadarRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [draft, setDraft] = useState<RadarReleaseDraft | null>(null);
  const [retry, setRetry] = useState(0);
  const [priceInvalid, setPriceInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const savedDraft = release ? createRadarReleaseDraft(release) : null;
  const hasUnsavedChanges = Boolean(draft && savedDraft && !areRadarReleaseDraftsEqual(draft, savedDraft));
  useDocumentTitle(release ? `${release.artist} - ${release.title}` : t('nav.radar'));

  useUnsavedRadarChangesWarning(hasUnsavedChanges, t('radar.unsavedChangesConfirm'));

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setLoadFailed(false);
        setNotFound(false);
        setSaveFailed(false);
        setPriceInvalid(false);
        const payload = await api.getRadarRelease(id);

        if (cancelled) {
          return;
        }

        setRelease(payload);
        setDraft(createRadarReleaseDraft(payload));
      } catch (error) {
        if (cancelled) {
          return;
        }

        const apiError = error as ApiError;
        setRelease(null);
        setDraft(null);
        if (apiError.status === 404) {
          setNotFound(true);
          return;
        }

        setLoadFailed(true);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (!id) {
      setRelease(null);
      setDraft(null);
      setLoading(false);
      setNotFound(true);
      return () => {
        cancelled = true;
      };
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [id, retry]);

  async function handleSave() {
    if (release?.id == null || !draft || !hasUnsavedChanges || saving || priceInvalid) {
      return;
    }

    setSaving(true);
    setSaveFailed(false);

    try {
      const nextRadar = await api.updateRadarRelease(release.id, createRadarReleasePayload(draft, savedDraft));
      const updatedRelease = nextRadar.items.find((item) => item.id === release.id);
      const nextRelease = updatedRelease ?? (await api.getRadarRelease(release.id));
      setRelease(nextRelease);
      setDraft(createRadarReleaseDraft(nextRelease));
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  function updateDraft(patch: Partial<RadarReleaseDraft>) {
    setDraft((current) => current ? { ...current, ...patch } : current);
    setSaveFailed(false);
  }

  if (loading) {
    return (
      <RadarDetailFrame t={t}>
        <div className="rounded-3xl border border-white/10 bg-slate-950/30 p-8 text-center text-slate-300">
          {t('radar.detailLoading')}
        </div>
      </RadarDetailFrame>
    );
  }

  if (loadFailed) {
    return (
      <RadarDetailFrame t={t}>
        <div role="alert" className="glass-panel space-y-3 p-6 text-center text-rose-100">
          <p>{t('radar.detailLoadFailed')}</p>
          <button type="button" className="secondary-button" onClick={() => setRetry(value => value + 1)}>{t('app.errorRetry')}</button>
        </div>
      </RadarDetailFrame>
    );
  }

  if (notFound || !release || !draft) {
    return (
      <RadarDetailFrame t={t}>
        <div className="rounded-3xl border border-dashed border-white/15 bg-slate-950/20 p-8 text-center text-slate-300">
          {t('radar.detailNotFound')}
        </div>
      </RadarDetailFrame>
    );
  }

  const releaseKey = release.id ?? release.release_id ?? 0;
  const displayCurrency = release.display_currency || 'EUR';
  const collectionMatch = release.opportunity.collection_match;
  const stateLabelKeys = getRadarStateLabelKeys(release);
  const saveStatus = getRadarSaveStatus({ saving, saveFailed, hasUnsavedChanges });

  return (
    <RadarDetailFrame t={t}>
      <div className="glass-panel p-4 sm:p-6">
        <div className="flex items-start gap-4 sm:gap-6">
          <CoverImage src={release.cover_url} alt={release.title}
            className="size-24 shrink-0 rounded-xl border border-white/10 object-cover sm:size-40" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs tabular-nums text-slate-400">#{release.release_id}{release.year ? ` · ${release.year}` : ''}</p>
            <h1 className="font-display text-xl font-semibold leading-tight text-white sm:text-3xl">{release.artist} - {release.title}</h1>
            {getCollectionLink(release, collectionMatch, t)}
            {stateLabelKeys.length > 0 && <div className="flex flex-wrap gap-2">
              {stateLabelKeys.map(key => <span key={key} className="pill-tag text-brand-100">{t(key)}</span>)}
            </div>}
            <a href={`https://www.discogs.com/release/${release.release_id}`} target="_blank" rel="noreferrer"
              data-radar-discogs={String(releaseKey)}
              className="inline-flex py-1 text-sm text-brand-200 hover:text-brand-100">
              {t('radar.openDiscogs')} <span aria-hidden="true" className="ml-1">↗</span>
            </a>
          </div>
        </div>

        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-3 text-sm">
          <div className="flex gap-2">
            <dt className="text-slate-400">{t('radar.detailSourceOrigin')}</dt>
            <dd>{t(getRadarSourceOriginLabelKey(release.source.origin))}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-slate-400">{t('radar.detailSourceStatus')}</dt>
            <dd>{t(getRadarSourceStatusLabelKey(release.source.status))}</dd>
          </div>
        </dl>
      </div>

      <fieldset disabled={saving} aria-busy={saving} className="glass-panel min-w-0 p-4 sm:p-6">
        <p className="mb-5 text-sm text-slate-400">{t('radar.detailLocal')}</p>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1.5 text-sm text-slate-200">
            <span>{t('radar.priority')}</span>
            <select
              name={`radar-priority-${releaseKey}`}
              value={draft.priority}
              onChange={(event) => updateDraft({ priority: event.target.value as RadarPriority })}
              className="field-input min-w-0"
            >
              {RADAR_PRIORITY_OPTIONS.map((priority) => (
                <option key={priority} value={priority}>
                  {t(`radar.priority.${priority}`)}
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 text-sm text-slate-200">
            <span>{t('radar.targetPrice')} ({displayCurrency})</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              name={`radar-target-price-${releaseKey}`}
              value={draft.targetPrice}
              aria-invalid={priceInvalid}
              onInput={(event) => {
                const target = event.target as HTMLInputElement;
                setPriceInvalid(!target.validity.valid);
                updateDraft({ targetPrice: target.value });
              }}
              className="field-input min-w-0"
            />
            {priceInvalid && <span role="alert" className="block text-sm text-rose-200">{t('radar.priceInvalid')}</span>}
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 text-sm text-slate-200">
            <span>{t('radar.minimumCondition')}</span>
            <select
              name={`radar-minimum-condition-${releaseKey}`}
              value={draft.minimumCondition}
              onChange={(event) => updateDraft({ minimumCondition: event.target.value as RadarMinimumCondition | '' })}
              className="field-input min-w-0"
            >
              <option value="">{t('radar.minimumCondition.none')}</option>
              {RADAR_MINIMUM_CONDITION_OPTIONS.map((condition) => (
                <option key={condition} value={condition}>
                  {t(`radar.minimumCondition.${condition}`)}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-400">{t('radar.minimumCondition.info')}</p>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5 text-sm text-slate-200">
            <span>{t('radar.note')}</span>
            <textarea
              name={`radar-note-${releaseKey}`}
              value={draft.note}
              onInput={(event) => {
                const target = event.target as HTMLTextAreaElement;
                updateDraft({ note: target.value });
              }}
              rows={4}
              className="field-input min-w-0"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-200">
          <label className="inline-flex min-h-9 items-center gap-2">
            <input className="size-4 accent-brand-400"
              type="checkbox"
              name={`radar-hidden-${releaseKey}`}
              checked={draft.hidden}
              onChange={(event) => updateDraft({ hidden: event.target.checked })}
            />
            <span>{t('radar.hidden')}</span>
          </label>

          <label className="inline-flex min-h-9 items-center gap-2">
            <input className="size-4 accent-brand-400"
              type="checkbox"
              name={`radar-resolved-${releaseKey}`}
              checked={draft.resolved}
              onChange={(event) => updateDraft({ resolved: event.target.checked })}
            />
            <span>{t('radar.resolved')}</span>
          </label>
        </div>

        <div className="mt-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <button
            type="button"
            data-radar-save={String(releaseKey)}
            onClick={() => void handleSave()}
            disabled={saving || priceInvalid || !hasUnsavedChanges}
            className="primary-button inline-flex items-center justify-center disabled:opacity-60"
          >
            {saving ? t('radar.saving') : t('radar.save')}
          </button>
          <div className="space-y-1 text-sm md:text-right">
            <p role="status" data-radar-save-status={String(releaseKey)} className={saveStatus.className}>
              {t(saveStatus.labelKey)}
            </p>
            {saveFailed ? <p className="text-rose-200">{t('radar.saveFailed')}</p> : null}
          </div>
        </div>
      </fieldset>
    </RadarDetailFrame>
  );
}

export default RadarReleaseDetail;
