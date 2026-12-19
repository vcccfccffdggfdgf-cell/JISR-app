import React from 'react';
import { CheckCircle2, Heart } from 'lucide-react';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';

export const CelebrationOverlay: React.FC = () => {
  const { lang, celebration, dismissCelebration, setScreen } = useJisr();

  if (!celebration) return null;

  const isGift = celebration.accent === 'gold';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"
        onClick={dismissCelebration}
      />

      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-sm bg-white border border-[#E5E7EB] rounded-2xl p-7 text-center space-y-5 shadow-xl jisr-pop"
      >
        <div className="w-12 h-12 mx-auto rounded-full bg-[#ECFDF5] text-[#15803D] flex items-center justify-center">
          {isGift ? <Heart className="w-6 h-6" /> : <CheckCircle2 className="w-6 h-6" />}
        </div>

        <div className="space-y-1.5">
          <h2 className="text-xl font-bold text-[#0F172A]">
            {pick(lang, celebration.titleAr, celebration.titleEn)}
          </h2>
          <p className="text-sm text-[#64748B] leading-relaxed">
            {pick(lang, celebration.subtitleAr, celebration.subtitleEn)}
          </p>
        </div>

        {celebration.karmaEarned != null && celebration.karmaEarned > 0 && (
          <p className="text-sm font-semibold text-[#15803D] tabular-nums">
            +{celebration.karmaEarned} {pick(lang, 'نقطة شكر أُضيفت لحسابك', 'thank-you points added')}
          </p>
        )}

        <div className="flex items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              dismissCelebration();
              setScreen('rewards');
            }}
            className="min-h-[42px] px-4 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-[#0F172A] text-sm font-semibold cursor-pointer"
          >
            {pick(lang, 'التقدير', 'Appreciation')}
          </button>
          <button
            type="button"
            onClick={dismissCelebration}
            className="min-h-[42px] px-5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold cursor-pointer"
          >
            {pick(lang, 'حسناً', 'Done')}
          </button>
        </div>
      </div>
    </div>
  );
};
