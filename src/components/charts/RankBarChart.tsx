import type { NamedCountRow } from '../../../shared/contracts/dashboardStats.js';
import { formatNumber } from '../../lib/format';
import { useI18n } from '../../lib/I18nContext';

function RankBarChart({ data, limit = 10, onSelect }: {
  data: NamedCountRow[];
  limit?: number;
  onSelect?: (value: string) => void;
}) {
  const { t } = useI18n();
  const rows = data.slice(0, limit);
  const max = Math.max(1, ...rows.map(row => row.count));
  if (!rows.length) return <p className="text-sm text-slate-400">{t('dashboard.chartEmpty')}</p>;

  return (
    <ol className="space-y-1">
      {rows.map(({ name, count }) => (
        <li key={name}>
          <button type="button" disabled={!onSelect} onClick={() => onSelect?.(name)}
            className="group relative flex min-h-9 w-full items-center justify-between gap-3 overflow-hidden rounded-lg bg-white/3 px-3 py-1 text-left text-sm text-stone-100 enabled:hover:bg-white/10">
            <span className="absolute inset-y-0 left-0 rounded-r-md border-r-2 border-brand-300/70 bg-brand-400/15 group-hover:bg-brand-400/25"
              style={{ width: `${100 * count / max}%` }} />
            <span className="relative wrap-anywhere">{name}</span>
            <span className="relative font-medium tabular-nums text-brand-100">{formatNumber(count)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export default RankBarChart;
