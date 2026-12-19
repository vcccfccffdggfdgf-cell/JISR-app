export interface LevelDef {
  level: number;
  minKarma: number;
  nameAr: string;
  nameEn: string;
}

export interface BadgeDef {
  id: string;
  icon: 'hand' | 'shield' | 'flame' | 'bag' | 'cake' | 'heart' | 'star' | 'crown';
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
}

export interface RewardItemDef {
  id: string;
  kind: 'temp_plus' | 'frame' | 'title';
  costKarma: number;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
  durationDays?: number;
  frameClass?: string;
  titleAr?: string;
  titleEn?: string;
}

export interface DigitalGiftDef {
  id: string;
  costKarma: number;
  emoji: string;
  labelAr: string;
  labelEn: string;
  noteAr: string;
  noteEn: string;
}

export const KARMA_PER_VERIFIED_VOLUNTEER = 50;
export const KARMA_PER_VERIFIED_REQUESTER = 15;
export const KARMA_STREAK_BONUS = 15;
export const KARMA_PER_DIGITAL_GIFT_RECEIVED = 10;

export const LEVELS: LevelDef[] = [
  { level: 1, minKarma: 0, nameAr: 'جار جديد', nameEn: 'New Neighbor' },
  { level: 2, minKarma: 50, nameAr: 'يد عون', nameEn: 'Helping Hand' },
  { level: 3, minKarma: 150, nameAr: 'جار موثوق', nameEn: 'Trusted Neighbor' },
  { level: 4, minKarma: 300, nameAr: 'بطل الحي', nameEn: 'Neighborhood Hero' },
  { level: 5, minKarma: 550, nameAr: 'سند الحي', nameEn: 'Community Pillar' },
  { level: 6, minKarma: 900, nameAr: 'قدوة الحي', nameEn: 'Civic Beacon' },
];

export const BADGES: BadgeDef[] = [
  {
    id: 'first_help',
    icon: 'hand',
    nameAr: 'أول يد عون',
    nameEn: 'First Help',
    descAr: 'إتمام أول مساعدة مؤكدة حضورياً.',
    descEn: 'Complete your first in-person verified help.',
  },
  {
    id: 'verified_trusted',
    icon: 'shield',
    nameAr: 'مُعتمد حضورياً',
    nameEn: 'In-Person Verified',
    descAr: 'تأكيد 3 مساعدات برمز التحقق أمام الجار.',
    descEn: 'Confirm 3 helps in person with a PIN/QR code.',
  },
  {
    id: 'streak_3',
    icon: 'flame',
    nameAr: 'صاحب السلسلة',
    nameEn: 'On a Streak',
    descAr: 'مساعدة الجيران 3 مرات متتالية.',
    descEn: 'Reach a 3-help streak.',
  },
  {
    id: 'purchase_hero',
    icon: 'bag',
    nameAr: 'بطل المشتريات',
    nameEn: 'Errand Champion',
    descAr: 'إنجاز طلب شراء مؤكد لجارك.',
    descEn: 'Complete a verified purchase order.',
  },
  {
    id: 'hospitality_host',
    icon: 'cake',
    nameAr: 'سفير الضيافة',
    nameEn: 'Hospitality Host',
    descAr: 'مشاركة طعام أو كيك أو طرد مؤكد مع الحي.',
    descEn: 'Complete a verified food, cake, or parcel drop.',
  },
  {
    id: 'generous_heart',
    icon: 'heart',
    nameAr: 'قلب معطاء',
    nameEn: 'Generous Heart',
    descAr: 'إرسال أول هدية رقمية تقديرية لجار.',
    descEn: 'Send your first digital appreciation gift.',
  },
  {
    id: 'pillar_5',
    icon: 'star',
    nameAr: 'نجم الحي',
    nameEn: 'District Star',
    descAr: 'إكمال 5 مساعدات مؤكدة حضورياً.',
    descEn: 'Complete 5 verified helps.',
  },
  {
    id: 'hero_10',
    icon: 'crown',
    nameAr: 'تاج العطاء',
    nameEn: 'Crown of Kindness',
    descAr: 'إكمال 10 مساعدات مؤكدة حضورياً.',
    descEn: 'Complete 10 verified helps.',
  },
];

export const REWARD_SHOP: RewardItemDef[] = [
  {
    id: 'plus_3d',
    kind: 'temp_plus',
    costKarma: 100,
    durationDays: 3,
    nameAr: 'Jisr Plus مجاناً (3 أيام)',
    nameEn: 'Free Jisr Plus (3 Days)',
    descAr: 'أولوية الطلبات، إرفاق الصور، وتجربة بلا إعلانات لمدة 3 أيام.',
    descEn: 'Priority feed placement, photos, and ad-free experience for 3 days.',
  },
  {
    id: 'plus_7d',
    kind: 'temp_plus',
    costKarma: 200,
    durationDays: 7,
    nameAr: 'Jisr Plus مجاناً (7 أيام)',
    nameEn: 'Free Jisr Plus (7 Days)',
    descAr: 'أسبوع كامل من مزايا Plus مجاناً بفضل مساعدتك للجيران.',
    descEn: 'A full week of Plus benefits unlocked by helping neighbors.',
  },
  {
    id: 'frame_emerald',
    kind: 'frame',
    costKarma: 40,
    frameClass: 'ring-2 ring-[#15803D] ring-offset-2 ring-offset-white',
    nameAr: 'إطار الزمرد الأخضر',
    nameEn: 'Emerald Frame',
    descAr: 'إطار أخضر أنيق يظهر حول صورتك في الحي ولوحة الشرف.',
    descEn: 'Crisp emerald ring around your avatar across the hub.',
  },
  {
    id: 'frame_gold',
    kind: 'frame',
    costKarma: 90,
    frameClass: 'ring-3 ring-[#D97706] ring-offset-2 ring-offset-white',
    nameAr: 'الإطار الذهبي اللامع',
    nameEn: 'Golden Frame',
    descAr: 'إطار ذهبي دافئ يميّز المتطوعين الأكثر عطاءً.',
    descEn: 'Warm amber-gold avatar ring for active contributors.',
  },
  {
    id: 'frame_royal',
    kind: 'frame',
    costKarma: 150,
    frameClass: 'ring-3 ring-[#1D4ED8] ring-offset-2 ring-offset-[#EFF6FF]',
    nameAr: 'إطار السند الملكي',
    nameEn: 'Royal Civic Frame',
    descAr: 'إطار أزرق ملكي لأبطال الحي الموثقين.',
    descEn: 'Distinctive deep-blue civic ring for verified neighborhood pillars.',
  },
  {
    id: 'title_trusted',
    kind: 'title',
    costKarma: 30,
    titleAr: 'جار موثوق',
    titleEn: 'Trusted Neighbor',
    nameAr: 'لقب: جار موثوق',
    nameEn: 'Title: Trusted Neighbor',
    descAr: 'يظهر بجانب اسمك في الطلبات والدردشة ولوحة الشرف.',
    descEn: 'Displayed beside your name in requests, chat, and leaderboard.',
  },
  {
    id: 'title_courier',
    kind: 'title',
    costKarma: 60,
    titleAr: 'بطل التوصيل',
    titleEn: 'Delivery Hero',
    nameAr: 'لقب: بطل التوصيل',
    nameEn: 'Title: Delivery Hero',
    descAr: 'لقب مميز لمن ينجز المشتريات والطرود بسرعة.',
    descEn: 'For swift errand and parcel helpers.',
  },
  {
    id: 'title_host',
    kind: 'title',
    costKarma: 60,
    titleAr: 'سفير الضيافة',
    titleEn: 'Hospitality Host',
    nameAr: 'لقب: سفير الضيافة',
    nameEn: 'Title: Hospitality Host',
    descAr: 'لقب لعشاق مشاركة الطعام والكيك مع الجيران.',
    descEn: 'For neighbors who share meals and homemade cakes.',
  },
  {
    id: 'title_beacon',
    kind: 'title',
    costKarma: 120,
    titleAr: 'قدوة الحي',
    titleEn: 'Civic Beacon',
    nameAr: 'لقب: قدوة الحي',
    nameEn: 'Title: Civic Beacon',
    descAr: 'أعلى لقب شرفي داخل مجتمع جسر.',
    descEn: 'A distinguished honor title inside your neighborhood.',
  },
];

export const DIGITAL_GIFTS: DigitalGiftDef[] = [
  {
    id: 'd_coffee',
    costKarma: 10,
    emoji: '☕',
    labelAr: 'فنجان قهوة',
    labelEn: 'Warm Coffee',
    noteAr: 'شكراً لك على وقتك ووقفتك الجميلة!',
    noteEn: 'Thanks for your time and kindness!',
  },
  {
    id: 'd_flower',
    costKarma: 15,
    emoji: '💐',
    labelAr: 'باقة ورد',
    labelEn: 'Flower Bouquet',
    noteAr: 'تقديراً لمساعدتك الطيبة في الحي.',
    noteEn: 'With appreciation for helping in our neighborhood.',
  },
  {
    id: 'd_cake',
    costKarma: 20,
    emoji: '🎂',
    labelAr: 'كعكة ضيافة',
    labelEn: 'Celebration Cake',
    noteAr: 'مجهودك أسعدنا كثيراً، دمت سنداً!',
    noteEn: 'Your help made our day brighter!',
  },
  {
    id: 'd_star',
    costKarma: 25,
    emoji: '🌟',
    labelAr: 'نجمة تقدير',
    labelEn: 'Star of Thanks',
    noteAr: 'أنت نجم الحي الحقيقي اليوم!',
    noteEn: 'You are our neighborhood star today!',
  },
  {
    id: 'd_medal',
    costKarma: 40,
    emoji: '🏅',
    labelAr: 'ميدالية كرم',
    labelEn: 'Kindness Medal',
    noteAr: 'وسام شكر رسمي لعطائك المتواصل.',
    noteEn: 'An official thank-you medal for your generosity.',
  },
];

export function getLevelForKarma(lifetimeKarma: number): {
  current: LevelDef;
  next: LevelDef | null;
  progressPct: number;
} {
  const safe = Math.max(0, lifetimeKarma || 0);
  let current = LEVELS[0];
  let next: LevelDef | null = null;
  for (let i = 0; i < LEVELS.length; i++) {
    if (safe >= LEVELS[i].minKarma) {
      current = LEVELS[i];
      next = LEVELS[i + 1] || null;
    }
  }
  if (!next) {
    return { current, next: null, progressPct: 100 };
  }
  const span = Math.max(1, next.minKarma - current.minKarma);
  const progressPct = Math.min(100, Math.round(((safe - current.minKarma) / span) * 100));
  return { current, next, progressPct };
}

export function getFrameClass(frameId: string | null | undefined): string {
  if (!frameId) return '';
  const match = REWARD_SHOP.find((r) => r.kind === 'frame' && r.id === frameId);
  return match?.frameClass || '';
}

export function getTitleLabel(titleId: string | null | undefined, lang: 'ar' | 'en'): string | null {
  if (!titleId) return null;
  const match = REWARD_SHOP.find((r) => r.kind === 'title' && r.id === titleId);
  if (!match) return null;
  return lang === 'ar' ? match.titleAr || match.nameAr : match.titleEn || match.nameEn;
}
