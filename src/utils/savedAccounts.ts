const SAVED_ACCOUNTS_KEY = 'auraform:saved-accounts';

export const loadSavedAccounts = (): string[] => {
  const stored = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
  if (!stored) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    throw new Error('Saved account list is invalid. Remove it from browser storage and try again.');
  }

  if (!Array.isArray(parsed) || parsed.some(email => typeof email !== 'string')) {
    throw new Error('Saved account list is invalid. Remove it from browser storage and try again.');
  }

  return Array.from(new Set(parsed.map(email => email.trim().toLowerCase()).filter(Boolean)));
};

export const saveAccounts = (emails: string[]): void => {
  const normalizedEmails = Array.from(
    new Set(emails.map(email => email.trim().toLowerCase()).filter(Boolean))
  );
  window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(normalizedEmails));
};

export const rememberAccount = (email: string): void => {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return;

  const savedAccounts = loadSavedAccounts();
  if (!savedAccounts.includes(normalizedEmail)) {
    saveAccounts([...savedAccounts, normalizedEmail]);
  }
};
