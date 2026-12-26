import { Link } from 'react-router';
import { memo, useMemo, useState, type ReactNode } from 'react';
import { getMarketplaceStatusLabelKey, hasPricedMarketplaceValue } from '../../shared/contracts/marketplace.js';
import type { CollectionRelease } from '../../shared/contracts/release.js';
import type { Currency } from '../../shared/currency.js';
import { formatCompactNumber, formatCurrency, joinNames } from '../lib/format';
import { useI18n } from '../lib/I18nContext';
import { COLUMNS, type ColumnId } from '../lib/columns';
import StarRating from './StarRating';
import CoverImage from './CoverImage';
import ConditionBadge from './ConditionBadge';
import type { CollectionEditHandler, Translate } from '../lib/types';

export type SortOrder = 'asc' | 'desc';

export type TableSortColumn = 'artist' | 'title' | 'year' | 'rating' | 'date_added' | 'estimated_value' | 'listing_price_eur' | 'community_want' | 'community_have';

type SortProps = {
  sortBy: TableSortColumn;
  sortOrder: SortOrder;
  onSort: (column: TableSortColumn) => void;
};

type CellContext = {
  t: Translate;
  onUpdate: CollectionEditHandler;
  currency: Currency;
};

type Renderer = {
  header: (t: Translate, sortProps: SortProps) => ReactNode;
  cell: (release: CollectionRelease, context: CellContext) => ReactNode;
  cellClass?: string;
};

function NotesInput({ value, onCommit }: { value: string; onCommit: (value: string) => Promise<boolean> }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save() {
    if (saving || draft == null) return;
    if (draft.trim() === value.trim()) {
      setDraft(null);
      setFailed(false);
      return;
    }
    setSaving(true);
    const saved = await onCommit(draft);
    if (saved) setDraft(null);
    setFailed(!saved);
    setSaving(false);
  }

  return (
    <>
      <textarea
        rows={1}
        value={draft ?? value}
        readOnly={saving}
        aria-invalid={failed}
        onChange={(event) => { setDraft(event.target.value); setFailed(false); }}
        onBlur={() => { if (!failed) void save(); }}
        placeholder={t('collection.notePlaceholder')}
        aria-label={t('collection.notes')}
        className="field-input field-sizing-content max-h-28 min-h-0 resize-none py-1.5 leading-snug aria-invalid:border-rose-400"
      />
      {saving ? <span role="status" className="text-xs text-slate-400">{t('collection.saving')}</span> : failed && (
        <div role="alert" className="mt-1 text-xs text-rose-200">
          {t('release.notesRetry')}{' '}
          <button type="button" className="py-1 text-brand-200 underline" onClick={save}>{t('app.errorRetry')}</button>
        </div>
      )}
    </>
  );
}

function getSortIndicator(active: boolean, sortOrder: SortOrder): string {
  if (!active) {
    return '↕';
  }

  return sortOrder === 'asc' ? '↑' : '↓';
}

function SortButton({ label, column, sortBy, sortOrder, onSort }: {
  label: string;
  column: TableSortColumn;
  sortBy: TableSortColumn;
  sortOrder: SortOrder;
  onSort: (column: TableSortColumn) => void;
}) {
  const active = sortBy === column;
  return (
    <button type="button" onClick={() => onSort(column)} className={`flex items-center gap-1 ${active ? 'text-brand-200' : 'text-slate-300'}`}>
      <span>{label}</span>
      <span aria-hidden="true">{getSortIndicator(active, sortOrder)}</span>
    </button>
  );
}

function getAriaSort(sortColumn: string | undefined, sortBy: TableSortColumn, sortOrder: SortOrder): 'ascending' | 'descending' | undefined {
  if (!sortColumn || sortColumn !== sortBy) {
    return undefined;
  }

  return sortOrder === 'asc' ? 'ascending' : 'descending';
}

function MarketplaceValue({ release, currency, t }: { release: CollectionRelease; currency: Currency; t: Translate }) {
  if (hasPricedMarketplaceValue(release)) {
    return <span className="text-brand-100">{formatCurrency(release.estimated_value, currency)}</span>;
  }

  return <span className="text-xs text-slate-500">{t(getMarketplaceStatusLabelKey(release.marketplace_status))}</span>;
}

const RENDERERS: Record<ColumnId, Renderer> = {
  cover: {
    header: (t) => t('collection.cover'),
    cell: (release, { t }) => {
      const localCoverUrl = release.id && release.cover_url ? `/api/media/cover/${release.id}?variant=wall` : null;
      return (
        <Link to={`/release/${release.id}`} aria-label={`${release.artist} – ${release.title}`} className="cover-peek-trigger relative block h-12 w-12 overflow-visible rounded-xl">
          <span className="block h-12 w-12 overflow-hidden rounded-xl bg-slate-900/80 shadow-[0_8px_20px_rgba(0,0,0,0.35)]">
            <CoverImage src={localCoverUrl} fallbackSrc={release.cover_url} alt="" loading="lazy" className="h-full w-full object-cover" placeholderClassName="h-full w-full" />
          </span>
          {localCoverUrl ? (
            <span className="cover-peek absolute left-16 top-1/2 z-20 hidden w-40 -translate-y-1/2 rounded-2xl border border-white/10 bg-slate-950/90 p-2 shadow-[0_24px_60px_rgba(2,6,23,0.48)] backdrop-blur-xl lg:block">
               <img loading="lazy" decoding="async" src={localCoverUrl} alt={t('collection.coverExpanded', { title: release.title })} className="aspect-square w-full rounded-[16px] object-cover" />
            </span>
          ) : null}
        </Link>
      );
    },
  },
  artist: {
    header: (t, sortProps) => <SortButton label={t('collection.artist')} column="artist" {...sortProps} />,
    cell: (release) => <span className="font-medium text-slate-50">{release.artist}</span>,
    cellClass: 'min-w-36',
  },
  title: {
    cellClass: 'min-w-40',
    header: (t, sortProps) => <SortButton label={t('collection.titleColumn')} column="title" {...sortProps} />,
    cell: (release) => (
      <Link to={`/release/${release.id}`} className="transition hover:text-brand-200">
        {release.title}
      </Link>
    ),
  },
  year: {
    header: (t, sortProps) => <SortButton label={t('collection.year')} column="year" {...sortProps} />,
    cell: (release) => <span className="text-slate-300">{release.year || '-'}</span>,
  },
  genre: {
    cellClass: 'min-w-28',
    header: (t) => t('collection.genre'),
    cell: (release) => <span className="text-slate-300">{joinNames(release.genres)}</span>,
  },
  format: {
    cellClass: 'min-w-24',
    header: (t) => t('collection.format'),
    cell: (release) => <span className="text-slate-300">{joinNames(release.formats)}</span>,
  },
  label: {
    cellClass: 'min-w-36',
    header: (t) => t('collection.label'),
    cell: (release) => <span className="text-slate-300">{joinNames(release.labels)}</span>,
  },
  rating: {
    header: (t, sortProps) => <SortButton label={t('collection.rating')} column="rating" {...sortProps} />,
    cellClass: 'min-w-44',
    cell: (release, { onUpdate, t }) => (
      <StarRating compact label={`${t('collection.rating')} · ${release.artist} – ${release.title}`} value={release.rating} onChange={(rating) => onUpdate(release, { rating })} />
    ),
  },
  notes: {
    header: (t) => t('collection.notes'),
    cell: (release, { onUpdate }) => (
      <NotesInput value={release.notes_text || ''} onCommit={(notes) => onUpdate(release, { notes })} />
    ),
    cellClass: 'min-w-[220px]',
  },
  condition: {
    cellClass: 'min-w-32',
    header: (t) => t('collection.condition'),
    cell: (release) => (
      <div className="flex flex-wrap gap-1">
        <ConditionBadge value={release.media_condition} kind="media" />
        {release.sleeve_condition ? <ConditionBadge value={release.sleeve_condition} kind="sleeve" /> : null}
      </div>
    ),
  },
  demand: {
    header: (t, sortProps) => <SortButton label={t('collection.demand')} column="community_want" {...sortProps} />,
    cell: (release, { t }) => release.community_want == null
      ? <span className="text-slate-500">-</span>
      : (
        <span className="whitespace-nowrap text-xs text-slate-300" title={t('release.communityTooltip', { have: release.community_have ?? 0, want: release.community_want })}>
          <span className="text-brand-200">♥ {formatCompactNumber(release.community_want)}</span>
          <span className="mx-1 text-slate-600">/</span>
          {formatCompactNumber(release.community_have)}
        </span>
      ),
  },
  price: {
    cellClass: 'min-w-24',
    header: (t, sortProps) => <SortButton label={t('collection.price')} column="estimated_value" {...sortProps} />,
    cell: (release, { currency, t }) => <MarketplaceValue release={release} currency={currency} t={t} />,
  },
  listingStatus: {
    header: (t) => t('collection.listingStatus'),
    cell: (release) => {
      if (!release.listing_status) return <span className="text-slate-500">-</span>;
      const color = release.listing_status === 'For Sale' ? 'text-emerald-300' : 'text-amber-300';
      return <span className={`text-xs font-medium ${color}`}>{release.listing_status}</span>;
    },
  },
  listingPrice: {
    header: (t, sortProps) => <SortButton label={t('collection.listingPrice')} column="listing_price_eur" {...sortProps} />,
    cell: (release, { currency }) => <span className="text-brand-100">{release.listing_price != null ? formatCurrency(release.listing_price, currency) : '-'}</span>,
  },
};

function CollectionTable({
  releases,
  sortBy,
  sortOrder,
  onSort,
  onUpdate,
  visibleColumns,
  currency = 'EUR',
}: {
  releases: CollectionRelease[];
  sortBy: TableSortColumn;
  sortOrder: SortOrder;
  onSort: (column: TableSortColumn) => void;
  onUpdate: CollectionEditHandler;
  visibleColumns: ColumnId[];
  currency?: Currency;
}) {
  const { t } = useI18n();
  const sortProps = useMemo(() => ({ sortBy, sortOrder, onSort }), [onSort, sortBy, sortOrder]);
  const visibleColumnSet = useMemo(() => new Set(visibleColumns), [visibleColumns]);
  const activeColumns = useMemo(
    () => COLUMNS.filter((column) => visibleColumnSet.has(column.id)),
    [visibleColumnSet]
  );

  return (
    <div className="glass-panel overflow-hidden">
      <div className="overflow-x-auto" role="region" aria-label={t('collection.viewTable')} tabIndex={0}>
        <table className="min-w-full text-left text-sm [&_td]:max-w-72 [&_td]:wrap-anywhere">
          <thead className="border-b border-white/5 bg-white/2 text-xs uppercase tracking-[0.12em] text-slate-400">
            <tr>
              {activeColumns.map((col) => (
                <th key={col.id} scope="col" aria-sort={getAriaSort(col.sortColumn, sortBy, sortOrder)} className="whitespace-nowrap px-3 py-3 font-medium">
                  {RENDERERS[col.id].header(t, sortProps)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {releases.map((release) => (
              <tr key={`${release.id}-${release.instance_id}`} className="border-t border-white/5 align-middle text-slate-200 transition hover:bg-white/3">
                {activeColumns.map((col) => (
                  <td key={col.id} className={`px-3 py-2.5 ${RENDERERS[col.id].cellClass || ''}`}>
                    {RENDERERS[col.id].cell(release, { t, onUpdate, currency })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default memo(CollectionTable);
