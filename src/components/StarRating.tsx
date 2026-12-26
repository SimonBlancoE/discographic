import { useState } from 'react';
import { useI18n } from '../lib/I18nContext';
import Icon from './Icon';

type RatingProps = {
  value?: number;
  onChange?: (value: number) => void | Promise<unknown>;
  readonly?: boolean;
  compact?: boolean;
  label?: string;
};

function StarRating({ value = 0, onChange, readonly = false, compact = false, label }: RatingProps) {
  const { t } = useI18n();
  const [hover, setHover] = useState(0);
  const [pending, setPending] = useState<number | null>(null);
  const locked = readonly || !onChange || pending != null;
  const displayed = pending ?? value;
  const size = compact ? 'h-8 min-w-6 flex-1 text-lg' : 'h-10 w-9 text-2xl';

  async function change(rating: number) {
    if (locked || rating === value) return;
    setHover(0);
    setPending(rating);
    try {
      await onChange(rating);
    } finally {
      setPending(null);
    }
  }

  return (
    <div role="group" aria-label={label || t('collection.rating')} aria-busy={pending != null}
      className={`flex items-center ${compact ? 'w-full max-w-48' : 'gap-0.5'} ${pending != null ? 'opacity-65' : ''}`}>
      {[1, 2, 3, 4, 5].map(star => {
        const active = star <= (hover || displayed);
        const description = t('collection.ratingValue', { value: star });
        return (
          <button key={star} type="button" disabled={locked}
            onMouseEnter={() => !locked && setHover(star)}
            onMouseLeave={() => setHover(0)}
            onFocus={() => !locked && setHover(star)}
            onBlur={() => setHover(0)}
            onClick={() => change(star)}
            className={`rounded-md leading-none transition enabled:hover:bg-white/5 ${size}`}
            aria-label={description} title={description} aria-pressed={star <= displayed}>
            <span aria-hidden="true" className={active ? 'text-amber-300' : 'text-slate-500'}>{active ? '★' : '☆'}</span>
          </button>
        );
      })}
      <button type="button" data-export-ignore disabled={locked || !displayed} aria-label={t('collection.clearRating')}
        title={t('collection.clearRating')} onClick={() => change(0)}
        className={`inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-white/5 hover:text-white ${size} ${!displayed && pending == null ? 'invisible' : ''}`}>
        <Icon name="x" size={compact ? 14 : 17} />
      </button>
      {pending != null && <span className="sr-only" role="status">{t('collection.saving')}</span>}
    </div>
  );
}

export default StarRating;
