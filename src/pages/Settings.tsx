import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../lib/api';
import { useAuth } from '../lib/AuthContext';
import { useDashboardStats } from '../lib/DashboardStatsContext';
import { getErrorMessage } from '../lib/errors';
import { useI18n } from '../lib/I18nContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { formatDate } from '../lib/format';
import { useToast } from '../lib/ToastContext';
import type { AccountResponse, NormalizedUser } from '../../shared/contracts/account.js';

function AdminPanel() {
  const toast = useToast();
  const { t } = useI18n();
  const [users, setUsers] = useState<NormalizedUser[]>([]);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [resetUserId, setResetUserId] = useState<number | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState('');
  const [resetting, setResetting] = useState(false);
  const { user: currentUser } = useAuth();

  async function loadUsers() {
    try {
      const result = await api.listUsers();
      setUsers(result.users || []);
    } catch (error) {
      setAdminError(getErrorMessage(error, t('client.networkError')));
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setAdminError('');
    try {
      await api.createUser({ username: newUsername, password: newPassword });
      setNewUsername('');
      setNewPassword('');
      toast.success(t('settings.userCreated'));
      await loadUsers();
    } catch (error) {
      setAdminError(getErrorMessage(error, t('client.networkError')));
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(userId: number, username: string) {
    if (!window.confirm(t('settings.deleteConfirm', { username }))) {
      return;
    }

    setAdminError('');
    try {
      await api.deleteUser(userId);
      toast.success(t('settings.userDeleted', { username }));
      await loadUsers();
    } catch (error) {
      setAdminError(getErrorMessage(error, t('client.networkError')));
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>, user: NormalizedUser) {
    event.preventDefault();

    if (resetPassword !== resetPasswordConfirm) {
      setAdminError(t('settings.passwordMismatch'));
      return;
    }

    setResetting(true);
    setAdminError('');
    try {
      const result = await api.resetUserPassword(user.id, { password: resetPassword });
      setResetUserId(null);
      setResetPassword('');
      setResetPasswordConfirm('');
      toast.success(result.message || t('settings.userPasswordReset', { username: user.username }));
    } catch (error) {
      setAdminError(getErrorMessage(error, t('client.networkError')));
    } finally {
      setResetting(false);
    }
  }

  function startReset(userId: number) {
    setAdminError('');
    setResetUserId(userId);
    setResetPassword('');
    setResetPasswordConfirm('');
  }

  function cancelReset() {
    setResetUserId(null);
    setResetPassword('');
    setResetPasswordConfirm('');
  }

  return (
    <section className="glass-panel space-y-5 p-6">
      <div>
        <h3 className="font-display text-2xl text-white">{t('settings.adminTitle')}</h3>
        <p className="mt-1 text-sm text-slate-400">{t('settings.adminSubtitle')}</p>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-white/5">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-900/80 text-slate-400">
            <tr>
              <th className="px-4 py-3">{t('login.username')}</th>
              <th className="px-4 py-3">{t('settings.role')}</th>
              <th className="px-4 py-3">{t('settings.created')}</th>
              <th className="px-4 py-3 text-right">{t('settings.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <Fragment key={user.id}>
                <tr className="border-t border-white/5 text-slate-200">
                  <td className="px-4 py-3 font-medium">{user.username}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${user.role === 'admin' ? 'bg-brand-500/20 text-brand-200' : 'bg-white/5 text-slate-400'}`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-400">{formatDate(user.created_at)}</td>
                  <td className="px-4 py-3 text-right">
                    {user.id !== currentUser?.id ? (
                      <div className="flex justify-end gap-4">
                        <button
                          type="button"
                          onClick={() => startReset(user.id)}
                          className="text-sm text-brand-200 transition hover:text-brand-100"
                        >
                          {t('settings.resetPassword')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(user.id, user.username)}
                          className="text-sm text-rose-300 transition hover:text-rose-100"
                        >
                          {t('settings.delete')}
                        </button>
                      </div>
                    ) : (
                      <span className="text-sm text-slate-500">{t('settings.you')}</span>
                    )}
                  </td>
                </tr>

                {resetUserId === user.id ? (
                  <tr className="border-t border-white/5 bg-white/5">
                    <td colSpan={4} className="px-4 py-4">
                      <form onSubmit={(event) => handleResetPassword(event, user)} className="grid gap-3 md:grid-cols-[1fr_1fr_auto_auto] md:items-end">
                        <label className="space-y-1 text-sm text-slate-300">
                          <span>{t('settings.newPassword')}</span>
                          <input type="password" name="new-password" autoComplete="new-password" required value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} placeholder={t('settings.passwordMin')} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
                        </label>
                        <label className="space-y-1 text-sm text-slate-300">
                          <span>{t('settings.confirmPassword')}</span>
                          <input type="password" name="confirm-password" autoComplete="new-password" required value={resetPasswordConfirm} onChange={(e) => setResetPasswordConfirm(e.target.value)} placeholder={t('settings.passwordMin')} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
                        </label>
                        <button type="submit" disabled={resetting} className="primary-button disabled:opacity-60">
                          {resetting ? t('settings.changingPassword') : t('settings.resetPassword')}
                        </button>
                        <button type="button" onClick={cancelReset} className="secondary-button">
                          {t('settings.cancel')}
                        </button>
                      </form>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleCreate} className="flex flex-col gap-3 rounded-2xl border border-white/5 bg-white/5 p-4 sm:flex-row sm:items-end">
        <label className="flex-1 space-y-1 text-sm text-slate-300">
          <span>{t('settings.newUser')}</span>
          <input name="username" autoComplete="username" required value={newUsername} onChange={(e) => setNewUsername(e.target.value)} placeholder={t('settings.newUserPlaceholder')} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
        </label>
        <label className="flex-1 space-y-1 text-sm text-slate-300">
          <span>{t('login.password')}</span>
          <input type="password" name="new-password" autoComplete="new-password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={t('settings.passwordMin')} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
        </label>
        <button type="submit" disabled={creating} className="primary-button disabled:opacity-60">
          {creating ? t('settings.creatingUser') : t('settings.createUser')}
        </button>
      </form>
      {adminError && <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{adminError}</div>}
    </section>
  );
}

function PasswordPanel() {
  const toast = useToast();
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      const message = t('settings.passwordMismatch');
      setError(message);
      toast.error(message);
      return;
    }

    setSaving(true);
    try {
      const result = await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success(result.message || t('settings.passwordChanged'));
    } catch (nextError) {
      const message = getErrorMessage(nextError, t('client.networkError'));
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="glass-panel space-y-5 p-6">
      <div>
        <h3 className="font-display text-2xl text-white">{t('settings.passwordTitle')}</h3>
        <p className="mt-1 text-sm text-slate-400">{t('settings.passwordSubtitle')}</p>
      </div>

      <label className="block space-y-2 text-sm text-slate-300">
        <span>{t('settings.currentPassword')}</span>
        <input type="password" name="current-password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
      </label>

      <label className="block space-y-2 text-sm text-slate-300">
        <span>{t('settings.newPassword')}</span>
        <input type="password" name="new-password" autoComplete="new-password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={t('settings.passwordMin')} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
      </label>

      <label className="block space-y-2 text-sm text-slate-300">
        <span>{t('settings.confirmPassword')}</span>
        <input type="password" name="confirm-password" autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={t('settings.passwordMin')} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
      </label>

      {error && <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">{error}</div>}

      <button type="submit" disabled={saving} className="primary-button disabled:opacity-60">
        {saving ? t('settings.changingPassword') : t('settings.changePassword')}
      </button>
    </form>
  );
}

function Settings() {
  const toast = useToast();
  const { t } = useI18n();
  const { logout, refreshAccount, isAdmin } = useAuth();
  useDocumentTitle(t('nav.settings'));
  const { refresh: refreshDashboardStats } = useDashboardStats();
  const [discogsUsername, setDiscogsUsername] = useState('');
  const [newToken, setNewToken] = useState('');
  const [connection, setConnection] = useState<AccountResponse | null>(null);
  const [showSync, setShowSync] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function refreshAccountViews() {
    await Promise.allSettled([refreshAccount(), refreshDashboardStats()]);
  }

  useEffect(() => {
    let active = true;
    setError('');
    api.getAccount().then(account => {
      if (!active) return;
      setDiscogsUsername(account.discogsUsername);
      setConnection(account);
    }).catch(nextError => {
      if (active) setError(getErrorMessage(nextError, t('client.networkError')));
    });
    return () => { active = false; };
  }, [attempt]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connection || saving) return;
    if (connection.tokenConfigured && (discogsUsername.trim() !== connection.discogsUsername || newToken.trim())
        && !window.confirm(t('settings.accountChangeConfirm'))) return;
    setSaving(true);
    setShowSync(false);
    setError('');
    try {
      const account = await api.updateAccount({ discogsUsername, discogsToken: newToken });
      setShowSync(account.cacheReset || !connection.tokenConfigured);
      setConnection(account);
      setDiscogsUsername(account.discogsUsername);
      setNewToken('');
      await refreshAccountViews();
      toast.success(account.message || t('settings.saved'));
    } catch (nextError) {
      const message = getErrorMessage(nextError, t('settings.saveError'));
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleResetCollection() {
    if (!window.confirm(t('settings.resetConfirm'))) return;

    try {
      const result = await api.resetCollection();
      await refreshAccountViews();
      toast.success(result.message || t('settings.saved'));
    } catch (nextError) {
      const message = getErrorMessage(nextError, t('client.networkError'));
      setError(message);
      toast.error(message);
    }
  }

  return (
    <div className="space-y-6">
      <section className="glass-panel p-6">
        <p className="text-sm uppercase tracking-[0.14em] text-brand-200">{t('nav.settings')}</p>
        <h1 className="mt-2 font-display text-4xl text-white">{t('settings.title')}</h1>
        <p className="mt-2 text-sm text-slate-400">{t('settings.subtitle')}</p>
      </section>

      <form onSubmit={handleSave} className="glass-panel space-y-5 p-6">
        <div>
          <h3 className="font-display text-2xl text-white">{t('settings.accountTitle')}</h3>
          <p className="mt-1 text-sm text-slate-400">{t('settings.accountSubtitle')}</p>
        </div>

        <label className="block space-y-2 text-sm text-slate-300">
          <span>{t('settings.discogsUser')}</span>
          <input required disabled={!connection || saving} value={discogsUsername} onChange={(e) => setDiscogsUsername(e.target.value)} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
        </label>

        <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">
          {connection?.tokenConfigured ? t('settings.currentToken', { token: connection.tokenPreview }) : (
            <a className="text-brand-200 underline" href="https://www.discogs.com/settings/developers" target="_blank" rel="noreferrer">{t('settings.tokenLink')}</a>
          )}
        </div>

        <label className="block space-y-2 text-sm text-slate-300">
          <span>{connection?.tokenConfigured ? t('settings.newTokenOptional') : t('settings.discogsToken')}</span>
          <input type="password" autoComplete="off" required={!connection?.tokenConfigured} disabled={!connection || saving} value={newToken} onChange={(e) => setNewToken(e.target.value)} className="w-full rounded-2xl border border-white/10 bg-slate-950/60 px-4 py-3 outline-hidden focus:border-brand-300" />
        </label>

        {error && <div role="alert" className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
          {error}
          {!connection && <button className="ml-2 underline" type="button" onClick={() => setAttempt(key => key + 1)}>{t('app.errorRetry')}</button>}
        </div>}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!connection || saving} className="primary-button disabled:opacity-60">
            {saving ? t('settings.saving') : t('settings.save')}
          </button>
          {showSync && <Link to="/" className="secondary-button">{t('settings.openSync')}</Link>}
        </div>
      </form>

      <PasswordPanel />

      <section className="glass-panel flex flex-wrap items-center justify-between gap-4 p-6 sm:flex-nowrap">
        <div>
          <h3 className="font-display text-2xl text-white">{t('settings.resetTitle')}</h3>
          <p className="mt-1 text-sm text-slate-400">{t('settings.resetSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={handleResetCollection}
          className="secondary-button text-rose-300 hover:text-rose-100"
        >
          {t('settings.reset')}
        </button>
      </section>

      {isAdmin && <AdminPanel />}

      <section className="glass-panel flex flex-wrap items-center justify-between gap-4 p-6 sm:flex-nowrap">
        <div>
          <h3 className="font-display text-2xl text-white">{t('settings.sessionTitle')}</h3>
          <p className="mt-1 text-sm text-slate-400">{t('settings.sessionSubtitle')}</p>
        </div>
        <button type="button" onClick={logout} className="secondary-button">{t('app.logout')}</button>
      </section>
    </div>
  );
}

export default Settings;
