import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import Stripe from 'stripe';
import { and, desc, eq, gte, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  chatMessages,
  communityItems,
  communityPosts,
  gifts,
  neighborhoodMemberships,
  neighborhoods,
  payments,
  policyAcceptances,
  ratings,
  reports,
  rewardEvents,
  sponsors,
  supervisorApplications,
  supervisorMessages,
  users,
} from './src/db/schema.ts';
import {
  countUserMonthlyStandardRequests,
  getOrCreateUserByUid,
  getUserMembershipsWithNeighborhood,
  isNeighborhoodSupervisor,
  isUserEffectivelyPro,
  parseStringArrayJson,
  sanitizeUserPublic,
} from './src/db/queries.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  DIGITAL_GIFTS,
  KARMA_PER_DIGITAL_GIFT_RECEIVED,
  KARMA_PER_VERIFIED_REQUESTER,
  KARMA_PER_VERIFIED_VOLUNTEER,
  KARMA_STREAK_BONUS,
  REWARD_SHOP,
  getLevelForKarma,
} from './src/lib/rewards.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const POLICY_VERSION = '2026-12-v1';
const FREE_MONTHLY_REQUEST_LIMIT = 3;
const PLUS_MONTHLY_CENTS = 799;
const PLUS_ANNUAL_CENTS = 7188;

const PORT = Number(process.env['PORT'] || 3000);
const stripeSecret = (process.env['STRIPE_SECRET_KEY'] || '').trim();
const stripeWebhookSecret = (process.env['STRIPE_WEBHOOK_SECRET'] || '').trim();
const stripePriceMonthly = (process.env['STRIPE_PRICE_MONTHLY'] || '').trim();
const stripePriceAnnual = (process.env['STRIPE_PRICE_ANNUAL'] || '').trim();
const supportEmail = (process.env['SUPPORT_EMAIL'] || '').trim();

const stripeClient = stripeSecret ? new Stripe(stripeSecret) : null;

function getStripeStatus() {
  const mode: 'live' | 'test' | 'unconfigured' = !stripeSecret
    ? 'unconfigured'
    : stripeSecret.startsWith('sk_live_')
    ? 'live'
    : 'test';
  return {
    configured: Boolean(stripeClient),
    monthlyPriceConfigured: Boolean(stripePriceMonthly),
    annualPriceConfigured: Boolean(stripePriceAnnual),
    webhookConfigured: Boolean(stripeWebhookSecret),
    mode,
  };
}

function getAppBaseUrl(req: Request): string {
  const envUrl = (process.env['APP_URL'] || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//.test(envUrl)) return envUrl;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

function isSafeImageDataOrHttps(value: string | null | undefined): boolean {
  if (!value) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) {
    return value.length <= 2_600_000; // ~2MB base64 ceiling
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeHttpUrl(value: string | null | undefined): boolean {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const MAX_VERIFY_ATTEMPTS = 8;

function generateVerificationPin(): string {
  return String(crypto.randomInt(1000, 10000));
}

function extractPinFromInput(raw: string, expectedItemId: number): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}$/.test(trimmed)) return trimmed;
  const qrMatch = trimmed.match(/^JISR:(\d+):(\d{4})$/i);
  if (qrMatch) {
    const qrItemId = Number(qrMatch[1]);
    if (qrItemId !== expectedItemId) return null;
    return qrMatch[2];
  }
  return null;
}

function computeNewBadges(
  existingBadges: string[],
  stats: { verifiedHelps: number; streak: number; itemKind?: string; sentDigitalGift?: boolean },
): string[] {
  const set = new Set(existingBadges);
  const added: string[] = [];
  const add = (id: string) => {
    if (!set.has(id)) {
      set.add(id);
      added.push(id);
    }
  };
  if (stats.verifiedHelps >= 1) add('first_help');
  if (stats.verifiedHelps >= 3) add('verified_trusted');
  if (stats.streak >= 3) add('streak_3');
  if (stats.verifiedHelps >= 5) add('pillar_5');
  if (stats.verifiedHelps >= 10) add('hero_10');
  if (stats.itemKind === 'purchase' && stats.verifiedHelps >= 1) add('purchase_hero');
  if (
    stats.itemKind &&
    ['food_drop', 'cake_drop', 'parcel_drop'].includes(stats.itemKind) &&
    stats.verifiedHelps >= 1
  ) {
    add('hospitality_host');
  }
  if (stats.sentDigitalGift) add('generous_heart');
  return added;
}

async function applyCompletedStripeSession(session: Stripe.Checkout.Session) {
  const sessionId = session.id;
  const [paymentRow] = await db
    .select()
    .from(payments)
    .where(eq(payments.stripeSessionId, sessionId))
    .limit(1);

  if (!paymentRow) return;
  if (paymentRow.status === 'paid') return;

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id ?? null;

  await db
    .update(payments)
    .set({
      status: 'paid',
      stripePaymentIntentId: paymentIntentId,
      paidAt: new Date(),
    })
    .where(eq(payments.id, paymentRow.id));

  if (paymentRow.kind === 'subscription') {
    const subId =
      typeof session.subscription === 'string'
        ? session.subscription
        : session.subscription?.id ?? null;
    const customerId =
      typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;

    const cycle = session.metadata?.billingCycle === 'annual' ? 'annual' : 'monthly';
    const expires = new Date();
    expires.setUTCDate(expires.getUTCDate() + (cycle === 'annual' ? 366 : 32));

    await db
      .update(users)
      .set({
        isPro: true,
        stripeCustomerId: customerId ?? undefined,
        stripeSubscriptionId: subId ?? undefined,
        proExpiresAt: expires,
        updatedAt: new Date(),
      })
      .where(eq(users.id, paymentRow.userId));

    await db
      .update(communityItems)
      .set({ isPriority: true })
      .where(and(eq(communityItems.requesterId, paymentRow.userId), eq(communityItems.status, 'open')));
  } else if (paymentRow.kind === 'gift') {
    const [giftRow] = await db
      .select()
      .from(gifts)
      .where(eq(gifts.stripeSessionId, sessionId))
      .limit(1);

    if (giftRow && giftRow.status !== 'paid') {
      await db.update(gifts).set({ status: 'paid' }).where(eq(gifts.id, giftRow.id));
      await db
        .update(users)
        .set({
          giftsReceivedCount: sql`${users.giftsReceivedCount} + 1`,
          giftsReceivedUsdCents: sql`${users.giftsReceivedUsdCents} + ${giftRow.amountUsdCents}`,
        })
        .where(eq(users.id, giftRow.toUserId));

      if (giftRow.itemId) {
        await db.insert(chatMessages).values({
          itemId: giftRow.itemId,
          senderId: giftRow.fromUserId,
          kind: 'gift',
          text: `${giftRow.giftLabel} ($${(giftRow.amountUsdCents / 100).toFixed(2)})${giftRow.note ? ` — ${giftRow.note}` : ''}`,
        });
      }
    }
  }
}

async function resolveCurrentDbUser(req: AuthRequest) {
  const tokenUser = req.user!;
  return getOrCreateUserByUid(
    tokenUser.uid,
    tokenUser.email ?? '',
    tokenUser.name,
    tokenUser.picture,
  );
}

const app = express();
app.set('trust proxy', 1);

// 1. Raw-body Stripe webhook BEFORE express.json()
app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  async (req: Request, res: Response) => {
    if (!stripeClient || !stripeWebhookSecret) {
      res.status(503).json({ error: 'Stripe webhook is not configured.' });
      return;
    }
    const sig = req.headers['stripe-signature'];
    if (!sig || typeof sig !== 'string') {
      res.status(400).json({ error: 'Missing Stripe signature.' });
      return;
    }

    let event: Stripe.Event;
    try {
      event = stripeClient.webhooks.constructEvent(req.body, sig, stripeWebhookSecret);
    } catch (err) {
      console.error('Stripe webhook signature verification failed:', err);
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }

    try {
      if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.payment_status === 'paid') {
          await applyCompletedStripeSession(session);
        }
      } else if (event.type === 'customer.subscription.deleted') {
        const sub = event.data.object as Stripe.Subscription;
        await db
          .update(users)
          .set({ isPro: false, stripeSubscriptionId: null, proExpiresAt: null, updatedAt: new Date() })
          .where(eq(users.stripeSubscriptionId, sub.id));
      } else if (event.type === 'invoice.payment_failed') {
        const inv = event.data.object as Stripe.Invoice;
        const customerId = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
        if (customerId) {
          console.warn('Stripe invoice payment failed for customer:', customerId);
        }
      }
      res.json({ received: true });
    } catch (error) {
      console.error('Stripe webhook processing error:', error);
      res.status(500).json({ error: 'Webhook handler error.' });
    }
  },
);

app.use(express.json({ limit: '4mb' }));

// Public routes
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/public/policies', (_req, res) => {
  res.json({
    policyVersion: POLICY_VERSION,
    supportEmail: supportEmail || null,
    stripe: getStripeStatus(),
    monthlyPriceUsd: PLUS_MONTHLY_CENTS / 100,
    annualPriceUsd: PLUS_ANNUAL_CENTS / 100,
    freeMonthlyLimit: FREE_MONTHLY_REQUEST_LIMIT,
  });
});

app.get('/api/public/stats', async (_req, res) => {
  try {
    const [[nbRow], [memberRow], [completedRow], [openRow]] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(neighborhoods),
      db.select({ count: sql<number>`count(*)::int` }).from(users),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(communityItems)
        .where(eq(communityItems.status, 'completed')),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(communityItems)
        .where(eq(communityItems.status, 'open')),
    ]);

    res.json({
      neighborhoodCount: nbRow?.count ?? 0,
      memberCount: memberRow?.count ?? 0,
      completedHelpsCount: completedRow?.count ?? 0,
      openItemsCount: openRow?.count ?? 0,
    });
  } catch (error) {
    console.error('Public stats query error:', error);
    res.status(500).json({ error: 'Unable to load community statistics.' });
  }
});

app.get('/api/public/neighborhoods', async (req, res) => {
  try {
    const q = String(req.query['q'] || '').trim();
    const country = String(req.query['country'] || '').trim();
    const city = String(req.query['city'] || '').trim();

    const conditions = [];
    if (country) conditions.push(ilike(neighborhoods.country, `%${country}%`));
    if (city) conditions.push(ilike(neighborhoods.city, `%${city}%`));
    if (q) {
      conditions.push(
        or(
          ilike(neighborhoods.name, `%${q}%`),
          ilike(neighborhoods.district, `%${q}%`),
          ilike(neighborhoods.city, `%${q}%`),
          ilike(neighborhoods.country, `%${q}%`),
        ),
      );
    }

    const rows = await db
      .select({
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
        supervisorName: users.fullName,
      })
      .from(neighborhoods)
      .leftJoin(users, eq(neighborhoods.supervisorUserId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(neighborhoods.createdAt))
      .limit(40);

    const counts = await db
      .select({
        neighborhoodId: neighborhoodMemberships.neighborhoodId,
        count: sql<number>`count(*)::int`,
      })
      .from(neighborhoodMemberships)
      .where(eq(neighborhoodMemberships.approvalStatus, 'approved'))
      .groupBy(neighborhoodMemberships.neighborhoodId);

    const countMap = new Map(counts.map((c) => [c.neighborhoodId, c.count]));

    res.json({
      neighborhoods: rows.map((r) => ({
        ...r,
        memberCount: countMap.get(r.id) ?? 0,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Public neighborhoods query error:', error);
    res.status(500).json({ error: 'Unable to search neighborhoods.' });
  }
});

// Authenticated profile & onboarding
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const memberships = await getUserMembershipsWithNeighborhood(dbUser.id);
    const monthlyUsed = await countUserMonthlyStandardRequests(dbUser.id);

    res.json({
      user: sanitizeUserPublic(dbUser),
      memberships: memberships.map((m) => ({
        ...m,
        reviewedAt: m.reviewedAt ? m.reviewedAt.toISOString() : null,
        createdAt: m.createdAt.toISOString(),
        neighborhood: {
          ...m.neighborhood,
          createdAt: m.neighborhood.createdAt.toISOString(),
        },
      })),
      monthlyRequestsUsed: monthlyUsed,
      stripe: getStripeStatus(),
      policyVersion: POLICY_VERSION,
    });
  } catch (error) {
    console.error('GET /api/me failed:', error);
    res.status(500).json({ error: 'Failed to load your account.' });
  }
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(5).max(30).optional(),
  age: z.number().int().min(16).max(110).nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  language: z.enum(['ar', 'en']).optional(),
  fontScale: z.enum(['normal', 'large', 'xlarge']).optional(),
  uiMode: z.enum(['youth', 'adult', 'senior']).optional(),
  activeNeighborhoodId: z.number().int().positive().nullable().optional(),
  acceptTerms: z.boolean().optional(),
  safetyPledgeAccepted: z.boolean().optional(),
});

app.put('/api/me/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please check your profile details and try again.' });
      return;
    }
    const data = parsed.data;
    if (data.avatarUrl !== undefined && !isSafeImageDataOrHttps(data.avatarUrl)) {
      res.status(400).json({ error: 'Invalid profile image format or size (max 2MB).' });
      return;
    }

    const dbUser = await resolveCurrentDbUser(req);

    if (data.activeNeighborhoodId !== undefined && data.activeNeighborhoodId !== null) {
      const [membership] = await db
        .select()
        .from(neighborhoodMemberships)
        .where(
          and(
            eq(neighborhoodMemberships.userId, dbUser.id),
            eq(neighborhoodMemberships.neighborhoodId, data.activeNeighborhoodId),
          ),
        )
        .limit(1);
      if (!membership && !dbUser.isPlatformAdmin) {
        res.status(403).json({ error: 'You are not a member of that neighborhood.' });
        return;
      }
    }

    const updateValues: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (data.fullName !== undefined) updateValues.fullName = data.fullName;
    if (data.phone !== undefined) updateValues.phone = data.phone;
    if (data.age !== undefined) updateValues.age = data.age;
    if (data.avatarUrl !== undefined) updateValues.avatarUrl = data.avatarUrl;
    if (data.language !== undefined) updateValues.language = data.language;
    if (data.fontScale !== undefined) updateValues.fontScale = data.fontScale;
    if (data.uiMode !== undefined) {
      updateValues.uiMode = data.uiMode;
    } else if (data.age !== undefined && data.age !== null && !dbUser.uiMode) {
      updateValues.uiMode = data.age < 30 ? 'youth' : data.age >= 60 ? 'senior' : 'adult';
    }
    if (data.activeNeighborhoodId !== undefined) {
      updateValues.activeNeighborhoodId = data.activeNeighborhoodId;
    }
    if (data.acceptTerms) {
      updateValues.acceptedTermsVersion = POLICY_VERSION;
      updateValues.acceptedTermsAt = new Date();
    }

    const [updated] = await db
      .update(users)
      .set(updateValues)
      .where(eq(users.id, dbUser.id))
      .returning();

    if (data.acceptTerms) {
      await db.insert(policyAcceptances).values({
        userId: dbUser.id,
        policyVersion: POLICY_VERSION,
        safetyPledgeAccepted: Boolean(data.safetyPledgeAccepted ?? true),
      });
    }

    res.json({ user: sanitizeUserPublic(updated) });
  } catch (error) {
    console.error('PUT /api/me/profile failed:', error);
    res.status(500).json({ error: 'Failed to save your profile.' });
  }
});

app.put('/api/me/role', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ role: z.enum(['resident', 'volunteer', 'supervisor']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    const nextRole = parsed.data.role;

    if (nextRole === 'supervisor' && !dbUser.isPlatformAdmin) {
      // Check if user supervises at least one neighborhood
      const [owned] = await db
        .select()
        .from(neighborhoods)
        .where(eq(neighborhoods.supervisorUserId, dbUser.id))
        .limit(1);
      if (!owned) {
        res.status(403).json({ error: 'You must be an approved neighborhood supervisor to switch to Supervisor mode.' });
        return;
      }
    }

    const [updated] = await db
      .update(users)
      .set({ role: nextRole, updatedAt: new Date() })
      .where(eq(users.id, dbUser.id))
      .returning();

    res.json({ user: sanitizeUserPublic(updated) });
  } catch (error) {
    console.error('PUT /api/me/role failed:', error);
    res.status(500).json({ error: 'Failed to update role.' });
  }
});

// Structured Neighborhood Join or Create
const joinSchema = z.object({
  existingNeighborhoodId: z.number().int().positive().optional(),
  country: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  postalCode: z.string().trim().max(30).nullable().optional(),
  landmark: z.string().trim().max(160).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  joinNote: z.string().trim().max(500).optional(),
  preferredRole: z.enum(['resident', 'volunteer']).default('resident'),
  applyAsSupervisor: z.boolean().optional(),
  charterNote: z.string().trim().max(400).optional(),
});

app.post('/api/neighborhoods/join-or-create', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = joinSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete the required neighborhood location fields.' });
      return;
    }

    const dbUser = await resolveCurrentDbUser(req);
    const data = parsed.data;
    let targetNeighborhoodId = data.existingNeighborhoodId;
    let createdNew = false;

    if (!targetNeighborhoodId) {
      if (!data.country || !data.city || !data.district || !data.name) {
        res.status(400).json({
          error: 'Please enter Country, City/Region, District/Area, and Neighborhood Name.',
        });
        return;
      }

      // Check for exact match first to prevent duplicate neighborhoods
      const [existingMatch] = await db
        .select()
        .from(neighborhoods)
        .where(
          and(
            ilike(neighborhoods.country, data.country),
            ilike(neighborhoods.city, data.city),
            ilike(neighborhoods.name, data.name),
          ),
        )
        .limit(1);

      if (existingMatch) {
        targetNeighborhoodId = existingMatch.id;
      } else {
        const [newHood] = await db
          .insert(neighborhoods)
          .values({
            country: data.country,
            city: data.city,
            district: data.district,
            name: data.name,
            postalCode: data.postalCode || null,
            landmark: data.landmark || null,
            latitude: data.latitude ?? null,
            longitude: data.longitude ?? null,
            supervisorUserId: dbUser.id,
            createdByUserId: dbUser.id,
            status: 'active',
            charterNote: data.charterNote || null,
          })
          .returning();
        targetNeighborhoodId = newHood.id;
        createdNew = true;
      }
    }

    const [hood] = await db
      .select()
      .from(neighborhoods)
      .where(eq(neighborhoods.id, targetNeighborhoodId!))
      .limit(1);

    if (!hood) {
      res.status(404).json({ error: 'Selected neighborhood was not found.' });
      return;
    }

    const autoApprove = createdNew || dbUser.isPlatformAdmin || hood.supervisorUserId === dbUser.id;
    const roleInHood = createdNew ? 'supervisor' : data.preferredRole;

    const [membership] = await db
      .insert(neighborhoodMemberships)
      .values({
        neighborhoodId: hood.id,
        userId: dbUser.id,
        approvalStatus: autoApprove ? 'approved' : 'pending',
        roleInNeighborhood: roleInHood,
        joinNote: data.joinNote || null,
        reviewedByUserId: autoApprove ? dbUser.id : null,
        reviewedAt: autoApprove ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: [neighborhoodMemberships.neighborhoodId, neighborhoodMemberships.userId],
        set: {
          joinNote: data.joinNote || null,
          roleInNeighborhood: roleInHood,
        },
      })
      .returning();

    await db
      .update(users)
      .set({
        activeNeighborhoodId: hood.id,
        role: createdNew ? 'supervisor' : data.preferredRole,
        updatedAt: new Date(),
      })
      .where(eq(users.id, dbUser.id));

    if (!createdNew) {
      const noteText =
        data.joinNote?.trim() ||
        `Hello supervisor, I would like to join ${hood.name} (${hood.district}, ${hood.city}).`;
      await db.insert(supervisorMessages).values({
        neighborhoodId: hood.id,
        residentUserId: dbUser.id,
        senderUserId: dbUser.id,
        senderRole: 'resident',
        text: noteText,
      });

      if (data.applyAsSupervisor) {
        await db.insert(supervisorApplications).values({
          neighborhoodId: hood.id,
          userId: dbUser.id,
          reason: data.joinNote?.trim() || `Requesting to help supervise ${hood.name}.`,
          status: 'pending',
        });
      }
    }

    res.json({
      neighborhood: { ...hood, createdAt: hood.createdAt.toISOString() },
      membership: {
        ...membership,
        reviewedAt: membership.reviewedAt ? membership.reviewedAt.toISOString() : null,
        createdAt: membership.createdAt.toISOString(),
      },
      createdNew,
    });
  } catch (error) {
    console.error('POST /api/neighborhoods/join-or-create failed:', error);
    res.status(500).json({ error: 'Unable to join or create neighborhood.' });
  }
});

app.get('/api/neighborhoods/:id/overview', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const nbId = Number(req.params['id']);
    if (!Number.isInteger(nbId) || nbId <= 0) {
      res.status(400).json({ error: 'Invalid neighborhood ID.' });
      return;
    }

    const [hood] = await db
      .select({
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
        supervisorName: users.fullName,
      })
      .from(neighborhoods)
      .leftJoin(users, eq(neighborhoods.supervisorUserId, users.id))
      .where(eq(neighborhoods.id, nbId))
      .limit(1);

    if (!hood) {
      res.status(404).json({ error: 'Neighborhood not found.' });
      return;
    }

    const [[membersCount], [openCount], [completedCount], sponsorRows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(neighborhoodMemberships)
        .where(
          and(
            eq(neighborhoodMemberships.neighborhoodId, nbId),
            eq(neighborhoodMemberships.approvalStatus, 'approved'),
          ),
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(communityItems)
        .where(and(eq(communityItems.neighborhoodId, nbId), eq(communityItems.status, 'open'))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(communityItems)
        .where(and(eq(communityItems.neighborhoodId, nbId), eq(communityItems.status, 'completed'))),
      db
        .select()
        .from(sponsors)
        .where(
          and(
            eq(sponsors.isActive, true),
            or(eq(sponsors.neighborhoodId, nbId), sql`${sponsors.neighborhoodId} IS NULL`),
          ),
        )
        .orderBy(desc(sponsors.createdAt))
        .limit(8),
    ]);

    const visibleSponsors = isUserEffectivelyPro(dbUser)
      ? sponsorRows.filter((s) => s.sponsorType === 'charity')
      : sponsorRows;

    res.json({
      neighborhood: {
        ...hood,
        memberCount: membersCount?.count ?? 0,
        createdAt: hood.createdAt.toISOString(),
      },
      stats: {
        memberCount: membersCount?.count ?? 0,
        openItemsCount: openCount?.count ?? 0,
        completedHelpsCount: completedCount?.count ?? 0,
      },
      sponsors: visibleSponsors.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })),
    });
  } catch (error) {
    console.error('GET neighborhood overview failed:', error);
    res.status(500).json({ error: 'Failed to load neighborhood overview.' });
  }
});

// Helper to verify active approved membership
async function ensureApprovedMembership(userId: number, neighborhoodId: number, isAdmin: boolean) {
  if (isAdmin) return true;
  const [m] = await db
    .select()
    .from(neighborhoodMemberships)
    .where(
      and(
        eq(neighborhoodMemberships.userId, userId),
        eq(neighborhoodMemberships.neighborhoodId, neighborhoodId),
        eq(neighborhoodMemberships.approvalStatus, 'approved'),
      ),
    )
    .limit(1);
  return Boolean(m);
}

// Community Items: Help, Purchase, Food, Cake, Parcel
app.get('/api/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const nbId = Number(req.query['neighborhoodId'] || dbUser.activeNeighborhoodId || 0);
    if (!nbId) {
      res.json({ items: [] });
      return;
    }

    const allowed = await ensureApprovedMembership(dbUser.id, nbId, dbUser.isPlatformAdmin);
    if (!allowed) {
      res.status(403).json({ error: 'Neighborhood approval is required to view member items.' });
      return;
    }

    const itemKind = String(req.query['itemKind'] || '').trim();
    const status = String(req.query['status'] || '').trim();
    const category = String(req.query['category'] || '').trim();
    const q = String(req.query['q'] || '').trim();

    const conditions = [eq(communityItems.neighborhoodId, nbId)];
    if (itemKind && itemKind !== 'all') conditions.push(eq(communityItems.itemKind, itemKind));
    if (status && status !== 'all') conditions.push(eq(communityItems.status, status));
    if (category && category !== 'all') conditions.push(eq(communityItems.category, category));
    if (q) {
      conditions.push(
        or(
          ilike(communityItems.title, `%${q}%`),
          ilike(communityItems.description, `%${q}%`),
          ilike(communityItems.locationNote, `%${q}%`),
        )!,
      );
    }

    const rows = await db
      .select()
      .from(communityItems)
      .where(and(...conditions))
      .orderBy(desc(communityItems.isPriority), desc(communityItems.createdAt))
      .limit(100);

    const userIds = Array.from(
      new Set(
        rows
          .flatMap((r) => [r.requesterId, r.volunteerId])
          .filter((v): v is number => typeof v === 'number'),
      ),
    );

    const memberRows =
      userIds.length > 0
        ? await db
            .select({
              id: users.id,
              fullName: users.fullName,
              avatarUrl: users.avatarUrl,
              age: users.age,
              ratingAvg: users.ratingAvg,
            })
            .from(users)
            .where(or(...userIds.map((id) => eq(users.id, id))))
        : [];
    const userMap = new Map(memberRows.map((u) => [u.id, u]));

    const [nb] = await db
      .select({ name: neighborhoods.name })
      .from(neighborhoods)
      .where(eq(neighborhoods.id, nbId))
      .limit(1);

    res.json({
      items: rows.map((r) => {
        const reqUser = userMap.get(r.requesterId);
        const volUser = r.volunteerId ? userMap.get(r.volunteerId) : undefined;
        let structuredItems = [];
        try {
          structuredItems = r.structuredItemsJson ? JSON.parse(r.structuredItemsJson) : [];
        } catch {
          structuredItems = [];
        }
        return {
          ...r,
          structuredItems,
          verificationCode:
            r.requesterId === dbUser.id && r.status === 'accepted' ? r.verificationCode : null,
          verifiedInPersonAt: r.verifiedInPersonAt ? r.verifiedInPersonAt.toISOString() : null,
          neighborhoodName: nb?.name || '',
          requesterName: reqUser?.fullName || 'Neighbor',
          requesterAvatarUrl: reqUser?.avatarUrl || null,
          requesterAge: reqUser?.age ?? null,
          requesterRating: reqUser?.ratingAvg ?? 5,
          volunteerName: volUser?.fullName || null,
          volunteerAvatarUrl: volUser?.avatarUrl || null,
          acceptedAt: r.acceptedAt ? r.acceptedAt.toISOString() : null,
          completedAt: r.completedAt ? r.completedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        };
      }),
    });
  } catch (error) {
    console.error('GET /api/items failed:', error);
    res.status(500).json({ error: 'Unable to load neighborhood items.' });
  }
});

const createItemSchema = z.object({
  neighborhoodId: z.number().int().positive(),
  itemKind: z.enum(['help', 'purchase', 'food_drop', 'cake_drop', 'parcel_drop']),
  category: z.enum([
    'grocery',
    'medicine',
    'repair',
    'escort',
    'companion',
    'delivery',
    'meal',
    'cake',
    'parcel',
  ]),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(5).max(1500),
  structuredItems: z
    .array(
      z.object({
        id: z.string().max(80),
        name: z.string().trim().min(1).max(120),
        quantity: z.number().int().min(1).max(99),
        notes: z.string().trim().max(160).optional(),
      }),
    )
    .max(30)
    .optional(),
  preferredStore: z.string().trim().max(120).nullable().optional(),
  estimatedBudgetUsd: z.number().min(0).max(5000).nullable().optional(),
  costShareUsd: z.number().min(0).max(2000).nullable().optional(),
  allergensOrSize: z.string().trim().max(240).nullable().optional(),
  preferredTime: z.string().trim().min(1).max(100),
  locationNote: z.string().trim().min(2).max(200),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  imageDataUrl: z.string().nullable().optional(),
});

app.post('/api/items', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required item fields clearly.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    if (dbUser.isBlocked) {
      res.status(403).json({ error: 'Your account is temporarily restricted by the supervisor.' });
      return;
    }
    const data = parsed.data;
    const allowed = await ensureApprovedMembership(dbUser.id, data.neighborhoodId, dbUser.isPlatformAdmin);
    if (!allowed) {
      res.status(403).json({ error: 'Wait for supervisor approval before posting in this neighborhood.' });
      return;
    }
    if (!isSafeImageDataOrHttps(data.imageDataUrl)) {
      res.status(400).json({ error: 'Invalid photo attachment format or file exceeds 2MB.' });
      return;
    }

    const effectivePro = isUserEffectivelyPro(dbUser);
    if (!effectivePro) {
      const used = await countUserMonthlyStandardRequests(dbUser.id);
      if (used >= FREE_MONTHLY_REQUEST_LIMIT) {
        res.status(402).json({
          error: `Monthly free limit (${FREE_MONTHLY_REQUEST_LIMIT}) reached. Earn Karma or upgrade to Jisr Plus for unlimited posts.`,
          code: 'QUOTA_REACHED',
        });
        return;
      }
    }

    const [created] = await db
      .insert(communityItems)
      .values({
        neighborhoodId: data.neighborhoodId,
        requesterId: dbUser.id,
        itemKind: data.itemKind,
        category: data.category,
        title: data.title,
        description: data.description,
        structuredItemsJson: data.structuredItems ? JSON.stringify(data.structuredItems) : null,
        preferredStore: data.preferredStore || null,
        estimatedBudgetUsdCents:
          data.estimatedBudgetUsd != null ? Math.round(data.estimatedBudgetUsd * 100) : null,
        costShareUsdCents: data.costShareUsd != null ? Math.round(data.costShareUsd * 100) : null,
        allergensOrSize: data.allergensOrSize || null,
        preferredTime: data.preferredTime,
        locationNote: data.locationNote,
        latitude: data.latitude ?? null,
        longitude: data.longitude ?? null,
        imageDataUrl: effectivePro ? data.imageDataUrl || null : null,
        isPriority: effectivePro,
        status: 'open',
      })
      .returning();

    res.status(201).json({
      item: {
        ...created,
        verificationCode: null,
        verifiedInPersonAt: null,
        structuredItems: data.structuredItems || [],
        createdAt: created.createdAt.toISOString(),
        acceptedAt: null,
        completedAt: null,
      },
    });
  } catch (error) {
    console.error('POST /api/items failed:', error);
    res.status(500).json({ error: 'Unable to submit your request.' });
  }
});

app.post('/api/items/:id/accept', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    if (dbUser.isBlocked) {
      res.status(403).json({ error: 'Your account is restricted.' });
      return;
    }
    const itemId = Number(req.params['id']);
    const [item] = await db.select().from(communityItems).where(eq(communityItems.id, itemId)).limit(1);
    if (!item || item.status !== 'open') {
      res.status(404).json({ error: 'This item is no longer open.' });
      return;
    }
    if (item.requesterId === dbUser.id) {
      res.status(400).json({ error: 'You cannot accept your own request.' });
      return;
    }
    const allowed = await ensureApprovedMembership(dbUser.id, item.neighborhoodId, dbUser.isPlatformAdmin);
    if (!allowed) {
      res.status(403).json({ error: 'Neighborhood approval required.' });
      return;
    }

    const pinCode = generateVerificationPin();
    const [updated] = await db
      .update(communityItems)
      .set({
        status: 'accepted',
        volunteerId: dbUser.id,
        acceptedAt: new Date(),
        verificationCode: pinCode,
        verifyAttempts: 0,
      })
      .where(and(eq(communityItems.id, itemId), eq(communityItems.status, 'open')))
      .returning();

    if (!updated) {
      res.status(409).json({ error: 'Another volunteer just accepted this item.' });
      return;
    }

    await db.insert(chatMessages).values({
      itemId,
      senderId: dbUser.id,
      kind: 'system',
      text: `${dbUser.fullName || dbUser.email} accepted this request. When the help is done in person, the requester shows their private 4-digit/QR confirmation code so both neighbors earn Karma rewards.`,
    });

    // Never expose the verificationCode back to the volunteer
    const { verificationCode: _secret, ...safeUpdated } = updated;
    res.json({
      item: {
        ...safeUpdated,
        verificationCode: null,
        verifiedInPersonAt: null,
        acceptedAt: updated.acceptedAt?.toISOString() ?? null,
      },
    });
  } catch (error) {
    console.error('Accept item failed:', error);
    res.status(500).json({ error: 'Failed to accept item.' });
  }
});

// In-person 4-digit PIN or QR confirmation (Volunteer enters code shown by Requester)
app.post('/api/items/:id/verify-code', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ code: z.string().trim().min(4).max(80) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter the 4-digit confirmation code.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    const itemId = Number(req.params['id']);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      res.status(400).json({ error: 'Invalid item ID.' });
      return;
    }

    const [item] = await db.select().from(communityItems).where(eq(communityItems.id, itemId)).limit(1);
    if (!item || item.status !== 'accepted') {
      res.status(404).json({ error: 'This request is not currently awaiting confirmation.' });
      return;
    }
    if (item.volunteerId !== dbUser.id) {
      res.status(403).json({
        error: 'Ask the volunteer helping you to enter or scan your code right in front of you.',
      });
      return;
    }
    if (!item.verificationCode) {
      res.status(400).json({ error: 'No active confirmation code is set for this item.' });
      return;
    }
    if (item.verifyAttempts >= MAX_VERIFY_ATTEMPTS) {
      res.status(429).json({
        error: 'Maximum verification attempts reached. Please ask the neighborhood supervisor for help.',
      });
      return;
    }

    const candidatePin = extractPinFromInput(parsed.data.code, itemId);
    if (!candidatePin || candidatePin !== item.verificationCode) {
      const [bumped] = await db
        .update(communityItems)
        .set({ verifyAttempts: sql`${communityItems.verifyAttempts} + 1` })
        .where(eq(communityItems.id, itemId))
        .returning({ verifyAttempts: communityItems.verifyAttempts });
      const remaining = Math.max(0, MAX_VERIFY_ATTEMPTS - (bumped?.verifyAttempts ?? item.verifyAttempts + 1));
      res.status(400).json({
        error: `Confirmation code did not match. Remaining attempts: ${remaining}.`,
        code: 'CODE_MISMATCH',
        remainingAttempts: remaining,
      });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const now = new Date();
      const [completed] = await tx
        .update(communityItems)
        .set({
          status: 'completed',
          completedAt: now,
          verifiedInPersonAt: now,
          verificationCode: null,
        })
        .where(and(eq(communityItems.id, itemId), eq(communityItems.status, 'accepted')))
        .returning();

      if (!completed) return null;

      const [vol] = await tx.select().from(users).where(eq(users.id, dbUser.id)).limit(1);
      const nextVerifiedCount = (vol?.verifiedHelpsCount ?? 0) + 1;
      const nextStreak = (vol?.helpStreak ?? 0) + 1;
      const streakBonus = nextStreak >= 3 ? KARMA_STREAK_BONUS : 0;
      const volKarmaEarned = KARMA_PER_VERIFIED_VOLUNTEER + streakBonus;

      const oldLevel = getLevelForKarma(vol?.lifetimeKarma ?? 0).current.level;
      const newLifetime = (vol?.lifetimeKarma ?? 0) + volKarmaEarned;
      const newLevel = getLevelForKarma(newLifetime).current.level;

      const existingVolBadges = parseStringArrayJson(vol?.badgesJson);
      const addedVolBadges = computeNewBadges(existingVolBadges, {
        verifiedHelps: nextVerifiedCount,
        streak: nextStreak,
        itemKind: completed.itemKind,
      });
      const mergedVolBadges = Array.from(new Set([...existingVolBadges, ...addedVolBadges]));

      await tx
        .update(users)
        .set({
          helpsCompleted: sql`${users.helpsCompleted} + 1`,
          verifiedHelpsCount: nextVerifiedCount,
          helpStreak: nextStreak,
          karmaPoints: sql`${users.karmaPoints} + ${volKarmaEarned}`,
          lifetimeKarma: newLifetime,
          badgesJson: JSON.stringify(mergedVolBadges),
          updatedAt: now,
        })
        .where(eq(users.id, dbUser.id));

      await tx
        .update(users)
        .set({
          karmaPoints: sql`${users.karmaPoints} + ${KARMA_PER_VERIFIED_REQUESTER}`,
          lifetimeKarma: sql`${users.lifetimeKarma} + ${KARMA_PER_VERIFIED_REQUESTER}`,
          updatedAt: now,
        })
        .where(eq(users.id, completed.requesterId));

      await tx.insert(rewardEvents).values([
        {
          userId: dbUser.id,
          neighborhoodId: completed.neighborhoodId,
          itemId: completed.id,
          eventType: 'verified_help_volunteer',
          karmaDelta: volKarmaEarned,
          label: `Verified help: ${completed.title}`,
        },
        {
          userId: completed.requesterId,
          neighborhoodId: completed.neighborhoodId,
          itemId: completed.id,
          eventType: 'verified_help_requester',
          karmaDelta: KARMA_PER_VERIFIED_REQUESTER,
          label: `Confirmed help in person: ${completed.title}`,
        },
      ]);

      await tx.insert(chatMessages).values({
        itemId: completed.id,
        senderId: dbUser.id,
        kind: 'system',
        text: `Verified in person! Both neighbors earned Karma rewards (+${volKarmaEarned} volunteer, +${KARMA_PER_VERIFIED_REQUESTER} requester). Thank you for strengthening our neighborhood!`,
      });

      return {
        karmaEarned: volKarmaEarned,
        requesterKarma: KARMA_PER_VERIFIED_REQUESTER,
        streak: nextStreak,
        newBadges: addedVolBadges,
        oldLevel,
        newLevel: newLevel > oldLevel ? newLevel : null,
        verifiedInPersonAt: now.toISOString(),
      };
    });

    if (!result) {
      res.status(409).json({ error: 'This help was already verified.' });
      return;
    }

    res.json({ ok: true, ...result });
  } catch (error) {
    console.error('Verify code failed:', error);
    res.status(500).json({ error: 'Unable to verify confirmation code.' });
  }
});

app.post('/api/items/:id/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const itemId = Number(req.params['id']);
    const [item] = await db.select().from(communityItems).where(eq(communityItems.id, itemId)).limit(1);
    if (!item || item.status !== 'accepted') {
      res.status(404).json({ error: 'Item is not currently in progress.' });
      return;
    }
    const isParticipant = item.requesterId === dbUser.id || item.volunteerId === dbUser.id;
    const isSup = await isNeighborhoodSupervisor(dbUser.id, item.neighborhoodId);
    if (!isParticipant && !isSup) {
      res.status(403).json({ error: 'Not authorized to close this item.' });
      return;
    }

    await db
      .update(communityItems)
      .set({ status: 'completed', completedAt: new Date() })
      .where(eq(communityItems.id, itemId));

    if (item.volunteerId) {
      await db
        .update(users)
        .set({ helpsCompleted: sql`${users.helpsCompleted} + 1` })
        .where(eq(users.id, item.volunteerId));
    }

    await db.insert(chatMessages).values({
      itemId,
      senderId: dbUser.id,
      kind: 'system',
      text: 'Marked as Completed. Thank you for helping our neighborhood.',
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('Complete item failed:', error);
    res.status(500).json({ error: 'Failed to mark item completed.' });
  }
});

app.post('/api/items/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const itemId = Number(req.params['id']);
    const [item] = await db.select().from(communityItems).where(eq(communityItems.id, itemId)).limit(1);
    if (!item || item.status === 'completed' || item.status === 'cancelled') {
      res.status(400).json({ error: 'This item cannot be cancelled.' });
      return;
    }
    const isParticipant = item.requesterId === dbUser.id || item.volunteerId === dbUser.id;
    const isSup = await isNeighborhoodSupervisor(dbUser.id, item.neighborhoodId);
    if (!isParticipant && !isSup) {
      res.status(403).json({ error: 'Not authorized to cancel this item.' });
      return;
    }

    await db.update(communityItems).set({ status: 'cancelled' }).where(eq(communityItems.id, itemId));
    await db.insert(chatMessages).values({
      itemId,
      senderId: dbUser.id,
      kind: 'system',
      text: `Cancelled by ${dbUser.fullName || dbUser.email}.`,
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('Cancel item failed:', error);
    res.status(500).json({ error: 'Failed to cancel item.' });
  }
});

// Private Chat with Photos & Location Sharing
app.get('/api/items/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const itemId = Number(req.params['id']);
    const [item] = await db.select().from(communityItems).where(eq(communityItems.id, itemId)).limit(1);
    if (!item) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const isParticipant = item.requesterId === dbUser.id || item.volunteerId === dbUser.id;
    const isSup = await isNeighborhoodSupervisor(dbUser.id, item.neighborhoodId);
    if (!isParticipant && !isSup) {
      res.status(403).json({ error: 'This private conversation is restricted to participants.' });
      return;
    }

    const rows = await db
      .select({
        id: chatMessages.id,
        itemId: chatMessages.itemId,
        senderId: chatMessages.senderId,
        kind: chatMessages.kind,
        text: chatMessages.text,
        imageDataUrl: chatMessages.imageDataUrl,
        latitude: chatMessages.latitude,
        longitude: chatMessages.longitude,
        locationLabel: chatMessages.locationLabel,
        createdAt: chatMessages.createdAt,
        senderName: users.fullName,
        senderAvatarUrl: users.avatarUrl,
      })
      .from(chatMessages)
      .innerJoin(users, eq(chatMessages.senderId, users.id))
      .where(eq(chatMessages.itemId, itemId))
      .orderBy(chatMessages.createdAt);

    res.json({
      messages: rows.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET messages failed:', error);
    res.status(500).json({ error: 'Unable to load messages.' });
  }
});

app.post('/api/items/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      kind: z.enum(['text', 'photo', 'location']).default('text'),
      text: z.string().trim().max(1500).optional(),
      imageDataUrl: z.string().nullable().optional(),
      latitude: z.number().min(-90).max(90).nullable().optional(),
      longitude: z.number().min(-180).max(180).nullable().optional(),
      locationLabel: z.string().trim().max(180).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid message payload.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    if (dbUser.isBlocked) {
      res.status(403).json({ error: 'Your account is restricted.' });
      return;
    }
    const itemId = Number(req.params['id']);
    const [item] = await db.select().from(communityItems).where(eq(communityItems.id, itemId)).limit(1);
    if (!item) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const isParticipant = item.requesterId === dbUser.id || item.volunteerId === dbUser.id;
    const isSup = await isNeighborhoodSupervisor(dbUser.id, item.neighborhoodId);
    if (!isParticipant && !isSup) {
      res.status(403).json({ error: 'Not allowed to send messages in this thread.' });
      return;
    }

    const d = parsed.data;
    if (d.kind === 'text' && !d.text) {
      res.status(400).json({ error: 'Message text cannot be empty.' });
      return;
    }
    if (d.kind === 'photo' && (!d.imageDataUrl || !isSafeImageDataOrHttps(d.imageDataUrl))) {
      res.status(400).json({ error: 'Valid photo attachment (max 2MB) is required.' });
      return;
    }
    if (d.kind === 'location' && (d.latitude == null || d.longitude == null)) {
      res.status(400).json({ error: 'Valid GPS coordinates are required.' });
      return;
    }

    const [created] = await db
      .insert(chatMessages)
      .values({
        itemId,
        senderId: dbUser.id,
        kind: d.kind,
        text: d.text || '',
        imageDataUrl: d.kind === 'photo' ? d.imageDataUrl || null : null,
        latitude: d.kind === 'location' ? d.latitude ?? null : null,
        longitude: d.kind === 'location' ? d.longitude ?? null : null,
        locationLabel: d.kind === 'location' ? d.locationLabel || 'Shared pin' : null,
      })
      .returning();

    res.status(201).json({
      message: {
        ...created,
        senderName: dbUser.fullName || dbUser.email,
        senderAvatarUrl: dbUser.avatarUrl,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('POST message failed:', error);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

// Ratings
app.post('/api/items/:id/rate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      stars: z.number().int().min(1).max(5),
      comment: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please select 1 to 5 stars.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    const itemId = Number(req.params['id']);
    const [item] = await db.select().from(communityItems).where(eq(communityItems.id, itemId)).limit(1);
    if (!item || item.status !== 'completed') {
      res.status(400).json({ error: 'Only completed items can be rated.' });
      return;
    }
    const isRequester = item.requesterId === dbUser.id;
    const isVolunteer = item.volunteerId === dbUser.id;
    if (!isRequester && !isVolunteer) {
      res.status(403).json({ error: 'Only participants can submit ratings.' });
      return;
    }
    const targetUserId = isRequester ? item.volunteerId : item.requesterId;
    if (!targetUserId) {
      res.status(400).json({ error: 'No counterparty found to rate.' });
      return;
    }
    if ((isRequester && item.ratedByRequester) || (isVolunteer && item.ratedByVolunteer)) {
      res.status(409).json({ error: 'You already submitted a rating for this item.' });
      return;
    }

    await db.insert(ratings).values({
      itemId,
      fromUserId: dbUser.id,
      toUserId: targetUserId,
      stars: parsed.data.stars,
      comment: parsed.data.comment || '',
    });

    await db
      .update(communityItems)
      .set(isRequester ? { ratedByRequester: true } : { ratedByVolunteer: true })
      .where(eq(communityItems.id, itemId));

    const [avgRow] = await db
      .select({
        avg: sql<number>`ROUND(AVG(${ratings.stars})::numeric, 2)::float`,
        count: sql<number>`count(*)::int`,
      })
      .from(ratings)
      .where(eq(ratings.toUserId, targetUserId));

    await db
      .update(users)
      .set({
        ratingAvg: avgRow?.avg ?? 5,
        ratingCount: avgRow?.count ?? 0,
      })
      .where(eq(users.id, targetUserId));

    res.json({ ok: true });
  } catch (error) {
    console.error('POST rate failed:', error);
    res.status(500).json({ error: 'Failed to submit rating.' });
  }
});

// Community Posts, Invites, Stories & Official Supervisor Notices
app.get('/api/posts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const nbId = Number(req.query['neighborhoodId'] || dbUser.activeNeighborhoodId || 0);
    if (!nbId) {
      res.json({ posts: [] });
      return;
    }
    const allowed = await ensureApprovedMembership(dbUser.id, nbId, dbUser.isPlatformAdmin);
    if (!allowed) {
      res.status(403).json({ error: 'Neighborhood approval required.' });
      return;
    }

    const postType = String(req.query['postType'] || '').trim();
    const conditions = [eq(communityPosts.neighborhoodId, nbId)];
    if (postType && postType !== 'all') conditions.push(eq(communityPosts.postType, postType));

    const rows = await db
      .select({
        id: communityPosts.id,
        neighborhoodId: communityPosts.neighborhoodId,
        authorId: communityPosts.authorId,
        postType: communityPosts.postType,
        title: communityPosts.title,
        body: communityPosts.body,
        eventDate: communityPosts.eventDate,
        eventLocation: communityPosts.eventLocation,
        imageDataUrl: communityPosts.imageDataUrl,
        isPinned: communityPosts.isPinned,
        createdAt: communityPosts.createdAt,
        authorName: users.fullName,
        authorRole: users.role,
        authorAvatarUrl: users.avatarUrl,
      })
      .from(communityPosts)
      .innerJoin(users, eq(communityPosts.authorId, users.id))
      .where(and(...conditions))
      .orderBy(desc(communityPosts.isPinned), desc(communityPosts.createdAt))
      .limit(80);

    res.json({
      posts: rows.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET /api/posts failed:', error);
    res.status(500).json({ error: 'Unable to load neighborhood posts.' });
  }
});

app.post('/api/posts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      neighborhoodId: z.number().int().positive(),
      postType: z.enum(['post', 'invite', 'notice', 'story']),
      title: z.string().trim().min(3).max(140),
      body: z.string().trim().min(8).max(2500),
      eventDate: z.string().trim().max(80).nullable().optional(),
      eventLocation: z.string().trim().max(160).nullable().optional(),
      imageDataUrl: z.string().nullable().optional(),
      isPinned: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a clear title and message.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    if (dbUser.isBlocked) {
      res.status(403).json({ error: 'Your account is restricted.' });
      return;
    }
    const d = parsed.data;
    const isSup = await isNeighborhoodSupervisor(dbUser.id, d.neighborhoodId);
    const allowed = await ensureApprovedMembership(dbUser.id, d.neighborhoodId, dbUser.isPlatformAdmin);
    if (!allowed) {
      res.status(403).json({ error: 'Neighborhood approval required.' });
      return;
    }
    if (d.postType === 'notice' && !isSup) {
      res.status(403).json({ error: 'Only neighborhood supervisors can post official notices.' });
      return;
    }
    if (!isSafeImageDataOrHttps(d.imageDataUrl)) {
      res.status(400).json({ error: 'Invalid image attachment.' });
      return;
    }

    const [created] = await db
      .insert(communityPosts)
      .values({
        neighborhoodId: d.neighborhoodId,
        authorId: dbUser.id,
        postType: d.postType,
        title: d.title,
        body: d.body,
        eventDate: d.eventDate || null,
        eventLocation: d.eventLocation || null,
        imageDataUrl: d.imageDataUrl || null,
        isPinned: isSup ? Boolean(d.isPinned) : false,
      })
      .returning();

    res.status(201).json({
      post: {
        ...created,
        authorName: dbUser.fullName || dbUser.email,
        authorRole: dbUser.role,
        authorAvatarUrl: dbUser.avatarUrl,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('POST /api/posts failed:', error);
    res.status(500).json({ error: 'Failed to publish post.' });
  }
});

app.delete('/api/posts/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const postId = Number(req.params['id']);
    const [post] = await db.select().from(communityPosts).where(eq(communityPosts.id, postId)).limit(1);
    if (!post) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    const isSup = await isNeighborhoodSupervisor(dbUser.id, post.neighborhoodId);
    if (post.authorId !== dbUser.id && !isSup) {
      res.status(403).json({ error: 'Not allowed to delete this post.' });
      return;
    }
    await db.delete(communityPosts).where(eq(communityPosts.id, postId));
    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/posts failed:', error);
    res.status(500).json({ error: 'Failed to delete post.' });
  }
});

// Resident <-> Supervisor Messages
app.get('/api/supervisor/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const nbId = Number(req.query['neighborhoodId'] || dbUser.activeNeighborhoodId || 0);
    if (!nbId) {
      res.json({ messages: [] });
      return;
    }
    const residentUserId = Number(req.query['residentUserId'] || dbUser.id);
    const isSup = await isNeighborhoodSupervisor(dbUser.id, nbId);
    if (residentUserId !== dbUser.id && !isSup) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    const rows = await db
      .select({
        id: supervisorMessages.id,
        neighborhoodId: supervisorMessages.neighborhoodId,
        residentUserId: supervisorMessages.residentUserId,
        senderUserId: supervisorMessages.senderUserId,
        senderRole: supervisorMessages.senderRole,
        text: supervisorMessages.text,
        createdAt: supervisorMessages.createdAt,
        senderName: users.fullName,
      })
      .from(supervisorMessages)
      .innerJoin(users, eq(supervisorMessages.senderUserId, users.id))
      .where(
        and(
          eq(supervisorMessages.neighborhoodId, nbId),
          eq(supervisorMessages.residentUserId, residentUserId),
        ),
      )
      .orderBy(supervisorMessages.createdAt);

    res.json({
      messages: rows.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET supervisor messages failed:', error);
    res.status(500).json({ error: 'Failed to load supervisor messages.' });
  }
});

app.post('/api/supervisor/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      neighborhoodId: z.number().int().positive(),
      residentUserId: z.number().int().positive().optional(),
      text: z.string().trim().min(1).max(1500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    const nbId = parsed.data.neighborhoodId;
    const isSup = await isNeighborhoodSupervisor(dbUser.id, nbId);
    const targetResidentId = parsed.data.residentUserId || dbUser.id;
    const senderRole: 'resident' | 'supervisor' =
      isSup && targetResidentId !== dbUser.id ? 'supervisor' : 'resident';

    if (targetResidentId !== dbUser.id && !isSup) {
      res.status(403).json({ error: 'Not authorized to message this resident.' });
      return;
    }

    const [created] = await db
      .insert(supervisorMessages)
      .values({
        neighborhoodId: nbId,
        residentUserId: targetResidentId,
        senderUserId: dbUser.id,
        senderRole,
        text: parsed.data.text,
      })
      .returning();

    res.status(201).json({
      message: {
        ...created,
        senderName: dbUser.fullName || dbUser.email,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('POST supervisor message failed:', error);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

// Members & Gifts
app.get('/api/members', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const nbId = Number(req.query['neighborhoodId'] || dbUser.activeNeighborhoodId || 0);
    if (!nbId) {
      res.json({ members: [] });
      return;
    }
    const allowed = await ensureApprovedMembership(dbUser.id, nbId, dbUser.isPlatformAdmin);
    if (!allowed) {
      res.status(403).json({ error: 'Neighborhood approval required.' });
      return;
    }

    const rows = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        role: neighborhoodMemberships.roleInNeighborhood,
        helpsCompleted: users.helpsCompleted,
        verifiedHelpsCount: users.verifiedHelpsCount,
        karmaPoints: users.karmaPoints,
        lifetimeKarma: users.lifetimeKarma,
        helpStreak: users.helpStreak,
        equippedFrame: users.equippedFrame,
        equippedTitle: users.equippedTitle,
        badgesJson: users.badgesJson,
        ratingAvg: users.ratingAvg,
        ratingCount: users.ratingCount,
        giftsReceivedCount: users.giftsReceivedCount,
        giftsReceivedUsdCents: users.giftsReceivedUsdCents,
        isBlocked: users.isBlocked,
        isPro: users.isPro,
        proExpiresAt: users.proExpiresAt,
        tempPlusUntil: users.tempPlusUntil,
      })
      .from(neighborhoodMemberships)
      .innerJoin(users, eq(neighborhoodMemberships.userId, users.id))
      .where(
        and(
          eq(neighborhoodMemberships.neighborhoodId, nbId),
          eq(neighborhoodMemberships.approvalStatus, 'approved'),
        ),
      )
      .orderBy(desc(users.lifetimeKarma), desc(users.helpsCompleted), desc(users.ratingAvg));

    const now = Date.now();
    res.json({
      members: rows.map((r) => ({
        id: r.id,
        fullName: r.fullName,
        avatarUrl: r.avatarUrl,
        role: r.role,
        helpsCompleted: r.helpsCompleted,
        verifiedHelpsCount: r.verifiedHelpsCount,
        karmaPoints: r.karmaPoints,
        lifetimeKarma: r.lifetimeKarma,
        helpStreak: r.helpStreak,
        equippedFrame: r.equippedFrame,
        equippedTitle: r.equippedTitle,
        badges: parseStringArrayJson(r.badgesJson),
        ratingAvg: r.ratingAvg,
        ratingCount: r.ratingCount,
        giftsReceivedCount: r.giftsReceivedCount,
        giftsReceivedUsdCents: r.giftsReceivedUsdCents,
        isBlocked: r.isBlocked,
        isPro: Boolean(
          (r.isPro && (!r.proExpiresAt || r.proExpiresAt.getTime() > now)) ||
            (r.tempPlusUntil && r.tempPlusUntil.getTime() > now),
        ),
      })),
    });
  } catch (error) {
    console.error('GET /api/members failed:', error);
    res.status(500).json({ error: 'Failed to load neighborhood members.' });
  }
});

app.get('/api/gifts', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const rows = await db
      .select()
      .from(gifts)
      .where(or(eq(gifts.fromUserId, dbUser.id), eq(gifts.toUserId, dbUser.id)))
      .orderBy(desc(gifts.createdAt))
      .limit(50);

    const ids = Array.from(new Set(rows.flatMap((g) => [g.fromUserId, g.toUserId])));
    const uRows =
      ids.length > 0
        ? await db
            .select({ id: users.id, fullName: users.fullName })
            .from(users)
            .where(or(...ids.map((id) => eq(users.id, id))))
        : [];
    const map = new Map(uRows.map((u) => [u.id, u.fullName]));

    res.json({
      gifts: rows.map((g) => ({
        ...g,
        giftKind: g.giftKind === 'karma' ? 'karma' : 'usd',
        karmaCost: g.karmaCost ?? 0,
        fromUserName: map.get(g.fromUserId) || 'Member',
        toUserName: map.get(g.toUserId) || 'Member',
        createdAt: g.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET /api/gifts failed:', error);
    res.status(500).json({ error: 'Failed to load gifts ledger.' });
  }
});

// Send Free In-App Digital Gift Using Karma Points
app.post('/api/gifts/send-karma', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      toUserId: z.number().int().positive(),
      giftId: z.string().trim().min(2).max(40),
      note: z.string().trim().max(300).optional(),
      itemId: z.number().int().positive().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid digital gift selection.' });
      return;
    }

    const dbUser = await resolveCurrentDbUser(req);
    const giftDef = DIGITAL_GIFTS.find((g) => g.id === parsed.data.giftId);
    if (!giftDef) {
      res.status(404).json({ error: 'Gift not found in catalog.' });
      return;
    }
    if (parsed.data.toUserId === dbUser.id) {
      res.status(400).json({ error: 'You cannot send a gift to yourself.' });
      return;
    }

    const [recipient] = await db.select().from(users).where(eq(users.id, parsed.data.toUserId)).limit(1);
    if (!recipient) {
      res.status(404).json({ error: 'Recipient not found.' });
      return;
    }

    const txRes = await db.transaction(async (tx) => {
      const [debited] = await tx
        .update(users)
        .set({
          karmaPoints: sql`${users.karmaPoints} - ${giftDef.costKarma}`,
          updatedAt: new Date(),
        })
        .where(and(eq(users.id, dbUser.id), gte(users.karmaPoints, giftDef.costKarma)))
        .returning();

      if (!debited) return null;

      const existingSenderBadges = parseStringArrayJson(debited.badgesJson);
      const addedBadges = computeNewBadges(existingSenderBadges, {
        verifiedHelps: debited.verifiedHelpsCount,
        streak: debited.helpStreak,
        sentDigitalGift: true,
      });
      if (addedBadges.length > 0) {
        await tx
          .update(users)
          .set({ badgesJson: JSON.stringify(Array.from(new Set([...existingSenderBadges, ...addedBadges]))) })
          .where(eq(users.id, dbUser.id));
      }

      await tx
        .update(users)
        .set({
          giftsReceivedCount: sql`${users.giftsReceivedCount} + 1`,
          karmaPoints: sql`${users.karmaPoints} + ${KARMA_PER_DIGITAL_GIFT_RECEIVED}`,
          lifetimeKarma: sql`${users.lifetimeKarma} + ${KARMA_PER_DIGITAL_GIFT_RECEIVED}`,
          updatedAt: new Date(),
        })
        .where(eq(users.id, recipient.id));

      const labelAr = `${giftDef.emoji} ${giftDef.labelAr}`;
      await tx.insert(gifts).values({
        neighborhoodId: dbUser.activeNeighborhoodId ?? null,
        fromUserId: dbUser.id,
        toUserId: recipient.id,
        itemId: parsed.data.itemId ?? null,
        giftLabel: labelAr,
        giftKind: 'karma',
        karmaCost: giftDef.costKarma,
        amountUsdCents: 0,
        note: parsed.data.note || giftDef.noteAr,
        status: 'delivered',
      });

      await tx.insert(rewardEvents).values([
        {
          userId: dbUser.id,
          neighborhoodId: dbUser.activeNeighborhoodId ?? null,
          itemId: parsed.data.itemId ?? null,
          eventType: 'digital_gift_sent',
          karmaDelta: -giftDef.costKarma,
          label: `Sent ${labelAr} to ${recipient.fullName || 'Neighbor'}`,
        },
        {
          userId: recipient.id,
          neighborhoodId: dbUser.activeNeighborhoodId ?? null,
          itemId: parsed.data.itemId ?? null,
          eventType: 'digital_gift_received',
          karmaDelta: KARMA_PER_DIGITAL_GIFT_RECEIVED,
          label: `Received ${labelAr} from ${dbUser.fullName || 'Neighbor'}`,
        },
      ]);

      if (parsed.data.itemId) {
        await tx.insert(chatMessages).values({
          itemId: parsed.data.itemId,
          senderId: dbUser.id,
          kind: 'gift',
          text: `${labelAr} — ${parsed.data.note || giftDef.noteAr}`,
        });
      }

      return { addedBadges };
    });

    if (!txRes) {
      res.status(400).json({
        error: `You need ${giftDef.costKarma} Karma points to send this gift. Help a neighbor and verify with the 4-digit/QR code to earn points!`,
        code: 'INSUFFICIENT_KARMA',
      });
      return;
    }

    res.json({ ok: true, gift: giftDef, newBadges: txRes.addedBadges });
  } catch (error) {
    console.error('Send karma gift failed:', error);
    res.status(500).json({ error: 'Unable to send digital gift.' });
  }
});

// Rewards Dashboard: Weekly Challenges, Honor Leaderboard & Events
app.get('/api/rewards/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const nbId = Number(req.query['neighborhoodId'] || dbUser.activeNeighborhoodId || 0);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    let weeklyHelpsCount = 0;
    let weeklyDropsCount = 0;
    let weeklyUniqueHelpers = 0;
    let leaderboard: Array<{
      id: number;
      fullName: string;
      avatarUrl: string | null;
      role: string;
      helpsCompleted: number;
      verifiedHelpsCount: number;
      karmaPoints: number;
      lifetimeKarma: number;
      helpStreak: number;
      equippedFrame: string | null;
      equippedTitle: string | null;
      badges: string[];
      ratingAvg: number;
      ratingCount: number;
      giftsReceivedCount: number;
      giftsReceivedUsdCents: number;
      isBlocked: boolean;
      isPro: boolean;
    }> = [];

    if (nbId && (await ensureApprovedMembership(dbUser.id, nbId, dbUser.isPlatformAdmin))) {
      const [weeklyItems, topMembers] = await Promise.all([
        db
          .select({
            itemKind: communityItems.itemKind,
            volunteerId: communityItems.volunteerId,
            verifiedInPersonAt: communityItems.verifiedInPersonAt,
            status: communityItems.status,
          })
          .from(communityItems)
          .where(and(eq(communityItems.neighborhoodId, nbId), gte(communityItems.createdAt, weekAgo))),
        db
          .select({
            id: users.id,
            fullName: users.fullName,
            avatarUrl: users.avatarUrl,
            role: neighborhoodMemberships.roleInNeighborhood,
            helpsCompleted: users.helpsCompleted,
            verifiedHelpsCount: users.verifiedHelpsCount,
            karmaPoints: users.karmaPoints,
            lifetimeKarma: users.lifetimeKarma,
            helpStreak: users.helpStreak,
            equippedFrame: users.equippedFrame,
            equippedTitle: users.equippedTitle,
            badgesJson: users.badgesJson,
            ratingAvg: users.ratingAvg,
            ratingCount: users.ratingCount,
            giftsReceivedCount: users.giftsReceivedCount,
            giftsReceivedUsdCents: users.giftsReceivedUsdCents,
            isBlocked: users.isBlocked,
            isPro: users.isPro,
            proExpiresAt: users.proExpiresAt,
            tempPlusUntil: users.tempPlusUntil,
          })
          .from(neighborhoodMemberships)
          .innerJoin(users, eq(neighborhoodMemberships.userId, users.id))
          .where(
            and(
              eq(neighborhoodMemberships.neighborhoodId, nbId),
              eq(neighborhoodMemberships.approvalStatus, 'approved'),
            ),
          )
          .orderBy(desc(users.lifetimeKarma), desc(users.verifiedHelpsCount), desc(users.helpsCompleted))
          .limit(10),
      ]);

      const verifiedThisWeek = weeklyItems.filter((i) => i.verifiedInPersonAt !== null);
      weeklyHelpsCount = verifiedThisWeek.length;
      weeklyDropsCount = weeklyItems.filter(
        (i) =>
          ['food_drop', 'cake_drop', 'parcel_drop'].includes(i.itemKind) &&
          i.status !== 'cancelled',
      ).length;
      weeklyUniqueHelpers = new Set(
        verifiedThisWeek.map((i) => i.volunteerId).filter((v): v is number => v !== null),
      ).size;

      const now = Date.now();
      leaderboard = topMembers.map((r) => ({
        id: r.id,
        fullName: r.fullName,
        avatarUrl: r.avatarUrl,
        role: r.role,
        helpsCompleted: r.helpsCompleted,
        verifiedHelpsCount: r.verifiedHelpsCount,
        karmaPoints: r.karmaPoints,
        lifetimeKarma: r.lifetimeKarma,
        helpStreak: r.helpStreak,
        equippedFrame: r.equippedFrame,
        equippedTitle: r.equippedTitle,
        badges: parseStringArrayJson(r.badgesJson),
        ratingAvg: r.ratingAvg,
        ratingCount: r.ratingCount,
        giftsReceivedCount: r.giftsReceivedCount,
        giftsReceivedUsdCents: r.giftsReceivedUsdCents,
        isBlocked: r.isBlocked,
        isPro: Boolean(
          (r.isPro && (!r.proExpiresAt || r.proExpiresAt.getTime() > now)) ||
            (r.tempPlusUntil && r.tempPlusUntil.getTime() > now),
        ),
      }));
    }

    const recentEvents = await db
      .select()
      .from(rewardEvents)
      .where(eq(rewardEvents.userId, dbUser.id))
      .orderBy(desc(rewardEvents.createdAt))
      .limit(20);

    const challenges = [
      {
        id: 'weekly_verified_helps',
        titleAr: 'يد عون واحدة',
        titleEn: 'Verified Helping Hands',
        descAr: 'إكمال 5 مساعدات مؤكدة حضورياً برمز التحقق داخل الحي هذا الأسبوع.',
        descEn: 'Complete 5 in-person PIN/QR verified helps in your neighborhood this week.',
        current: weeklyHelpsCount,
        target: 5,
        completed: weeklyHelpsCount >= 5,
        rewardNoteAr: 'فخر الحي وأوسمة جماعية',
        rewardNoteEn: 'District Honor & Badges',
      },
      {
        id: 'weekly_drops',
        titleAr: 'سفراء الضيافة والمشاركة',
        titleEn: 'Hospitality & Parcel Share',
        descAr: 'مشاركة 3 وجبات أو كيك أو توصيل طرود بين الجيران هذا الأسبوع.',
        descEn: 'Share 3 food, cake, or parcel drop-offs with neighbors this week.',
        current: weeklyDropsCount,
        target: 3,
        completed: weeklyDropsCount >= 3,
        rewardNoteAr: 'وسام سفير الضيافة',
        rewardNoteEn: 'Hospitality Host Badge',
      },
      {
        id: 'weekly_unique_helpers',
        titleAr: 'أبطال الحي المتنوعون',
        titleEn: 'Diverse Community Heroes',
        descAr: 'مشاركة 3 جيران مختلفين في تأكيد مساعدات حقيقية هذا الأسبوع.',
        descEn: 'Get 3 distinct neighbors completing verified helps this week.',
        current: weeklyUniqueHelpers,
        target: 3,
        completed: weeklyUniqueHelpers >= 3,
        rewardNoteAr: 'تعزيز روح التعاون',
        rewardNoteEn: 'Community Spirit Boost',
      },
    ];

    res.json({
      weeklyHelpsCount,
      weeklyDropsCount,
      weeklyUniqueHelpers,
      challenges,
      leaderboard,
      recentEvents: recentEvents.map((e) => ({
        ...e,
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('GET /api/rewards/dashboard failed:', error);
    res.status(500).json({ error: 'Unable to load rewards dashboard.' });
  }
});

// Redeem Karma for Free Temp Plus, Avatar Frames, or Titles
app.post('/api/rewards/redeem', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ rewardId: z.string().trim().min(2).max(50) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reward ID.' });
      return;
    }

    const dbUser = await resolveCurrentDbUser(req);
    const reward = REWARD_SHOP.find((r) => r.id === parsed.data.rewardId);
    if (!reward) {
      res.status(404).json({ error: 'Reward not found.' });
      return;
    }

    const currentUnlocked = parseStringArrayJson(dbUser.unlockedRewardsJson);
    if (reward.kind !== 'temp_plus' && currentUnlocked.includes(reward.id)) {
      res.status(409).json({ error: 'You already unlocked this reward.' });
      return;
    }

    const updatedUser = await db.transaction(async (tx) => {
      const [debited] = await tx
        .update(users)
        .set({
          karmaPoints: sql`${users.karmaPoints} - ${reward.costKarma}`,
          updatedAt: new Date(),
        })
        .where(and(eq(users.id, dbUser.id), gte(users.karmaPoints, reward.costKarma)))
        .returning();

      if (!debited) return null;

      const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
      if (reward.kind === 'temp_plus') {
        const baseTime =
          debited.tempPlusUntil && debited.tempPlusUntil.getTime() > Date.now()
            ? debited.tempPlusUntil.getTime()
            : Date.now();
        patch.tempPlusUntil = new Date(baseTime + (reward.durationDays ?? 3) * 24 * 60 * 60 * 1000);
      } else {
        const nextUnlocked = Array.from(
          new Set([...parseStringArrayJson(debited.unlockedRewardsJson), reward.id]),
        );
        patch.unlockedRewardsJson = JSON.stringify(nextUnlocked);
        if (reward.kind === 'frame') patch.equippedFrame = reward.id;
        if (reward.kind === 'title') patch.equippedTitle = reward.id;
      }

      const [finalUser] = await tx
        .update(users)
        .set(patch)
        .where(eq(users.id, dbUser.id))
        .returning();

      await tx.insert(rewardEvents).values({
        userId: dbUser.id,
        neighborhoodId: dbUser.activeNeighborhoodId ?? null,
        eventType: `redeem_${reward.kind}`,
        karmaDelta: -reward.costKarma,
        label: reward.nameAr,
      });

      return finalUser;
    });

    if (!updatedUser) {
      res.status(400).json({
        error: `You need ${reward.costKarma} Karma points to unlock this reward.`,
        code: 'INSUFFICIENT_KARMA',
      });
      return;
    }

    res.json({ user: sanitizeUserPublic(updatedUser), reward });
  } catch (error) {
    console.error('Redeem reward failed:', error);
    res.status(500).json({ error: 'Unable to redeem reward right now.' });
  }
});

// Equip / Unequip unlocked Frame or Title
app.post('/api/rewards/equip', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      frameId: z.string().trim().max(50).nullable().optional(),
      titleId: z.string().trim().max(50).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid selection.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    const unlocked = new Set(parseStringArrayJson(dbUser.unlockedRewardsJson));
    const patch: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };

    if (parsed.data.frameId !== undefined) {
      if (parsed.data.frameId !== null && !unlocked.has(parsed.data.frameId)) {
        res.status(403).json({ error: 'Unlock this frame first with Karma points.' });
        return;
      }
      patch.equippedFrame = parsed.data.frameId;
    }
    if (parsed.data.titleId !== undefined) {
      if (parsed.data.titleId !== null && !unlocked.has(parsed.data.titleId)) {
        res.status(403).json({ error: 'Unlock this title first with Karma points.' });
        return;
      }
      patch.equippedTitle = parsed.data.titleId;
    }

    const [updated] = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, dbUser.id))
      .returning();

    res.json({ user: sanitizeUserPublic(updated) });
  } catch (error) {
    console.error('Equip reward failed:', error);
    res.status(500).json({ error: 'Unable to update your profile style.' });
  }
});

app.post('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      neighborhoodId: z.number().int().positive().nullable().optional(),
      reportedUserId: z.number().int().positive(),
      itemId: z.number().int().positive().nullable().optional(),
      reason: z.string().trim().min(5).max(800),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please explain the safety concern clearly.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    await db.insert(reports).values({
      neighborhoodId: parsed.data.neighborhoodId ?? dbUser.activeNeighborhoodId ?? null,
      reporterId: dbUser.id,
      reportedUserId: parsed.data.reportedUserId,
      itemId: parsed.data.itemId ?? null,
      reason: parsed.data.reason,
      status: 'open',
    });
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('POST /api/reports failed:', error);
    res.status(500).json({ error: 'Failed to submit report.' });
  }
});

// Supervisor & Governance Dashboard
app.get('/api/supervisor/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const nbId = Number(req.query['neighborhoodId'] || dbUser.activeNeighborhoodId || 0);
    if (!nbId) {
      res.status(400).json({ error: 'Select a neighborhood first.' });
      return;
    }
    const isSup = await isNeighborhoodSupervisor(dbUser.id, nbId);
    if (!isSup) {
      res.status(403).json({ error: 'Supervisor permission required for this neighborhood.' });
      return;
    }

    const [
      membershipRows,
      msgRows,
      reportRows,
      appRows,
      sponsorRows,
      paymentRows,
    ] = await Promise.all([
      db
        .select({
          id: neighborhoodMemberships.id,
          neighborhoodId: neighborhoodMemberships.neighborhoodId,
          userId: neighborhoodMemberships.userId,
          approvalStatus: neighborhoodMemberships.approvalStatus,
          roleInNeighborhood: neighborhoodMemberships.roleInNeighborhood,
          joinNote: neighborhoodMemberships.joinNote,
          reviewedAt: neighborhoodMemberships.reviewedAt,
          createdAt: neighborhoodMemberships.createdAt,
          memberName: users.fullName,
          memberEmail: users.email,
          memberPhone: users.phone,
          memberAge: users.age,
          memberAvatarUrl: users.avatarUrl,
          isBlocked: users.isBlocked,
          isPro: users.isPro,
          helpsCompleted: users.helpsCompleted,
          ratingAvg: users.ratingAvg,
        })
        .from(neighborhoodMemberships)
        .innerJoin(users, eq(neighborhoodMemberships.userId, users.id))
        .where(eq(neighborhoodMemberships.neighborhoodId, nbId))
        .orderBy(desc(neighborhoodMemberships.createdAt)),
      db
        .select({
          id: supervisorMessages.id,
          neighborhoodId: supervisorMessages.neighborhoodId,
          residentUserId: supervisorMessages.residentUserId,
          senderUserId: supervisorMessages.senderUserId,
          senderRole: supervisorMessages.senderRole,
          text: supervisorMessages.text,
          createdAt: supervisorMessages.createdAt,
          senderName: users.fullName,
        })
        .from(supervisorMessages)
        .innerJoin(users, eq(supervisorMessages.senderUserId, users.id))
        .where(eq(supervisorMessages.neighborhoodId, nbId))
        .orderBy(supervisorMessages.createdAt),
      db
        .select()
        .from(reports)
        .where(eq(reports.neighborhoodId, nbId))
        .orderBy(desc(reports.createdAt)),
      db
        .select({
          id: supervisorApplications.id,
          neighborhoodId: supervisorApplications.neighborhoodId,
          userId: supervisorApplications.userId,
          reason: supervisorApplications.reason,
          status: supervisorApplications.status,
          createdAt: supervisorApplications.createdAt,
          applicantName: users.fullName,
          applicantEmail: users.email,
        })
        .from(supervisorApplications)
        .innerJoin(users, eq(supervisorApplications.userId, users.id))
        .where(eq(supervisorApplications.neighborhoodId, nbId))
        .orderBy(desc(supervisorApplications.createdAt)),
      db
        .select()
        .from(sponsors)
        .where(or(eq(sponsors.neighborhoodId, nbId), sql`${sponsors.neighborhoodId} IS NULL`))
        .orderBy(desc(sponsors.createdAt)),
      dbUser.isPlatformAdmin
        ? db
            .select({
              id: payments.id,
              userId: payments.userId,
              kind: payments.kind,
              amountUsdCents: payments.amountUsdCents,
              currency: payments.currency,
              status: payments.status,
              description: payments.description,
              createdAt: payments.createdAt,
              paidAt: payments.paidAt,
              userName: users.fullName,
            })
            .from(payments)
            .innerJoin(users, eq(payments.userId, users.id))
            .orderBy(desc(payments.createdAt))
            .limit(40)
        : Promise.resolve([]),
    ]);

    const nameLookup = new Map(membershipRows.map((m) => [m.userId, m.memberName || m.memberEmail]));

    res.json({
      memberships: membershipRows.map((m) => ({
        ...m,
        reviewedAt: m.reviewedAt ? m.reviewedAt.toISOString() : null,
        createdAt: m.createdAt.toISOString(),
      })),
      messages: msgRows.map((m) => ({
        ...m,
        residentName: nameLookup.get(m.residentUserId) || 'Resident',
        createdAt: m.createdAt.toISOString(),
      })),
      reports: reportRows.map((r) => ({
        ...r,
        reporterName: nameLookup.get(r.reporterId) || 'Member',
        reportedUserName: nameLookup.get(r.reportedUserId) || 'Member',
        createdAt: r.createdAt.toISOString(),
      })),
      applications: appRows.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      })),
      sponsors: sponsorRows.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })),
      payments: paymentRows.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString(),
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      })),
    });
  } catch (error) {
    console.error('GET supervisor dashboard failed:', error);
    res.status(500).json({ error: 'Unable to load supervisor dashboard.' });
  }
});

app.post('/api/supervisor/memberships/:id/decision', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ decision: z.enum(['approved', 'rejected']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    const id = Number(req.params['id']);
    const [m] = await db
      .select()
      .from(neighborhoodMemberships)
      .where(eq(neighborhoodMemberships.id, id))
      .limit(1);
    if (!m) {
      res.status(404).json({ error: 'Membership request not found.' });
      return;
    }
    const isSup = await isNeighborhoodSupervisor(dbUser.id, m.neighborhoodId);
    if (!isSup) {
      res.status(403).json({ error: 'Supervisor permission required.' });
      return;
    }

    await db
      .update(neighborhoodMemberships)
      .set({
        approvalStatus: parsed.data.decision,
        reviewedByUserId: dbUser.id,
        reviewedAt: new Date(),
      })
      .where(eq(neighborhoodMemberships.id, id));

    await db.insert(supervisorMessages).values({
      neighborhoodId: m.neighborhoodId,
      residentUserId: m.userId,
      senderUserId: dbUser.id,
      senderRole: 'supervisor',
      text:
        parsed.data.decision === 'approved'
          ? 'Welcome! Your neighborhood membership has been approved.'
          : 'Your join request was declined. You may reply here with additional details.',
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('Membership decision failed:', error);
    res.status(500).json({ error: 'Failed to update membership.' });
  }
});

app.post('/api/supervisor/users/:id/block', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ neighborhoodId: z.number().int().positive(), blocked: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payload.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    const targetId = Number(req.params['id']);
    const isSup = await isNeighborhoodSupervisor(dbUser.id, parsed.data.neighborhoodId);
    if (!isSup) {
      res.status(403).json({ error: 'Supervisor permission required.' });
      return;
    }
    if (targetId === dbUser.id) {
      res.status(400).json({ error: 'You cannot restrict your own account.' });
      return;
    }
    await db
      .update(users)
      .set({ isBlocked: parsed.data.blocked })
      .where(eq(users.id, targetId));
    res.json({ ok: true });
  } catch (error) {
    console.error('Block user failed:', error);
    res.status(500).json({ error: 'Failed to update member status.' });
  }
});

app.post('/api/supervisor/reports/:id/resolve', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const id = Number(req.params['id']);
    const [r] = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
    if (!r) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    if (r.neighborhoodId && !(await isNeighborhoodSupervisor(dbUser.id, r.neighborhoodId))) {
      res.status(403).json({ error: 'Supervisor permission required.' });
      return;
    }
    await db
      .update(reports)
      .set({ status: 'resolved', resolvedByUserId: dbUser.id })
      .where(eq(reports.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Resolve report failed:', error);
    res.status(500).json({ error: 'Failed to resolve report.' });
  }
});

app.post('/api/supervisor/applications/:id/decision', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ decision: z.enum(['approved', 'rejected']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    const id = Number(req.params['id']);
    const [sa] = await db
      .select()
      .from(supervisorApplications)
      .where(eq(supervisorApplications.id, id))
      .limit(1);
    if (!sa) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    if (!(await isNeighborhoodSupervisor(dbUser.id, sa.neighborhoodId))) {
      res.status(403).json({ error: 'Supervisor permission required.' });
      return;
    }

    await db
      .update(supervisorApplications)
      .set({ status: parsed.data.decision, reviewedByUserId: dbUser.id })
      .where(eq(supervisorApplications.id, id));

    if (parsed.data.decision === 'approved') {
      await db
        .update(neighborhoodMemberships)
        .set({ roleInNeighborhood: 'supervisor', approvalStatus: 'approved', reviewedByUserId: dbUser.id, reviewedAt: new Date() })
        .where(
          and(
            eq(neighborhoodMemberships.neighborhoodId, sa.neighborhoodId),
            eq(neighborhoodMemberships.userId, sa.userId),
          ),
        );
      await db.update(users).set({ role: 'supervisor' }).where(eq(users.id, sa.userId));
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Supervisor app decision failed:', error);
    res.status(500).json({ error: 'Failed to update application.' });
  }
});

app.delete('/api/supervisor/items/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const id = Number(req.params['id']);
    const [item] = await db.select().from(communityItems).where(eq(communityItems.id, id)).limit(1);
    if (!item) {
      res.status(404).json({ error: 'Item not found.' });
      return;
    }
    if (!(await isNeighborhoodSupervisor(dbUser.id, item.neighborhoodId))) {
      res.status(403).json({ error: 'Supervisor permission required.' });
      return;
    }
    await db.delete(communityItems).where(eq(communityItems.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete item failed:', error);
    res.status(500).json({ error: 'Failed to remove item.' });
  }
});

app.post('/api/supervisor/sponsors', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      neighborhoodId: z.number().int().positive(),
      sponsorType: z.enum(['ad', 'charity']),
      name: z.string().trim().min(2).max(120),
      category: z.string().trim().min(2).max(80),
      headline: z.string().trim().min(4).max(160),
      description: z.string().trim().min(6).max(500),
      offerText: z.string().trim().max(120).nullable().optional(),
      contactUrl: z.string().trim().max(300).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete the sponsor details.' });
      return;
    }
    const dbUser = await resolveCurrentDbUser(req);
    if (!(await isNeighborhoodSupervisor(dbUser.id, parsed.data.neighborhoodId))) {
      res.status(403).json({ error: 'Supervisor permission required.' });
      return;
    }
    if (!isSafeHttpUrl(parsed.data.contactUrl)) {
      res.status(400).json({ error: 'Contact URL must use https:// or http://.' });
      return;
    }
    const [created] = await db
      .insert(sponsors)
      .values({
        neighborhoodId: parsed.data.neighborhoodId,
        sponsorType: parsed.data.sponsorType,
        name: parsed.data.name,
        category: parsed.data.category,
        headline: parsed.data.headline,
        description: parsed.data.description,
        offerText: parsed.data.offerText || null,
        contactUrl: parsed.data.contactUrl || null,
        isActive: true,
      })
      .returning();

    res.status(201).json({ sponsor: { ...created, createdAt: created.createdAt.toISOString() } });
  } catch (error) {
    console.error('Create sponsor failed:', error);
    res.status(500).json({ error: 'Failed to save sponsor.' });
  }
});

app.delete('/api/supervisor/sponsors/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await resolveCurrentDbUser(req);
    const id = Number(req.params['id']);
    const [s] = await db.select().from(sponsors).where(eq(sponsors.id, id)).limit(1);
    if (!s) {
      res.status(404).json({ error: 'Sponsor not found.' });
      return;
    }
    if (s.neighborhoodId && !(await isNeighborhoodSupervisor(dbUser.id, s.neighborhoodId))) {
      res.status(403).json({ error: 'Supervisor permission required.' });
      return;
    }
    await db.delete(sponsors).where(eq(sponsors.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete sponsor failed:', error);
    res.status(500).json({ error: 'Failed to remove sponsor.' });
  }
});

// Real Stripe Checkout & Billing Routes
app.get('/api/stripe/status', requireAuth, (_req, res) => {
  res.json(getStripeStatus());
});

app.post('/api/stripe/checkout-session', requireAuth, async (req: AuthRequest, res) => {
  if (!stripeClient) {
    res.status(503).json({
      error:
        'Live card payments are not yet activated on this server. Please configure STRIPE_SECRET_KEY in Settings → Secrets to accept real USD charges.',
      code: 'STRIPE_NOT_CONFIGURED',
    });
    return;
  }

  try {
    const schema = z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('subscription'),
        billingCycle: z.enum(['monthly', 'annual']),
      }),
      z.object({
        kind: z.literal('gift'),
        toUserId: z.number().int().positive(),
        amountUsd: z.number().min(1).max(200),
        giftLabel: z.string().trim().min(2).max(120),
        note: z.string().trim().max(400).optional(),
        itemId: z.number().int().positive().nullable().optional(),
      }),
    ]);

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment details.' });
      return;
    }

    const dbUser = await resolveCurrentDbUser(req);
    const baseUrl = getAppBaseUrl(req);
    const data = parsed.data;

    let customerId = dbUser.stripeCustomerId || undefined;
    if (!customerId) {
      const customer = await stripeClient.customers.create({
        email: dbUser.email || undefined,
        name: dbUser.fullName || undefined,
        metadata: { jisrUserId: String(dbUser.id), firebaseUid: dbUser.uid },
      });
      customerId = customer.id;
      await db
        .update(users)
        .set({ stripeCustomerId: customerId })
        .where(eq(users.id, dbUser.id));
    }

    if (data.kind === 'subscription') {
      const isAnnual = data.billingCycle === 'annual';
      const configuredPriceId = isAnnual ? stripePriceAnnual : stripePriceMonthly;
      const amountCents = isAnnual ? PLUS_ANNUAL_CENTS : PLUS_MONTHLY_CENTS;

      const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = configuredPriceId
        ? { price: configuredPriceId, quantity: 1 }
        : {
            price_data: {
              currency: 'usd',
              product_data: {
                name: isAnnual ? 'Jisr Plus (Annual)' : 'Jisr Plus (Monthly)',
                description:
                  'Unlimited neighborhood requests, priority placement, photo attachments, and ad-free experience.',
              },
              unit_amount: amountCents,
              recurring: { interval: isAnnual ? 'year' : 'month' },
            },
            quantity: 1,
          };

      const session = await stripeClient.checkout.sessions.create({
        mode: 'subscription',
        customer: customerId,
        line_items: [lineItem],
        success_url: `${baseUrl}/?stripe_status=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/?stripe_status=cancelled`,
        metadata: {
          kind: 'subscription',
          userId: String(dbUser.id),
          billingCycle: data.billingCycle,
        },
      });

      await db.insert(payments).values({
        userId: dbUser.id,
        kind: 'subscription',
        stripeSessionId: session.id,
        amountUsdCents: amountCents,
        currency: 'usd',
        status: 'pending',
        description: isAnnual ? 'Jisr Plus Annual Membership' : 'Jisr Plus Monthly Membership',
        metadataJson: JSON.stringify({ billingCycle: data.billingCycle }),
      });

      res.json({ url: session.url, sessionId: session.id });
      return;
    }

    // One-time gift / tip
    const [recipient] = await db.select().from(users).where(eq(users.id, data.toUserId)).limit(1);
    if (!recipient) {
      res.status(404).json({ error: 'Gift recipient not found.' });
      return;
    }
    const amountCents = Math.round(data.amountUsd * 100);

    const session = await stripeClient.checkout.sessions.create({
      mode: 'payment',
      customer: customerId,
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `Jisr Gift: ${data.giftLabel}`,
              description: `Appreciation gift for ${recipient.fullName || recipient.email}`,
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      success_url: `${baseUrl}/?stripe_status=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/?stripe_status=cancelled`,
      metadata: {
        kind: 'gift',
        userId: String(dbUser.id),
        toUserId: String(recipient.id),
      },
    });

    await db.insert(payments).values({
      userId: dbUser.id,
      kind: 'gift',
      stripeSessionId: session.id,
      amountUsdCents: amountCents,
      currency: 'usd',
      status: 'pending',
      description: `Gift to ${recipient.fullName || recipient.email}: ${data.giftLabel}`,
    });

    await db.insert(gifts).values({
      neighborhoodId: dbUser.activeNeighborhoodId ?? null,
      fromUserId: dbUser.id,
      toUserId: recipient.id,
      itemId: data.itemId ?? null,
      giftLabel: data.giftLabel,
      amountUsdCents: amountCents,
      note: data.note || null,
      stripeSessionId: session.id,
      status: 'pending',
    });

    res.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    console.error('Stripe checkout session error:', error);
    res.status(500).json({ error: 'Unable to start Stripe Checkout. Please verify your Stripe configuration.' });
  }
});

app.post('/api/stripe/verify-session', requireAuth, async (req: AuthRequest, res) => {
  if (!stripeClient) {
    res.status(503).json({ error: 'Stripe is not configured on this server.' });
    return;
  }
  const sessionId = String(req.body?.sessionId || '').trim();
  if (!sessionId || !sessionId.startsWith('cs_')) {
    res.status(400).json({ error: 'Invalid Stripe session ID.' });
    return;
  }
  try {
    const session = await stripeClient.checkout.sessions.retrieve(sessionId);
    const dbUser = await resolveCurrentDbUser(req);
    if (session.metadata?.userId && Number(session.metadata.userId) !== dbUser.id) {
      res.status(403).json({ error: 'This payment session belongs to another user.' });
      return;
    }
    if (session.payment_status === 'paid') {
      await applyCompletedStripeSession(session);
      res.json({ paid: true, status: session.payment_status });
      return;
    }
    res.json({ paid: false, status: session.payment_status });
  } catch (error) {
    console.error('Stripe verify-session failed:', error);
    res.status(500).json({ error: 'Failed to verify payment with Stripe.' });
  }
});

app.post('/api/stripe/portal', requireAuth, async (req: AuthRequest, res) => {
  if (!stripeClient) {
    res.status(503).json({ error: 'Stripe is not configured on this server.' });
    return;
  }
  try {
    const dbUser = await resolveCurrentDbUser(req);
    if (!dbUser.stripeCustomerId) {
      res.status(400).json({ error: 'No Stripe billing profile found yet.' });
      return;
    }
    const baseUrl = getAppBaseUrl(req);
    const portal = await stripeClient.billingPortal.sessions.create({
      customer: dbUser.stripeCustomerId,
      return_url: `${baseUrl}/`,
    });
    res.json({ url: portal.url });
  } catch (error) {
    console.error('Stripe portal failed:', error);
    res.status(500).json({ error: 'Unable to open billing portal.' });
  }
});

// Mount Vite in dev or static build in production
async function start() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jisr server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
