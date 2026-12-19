import React, { useState } from 'react';
import {
  Crown,
  Globe,
  Heart,
  Home,
  LayoutGrid,
  MessageSquare,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { AppScreen } from '../types/jisr';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';
import { JisrLogo } from './JisrLogo';
import { AccountDrawer, GiftModal } from './Dialogs';
import { QuickTourModal } from './QuickTourModal';
import { CelebrationOverlay } from './CelebrationOverlay';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    lang,
    toggleLanguage,
    screen,
    setScreen,
    goHome,
    user,
    activeNeighborhood,
    activeMembership,
    signIn,
    toasts,
    dismissToast,
  } = useJisr();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const canSupervise = Boolean(
    user?.isPlatformAdmin ||
      user?.role === 'supervisor' ||
      activeMembership?.roleInNeighborhood === 'supervisor' ||
      (activeNeighborhood && user && activeNeighborhood.supervisorUserId === user.id),
  );

  const navItems: {
    id: AppScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    action: () => void;
  }[] = [
    { id: 'home', label: pick(lang, 'الرئيسية', 'Home'), icon: Home, action: goHome },
    { id: 'hub', label: pick(lang, 'الحي', 'District'), icon: LayoutGrid, action: () => setScreen('hub') },
    { id: 'messages', label: pick(lang, 'الرسائل', 'Messages'), icon: MessageSquare, action: () => setScreen('messages') },
    { id: 'rewards', label: pick(lang, 'التقدير', 'Thanks'), icon: Heart, action: () => setScreen('rewards') },
    { id: 'plans', label: pick(lang, 'العضوية', 'Plans'), icon: Crown, action: () => setScreen('plans') },
  ];

  const desktopLinks = canSupervise
    ? [
        ...navItems.slice(0, 4),
        { id: 'supervisor' as AppScreen, label: pick(lang, 'الإشراف', 'Supervisor'), icon: ShieldCheck, action: () => setScreen('supervisor') },
      ]
    : navItems;

  const mobileTabs = desktopLinks;

  const isNavActive = (id: AppScreen) => {
    if (id === 'home') return screen === 'home' || screen === 'welcome';
    if (id === 'messages') return screen === 'messages' || screen === 'chat' || screen === 'rating';
    return screen === id;
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
      {/* Calm 3-zone Top Header */}
      <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-[#E5E7EB]">
        <div className="max-w-6xl h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={goHome}
            className="cursor-pointer shrink-0 whitespace-nowrap jisr-interactive"
            aria-label={pick(lang, 'الرئيسية', 'Home')}
          >
            <JisrLogo variant="navy" size="sm" lang={lang} />
          </button>

          <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
            {desktopLinks.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className={`min-h-[44px] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                    active
                      ? 'text-[#0F172A] border-[#0F172A]'
                      : 'text-[#64748B] border-transparent hover:text-[#0F172A]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[38px] px-3 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer jisr-interactive"
            >
              <Globe className="w-3.5 h-3.5 text-[#64748B]" />
              <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer jisr-interactive"
              >
                <User className="w-4 h-4" />
                <span>{pick(lang, 'حسابي', 'Account')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signIn()}
                className="min-h-[38px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer jisr-interactive"
              >
                {pick(lang, 'دخول', 'Sign in')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-24 md:pb-12">
        {children}
      </main>

      {/* Minimal Footer */}
      <footer className="hidden md:block border-t border-[#E5E7EB] bg-white">
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>{pick(lang, 'جسر · تعاون موثوق بين الجيران', 'Jisr · Trusted neighborhood help')}</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setScreen('policies')}
              className="hover:text-[#0F172A] font-medium cursor-pointer"
            >
              {pick(lang, 'الشروط والخصوصية', 'Terms & Privacy')}
            </button>
            <button
              type="button"
              onClick={() => setScreen('plans')}
              className="hover:text-[#0F172A] font-medium cursor-pointer"
            >
              {pick(lang, 'العضوية', 'Membership')}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] grid grid-cols-5 items-center px-1"
        aria-label="Mobile navigation"
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.action}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                active ? 'text-[#0F172A]' : 'text-[#64748B]'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-[#0F172A]' : ''}`} />
              <span className="text-[11px] font-semibold whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toasts */}
      <div
        className={`fixed bottom-20 md:bottom-6 ${lang === 'ar' ? 'left-4' : 'right-4'} w-[calc(100%-2rem)] sm:w-88 z-50 flex flex-col gap-2 pointer-events-none`}
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const toneClasses =
            toast.tone === 'green'
              ? 'bg-[#15803D] text-white'
              : toast.tone === 'danger'
              ? 'bg-[#B91C1C] text-white'
              : toast.tone === 'blue'
              ? 'bg-[#1D4ED8] text-white'
              : 'bg-[#0F172A] text-white';
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto rounded-xl px-4 py-3 shadow-lg flex items-start justify-between gap-3 jisr-enter ${toneClasses}`}
            >
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-semibold">{toast.title}</p>
                {toast.body && <p className="text-xs text-white/90 break-words">{toast.body}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="min-w-[28px] min-h-[28px] rounded flex items-center justify-center hover:bg-white/15 cursor-pointer shrink-0"
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      <AccountDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <GiftModal />
      <QuickTourModal />
      <CelebrationOverlay />
    </div>
  );
};
