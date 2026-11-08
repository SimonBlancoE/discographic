import { useState } from 'react';
import { useI18n } from '../lib/I18nContext';

function StarRating({
  value = 0,
  onChange,
  readonly = false,
  compact = false,
}: {
  value?: number;
  onChange?: (value: number) => void;
  readonly?: boolean;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const [hover, setHover] = useState(0);

  return (
    <div role="group" aria-label={t('collection.rating')} className={`flex ${compact ? 'gap-0.5' : 'gap-1'}`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= (hover || value);
        return (
          <button
            key={star}
            type="button"
            disabled={readonly}
            onMouseEnter={() => !readonly && setHover(star)}
            onMouseLeave={() => !readonly && setHover(0)}
            onFocus={() => !readonly && setHover(star)}
            onBlur={() => !readonly && setHover(0)}
            onClick={() => onChange?.(star)}
            className={`transition ${readonly ? 'cursor-default' : 'hover:scale-110'} ${compact ? 'min-h-6 min-w-6 text-lg' : 'text-xl'}`}
            aria-label={t('collection.ratingValue', { value: star })}
            aria-pressed={star <= value}
          >
            <span aria-hidden="true" className={active ? 'text-amber-300' : 'text-slate-500'}>{active ? '★' : '☆'}</span>
          </button>
        );
      })}
    </div>
  );
}

export default StarRating;
