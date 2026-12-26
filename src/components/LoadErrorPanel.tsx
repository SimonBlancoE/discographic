import { useI18n } from '../lib/I18nContext';

/** A failed load is not an empty result: say so and offer a retry instead of an empty state. */
function LoadErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();

  return (
    <div role="alert" className="glass-panel flex flex-col items-center gap-3 p-10 text-center">
      <p className="font-display text-xl text-white">{t('app.errorTitle')}</p>
      <p className="max-w-md wrap-anywhere text-sm text-slate-300">{message}</p>
      <button type="button" className="secondary-button" onClick={onRetry}>
        {t('app.errorRetry')}
      </button>
    </div>
  );
}

export default LoadErrorPanel;
