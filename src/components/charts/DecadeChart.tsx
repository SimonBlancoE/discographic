import type { NamedCountRow } from '../../../shared/contracts/dashboardStats.js';
import { formatNumber } from '../../lib/format';
import { useI18n } from '../../lib/I18nContext';

function DecadeChart({ data, onSelect }: { data: NamedCountRow[]; onSelect: (value: string) => void }) {
  const { t } = useI18n();
  if (!data.length) return <p className="text-sm text-slate-400">{t('dashboard.chartEmpty')}</p>;
  const max = Math.max(1, ...data.map(row => row.count));

  return (
    <div className="flex overflow-x-auto pb-2">
      {data.map(({ name, count }) => (
        <button key={name} type="button" onClick={() => onSelect(name)}
          className="group flex min-w-14 flex-1 flex-col items-center rounded-lg py-3 text-xs tabular-nums transition hover:bg-white/5 focus-visible:-outline-offset-2">
          <span className="flex h-56 w-full flex-col items-center justify-end gap-2 border-b border-white/10">
            <span className="font-medium text-stone-100">{formatNumber(count)}</span>
            <span className="w-7 rounded-t bg-brand-400/80 transition group-hover:bg-brand-300"
              style={{ height: `${Math.max(1, 84 * count / max)}%` }} />
          </span>
          <span className="mt-2 text-stone-300">{name}</span>
        </button>
      ))}
    </div>
  );
}

export default DecadeChart;
