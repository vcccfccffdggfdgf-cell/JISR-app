import React, { useState } from 'react';
import { Check, CreditCard, Gift } from 'lucide-react';
import {
  BillingCycle,
  FREE_MONTHLY_REQUEST_LIMIT,
  GIFT_PRESETS,
  PLUS_ANNUAL_MONTHLY_EQUIV_USD,
  PLUS_ANNUAL_PRICE_USD,
  PLUS_MONTHLY_PRICE_USD,
  formatRelativeTime,
  formatUsd,
  formatUsdCents,
} from '../types/jisr';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';

export const PlansAndRevenueView: React.FC = () => {
  const {
    lang,
    user,
    members,
    gifts,
    stripeStatus,
    startStripeCheckout,
    openStripeBillingPortal,
    openGiftModal,
    setScreen,
    notify,
  } = useJisr();

  const [cycle, setCycle] = useState<BillingCycle>('annual');
  const [busy, setBusy] = useState(false);

  const subscribeNow = async () => {
    setBusy(true);
    const res = await startStripeCheckout({ kind: 'subscription', billingCycle: cycle });
    setBusy(false);
    if (!res.ok) {
      notify(
        pick(lang, 'الدفع قيد التطوير حالياً', 'Stripe checkout is currently in development'),
        res.error,
        res.code === 'STRIPE_NOT_CONFIGURED' ? 'navy' : 'danger',
      );
    }
  };

  const manageBilling = async () => {
    setBusy(true);
    const res = await openStripeBillingPortal();
    setBusy(false);
    if (!res.ok) {
      notify(pick(lang, 'تعذّر فتح بوابة الفوترة', 'Unable to open billing portal'), res.error, 'danger');
    }
  };

  const otherMembers = members.filter((m) => m.id !== user?.id);

  return (
    <div className="max-w-4xl mx-auto space-y-8 jisr-enter">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
              {pick(lang, 'العضوية', 'Membership')}
            </h1>
            <span className="jisr-dev-badge">
              {pick(lang, 'الدفع قيد التطوير', 'Payments in dev')}
            </span>
          </div>
          <p className="text-sm text-[#64748B]">
            {pick(
              lang,
              'يمكنك فتح مزايا Plus مؤقتاً مجاناً عبر نقاط الشكر.',
              'You can also unlock Plus free with thank-you points.',
            )}
            {' '}
            <button
              type="button"
              onClick={() => setScreen('rewards')}
              className="text-[#0F172A] font-semibold underline cursor-pointer"
            >
              {pick(lang, 'التقدير والهدايا', 'Go to Appreciation')}
            </button>
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-white border border-[#E5E7EB] self-start">
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
              cycle === 'monthly' ? 'bg-[#0F172A] text-white' : 'text-[#64748B]'
            }`}
          >
            {pick(lang, 'شهري', 'Monthly')}
          </button>
          <button
            type="button"
            onClick={() => setCycle('annual')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
              cycle === 'annual' ? 'bg-[#0F172A] text-white' : 'text-[#64748B]'
            }`}
          >
            {pick(lang, 'سنوي', 'Annual')}
          </button>
        </div>
      </div>

      {/* Clean 2-Card Comparison (No Ads Copy, No Walls of Text) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#0F172A]">
                {pick(lang, 'مجاني', 'Standard')}
              </h2>
              <div className="text-3xl font-bold text-[#0F172A] tabular-nums">$0</div>
            </div>
            <ul className="space-y-2.5 text-sm text-[#334155]">
              {[
                pick(lang, `${FREE_MONTHLY_REQUEST_LIMIT} طلبات شهرياً`, `${FREE_MONTHLY_REQUEST_LIMIT} requests / month`),
                pick(lang, 'محادثة مع صور وموقع', 'Chat with photos & GPS'),
                pick(lang, 'تأكيد التسليم برمز 4 أرقام', '4-digit handoff verification'),
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#15803D] shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="text-xs font-semibold text-[#64748B] pt-3 border-t border-[#E5E7EB]">
            {user?.isPro ? pick(lang, 'متاح دائماً', 'Always available') : pick(lang, 'خطتك الحالية', 'Current plan')}
          </div>
        </div>

        <div className="bg-white border-2 border-[#0F172A] rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[#0F172A]">Jisr Plus</h2>
              <div className="text-3xl font-bold text-[#0F172A] tabular-nums">
                {formatUsd(cycle === 'annual' ? PLUS_ANNUAL_MONTHLY_EQUIV_USD : PLUS_MONTHLY_PRICE_USD)}
                <span className="text-sm font-medium text-[#64748B]"> / {pick(lang, 'شهر', 'mo')}</span>
              </div>
              {cycle === 'annual' && (
                <p className="text-xs text-[#64748B] tabular-nums">
                  {formatUsd(PLUS_ANNUAL_PRICE_USD)} / {pick(lang, 'سنة', 'year')}
                </p>
              )}
            </div>
            <ul className="space-y-2.5 text-sm text-[#334155]">
              {[
                pick(lang, 'طلبات غير محدودة', 'Unlimited requests'),
                pick(lang, 'أولوية في قائمة الحي', 'Priority district feed'),
                pick(lang, 'إرفاق صور داخل الطلبات', 'Photo uploads on posts'),
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {user?.isPro ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void manageBilling()}
              className="w-full min-h-[44px] rounded-xl border border-[#0F172A] text-[#0F172A] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>{pick(lang, 'إدارة الاشتراك', 'Manage billing')}</span>
            </button>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void subscribeNow()}
                className="w-full min-h-[44px] rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {busy
                    ? pick(lang, 'جارٍ الفتح...', 'Opening...')
                    : pick(lang, 'الاشتراك عبر Stripe', 'Subscribe via Stripe')}
                </span>
              </button>
              {!stripeStatus.configured && (
                <p className="text-[11px] text-center text-[#64748B]">
                  {pick(lang, 'قيد التطوير · لا يتم خصم أي مبلغ حالياً', 'Under development · no charges active yet')}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compact Gifts Strip */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Gift className="w-4 h-4 text-[#64748B]" />
          <h2 className="text-lg font-bold text-[#0F172A]">
            {pick(lang, 'هدايا مالية للمتطوعين (USD)', 'USD Thank-You Gifts')}
          </h2>
          <span className="jisr-dev-badge">{pick(lang, 'قيد التطوير', 'In dev')}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {GIFT_PRESETS.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                const target = otherMembers[0];
                if (!target) {
                  notify(pick(lang, 'لا يوجد جيران آخرون بعد', 'No neighbors yet'), undefined, 'navy');
                  return;
                }
                openGiftModal({ userId: target.id, userName: target.fullName || 'Neighbor' });
              }}
              className="bg-white border border-[#E5E7EB] hover:border-[#0F172A]/40 rounded-2xl p-4 text-start space-y-1 cursor-pointer jisr-interactive"
            >
              <div className="text-lg font-bold text-[#0F172A] tabular-nums">{formatUsd(g.amountUsd)}</div>
              <div className="text-xs text-[#64748B] truncate">
                {lang === 'ar' ? g.labelAr : g.labelEn}
              </div>
            </button>
          ))}
        </div>

        {gifts.length > 0 && (
          <div className="bg-white border border-[#E5E7EB] rounded-2xl divide-y divide-[#E5E7EB] overflow-hidden">
            {gifts.map((g) => (
              <div key={g.id} className="px-5 py-3 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-[#0F172A] truncate">
                    {g.giftLabel} · {g.toUserName}
                  </div>
                  <div className="text-xs text-[#64748B]">{formatRelativeTime(g.createdAt, lang)}</div>
                </div>
                <div className="font-semibold text-[#0F172A] tabular-nums shrink-0">
                  {g.giftKind === 'karma'
                    ? `${g.karmaCost ?? 0} ${pick(lang, 'نقطة', 'pts')}`
                    : formatUsdCents(g.amountUsdCents)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
