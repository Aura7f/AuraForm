import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { UserProfile } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { rememberAccount } from '../utils/savedAccounts';

export const DESIGNATED_ADMIN_EMAIL = 'auraform27@gmail.com';

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  authError: string | null;
  isSupabaseLive: boolean;
  isRealSession: boolean;
  signInWithEmailPassword: (email: string, password: string) => Promise<void>;
  signUpWithEmailPassword: (email: string, password: string, fullName: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<void>;
  updateProfile: (fullName: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  verifyAndUpdatePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isRealSession, setIsRealSession] = useState<boolean>(false);
  const isSupabaseLive = isSupabaseConfigured();

  const fetchSupabaseProfile = useCallback(async (userId: string, email: string) => {
    if (!supabase) throw new Error('Supabase authentication is not configured.');
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error(`No AuraForm profile exists for ${email}. Apply the latest Supabase migration.`);

    const liveUser: UserProfile = {
      id: data.id,
      email: data.email,
      fullName: data.full_name || data.email,
      role: data.role,
      avatarUrl: data.avatar_url
    };
    setUser(liveUser);
    setAuthError(null);
    setIsRealSession(true);
    setLoading(false);
    try {
      rememberAccount(liveUser.email);
    } catch (error) {
      console.warn('Could not save this account on the device:', error);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!isSupabaseLive || !supabase) return;

    const {
      data: { session },
      error
    } = await supabase.auth.getSession();
    if (error) throw error;
    if (!session?.user) throw new Error('Your session has expired. Sign in again to refresh your profile.');

    await fetchSupabaseProfile(session.user.id, session.user.email || '');
  }, [isSupabaseLive, fetchSupabaseProfile]);

  useEffect(() => {
    let mounted = true;
    let profileLoadTimer: number | undefined;
    if (isSupabaseLive && supabase) {
      // Safety timeout to ensure loading never hangs on slow networks
      const safetyTimer = setTimeout(() => {
        if (mounted) setLoading(false);
      }, 3000);

      // Check current session
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!mounted) return;
        clearTimeout(safetyTimer);
        if (session?.user) {
          fetchSupabaseProfile(session.user.id, session.user.email || '').catch((err) => {
            console.error('Failed to load authenticated profile:', err);
            setAuthError(err instanceof Error ? err.message : 'Failed to load your AuraForm profile.');
            setUser(null);
            setLoading(false);
          });
        } else {
          setIsRealSession(false);
          setUser(null);
          setLoading(false);
        }
      }).catch((err) => {
        if (!mounted) return;
        clearTimeout(safetyTimer);
        console.warn('Session check warning:', err);
        setLoading(false);
      });

      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (!mounted) return;
        clearTimeout(safetyTimer);
        if (session?.user) {
          window.clearTimeout(profileLoadTimer);
          profileLoadTimer = window.setTimeout(() => {
            if (!mounted) return;
            fetchSupabaseProfile(session.user.id, session.user.email || '').catch((err) => {
              console.error('Failed to load authenticated profile:', err);
              setAuthError(err instanceof Error ? err.message : 'Failed to load your AuraForm profile.');
              setUser(null);
              setLoading(false);
            });
          }, 0);
        } else if (event === 'SIGNED_OUT') {
          setIsRealSession(false);
          setUser(null);
          setAuthError(null);
          setLoading(false);
        } else {
          setLoading(false);
        }
      });

      return () => {
        mounted = false;
        clearTimeout(safetyTimer);
        window.clearTimeout(profileLoadTimer);
        subscription.unsubscribe();
      };
    } else {
      setLoading(false);
    }
  }, [isSupabaseLive, fetchSupabaseProfile]);

  const signInWithEmailPassword = async (email: string, password: string) => {
    setAuthError(null);
    if (!isSupabaseLive || !supabase) {
      throw new Error('Sign-in requires valid Supabase credentials in the project .env file.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password
    });
    if (error) throw error;
    if (data.user) {
      await fetchSupabaseProfile(data.user.id, data.user.email || email.trim());
    }
  };

  const signUpWithEmailPassword = async (email: string, password: string, fullName: string) => {
    setAuthError(null);
    if (!isSupabaseLive || !supabase) {
      throw new Error('Account creation requires valid Supabase credentials in the project .env file.');
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: window.location.href
      }
    });
    if (error) throw error;
    if (data.session && data.user) {
      await fetchSupabaseProfile(data.user.id, data.user.email || email.trim());
    }
    return !data.session;
  };

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (!isSupabaseLive || !supabase) {
      throw new Error('Google sign-in requires valid Supabase credentials in the project .env file.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.href,
        queryParams: {
          prompt: 'select_account'
        }
      }
    });
    if (error) throw error;
  };

  const updateProfile = async (fullName: string) => {
    const cleanFullName = fullName.trim();
    if (!cleanFullName) throw new Error('Full name cannot be empty.');
    if (!isSupabaseLive || !supabase) {
      throw new Error('Updating your profile requires a live Supabase session.');
    }

    const {
      data: { session },
      error: sessionError
    } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session?.user) throw new Error('Your session has expired. Sign in again.');

    const { error: profileError } = await supabase
      .from('profiles')
      .update({ full_name: cleanFullName, updated_at: new Date().toISOString() })
      .eq('id', session.user.id);
    if (profileError) throw profileError;

    const { error: authError } = await supabase.auth.updateUser({
      data: { full_name: cleanFullName }
    });
    if (authError) throw authError;

    setUser(current => current ? { ...current, fullName: cleanFullName } : current);
  };

  const updatePassword = async (password: string) => {
    if (!isSupabaseLive || !supabase) {
      throw new Error('Changing your password requires a live Supabase session.');
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  };

  const verifyAndUpdatePassword = async (oldPassword: string, newPassword: string) => {
    if (!isSupabaseLive || !supabase) {
      throw new Error('Changing your password requires a live Supabase session.');
    }
    const {
      data: { session },
      error: sessionError
    } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session?.user?.email) throw new Error('Your session has expired. Sign in again.');

    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: session.user.email,
      password: oldPassword
    });
    if (verifyError) throw new Error('The old password is incorrect.');

    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) throw updateError;
  };

  const signOut = async () => {
    if (isSupabaseLive && supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    }
    setIsRealSession(false);
    setUser(null);
    setAuthError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        isSupabaseLive,
        isRealSession,
        signInWithEmailPassword,
        signUpWithEmailPassword,
        signInWithGoogle,
        updateProfile,
        updatePassword,
        verifyAndUpdatePassword,
        signOut,
        refreshUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
