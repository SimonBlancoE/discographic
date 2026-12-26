import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { DashboardRadarSummary, DashboardStats } from '../../shared/contracts/dashboardStats.js';
import CoverImage from '../components/CoverImage';
import ConfettiBurst from '../components/ConfettiBurst';
import AchievementsPanel from '../components/AchievementsPanel';
import { DashboardSkeleton } from '../components/LoadingSkeletons';
import LoadErrorPanel from '../components/LoadErrorPanel';
import RandomReleaseCard from '../components/RandomReleaseCard';
import CommunityPanel from '../components/CommunityPanel';
import ConditionBreakdown from '../components/ConditionBreakdown';
import SyncButton from '../components/SyncButton';
import { buildAchievements } from '../lib/achievements';
import { useAuth } from '../lib/AuthContext';
import { useDashboardStats } from '../lib/DashboardStatsContext';
import { formatCurrency, formatDate, formatNumber } from '../lib/format';
import { useI18n } from '../lib/I18nContext';
import { useToast } from '../lib/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

// Both modules pull in the charting library; loading them separately keeps the first paint light.
const DashboardCharts = lazy(() => import('../components/DashboardCharts'));
const CollectionValuePanel = lazy(() => import('../components/CollectionValuePanel'));

function ChartsFallback({ panels, className }: { panels: number; className: string }) {
  return (
    <section className={className} aria-hidden="true">
      {Array.from({ length: panels }).map((_, index) => (
        <div key={index} className="glass-panel space-y-4 p-5">
          <div className="skeleton-shimmer h-6 w-40 rounded-3xl" />
          <div className="skeleton-shimmer h-64 w-full rounded-2xl" />
        </div>
      ))}
    </section>
  );
}

const MILESTONES = [100, 500, 1000, 2500, 5000];
const RADAR_SUMMARY_METRICS = [
  {
    labelKey: 'dashboard.radar.totalWanted',
    valueKey: 'totalWanted',
    to: '/radar?filter=everything',
  },
  {
    labelKey: 'dashboard.radar.activeOpportunities',
    valueKey: 'activeOpportunities',
    to: '/radar',
  },
  {
    labelKey: 'dashboard.radar.belowTarget',
    valueKey: 'belowTarget',
    to: '/radar?filter=high_priority',
  },
  {
    labelKey: 'dashboard.radar.alreadyOwned',
    valueKey: 'alreadyOwned',
    to: '/radar?filter=in_collection',
  },
] as const;

function getMilestone(total: number): number | null {
  return [...MILESTONES].reverse().find((milestone) => total >= milestone) || null;
}

function ratio(value: number, total: number): number {
  if (!total) {
    return 0;
  }
  return Math.round((value / total) * 100);
}

function greetingKey(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 6) return 'dashboard.greetingEvening';
  if (hour < 13) return 'dashboard.greetingMorning';
  if (hour < 21) return 'dashboard.greetingAfternoon';
  return 'dashboard.greetingEvening';
}

/** A calm welcome: who you are, what the collection looks like, and two real destinations. */
function WelcomePanel({ stats }: { stats: DashboardStats }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const decades = stats.decades.map((row) => row.name.replace(/s$/, ''));
  const topGenre = stats.genres[0]?.name;
  const covers = stats.recentCoverIds;
  const last = stats.lastSync;
  const syncLabel = !last ? t('dashboard.syncMissing')
    : last.status === 'running' ? t('dashboard.syncStarted', { date: formatDate(last.started_at) })
    : t(last.status === 'completed' ? 'dashboard.lastSync' : 'dashboard.syncInterrupted',
      { date: formatDate(last.finished_at || last.started_at) });

  if (!stats.totals.total_records) {
    const synced = last?.status === 'completed';
    return (
      <section className="glass-panel flex items-center gap-4 bg-[radial-gradient(ellipse_at_92%_35%,rgba(209,164,90,.105),transparent_65%)] p-5 sm:p-7" aria-labelledby="welcome-title">
        <div>
          <p className="break-all text-sm text-slate-400">{t(greetingKey(), { name: user?.username || '' })}</p>
          <h1 id="welcome-title" className="mt-2 font-display text-2xl font-semibold text-pretty text-white sm:text-3xl">
            {t(synced ? 'dashboard.emptyAfterSync' : 'dashboard.firstSyncTitle')}
          </h1>
          <p className="mt-3 text-slate-300">{t(synced ? 'dashboard.emptyAfterSyncHint' : 'dashboard.firstSyncHint')}</p>
          {last && <p className="mt-3 text-xs text-slate-400">{syncLabel}</p>}
        </div>
        <img src="/favicon.svg" className="ml-auto hidden w-28 sm:block" alt="" />
      </section>
    );
  }

  return (
    <section className="glass-panel @container relative flex items-center overflow-hidden bg-[radial-gradient(ellipse_at_92%_35%,rgba(209,164,90,.105),transparent_65%)]" aria-labelledby="welcome-title">
      <div className={`grid w-full items-center p-5 sm:p-7 ${covers.length ? 'grid-cols-[minmax(0,1fr)_auto] gap-x-3 @[40rem]:gap-x-6' : ''}`}>
        <div className="min-w-0">
          <p className="break-all text-sm text-slate-400">
            {t(greetingKey(), { name: user?.username || '' })}
          </p>
          <h1 id="welcome-title" className="mt-2 font-display text-2xl font-semibold leading-tight text-pretty wrap-anywhere text-white @[24rem]:text-3xl @[40rem]:text-4xl">
            {t('dashboard.welcomeHeadline', { count: formatNumber(stats.totals.total_records || 0) })}
          </h1>
        </div>

        {covers.length > 0 && (
          <div className="pointer-events-none relative col-start-2 row-start-1 h-14 w-20 justify-self-end @[21rem]:h-20 @[21rem]:w-28 @[40rem]:row-span-2 @[40rem]:h-40 @[40rem]:w-56" aria-hidden="true">
            {covers.map((id, index) => (
              <div key={id} className="absolute top-0 aspect-square h-full overflow-hidden rounded-md shadow-[0_16px_32px_rgba(0,0,0,0.5)]"
                style={{ right: `${index * 12.5}%`, transform: `rotate(${(index - (covers.length - 1) / 2) * 5}deg)`, zIndex: 3 - index, filter: index ? 'brightness(0.75)' : undefined }}>
                <CoverImage src={`/api/media/cover/${id}?variant=wall`} loading="lazy" alt="" className="h-full w-full object-cover" />
              </div>
            ))}
          </div>
        )}

        <div className="col-span-full min-w-0 @[40rem]:col-span-1">
          {topGenre && decades.length ? (
            <p className="mt-3 text-base wrap-anywhere text-slate-300">
              {decades.length === 1
                ? t('dashboard.welcomeSingle', { genre: topGenre, decade: decades[0] })
                : t('dashboard.welcomeSummary', { genre: topGenre, from: decades[0], to: decades[decades.length - 1] })}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap gap-2 max-[380px]:[&>a]:px-2 max-[380px]:[&>a]:text-[13px]">
            <Link to="/collection" className="primary-button">{t('dashboard.exploreCollection')}</Link>
            <Link to="/wall" className="secondary-button">{t('dashboard.openWall')}</Link>
          </div>
          <p className="mt-5 text-xs text-slate-500">{syncLabel}</p>
        </div>
      </div>
    </section>
  );
}

function StatCard({ to, label, value, detail }: { to: string; label: string; value: string; detail?: string }) {
  return (
    <Link to={to} className="glass-panel stat-card @container min-w-0 p-3 no-underline sm:p-5">
      <p className="text-xs uppercase tracking-[0.1em] wrap-anywhere text-slate-400">{label}</p>
      <p className="mt-2 font-display text-lg leading-tight wrap-anywhere text-white @[9rem]:text-xl @[12rem]:text-2xl @[15rem]:text-3xl" title={value}>{value}</p>
      {detail ? <p className="mt-1 text-sm text-slate-400" title={detail}>{detail}</p> : null}
    </Link>
  );
}

function CoverageMetric({ label, value, total, helper }: {
  label: string;
  value: number;
  total: number;
  helper: (remaining: number) => string;
}) {
  const percent = ratio(value, total);
  const remaining = Math.max(total - value, 0);

  return (
    <div className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.1em] wrap-anywhere text-slate-400">{label}</p>
          <p className="mt-3 font-display text-3xl text-white">{percent}%</p>
        </div>
        <span className="text-xs tabular-nums text-slate-500">{formatNumber(value)} / {formatNumber(total)}</span>
      </div>
      <div className="mt-4 h-1.5 rounded-full bg-white/5">
        <div className="h-full rounded-full bg-brand-400" style={{ width: `${total ? (100 * value / total) : 0}%` }} />
      </div>
      <p className="mt-3 text-sm text-slate-400">{helper(remaining)}</p>
    </div>
  );
}

function CoveragePanel({ totals }: { totals: DashboardStats['totals'] }) {
  const { t } = useI18n();
  const total = totals.total_records || 0;
  const rated = totals.rated_records || 0;
  const notes = totals.notes_records || 0;
  const priced = totals.priced_records || 0;
  const pendingValues = totals.value_pending_records || 0;
  const failedValues = totals.value_failed_records || 0;
  const unavailableValues = totals.value_unavailable_records || 0;
  const readiness = total ? Math.round(((rated + notes + priced) / (total * 3)) * 100) : 0;

  return (
    <section className="glass-panel space-y-6 p-5">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h3 className="font-display text-2xl text-white">{t('dashboard.coverageTitle')}</h3>
          <p className="mt-1 max-w-xl text-sm text-slate-400">
            {t('dashboard.coverageSubtitle')}
          </p>
        </div>
        <div className="rounded-xl border border-white/5 bg-black/20 px-5 py-4">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-500">{t('dashboard.readiness')}</p>
          <div className="mt-3 flex items-end gap-3">
            <span className="font-display text-4xl text-white">{readiness}%</span>
            <span className="pb-2 text-sm text-slate-400">{t('dashboard.readinessBody')}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <CoverageMetric label={t('collection.rating')} value={rated} total={total} helper={(remaining) => remaining > 0 ? t('dashboard.ratingsMissing', { count: formatNumber(remaining) }) : t('dashboard.ratingsDone')} />
        <CoverageMetric label={t('collection.notes')} value={notes} total={total} helper={(remaining) => remaining > 0 ? t('dashboard.notesMissing', { count: formatNumber(remaining) }) : t('dashboard.notesDone')} />
        <CoverageMetric label={t('collection.price')} value={priced} total={total} helper={(remaining) => remaining > 0 ? t('dashboard.pricesMissing', {
          count: formatNumber(remaining),
          pending: formatNumber(pendingValues),
          failed: formatNumber(failedValues),
          unavailable: formatNumber(unavailableValues)
        }) : t('dashboard.pricesDone')} />
      </div>
    </section>
  );
}

function RatingsPanel({ ratings }: { ratings: number[] }) {
  const { locale, t } = useI18n();
  const total = ratings.reduce((sum, count) => sum + count, 0);
  const rated = total - ratings[0];
  const points = ratings.reduce((sum, count, stars) => sum + count * stars, 0);

  return (
    <section className="glass-panel min-w-0 p-5" aria-labelledby="ratings-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="ratings-title" className="font-display text-xl text-white">{t('dashboard.yourRatings')}</h2>
          <p className="mt-1 text-sm text-slate-400">
            {rated ? t('dashboard.ratingsSummary', { count: formatNumber(rated) }) : t('dashboard.firstRating')}
          </p>
        </div>
        {rated > 0 && (
          <p className="text-2xl font-semibold tabular-nums text-brand-200">
            <span className="sr-only">{t('dashboard.ownScore')} </span>
            {(points / rated).toLocaleString(locale, { maximumFractionDigits: 2 })} <span aria-hidden="true">★</span>
          </p>
        )}
      </div>
      <div className="mt-3">
        {[5, 4, 3, 2, 1, 0].map(stars => (
          <Link to={`/collection?rating=${stars}`} key={stars}
            className="grid min-h-9 grid-cols-[5.5rem_1fr_auto] items-center gap-3 rounded-lg px-1 text-sm tabular-nums text-stone-200 transition hover:bg-white/5">
            {stars ? <span className="tracking-wider text-brand-300">
              <span className="sr-only">{t('collection.ratingValue', { value: stars })}</span>
              <span aria-hidden="true">{'★'.repeat(stars)}</span>
            </span> : <span className="text-xs text-stone-300">{t('collection.unrated')}</span>}
            <span className="h-2 overflow-hidden rounded-full bg-white/5">
              <span className={`block h-full rounded-full ${stars ? 'bg-brand-400' : 'bg-stone-500'}`}
                style={{ width: `${total ? ratings[stars] * 100 / total : 0}%` }} />
            </span>
            <span className="min-w-[4ch] text-right">{formatNumber(ratings[stars])}</span>
          </Link>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-400">{t('dashboard.ratingsHint')}</p>
    </section>
  );
}

function RadarSummaryPanel({ radar }: { radar: DashboardRadarSummary }) {
  const { t } = useI18n();
  return (
    <section className="glass-panel min-w-0 p-5" aria-labelledby="radar-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="radar-title" className="font-display text-xl text-white">{t('dashboard.radarTitle')}</h2>
        <Link to="/radar" className="text-sm font-medium text-brand-200 hover:text-brand-100">
          {t('dashboard.radarOpen')}
        </Link>
      </div>
      <p className="mt-1 text-sm text-slate-400">{t(radar.totalWanted ? 'dashboard.radarBody' : 'dashboard.emptyWantlist')}</p>
      {radar.totalWanted > 0 && <div className="mt-5 grid grid-cols-2 gap-3">
        {RADAR_SUMMARY_METRICS.map(({ labelKey, valueKey, to }) => (
          <Link key={labelKey} to={to}
            className="min-w-0 rounded-xl border border-white/5 bg-black/20 p-3 transition hover:border-brand-300/40 hover:bg-white/5 sm:p-4">
            <p className="text-xs uppercase tracking-wide text-slate-400">{t(labelKey)}</p>
            <p className="mt-2 font-display text-2xl tabular-nums text-white sm:text-3xl">{formatNumber(radar[valueKey])}</p>
          </Link>
        ))}
      </div>}
    </section>
  );
}

function Dashboard() {
  const { accountUnavailable, discogsConfigured, currency } = useAuth();
  const { locale, t } = useI18n();
  const navigate = useNavigate();
  const toast = useToast();
  const { stats, loading, error, refresh } = useDashboardStats();
  const [milestoneLabel, setMilestoneLabel] = useState('');
  const milestoneTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownErrorRef = useRef('');
  useDocumentTitle(t('nav.dashboard'));

  function openCollectionFilter(key: string, value: string) {
    if (!value) {
      return;
    }

    navigate(`/collection?${new URLSearchParams({ [key]: value }).toString()}`);
  }

  useEffect(() => () => {
    if (milestoneTimeoutRef.current) {
      window.clearTimeout(milestoneTimeoutRef.current);
    }
  }, []);

  useEffect(() => {
    if (!stats) {
      return;
    }

    const total = stats.totals.total_records || 0;
    const milestone = getMilestone(total);
    const milestoneKey = milestone ? `discographic-milestone-${milestone}` : '';

    if (milestone && !window.sessionStorage.getItem(milestoneKey)) {
      window.sessionStorage.setItem(milestoneKey, '1');
      setMilestoneLabel(t('dashboard.milestone', { count: formatNumber(milestone) }));
    }
  }, [stats, t]);

  useEffect(() => {
    if (!error) {
      shownErrorRef.current = '';
      return;
    }

    if (shownErrorRef.current === error.message) {
      return;
    }

    shownErrorRef.current = error.message;
    toast.error(t('dashboard.loadError', { error: error.message }));
  }, [error, t, toast]);

  useEffect(() => {
    if (!milestoneLabel) {
      return undefined;
    }

    milestoneTimeoutRef.current = setTimeout(() => setMilestoneLabel(''), 1800);
    return () => {
      if (milestoneTimeoutRef.current) {
        clearTimeout(milestoneTimeoutRef.current);
      }
    };
  }, [milestoneLabel]);

  const statCards = useMemo(() => {
    if (!stats) {
      return [];
    }

    return [
      {
        to: '/collection?sort=date_added&order=desc',
        label: t('dashboard.totalRecords'),
        value: formatNumber(stats.totals.total_records || 0),
        detail: t('dashboard.months', { count: stats.growth.length }),
      },
      {
        to: '/collection?sort=estimated_value&order=desc',
        label: t('dashboard.collectionValue'),
        value: stats.totals.total_value ? formatCurrency(stats.totals.total_value, currency) : '-',
        detail: t('dashboard.pricedHint', {
          priced: formatNumber(stats.totals.priced_records), total: formatNumber(stats.totals.total_records),
        }),
      },
      {
        to: stats.artists[0] ? '/collection?' + new URLSearchParams({ artist: stats.artists[0].artist }) : '/collection',
        label: t('dashboard.topArtist'),
        value: stats.artists[0]?.artist || '-',
        detail: stats.artists[0] ? t('dashboard.records', { count: formatNumber(stats.artists[0].count) }) : undefined,
      },
      {
        to: stats.genres[0] ? '/collection?' + new URLSearchParams({ genre: stats.genres[0].name }) : '/collection',
        label: t('dashboard.topGenre'),
        value: stats.genres[0]?.name || '-',
        detail: stats.genres[0] ? t('dashboard.records', { count: formatNumber(stats.genres[0].count) }) : undefined,
      },
    ];
  }, [currency, stats, t]);

  const achievements = useMemo(() => buildAchievements(stats, t, locale), [stats, t, locale]);

  if (accountUnavailable) {
    return (
      <section className="glass-panel p-8 text-center">
        <p className="text-sm uppercase tracking-[0.14em] text-brand-200">{t('settings.accountTitle')}</p>
        <h1 className="mt-3 font-display text-4xl text-white">{t('dashboard.accountUnavailableTitle')}</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-slate-400">
          {t('dashboard.accountUnavailableBody')}
        </p>
        <Link to="/settings" className="primary-button mt-6 inline-flex">{t('dashboard.goSettings')}</Link>
      </section>
    );
  }

  if (!discogsConfigured) {
    return (
      <section className="glass-panel p-8 text-center">
         <p className="text-sm uppercase tracking-[0.14em] text-brand-200">{t('settings.accountTitle')}</p>
         <h1 className="mt-3 font-display text-4xl text-white">{t('dashboard.configureTitle')}</h1>
         <p className="mx-auto mt-3 max-w-xl text-sm text-slate-400">
           {t('dashboard.configureBody')}
         </p>
         <Link to="/settings" className="primary-button mt-6 inline-flex">{t('dashboard.goSettings')}</Link>
       </section>
    );
  }

  // Background refreshes (after a sync or price review) keep the current dashboard on screen.
  if (loading && !stats) {
    return <DashboardSkeleton />;
  }

  if (!stats && error) {
    return <LoadErrorPanel message={t('dashboard.loadError', { error: error.message })} onRetry={() => { void refresh(); }} />;
  }

  if (!stats) {
    return <div className="glass-panel p-10 text-center text-slate-300">{t('dashboard.noStats')}</div>;
  }

  const welcome = (
    <section className="grid items-stretch gap-4 sm:gap-6 xl:grid-cols-[1.4fr_0.9fr] [&>*]:min-w-0">
      <WelcomePanel stats={stats} />

      <SyncButton onSyncComplete={() => { void refresh(); }} disabled={!discogsConfigured} />
    </section>
  );
  const valuePanel = (
    <Suspense fallback={<ChartsFallback panels={1} className="grid" />}>
      <CollectionValuePanel value={stats.collectionValue} onUpdated={() => { void refresh(); }} />
    </Suspense>
  );

  if (!stats.totals.total_records) {
    return (
      <div className="space-y-4 sm:space-y-6">
        {welcome}
        <RadarSummaryPanel radar={stats.radar} />
        {valuePanel}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {milestoneLabel ? <ConfettiBurst label={milestoneLabel} onDone={() => setMilestoneLabel('')} /> : null}

      {welcome}

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {statCards.map((card) => <StatCard key={card.label} {...card} />)}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <RatingsPanel ratings={stats.ratings} />
        <RadarSummaryPanel radar={stats.radar} />
      </div>

      {valuePanel}

      <CommunityPanel community={stats.community} onUpdated={() => { void refresh(); }} />

      <ConditionBreakdown conditions={stats.conditions} folders={stats.folders} />

      <Suspense fallback={<ChartsFallback panels={6} className="grid gap-6 xl:grid-cols-2" />}>
        <DashboardCharts stats={stats} onFilter={openCollectionFilter} />
      </Suspense>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr] [&>*]:min-w-0">
        <div className="glass-panel p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xl text-slate-50">{t('dashboard.marketplaceTop')}</h3>
              <p className="text-sm text-slate-400">{t('dashboard.marketplaceDesc')}</p>
            </div>
            <Link to="/collection" className="text-sm text-brand-200 transition hover:text-brand-100">{t('dashboard.viewCollection')}</Link>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-slate-400">
                <tr>
                  <th className="py-3 pr-4">{t('dashboard.record')}</th>
                  <th className="py-3 pr-4">{t('collection.artist')}</th>
                  <th className="py-3 pr-4">{t('collection.year')}</th>
                    <th className="py-3 text-right">{t('dashboard.minPrice')}</th>
                </tr>
              </thead>
              <tbody>
                {stats.topValue.length > 0 ? (
                  stats.topValue.map((release) => (
                    <tr key={release.id} className="border-t border-white/5 text-slate-200">
                      <td className="py-3 pr-4">
                        <Link to={`/release/${release.id}`} className="transition hover:text-brand-200">{release.title}</Link>
                      </td>
                      <td className="py-3 pr-4">{release.artist}</td>
                      <td className="py-3 pr-4">{release.year || '-'}</td>
                      <td className="py-3 text-right tabular-nums text-slate-100">{formatCurrency(release.estimated_value, currency)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="border-t border-white/5 py-6 text-center text-sm text-slate-400">
                      {t('dashboard.noValues')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-panel p-5">
          <h3 className="font-display text-xl text-slate-50">{t('dashboard.artistLeaderboard')}</h3>
          <p className="mb-4 text-sm text-slate-400">{t('dashboard.artistLeaderboardDesc')}</p>
          <div className="space-y-1.5">
            {stats.artists.slice(0, 10).map((artist, index) => (
              <Link
                key={artist.artist}
                to={`/collection?${new URLSearchParams({ artist: artist.artist }).toString()}`}
                className="flex items-center justify-between rounded-xl border border-white/5 bg-white/3 px-3 py-2 transition hover:border-brand-300/40 hover:bg-white/[0.07]"
              >
                <div className="flex min-w-0 items-center gap-3 transition hover:text-brand-200">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/5 text-xs tabular-nums text-slate-300">{index + 1}</span>
                  <span className="truncate font-medium text-slate-100" title={artist.artist}>{artist.artist}</span>
                </div>
                <span className="ml-2 shrink-0 text-sm text-slate-400">{t('dashboard.records', { count: formatNumber(artist.count) })}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <CoveragePanel totals={stats.totals} />

      <RandomReleaseCard />

      <AchievementsPanel achievements={achievements} />
    </div>
  );
}

export default Dashboard;
