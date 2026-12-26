import { memo } from 'react';
import { Link } from 'react-router';
import { hasPricedMarketplaceValue } from '../../shared/contracts/marketplace.js';
import type { CollectionRelease } from '../../shared/contracts/release.js';
import type { Currency } from '../../shared/currency.js';
import { formatCompactNumber, formatCurrency, joinNames } from '../lib/format';
import { useI18n } from '../lib/I18nContext';
import type { UpdateReleasePatch } from '../lib/types';
import ConditionBadge from './ConditionBadge';
import CoverImage from './CoverImage';
import StarRating from './StarRating';

type GridProps = {
  releases: CollectionRelease[];
  currency: Currency;
  onUpdate: (release: CollectionRelease, patch: UpdateReleasePatch) => Promise<void>;
};

const ReleaseCard = memo(function ReleaseCard({ release, currency, onUpdate }: Omit<GridProps, 'releases'> & { release: CollectionRelease }) {
  const { t } = useI18n();
  const cover = release.id && release.cover_url ? `/api/media/cover/${release.id}?variant=wall` : null;
  const edition = [release.year, release.formats.length && joinNames(release.formats)].filter(Boolean).join(' · ');
  const name = `${release.artist} – ${release.title}`;

  return (
    <article className="release-card min-w-0">
      <Link to={`/release/${release.id}`} aria-label={name} className="group flex flex-1 flex-col focus-visible:outline-offset-[-3px]">
        <div className="release-card__cover overflow-hidden">
          <CoverImage src={cover} fallbackSrc={release.cover_url} alt="" loading="lazy" decoding="async" placeholderClassName="h-full w-full" />
          {release.media_condition && (
            <div className="absolute bottom-2 left-2 rounded-md bg-black/75">
              <ConditionBadge value={release.media_condition} kind="media" />
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 px-2.5 pt-2.5 sm:px-3 sm:pt-3">
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-white group-hover:text-brand-100" title={release.title}>{release.title}</p>
          <p className="truncate text-[13px] text-slate-300" title={release.artist}>{release.artist}</p>
          <div className="mt-auto flex items-center justify-between gap-2 pt-1.5 text-xs text-slate-400">
            <span className="truncate" title={edition}>{edition || '—'}</span>
            {hasPricedMarketplaceValue(release) ? (
              <span className="shrink-0 font-medium text-brand-100">{formatCurrency(release.estimated_value, currency)}</span>
            ) : release.community_want ? (
              <span className="shrink-0 text-brand-200/80" title={t('collection.demand')}>♥ {formatCompactNumber(release.community_want)}</span>
            ) : null}
          </div>
        </div>
      </Link>
      <div className="mt-2 flex justify-center border-t border-white/5 bg-white/2 px-1 py-1">
        <StarRating compact label={`${t('collection.rating')} · ${name}`} value={release.rating} onChange={rating => onUpdate(release, { rating })} />
      </div>
    </article>
  );
});

function ReleaseGrid({ releases, currency, onUpdate }: GridProps) {
  return (
    <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,156px),1fr))] sm:gap-4 sm:[grid-template-columns:repeat(auto-fill,minmax(184px,1fr))]">
      {releases.map(release => (
        <ReleaseCard key={release.id} release={release} currency={currency} onUpdate={onUpdate} />
      ))}
    </div>
  );
}

export default memo(ReleaseGrid);
