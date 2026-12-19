import React, { useState } from 'react';
import {
  FileText,
  Gift,
  Globe,
  HelpCircle,
  LogOut,
  MapPin,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { GIFT_PRESETS, UiMode, formatUsd } from '../types/jisr';
import { DIGITAL_GIFTS } from '../lib/rewards';
import { useJisr } from '../context/JisrContext';
import { getRoleLabel, pick } from '../i18n/translations';

interface AccountDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const AccountDrawer: React.FC<AccountDrawerProps> = ({ open, onClose }) => {
  const {
    lang,
    toggleLanguage,
    fontScale,
    setFontScale,
    uiMode,
    setUiMode,
    openTour,
    user,
    memberships,
    activeNeighborhood,
    switchRole,
    updateProfile,
    setScreen,
    signOutUser,
  } = useJisr();

  if (!open || !user) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#0F213B]/40 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative w-full max-w-sm bg-white h-full border-s border-[#E2E8F0] p-6 flex flex-col justify-between overflow-y-auto jisr-enter">
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-lg font-bold text-[#0F213B] truncate">
                {user.fullName || user.email}
              </h2>
              <p className="text-xs text-[#55657D] truncate">{user.email}</p>
              <p className="text-xs font-semibold text-[#1D4ED8] pt-1">
                {getRoleLabel(user.role, lang)}
                {user.isPro ? ' · Jisr Plus' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] rounded-lg border border-[#E2E8F0] inline-flex items-center justify-center cursor-pointer"
              aria-label="Close account menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Role Mode Switcher */}
          <div className="space-y-2 border-t border-[#E2E8F0] pt-5">
            <div className="text-xs font-semibold text-[#64748B]">
              {pick(lang, 'وضع الاستخدام', 'Active Mode')}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['resident', 'volunteer'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void switchRole(r)}
                  className={`min-h-[38px] rounded-lg border text-xs font-semibold cursor-pointer ${
                    user.role === r
                      ? 'bg-[#0F213B] border-[#0F213B] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#334155]'
                  }`}
                >
                  {getRoleLabel(r, lang)}
                </button>
              ))}
            </div>
          </div>

          {/* Neighborhood Switcher */}
          <div className="space-y-2 border-t border-[#E2E8F0] pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">
                {pick(lang, 'أحيائك المسجلة', 'Your Neighborhoods')}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setScreen('onboarding');
                }}
                className="text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{pick(lang, 'إضافة', 'Add')}</span>
              </button>
            </div>
            <div className="space-y-2">
              {memberships.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={async () => {
                    await updateProfile({ activeNeighborhoodId: m.neighborhoodId });
                    onClose();
                  }}
                  className={`w-full p-3 rounded-lg border text-start cursor-pointer ${
                    activeNeighborhood?.id === m.neighborhoodId
                      ? 'border-[#0F213B] bg-[#F8FAFC]'
                      : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <div className="text-sm font-bold text-[#0F213B] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>{m.neighborhood?.name}</span>
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {m.neighborhood?.city} · {m.approvalStatus}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Age-Adaptive Interface Mode */}
          <div className="space-y-2 border-t border-[#E2E8F0] pt-5">
            <div className="text-xs font-semibold text-[#64748B]">
              {pick(lang, 'شكل الواجهة حسب العمر', 'Interface by Age Group')}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'youth' as UiMode, label: pick(lang, 'شباب', 'Youth') },
                  { id: 'adult' as UiMode, label: pick(lang, 'بالغين', 'Adult') },
                  { id: 'senior' as UiMode, label: pick(lang, 'كبار السن', 'Senior') },
                ]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setUiMode(m.id)}
                  className={`min-h-[38px] rounded-lg border text-xs font-bold cursor-pointer ${
                    uiMode === m.id
                      ? 'bg-[#0F213B] border-[#0F213B] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#334155]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Preferences */}
          <div className="space-y-3 border-t border-[#E2E8F0] pt-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">{pick(lang, 'اللغة', 'Language')}</span>
              <button
                type="button"
                onClick={toggleLanguage}
                className="min-h-[34px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#0F213B] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'English (LTR)' : 'العربية (RTL)'}</span>
              </button>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#64748B]">{pick(lang, 'حجم الخط', 'Text Size')}</span>
              <div className="inline-flex gap-1">
                {(['normal', 'large', 'xlarge'] as const).map((s, idx) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setFontScale(s)}
                    className={`min-h-[32px] px-2.5 rounded border text-xs font-bold cursor-pointer ${
                      fontScale === s
                        ? 'bg-[#0F213B] border-[#0F213B] text-white'
                        : 'bg-white border-[#E2E8F0] text-[#334155]'
                    }`}
                  >
                    {idx === 0 ? 'A' : idx === 1 ? 'A+' : 'A++'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                openTour();
              }}
              className="w-full min-h-[40px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#1D4ED8] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
              <span>{pick(lang, 'إعادة الجولة التعريفية السريعة', 'Replay Quick Guide')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                setScreen('policies');
              }}
              className="w-full min-h-[42px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#0F213B] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>{pick(lang, 'الشروط والميثاق وسياسة الخصوصية', 'Official Terms & Privacy Policy')}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            void signOutUser();
          }}
          className="mt-6 w-full min-h-[42px] rounded-lg border border-[#FECACA] text-[#B91C1C] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{pick(lang, 'تسجيل الخروج', 'Sign Out')}</span>
        </button>
      </aside>
    </div>
  );
};

export const GiftModal: React.FC = () => {
  const {
    lang,
    giftTarget,
    closeGiftModal,
    members,
    user,
    startStripeCheckout,
    sendKarmaGift,
    notify,
  } = useJisr();
  const [giftTab, setGiftTab] = useState<'karma' | 'stripe'>('karma');
  const [recipientId, setRecipientId] = useState<number>(giftTarget?.userId ?? 0);
  const [selectedDigitalId, setSelectedDigitalId] = useState<string>(DIGITAL_GIFTS[0].id);
  const [amountUsd, setAmountUsd] = useState<number>(5);
  const [giftLabel, setGiftLabel] = useState<string>('Tea & Treat');
  const [note, setNote] = useState<string>('');
  const [busy, setBusy] = useState(false);

  React.useEffect(() => {
    if (giftTarget) {
      setRecipientId(giftTarget.userId);
      setGiftTab('karma');
      setNote('');
    }
  }, [giftTarget]);

  if (!giftTarget) return null;

  const eligibleRecipients = members.filter((m) => m.id !== user?.id);
  const selectedDigital =
    DIGITAL_GIFTS.find((g) => g.id === selectedDigitalId) || DIGITAL_GIFTS[0];
  const userKarma = user?.karmaPoints ?? 0;

  const handleSendDigital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId) return;
    setBusy(true);
    const res = await sendKarmaGift({
      toUserId: recipientId,
      giftId: selectedDigital.id,
      note: note.trim() || undefined,
      itemId: giftTarget.itemId ?? null,
    });
    setBusy(false);
    if (!res.ok) {
      notify(
        pick(lang, 'تعذّر إرسال الهدية الرقمية', 'Could not send digital gift'),
        res.error,
        'danger',
      );
      return;
    }
    closeGiftModal();
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || amountUsd < 1) return;
    setBusy(true);
    const res = await startStripeCheckout({
      kind: 'gift',
      toUserId: recipientId,
      amountUsd,
      giftLabel,
      note: note.trim() || undefined,
      itemId: giftTarget.itemId ?? null,
    });
    setBusy(false);
    if (!res.ok) {
      notify(
        pick(lang, 'تعذّر إرسال الهدية عبر Stripe', 'Could not start Stripe gift checkout'),
        res.error,
        res.code === 'STRIPE_NOT_CONFIGURED' ? 'blue' : 'danger',
      );
      return;
    }
    closeGiftModal();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]" onClick={closeGiftModal} />
      <div className="relative w-full max-w-md bg-white border border-[#E5E7EB] rounded-2xl p-6 space-y-4 shadow-xl jisr-pop max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-lg font-bold text-[#0F172A] inline-flex items-center gap-2">
              <Gift className="w-5 h-5 text-[#0F172A]" />
              <span>{pick(lang, 'إرسال شكر', 'Send a thank-you')}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={closeGiftModal}
            className="min-w-[34px] min-h-[34px] rounded-xl hover:bg-[#F7F8FA] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2-Tab Switcher */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F7F8FA] border border-[#E5E7EB] gap-1">
          <button
            type="button"
            onClick={() => setGiftTab('karma')}
            className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              giftTab === 'karma' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{pick(lang, 'هدية شكر', 'Thank-you card')}</span>
          </button>
          <button
            type="button"
            onClick={() => setGiftTab('stripe')}
            className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              giftTab === 'stripe' ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#64748B]'
            }`}
          >
            <span>{pick(lang, 'مبلغ مالي', 'USD gift')}</span>
            <span className="jisr-dev-badge !text-[10px] !px-1.5 !py-0.5">
              {pick(lang, 'قيد التطوير', 'In dev')}
            </span>
          </button>
        </div>

        {/* Recipient Selector (Shared) */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#0F213B]">
            {pick(lang, 'المستلم', 'Recipient')}
          </label>
          <select
            value={recipientId}
            onChange={(e) => setRecipientId(Number(e.target.value))}
            className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] text-sm"
          >
            {eligibleRecipients.length > 0 ? (
              eligibleRecipients.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName || 'Neighbor'}
                </option>
              ))
            ) : (
              <option value={giftTarget.userId}>{giftTarget.userName}</option>
            )}
          </select>
        </div>

        {giftTab === 'karma' ? (
          <form onSubmit={handleSendDigital} className="space-y-4">
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] text-xs font-semibold text-[#0F172A]">
              <span>{pick(lang, 'رصيد الشكر', 'Balance')}</span>
              <span className="tabular-nums">{userKarma} {pick(lang, 'نقطة', 'pts')}</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DIGITAL_GIFTS.map((dg) => {
                const selected = selectedDigitalId === dg.id;
                const affordable = userKarma >= dg.costKarma;
                return (
                  <button
                    key={dg.id}
                    type="button"
                    onClick={() => setSelectedDigitalId(dg.id)}
                    className={`p-3 rounded-xl border text-center space-y-1 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#0F172A] bg-[#F7F8FA]'
                        : 'border-[#E5E7EB] bg-white hover:border-[#94A3B8]'
                    } ${!affordable ? 'opacity-50' : ''}`}
                  >
                    <div className="text-2xl">{dg.emoji}</div>
                    <div className="text-xs font-semibold text-[#0F172A] leading-tight">
                      {lang === 'ar' ? dg.labelAr : dg.labelEn}
                    </div>
                    <div className="text-[11px] text-[#64748B] tabular-nums">
                      {dg.costKarma} {pick(lang, 'نقطة', 'pts')}
                    </div>
                  </button>
                );
              })}
            </div>

            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                lang === 'ar' ? selectedDigital.noteAr : selectedDigital.noteEn
              }
              className="w-full p-3 rounded-xl border border-[#CBD5E1] text-sm"
            />

            <button
              type="submit"
              disabled={busy || userKarma < selectedDigital.costKarma}
              className="w-full min-h-[44px] rounded-xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-45 text-white text-sm font-semibold cursor-pointer"
            >
              {busy
                ? pick(lang, 'جارٍ الإرسال...', 'Sending...')
                : pick(
                    lang,
                    `إرسال ${selectedDigital.emoji} (${selectedDigital.costKarma} نقطة)`,
                    `Send ${selectedDigital.emoji} (${selectedDigital.costKarma} pts)`,
                  )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleCheckout} className="space-y-4">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] text-xs text-[#475569]">
              <span>
                {pick(
                  lang,
                  'الدفع عبر Stripe قيد التطوير حالياً.',
                  'Stripe billing is currently in development.',
                )}
              </span>
              <span className="jisr-dev-badge shrink-0">
                {pick(lang, 'قيد التطوير', 'Under Dev')}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {GIFT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setAmountUsd(preset.amountUsd);
                    setGiftLabel(lang === 'ar' ? preset.labelAr : preset.labelEn);
                  }}
                  className={`min-h-[42px] rounded-lg border text-sm font-bold tabular-nums cursor-pointer ${
                    amountUsd === preset.amountUsd
                      ? 'bg-[#0F213B] border-[#0F213B] text-white'
                      : 'bg-white border-[#E2E8F0] text-[#0F213B]'
                  }`}
                >
                  {formatUsd(preset.amountUsd)}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F213B]">
                {pick(lang, 'مبلغ مخصص (USD)', 'Custom Amount (USD)')}
              </label>
              <input
                type="number"
                min={1}
                max={200}
                step="1"
                value={amountUsd}
                onChange={(e) => setAmountUsd(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] text-sm tabular-nums"
              />
            </div>

            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={pick(lang, 'رسالة شكر اختيارية...', 'Personal thank-you note (optional)...')}
              className="w-full p-3 rounded-lg border border-[#CBD5E1] text-sm"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] rounded-lg bg-[#0F213B] hover:bg-[#183257] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {busy
                ? pick(lang, 'جارٍ التوجيه إلى Stripe...', 'Opening Stripe Checkout...')
                : pick(lang, `متابعة الدفع عبر Stripe · ${formatUsd(amountUsd)}`, `Continue to Stripe · ${formatUsd(amountUsd)}`)}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
