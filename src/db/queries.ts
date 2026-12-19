import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  communityItems,
  neighborhoodMemberships,
  neighborhoods,
  users,
} from './schema.ts';

export const INITIAL_ADMIN_EMAIL = (
  process.env['PLATFORM_ADMIN_EMAIL'] || 'ddldnofbdlddldfnlfn@gmail.com'
)
  .trim()
  .toLowerCase();

export async function getOrCreateUserByUid(uid: string, email: string, displayName?: string, photoUrl?: string) {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const shouldBeAdmin = cleanEmail === INITIAL_ADMIN_EMAIL;

    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const user = existing[0];
      if (shouldBeAdmin && !user.isPlatformAdmin) {
        const [promoted] = await db
          .update(users)
          .set({ isPlatformAdmin: true, role: 'supervisor', updatedAt: new Date() })
          .where(eq(users.id, user.id))
          .returning();
        return promoted;
      }
      return user;
    }

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        fullName: (displayName || '').trim().slice(0, 120),
        avatarUrl: photoUrl && /^https:\/\//.test(photoUrl) ? photoUrl : null,
        role: shouldBeAdmin ? 'supervisor' : 'resident',
        isPlatformAdmin: shouldBeAdmin,
        language: 'ar',
        fontScale: 'normal',
        uiMode: 'adult',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: cleanEmail, updatedAt: new Date() },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to load your account right now. Please try again.', { cause: error });
  }
}

export async function getUserMembershipsWithNeighborhood(userId: number) {
  try {
    const rows = await db
      .select({
        id: neighborhoodMemberships.id,
        neighborhoodId: neighborhoodMemberships.neighborhoodId,
        userId: neighborhoodMemberships.userId,
        approvalStatus: neighborhoodMemberships.approvalStatus,
        roleInNeighborhood: neighborhoodMemberships.roleInNeighborhood,
        joinNote: neighborhoodMemberships.joinNote,
        reviewedAt: neighborhoodMemberships.reviewedAt,
        createdAt: neighborhoodMemberships.createdAt,
        neighborhood: {
          id: neighborhoods.id,
          country: neighborhoods.country,
          city: neighborhoods.city,
          district: neighborhoods.district,
          name: neighborhoods.name,
          postalCode: neighborhoods.postalCode,
          landmark: neighborhoods.landmark,
          latitude: neighborhoods.latitude,
          longitude: neighborhoods.longitude,
          supervisorUserId: neighborhoods.supervisorUserId,
          status: neighborhoods.status,
          charterNote: neighborhoods.charterNote,
          createdAt: neighborhoods.createdAt,
        },
      })
      .from(neighborhoodMemberships)
      .innerJoin(neighborhoods, eq(neighborhoodMemberships.neighborhoodId, neighborhoods.id))
      .where(eq(neighborhoodMemberships.userId, userId))
      .orderBy(desc(neighborhoodMemberships.createdAt));

    return rows;
  } catch (error) {
    console.error('Failed to fetch user memberships:', error);
    throw new Error('Unable to load neighborhood memberships.', { cause: error });
  }
}

export async function countUserMonthlyStandardRequests(userId: number): Promise<number> {
  try {
    const startOfMonth = new Date();
    startOfMonth.setUTCDate(1);
    startOfMonth.setUTCHours(0, 0, 0, 0);

    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(communityItems)
      .where(
        and(
          eq(communityItems.requesterId, userId),
          gte(communityItems.createdAt, startOfMonth),
        ),
      );

    return row?.count ?? 0;
  } catch (error) {
    console.error('Failed to count monthly requests:', error);
    throw new Error('Unable to verify monthly request quota.', { cause: error });
  }
}

export async function isNeighborhoodSupervisor(userId: number, neighborhoodId: number): Promise<boolean> {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (u?.isPlatformAdmin) return true;
  const [n] = await db.select().from(neighborhoods).where(eq(neighborhoods.id, neighborhoodId)).limit(1);
  if (n?.supervisorUserId === userId) return true;
  const [m] = await db
    .select()
    .from(neighborhoodMemberships)
    .where(
      and(
        eq(neighborhoodMemberships.userId, userId),
        eq(neighborhoodMemberships.neighborhoodId, neighborhoodId),
        eq(neighborhoodMemberships.approvalStatus, 'approved'),
        eq(neighborhoodMemberships.roleInNeighborhood, 'supervisor'),
      ),
    )
    .limit(1);
  return Boolean(m);
}

export function parseStringArrayJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function isUserEffectivelyPro(u: typeof users.$inferSelect): boolean {
  const now = Date.now();
  if (u.isPro && (!u.proExpiresAt || u.proExpiresAt.getTime() > now)) return true;
  if (u.tempPlusUntil && u.tempPlusUntil.getTime() > now) return true;
  return false;
}

export function sanitizeUserPublic(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    age: u.age,
    avatarUrl: u.avatarUrl,
    role: u.role,
    isPlatformAdmin: u.isPlatformAdmin,
    isPro: isUserEffectivelyPro(u),
    proExpiresAt: u.proExpiresAt ? u.proExpiresAt.toISOString() : null,
    tempPlusUntil: u.tempPlusUntil ? u.tempPlusUntil.toISOString() : null,
    hasStripeCustomer: Boolean(u.stripeCustomerId),
    isBlocked: u.isBlocked,
    acceptedTermsVersion: u.acceptedTermsVersion,
    acceptedTermsAt: u.acceptedTermsAt ? u.acceptedTermsAt.toISOString() : null,
    helpsCompleted: u.helpsCompleted,
    verifiedHelpsCount: u.verifiedHelpsCount,
    karmaPoints: u.karmaPoints,
    lifetimeKarma: u.lifetimeKarma,
    helpStreak: u.helpStreak,
    equippedFrame: u.equippedFrame,
    equippedTitle: u.equippedTitle,
    unlockedRewards: parseStringArrayJson(u.unlockedRewardsJson),
    badges: parseStringArrayJson(u.badgesJson),
    giftsReceivedCount: u.giftsReceivedCount,
    giftsReceivedUsdCents: u.giftsReceivedUsdCents,
    ratingAvg: u.ratingAvg,
    ratingCount: u.ratingCount,
    language: u.language === 'en' ? 'en' : 'ar',
    fontScale:
      u.fontScale === 'large' || u.fontScale === 'xlarge' ? u.fontScale : 'normal',
    uiMode:
      u.uiMode === 'youth' || u.uiMode === 'senior' ? u.uiMode : 'adult',
    activeNeighborhoodId: u.activeNeighborhoodId,
    createdAt: u.createdAt.toISOString(),
  };
}
