import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  MapPin,
  Search,
} from 'lucide-react';
import { Neighborhood, UiMode } from '../types/jisr';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';
import { AppImage } from './AppImage';

export const WelcomeScreen: React.FC = () => {
  const { lang, publicStats, signIn, user, goHome, uiMode, setUiMode } = useJisr();
  const [searchQuery, setSearchQuery] = useState('');
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingList(true);
      try {
        const res = await fetch(
          `/api/public/neighborhoods${searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : ''}`,
        );
        if (res.ok && active) {
          const data = await res.json();
          setNeighborhoods(data.neighborhoods || []);
        }
      } catch {
        // leave empty
      } finally {
        if (active) setLoadingList(false);
      }
    };
    const t = window.setTimeout(load, 220);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [searchQuery]);

  const primaryAction = () => {
    if (user) {
      goHome();
    } else {
      void signIn();
    }
  };

  return (
    <div className="space-y-12 sm:space-y-16 jisr-enter">
      {/* Airy Visual Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <h1 className="text-4xl sm:text-5xl font-bold text-[#0F172A] leading-[1.14] tracking-tight">
              {pick(lang, 'مساعدة حقيقية، بين جيرانك.', 'Real help, right next door.')}
            </h1>
            <p className="text-base sm:text-lg text-[#64748B] max-w-md leading-relaxed">
              {pick(
                lang,
                'مساعدة يومية، مشتريات، طعام وطرود داخل حيك بوضوح وأمان.',
                'Errands, meals, and local parcels — shared calmly with neighbors.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={primaryAction}
              className="min-h-[50px] px-7 rounded-2xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-base font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer jisr-interactive shadow-sm"
            >
              <span>
                {user
                  ? pick(lang, 'دخول الرئيسية', 'Open Home')
                  : pick(lang, 'ابدأ بحساب Google', 'Continue with Google')}
              </span>
              <ArrowRight className={`w-4 h-4 ${lang === 'ar' ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Quiet Age Layout Switch */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-[#64748B]">
              {pick(lang, 'مقاس الواجهة:', 'Layout:')}
            </span>
            <div className="inline-flex p-1 rounded-xl bg-white border border-[#E5E7EB]">
              {(
                [
                  { id: 'youth' as UiMode, label: pick(lang, 'شباب', 'Youth') },
                  { id: 'adult' as UiMode, label: pick(lang, 'بالغين', 'Adult') },
                  { id: 'senior' as UiMode, label: pick(lang, 'كبار السن', 'Senior') },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void setUiMode(m.id)}
                  className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    uiMode === m.id
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quiet single-line live counter */}
          <div className="text-xs text-[#64748B] flex flex-wrap items-center gap-2 tabular-nums">
            <span>
              <strong className="text-[#0F172A]">{publicStats.neighborhoodCount}</strong>{' '}
              {pick(lang, 'حي', 'districts')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#0F172A]">{publicStats.memberCount}</strong>{' '}
              {pick(lang, 'عضو', 'neighbors')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#0F172A]">{publicStats.completedHelpsCount}</strong>{' '}
              {pick(lang, 'مساعدة تمت', 'completed')}
            </span>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-3xl overflow-hidden bg-[#E5E7EB] aspect-[16/11] shadow-sm">
            <AppImage
              src="/src/assets/images/jisr_hero_courtyard_1797706274818.jpg"
              alt={pick(lang, 'ساحة حي هادئة ومشرقة', 'Calm sunlit neighborhood courtyard')}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 3 Visual Pillars — Minimal Copy */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          {
            img: '/src/assets/images/jisr_hero_courtyard_1797706274818.jpg',
            title: pick(lang, 'مساعدة ومشتريات', 'Help & errands'),
            sub: pick(lang, 'أشخاص موثوقون من نفس حيك.', 'Trusted neighbors close by.'),
          },
          {
            img: '/src/assets/images/jisr_food_share_1797706275909.jpg',
            title: pick(lang, 'طعام وكيك منزلي', 'Meals & baking'),
            sub: pick(lang, 'شارك وجبة أو قطعة حلوى ببساطة.', 'Share fresh dishes effortlessly.'),
          },
          {
            img: '/src/assets/images/jisr_parcel_drop_1797706276261.jpg',
            title: pick(lang, 'طرود وتأكيد آمن', 'Parcels & PIN'),
            sub: pick(lang, 'تسليم موثق برمز 4 أرقام أو QR.', 'Verified with a quick 4-digit code.'),
          },
        ].map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={primaryAction}
            className="group text-start bg-white border border-[#E5E7EB] hover:border-[#0F172A]/40 rounded-2xl overflow-hidden cursor-pointer jisr-interactive"
          >
            <div className="aspect-[4/3] overflow-hidden bg-[#F1F5F9]">
              <AppImage
                src={card.img}
                alt={card.title}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>
            <div className="p-5 space-y-1">
              <h2 className="text-base font-bold text-[#0F172A]">{card.title}</h2>
              <p className="text-xs text-[#64748B]">{card.sub}</p>
            </div>
          </button>
        ))}
      </section>

      {/* Compact Live Neighborhood Directory */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#0F172A]">
            {pick(lang, 'الأحياء المسجّلة', 'Neighborhoods')}
          </h2>
          <div className="relative w-full sm:w-72">
            <Search
              className={`w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 ${
                lang === 'ar' ? 'right-3.5' : 'left-3.5'
              }`}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={pick(lang, 'ابحث عن حيك...', 'Search neighborhood...')}
              className={`w-full min-h-[42px] rounded-xl border border-[#E5E7EB] bg-white text-sm text-[#0F172A] ${
                lang === 'ar' ? 'pr-10 pl-3' : 'pl-10 pr-3'
              }`}
            />
          </div>
        </div>

        {loadingList ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-2xl bg-white border border-[#E5E7EB]" />
            ))}
          </div>
        ) : neighborhoods.length === 0 ? (
          <div className="bg-white border border-dashed border-[#CBD5E1] rounded-2xl p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm text-[#64748B]">
              <Building2 className="w-5 h-5 text-[#94A3B8] shrink-0" />
              <span>{pick(lang, 'سجّل حيك الأول في أقل من دقيقة.', 'Register your neighborhood in a minute.')}</span>
            </div>
            <button
              type="button"
              onClick={primaryAction}
              className="min-h-[40px] px-4 rounded-xl bg-[#0F172A] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {pick(lang, 'إضافة حي', 'Add neighborhood')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {neighborhoods.map((nb) => (
              <button
                key={nb.id}
                type="button"
                onClick={primaryAction}
                className="bg-white border border-[#E5E7EB] hover:border-[#0F172A]/40 rounded-2xl p-4 text-start space-y-1 cursor-pointer jisr-interactive"
              >
                <div className="font-bold text-sm text-[#0F172A] truncate">{nb.name}</div>
                <div className="text-xs text-[#64748B] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {nb.city} · {nb.country}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{nb.memberCount ?? 0}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
