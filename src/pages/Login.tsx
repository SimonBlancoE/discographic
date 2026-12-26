import { useState, type FormEvent } from 'react';
import { useAuth } from '../lib/AuthContext';
import { getErrorMessage } from '../lib/errors';
import { useI18n } from '../lib/I18nContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useToast } from '../lib/ToastContext';

function Login() {
  const { login } = useAuth();
  const { locale, setLocale, t } = useI18n();
  const toast = useToast();
  useDocumentTitle(t('login.submit'));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(username, password);
    } catch (error) {
      const message = getErrorMessage(error, t('login.error'));
      setError(message);
      toast.error(message, t('login.denied'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md items-center px-4 py-10">
      <form onSubmit={handleSubmit} className="glass-panel w-full min-w-0 space-y-5 bg-[radial-gradient(ellipse_at_10%_0%,rgba(209,164,90,.085),transparent_60%)] p-5 sm:p-8">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-display text-base font-semibold text-white sm:text-lg">
              <img src="/favicon.svg" alt="" className="size-7 sm:size-9" />
              {t('app.name')}
            </p>
            <select aria-label={t('language.label')} value={locale} onChange={(event) => setLocale(event.target.value)} className="rounded-full border border-white/10 bg-white/5 px-2 py-2 text-sm text-slate-200">
              <option value="es" className="bg-slate-950">{t('language.es')}</option>
              <option value="en" className="bg-slate-950">{t('language.en')}</option>
            </select>
          </div>
          <h1 className="mt-6 font-display text-2xl font-semibold text-pretty text-white min-[380px]:text-3xl sm:text-4xl">{t('login.title')}</h1>
          <p className="mt-2 text-sm text-slate-400">{t('login.subtitle')}</p>
        </div>

        <label className="block space-y-2 text-sm text-slate-300">
          <span>{t('login.username')}</span>
          <input name="username" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
        </label>

        <label className="block space-y-2 text-sm text-slate-300">
          <span>{t('login.password')}</span>
          <input type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
        </label>

        {error && <div role="alert" className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</div>}

        <button type="submit" disabled={submitting} className="primary-button w-full disabled:opacity-60">
          {submitting ? t('login.submitting') : t('login.submit')}
        </button>
      </form>
    </div>
  );
}

export default Login;
