import type { ReleasePagination } from '../../shared/contracts/release.js';
import { COLLECTION_PAGE_LIMIT } from '../lib/collectionTableState';
import { formatNumber } from '../lib/format';
import { useI18n } from '../lib/I18nContext';
import Icon from './Icon';

const sizes = [COLLECTION_PAGE_LIMIT, 50, 100];

export function readPaging(params: URLSearchParams) {
  const page = Number(params.get('page'));
  const limit = Number(params.get('limit'));
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    limit: sizes.includes(limit) ? limit : COLLECTION_PAGE_LIMIT,
  };
}

type Props = {
  pagination: ReleasePagination;
  onChange: (page: number, limit: number) => void;
  busy?: boolean;
  compact?: boolean;
};

export default function Pagination({ pagination, onChange, busy, compact }: Props) {
  const { t } = useI18n();
  const { page, limit, total, totalPages } = pagination;
  const first = (page - 1) * limit + 1;
  if (!total || (compact && total <= sizes[0])) return null;
  const disabled = 'disabled:cursor-default disabled:opacity-35';
  const pageLabel = t('collection.page', { page, total: totalPages });

  return (
    <nav className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm text-slate-400" aria-label={t('collection.pagination')}>
      <div className="flex flex-wrap items-center gap-3">
        <span aria-live={compact ? 'polite' : undefined} className="tabular-nums">
          {compact ? t('collection.pageRange', {
            first: formatNumber(first), last: formatNumber(Math.min(page * limit, total)), total: formatNumber(total),
          }) : pageLabel}
        </span>
        {compact ? (
          <label className="flex items-center gap-2">
            {t('collection.pageSize')}
            <select
              className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-slate-100"
              value={limit}
              disabled={busy}
              onChange={event => {
                const size = Number(event.target.value);
                onChange(Math.floor((first - 1) / size) + 1, size);
              }}
            >
              {sizes.map(size => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        ) : null}
      </div>
      {totalPages > 1 ? (
        <div className="flex max-w-full flex-wrap items-center justify-center gap-1">
          <button type="button" className={`icon-button max-[380px]:size-8 ${disabled}`} disabled={busy || page <= 1}
            aria-label={t('collection.first')} title={t('collection.first')} onClick={() => onChange(1, limit)}>
            <span aria-hidden="true" className="text-xl leading-none">«</span>
          </button>
          <button type="button" className={`${compact ? 'icon-button' : 'secondary-button max-sm:p-2'} max-[380px]:size-8 ${disabled}`}
            disabled={busy || page <= 1} aria-label={t('collection.previous')} title={t('collection.previous')}
            onClick={() => onChange(page - 1, limit)}>
            <Icon name="chevronLeft" size={16} />
            {!compact && <span className="hidden sm:inline">{t('collection.previous')}</span>}
          </button>
          {compact && <form className="flex items-center gap-1.5 sm:px-1" noValidate onSubmit={event => {
            event.preventDefault();
            const input = event.currentTarget.elements.namedItem('page') as HTMLInputElement;
            const requested = input.valueAsNumber;
            const next = Number.isInteger(requested) ? Math.min(totalPages, Math.max(1, requested)) : page;
            input.value = String(next);
            if (next !== page) onChange(next, limit);
          }}>
            <input key={`${page}-${limit}-${totalPages}`} className="w-12 appearance-none rounded-lg sm:w-16 [&::-webkit-inner-spin-button]:appearance-none border border-white/15 bg-black/20 py-1.5 text-center text-slate-100 tabular-nums"
              aria-label={t('collection.jump')} title={pageLabel} disabled={busy} type="number" inputMode="numeric"
              name="page" min="1" max={totalPages} defaultValue={page} onFocus={event => event.target.select()} />
            <span className="tabular-nums">/ {totalPages}</span>
            <button type="submit" className="rounded-md px-1.5 py-2 font-medium text-brand-200 hover:bg-white/5" disabled={busy}>
              {t('collection.jumpSubmit')}
            </button>
          </form>}
          <button type="button" className={`${compact ? 'icon-button' : 'primary-button max-sm:p-2'} max-[380px]:size-8 ${disabled}`}
            disabled={busy || page >= totalPages} aria-label={t('collection.next')} title={t('collection.next')}
            onClick={() => onChange(page + 1, limit)}>
            {!compact && <span className="hidden sm:inline">{t('collection.next')}</span>}
            <Icon name="chevronRight" size={16} />
          </button>
          <button type="button" className={`icon-button max-[380px]:size-8 ${disabled}`} disabled={busy || page >= totalPages}
            aria-label={t('collection.last')} title={t('collection.last')} onClick={() => onChange(totalPages, limit)}>
            <span aria-hidden="true" className="text-xl leading-none">»</span>
          </button>
        </div>
      ) : null}
    </nav>
  );
}
