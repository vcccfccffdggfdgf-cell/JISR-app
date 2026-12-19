import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Compass,
  MapPin,
  Search,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  COMMON_COUNTRIES,
  Neighborhood,
  POLICY_VERSION,
  UiMode,
  deriveUiModeFromAge,
} from '../types/jisr';
import { authFetch } from '../lib/firebase';
import { compressImageToDataUrl, useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';

export const OnboardingScreen: React.FC = () => {
  const { lang, user, updateProfile, refreshMe, setScreen, setUiMode, uiMode, notify } = useJisr();
  const hasProfileAndTerms = Boolean(
    user?.fullName && user?.phone && user?.acceptedTermsVersion === POLICY_VERSION,
  );
  const [step, setStep] = useState<1 | 2>(hasProfileAndTerms ? 2 : 1);

  // Step 1: Official profile & policy acceptance
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [age, setAge] = useState(user?.age ? String(user.age) : '');
  const [uiModeChoice, setUiModeChoice] = useState<UiMode>(user?.uiMode || uiMode || 'adult');
  const [manualModeSelected, setManualModeSelected] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatarUrl || null);
  const [acceptedTerms, setAcceptedTerms] = useState(user?.acceptedTermsVersion === POLICY_VERSION);
  const [safetyPledge, setSafetyPledge] = useState(user?.acceptedTermsVersion === POLICY_VERSION);

  // Step 2: Structured Neighborhood Joining
  const [mode, setMode] = useState<'search' | 'create'>('search');
  const [searchText, setSearchText] = useState('');
  const [matchingHoods, setMatchingHoods] = useState<Neighborhood[]>([]);
  const [selectedExistingId, setSelectedExistingId] = useState<number | null>(null);

  const [country, setCountry] = useState('Saudi Arabia');
  const [customCountry, setCustomCountry] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [hoodName, setHoodName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [landmark, setLandmark] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [preferredRole, setPreferredRole] = useState<'resident' | 'volunteer'>('resident');
  const [joinNote, setJoinNote] = useState('');
  const [applyAsSupervisor, setApplyAsSupervisor] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/public/neighborhoods${searchText.trim() ? `?q=${encodeURIComponent(searchText.trim())}` : ''}`,
        );
        if (res.ok && active) {
          const data = await res.json();
          setMatchingHoods(data.neighborhoods || []);
        }
      } catch {
        // quiet fallback
      }
    };
    const timer = window.setTimeout(load, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchText]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 512);
      setAvatarUrl(dataUrl);
    } catch {
      setError(pick(lang, 'تعذّر قراءة الصورة المختارة.', 'Could not process that image file.'));
    }
  };

  const handleStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError(pick(lang, 'يرجى كتابة الاسم الكامل الرسمي.', 'Please enter your full legal name.'));
      return;
    }
    if (phone.trim().length < 6) {
      setError(pick(lang, 'يرجى إدخال رقم هاتف صحيح للتنسيق.', 'Please enter a valid phone number.'));
      return;
    }
    if (!acceptedTerms || !safetyPledge) {
      setError(
        pick(
          lang,
          'يجب الموافقة على الشروط وميثاق السلامة لإكمال التسجيل الرسمي.',
          'You must accept the Official Terms and Community Safety Pledge to proceed.',
        ),
      );
      return;
    }
    setSubmitting(true);
    const ageNum = age.trim() ? Number(age) : null;
    const validAge = ageNum && Number.isFinite(ageNum) ? ageNum : null;
    const chosenMode = manualModeSelected
      ? uiModeChoice
      : validAge != null
      ? deriveUiModeFromAge(validAge)
      : uiModeChoice;
    const res = await updateProfile({
      fullName: fullName.trim(),
      phone: phone.trim(),
      age: validAge,
      uiMode: chosenMode,
      avatarUrl,
      acceptTerms: true,
      safetyPledgeAccepted: true,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Could not save profile.');
      return;
    }
    await setUiMode(chosenMode);
    setStep(2);
  };

  const captureGps = () => {
    if (!navigator.geolocation) {
      notify(pick(lang, 'تحديد الموقع غير مدعوم', 'Geolocation unavailable'), undefined, 'danger');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        notify(
          pick(lang, 'تم التقاط الإحداثيات بنجاح', 'Location coordinates attached'),
          `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`,
          'green',
        );
      },
      () => {
        notify(
          pick(lang, 'تعذّر الوصول للموقع', 'Location permission denied'),
          pick(lang, 'يمكنك إكمال العنوان يدوياً.', 'You can fill in your neighborhood details manually.'),
          'navy',
        );
      },
    );
  };

  const handleJoinOrCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const payload =
      mode === 'search' && selectedExistingId
        ? {
            existingNeighborhoodId: selectedExistingId,
            preferredRole,
            joinNote: joinNote.trim() || undefined,
            applyAsSupervisor,
          }
        : {
            country: (country === 'Other' ? customCountry : country).trim(),
            city: city.trim(),
            district: district.trim(),
            name: hoodName.trim(),
            postalCode: postalCode.trim() || null,
            landmark: landmark.trim() || null,
            latitude,
            longitude,
            preferredRole,
            joinNote: joinNote.trim() || undefined,
            applyAsSupervisor,
          };

    if (mode === 'search' && !selectedExistingId) {
      setError(
        pick(
          lang,
          'اختر حياً من القائمة أو انتقل لتبويب «إنشاء حي جديد».',
          'Please select an existing neighborhood or switch to "Register New Neighborhood".',
        ),
      );
      return;
    }
    if (mode === 'create' && (!payload.country || !payload.city || !payload.district || !payload.name)) {
      setError(
        pick(
          lang,
          'يرجى إدخال الدولة والمدينة والمنطقة واسم الحي.',
          'Please complete Country, City/Region, District/Area, and Neighborhood Name.',
        ),
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/neighborhoods/join-or-create', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not complete neighborhood request.');
        setSubmitting(false);
        return;
      }
      await refreshMe(true);
      if (data.membership?.approvalStatus === 'approved') {
        notify(
          data.createdNew
            ? pick(lang, 'تم إنشاء حيك الرسمي بنجاح', 'Neighborhood registered')
            : pick(lang, 'أهلاً بك في الحي', 'Welcome to the neighborhood'),
          data.neighborhood?.name,
          'green',
        );
        setScreen('home');
      } else {
        notify(
          pick(lang, 'تم إرسال طلب الانضمام لمشرف الحي', 'Join request sent to supervisor'),
          data.neighborhood?.name,
          'blue',
        );
        setScreen('pending');
      }
    } catch {
      setError(pick(lang, 'خطأ في الاتصال بالخادم.', 'Network error. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 jisr-enter">
      {/* Header & Step Progress */}
      <div className="space-y-2">
        <div className="flex items-center gap-3 text-xs font-semibold text-[#55657D]">
          <span className={step === 1 ? 'text-[#0F213B]' : 'text-[#15803D]'}>
            {pick(lang, '01. البيانات الرسمية والشروط', '01. Profile & Official Terms')}
          </span>
          <span aria-hidden="true">/</span>
          <span className={step === 2 ? 'text-[#0F213B]' : ''}>
            {pick(lang, '02. الموقع والانضمام للحي', '02. Country & Neighborhood')}
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0F213B]">
          {step === 1
            ? pick(lang, 'إكمال التسجيل الرسمي', 'Complete Official Registration')
            : pick(lang, 'الانضمام إلى حيك أو تسجيله', 'Join or Register Your Neighborhood')}
        </h1>
        <p className="text-sm text-[#55657D]">
          {step === 1
            ? pick(
                lang,
                'تُحفظ بياناتك وموافقتك على الميثاق بأمان في قاعدة البيانات الرسمية.',
                'Your identity details and policy acceptance are saved securely to your account.',
              )
            : pick(
                lang,
                'أدخل الدولة والمدينة والمنطقة واسم الحي بدقة لضمان ربطك بالجيران والمشرف الصحيح.',
                'Provide accurate country, city, district, and neighborhood details to connect with verified local neighbors.',
              )}
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-sm font-medium text-[#B91C1C]">
          {error}
        </div>
      )}

      {step === 1 ? (
        <form onSubmit={handleStep1} className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-sm font-semibold text-[#0F213B]">
                {pick(lang, 'الاسم الكامل *', 'Full Name *')}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                placeholder={pick(lang, 'مثال: أحمد عبد الله العتيبي', 'e.g. Tariq Al-Mansour')}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#0F213B]">
                {pick(lang, 'رقم الهاتف للتنسيق *', 'Phone Number *')}
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm tabular-nums"
                placeholder="+1 555 010 4829"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#0F213B]">
                {pick(lang, 'السن (يُستخدم لتبسيط الواجهة تلقائياً)', 'Age (auto-adjusts interface layout)')}
              </label>
              <input
                type="number"
                min={16}
                max={110}
                value={age}
                onChange={(e) => {
                  const val = e.target.value;
                  setAge(val);
                  const n = Number(val);
                  if (val.trim() && Number.isFinite(n) && n >= 16 && !manualModeSelected) {
                    const detected = deriveUiModeFromAge(n);
                    setUiModeChoice(detected);
                    void setUiMode(detected);
                  }
                }}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm tabular-nums"
                placeholder="32"
              />
            </div>

            <div className="sm:col-span-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-3 jisr-senior-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-[#0F213B]">
                  {pick(lang, 'شكل الواجهة المختار لك:', 'Your interface style:')}
                </div>
                <span className="text-xs font-semibold text-[#1D4ED8]">
                  {age.trim() && !manualModeSelected
                    ? pick(lang, 'تم الاختيار تلقائياً حسب عمرك', 'Auto-selected from your age')
                    : pick(lang, 'يمكنك تغييره في أي وقت', 'Change anytime')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'youth' as UiMode,
                      titleAr: 'شباب (16–29)',
                      titleEn: 'Youth (16–29)',
                      descAr: 'عصرية وسريعة',
                      descEn: 'Modern & agile',
                    },
                    {
                      id: 'adult' as UiMode,
                      titleAr: 'بالغين (30–59)',
                      titleEn: 'Adult (30–59)',
                      descAr: 'رسمية ومتوازنة',
                      descEn: 'Clear & balanced',
                    },
                    {
                      id: 'senior' as UiMode,
                      titleAr: 'كبار السن (60+)',
                      titleEn: 'Senior (60+)',
                      descAr: 'خطوط وأزرار كبيرة',
                      descEn: 'Large text & buttons',
                    },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setManualModeSelected(true);
                      setUiModeChoice(m.id);
                      void setUiMode(m.id);
                    }}
                    className={`p-3 rounded-lg border text-start cursor-pointer transition-colors ${
                      uiModeChoice === m.id
                        ? 'border-[#0F213B] bg-[#0F213B] text-white'
                        : 'border-[#CBD5E1] bg-white text-[#0F213B] hover:border-[#0F213B]/50'
                    }`}
                  >
                    <div className="text-sm font-bold">{lang === 'ar' ? m.titleAr : m.titleEn}</div>
                    <div className={`text-xs ${uiModeChoice === m.id ? 'text-white/80' : 'text-[#55657D]'}`}>
                      {lang === 'ar' ? m.descAr : m.descEn}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label className="block text-sm font-semibold text-[#0F213B]">
                {pick(lang, 'صورة شخصية (اختياري)', 'Profile Photo (optional)')}
              </label>
              <div className="flex items-center gap-4">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt="Profile preview"
                    className="w-12 h-12 rounded-full object-cover border border-[#E2E8F0]"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#F4F6F9] border border-[#E2E8F0] flex items-center justify-center">
                    <UserCheck className="w-5 h-5 text-[#64748B]" />
                  </div>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarChange}
                  className="text-xs text-[#55657D] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-[#E2E8F0] file:bg-[#F4F6F9] file:text-xs file:font-semibold file:text-[#0F213B] cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-[#E2E8F0] pt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F213B] inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" />
                {pick(lang, 'الشروط الرسمية وميثاق السلامة', 'Official Conditions & Safety Pledge')}
              </h2>
              <button
                type="button"
                onClick={() => setScreen('policies')}
                className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
              >
                {pick(lang, 'قراءة الوثيقة كاملة', 'Read full document')}
              </button>
            </div>

            <label className="flex items-start gap-3 cursor-pointer text-sm text-[#334155]">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#0F213B]"
              />
              <span>
                {pick(
                  lang,
                  `أوافق رسمياً على الشروط والأحكام وسياسة الخصوصية وميثاق الأحياء في جسر (الإصدار ${POLICY_VERSION}).`,
                  `I formally accept Jisr's Terms of Service, Privacy Policy, and Neighborhood Charter (Version ${POLICY_VERSION}).`,
                )}
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer text-sm text-[#334155]">
              <input
                type="checkbox"
                checked={safetyPledge}
                onChange={(e) => setSafetyPledge(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#0F213B]"
              />
              <span>
                {pick(
                  lang,
                  'أتعهد باحترام الجيران، عدم طلب أو إرسال مواد محظورة، والإبلاغ عن أي مخالفة لمشرف الحي.',
                  'I pledge to treat neighbors with respect, never exchange prohibited items, and report any safety issue to the neighborhood supervisor.',
                )}
              </span>
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] px-6 rounded-lg bg-[#0F213B] hover:bg-[#183257] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer jisr-interactive"
            >
              {submitting
                ? pick(lang, 'جارٍ الحفظ...', 'Saving...')
                : pick(lang, 'حفظ والمتابعة لاختيار الحي', 'Save & Continue to Neighborhood')}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleJoinOrCreate} className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 space-y-6">
          {/* Clear 2-Card Neighborhood Mode Choice */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('search')}
              className={`p-4 rounded-xl border-2 text-start cursor-pointer transition-colors flex items-start gap-3 ${
                mode === 'search'
                  ? 'border-[#0F213B] bg-[#EFF6FF]/60 text-[#0F213B]'
                  : 'border-[#E2E8F0] bg-white text-[#55657D] hover:border-[#CBD5E1]'
              }`}
            >
              <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0">
                <Search className="w-5 h-5 text-[#1D4ED8]" />
              </div>
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-[#0F213B]">
                  {pick(lang, 'انضم لحي موجود', 'Join Existing Neighborhood')}
                </div>
                <div className="text-xs text-[#55657D]">
                  {pick(lang, 'ابحث باسم حيك أو مدينتك وأرسل طلب انضمام للمشرف.', 'Search your district and request supervisor approval.')}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMode('create')}
              className={`p-4 rounded-xl border-2 text-start cursor-pointer transition-colors flex items-start gap-3 ${
                mode === 'create'
                  ? 'border-[#0F213B] bg-[#EFF6FF]/60 text-[#0F213B]'
                  : 'border-[#E2E8F0] bg-white text-[#55657D] hover:border-[#CBD5E1]'
              }`}
            >
              <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-[#15803D]" />
              </div>
              <div className="space-y-0.5">
                <div className="text-sm font-bold text-[#0F213B]">
                  {pick(lang, 'سجّل حياً جديداً', 'Register New Neighborhood')}
                </div>
                <div className="text-xs text-[#55657D]">
                  {pick(lang, 'أدخل الدولة والمدينة والمنطقة وأطلق حيك فوراً.', 'Enter country, city, and area to launch yours.')}
                </div>
              </div>
            </button>
          </div>

          {mode === 'search' ? (
            <div className="space-y-4">
              <div className="relative">
                <Search className={`w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 ${lang === 'ar' ? 'right-3.5' : 'left-3.5'}`} />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={pick(lang, 'ابحث باسم الحي أو المدينة أو الدولة...', 'Search by neighborhood name, city, or country...')}
                  className={`w-full min-h-[44px] rounded-lg border border-[#CBD5E1] bg-white text-sm ${lang === 'ar' ? 'pr-10 pl-3' : 'pl-10 pr-3'}`}
                />
              </div>

              {matchingHoods.length === 0 ? (
                <div className="p-6 text-center rounded-lg border border-dashed border-[#CBD5E1] space-y-3">
                  <Building2 className="w-6 h-6 text-[#64748B] mx-auto" />
                  <p className="text-sm text-[#55657D]">
                    {pick(
                      lang,
                      'لم يتم العثور على حي مسجل بهذا الاسم. يمكنك تسجيله الآن بكل سهولة.',
                      'No registered neighborhood found yet. You can register yours with exact location details.',
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (searchText.trim()) setHoodName(searchText.trim());
                      setMode('create');
                    }}
                    className="min-h-[40px] px-4 rounded-lg border border-[#0F213B] text-[#0F213B] text-xs font-semibold cursor-pointer"
                  >
                    {pick(lang, 'تسجيل حي جديد', 'Register New Neighborhood')}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                  {matchingHoods.map((nb) => {
                    const selected = selectedExistingId === nb.id;
                    return (
                      <button
                        key={nb.id}
                        type="button"
                        onClick={() => setSelectedExistingId(nb.id)}
                        className={`w-full p-4 text-start flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          selected ? 'bg-[#EFF6FF]' : 'bg-white hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-bold text-sm text-[#0F213B]">{nb.name}</div>
                          <div className="text-xs text-[#55657D] flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {nb.district} · {nb.city} · {nb.country}
                            </span>
                          </div>
                        </div>
                        {selected && <CheckCircle2 className="w-5 h-5 text-[#1D4ED8] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#0F213B]">
                  {pick(lang, 'الدولة *', 'Country *')}
                </label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                >
                  {COMMON_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {country === 'Other' && (
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-[#0F213B]">
                    {pick(lang, 'اكتب اسم الدولة *', 'Country Name *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={customCountry}
                    onChange={(e) => setCustomCountry(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#0F213B]">
                  {pick(lang, 'المدينة / الولاية *', 'City / Region *')}
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                  placeholder={pick(lang, 'مثال: الرياض / دبي / لندن', 'e.g. Riyadh / Austin / London')}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#0F213B]">
                  {pick(lang, 'القطاع / المنطقة *', 'District / Area *')}
                </label>
                <input
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                  placeholder={pick(lang, 'مثال: شمال المدينة', 'e.g. North District')}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#0F213B]">
                  {pick(lang, 'اسم الحي الدقيق *', 'Exact Neighborhood Name *')}
                </label>
                <input
                  type="text"
                  required
                  value={hoodName}
                  onChange={(e) => setHoodName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                  placeholder={pick(lang, 'مثال: حي الياسمين', 'e.g. Oakridge Terrace')}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#0F213B]">
                  {pick(lang, 'الرمز البريدي (اختياري)', 'Postal / ZIP Code')}
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm tabular-nums"
                  placeholder="13322"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#0F213B]">
                  {pick(lang, 'معلم أو شارع قريب (اختياري)', 'Street / Landmark')}
                </label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                  placeholder={pick(lang, 'قرب مسجد النور / الحديقة', 'Near Central Park / Main Ave')}
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0]">
                <div className="text-xs text-[#55657D] tabular-nums">
                  {latitude != null && longitude != null
                    ? `${pick(lang, 'إحداثيات محفوظة:', 'GPS attached:')} ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
                    : pick(lang, 'اختياري: أرفق موقع GPS للحي بدقة.', 'Optional: attach your current GPS coordinates for accuracy.')}
                </div>
                <button
                  type="button"
                  onClick={captureGps}
                  className="min-h-[36px] px-3 rounded-md bg-white border border-[#CBD5E1] text-xs font-semibold text-[#0F213B] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>{pick(lang, 'تحديد الإحداثيات', 'Use GPS Location')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Role & Note */}
          <div className="border-t border-[#E2E8F0] pt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPreferredRole('resident')}
                className={`p-3.5 rounded-lg border text-start cursor-pointer transition-colors ${
                  preferredRole === 'resident'
                    ? 'border-[#0F213B] bg-[#F8FAFC]'
                    : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="text-sm font-bold text-[#0F213B]">
                  {pick(lang, 'أحتاج مساعدة / مقيم', 'Resident / Requester')}
                </div>
                <div className="text-xs text-[#55657D]">
                  {pick(lang, 'أرسل طلبات مساعدة، شراء، طعام أو طرود.', 'Send help requests, purchase orders, food or parcels.')}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setPreferredRole('volunteer')}
                className={`p-3.5 rounded-lg border text-start cursor-pointer transition-colors ${
                  preferredRole === 'volunteer'
                    ? 'border-[#0F213B] bg-[#F8FAFC]'
                    : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <div className="text-sm font-bold text-[#0F213B]">
                  {pick(lang, 'متطوع في الحي', 'Neighborhood Volunteer')}
                </div>
                <div className="text-xs text-[#55657D]">
                  {pick(lang, 'ساعد الجيران، استلم الطلبات والهدايا التقديرية.', 'Fulfill requests and receive real USD appreciation gifts.')}
                </div>
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#0F213B]">
                {pick(lang, 'رسالة قصيرة لمشرف الحي (اختياري)', 'Introductory Note for Supervisor')}
              </label>
              <textarea
                rows={2}
                value={joinNote}
                onChange={(e) => setJoinNote(e.target.value)}
                placeholder={pick(
                  lang,
                  'عرّف بنفسك أو اذكر رقم المبنى/الشارع لتسهيل الموافقة...',
                  'Share a short introduction or nearby street to help verify your residency...',
                )}
                className="w-full p-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
              />
            </div>

            {mode === 'search' && (
              <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyAsSupervisor}
                  onChange={(e) => setApplyAsSupervisor(e.target.checked)}
                  className="w-4 h-4 accent-[#0F213B]"
                />
                <span>
                  {pick(
                    lang,
                    'أرغب أيضاً في التقدم للمساعدة كمشرف لهذا الحي.',
                    'Also apply to help serve as a supervisor for this neighborhood.',
                  )}
                </span>
              </label>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[44px] px-4 rounded-lg border border-[#E2E8F0] text-sm font-semibold text-[#0F213B] cursor-pointer"
            >
              {pick(lang, 'السابق', 'Back')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] px-6 rounded-lg bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer jisr-interactive"
            >
              {submitting
                ? pick(lang, 'جارٍ الإرسال...', 'Submitting...')
                : mode === 'create'
                ? pick(lang, 'تسجيل الحي وتفعيله', 'Register & Launch Neighborhood')
                : pick(lang, 'إرسال طلب الانضمام', 'Send Join Request')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
