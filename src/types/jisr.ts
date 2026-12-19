export type Language = 'ar' | 'en';
export type FontScale = 'normal' | 'large' | 'xlarge';
export type UiMode = 'youth' | 'adult' | 'senior';
export type UserRole = 'resident' | 'volunteer' | 'supervisor';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ItemKind = 'help' | 'purchase' | 'food_drop' | 'cake_drop' | 'parcel_drop';
export type HelpCategory =
  | 'grocery'
  | 'medicine'
  | 'repair'
  | 'escort'
  | 'companion'
  | 'delivery'
  | 'meal'
  | 'cake'
  | 'parcel';

export type ItemStatus = 'open' | 'accepted' | 'completed' | 'cancelled';
export type PostType = 'post' | 'invite' | 'notice' | 'story';
export type BillingCycle = 'monthly' | 'annual';

export type AppScreen =
  | 'welcome'
  | 'onboarding'
  | 'pending'
  | 'home'
  | 'hub'
  | 'rewards'
  | 'messages'
  | 'chat'
  | 'rating'
  | 'plans'
  | 'policies'
  | 'supervisor';

export const POLICY_VERSION = '2026-12-v1';
export const FREE_MONTHLY_REQUEST_LIMIT = 3;
export const PLUS_MONTHLY_PRICE_USD = 7.99;
export const PLUS_ANNUAL_PRICE_USD = 71.88; // $5.99/mo billed annually
export const PLUS_ANNUAL_MONTHLY_EQUIV_USD = 5.99;

export interface PurchaseItemLine {
  id: string;
  name: string;
  quantity: number;
  notes?: string;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  age: number | null;
  avatarUrl: string | null;
  role: UserRole;
  isPlatformAdmin: boolean;
  isPro: boolean;
  proExpiresAt: string | null;
  tempPlusUntil: string | null;
  hasStripeCustomer: boolean;
  isBlocked: boolean;
  acceptedTermsVersion: string | null;
  acceptedTermsAt: string | null;
  helpsCompleted: number;
  verifiedHelpsCount: number;
  karmaPoints: number;
  lifetimeKarma: number;
  helpStreak: number;
  equippedFrame: string | null;
  equippedTitle: string | null;
  unlockedRewards: string[];
  badges: string[];
  giftsReceivedCount: number;
  giftsReceivedUsdCents: number;
  ratingAvg: number;
  ratingCount: number;
  language: Language;
  fontScale: FontScale;
  uiMode: UiMode;
  activeNeighborhoodId: number | null;
  createdAt: string;
}

export interface Neighborhood {
  id: number;
  country: string;
  city: string;
  district: string;
  name: string;
  postalCode: string | null;
  landmark: string | null;
  latitude: number | null;
  longitude: number | null;
  supervisorUserId: number | null;
  supervisorName?: string | null;
  status: string;
  charterNote: string | null;
  memberCount?: number;
  createdAt: string;
}

export interface Membership {
  id: number;
  neighborhoodId: number;
  userId: number;
  approvalStatus: ApprovalStatus;
  roleInNeighborhood: UserRole;
  joinNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  neighborhood?: Neighborhood;
  memberName?: string;
  memberEmail?: string;
  memberPhone?: string;
  memberAge?: number | null;
  memberAvatarUrl?: string | null;
}

export interface CommunityItem {
  id: number;
  neighborhoodId: number;
  requesterId: number;
  volunteerId: number | null;
  requesterName?: string;
  requesterAvatarUrl?: string | null;
  requesterAge?: number | null;
  requesterRating?: number;
  volunteerName?: string | null;
  volunteerAvatarUrl?: string | null;
  neighborhoodName?: string;
  itemKind: ItemKind;
  category: HelpCategory;
  title: string;
  description: string;
  structuredItems: PurchaseItemLine[];
  preferredStore: string | null;
  estimatedBudgetUsdCents: number | null;
  costShareUsdCents: number | null;
  allergensOrSize: string | null;
  preferredTime: string;
  locationNote: string;
  latitude: number | null;
  longitude: number | null;
  imageDataUrl: string | null;
  isPriority: boolean;
  status: ItemStatus;
  ratedByRequester: boolean;
  ratedByVolunteer: boolean;
  verificationCode?: string | null;
  verifiedInPersonAt: string | null;
  acceptedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface ChatMessage {
  id: number;
  itemId: number;
  senderId: number;
  senderName?: string;
  senderAvatarUrl?: string | null;
  kind: 'text' | 'photo' | 'location' | 'gift' | 'system';
  text: string;
  imageDataUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
  createdAt: string;
}

export interface SupervisorMessage {
  id: number;
  neighborhoodId: number;
  residentUserId: number;
  residentName?: string;
  senderUserId: number;
  senderName?: string;
  senderRole: 'resident' | 'supervisor';
  text: string;
  createdAt: string;
}

export interface CommunityPost {
  id: number;
  neighborhoodId: number;
  authorId: number;
  authorName?: string;
  authorRole?: string;
  authorAvatarUrl?: string | null;
  postType: PostType;
  title: string;
  body: string;
  eventDate: string | null;
  eventLocation: string | null;
  imageDataUrl: string | null;
  isPinned: boolean;
  createdAt: string;
}

export interface GiftRecord {
  id: number;
  neighborhoodId: number | null;
  fromUserId: number;
  fromUserName?: string;
  toUserId: number;
  toUserName?: string;
  itemId: number | null;
  giftLabel: string;
  giftKind: 'usd' | 'karma';
  karmaCost: number;
  amountUsdCents: number;
  note: string | null;
  status: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  userId: number;
  userName?: string;
  kind: string;
  amountUsdCents: number;
  currency: string;
  status: string;
  description: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface ReportRecord {
  id: number;
  neighborhoodId: number | null;
  reporterId: number;
  reporterName?: string;
  reportedUserId: number;
  reportedUserName?: string;
  itemId: number | null;
  reason: string;
  status: string;
  createdAt: string;
}

export interface SupervisorApplication {
  id: number;
  neighborhoodId: number;
  neighborhoodName?: string;
  userId: number;
  applicantName?: string;
  applicantEmail?: string;
  reason: string;
  status: string;
  createdAt: string;
}

export interface SponsorRecord {
  id: number;
  neighborhoodId: number | null;
  sponsorType: 'ad' | 'charity';
  name: string;
  category: string;
  headline: string;
  description: string;
  offerText: string | null;
  contactUrl: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PublicStats {
  neighborhoodCount: number;
  memberCount: number;
  completedHelpsCount: number;
  openItemsCount: number;
}

export interface StripeStatus {
  configured: boolean;
  monthlyPriceConfigured: boolean;
  annualPriceConfigured: boolean;
  webhookConfigured: boolean;
  mode: 'live' | 'test' | 'unconfigured';
}

export interface MemberSummary {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  helpsCompleted: number;
  verifiedHelpsCount?: number;
  karmaPoints?: number;
  lifetimeKarma?: number;
  helpStreak?: number;
  equippedFrame?: string | null;
  equippedTitle?: string | null;
  badges?: string[];
  ratingAvg: number;
  ratingCount: number;
  giftsReceivedCount: number;
  giftsReceivedUsdCents: number;
  isBlocked: boolean;
  isPro: boolean;
  email?: string;
  phone?: string;
}

export interface NeighborhoodChallenge {
  id: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  current: number;
  target: number;
  completed: boolean;
  rewardNoteAr: string;
  rewardNoteEn: string;
}

export interface RewardEventRecord {
  id: number;
  userId: number;
  neighborhoodId: number | null;
  itemId: number | null;
  eventType: string;
  karmaDelta: number;
  label: string;
  createdAt: string;
}

export interface RewardsDashboardData {
  weeklyHelpsCount: number;
  weeklyDropsCount: number;
  weeklyUniqueHelpers: number;
  challenges: NeighborhoodChallenge[];
  leaderboard: MemberSummary[];
  recentEvents: RewardEventRecord[];
}

export interface CelebrationPayload {
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  karmaEarned?: number;
  newBadges?: string[];
  newLevel?: number | null;
  accent?: 'green' | 'gold' | 'blue';
}

export const GIFT_PRESETS: {
  id: string;
  labelAr: string;
  labelEn: string;
  amountUsd: number;
  noteAr: string;
  noteEn: string;
}[] = [
  {
    id: 'coffee',
    labelAr: 'فنجان قهوة وامتنان',
    labelEn: 'Coffee & Appreciation',
    amountUsd: 3,
    noteAr: 'شكراً جزيلاً على وقتك ومساندتك الكريمة.',
    noteEn: 'Thank you sincerely for your time and kindness.',
  },
  {
    id: 'tea',
    labelAr: 'ضيافة شاي وحلوى',
    labelEn: 'Tea & Treat',
    amountUsd: 5,
    noteAr: 'تقدير بسيط لعطائك في الحي.',
    noteEn: 'A small token of thanks for helping in our neighborhood.',
  },
  {
    id: 'bouquet',
    labelAr: 'باقة شكر وتقدير',
    labelEn: 'Bouquet of Thanks',
    amountUsd: 10,
    noteAr: 'مجهودك يصنع فرقاً حقيقياً في مجتمعنا.',
    noteEn: 'Your effort makes a real difference for our neighbors.',
  },
  {
    id: 'honor',
    labelAr: 'مساهمة كريمة للمتطوع',
    labelEn: 'Volunteer Honorarium',
    amountUsd: 25,
    noteAr: 'خالص الشكر والتقدير لمساندتك المتواصلة.',
    noteEn: 'Deep gratitude for your continued community support.',
  },
];

export const COMMON_COUNTRIES: string[] = [
  'Saudi Arabia',
  'United Arab Emirates',
  'United States',
  'United Kingdom',
  'Egypt',
  'Jordan',
  'Kuwait',
  'Qatar',
  'Bahrain',
  'Oman',
  'Morocco',
  'Tunisia',
  'Lebanon',
  'Iraq',
  'Turkey',
  'Canada',
  'Germany',
  'France',
  'Netherlands',
  'Australia',
  'Other',
];

export function formatUsd(amountUsd: number): string {
  return `$${amountUsd.toFixed(amountUsd % 1 === 0 ? 0 : 2)}`;
}

export function formatUsdCents(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return '$0';
  const val = cents / 100;
  return `$${val.toFixed(val % 1 === 0 ? 0 : 2)}`;
}

export function formatRelativeTime(iso: string, lang: Language): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.max(0, Math.floor(diffMs / 60000));
  if (diffMin < 1) return lang === 'ar' ? 'الآن' : 'Just now';
  if (diffMin < 60) return lang === 'ar' ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return lang === 'ar' ? `منذ ${diffHours} س` : `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return lang === 'ar' ? `منذ ${diffDays} يوم` : `${diffDays}d ago`;
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-u-nu-latn' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function mapsUrlForCoords(lat: number, lng: number): string {
  const safeLat = Math.max(-90, Math.min(90, Number(lat) || 0)).toFixed(6);
  const safeLng = Math.max(-180, Math.min(180, Number(lng) || 0)).toFixed(6);
  return `https://www.google.com/maps/search/?api=1&query=${safeLat},${safeLng}`;
}

export function deriveUiModeFromAge(age: number | null | undefined): UiMode {
  if (age == null || !Number.isFinite(age)) return 'adult';
  if (age < 30) return 'youth';
  if (age >= 60) return 'senior';
  return 'adult';
}
