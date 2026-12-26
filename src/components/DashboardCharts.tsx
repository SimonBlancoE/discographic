import type { ReactNode } from 'react';
import type { DashboardStats } from '../../shared/contracts/dashboardStats.js';
import { useI18n } from '../lib/I18nContext';
import DecadeChart from './charts/DecadeChart';
import FormatChart from './charts/FormatChart';
import GenreChart from './charts/GenreChart';
import GrowthChart from './charts/GrowthChart';
import LabelChart from './charts/LabelChart';
import StylesChart from './charts/StylesChart';

function ChartCard({ title, description, hint, children }: {
  title: string;
  description: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="glass-panel min-w-0 p-5">
      <div className="mb-4">
        <h3 className="font-display text-xl text-slate-50">{title}</h3>
        <p className="mt-1 text-sm text-slate-400">{description}</p>
        {hint ? <p className="mt-2 text-xs text-slate-500">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * The chart grid lives in its own lazily loaded module so the charting library does not block
 * the first paint of the dashboard's greeting, stats and sync controls.
 */
function DashboardCharts({ stats, onFilter }: {
  stats: DashboardStats;
  onFilter: (key: string, value: string) => void;
}) {
  const { t } = useI18n();

  return (
    <section className="grid gap-6 xl:grid-cols-2">
      <ChartCard title={t('dashboard.genres')} description={t('dashboard.genresDesc')} hint={t('dashboard.tapHint')}><GenreChart data={stats.genres} onSelect={(value) => onFilter('genre', value)} /></ChartCard>
      <ChartCard title={t('dashboard.decadesTitle')} description={t('dashboard.decadesDesc')} hint={t('dashboard.chartBarHint')}><DecadeChart data={stats.decades} onSelect={value => onFilter('decade', value.replace(/s$/, ''))} /></ChartCard>
      <ChartCard title={t('dashboard.formatsTitle')} description={t('dashboard.formatsDesc')} hint={t('dashboard.tapHint')}><FormatChart data={stats.formats} onSelect={value => onFilter('format', value)} /></ChartCard>
      <ChartCard title={t('dashboard.labelsTitle')} description={t('dashboard.labelsDesc')} hint={t('dashboard.labelHint')}><LabelChart data={stats.labels} onSelect={(value) => onFilter('label', value)} /></ChartCard>
      <ChartCard title={t('dashboard.stylesTitle')} description={t('dashboard.stylesDesc')} hint={t('dashboard.styleHint')}><StylesChart data={stats.styles} onSelect={(value) => onFilter('style', value)} /></ChartCard>
      <ChartCard title={t('dashboard.growthTitle')} description={t('dashboard.growthDesc')}><GrowthChart data={stats.growth} /></ChartCard>
    </section>
  );
}

export default DashboardCharts;
