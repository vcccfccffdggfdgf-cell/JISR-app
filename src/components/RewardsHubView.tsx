import React, { useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Gift,
  Heart,
  User,
} from 'lucide-react';
import {
  DIGITAL_GIFTS,
  REWARD_SHOP,
  getFrameClass,
  getTitleLabel,
} from '../lib/rewards';
import { formatRelativeTime } from '../types/jisr';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';

export const RewardsHubView: React.FC = () => {
  const {
    lang,
    user,
    members,
    rewardsData,
    redeemReward,
    equipReward,
    openGiftModal,
    notify,
  } = useJisr();

  const [tab, setTab] = useState<'gifts' | 'perks' | 'neighbors'>('gifts');
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-10 text-center text-sm text-[#64748B]">
        {pick(lang, 'سجّل الدخول لعرض رصيد الشكر والهدايا.', 'Sign in to view appreciation and gifts.')}
      </div>
    );
  }

  const unlockedSet = new Set(user.unlockedRewards || []);
  const frameClass = getFrameClass(user.equippedFrame);
  const titleLabel = getTitleLabel(user.equippedTitle, lang);
  const otherMembers = members.filter((m) => m.id !== user.id);

  const handleRedeem = async (rewardId: string) => {
    setBusyId(rewardId);
    const res = await redeemReward(rewardId);
    setBusyId(null);
    if (!res.ok) {
      notify(pick(lang, 'تعذّر التفعيل', 'Could not redeem'), res.error, 'danger');
    }
  };

  const handleEquip = async (patch: { frameId?: string | null; titleId?: string | null }) => {
    setBusyId('equip');
    const res = await equipReward(patch);
    setBusyId(null);
    if (!res.ok) {
      notify(pick(lang, 'تعذّر التحديث', 'Update failed'), res.error, 'danger');
    } else {
      notify(pick(lang, 'تم الحفظ', 'Saved'), undefined, 'green');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 jisr-enter">
      {/* Calm Header Summary */}
      <section className="bg-white border border-[#E5E7EB] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 jisr-senior-card">
        <div className="flex items-center gap-4 min-w-0">
          <div
            className={`w-14 h-14 rounded-full bg-[#F1F5F9] flex items-center justify-center overflow-hidden shrink-0 ${frameClass}`}
          >
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
            ) : (
              <User className="w-6 h-6 text-[#64748B]" />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] truncate">
              {pick(lang, 'التقدير والهدايا', 'Appreciation')}
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] truncate">
              {user.fullName || user.email}
              {titleLabel ? ` · ${titleLabel}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 shrink-0 border-t sm:border-t-0 border-[#E5E7EB] pt-4 sm:pt-0">
          <div className="space-y-0.5">
            <div className="text-2xl font-bold text-[#0F172A] tabular-nums">{user.karmaPoints}</div>
            <div className="text-xs text-[#64748B]">{pick(lang, 'نقطة شكر', 'Thank-you pts')}</div>
          </div>
          <div className="h-9 w-px bg-[#E5E7EB]" aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="text-2xl font-bold text-[#15803D] tabular-nums">
              {user.verifiedHelpsCount}
            </div>
            <div className="text-xs text-[#64748B]">{pick(lang, 'مساعدة مؤكدة', 'Verified helps')}</div>
          </div>
        </div>
      </section>

      {user.tempPlusUntil && new Date(user.tempPlusUntil).getTime() > Date.now() && (
        <div className="px-4 py-3 rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] text-xs sm:text-sm font-semibold text-[#166534] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            {pick(
              lang,
              `Jisr Plus فعّالة مجاناً حتى ${new Date(user.tempPlusUntil).toLocaleDateString('ar-u-nu-latn')}`,
              `Complimentary Jisr Plus active until ${new Date(user.tempPlusUntil).toLocaleDateString('en-US')}`,
            )}
          </span>
        </div>
      )}

      {/* Calm Segmented Switch */}
      <div className="inline-flex p-1 rounded-xl bg-white border border-[#E5E7EB] gap-1">
        {[
          { id: 'gifts' as const, label: pick(lang, 'هدايا الشكر', 'Thank-you gifts') },
          { id: 'perks' as const, label: pick(lang, 'مزايا الحساب', 'Account perks') },
          { id: 'neighbors' as const, label: pick(lang, 'أكثر عطاءً', 'Top neighbors') },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[#0F172A] text-white'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Calm Digital Thank-You Gifts */}
      {tab === 'gifts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {DIGITAL_GIFTS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  const target = otherMembers[0];
                  if (!target) {
                    notify(
                      pick(lang, 'لا يوجد جيران آخرون بعد', 'No other neighbors yet'),
                      undefined,
                      'navy',
                    );
                    return;
                  }
                  openGiftModal({ userId: target.id, userName: target.fullName || 'Neighbor' });
                }}
                className="bg-white border border-[#E5E7EB] hover:border-[#0F172A]/40 rounded-2xl p-5 text-center space-y-2 cursor-pointer jisr-interactive"
              >
                <div className="text-3xl" aria-hidden="true">
                  {g.emoji}
                </div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  {lang === 'ar' ? g.labelAr : g.labelEn}
                </div>
                <div className="text-xs text-[#64748B] tabular-nums">
                  {g.costKarma} {pick(lang, 'نقطة', 'pts')}
                </div>
              </button>
            ))}
          </div>

          {rewardsData.recentEvents.length > 0 && (
            <section className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5E7EB] text-sm font-bold text-[#0F172A]">
                {pick(lang, 'السجل الأخير', 'Recent activity')}
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {rewardsData.recentEvents.slice(0, 8).map((ev) => (
                  <div
                    key={ev.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#0F172A] truncate">{ev.label}</div>
                      <div className="text-xs text-[#64748B]">
                        {formatRelativeTime(ev.createdAt, lang)}
                      </div>
                    </div>
                    <span
                      dir="ltr"
                      className={`text-sm font-semibold tabular-nums shrink-0 ${
                        ev.karmaDelta >= 0 ? 'text-[#15803D]' : 'text-[#64748B]'
                      }`}
                    >
                      {ev.karmaDelta >= 0 ? `+${ev.karmaDelta}` : ev.karmaDelta}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Tab 2: Clean Account Perks */}
      {tab === 'perks' && (
        <section className="bg-white border border-[#E5E7EB] rounded-2xl divide-y divide-[#E5E7EB] overflow-hidden">
          {REWARD_SHOP.map((item) => {
            const isUnlocked = item.kind !== 'temp_plus' && unlockedSet.has(item.id);
            const isEquipped =
              (item.kind === 'frame' && user.equippedFrame === item.id) ||
              (item.kind === 'title' && user.equippedTitle === item.id);
            const canAfford = user.karmaPoints >= item.costKarma;

            return (
              <div
                key={item.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#F7F8FA] text-[#0F172A] flex items-center justify-center shrink-0">
                    {item.kind === 'temp_plus' ? (
                      <Crown className="w-5 h-5" />
                    ) : (
                      <Heart className="w-5 h-5 text-[#15803D]" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-sm font-bold text-[#0F172A] truncate">
                      {lang === 'ar' ? item.nameAr : item.nameEn}
                    </div>
                    <div className="text-xs text-[#64748B] tabular-nums">
                      {item.costKarma} {pick(lang, 'نقطة شكر', 'thank-you pts')}
                    </div>
                  </div>
                </div>

                {isUnlocked ? (
                  <button
                    type="button"
                    disabled={busyId === 'equip'}
                    onClick={() =>
                      void handleEquip(
                        item.kind === 'frame'
                          ? { frameId: isEquipped ? null : item.id }
                          : { titleId: isEquipped ? null : item.id },
                      )
                    }
                    className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold shrink-0 cursor-pointer ${
                      isEquipped
                        ? 'bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0]'
                        : 'bg-[#0F172A] text-white'
                    }`}
                  >
                    {isEquipped ? pick(lang, 'مُفعّل', 'Active') : pick(lang, 'تفعيل', 'Use')}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === item.id || !canAfford}
                    onClick={() => void handleRedeem(item.id)}
                    className="min-h-[38px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-40 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    {busyId === item.id
                      ? pick(lang, 'جارٍ...', 'Saving...')
                      : pick(lang, 'استبدال', 'Redeem')}
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Tab 3: Quiet Top Contributors List */}
      {tab === 'neighbors' && (
        <section className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden">
          {rewardsData.leaderboard.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#64748B]">
              {pick(lang, 'لا توجد مساعدات مؤكدة بعد.', 'No verified helps yet.')}
            </p>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {rewardsData.leaderboard.map((m) => {
                const titleLbl = getTitleLabel(m.equippedTitle, lang);
                return (
                  <div key={m.id} className="p-4 sm:p-5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full bg-[#F1F5F9] flex items-center justify-center overflow-hidden shrink-0 ${getFrameClass(m.equippedFrame)}`}
                      >
                        {m.avatarUrl ? (
                          <img src={m.avatarUrl} alt={m.fullName} className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-4 h-4 text-[#64748B]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-[#0F172A] truncate">
                          {m.fullName || 'Neighbor'}
                          {titleLbl ? <span className="text-xs font-normal text-[#64748B]"> · {titleLbl}</span> : null}
                        </div>
                        <div className="text-xs text-[#64748B] tabular-nums">
                          {m.verifiedHelpsCount ?? 0} {pick(lang, 'مساعدة مؤكدة', 'verified')}
                        </div>
                      </div>
                    </div>
                    {m.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => openGiftModal({ userId: m.id, userName: m.fullName || 'Neighbor' })}
                        className="min-h-[36px] px-3.5 rounded-xl border border-[#E5E7EB] hover:border-[#0F172A] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>{pick(lang, 'شكر', 'Thank')}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
