import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  age: integer('age'),
  avatarUrl: text('avatar_url'),
  role: text('role').notNull().default('resident'),
  isPlatformAdmin: boolean('is_platform_admin').notNull().default(false),
  isPro: boolean('is_pro').notNull().default(false),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  proExpiresAt: timestamp('pro_expires_at'),
  isBlocked: boolean('is_blocked').notNull().default(false),
  acceptedTermsVersion: text('accepted_terms_version'),
  acceptedTermsAt: timestamp('accepted_terms_at'),
  helpsCompleted: integer('helps_completed').notNull().default(0),
  verifiedHelpsCount: integer('verified_helps_count').notNull().default(0),
  karmaPoints: integer('karma_points').notNull().default(0),
  lifetimeKarma: integer('lifetime_karma').notNull().default(0),
  helpStreak: integer('help_streak').notNull().default(0),
  tempPlusUntil: timestamp('temp_plus_until'),
  equippedFrame: text('equipped_frame'),
  equippedTitle: text('equipped_title'),
  unlockedRewardsJson: text('unlocked_rewards_json').notNull().default('[]'),
  badgesJson: text('badges_json').notNull().default('[]'),
  giftsReceivedCount: integer('gifts_received_count').notNull().default(0),
  giftsReceivedUsdCents: integer('gifts_received_usd_cents').notNull().default(0),
  ratingAvg: doublePrecision('rating_avg').notNull().default(5.0),
  ratingCount: integer('rating_count').notNull().default(0),
  language: text('language').notNull().default('ar'),
  fontScale: text('font_scale').notNull().default('normal'),
  uiMode: text('ui_mode').notNull().default('adult'),
  activeNeighborhoodId: integer('active_neighborhood_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const neighborhoods = pgTable('neighborhoods', {
  id: serial('id').primaryKey(),
  country: text('country').notNull(),
  city: text('city').notNull(),
  district: text('district').notNull(),
  name: text('name').notNull(),
  postalCode: text('postal_code'),
  landmark: text('landmark'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  supervisorUserId: integer('supervisor_user_id').references(() => users.id),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  status: text('status').notNull().default('active'),
  charterNote: text('charter_note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const neighborhoodMemberships = pgTable(
  'neighborhood_memberships',
  {
    id: serial('id').primaryKey(),
    neighborhoodId: integer('neighborhood_id')
      .notNull()
      .references(() => neighborhoods.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    approvalStatus: text('approval_status').notNull().default('pending'),
    roleInNeighborhood: text('role_in_neighborhood').notNull().default('resident'),
    joinNote: text('join_note'),
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => ({
    uniqueMember: uniqueIndex('unique_neighborhood_member').on(table.neighborhoodId, table.userId),
  }),
);

export const communityItems = pgTable('community_items', {
  id: serial('id').primaryKey(),
  neighborhoodId: integer('neighborhood_id')
    .notNull()
    .references(() => neighborhoods.id, { onDelete: 'cascade' }),
  requesterId: integer('requester_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  volunteerId: integer('volunteer_id').references(() => users.id),
  itemKind: text('item_kind').notNull().default('help'),
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  structuredItemsJson: text('structured_items_json'),
  preferredStore: text('preferred_store'),
  estimatedBudgetUsdCents: integer('estimated_budget_usd_cents'),
  costShareUsdCents: integer('cost_share_usd_cents'),
  allergensOrSize: text('allergens_or_size'),
  preferredTime: text('preferred_time').notNull(),
  locationNote: text('location_note').notNull(),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  imageDataUrl: text('image_data_url'),
  isPriority: boolean('is_priority').notNull().default(false),
  status: text('status').notNull().default('open'),
  ratedByRequester: boolean('rated_by_requester').notNull().default(false),
  ratedByVolunteer: boolean('rated_by_volunteer').notNull().default(false),
  verificationCode: text('verification_code'),
  verifyAttempts: integer('verify_attempts').notNull().default(0),
  verifiedInPersonAt: timestamp('verified_in_person_at'),
  acceptedAt: timestamp('accepted_at'),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  itemId: integer('item_id')
    .notNull()
    .references(() => communityItems.id, { onDelete: 'cascade' }),
  senderId: integer('sender_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull().default('text'),
  text: text('text').notNull().default(''),
  imageDataUrl: text('image_data_url'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  locationLabel: text('location_label'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supervisorMessages = pgTable('supervisor_messages', {
  id: serial('id').primaryKey(),
  neighborhoodId: integer('neighborhood_id')
    .notNull()
    .references(() => neighborhoods.id, { onDelete: 'cascade' }),
  residentUserId: integer('resident_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  senderUserId: integer('sender_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  senderRole: text('sender_role').notNull(),
  text: text('text').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityPosts = pgTable('community_posts', {
  id: serial('id').primaryKey(),
  neighborhoodId: integer('neighborhood_id')
    .notNull()
    .references(() => neighborhoods.id, { onDelete: 'cascade' }),
  authorId: integer('author_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  postType: text('post_type').notNull().default('post'),
  title: text('title').notNull(),
  body: text('body').notNull(),
  eventDate: text('event_date'),
  eventLocation: text('event_location'),
  imageDataUrl: text('image_data_url'),
  isPinned: boolean('is_pinned').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gifts = pgTable('gifts', {
  id: serial('id').primaryKey(),
  neighborhoodId: integer('neighborhood_id').references(() => neighborhoods.id, { onDelete: 'set null' }),
  fromUserId: integer('from_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  toUserId: integer('to_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  itemId: integer('item_id').references(() => communityItems.id, { onDelete: 'set null' }),
  giftLabel: text('gift_label').notNull(),
  giftKind: text('gift_kind').notNull().default('usd'),
  karmaCost: integer('karma_cost').notNull().default(0),
  amountUsdCents: integer('amount_usd_cents').notNull(),
  note: text('note'),
  stripeSessionId: text('stripe_session_id').unique(),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  stripeSessionId: text('stripe_session_id').unique().notNull(),
  stripePaymentIntentId: text('stripe_payment_intent_id'),
  amountUsdCents: integer('amount_usd_cents').notNull(),
  currency: text('currency').notNull().default('usd'),
  status: text('status').notNull().default('pending'),
  description: text('description'),
  metadataJson: text('metadata_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  paidAt: timestamp('paid_at'),
});

export const ratings = pgTable('ratings', {
  id: serial('id').primaryKey(),
  itemId: integer('item_id')
    .notNull()
    .references(() => communityItems.id, { onDelete: 'cascade' }),
  fromUserId: integer('from_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  toUserId: integer('to_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  stars: integer('stars').notNull(),
  comment: text('comment').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  neighborhoodId: integer('neighborhood_id').references(() => neighborhoods.id, { onDelete: 'set null' }),
  reporterId: integer('reporter_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  reportedUserId: integer('reported_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  itemId: integer('item_id').references(() => communityItems.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('open'),
  resolvedByUserId: integer('resolved_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supervisorApplications = pgTable('supervisor_applications', {
  id: serial('id').primaryKey(),
  neighborhoodId: integer('neighborhood_id')
    .notNull()
    .references(() => neighborhoods.id, { onDelete: 'cascade' }),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending'),
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sponsors = pgTable('sponsors', {
  id: serial('id').primaryKey(),
  neighborhoodId: integer('neighborhood_id').references(() => neighborhoods.id, { onDelete: 'set null' }),
  sponsorType: text('sponsor_type').notNull().default('ad'),
  name: text('name').notNull(),
  category: text('category').notNull(),
  headline: text('headline').notNull(),
  description: text('description').notNull(),
  offerText: text('offer_text'),
  contactUrl: text('contact_url'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const policyAcceptances = pgTable('policy_acceptances', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  policyVersion: text('policy_version').notNull(),
  safetyPledgeAccepted: boolean('safety_pledge_accepted').notNull().default(true),
  acceptedAt: timestamp('accepted_at').defaultNow().notNull(),
});

export const rewardEvents = pgTable('reward_events', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  neighborhoodId: integer('neighborhood_id').references(() => neighborhoods.id, { onDelete: 'set null' }),
  itemId: integer('item_id').references(() => communityItems.id, { onDelete: 'set null' }),
  eventType: text('event_type').notNull(),
  karmaDelta: integer('karma_delta').notNull().default(0),
  label: text('label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
