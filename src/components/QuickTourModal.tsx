import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MessageSquare,
  Package,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { UiMode } from '../types/jisr';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';

export const QuickTourModal: React.FC = () => {
  const { lang, tourOpen, closeTour, uiMode, setUiMode } = useJisr();
  const [step, setStep] = useState(0);

  if (!tourOpen) return null;

  const steps = [
    {
      icon: SlidersHorizontal,
      title: pick(lang, 'مريح لعمرك', 'Fits your age'),
      body: pick(lang, 'اختر حجم الخط والأزرار الأنسب لك.', 'Pick your preferred comfort mode.'),
      showModePicker: true,
    },
    {
      icon: Package,
      title: pick(lang, 'اطلب بضغطة واحدة', 'One-tap requests'),
      body: pick(lang, 'مساعدة، شراء، طعام أو طرد — في ثوانٍ.', 'Help, shopping, meals or parcels in seconds.'),
      showModePicker: false,
    },
    {
      icon: MessageSquare,
      title: pick(lang, 'تواصل وتأكيد آمن', 'Simple chat & verification'),
      body: pick(lang, 'دردشة بصور وموقع ورمز تأكيد 4 أرقام.', 'Photos, location pin, and 4-digit handoff code.'),
      showModePicker: false,
    },
  ];

  const current = steps[step];
  const Icon = current.icon;
  const isLast = step === steps.length - 1;

  const modes: { id: UiMode; title: string }[] = [
    { id: 'youth', title: pick(lang, 'شباب', 'Youth') },
    { id: 'adult', title: pick(lang, 'بالغين', 'Adult') },
    { id: 'senior', title: pick(lang, 'كبار السن', 'Senior') },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]" onClick={closeTour} />
      <div className="relative w-full max-w-md bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-7 space-y-6 shadow-xl jisr-pop">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#64748B] tabular-nums">
            {step + 1} / {steps.length}
          </span>
          <button
            type="button"
            onClick={closeTour}
            className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#F7F8FA] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F1F5F9] text-[#0F172A] flex items-center justify-center">
            <Icon className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-[#0F172A]">{current.title}</h2>
          <p className="text-sm text-[#64748B]">{current.body}</p>
        </div>

        {current.showModePicker && (
          <div className="grid grid-cols-3 gap-2">
            {modes.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setUiMode(m.id)}
                className={`min-h-[44px] rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
                  uiMode === m.id
                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                    : 'border-[#E5E7EB] bg-white text-[#0F172A] hover:bg-[#F7F8FA]'
                }`}
              >
                {m.title}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E5E7EB]">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="min-h-[42px] px-4 rounded-xl text-sm font-semibold text-[#64748B] disabled:opacity-30 inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
            <span>{pick(lang, 'السابق', 'Back')}</span>
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={closeTour}
              className="min-h-[44px] px-6 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{pick(lang, 'ابدأ', 'Start')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="min-h-[44px] px-6 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>{pick(lang, 'التالي', 'Next')}</span>
              <ArrowRight className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
