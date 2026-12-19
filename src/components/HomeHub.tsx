import React from 'react';
import {
  ArrowLeft,
  Cake,
  Heart,
  HeartHandshake,
  MapPin,
  Megaphone,
  MessageSquare,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import { ItemKind, formatRelativeTime, formatUsdCents } from '../types/jisr';
import { useJisr } from '../context/JisrContext';
import { getItemKindLabel, pick } from '../i18n/translations';
import { AppImage } from './AppImage';

export const HomeHub: React.FC = () => {
  const {
    lang,
    user,
    uiMode,
    activeNeighborhood,
    activeMembership,
    items,
    posts,
    setScreen,
    openItemChat,
  } = useJisr();

  const canSupervise = Boolean(
    user?.isPlatformAdmin ||
      user?.role === 'supervisor' ||
      activeMembership?.roleInNeighborhood === 'supervisor' ||
      (activeNeighborhood && user && activeNeighborhood.supervisorUserId === user.id),
  );

  const activeChats = items.filter(
    (it) =>
      it.status === 'accepted' &&
      (it.requesterId === user?.id || it.volunteerId === user?.id),
  );
  const pinnedNotices = posts.filter((p) => p.isPinned || p.postType === 'notice').slice(0, 2);
  const recentOpen = items.filter((it) => it.status === 'open').slice(0, 6);

  const launchComposer = (kind?: ItemKind) => {
    try {
      if (kind) {
        window.sessionStorage.setItem('jisr_open_composer_kind', kind);
      } else {
        window.sessionStorage.removeItem('jisr_open_composer_kind');
      }
    } catch {
      // ignore storage errors
    }
    setScreen('hub');
  };

  const quickTiles: {
    kind: ItemKind;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
  }[] = [
    {
      kind: 'help',
      label: pick(lang, 'مساعدة', 'Help'),
      icon: HeartHandshake,
      tint: 'bg-[#ECFDF5] text-[#15803D]',
    },
    {
      kind: 'purchase',
      label: pick(lang, 'مشتريات', 'Groceries'),
      icon: ShoppingBag,
      tint: 'bg-[#EFF6FF] text-[#1D4ED8]',
    },
    {
      kind: 'cake_drop',
      label: pick(lang, 'طعام وحلوى', 'Food & cake'),
      icon: Cake,
      tint: 'bg-[#FDF2F8] text-[#BE185D]',
    },
    {
      kind: 'parcel_drop',
      label: pick(lang, 'طرد', 'Parcel'),
      icon: Package,
      tint: 'bg-[#F1F5F9] text-[#0F172A]',
    },
  ];

  const isSenior = uiMode === 'senior';

  return (
    <div className="space-y-8 jisr-enter">
      {/* Calm Greeting Bar */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          {activeNeighborhood && (
            <div className="text-xs font-medium text-[#64748B] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {activeNeighborhood.name} · {activeNeighborhood.city}
              </span>
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
            {pick(lang, `أهلاً، ${user?.fullName || 'بك'}`, `Hi, ${user?.fullName || 'neighbor'}`)}
          </h1>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {canSupervise && (
            <button
              type="button"
              onClick={() => setScreen('supervisor')}
              className="min-h-[44px] px-4 rounded-2xl border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-[#0F172A] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
              <span>{pick(lang, 'الإشراف', 'Supervisor')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => launchComposer('help')}
            className="min-h-[44px] px-5 rounded-2xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer jisr-interactive shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>{pick(lang, 'طلب جديد', 'New request')}</span>
          </button>
        </div>
      </section>

      {/* 4 Clean One-Tap Action Tiles */}
      <section className={`grid gap-3 ${isSenior ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`}>
        {quickTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.kind}
              type="button"
              onClick={() => launchComposer(tile.kind)}
              className="bg-white border border-[#E5E7EB] hover:border-[#0F172A]/40 rounded-2xl p-5 flex items-center gap-3.5 text-start cursor-pointer jisr-interactive jisr-senior-card"
            >
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${tile.tint}`}>
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-sm sm:text-base font-bold text-[#0F172A] truncate">
                {tile.label}
              </span>
            </button>
          );
        })}
      </section>

      {/* Active Now Strip (Only shown when you have an ongoing handoff) */}
      {activeChats.length > 0 && (
        <section className="space-y-2.5">
          {activeChats.map((it) => (
            <button
              key={it.id}
              type="button"
              onClick={() => openItemChat(it.id)}
              className="w-full bg-[#0F172A] hover:bg-[#1E293B] text-white rounded-2xl px-5 py-4 flex items-center justify-between gap-4 cursor-pointer jisr-interactive text-start"
            >
              <div className="flex items-center gap-3 min-w-0">
                <MessageSquare className="w-5 h-5 text-white/80 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{it.title}</div>
                  <div className="text-xs text-white/70 truncate">
                    {pick(lang, 'محادثة نشطة · رمز التأكيد بالداخل', 'Active · verification code inside')}
                  </div>
                </div>
              </div>
              <ArrowLeft className={`w-4 h-4 shrink-0 ${lang === 'ar' ? '' : 'rotate-180'}`} />
            </button>
          ))}
        </section>
      )}

      {/* Calm 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Feed */}
        <section className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden jisr-senior-card">
          <div className="px-6 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F172A]">
              {pick(lang, 'مفتوح الآن في حيك', 'Open in your district')}
            </h2>
            <button
              type="button"
              onClick={() => launchComposer()}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              {pick(lang, 'عرض الكل', 'See all')}
            </button>
          </div>

          {recentOpen.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-20 h-14 mx-auto rounded-xl overflow-hidden bg-[#F1F5F9]">
                <AppImage
                  src="/src/assets/images/jisr_food_share_1797706275909.jpg"
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-sm text-[#64748B]">
                {pick(lang, 'الحي هادئ حالياً. أضف أول طلب أو مشاركة.', 'All quiet right now. Post the first request.')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {recentOpen.map((it) => (
                <div
                  key={it.id}
                  className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#F7F8FA]/70 transition-colors"
                >
                  <div className="space-y-0.5 min-w-0">
                    <h3 className="text-sm sm:text-base font-semibold text-[#0F172A] truncate">
                      {it.title}
                    </h3>
                    <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-1.5">
                      <span>{getItemKindLabel(it.itemKind, lang)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{it.locationNote}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(it.createdAt, lang)}</span>
                      {it.estimatedBudgetUsdCents ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums font-medium text-[#0F172A]">
                            {formatUsdCents(it.estimatedBudgetUsdCents)}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScreen('hub')}
                    className="min-h-[38px] px-4 rounded-xl border border-[#E5E7EB] hover:border-[#0F172A] bg-white text-xs font-semibold text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {pick(lang, 'عرض', 'Open')}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quiet Right Column (Zero Ads, Zero Arcade Banners) */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Calm Appreciation Card */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4 jisr-senior-card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Heart className="w-4 h-4 text-[#15803D]" />
                <span>{pick(lang, 'رصيد الشكر', 'Thank-you balance')}</span>
              </div>
              <span className="text-lg font-bold text-[#0F172A] tabular-nums">
                {user?.karmaPoints ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#64748B] border-t border-[#E5E7EB] pt-3">
              <span>{pick(lang, 'مساعدات مؤكدة', 'Verified helps')}</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {user?.verifiedHelpsCount ?? 0}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setScreen('rewards')}
              className="w-full min-h-[40px] rounded-xl bg-[#F7F8FA] hover:bg-[#EFF1F5] text-xs font-semibold text-[#0F172A] cursor-pointer transition-colors"
            >
              {pick(lang, 'إرسال هدية شكر أو ترقية', 'Send thanks or unlock Plus')}
            </button>
          </div>

          {/* Official Notices (only if any exist) */}
          {pinnedNotices.length > 0 && (
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-3 jisr-senior-card">
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Megaphone className="w-4 h-4 text-[#64748B]" />
                <span>{pick(lang, 'تنبيهات الحي', 'Notices')}</span>
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {pinnedNotices.map((p) => (
                  <div key={p.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                    <div className="text-sm font-semibold text-[#0F172A]">{p.title}</div>
                    <div className="text-xs text-[#64748B] line-clamp-2">{p.body}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Subtle photo teaser */}
          <button
            type="button"
            onClick={() => launchComposer('parcel_drop')}
            className="w-full text-start bg-white border border-[#E5E7EB] hover:border-[#0F172A]/40 rounded-2xl overflow-hidden cursor-pointer jisr-interactive"
          >
            <div className="aspect-[16/9] overflow-hidden bg-[#F1F5F9]">
              <AppImage
                src="/src/assets/images/jisr_parcel_drop_1797706276261.jpg"
                alt={pick(lang, 'توصيل طرد آمن', 'Parcel drop-off')}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-4 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#0F172A]">
                {pick(lang, 'توصيل طرد لجار؟', 'Drop off a parcel?')}
              </span>
              <span className="text-xs font-semibold text-[#64748B]">
                {pick(lang, 'ابدأ', 'Start')}
              </span>
            </div>
          </button>
        </aside>
      </div>
    </div>
  );
};
