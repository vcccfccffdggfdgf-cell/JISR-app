import React, { useState } from 'react';
import { CheckCircle2, FileText, Lock, Shield, Scale, CreditCard } from 'lucide-react';
import { POLICY_VERSION } from '../types/jisr';
import { useJisr } from '../context/JisrContext';
import { pick } from '../i18n/translations';

export const PoliciesView: React.FC = () => {
  const { lang, user, supportEmail, updateProfile, notify } = useJisr();
  const [section, setSection] = useState<'terms' | 'safety' | 'privacy' | 'charter' | 'billing'>('terms');
  const [saving, setSaving] = useState(false);

  const alreadyAccepted = user?.acceptedTermsVersion === POLICY_VERSION;

  const acceptNow = async () => {
    setSaving(true);
    const res = await updateProfile({ acceptTerms: true, safetyPledgeAccepted: true });
    setSaving(false);
    if (res.ok) {
      notify(
        pick(lang, 'تم توثيق موافقتك الرسمية', 'Official acceptance recorded'),
        `Version ${POLICY_VERSION}`,
        'green',
      );
    }
  };

  const tabs: { id: typeof section; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'terms', label: pick(lang, 'الشروط والأحكام', 'Terms of Service'), icon: Scale },
    { id: 'safety', label: pick(lang, 'ميثاق السلامة', 'Safety Pledge'), icon: Shield },
    { id: 'privacy', label: pick(lang, 'سياسة الخصوصية', 'Privacy Policy'), icon: Lock },
    { id: 'charter', label: pick(lang, 'ميثاق المشرفين', 'Supervisor Charter'), icon: FileText },
    { id: 'billing', label: pick(lang, 'الفوترة والاسترداد', 'Billing & Refunds'), icon: CreditCard },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 jisr-enter">
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#1D4ED8]">
            {pick(lang, `الوثيقة الرسمية · الإصدار ${POLICY_VERSION}`, `Official Governance Document · Version ${POLICY_VERSION}`)}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F213B]">
            {pick(lang, 'الشروط والأحكام وميثاق الأحياء', 'Official Conditions, Safety & Policies')}
          </h1>
          <p className="text-sm text-[#55657D]">
            {pick(
              lang,
              'تنظم هذه الوثيقة حقوق والتزامات الأعضاء والمشرفين وعمليات الدفع في منصة جسر.',
              'These binding terms govern membership, neighborhood safety, privacy, supervisor duties, and USD billing on Jisr.',
            )}
          </p>
        </div>

        {user && (
          alreadyAccepted ? (
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D] whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4" />
              <span>{pick(lang, 'مُوثّقة في حسابك', 'Accepted on your account')}</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void acceptNow()}
              className="min-h-[42px] px-4 rounded-lg bg-[#15803D] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              {saving ? pick(lang, 'جارٍ التوثيق...', 'Saving...') : pick(lang, 'الموافقة الرسمية الآن', 'Accept Terms Now')}
            </button>
          )
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = section === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`w-full min-h-[46px] px-4 rounded-lg text-start text-sm font-semibold inline-flex items-center gap-2.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0F213B] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <article className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 space-y-4 text-sm sm:text-base text-[#334155] leading-relaxed">
          {section === 'terms' && (
            <>
              <h2 className="text-xl font-bold text-[#0F213B]">
                {pick(lang, '1. الشروط والأحكام العامة', '1. Terms of Service & Community Conditions')}
              </h2>
              <p>
                {pick(
                  lang,
                  'منصة جسر تتيح للجيران في الأحياء الموثقة التنسيق المباشر للمساعدات اليومية، وطلبات الشراء، ومشاركة الطعام والمخبوزات، وتوصيل الطرود، والمنشورات المحلية. يجب أن تكون جميع البيانات المدخلة (الاسم، الهاتف، الدولة، المدينة، اسم الحي) صحيحة وحقيقية.',
                  'Jisr enables residents in verified neighborhoods to coordinate daily assistance, purchase orders, food and baked-goods sharing, parcel drop-offs, and local notices. All profile and neighborhood location details must be accurate and truthful.',
                )}
              </p>
              <ul className="list-disc ps-5 space-y-2">
                <li>{pick(lang, 'يجب ألا يقل عمر العضو عن 16 عاماً لإرسال أو قبول الطلبات.', 'Members must be at least 16 years old to submit or accept requests.')}</li>
                <li>{pick(lang, 'يُحظر تماماً تداول أو طلب أو توصيل أي مواد غير قانونية أو خطرة أو مقيدة.', 'Illegal, hazardous, prescription-restricted, or prohibited items are strictly forbidden.')}</li>
                <li>{pick(lang, 'جسر منصة تنسيق مجتمعية؛ تقع مسؤولية التحقق من المشتريات والفواتير والأطعمة والحساسيات على الطرفين مباشرة.', 'Jisr acts solely as a coordination platform. Participants are responsible for verifying receipts, purchase costs, food allergens, and parcel contents directly.')}</li>
                <li>{pick(lang, 'يحق لمشرف الحي أو إدارة المنصة تعليق أي حساب ينتهك هذه الشروط.', 'Supervisors and platform administrators may suspend accounts that violate these conditions.')}</li>
              </ul>
            </>
          )}

          {section === 'safety' && (
            <>
              <h2 className="text-xl font-bold text-[#0F213B]">
                {pick(lang, '2. ميثاق السلامة المجتمعية', '2. Community Safety Pledge')}
              </h2>
              <ul className="list-disc ps-5 space-y-2">
                <li>{pick(lang, 'التواصل داخل الدردشة الخاصة بالمنصة قبل أي لقاء حضوري أو توصيل.', 'Always coordinate inside the private in-app thread prior to meeting or delivering items.')}</li>
                <li>{pick(lang, 'عند مشاركة الطعام أو الكيك، يجب الإفصاح بوضوح عن المكونات ومسببات الحساسية (المكسرات، الغلوتين، الألبان، إلخ).', 'When sharing home-cooked food or cakes, clearly disclose ingredients and common allergens.')}</li>
                <li>{pick(lang, 'في طلبات الشراء، يُنصح بتحديد الميزانية التقديرية بوضوح وإرفاق صورة الفاتورة في المحادثة.', 'For purchase orders, confirm the estimated USD budget in advance and share a receipt photo in chat.')}</li>
                <li>{pick(lang, 'في حالات الطوارئ الطبية أو الأمنية، اتصل فوراً بخدمات الطوارئ المحلية؛ جسر ليست بديلاً عن الطوارئ.', 'For medical or safety emergencies, contact local emergency services immediately. Jisr is not an emergency dispatch service.')}</li>
              </ul>
            </>
          )}

          {section === 'privacy' && (
            <>
              <h2 className="text-xl font-bold text-[#0F213B]">
                {pick(lang, '3. سياسة الخصوصية وحماية البيانات', '3. Privacy Policy & Data Handling')}
              </h2>
              <p>
                {pick(
                  lang,
                  'تُخزَّن بيانات حسابك وعضويات الأحياء والطلبات والمحادثات في قاعدة بيانات PostgreSQL مؤمّنة على الخادم. لا نبيع بياناتك الشخصية أو أرقام هاتفك أو مواقعك لأي جهة إعلانية.',
                  'Your account profile, neighborhood memberships, requests, and messages are stored securely in PostgreSQL. Jisr never sells personal information, phone numbers, or location pins to third-party brokers.',
                )}
              </p>
              <ul className="list-disc ps-5 space-y-2">
                <li>{pick(lang, 'الدردشات الخاصة لا تظهر إلا لطرفي الطلب ومشرف الحي عند وجود بلاغ أو حاجة للتحقق.', 'Private chat threads are accessible strictly to participants and authorized neighborhood supervisors when resolving issues.')}</li>
                <li>{pick(lang, 'تُعالج بيانات البطاقات الائتمانية حصرياً عبر خوادم Stripe المشفرة؛ لا يقوم جسر بتخزين أرقام البطاقات أبداً.', 'Payment card numbers are processed exclusively by Stripe. Jisr never receives or stores raw card numbers.')}</li>
                <li>{pick(lang, 'مشاركة الموقع الجغرافي اختيارية وتتم فقط عند ضغطك على زر تحديد الإحداثيات.', 'GPS location sharing is strictly opt-in and triggered only when you tap the location button.')}</li>
              </ul>
            </>
          )}

          {section === 'charter' && (
            <>
              <h2 className="text-xl font-bold text-[#0F213B]">
                {pick(lang, '4. ميثاق مشرفي الأحياء', '4. Neighborhood Supervisor Code')}
              </h2>
              <p>
                {pick(
                  lang,
                  'يمثل مشرف الحي حلقة الوصل المسؤولة عن تنظيم الحي، مراجعة طلبات الانضمام، نشر الإشعارات الرسمية، ومعالجة البلاغات بعدالة وسرية.',
                  'Neighborhood supervisors are local stewards responsible for verifying join requests, publishing official notices, and resolving safety reports fairly and confidentially.',
                )}
              </p>
              <ul className="list-disc ps-5 space-y-2">
                <li>{pick(lang, 'الرد المهني والمنصف على جميع رسائل السكان الجدد قبل الموافقة أو الرفض.', 'Respond professionally and fairly to incoming resident messages before deciding on membership.')}</li>
                <li>{pick(lang, 'عدم استخدام صلاحيات الإشراف لأغراض تجارية أو شخصية.', 'Never misuse supervisor privileges for commercial solicitation or personal gain.')}</li>
              </ul>
            </>
          )}

          {section === 'billing' && (
            <>
              <h2 className="text-xl font-bold text-[#0F213B]">
                {pick(lang, '5. سياسة الاشتراك والمدفوعات والاسترداد (USD)', '5. Membership Billing, Gifts & Refunds (USD)')}
              </h2>
              <ul className="list-disc ps-5 space-y-2">
                <li>{pick(lang, 'جميع الأسعار مقوّمة بالدولار الأمريكي (USD): اشتراك Jisr Plus بقيمة $7.99 شهرياً أو $71.88 سنوياً.', 'All charges are processed in US Dollars (USD): Jisr Plus is $7.99/month or $71.88/year.')}</li>
                <li>{pick(lang, 'تتم معالجة جميع المدفوعات الحقيقية عبر بوابة Stripe Checkout الآمنة مع فواتير رسمية وإدارة الاشتراك عبر بوابة العملاء.', 'Real payments are processed via Stripe Checkout. Subscribers can cancel or update cards anytime via the Stripe Customer Billing Portal.')}</li>
                <li>{pick(lang, 'الهدايا الرقمية والتقديرات المالية للمتطوعين تُسجل رسمياً في سجل الهدايا فور تأكيد الدفع من Stripe.', 'Digital appreciation gifts and tips are recorded in the verified gifts ledger once Stripe confirms settlement.')}</li>
              </ul>
              {supportEmail && (
                <p className="text-xs text-[#55657D] pt-2">
                  {pick(lang, 'للاستفسارات الرسمية وطلبات الاسترداد:', 'Official billing & support contact:')}{' '}
                  <a href={`mailto:${supportEmail}`} className="text-[#1D4ED8] font-semibold hover:underline">
                    {supportEmail}
                  </a>
                </p>
              )}
            </>
          )}
        </article>
      </div>
    </div>
  );
};
