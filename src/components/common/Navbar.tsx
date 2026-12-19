import React, { useEffect, useRef, useState } from 'react';
import { FileText, Globe, Home, LogOut, LogIn, Settings, Sparkles, Star, UserRound, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../utils/errors';
import type { AdminDashboardPage } from '../dashboard/DashboardView';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  onOpenSignInPage: () => void;
  onOpenAiForm: () => void;
  adminPage: AdminDashboardPage;
  onAdminPageChange: (page: AdminDashboardPage) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  onOpenSignInPage,
  onOpenAiForm,
  adminPage,
  onAdminPageChange
}) => {
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showUserMenu) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowUserMenu(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showUserMenu]);

  const handleSignOut = async () => {
    setShowUserMenu(false);
    try {
      await signOut();
    } catch (error) {
      showToast(getErrorMessage(error, 'Failed to sign out.'), 'error');
    }
  };

  const isAdminDashboard = user?.role === 'admin' && currentView === 'dashboard';
  const userInitials = user?.fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(namePart => namePart.charAt(0).toUpperCase())
    .join('') || user?.email.charAt(0).toUpperCase() || '?';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className={`w-full px-4 ${isAdminDashboard ? '' : 'mx-auto max-w-7xl sm:px-6 lg:px-8'}`}>
        <div className="relative flex h-16 items-center justify-between">
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="group flex items-center gap-2.5 text-left focus:outline-none"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white shadow-sm transition group-hover:border-teal-300">
                <img src="/logo.png" alt="" className="h-full w-full rounded-lg object-contain" />
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight text-slate-900 transition-colors group-hover:text-teal-800">AuraForm</span>
                <p className="hidden text-xs text-slate-500 transition-colors group-hover:text-teal-700 sm:block">Forms & Event Registrations</p>
              </div>
            </button>

            <nav
              className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 md:flex"
              aria-label="Dashboard navigation"
            >
              {user?.role === 'admin' && currentView === 'dashboard' && [
                { id: 'home', label: 'Home', icon: Home },
                { id: 'favorites', label: 'Favorites', icon: Star },
                { id: 'drafts', label: 'Drafts', icon: FileText },
                { id: 'published', label: 'Published', icon: Globe }
              ].map(item => {
                const Icon = item.icon;
                const isActive = adminPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onAdminPageChange(item.id as AdminDashboardPage)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200'
                        : 'text-slate-600 hover:bg-teal-50 hover:text-teal-800'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
              {user && currentView === 'dashboard' && (
                <button
                  type="button"
                  onClick={onOpenAiForm}
                  className="ml-1 inline-flex items-center gap-1.5 rounded-md border border-teal-300 bg-teal-600 px-2.5 py-1.5 text-sm font-bold text-white shadow-sm transition hover:border-teal-500 hover:bg-teal-700"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Create with AI</span>
                </button>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative" ref={menuRef}>
              {user ? (
                <button
                  type="button"
                  onClick={() => setShowUserMenu(open => !open)}
                  aria-label="Open profile menu"
                  aria-haspopup="menu"
                  aria-expanded={showUserMenu}
                  className="flex items-center justify-center rounded-full border border-teal-200 bg-teal-50 p-1.5 transition hover:bg-teal-100 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-700 text-[10px] font-bold tracking-wide text-white">
                    {userInitials}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenSignInPage}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-teal-800 transition hover:border-teal-300 hover:bg-teal-50"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign In</span>
                </button>
              )}

              {showUserMenu && user && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="animate-in fade-in slide-in-from-top-1 absolute right-0 z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl"
                >
                  {[
                    { id: 'profile', label: 'Profile', icon: UserRound },
                    { id: 'settings', label: 'Settings', icon: Settings },
                    { id: 'accounts', label: 'Accounts', icon: Users }
                  ].map(item => {
                    const Icon = item.icon;
                    const isActive = currentView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => {
                          setShowUserMenu(false);
                          onNavigate(item.id);
                        }}
                        className={`group flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                          isActive
                            ? 'bg-teal-50 text-teal-900'
                            : 'text-slate-700 hover:bg-teal-50 hover:text-teal-800'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 transition-colors ${
                          isActive ? 'text-teal-700' : 'text-slate-400 group-hover:text-teal-700'
                        }`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  <div className="mt-1 border-t border-slate-100 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-rose-700 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
