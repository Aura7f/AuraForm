import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, KeyRound, Mail, Moon, Sun, Trash2, UserRound, Users } from 'lucide-react';
import { UserProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../utils/errors';
import { loadSavedAccounts, saveAccounts } from '../../utils/savedAccounts';

export type AppTheme = 'light' | 'dark';
export type AppFontSize = 'small' | 'medium' | 'large';

interface AccountPageProps {
  onBack: () => void;
}

interface AccountPageHeaderProps extends AccountPageProps {
  title: string;
  description: string;
  icon: React.ElementType;
}

const AccountPageHeader: React.FC<AccountPageHeaderProps> = ({
  onBack,
  title,
  description,
  icon: Icon
}) => (
  <header className="flex flex-col items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
    <button
      type="button"
      onClick={onBack}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-teal-200 hover:bg-teal-50 hover:text-teal-800"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      Dashboard
    </button>
    <div className="flex items-center gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
    </div>
  </header>
);

export const ProfilePage: React.FC<AccountPageProps & { user: UserProfile | null }> = ({
  user,
  onBack
}) => {
  const { updateProfile, verifyAndUpdatePassword, isSupabaseLive } = useAuth();
  const { showToast } = useToast();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [nameMenuOpen, setNameMenuOpen] = useState(false);
  const [passwordMenuOpen, setPasswordMenuOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setFullName(user?.fullName || '');
  }, [user?.fullName]);

  const handleProfileUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!fullName.trim()) {
      showToast('Full name cannot be empty.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile(fullName);
      setNameMenuOpen(false);
      showToast('Profile name updated successfully.', 'success');
    } catch (error) {
      showToast(getErrorMessage(error, 'Failed to update your profile name.'), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!oldPassword) {
      showToast('Enter your old password.', 'error');
      return;
    }
    if (newPassword.length < 8) {
      showToast('Use a new password with at least 8 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('The new passwords do not match.', 'error');
      return;
    }
    if (newPassword === oldPassword) {
      showToast('The new password must be different from the old password.', 'error');
      return;
    }

    setSavingPassword(true);
    try {
      await verifyAndUpdatePassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMenuOpen(false);
      showToast('Password changed successfully.', 'success');
    } catch (error) {
      showToast(getErrorMessage(error, 'Failed to change your password.'), 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AccountPageHeader
        onBack={onBack}
        title="Profile"
        description="Manage your profile and password."
        icon={UserRound}
      />
      {user ? (
        <>
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-4 border-b border-slate-100 p-5">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-teal-700 text-lg font-bold text-white">
                {user.fullName.trim().charAt(0).toUpperCase() || user.email.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold text-slate-900">{user.fullName}</h2>
                <p className="text-xs capitalize text-slate-500">{user.role}</p>
              </div>
            </div>
            <dl className="divide-y divide-slate-100 px-5">
              <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Username</dt>
                <dd className="text-sm font-medium text-slate-800">{user.fullName}</dd>
              </div>
              <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
                <dt className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Mail className="h-3.5 w-3.5" />
                  Email
                </dt>
                <dd className="break-all text-sm font-medium text-slate-800">{user.email}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setNameMenuOpen(open => !open)}
              aria-expanded={nameMenuOpen}
              className="group flex w-full items-center gap-3 p-5 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                <UserRound className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-slate-900">Change Username</span>
                <span className="mt-1 block text-sm text-slate-500">Update the name shown in your AuraForm profile.</span>
              </span>
              <ChevronDown className={`h-5 w-5 text-slate-400 transition-transform ${
                nameMenuOpen ? 'rotate-180 text-teal-700' : 'group-hover:text-teal-700'
              }`} />
            </button>
            {nameMenuOpen && (
              <div className="border-t border-slate-100 p-5">
                {!isSupabaseLive ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    Profile updates are available when connected to Supabase.
                  </p>
                ) : (
                  <form onSubmit={handleProfileUpdate} className="space-y-3">
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold text-slate-700">Username</span>
                      <input
                        type="text"
                        value={fullName}
                        onChange={event => setFullName(event.target.value)}
                        autoComplete="name"
                        maxLength={100}
                        required
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={savingProfile || fullName.trim() === user.fullName.trim()}
                      className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {savingProfile ? 'Saving...' : 'Save username'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setPasswordMenuOpen(open => !open)}
              aria-expanded={passwordMenuOpen}
              className="group flex w-full items-center gap-3 p-5 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                <KeyRound className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold text-slate-900">Change Password</span>
                <span className="mt-1 block text-sm text-slate-500">Verify your old password before setting a new one.</span>
              </span>
              <ChevronDown className={`h-5 w-5 text-slate-400 transition-transform ${
                passwordMenuOpen ? 'rotate-180 text-teal-700' : 'group-hover:text-teal-700'
              }`} />
            </button>
            {passwordMenuOpen && (
              <div className="border-t border-slate-100 p-5">
                {!isSupabaseLive ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    Password changes are available when connected to Supabase.
                  </p>
                ) : (
                  <form onSubmit={handlePasswordChange} className="space-y-3">
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold text-slate-700">Old password</span>
                      <input
                        type="password"
                        value={oldPassword}
                        onChange={event => setOldPassword(event.target.value)}
                        autoComplete="current-password"
                        required
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold text-slate-700">New password</span>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={event => setNewPassword(event.target.value)}
                        autoComplete="new-password"
                        minLength={8}
                        required
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold text-slate-700">Confirm new password</span>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={event => setConfirmPassword(event.target.value)}
                        autoComplete="new-password"
                        minLength={8}
                        required
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {savingPassword ? 'Updating...' : 'Update password'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>
        </>
      ) : (
        <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
          Sign in to view your profile.
        </p>
      )}
    </div>
  );
};

interface SettingsPageProps extends AccountPageProps {
  theme: AppTheme;
  onThemeChange: (theme: AppTheme) => void;
  fontSize: AppFontSize;
  onFontSizeChange: (fontSize: AppFontSize) => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  theme,
  onThemeChange,
  fontSize,
  onFontSizeChange,
  onBack
}) => {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AccountPageHeader
        onBack={onBack}
        title="Settings"
        description="Manage your display preferences."
        icon={KeyRound}
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900">Appearance</h2>
          <p className="mt-1 text-sm text-slate-500">Choose a light or dark theme for AuraForm.</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3" role="group" aria-label="Theme preference">
          {([
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon }
          ] as const).map(option => {
            const Icon = option.icon;
            const isSelected = theme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onThemeChange(option.id)}
                aria-pressed={isSelected}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  isSelected
                    ? 'border-teal-300 bg-teal-50 text-teal-900 ring-2 ring-teal-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {option.label}
                {isSelected && <Check className="h-4 w-4" />}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900">Font size</h2>
          <p className="mt-1 text-sm text-slate-500">Choose how large text appears across AuraForm.</p>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Font size preference">
          {([
            { id: 'small', label: 'Small' },
            { id: 'medium', label: 'Medium' },
            { id: 'large', label: 'Large' }
          ] as const).map(option => {
            const isSelected = fontSize === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onFontSizeChange(option.id)}
                aria-pressed={isSelected}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-sm font-semibold transition sm:px-4 ${
                  isSelected
                    ? 'border-teal-300 bg-teal-50 text-teal-900 ring-2 ring-teal-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-teal-200 hover:bg-teal-50 hover:text-teal-800'
                }`}
              >
                {option.label}
                {isSelected && <Check className="h-4 w-4" />}
              </button>
            );
          })}
        </div>
      </section>

    </div>
  );
};

interface AccountsPageProps extends AccountPageProps {
  user: UserProfile | null;
  onSwitchAccount: (email?: string) => void;
}

export const AccountsPage: React.FC<AccountsPageProps> = ({ user, onSwitchAccount, onBack }) => {
  const { showToast } = useToast();
  const [accounts, setAccounts] = useState<string[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = loadSavedAccounts();
      const currentEmail = user?.email.trim().toLowerCase();
      if (currentEmail && !saved.includes(currentEmail)) {
        saved.push(currentEmail);
        saveAccounts(saved);
      }
      setAccounts(saved);
      setStorageError(null);
    } catch (error) {
      const message = getErrorMessage(error, 'Could not load saved accounts on this device.');
      setStorageError(message);
      showToast(message, 'error');
    }
  }, [user?.email]);

  const handleRemoveAccount = (email: string) => {
    try {
      const updated = accounts.filter(account => account !== email);
      saveAccounts(updated);
      setAccounts(updated);
    } catch (error) {
      showToast(getErrorMessage(error, 'Could not remove the saved account.'), 'error');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AccountPageHeader
        onBack={onBack}
        title="Accounts"
        description="Switch between accounts saved on this device."
        icon={Users}
      />
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Saved accounts</h2>
            <p className="mt-1 text-sm text-slate-500">
              Only email addresses are saved. You&apos;ll need to enter your password to switch.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSwitchAccount()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-teal-800"
          >
            <Users className="h-3.5 w-3.5" />
            Add account
          </button>
        </div>

        {storageError ? (
          <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {storageError}
          </p>
        ) : accounts.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
            No saved accounts yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {accounts.map(email => {
              const isCurrentAccount = email === user?.email.trim().toLowerCase();
              return (
                <li key={email} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-800">
                      <Mail className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="break-all text-sm font-medium text-slate-800">{email}</p>
                      {isCurrentAccount && (
                        <p className="mt-0.5 text-[11px] font-semibold text-teal-700">Current account</p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!isCurrentAccount && (
                      <button
                        type="button"
                        onClick={() => onSwitchAccount(email)}
                        className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100"
                      >
                        Switch
                      </button>
                    )}
                    {!isCurrentAccount && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAccount(email)}
                        aria-label={`Remove ${email} from saved accounts`}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
