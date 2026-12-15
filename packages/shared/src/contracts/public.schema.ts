import { z } from "zod";
import { printAreaSchema } from "../contracts/shared.schema";
import { orderSchema, orderItemSchema } from "../contracts/order.schema";
import { modifierGroupSchema, categoryModifierPoolSchema } from "../contracts/menu.schema";

// ─── Public Menu ───────────────────────────────────────────────────────

export const publicMenuCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  stationId: z.string().nullable().optional(),
  printAreas: z.array(printAreaSchema),
});

/**
 * Recipe entry exposed on the public menu. Mirrors the POS recipe but is more
 * lenient on `unit` (BoM/derived components may not carry one).
 */
export const publicMenuRecipeComponentSchema = z.object({
  componentType: z.enum(["ingredient", "prep", "bom"]),
  componentId: z.string(),
  componentName: z.string().optional(),
  quantity: z.number(),
  unit: z.string().default(""),
});

/**
 * Publicly rendered image URL. Allows hosted/CDN images, inline data URLs and
 * root-relative assets bundled with the web app (e.g. `/menu/franks/x.webp`).
 * Protocol-relative `//host` is intentionally rejected.
 */
export const publicMediaUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine(
    (value) => /^https?:\/\//i.test(value) || /^data:image\//i.test(value) || /^\/(?!\/)/.test(value),
    "Invalid media URL",
  );

const clockTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:mm");

/**
 * One service day for pickup slots. `close` may be earlier than `open` for a
 * window that crosses midnight (18:00 → 01:00).
 */
export const publicTakeawayServiceDaySchema = z.object({
  weekday: z.number().int().min(0).max(6),
  closed: z.boolean().default(false),
  open: clockTimeSchema.default("18:00"),
  close: clockTimeSchema.default("01:00"),
});
export type PublicTakeawayServiceDay = z.infer<typeof publicTakeawayServiceDaySchema>;

export const DEFAULT_PUBLIC_TAKEAWAY_WEEKLY: PublicTakeawayServiceDay[] = [
  { weekday: 1, closed: false, open: "18:00", close: "01:00" },
  { weekday: 2, closed: false, open: "18:00", close: "01:00" },
  { weekday: 3, closed: false, open: "18:00", close: "01:00" },
  { weekday: 4, closed: true, open: "18:00", close: "01:00" },
  { weekday: 5, closed: false, open: "18:00", close: "01:00" },
  { weekday: 6, closed: false, open: "18:00", close: "01:00" },
  { weekday: 0, closed: false, open: "18:00", close: "01:00" },
];

export const publicTakeawayPickupConfigSchema = z.object({
  enabled: z.boolean().default(true),
  timezone: z.string().max(64).default("Europe/Rome"),
  leadMinutes: z.number().int().min(0).max(240).default(30),
  slotMinutes: z.number().int().min(5).max(120).default(15),
  maxDaysAhead: z.number().int().min(1).max(30).default(7),
  lastSlotBeforeCloseMinutes: z.number().int().min(0).max(240).default(30),
  weekly: z.array(publicTakeawayServiceDaySchema).length(7).default(DEFAULT_PUBLIC_TAKEAWAY_WEEKLY),
  closedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60).default([]),
});
export type PublicTakeawayPickupConfig = z.infer<typeof publicTakeawayPickupConfigSchema>;

/**
 * Static Flatpay stub: the admin configures the public payment link. No API
 * call is made and no payment is captured automatically; staff verify the
 * payment on the Flatpay portal before approving the order.
 */
export const publicTakeawayPaymentConfigSchema = z.object({
  provider: z.enum(["none", "flatpay"]).default("none"),
  linkUrl: publicMediaUrlSchema.optional(),
  label: z.string().max(60).default("Paga con Flatpay"),
  note: z.string().max(240).optional(),
  requireBeforePickup: z.boolean().default(true),
  showOnConfirmation: z.boolean().default(true),
});
export type PublicTakeawayPaymentConfig = z.infer<typeof publicTakeawayPaymentConfigSchema>;

export const publicTakeawayConfigSchema = z.object({
  minOrderAmount: z.number().nonnegative().default(0),
  maxItems: z.number().int().positive().default(20),
  pickupEtaRequired: z.boolean().default(false),
  allowNotes: z.boolean().default(true),
  pickup: publicTakeawayPickupConfigSchema.default({}),
  payment: publicTakeawayPaymentConfigSchema.default({}),
});
export type PublicTakeawayConfig = z.infer<typeof publicTakeawayConfigSchema>;

export function normalizePublicTakeawayConfig(raw: unknown): PublicTakeawayConfig {
  const parsed = publicTakeawayConfigSchema.parse(raw ?? {});
  const normalized = publicTakeawayPaymentConfigSchema.parse(parsed.payment);
  return {
    ...parsed,
    // A provider without a link is inert: never leave an order in `unpaid`
    // when there is nowhere to send the guest.
    payment: normalized.provider === "flatpay" && !normalized.linkUrl
      ? { ...normalized, provider: "none" }
      : normalized,
  };
}

/** Presentation-only media for a public dish or category. */
export const publicMenuItemMediaSchema = z.object({
  url: publicMediaUrlSchema,
  alt: z.string().max(160).optional(),
  /** CSS object-position, e.g. `"50% 48%"`. */
  position: z.string().max(40).optional(),
  /** Optional badge ("Bestseller", "New", …). */
  badge: z.string().max(40).optional(),
});
export type PublicMenuItemMedia = z.infer<typeof publicMenuItemMediaSchema>;

export const publicMenuItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  price: z.number().nonnegative(),
  // Tenant-authored short description (Design Editor). Falls back to the
  // recipe-derived ingredient line when unset.
  description: z.string().max(200).optional(),
  // Resolved presentation media (config itemMedia → categoryMedia). Purely
  // cosmetic: ordering and pricing never depend on it.
  imageUrl: publicMediaUrlSchema.optional(),
  imageAlt: z.string().max(160).optional(),
  imagePosition: z.string().max(40).optional(),
  badge: z.string().max(40).optional(),
  categoryId: z.string().optional(),
  category: z.string(),
  // Normalised, display-ready ingredient names (no raw ids), matching the POS.
  ingredients: z.array(z.string()),
  // Full recipe (ingredients + preps + BoM leafs) with resolved names, so the
  // public card can present exactly what the POS shows.
  recipe: z.array(publicMenuRecipeComponentSchema).default([]),
  bomIds: z.array(z.string()),
  stationId: z.string().nullable().optional(),
  printAreas: z.array(printAreaSchema),
  isFeatured: z.boolean().default(false),
  isSoldOut: z.boolean().default(false),
  // Per-item modifier groups (Base, Gusto, …). Empty when the item has none.
  modifierGroups: z.array(modifierGroupSchema).default([]),
});

export const publicMenuBrandingSchema = z.object({
  preset: z.enum(["minimal_elegant", "rich_visual", "modern_bistro"]).default("minimal_elegant"),
  logoUrl: publicMediaUrlSchema.optional(),
  heroImageUrl: publicMediaUrlSchema.optional(),
  brandTagline: z.string().max(120).optional(),
  showIngredients: z.boolean().default(true),
  showPrices: z.boolean().default(true),
  currency: z.string().max(8).default("EUR"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0f172a"),
});

// Closed vocabulary of composable layout sections. New section types must be
// added here AND implemented in the web `menu/sections` registry.
export const menuSectionIdSchema = z.enum([
  "hero",
  "highlights",
  "categories_nav",
  "item_grid",
  "footer_note",
]);
export type MenuSectionId = z.infer<typeof menuSectionIdSchema>;

export const menuSectionSchema = z.object({
  id: menuSectionIdSchema,
  enabled: z.boolean().default(true),
  order: z.number().int().min(0).default(0),
});
export type MenuSection = z.infer<typeof menuSectionSchema>;

export const DEFAULT_MENU_SECTIONS: MenuSection[] = [
  { id: "hero", enabled: true, order: 0 },
  { id: "categories_nav", enabled: true, order: 1 },
  { id: "item_grid", enabled: true, order: 2 },
  { id: "footer_note", enabled: true, order: 3 },
];

export const publicMenuContentSchema = z.object({
  tagline: z.string().max(160).optional(),
  footerNote: z.string().max(240).optional(),
  ctaLabel: z.string().max(40).optional(),
  // Hero copy. All optional: a tenant/scaffold can supply its own fallback.
  heroKicker: z.string().max(80).optional(),
  heroTitle: z.string().max(120).optional(),
  heroSubtitle: z.string().max(240).optional(),
  heroBadge: z.string().max(60).optional(),
  // Menu heading and supporting line.
  menuTitle: z.string().max(80).optional(),
  menuSubtitle: z.string().max(180).optional(),
  // Editorial promo module. Hidden unless the tenant fills it in.
  promoKicker: z.string().max(80).optional(),
  promoTitle: z.string().max(120).optional(),
  promoPrice: z.string().max(24).optional(),
  promoNote: z.string().max(160).optional(),
  promoHidden: z.boolean().default(false),
  // Opening hours rows (label/value) for the footer.
  hours: z
    .array(z.object({ label: z.string().max(40), value: z.string().max(40) }))
    .max(8)
    .default([]),
  // Short, human-readable opening note for businesses whose hours are not a
  // neat weekly grid (e.g. "Aperti tutti i giorni tranne il giovedì").
  hoursNote: z.string().max(120).optional(),
  // Local business contact details, rendered by shells that have a footer.
  // They live here (not on `tenants`) because they are public-menu presentation
  // and do not require a DB migration.
  address: z.string().max(160).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().max(120).optional(),
  mapsUrl: publicMediaUrlSchema.optional(),
  instagramUrl: publicMediaUrlSchema.optional(),
  facebookUrl: publicMediaUrlSchema.optional(),
  // Legal/trust copy: allergen disclaimer, service note, etc.
  allergenNote: z.string().max(200).optional(),
});

export const publicMenuModuleConfigSchema = publicMenuBrandingSchema.extend({
  categoryOrder: z.array(z.string()).default([]),
  // Presentation-only overrides for category labels (POS names stay untouched).
  categoryLabels: z.record(z.string(), z.string().max(40)).default({}),
  hiddenCategoryIds: z.array(z.string()).default([]),
  // Items pulled from the public menu without deleting them (tenant-editable).
  hiddenItemIds: z.array(z.string()).default([]),
  featuredItemIds: z.array(z.string()).default([]),
  soldOutItemIds: z.array(z.string()).default([]),
  // Per-dish short description, keyed by menu item id.
  itemDescriptions: z.record(z.string(), z.string().max(200)).default({}),
  // Presentation media, keyed by item/category id. `itemMedia` wins.
  itemMedia: z.record(z.string(), publicMenuItemMediaSchema).default({}),
  categoryMedia: z.record(z.string(), publicMenuItemMediaSchema).default({}),
  sections: z.array(menuSectionSchema).default(DEFAULT_MENU_SECTIONS),
  content: publicMenuContentSchema.default({}),
});
export type PublicMenuModuleConfig = z.infer<typeof publicMenuModuleConfigSchema>;

/**
 * Subset a tenant owner may edit from the backoffice.
 *
 * Per-dish presentation (which dishes to feature, mark sold out or hide, plus
 * their short descriptions) is tenant-editable: the tenant runs the service, so
 * they own day-to-day merchandising. Purely structural fields
 * (hiddenCategoryIds, categoryOrder) stay superadmin-only so a tenant patch can
 * never reorder or unpublish whole categories the operator pinned.
 */
export const publicMenuTenantEditableSchema = z.object({
  preset: publicMenuBrandingSchema.shape.preset,
  logoUrl: publicMenuBrandingSchema.shape.logoUrl,
  heroImageUrl: publicMenuBrandingSchema.shape.heroImageUrl,
  brandTagline: publicMenuBrandingSchema.shape.brandTagline,
  showIngredients: publicMenuBrandingSchema.shape.showIngredients,
  showPrices: publicMenuBrandingSchema.shape.showPrices,
  currency: publicMenuBrandingSchema.shape.currency,
  accentColor: publicMenuBrandingSchema.shape.accentColor,
  sections: z.array(menuSectionSchema).optional(),
  content: publicMenuContentSchema.optional(),
  categoryLabels: z.record(z.string(), z.string().max(40)).optional(),
  // Per-dish merchandising.
  featuredItemIds: z.array(z.string()).optional(),
  soldOutItemIds: z.array(z.string()).optional(),
  hiddenItemIds: z.array(z.string()).optional(),
  itemDescriptions: z.record(z.string(), z.string().max(200)).optional(),
  itemMedia: z.record(z.string(), publicMenuItemMediaSchema).optional(),
  categoryMedia: z.record(z.string(), publicMenuItemMediaSchema).optional(),
});
export type PublicMenuTenantEditable = z.infer<typeof publicMenuTenantEditableSchema>;

/**
 * Merges a tenant-editable patch onto the stored config, preserving the
 * superadmin-only fields. Returns the full normalised config.
 */
export function mergeTenantPublicMenuConfig(
  stored: unknown,
  patch: unknown,
): PublicMenuModuleConfig {
  const base = normalizePublicMenuConfig(stored);
  const parsedPatch = publicMenuTenantEditableSchema.partial().parse(patch ?? {});
  return publicMenuModuleConfigSchema.parse({
    ...base,
    ...parsedPatch,
    // Content is a nested object: a patch that only changes the tagline must
    // not erase the hero/promo/hours the tenant configured earlier.
    content: { ...base.content, ...(parsedPatch.content ?? {}) },
    // Media maps are additive: editing one dish must not drop the others.
    itemMedia: { ...base.itemMedia, ...(parsedPatch.itemMedia ?? {}) },
    categoryMedia: { ...base.categoryMedia, ...(parsedPatch.categoryMedia ?? {}) },
    categoryLabels: { ...base.categoryLabels, ...(parsedPatch.categoryLabels ?? {}) },
    // Never let a tenant patch drop operator-pinned structural fields. Per-dish
    // merchandising (featured/soldOut/hidden/descriptions) is tenant-owned and
    // therefore comes from the patch above.
    hiddenCategoryIds: base.hiddenCategoryIds,
    categoryOrder: base.categoryOrder,
  });
}

/**
 * Best-effort normalizer: accepts the legacy flat branding shape (persisted for
 * existing tenants such as franks) and fills the new `sections`/`content`
 * structure without requiring a DB migration.
 */
export function normalizePublicMenuConfig(raw: unknown): PublicMenuModuleConfig {
  const parsed = publicMenuModuleConfigSchema.parse(raw ?? {});
  const sections = parsed.sections.length > 0 ? parsed.sections : DEFAULT_MENU_SECTIONS;
  return { ...parsed, sections };
}

export const publicMenuResponseSchema = z.object({
  tenant: z.object({ id: z.string(), slug: z.string(), name: z.string() }),
  branding: publicMenuBrandingSchema,
  // Fully normalised module config (defaults applied), safe to drive the UI.
  config: publicMenuModuleConfigSchema,
  // Resolved scaffold key for code-side per-tenant overrides (null = default).
  scaffoldKey: z.string().nullable().default(null),
  capabilities: z.object({
    takeawayOrder: z.boolean().default(false),
    groupOrder: z.boolean().default(false),
    // Scaffolding only: online payment for group orders (Stripe). Off until a
    // tenant/provider wiring exists; the UI shows a disabled slot when false.
    onlinePayments: z.boolean().default(false),
    takeawayConfig: publicTakeawayConfigSchema,
  }),
  categories: z.array(publicMenuCategorySchema),
  items: z.array(publicMenuItemSchema),
  categoryModifierPools: z.array(categoryModifierPoolSchema).default([]),
  generatedAt: z.string(),
});

// ─── Public Takeaway ───────────────────────────────────────────────────

export const publicTakeawayPickupSlotSchema = z.object({
  /** ISO instant, e.g. 2026-12-02T19:30:00.000Z. */
  iso: z.string().datetime(),
  /** Venue wall-clock time, e.g. "19:30". */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  /** True for slots after midnight that belong to the previous service day. */
  nextDay: z.boolean().default(false),
});
export type PublicTakeawayPickupSlot = z.infer<typeof publicTakeawayPickupSlotSchema>;

export const publicTakeawayPickupDaySchema = z.object({
  /** Service date in the venue timezone, YYYY-MM-DD. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weekday: z.number().int().min(0).max(6),
  closed: z.boolean().default(false),
  slots: z.array(publicTakeawayPickupSlotSchema).default([]),
});
export type PublicTakeawayPickupDay = z.infer<typeof publicTakeawayPickupDaySchema>;

export const publicTakeawayPickupSlotsResponseSchema = z.object({
  timezone: z.string(),
  generatedAt: z.string().datetime(),
  days: z.array(publicTakeawayPickupDaySchema),
});
export type PublicTakeawayPickupSlotsResponse = z.infer<typeof publicTakeawayPickupSlotsResponseSchema>;

export const publicTakeawayPaymentSchema = z.object({
  required: z.boolean(),
  provider: z.enum(["flatpay"]).nullable(),
  status: z.enum(["not_required", "unpaid", "paid"]),
  linkUrl: publicMediaUrlSchema.optional(),
  label: z.string(),
  note: z.string().optional(),
  amount: z.number().nonnegative(),
});
export type PublicTakeawayPayment = z.infer<typeof publicTakeawayPaymentSchema>;

export const publicTakeawayCreateRequestSchema = z.object({
  items: z.array(orderItemSchema).min(1),
  total: z.number().positive(),
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().max(30).optional(),
  pickupEta: z.string().datetime().optional(),
  notes: z.string().max(500).optional(),
});

export const publicTakeawayCreateResponseSchema = z.object({
  order: orderSchema,
  trackingToken: z.string(),
  trackingUrl: z.string(),
  payment: publicTakeawayPaymentSchema.nullable().default(null),
});

export const publicTakeawayTrackingResponseSchema = z.object({
  order: orderSchema,
  payment: publicTakeawayPaymentSchema.nullable().default(null),
});

// ─── Public Self-Service Order (authoritative server pricing) ───────────
// The client sends identifiers + selections only; the API re-prices each line
// from the live catalog and recomputes the total. Any client-sent price is
// ignored. Used by both self-order (dine-in QR) and public takeaway.

/**
 * "Senza cipolla" / "in più": one ingredient moved in or out of a dish, keyed by
 * the recipe component id the guest was shown (`recipe[].componentId`).
 */
export const publicIngredientOverrideSchema = z.object({
  ingredientId: z.string().min(1),
  action: z.enum(["add", "remove"]),
});
export type PublicIngredientOverride = z.infer<typeof publicIngredientOverrideSchema>;

export const publicOrderLineSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().positive(),
  notes: z.string().max(200).optional(),
  ingredientOverrides: z.array(publicIngredientOverrideSchema).optional(),
  selectedModifiers: z
    .array(z.object({ groupId: z.string().min(1), optionId: z.string().min(1) }))
    .optional(),
});
export type PublicOrderLine = z.infer<typeof publicOrderLineSchema>;

export const publicOrderPricedLineSchema = publicOrderLineSchema.extend({
  name: z.string(),
  unitPrice: z.number().nonnegative(),
  modifierPriceDelta: z.number(),
  lineTotal: z.number().nonnegative(),
});
export type PublicOrderPricedLine = z.infer<typeof publicOrderPricedLineSchema>;

// ─── Group Order ───────────────────────────────────────────────────────

// `open`/`locked`/`expired` are the cart lifecycle; `pending_review` is the
// window in which the master has submitted but staff has not yet approved;
// `approved`/`rejected` are the terminal staff outcomes. `submitted` is kept
// for sessions created before the review workflow existed.
export const groupOrderSessionStatusSchema = z.enum([
  "open",
  "locked",
  "pending_review",
  "approved",
  "rejected",
  "submitted",
  "expired",
]);

export const groupOrderParticipantRoleSchema = z.enum(["master", "guest"]);

export const groupOrderCartItemSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  /** Owner of the line (soft ownership: master moderates everyone's). */
  participantId: z.string(),
  participantName: z.string(),
  menuItemId: z.string(),
  name: z.string(),
  /** Base unit price without modifiers. */
  price: z.number().nonnegative(),
  modifierPriceDelta: z.number().default(0),
  /** (price + modifierPriceDelta) * quantity, authoritative. */
  lineTotal: z.number().nonnegative(),
  quantity: z.number().int().positive(),
  category: z.string(),
  ingredients: z.array(z.string()),
  selectedModifiers: z
    .array(z.object({ groupId: z.string(), optionId: z.string() }))
    .default([]),
  /** "Senza cipolla": kept per line so the kitchen ticket and the master's
   *  review show exactly what the guest asked to leave out. */
  ingredientOverrides: z.array(publicIngredientOverrideSchema).default([]),
  notes: z.string().optional(),
  updatedByParticipantId: z.string().optional(),
  updatedAt: z.string(),
});

export const groupOrderParticipantSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  displayName: z.string().min(2).max(120),
  role: groupOrderParticipantRoleSchema,
  isOnline: z.boolean().default(false),
  joinedAt: z.string(),
  lastSeenAt: z.string(),
});

export const groupOrderSessionSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  tenantSlug: z.string(),
  joinCode: z.string(),
  status: groupOrderSessionStatusSchema,
  version: z.number().int().nonnegative(),
  masterParticipantId: z.string(),
  expiresAt: z.string(),
  submittedOrderId: z.string().optional(),
  /** Staff review outcome metadata (populated once reviewed). */
  reviewedAt: z.string().optional(),
  reviewedByStaffId: z.string().optional(),
  rejectionReason: z.string().optional(),
  participants: z.array(groupOrderParticipantSchema),
  items: z.array(groupOrderCartItemSchema),
  total: z.number().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const groupOrderCreateSessionRequestSchema = z.object({
  displayName: z.string().min(2).max(120),
});

export const groupOrderCreateSessionResponseSchema = z.object({
  session: groupOrderSessionSchema,
  participant: groupOrderParticipantSchema,
  participantToken: z.string().min(24),
  joinUrl: z.string(),
});

export const groupOrderJoinSessionRequestSchema = z.object({
  displayName: z.string().min(2).max(120),
});

export const groupOrderJoinSessionResponseSchema = z.object({
  session: groupOrderSessionSchema,
  participant: groupOrderParticipantSchema,
  participantToken: z.string().min(24),
});

/**
 * Per-line cart operations. The participant is always derived from the token
 * (never the body). `lineId` targets an existing line the caller may edit
 * (own line, or any line when master); without it the server derives a stable
 * id from participant + item + modifiers + notes, so re-adding collapses.
 * `quantity: 0` removes the line.
 */
export const groupOrderCartLineOperationSchema = z.object({
  lineId: z.string().min(1).optional(),
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(0),
  selectedModifiers: z
    .array(z.object({ groupId: z.string().min(1), optionId: z.string().min(1) }))
    .optional(),
  ingredientOverrides: z.array(publicIngredientOverrideSchema).optional(),
  notes: z.string().max(200).optional(),
});
export type GroupOrderCartLineOperation = z.infer<typeof groupOrderCartLineOperationSchema>;

export const groupOrderPatchCartRequestSchema = z.object({
  expectedVersion: z.number().int().nonnegative(),
  items: z.array(groupOrderCartLineOperationSchema),
});

export const groupOrderPatchCartResponseSchema = z.object({
  session: groupOrderSessionSchema,
  reconciled: z.boolean().default(false),
});

export const groupOrderSubmitRequestSchema = z.object({
  expectedVersion: z.number().int().nonnegative(),
  idempotencyKey: z.string().min(8).optional(),
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().max(30).optional(),
  pickupEta: z.string().datetime().optional(),
  notes: z.string().max(500).optional(),
});

export const groupOrderSubmitResponseSchema = z.object({
  session: groupOrderSessionSchema,
  order: orderSchema,
});

export const groupOrderRealtimeJoinedSchema = z.object({
  session: groupOrderSessionSchema,
  participant: groupOrderParticipantSchema,
});

export const groupOrderRealtimeCartUpdatedSchema = z.object({
  session: groupOrderSessionSchema,
  byParticipantId: z.string(),
  reconciled: z.boolean().default(false),
});

export const groupOrderRealtimeMasterChangedSchema = z.object({
  sessionId: z.string(),
  masterParticipantId: z.string(),
});

export const groupOrderRealtimeSubmittedSchema = z.object({
  session: groupOrderSessionSchema,
  order: orderSchema,
});

/** Staff decision on a submitted draft group order. */
export const groupOrderReviewRequestSchema = z.object({
  action: z.enum(["approve", "reject"]),
  reason: z.string().max(300).optional(),
});
export type GroupOrderReviewRequest = z.infer<typeof groupOrderReviewRequestSchema>;

export const groupOrderReviewResponseSchema = z.object({
  sessionId: z.string(),
  status: groupOrderSessionStatusSchema,
  order: orderSchema,
});
export type GroupOrderReviewResponse = z.infer<typeof groupOrderReviewResponseSchema>;

/** Staff review queue: submitted drafts awaiting approval. */
export const groupOrderReviewQueueItemSchema = z.object({
  id: z.number().int(),
  menuItemId: z.string(),
  name: z.string(),
  price: z.number().nonnegative(),
  quantity: z.number().int().positive(),
  participantId: z.string().optional(),
  participantName: z.string().optional(),
  notes: z.string().optional(),
  selectedModifiers: z
    .array(z.object({ groupId: z.string(), optionId: z.string() }))
    .default([]),
  ingredientOverrides: z.array(publicIngredientOverrideSchema).default([]),
  /** Display-ready labels for the overrides above ("senza cipolla"), resolved
   *  server-side: the review queue must not print raw ingredient ids. */
  ingredientOverrideLabels: z.array(z.string()).default([]),
});
export type GroupOrderReviewQueueItem = z.infer<typeof groupOrderReviewQueueItemSchema>;

export const groupOrderReviewQueueEntrySchema = z.object({
  order: orderSchema,
  sessionId: z.string().optional(),
  joinCode: z.string().optional(),
  /** Where the draft came from: a group-order session, or a plain public
   *  (takeaway) order that also waits for staff approval. */
  source: z.enum(["group_order", "takeaway"]).default("group_order"),
  items: z.array(groupOrderReviewQueueItemSchema),
});
export type GroupOrderReviewQueueEntry = z.infer<typeof groupOrderReviewQueueEntrySchema>;

export const groupOrderReviewQueueResponseSchema = z.array(groupOrderReviewQueueEntrySchema);
export type GroupOrderReviewQueueResponse = z.infer<typeof groupOrderReviewQueueResponseSchema>;

/**
 * Staff decision on ANY pending draft (group order or public takeaway). The
 * group-order flow adds a session to update; a takeaway draft has none, so the
 * session fields stay optional.
 */
export const orderDraftReviewResponseSchema = z.object({
  order: orderSchema,
  action: z.enum(["approve", "reject"]),
  sessionId: z.string().optional(),
  status: groupOrderSessionStatusSchema.optional(),
});
export type OrderDraftReviewResponse = z.infer<typeof orderDraftReviewResponseSchema>;

/** Realtime fan-out to the participants and the staff review queue. */
/**
 * Scaffolding for online payment of a submitted group order (Stripe).
 * `disabled` is the only value the API returns today — the contract exists so
 * the UI and the (future) intent endpoint can be wired without a redesign.
 */
export const groupOrderPaymentIntentResponseSchema = z.object({
  status: z.enum(["disabled", "requires_payment_method", "processing", "succeeded"]),
  provider: z.string().nullable().default(null),
  clientSecret: z.string().nullable().default(null),
});
export type GroupOrderPaymentIntentResponse = z.infer<typeof groupOrderPaymentIntentResponseSchema>;

export const groupOrderRealtimeReviewUpdatedSchema = z.object({
  sessionId: z.string(),
  status: groupOrderSessionStatusSchema,
  orderId: z.string().optional(),
  rejectionReason: z.string().optional(),
});

// ─── Public Funnel Events ──────────────────────────────────────────────

export const publicFunnelEventRequestSchema = z.object({
  event: z.enum([
    "public_menu_view",
    "public_menu_add_to_cart",
    "public_menu_checkout_start",
    "public_takeaway_submit_success",
    "public_takeaway_tracking_view",
  ]),
  details: z.record(z.string(), z.unknown()).optional(),
});

export const publicFunnelEventResponseSchema = z.object({
  success: z.literal(true),
});

// ─── Self-Order QR ─────────────────────────────────────────────────────

export const selfOrderSessionSchema = z.object({
  tableId: z.string(),
  tableNumber: z.string(),
  expiresAt: z.string(),
});

export const selfOrderResolveResponseSchema = z.object({
  session: selfOrderSessionSchema,
  menu: publicMenuResponseSchema,
});

export const selfOrderCreateRequestSchema = z.object({
  token: z.string().min(12),
  items: z.array(orderItemSchema).min(1),
  total: z.number().positive(),
  customerName: z.string().min(2).max(120).optional(),
  customerPhone: z.string().max(30).optional(),
  notes: z.string().max(500).optional(),
});

export const selfOrderCreateResponseSchema = z.object({
  order: orderSchema,
  sessionExpiresAt: z.string(),
});

export const selfOrderSessionRotateResponseSchema = z.object({
  tableId: z.string(),
  tableNumber: z.string(),
  token: z.string(),
  expiresAt: z.string(),
  publicUrl: z.string(),
});

// ─── Consumer Accounts ─────────────────────────────────────────────────

export const consumerUserSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  fullName: z.string().min(2),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const consumerRegisterRequestSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  password: z.string().min(6).max(120),
}).refine((payload) => Boolean(payload.email || payload.phone), {
  message: "Either email or phone is required",
});

export const consumerLoginRequestSchema = z.object({
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  password: z.string().min(6).max(120),
}).refine((payload) => Boolean(payload.email || payload.phone), {
  message: "Either email or phone is required",
});

export const consumerAuthResponseSchema = z.object({
  token: z.string(),
  refreshToken: z.string(),
  user: consumerUserSchema,
});

export const consumerRefreshRequestSchema = z.object({
  refreshToken: z.string(),
});

export const consumerRefreshResponseSchema = consumerAuthResponseSchema;

export const consumerAccountsConfigSchema = z.object({
  registrationEnabled: z.boolean().default(true),
  requireAccountForTakeaway: z.boolean().default(false),
  requireAccountForSelfOrder: z.boolean().default(false),
});

export const consumerOrderHistoryItemSchema = z.object({
  order: orderSchema,
});

export const consumerOrderHistoryResponseSchema = z.array(consumerOrderHistoryItemSchema);

// ─── Types ─────────────────────────────────────────────────────────────

export type PublicMenuResponse = z.infer<typeof publicMenuResponseSchema>;
export type PublicMenuBranding = z.infer<typeof publicMenuBrandingSchema>;
export type PublicTakeawayCreateRequest = z.infer<typeof publicTakeawayCreateRequestSchema>;
export type PublicTakeawayCreateResponse = z.infer<typeof publicTakeawayCreateResponseSchema>;
export type PublicTakeawayTrackingResponse = z.infer<typeof publicTakeawayTrackingResponseSchema>;
export type GroupOrderSessionStatus = z.infer<typeof groupOrderSessionStatusSchema>;
export type GroupOrderParticipantRole = z.infer<typeof groupOrderParticipantRoleSchema>;
export type GroupOrderCartItem = z.infer<typeof groupOrderCartItemSchema>;
export type GroupOrderParticipant = z.infer<typeof groupOrderParticipantSchema>;
export type GroupOrderSession = z.infer<typeof groupOrderSessionSchema>;
export type GroupOrderCreateSessionRequest = z.infer<typeof groupOrderCreateSessionRequestSchema>;
export type GroupOrderCreateSessionResponse = z.infer<typeof groupOrderCreateSessionResponseSchema>;
export type GroupOrderJoinSessionRequest = z.infer<typeof groupOrderJoinSessionRequestSchema>;
export type GroupOrderJoinSessionResponse = z.infer<typeof groupOrderJoinSessionResponseSchema>;
export type GroupOrderPatchCartRequest = z.infer<typeof groupOrderPatchCartRequestSchema>;
export type GroupOrderPatchCartResponse = z.infer<typeof groupOrderPatchCartResponseSchema>;
export type GroupOrderSubmitRequest = z.infer<typeof groupOrderSubmitRequestSchema>;
export type GroupOrderSubmitResponse = z.infer<typeof groupOrderSubmitResponseSchema>;
export type GroupOrderRealtimeJoined = z.infer<typeof groupOrderRealtimeJoinedSchema>;
export type GroupOrderRealtimeCartUpdated = z.infer<typeof groupOrderRealtimeCartUpdatedSchema>;
export type GroupOrderRealtimeMasterChanged = z.infer<typeof groupOrderRealtimeMasterChangedSchema>;
export type GroupOrderRealtimeSubmitted = z.infer<typeof groupOrderRealtimeSubmittedSchema>;
export type GroupOrderRealtimeReviewUpdated = z.infer<typeof groupOrderRealtimeReviewUpdatedSchema>;
export type PublicFunnelEventRequest = z.infer<typeof publicFunnelEventRequestSchema>;
export type PublicFunnelEventResponse = z.infer<typeof publicFunnelEventResponseSchema>;
export type SelfOrderSession = z.infer<typeof selfOrderSessionSchema>;
export type SelfOrderResolveResponse = z.infer<typeof selfOrderResolveResponseSchema>;
export type SelfOrderCreateRequest = z.infer<typeof selfOrderCreateRequestSchema>;
export type SelfOrderCreateResponse = z.infer<typeof selfOrderCreateResponseSchema>;
export type SelfOrderSessionRotateResponse = z.infer<typeof selfOrderSessionRotateResponseSchema>;
export type ConsumerUser = z.infer<typeof consumerUserSchema>;
export type ConsumerRegisterRequest = z.infer<typeof consumerRegisterRequestSchema>;
export type ConsumerLoginRequest = z.infer<typeof consumerLoginRequestSchema>;
export type ConsumerAuthResponse = z.infer<typeof consumerAuthResponseSchema>;
export type ConsumerRefreshRequest = z.infer<typeof consumerRefreshRequestSchema>;
export type ConsumerRefreshResponse = z.infer<typeof consumerRefreshResponseSchema>;
export type ConsumerAccountsConfig = z.infer<typeof consumerAccountsConfigSchema>;
export type ConsumerOrderHistoryResponse = z.infer<typeof consumerOrderHistoryResponseSchema>;
