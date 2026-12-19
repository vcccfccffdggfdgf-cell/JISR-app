import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase';
import {
  AppScreen,
  CelebrationPayload,
  CommunityItem,
  CommunityPost,
  FontScale,
  GiftRecord,
  Language,
  MemberSummary,
  Membership,
  Neighborhood,
  POLICY_VERSION,
  PublicStats,
  RewardsDashboardData,
  SponsorRecord,
  StripeStatus,
  UiMode,
  UserProfile,
  UserRole,
} from '../types/jisr';

export interface ToastItem {
  id: string;
  title: string;
  body?: string;
  tone: 'navy' | 'green' | 'danger' | 'blue';
}

interface JisrContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  user: UserProfile | null;
  memberships: Membership[];
  activeMembership: Membership | null;
  activeNeighborhood: Neighborhood | null;
  neighborhoodStats: { memberCount: number; openItemsCount: number; completedHelpsCount: number };
  sponsors: SponsorRecord[];
  items: CommunityItem[];
  posts: CommunityPost[];
  members: MemberSummary[];
  gifts: GiftRecord[];
  rewardsData: RewardsDashboardData;
  monthlyRequestsUsed: number;
  stripeStatus: StripeStatus;
  publicStats: PublicStats;
  supportEmail: string | null;
  loadingData: boolean;

  lang: Language;
  fontScale: FontScale;
  uiMode: UiMode;
  tourOpen: boolean;
  openTour: () => void;
  closeTour: () => void;

  celebration: CelebrationPayload | null;
  triggerCelebration: (payload: CelebrationPayload) => void;
  dismissCelebration: () => void;

  screen: AppScreen;
  activeItemId: number | null;
  ratingItemId: number | null;
  toasts: ToastItem[];

  giftTarget: { userId: number; userName: string; itemId?: number | null } | null;
  openGiftModal: (target: { userId: number; userName: string; itemId?: number | null }) => void;
  closeGiftModal: () => void;

  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  setFontScale: (scale: FontScale) => void;
  setUiMode: (mode: UiMode) => void;
  setScreen: (screen: AppScreen) => void;
  goHome: () => void;

  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshMe: (keepScreen?: boolean) => Promise<void>;
  refreshNeighborhoodData: () => Promise<void>;

  updateProfile: (patch: Partial<{
    fullName: string;
    phone: string;
    age: number | null;
    avatarUrl: string | null;
    language: Language;
    fontScale: FontScale;
    uiMode: UiMode;
    activeNeighborhoodId: number | null;
    acceptTerms: boolean;
    safetyPledgeAccepted: boolean;
  }>) => Promise<{ ok: boolean; error?: string }>;

  switchRole: (role: UserRole) => Promise<{ ok: boolean; error?: string }>;

  openItemChat: (itemId: number) => void;
  openRatingForItem: (itemId: number) => void;

  verifyItemCode: (itemId: number, code: string) => Promise<{
    ok: boolean;
    error?: string;
    karmaEarned?: number;
    newBadges?: string[];
    newLevel?: number | null;
    streak?: number;
  }>;
  sendKarmaGift: (payload: {
    toUserId: number;
    giftId: string;
    note?: string;
    itemId?: number | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  redeemReward: (rewardId: string) => Promise<{ ok: boolean; error?: string }>;
  equipReward: (patch: { frameId?: string | null; titleId?: string | null }) => Promise<{ ok: boolean; error?: string }>;

  startStripeCheckout: (
    payload:
      | { kind: 'subscription'; billingCycle: 'monthly' | 'annual' }
      | { kind: 'gift'; toUserId: number; amountUsd: number; giftLabel: string; note?: string; itemId?: number | null },
  ) => Promise<{ ok: boolean; error?: string; code?: string }>;
  openStripeBillingPortal: () => Promise<{ ok: boolean; error?: string }>;

  notify: (title: string, body?: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
}

const JisrContext = createContext<JisrContextValue | null>(null);

const UI_LANG_PREF_KEY = 'jisr_ui_lang_pref';
const UI_SCALE_PREF_KEY = 'jisr_ui_scale_pref';
const UI_MODE_PREF_KEY = 'jisr_ui_mode_pref';
const TOUR_DONE_KEY = 'jisr_quick_tour_done_v1';

function readStoredLang(): Language {
  try {
    return localStorage.getItem(UI_LANG_PREF_KEY) === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

function readStoredScale(): FontScale {
  try {
    const v = localStorage.getItem(UI_SCALE_PREF_KEY);
    return v === 'large' || v === 'xlarge' ? v : 'normal';
  } catch {
    return 'normal';
  }
}

function readStoredUiMode(): UiMode {
  try {
    const v = localStorage.getItem(UI_MODE_PREF_KEY);
    return v === 'youth' || v === 'senior' ? v : 'adult';
  } catch {
    return 'adult';
  }
}

function hasSeenTour(): boolean {
  try {
    return localStorage.getItem(TOUR_DONE_KEY) === '1';
  } catch {
    return true;
  }
}

export async function compressImageToDataUrl(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export const JisrProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [neighborhoodStats, setNeighborhoodStats] = useState({
    memberCount: 0,
    openItemsCount: 0,
    completedHelpsCount: 0,
  });
  const [sponsors, setSponsors] = useState<SponsorRecord[]>([]);
  const [items, setItems] = useState<CommunityItem[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [members, setMembers] = useState<MemberSummary[]>([]);
  const [gifts, setGifts] = useState<GiftRecord[]>([]);
  const [rewardsData, setRewardsData] = useState<RewardsDashboardData>({
    weeklyHelpsCount: 0,
    weeklyDropsCount: 0,
    weeklyUniqueHelpers: 0,
    challenges: [],
    leaderboard: [],
    recentEvents: [],
  });
  const [celebration, setCelebration] = useState<CelebrationPayload | null>(null);
  const [monthlyRequestsUsed, setMonthlyRequestsUsed] = useState(0);
  const [stripeStatus, setStripeStatus] = useState<StripeStatus>({
    configured: false,
    monthlyPriceConfigured: false,
    annualPriceConfigured: false,
    webhookConfigured: false,
    mode: 'unconfigured',
  });
  const [publicStats, setPublicStats] = useState<PublicStats>({
    neighborhoodCount: 0,
    memberCount: 0,
    completedHelpsCount: 0,
    openItemsCount: 0,
  });
  const [supportEmail, setSupportEmail] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const [lang, setLangState] = useState<Language>(readStoredLang);
  const [fontScale, setFontScaleState] = useState<FontScale>(readStoredScale);
  const [uiMode, setUiModeState] = useState<UiMode>(readStoredUiMode);
  const [tourOpen, setTourOpen] = useState<boolean>(() => !hasSeenTour());

  const [screen, setScreen] = useState<AppScreen>('welcome');
  const [activeItemId, setActiveItemId] = useState<number | null>(null);
  const [ratingItemId, setRatingItemId] = useState<number | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [giftTarget, setGiftTarget] = useState<{
    userId: number;
    userName: string;
    itemId?: number | null;
  } | null>(null);

  const triggerCelebration = useCallback((payload: CelebrationPayload) => {
    setCelebration(payload);
  }, []);
  const dismissCelebration = useCallback(() => setCelebration(null), []);

  const openTour = useCallback(() => setTourOpen(true), []);
  const closeTour = useCallback(() => {
    setTourOpen(false);
    try {
      localStorage.setItem(TOUR_DONE_KEY, '1');
    } catch {
      // ignore storage failure
    }
  }, []);

  const notify = useCallback((title: string, body?: string, tone: ToastItem['tone'] = 'navy') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, title, body, tone }, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(UI_LANG_PREF_KEY, lang);
    } catch {
      // ignore storage failure
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.setAttribute('data-font-scale', fontScale);
    try {
      localStorage.setItem(UI_SCALE_PREF_KEY, fontScale);
    } catch {
      // ignore storage failure
    }
  }, [fontScale]);

  useEffect(() => {
    document.documentElement.setAttribute('data-ui-mode', uiMode);
    try {
      localStorage.setItem(UI_MODE_PREF_KEY, uiMode);
    } catch {
      // ignore storage failure
    }
  }, [uiMode]);

  const loadPublicMeta = useCallback(async () => {
    try {
      const [statsRes, policyRes] = await Promise.all([
        fetch('/api/public/stats'),
        fetch('/api/public/policies'),
      ]);
      if (statsRes.ok) {
        setPublicStats(await statsRes.json());
      }
      if (policyRes.ok) {
        const data = await policyRes.json();
        setSupportEmail(data.supportEmail || null);
        if (data.stripe) setStripeStatus(data.stripe);
      }
    } catch {
      // quiet fallback
    }
  }, []);

  useEffect(() => {
    void loadPublicMeta();
  }, [loadPublicMeta]);

  const activeMembership = useMemo(() => {
    if (!memberships.length) return null;
    if (user?.activeNeighborhoodId) {
      const match = memberships.find((m) => m.neighborhoodId === user.activeNeighborhoodId);
      if (match) return match;
    }
    return memberships.find((m) => m.approvalStatus === 'approved') || memberships[0];
  }, [memberships, user?.activeNeighborhoodId]);

  const activeNeighborhood = activeMembership?.neighborhood ?? null;

  const refreshNeighborhoodData = useCallback(
    async (explicitNbId?: number) => {
      const nbId = explicitNbId ?? activeNeighborhood?.id;
      if (!nbId || !auth.currentUser) return;
      try {
        const [overviewRes, itemsRes, postsRes, membersRes, giftsRes, rewardsRes] = await Promise.all([
          authFetch(`/api/neighborhoods/${nbId}/overview`),
          authFetch(`/api/items?neighborhoodId=${nbId}`),
          authFetch(`/api/posts?neighborhoodId=${nbId}`),
          authFetch(`/api/members?neighborhoodId=${nbId}`),
          authFetch('/api/gifts'),
          authFetch(`/api/rewards/dashboard?neighborhoodId=${nbId}`),
        ]);
        if (overviewRes.ok) {
          const ov = await overviewRes.json();
          if (ov.stats) setNeighborhoodStats(ov.stats);
          if (Array.isArray(ov.sponsors)) setSponsors(ov.sponsors);
        }
        if (itemsRes.ok) {
          const d = await itemsRes.json();
          setItems(d.items || []);
        }
        if (postsRes.ok) {
          const d = await postsRes.json();
          setPosts(d.posts || []);
        }
        if (membersRes.ok) {
          const d = await membersRes.json();
          setMembers(d.members || []);
        }
        if (giftsRes.ok) {
          const d = await giftsRes.json();
          setGifts(d.gifts || []);
        }
        if (rewardsRes.ok) {
          setRewardsData(await rewardsRes.json());
        }
      } catch (err) {
        console.error('Failed to refresh neighborhood data:', err);
      }
    },
    [activeNeighborhood?.id],
  );

  const refreshMe = useCallback(
    async (keepScreen = false) => {
      if (!auth.currentUser) return;
      setLoadingData(true);
      try {
        const res = await authFetch('/api/me');
        if (!res.ok) {
          throw new Error('Unable to load your account.');
        }
        const data = await res.json();
        const loadedUser: UserProfile = data.user;
        const loadedMemberships: Membership[] = data.memberships || [];
        setUser(loadedUser);
        setMemberships(loadedMemberships);
        setMonthlyRequestsUsed(data.monthlyRequestsUsed ?? 0);
        if (data.stripe) setStripeStatus(data.stripe);

        if (loadedUser.language === 'ar' || loadedUser.language === 'en') {
          setLangState(loadedUser.language);
        }
        if (loadedUser.fontScale) {
          setFontScaleState(loadedUser.fontScale);
        }
        if (loadedUser.uiMode === 'youth' || loadedUser.uiMode === 'senior' || loadedUser.uiMode === 'adult') {
          setUiModeState(loadedUser.uiMode);
        }

        const primaryM =
          loadedMemberships.find((m) => m.neighborhoodId === loadedUser.activeNeighborhoodId) ||
          loadedMemberships.find((m) => m.approvalStatus === 'approved') ||
          loadedMemberships[0] ||
          null;

        if (!keepScreen) {
          const needsTerms =
            !loadedUser.acceptedTermsVersion ||
            loadedUser.acceptedTermsVersion !== POLICY_VERSION ||
            !loadedUser.fullName;
          if (needsTerms || loadedMemberships.length === 0) {
            setScreen('onboarding');
          } else if (primaryM && primaryM.approvalStatus === 'pending' && !loadedUser.isPlatformAdmin) {
            setScreen('pending');
          } else {
            setScreen('home');
          }
        }

        if (primaryM && (primaryM.approvalStatus === 'approved' || loadedUser.isPlatformAdmin)) {
          await refreshNeighborhoodData(primaryM.neighborhoodId);
        }
      } catch (error) {
        console.error('refreshMe error:', error);
        notify(
          lang === 'ar' ? 'تعذّر تحميل بيانات الحساب' : 'Could not load account data',
          error instanceof Error ? error.message : undefined,
          'danger',
        );
      } finally {
        setLoadingData(false);
      }
    },
    [lang, notify, refreshNeighborhoodData],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        await refreshMe(false);

        const params = new URLSearchParams(window.location.search);
        const stripeStatusParam = params.get('stripe_status');
        const sessionId = params.get('session_id');
        if (stripeStatusParam) {
          window.history.replaceState({}, '', window.location.pathname);
          if (stripeStatusParam === 'success' && sessionId) {
            try {
              const verifyRes = await authFetch('/api/stripe/verify-session', {
                method: 'POST',
                body: JSON.stringify({ sessionId }),
              });
              const v = await verifyRes.json();
              if (verifyRes.ok && v.paid) {
                notify(
                  lang === 'ar' ? 'تم تأكيد الدفع بنجاح' : 'Payment confirmed',
                  lang === 'ar'
                    ? 'تم تفعيل مزاياك وتحديث سجلك المالي.'
                    : 'Your purchase has been verified with Stripe and applied to your account.',
                  'green',
                );
                await refreshMe(true);
                setScreen('plans');
              } else {
                notify(
                  lang === 'ar' ? 'الدفع قيد المعالجة' : 'Payment pending confirmation',
                  undefined,
                  'blue',
                );
              }
            } catch {
              notify(
                lang === 'ar' ? 'تعذّر التحقق من الدفع الآن' : 'Could not verify Stripe session yet',
                undefined,
                'danger',
              );
            }
          } else if (stripeStatusParam === 'cancelled') {
            notify(
              lang === 'ar' ? 'تم إلغاء عملية الدفع' : 'Checkout cancelled',
              lang === 'ar' ? 'لم يُخصم أي مبلغ.' : 'No charge was made.',
              'navy',
            );
            setScreen('plans');
          }
        }
      } else {
        setUser(null);
        setMemberships([]);
        setItems([]);
        setPosts([]);
        setMembers([]);
        setGifts([]);
        setScreen('welcome');
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLanguage = useCallback((next: Language) => {
    setLangState(next);
    if (auth.currentUser) {
      void authFetch('/api/me/profile', {
        method: 'PUT',
        body: JSON.stringify({ language: next }),
      }).catch(() => {});
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLanguage]);

  const setFontScale = useCallback((next: FontScale) => {
    setFontScaleState(next);
    if (auth.currentUser) {
      void authFetch('/api/me/profile', {
        method: 'PUT',
        body: JSON.stringify({ fontScale: next }),
      }).catch(() => {});
    }
  }, []);

  const setUiMode = useCallback((next: UiMode) => {
    setUiModeState(next);
    if (next === 'senior') {
      setFontScaleState('large');
    } else if (next === 'youth') {
      setFontScaleState('normal');
    }
    if (auth.currentUser) {
      void authFetch('/api/me/profile', {
        method: 'PUT',
        body: JSON.stringify({ uiMode: next, fontScale: next === 'senior' ? 'large' : 'normal' }),
      }).catch(() => {});
    }
  }, []);

  const goHome = useCallback(() => {
    if (!firebaseUser) {
      setScreen('welcome');
      return;
    }
    if (!user || !user.acceptedTermsVersion || memberships.length === 0) {
      setScreen('onboarding');
      return;
    }
    setScreen('home');
    void refreshNeighborhoodData();
  }, [firebaseUser, user, memberships.length, refreshNeighborhoodData]);

  const signIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Sign in failed:', err);
      notify(
        lang === 'ar' ? 'تعذّر تسجيل الدخول' : 'Sign-in cancelled or failed',
        lang === 'ar'
          ? 'يرجى السماح بنافذة Google والمحاولة مرة أخرى.'
          : 'Please allow the Google Sign-In popup and try again.',
        'danger',
      );
    }
  }, [lang, notify]);

  const signOutUser = useCallback(async () => {
    await logOut();
    setUser(null);
    setMemberships([]);
    setScreen('welcome');
  }, []);

  const updateProfile = useCallback(
    async (
      patch: Partial<{
        fullName: string;
        phone: string;
        age: number | null;
        avatarUrl: string | null;
        language: Language;
        fontScale: FontScale;
        uiMode: UiMode;
        activeNeighborhoodId: number | null;
        acceptTerms: boolean;
        safetyPledgeAccepted: boolean;
      }>,
    ) => {
      try {
        const res = await authFetch('/api/me/profile', {
          method: 'PUT',
          body: JSON.stringify(patch),
        });
        const data = await res.json();
        if (!res.ok) return { ok: false, error: data.error || 'Could not update profile.' };
        setUser(data.user);
        if (patch.uiMode) setUiModeState(patch.uiMode);
        if (patch.activeNeighborhoodId) {
          await refreshNeighborhoodData(patch.activeNeighborhoodId);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while saving profile.' };
      }
    },
    [refreshNeighborhoodData],
  );

  const switchRole = useCallback(
    async (role: UserRole) => {
      try {
        const res = await authFetch('/api/me/role', {
          method: 'PUT',
          body: JSON.stringify({ role }),
        });
        const data = await res.json();
        if (!res.ok) {
          notify(lang === 'ar' ? 'غير متاح' : 'Role unavailable', data.error, 'danger');
          return { ok: false, error: data.error };
        }
        setUser(data.user);
        notify(lang === 'ar' ? 'تم تحديث وضع الحساب' : 'Mode updated', undefined, 'navy');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error.' };
      }
    },
    [lang, notify],
  );

  const openItemChat = useCallback((itemId: number) => {
    setActiveItemId(itemId);
    setScreen('chat');
  }, []);

  const openRatingForItem = useCallback((itemId: number) => {
    setRatingItemId(itemId);
    setScreen('rating');
  }, []);

  const startStripeCheckout = useCallback(
    async (
      payload:
        | { kind: 'subscription'; billingCycle: 'monthly' | 'annual' }
        | { kind: 'gift'; toUserId: number; amountUsd: number; giftLabel: string; note?: string; itemId?: number | null },
    ) => {
      try {
        const res = await authFetch('/api/stripe/checkout-session', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          return {
            ok: false,
            error: data.error || 'Could not start Stripe Checkout.',
            code: data.code,
          };
        }
        if (data.url && /^https:\/\/checkout\.stripe\.com\//.test(data.url)) {
          window.location.assign(data.url);
          return { ok: true };
        }
        return { ok: false, error: 'Invalid Stripe Checkout URL returned.' };
      } catch {
        return { ok: false, error: 'Network error connecting to payment server.' };
      }
    },
    [],
  );

  const openStripeBillingPortal = useCallback(async () => {
    try {
      const res = await authFetch('/api/stripe/portal', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Unable to open billing portal.' };
      if (data.url && /^https:\/\/billing\.stripe\.com\//.test(data.url)) {
        window.location.assign(data.url);
        return { ok: true };
      }
      return { ok: false, error: 'Invalid billing portal URL.' };
    } catch {
      return { ok: false, error: 'Network error opening billing portal.' };
    }
  }, []);

  const verifyItemCode = useCallback(
    async (itemId: number, code: string) => {
      try {
        const res = await authFetch(`/api/items/${itemId}/verify-code`, {
          method: 'POST',
          body: JSON.stringify({ code }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Verification failed.' };
        }
        await Promise.all([refreshMe(true), refreshNeighborhoodData()]);
        triggerCelebration({
          titleAr: 'مبروك! تم توثيق المساعدة حضورياً 🎉',
          titleEn: 'Verified In Person!',
          subtitleAr: `أحسنت! حصلت على +${data.karmaEarned} نقطة خير${data.streak >= 3 ? ` (سلسلة ${data.streak} مساعدات!)` : ''} وحصل جارك على +${data.requesterKarma} نقطة شكر.`,
          subtitleEn: `Awesome! You earned +${data.karmaEarned} Karma${data.streak >= 3 ? ` (${data.streak}-help streak!)` : ''} and your neighbor earned +${data.requesterKarma} thank-you Karma.`,
          karmaEarned: data.karmaEarned,
          newBadges: data.newBadges || [],
          newLevel: data.newLevel ?? null,
          accent: 'green',
        });
        return {
          ok: true,
          karmaEarned: data.karmaEarned,
          newBadges: data.newBadges,
          newLevel: data.newLevel,
          streak: data.streak,
        };
      } catch {
        return { ok: false, error: 'Network error verifying confirmation code.' };
      }
    },
    [refreshMe, refreshNeighborhoodData, triggerCelebration],
  );

  const sendKarmaGift = useCallback(
    async (payload: { toUserId: number; giftId: string; note?: string; itemId?: number | null }) => {
      try {
        const res = await authFetch('/api/gifts/send-karma', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not send digital gift.' };
        }
        await Promise.all([refreshMe(true), refreshNeighborhoodData()]);
        triggerCelebration({
          titleAr: `أُرسلت هديتك الرقمية ${data.gift?.emoji || '🎁'}`,
          titleEn: `Digital Gift Sent ${data.gift?.emoji || ''}`,
          subtitleAr: `وصلت هدية «${data.gift?.labelAr || ''}» لجارك وحصل على +10 نقاط تقدير!`,
          subtitleEn: `Your "${data.gift?.labelEn || ''}" arrived with +10 appreciation Karma!`,
          newBadges: data.newBadges || [],
          accent: 'gold',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error sending digital gift.' };
      }
    },
    [refreshMe, refreshNeighborhoodData, triggerCelebration],
  );

  const redeemReward = useCallback(
    async (rewardId: string) => {
      try {
        const res = await authFetch('/api/rewards/redeem', {
          method: 'POST',
          body: JSON.stringify({ rewardId }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not redeem reward.' };
        }
        setUser(data.user);
        await refreshNeighborhoodData();
        triggerCelebration({
          titleAr: 'تم فتح الميزة بنجاح! ✨',
          titleEn: 'Reward Unlocked!',
          subtitleAr: data.reward?.nameAr || 'تم تفعيل مكافأتك الجديدة.',
          subtitleEn: data.reward?.nameEn || 'Your new reward is now active.',
          accent: 'gold',
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error redeeming reward.' };
      }
    },
    [refreshNeighborhoodData, triggerCelebration],
  );

  const equipReward = useCallback(
    async (patch: { frameId?: string | null; titleId?: string | null }) => {
      try {
        const res = await authFetch('/api/rewards/equip', {
          method: 'POST',
          body: JSON.stringify(patch),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not update profile style.' };
        }
        setUser(data.user);
        await refreshNeighborhoodData();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error updating style.' };
      }
    },
    [refreshNeighborhoodData],
  );

  const value: JisrContextValue = {
    authReady,
    firebaseUser,
    user,
    memberships,
    activeMembership,
    activeNeighborhood,
    neighborhoodStats,
    sponsors,
    items,
    posts,
    members,
    gifts,
    rewardsData,
    monthlyRequestsUsed,
    stripeStatus,
    publicStats,
    supportEmail,
    loadingData,
    lang,
    fontScale,
    uiMode,
    tourOpen,
    openTour,
    closeTour,
    celebration,
    triggerCelebration,
    dismissCelebration,
    screen,
    activeItemId,
    ratingItemId,
    toasts,
    giftTarget,
    openGiftModal: setGiftTarget,
    closeGiftModal: () => setGiftTarget(null),
    setLanguage,
    toggleLanguage,
    setFontScale,
    setUiMode,
    setScreen,
    goHome,
    signIn,
    signOutUser,
    refreshMe,
    refreshNeighborhoodData,
    updateProfile,
    switchRole,
    openItemChat,
    openRatingForItem,
    verifyItemCode,
    sendKarmaGift,
    redeemReward,
    equipReward,
    startStripeCheckout,
    openStripeBillingPortal,
    notify,
    dismissToast,
  };

  return <JisrContext.Provider value={value}>{children}</JisrContext.Provider>;
};

export function useJisr(): JisrContextValue {
  const ctx = useContext(JisrContext);
  if (!ctx) throw new Error('useJisr must be used inside JisrProvider');
  return ctx;
}
