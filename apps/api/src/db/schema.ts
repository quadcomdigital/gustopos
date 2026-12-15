import { relations, sql } from "drizzle-orm";
import {
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const staff = pgTable("staff", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  name: text("name").notNull(),
  role: text("role").notNull(),
  pin: text("pin").notNull(),
  customPermissions: jsonb("custom_permissions").notNull().default([]),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tables = pgTable(
  "tables",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    number: text("number").notNull(),
    status: text("status").notNull(),
    currentOrderId: text("current_order_id"),
    // Optional physical zone/area label (e.g. "GAZEBO", "SALA OROLOGIO").
    // Drives the zone filter on the table map; NULL = unzoned tenant.
    zone: text("zone"),
    // Virtual "conti" for takeaway/delivery orders. They reuse the table
    // payment/checkout stack but must never appear in the physical table map,
    // table management, self-order QR pickers, etc.
    isVirtual: integer("is_virtual").notNull().default(0),
    // Soft-delete flag. Deleting a table from Gestione Tavoli only flips this
    // to 0 instead of a hard DELETE: a table that ever took a payment cannot be
    // hard-deleted (payments_table_id_tables_id_fk ON DELETE RESTRICT), and the
    // payment/order history must survive. Inactive rows are hidden from every
    // operational read (table map, management, self-order, order assignment).
    isActive: integer("is_active").notNull().default(1),
  },
  (table) => ({
    // Partial unique: a number is unique among ACTIVE tables only, so a deleted
    // table's number can be reused immediately.
    numberIdx: uniqueIndex("tables_tenant_number_idx")
      .on(table.tenantId, table.number)
      .where(sql`${table.isActive} = 1`),
  }),
);

export const inventory = pgTable(
  "inventory",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    sku: text("sku"),
    quantity: numeric("quantity", { precision: 14, scale: 6 }).notNull(),
    unit: text("unit").notNull(),
    minThreshold: numeric("min_threshold", { precision: 14, scale: 6 }).notNull(),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    unitCost: numeric("unit_cost", { precision: 14, scale: 6 }).notNull().default("0"),
    salePrice: numeric("sale_price", { precision: 14, scale: 6 }),
    isActive: integer("is_active").notNull().default(1),
    isStockTracked: integer("is_stock_tracked").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("inventory_tenant_idx").on(t.tenantId),
    index("inventory_category_idx").on(t.categoryId),
    uniqueIndex("inventory_tenant_name_idx").on(t.tenantId, t.name),
  ],
);

// Per-tenant catalog of production containers/bases (BUN, Piadina, Panino,
// A piatto, …). Categories/products carry a default reference; a "main"
// modifier option can override it. Used by the RIEPILOGO block on station
// tickets to count containers for kitchen prep/assembly.
export const productionReferences = pgTable("production_references", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("production_references_tenant_idx").on(table.tenantId),
  uniqueIndex("production_references_tenant_name_idx").on(table.tenantId, table.name),
]);

export const menuItems = pgTable(
  "menu_items",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    price: numeric("price", { precision: 14, scale: 2 }).notNull(),
    category: text("category").notNull(),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    // Explicit print-station assignment (one station per product). Null falls
    // back to the category station, then the tenant default station.
    stationId: text("station_id").references(() => printStations.id, { onDelete: "set null" }),
    // Default production container/base for counting (product override).
    referenceId: text("reference_id").references(() => productionReferences.id, { onDelete: "set null" }),
    // Deprecated: superseded by station_id. Kept for one release (rollback).
    printAreas: text("print_areas").notNull().default('["kitchen"]'),
    // Internal short name printed on PRODUCTION comande (kitchen/pizzeria/bar).
    // Null/empty = print `name`. The cashier station ticket, the receipt, the
    // pre-bill and the public menu always keep `name`.
    ticketName: text("ticket_name"),
    isActive: integer("is_active").notNull().default(1),
    isJolly: integer("is_jolly").notNull().default(0),
    // POS-only open-price line: the waiter types the price by hand on the
    // product modal. Capability gated per tenant by the `openPrice` override;
    // hidden from the public menu exactly like `is_jolly`.
    isOpenPrice: integer("is_open_price").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("menu_items_tenant_name_idx").on(t.tenantId, t.name),
    index("menu_items_tenant_idx").on(t.tenantId),
    index("menu_items_tenant_station_idx").on(t.tenantId, t.stationId),
  ],
);





export const menuModifierGroups = pgTable("menu_item_modifier_groups", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  menuItemId: text("menu_item_id")
    .notNull()
    .references(() => menuItems.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  required: integer("required").notNull().default(0),
  minSelections: integer("min_selections").notNull().default(0),
  maxSelections: integer("max_selections").notNull().default(1),
  // Pricing rule for multi-select groups (maxSelections > 1):
  //   "max"  → charge the highest selected price delta (legacy default)
  //   "sum"  → sum all selected price deltas
  //   "none" → never add cost, regardless of option deltas
  multiSelectPriceMode: text("multi_select_price_mode").notNull().default("max"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const menuModifierOptions = pgTable("menu_item_modifier_options", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  groupId: text("group_id")
    .notNull()
    .references(() => menuModifierGroups.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  inventoryItemId: text("inventory_item_id").references(() => inventory.id, { onDelete: "set null" }),
  // Main-container modifier: when set, this option overrides the item's
  // production reference on the order line.
  referenceId: text("reference_id").references(() => productionReferences.id, { onDelete: "set null" }),
  componentType: text("component_type").notNull().default("ingredient"),
  componentId: text("component_id"),
  priceDelta: numeric("price_delta", { precision: 12, scale: 2 }).notNull().default("0"),
  // Multiplicative pricing on the ITEM base price: the option contributes
  // `basePrice * (priceMultiplier - 1)`. NULL = legacy additive-only pricing.
  // Applied BEFORE the additive deltas (base × m + toppings).
  priceMultiplier: numeric("price_multiplier", { precision: 6, scale: 3 }),
  isDefault: integer("is_default").notNull().default(0),
  isActive: integer("is_active").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
  quantity: numeric("quantity", { precision: 14, scale: 6 }).notNull().default("1"),
  unit: text("unit").notNull().default("pz"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const menuModifierOptionOverrides = pgTable("menu_item_modifier_option_overrides", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  optionId: text("option_id")
    .notNull()
    .references(() => menuModifierOptions.id, { onDelete: "cascade" }),
  ingredientId: text("ingredient_id").notNull(),
  action: text("action").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const categoryModifierPools = pgTable("category_modifier_pools", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  categoryId: text("category_id").references(() => categories.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const categoryModifierPoolOptions = pgTable("category_modifier_pool_options", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  poolId: text("pool_id")
    .notNull()
    .references(() => categoryModifierPools.id, { onDelete: "cascade" }),
  name: text("name"),
  inventoryItemId: text("inventory_item_id")
    .references(() => inventory.id, { onDelete: "set null" }),
  referenceId: text("reference_id").references(() => productionReferences.id, { onDelete: "set null" }),
  componentType: text("component_type").notNull().default("ingredient"),
  componentId: text("component_id"),
  quantity: numeric("quantity", { precision: 14, scale: 6 }).notNull().default("1"),
  unit: text("unit").notNull().default("pz"),
  priceDelta: numeric("price_delta", { precision: 12, scale: 2 }).notNull().default("0"),
  // Multiplicative pricing on the ITEM base price (see menuModifierOptions).
  // NULL = legacy additive-only pricing.
  priceMultiplier: numeric("price_multiplier", { precision: 6, scale: 3 }),
  // Lets an operator disable a pool option from Settings without deleting it.
  isActive: integer("is_active").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const categoryModifierPoolCategories = pgTable("category_modifier_pool_categories", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  poolId: text("pool_id")
    .notNull()
    .references(() => categoryModifierPools.id, { onDelete: "cascade" }),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const bomItems = pgTable(
  "bom_items",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    outputUnit: text("output_unit").notNull(),
    yieldQuantity: numeric("yield_quantity", { precision: 14, scale: 6 }).notNull(),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    isActive: integer("is_active").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bom_items_tenant_name_idx").on(t.tenantId, t.name),
    index("bom_items_tenant_idx").on(t.tenantId),
  ],
);

export const bomComponents = pgTable(
  "bom_components",
  {
    id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    bomId: text("bom_id")
      .notNull()
      .references(() => bomItems.id, { onDelete: "cascade" }),
    componentType: text("component_type").notNull(),
    componentId: text("component_id").notNull(),
    quantity: numeric("quantity", { precision: 14, scale: 6 }).notNull(),
    unit: text("unit").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bom_components_tenant_bom_type_id_idx").on(t.tenantId, t.bomId, t.componentType, t.componentId),
    index("bom_components_tenant_bom_idx").on(t.tenantId, t.bomId),
  ],
);

export const orders = pgTable("orders", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  orderType: text("order_type").notNull().default("dine_in"),
  tableNumber: text("table_number"),
  ticketNumber: text("ticket_number"),
  customerName: text("customer_name"),
  customerId: text("customer_id"),
  customerPhone: text("customer_phone"),
  cancelReason: text("cancel_reason"),
  cancelledByStaffId: text("cancelled_by_staff_id"),
  pickupEta: timestamp("pickup_eta", { withTimezone: true }),
  total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  status: text("status").notNull(),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull(),
  staffId: text("staff_id")
    .notNull()
    .references(() => staff.id, { onDelete: "restrict" }),
  // Review workflow for public group orders. Normal orders stay "not_required";
  // a submitted group order is created as "pending_approval" and only becomes a
  // real (printed, stock-deducted) order once staff approves it.
  approvalStatus: text("approval_status").notNull().default("not_required"),
  // Order-level free text ("citofono 3B", "allergia alle noci"): entered by the
  // guest at checkout, read by staff in the approval queue and the kitchen.
  notes: text("notes"),
  // Public takeaway payment stub: staff verify the Flatpay link manually.
  // Normal POS orders stay `not_required`; public drafts may start `unpaid`.
  paymentStatus: text("payment_status").notNull().default("not_required"),
  paymentProvider: text("payment_provider"),
  paymentReference: text("payment_reference"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  paidByStaffId: text("paid_by_staff_id").references(() => staff.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedByStaffId: text("reviewed_by_staff_id").references(() => staff.id, { onDelete: "set null" }),
  rejectionReason: text("rejection_reason"),
  groupSessionId: text("group_session_id").references(() => groupOrderSessions.id, { onDelete: "set null" }),
}, (table) => [
  // Open-order scan (getPublicData) filters on tenant + status; order history
  // lists sort by tenant + timestamp. Both are hot read paths in POS/kitchen.
  index("orders_tenant_status_idx").on(table.tenantId, table.status),
  index("orders_tenant_timestamp_idx").on(table.tenantId, table.timestamp),
  index("orders_tenant_approval_idx").on(table.tenantId, table.approvalStatus),
]);

export const orderItems = pgTable("order_items", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  menuItemId: text("menu_item_id").notNull(),
  name: text("name").notNull(),
  price: numeric("price", { precision: 12, scale: 2 }).notNull(),
  quantity: integer("quantity").notNull(),
  ingredientOverrides: text("ingredient_overrides").notNull().default("[]"),
  notes: text("notes"),
  selectedModifiers: text("selected_modifiers").notNull().default("[]"),
  round: integer("round"),
  // Group-order attribution: which participant ordered this line, so the staff
  // review queue can show the per-person breakdown (null for normal orders).
  groupParticipantId: text("group_participant_id"),
  groupParticipantName: text("group_participant_name"),
}, (table) => [
  // Every items-by-order fetch (getPublicData subquery, getOrderById,
  // takeaway, order history, BoM explosion) filters on tenant + orderId.
  index("order_items_tenant_order_idx").on(table.tenantId, table.orderId),
]);

export const ordersRelations = relations(orders, ({ many }) => ({
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}));

/**
 * POS draft ("ghost order"): the server-side mirror of a waiter's cart before
 * it is sent. Intentionally separate from `orders` — a ghost must never reach
 * the kitchen, order history, analytics or fiscal flows, and it never prints
 * or deducts stock. Only the atomic commit creates a real order.
 */
export const ghostOrders = pgTable(
  "ghost_orders",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    /** Stable key, always `dine_in:<tableId>`; unique per owner while open. */
    contextKey: text("context_key").notNull(),
    ownerStaffId: text("owner_staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    orderType: text("order_type").notNull().default("dine_in"),
    tableId: text("table_id")
      .notNull()
      .references(() => tables.id, { onDelete: "cascade" }),
    tableNumber: text("table_number").notNull(),
    status: text("status").notNull().default("open"),
    /** Optimistic-concurrency counter, incremented on every accepted patch. */
    version: integer("version").notNull().default(0),
    total: numeric("total", { precision: 12, scale: 2 }).notNull().default("0"),
    itemCount: integer("item_count").notNull().default(0),
    committedOrderId: text("committed_order_id"),
    committedAt: timestamp("committed_at", { withTimezone: true }),
    committedByStaffId: text("committed_by_staff_id").references(() => staff.id, { onDelete: "set null" }),
    discardedAt: timestamp("discarded_at", { withTimezone: true }),
    discardedByStaffId: text("discarded_by_staff_id").references(() => staff.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // At most one OPEN ghost per waiter/table. Committed tombstones are kept
    // for a while so a delayed PATCH can be answered with "already sent"
    // instead of silently recreating the draft.
    uniqueIndex("ghost_orders_open_owner_table_idx")
      .on(table.tenantId, table.contextKey, table.ownerStaffId)
      .where(sql`${table.status} = 'open'`),
    index("ghost_orders_tenant_status_idx").on(table.tenantId, table.status),
    index("ghost_orders_tenant_table_idx").on(table.tenantId, table.tableId),
  ],
);

export const ghostOrderItems = pgTable(
  "ghost_order_items",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    ghostOrderId: text("ghost_order_id")
      .notNull()
      .references(() => ghostOrders.id, { onDelete: "cascade" }),
    /** POS cart line id, kept for traceability across snapshots. */
    cartItemId: text("cart_item_id").notNull(),
    menuItemId: text("menu_item_id").notNull(),
    name: text("name").notNull(),
    basePrice: numeric("base_price", { precision: 12, scale: 2 }).notNull(),
    modifierPriceDelta: numeric("modifier_price_delta", { precision: 12, scale: 2 }).notNull().default("0"),
    quantity: integer("quantity").notNull(),
    round: integer("round"),
    notes: text("notes"),
    ingredientOverrides: text("ingredient_overrides").notNull().default("[]"),
    selectedModifiers: text("selected_modifiers").notNull().default("[]"),
    skipKitchenPrint: integer("skip_kitchen_print").notNull().default(0),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ghost_order_items_tenant_draft_idx").on(table.tenantId, table.ghostOrderId),
  ],
);

export const ghostOrdersRelations = relations(ghostOrders, ({ many, one }) => ({
  items: many(ghostOrderItems),
  table: one(tables, {
    fields: [ghostOrders.tableId],
    references: [tables.id],
  }),
}));

export const ghostOrderItemsRelations = relations(ghostOrderItems, ({ one }) => ({
  ghostOrder: one(ghostOrders, {
    fields: [ghostOrderItems.ghostOrderId],
    references: [ghostOrders.id],
  }),
}));

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    staffId: text("staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "cascade" }),
    refreshTokenHash: text("refresh_token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => ({
    refreshTokenHashIdx: uniqueIndex("auth_sessions_refresh_token_hash_idx").on(table.refreshTokenHash),
  }),
);

export const consumerUsers = pgTable("consumer_users", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  fullName: text("full_name").notNull(),
  fullNameNormalized: text("full_name_normalized").notNull(),
  email: text("email"),
  emailNormalized: text("email_normalized"),
  phone: text("phone"),
  phoneNormalized: text("phone_normalized"),
  passwordHash: text("password_hash").notNull(),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const consumerSessions = pgTable(
  "consumer_sessions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    consumerUserId: text("consumer_user_id")
      .notNull()
      .references(() => consumerUsers.id, { onDelete: "cascade" }),
    refreshTokenHash: text("refresh_token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => ({
    refreshTokenHashIdx: uniqueIndex("consumer_sessions_refresh_token_hash_idx").on(table.refreshTokenHash),
  }),
);

export const consumerOrderLinks = pgTable(
  "consumer_order_links",
  {
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    consumerUserId: text("consumer_user_id")
      .notNull()
      .references(() => consumerUsers.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.orderId, table.consumerUserId] }),
  }),
);

export const payments = pgTable("payments", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  tableId: text("table_id")
    .notNull()
    .references(() => tables.id, { onDelete: "restrict" }),
  tableNumber: text("table_number").notNull(),
  subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
  discountAmount: numeric("discount_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  surchargeAmount: numeric("surcharge_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  total: numeric("total", { precision: 12, scale: 2 }).notNull(),
  method: text("method").notNull(),
  kind: text("kind").notNull().default("sale"),
  paymentStatus: text("payment_status").notNull().default("captured"),
  paidAmount: numeric("paid_amount", { precision: 12, scale: 2 }).notNull(),
  changeAmount: numeric("change_amount", { precision: 12, scale: 2 }).notNull(),
  reference: text("reference"),
  gatewayReference: text("gateway_reference"),
  capturedAt: timestamp("captured_at", { withTimezone: true }),
  refundedPaymentId: text("refunded_payment_id"),
  refundReason: text("refund_reason"),
  notes: text("notes"),
  shareIndex: integer("share_index"),
  // Certified fiscal emission (Path B): populated when the operator opted in
  // and the RT printer emitted the receipt via the Go agent.
  fiscalStatus: text("fiscal_status").notNull().default("none"),
  fiscalProgressive: text("fiscal_progressive"),
  fiscalError: text("fiscal_error"),
  staffId: text("staff_id")
    .notNull()
    .references(() => staff.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  // Payments list sorts by tenant + created_at DESC; refund aggregation
  // scans tenant + refunded_payment_id to sum previous refunds.
  index("payments_tenant_created_at_idx").on(table.tenantId, table.createdAt),
  index("payments_tenant_refunded_payment_id_idx").on(table.tenantId, table.refundedPaymentId),
]);

export const paymentItems = pgTable("payment_items", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  paymentId: text("payment_id")
    .notNull()
    .references(() => payments.id, { onDelete: "cascade" }),
  orderItemId: integer("order_item_id")
    .notNull()
    .references(() => orderItems.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const paymentsRelations = relations(payments, ({ many }) => ({
  items: many(paymentItems),
}));

export const paymentItemsRelations = relations(paymentItems, ({ one }) => ({
  payment: one(payments, {
    fields: [paymentItems.paymentId],
    references: [payments.id],
  }),
  orderItem: one(orderItems, {
    fields: [paymentItems.orderItemId],
    references: [orderItems.id],
  }),
}));

export const appSettings = pgTable(
  "app_settings",
  {
    key: text("key").notNull(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    value: text("value").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.key] }),
  }),
);

// Per-tenant, named print stations. `id` is the routing key stored in
// `print_jobs.area` and in bridge claimed areas/mappings. `kind` distinguishes
// production stations (kitchen/bar/pizzeria…) from the reserved `cashier`
// station (receipts). Exactly one station per tenant has is_default = 1.
export const printStations = pgTable("print_stations", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("production"),
  isDefault: integer("is_default").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: integer("is_active").notNull().default(1),
  // When 1, the station ticket prints ONLY this station's own items (items with
  // no station assignment still print everywhere). Used to keep e.g. beverages
  // off the kitchen comanda and kitchen items off the bar comanda.
  ownItemsOnly: integer("own_items_only").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("print_stations_tenant_idx").on(table.tenantId),
  uniqueIndex("print_stations_tenant_name_idx").on(table.tenantId, table.name),
]);

export const printJobs = pgTable("print_jobs", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  orderId: text("order_id").notNull(),
  area: text("area").notNull(),
  protocol: text("protocol").notNull(),
  status: text("status").notNull(),
  payload: text("payload").notNull(),
  error: text("error"),
  bridgeId: text("bridge_id").references(() => printBridges.id, { onDelete: "set null" }),
  claimedByInstanceId: text("claimed_by_instance_id"),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
}, (table) => [
  // Bridge claim polling (tenant + status + area) runs every ~1s per bridge
  // with SKIP LOCKED; stale-claim reclaim scans tenant + status + claimed_at.
  index("print_jobs_tenant_status_area_idx").on(table.tenantId, table.status, table.area),
  index("print_jobs_tenant_status_claimed_at_idx").on(table.tenantId, table.status, table.claimedAt),
]);

export const printBridges = pgTable(
  "print_bridges",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    // Stable machine identity sent by the Go agent. Nullable for legacy/browser bridges.
    instanceId: text("instance_id"),
    name: text("name").notNull(),
    host: text("host"),
    version: text("version"),
    status: text("status").notNull().default("active"),
    areas: text("areas").notNull().default("[]"),
    printers: text("printers").notNull().default("[]"),
    mappings: text("mappings").notNull().default("[]"),
    claimedAreas: text("claimed_areas").notNull().default("[]"),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }).notNull().defaultNow(),
    // Last error reported by the agent diagnostics push, and when the agent
    // last sent a diagnostics snapshot (logs/health).
    lastError: text("last_error"),
    diagnosticsAt: timestamp("diagnostics_at", { withTimezone: true }),
    // One-shot command pushed to the agent through the heartbeat response
    // (network scan / direct test print). JSON, null when idle.
    command: text("command"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("print_bridges_tenant_idx").on(table.tenantId),
    index("print_bridges_status_idx").on(table.status),
    uniqueIndex("print_bridges_tenant_instance_idx")
      .on(table.tenantId, table.instanceId)
      .where(sql`${table.instanceId} IS NOT NULL`),
  ],
);

export const printBridgeLogs = pgTable(
  "print_bridge_logs",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    bridgeId: text("bridge_id").references(() => printBridges.id, { onDelete: "set null" }),
    instanceId: text("instance_id"),
    level: text("level").notNull(),
    component: text("component"),
    message: text("message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Admin diagnostics reads the latest logs for a bridge; retention prunes
    // per (tenant, bridge) by age.
    index("print_bridge_logs_tenant_bridge_created_idx").on(table.tenantId, table.bridgeId, table.createdAt),
  ],
);

// ─── Acquired printer registry ───────────────────────────────────────────
//
// Everything a bridge has EVER reported (QZ enumeration) or discovered on the
// LAN, kept tenant-wide. Unlike `print_bridges.printers` — a transient snapshot
// that every scan replaces wholesale — this is upsert-only: a configuration can
// reference a printer that is currently off, unplugged, or reported by a bridge
// that is offline. This is the missing half of "save the configuration and
// decide when to apply it": endpoints are acquired once, then reused forever.
export const printEndpoints = pgTable(
  "print_endpoints",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    // "net" = ip:port reachable on the LAN; "qz" = driver installed on a PC.
    kind: text("kind").notNull().default("net"),
    name: text("name").notNull(),
    ip: text("ip"),
    port: integer("port"),
    vendor: text("vendor"),
    mac: text("mac"),
    // Machine identity that reported it: `instanceId` survives re-pairing the
    // same PC, `bridgeId` is only the last bridge that saw it.
    instanceId: text("instance_id"),
    bridgeId: text("bridge_id").references(() => printBridges.id, { onDelete: "set null" }),
    // Set to 0 ONLY when a complete QZ enumeration for that machine stops
    // listing it. A network scan is partial evidence and never deactivates.
    isActive: integer("is_active").notNull().default(1),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("print_endpoints_tenant_idx").on(table.tenantId, table.lastSeenAt),
    // The same LAN printer seen by two bridges is still ONE endpoint.
    uniqueIndex("print_endpoints_net_unique_idx")
      .on(table.tenantId, table.ip, table.port)
      .where(sql`${table.kind} = 'net'`),
    // QZ names are scoped to the machine that publishes them.
    uniqueIndex("print_endpoints_qz_unique_idx")
      .on(table.tenantId, table.instanceId, table.name)
      .where(sql`${table.kind} = 'qz'`),
  ],
);

export const customers = pgTable("customers", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  fullName: text("full_name").notNull(),
  fullNameNormalized: text("full_name_normalized").notNull(),
  phone: text("phone"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
});

export const customerAddresses = pgTable("customer_addresses", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  customerId: text("customer_id").notNull(),
  label: text("label"),
  address: text("address").notNull(),
  isDefault: integer("is_default").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  name: text("name").notNull(),
  scope: text("scope").notNull(),
  // Tenant-owned display order (POS category pills, backoffice lists).
  // Index is meaningful WITHIN a scope: the reorder endpoint numbers each
  // scope's own rows from 0. Ties fall back to `name`, so rows created before
  // any reorder (all 0) keep today's alphabetical order.
  sortOrder: integer("sort_order").notNull().default(0),
  // Explicit print-station assignment (one station per category).
  stationId: text("station_id").references(() => printStations.id, { onDelete: "set null" }),
  // Default production container/base for counting (category default).
  referenceId: text("reference_id").references(() => productionReferences.id, { onDelete: "set null" }),
  // Deprecated: superseded by station_id. Kept for one release (rollback).
  printAreas: text("print_areas").notNull().default('["kitchen"]'),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const reservations = pgTable("reservations", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  tableId: text("table_id").references(() => tables.id, { onDelete: "set null" }),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone"),
  partySize: integer("party_size").notNull(),
  reservedFor: timestamp("reserved_for", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("pending"),
  noShowReason: text("no_show_reason"),
  notes: text("notes"),
  source: text("source").notNull().default("manual"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const deliveryOrders = pgTable("delivery_orders", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  customerAddress: text("customer_address").notNull(),
  courierName: text("courier_name"),
  courierPhone: text("courier_phone"),
  eta: timestamp("eta", { withTimezone: true }),
  status: text("status").notNull().default("new"),
  statusChangedAt: timestamp("status_changed_at", { withTimezone: true }),
  assignedAt: timestamp("assigned_at", { withTimezone: true }),
  deliveryFee: numeric("delivery_fee", { precision: 12, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const suppliers = pgTable("suppliers", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  name: text("name").notNull(),
  vatNumber: text("vat_number"),
  phone: text("phone"),
  email: text("email"),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const supplierIngredients = pgTable(
  "supplier_ingredients",
  {
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    ingredientId: text("ingredient_id")
      .notNull()
      .references(() => inventory.id, { onDelete: "cascade" }),
    brandName: text("brand_name"),
    unitCost: numeric("unit_cost", { precision: 12, scale: 4 }),
    isPreferred: integer("is_preferred").notNull().default(0),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.supplierId, table.ingredientId] }),
  }),
);

export const purchaseOrders = pgTable("purchase_orders", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  supplierId: text("supplier_id")
    .notNull()
    .references(() => suppliers.id, { onDelete: "restrict" }),
  status: text("status").notNull().default("draft"),
  expectedAt: timestamp("expected_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const purchaseOrderItems = pgTable("purchase_order_items", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  purchaseOrderId: text("purchase_order_id")
    .notNull()
    .references(() => purchaseOrders.id, { onDelete: "cascade" }),
  inventoryId: text("inventory_id").references(() => inventory.id, { onDelete: "set null" }),
  itemName: text("item_name").notNull(),
  unit: text("unit").notNull(),
  orderedQty: numeric("ordered_qty", { precision: 14, scale: 3 }).notNull(),
  unitCost: numeric("unit_cost", { precision: 12, scale: 3 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const goodsReceipts = pgTable("goods_receipts", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  purchaseOrderId: text("purchase_order_id")
    .notNull()
    .references(() => purchaseOrders.id, { onDelete: "cascade" }),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
  staffId: text("staff_id").references(() => staff.id, { onDelete: "set null" }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const goodsReceiptItems = pgTable("goods_receipt_items", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  goodsReceiptId: text("goods_receipt_id")
    .notNull()
    .references(() => goodsReceipts.id, { onDelete: "cascade" }),
  purchaseOrderItemId: text("purchase_order_item_id")
    .notNull()
    .references(() => purchaseOrderItems.id, { onDelete: "cascade" }),
  receivedQty: numeric("received_qty", { precision: 14, scale: 3 }).notNull(),
  unitCost: numeric("unit_cost", { precision: 12, scale: 3 }).notNull(),
});

export const staffShifts = pgTable("staff_shifts", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  staffId: text("staff_id")
    .notNull()
    .references(() => staff.id, { onDelete: "cascade" }),
  shiftDate: date("shift_date").notNull(),
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true }).notNull(),
  toleranceEarlyMin: integer("tolerance_early_min").notNull().default(15),
  toleranceLateMin: integer("tolerance_late_min").notNull().default(15),
  status: text("status").notNull().default("scheduled"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const timeEntries = pgTable("time_entries", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  staffId: text("staff_id")
    .notNull()
    .references(() => staff.id, { onDelete: "cascade" }),
  shiftId: text("shift_id").references(() => staffShifts.id, { onDelete: "set null" }),
  clockInAt: timestamp("clock_in_at", { withTimezone: true }).notNull(),
  clockOutAt: timestamp("clock_out_at", { withTimezone: true }),
  status: text("status").notNull().default("open"),
  source: text("source").notNull().default("web"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const fiscalClosures = pgTable(
  "fiscal_closures",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    businessDate: date("business_date").notNull(),
    closedByStaffId: text("closed_by_staff_id")
      .notNull()
      .references(() => staff.id, { onDelete: "restrict" }),
    totalsJson: text("totals_json").notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes"),
  },
  (table) => ({
    tenantBusinessDateIdx: uniqueIndex("fiscal_closures_tenant_date_idx").on(table.tenantId, table.businessDate),
  }),
);

export const fiscalClosuresArchive = pgTable("fiscal_closures_archive", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  businessDate: date("business_date").notNull(),
  closedByStaffId: text("closed_by_staff_id").notNull(),
  totalsJson: text("totals_json").notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }).notNull(),
  notes: text("notes"),
  archivedAt: timestamp("archived_at", { withTimezone: true }).notNull().defaultNow(),
  archiveReason: text("archive_reason").notNull().default("duplicate_business_date"),
}, (table) => [
  index("fiscal_closures_archive_tenant_date_idx").on(table.tenantId, table.businessDate),
]);

export const fiscalJobs = pgTable(
  "fiscal_jobs",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    type: text("type").notNull(), // receipt | chiusura | test
    status: text("status").notNull().default("pending"),
    payload: text("payload").notNull(),
    result: text("result"),
    error: text("error"),
    bridgeId: text("bridge_id").references(() => printBridges.id, { onDelete: "set null" }),
    claimedByInstanceId: text("claimed_by_instance_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    dispatchedAt: timestamp("dispatched_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("fiscal_jobs_tenant_status_type_idx").on(table.tenantId, table.status, table.type),
  ],
);

export const fiscalExports = pgTable("fiscal_exports", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  businessDate: date("business_date").notNull(),
  format: text("format").notNull().default("csv"),
  status: text("status").notNull().default("pending"),
  path: text("path").notNull(),
  generatedByStaffId: text("generated_by_staff_id")
    .notNull()
    .references(() => staff.id, { onDelete: "restrict" }),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  checksum: text("checksum"),
  csvContent: text("csv_content"),
  error: text("error"),
});

export const selfOrderSessions = pgTable("self_order_sessions", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  tableId: text("table_id")
    .notNull()
    .references(() => tables.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const publicTakeawayTrackingSessions = pgTable(
  "public_takeaway_tracking_sessions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => ({
    tokenHashIdx: uniqueIndex("public_takeaway_tracking_token_hash_idx").on(table.tokenHash),
  }),
);

export const groupOrderSessions = pgTable(
  "group_order_sessions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    tenantSlug: text("tenant_slug").notNull(),
    joinCodeHash: text("join_code_hash").notNull(),
    status: text("status").notNull().default("open"),
    version: integer("version").notNull().default(0),
    masterParticipantId: text("master_participant_id").notNull(),
    submittedOrderId: text("submitted_order_id"),
    submitIdempotencyKeyHash: text("submit_idempotency_key_hash"),
    // Staff review outcome (mirrors the draft order for fast session reads).
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedByStaffId: text("reviewed_by_staff_id").references(() => staff.id, { onDelete: "set null" }),
    rejectionReason: text("rejection_reason"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    joinCodeHashIdx: uniqueIndex("group_order_sessions_join_code_hash_idx").on(table.joinCodeHash),
  }),
);

export const groupOrderParticipants = pgTable("group_order_participants", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  sessionId: text("session_id")
    .notNull()
    .references(() => groupOrderSessions.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  role: text("role").notNull().default("guest"),
  participantTokenHash: text("participant_token_hash").notNull(),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  disconnectedAt: timestamp("disconnected_at", { withTimezone: true }),
});

export const groupOrderCartItems = pgTable(
  "group_order_cart_items",
  {
    // Deterministic line id (`goc_<hash>` of participant+item+modifiers+notes):
    // the same configuration collapses into one line, and the client can target
    // a line for quantity/removal by its id.
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy"),
    sessionId: text("session_id")
      .notNull()
      .references(() => groupOrderSessions.id, { onDelete: "cascade" }),
    // Soft ownership: each participant manages their own rows, the master is a
    // moderator over everyone's.
    participantId: text("participant_id")
      .notNull()
      .references(() => groupOrderParticipants.id, { onDelete: "cascade" }),
    menuItemId: text("menu_item_id").notNull(),
    name: text("name").notNull(),
    // Base unit price (without modifiers), re-priced server-side on every write.
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    modifierPriceDelta: numeric("modifier_price_delta", { precision: 12, scale: 2 }).notNull().default("0"),
    quantity: integer("quantity").notNull(),
    category: text("category").notNull(),
    ingredientsJson: text("ingredients_json").notNull().default("[]"),
    selectedModifiersJson: text("selected_modifiers_json").notNull().default("[]"),
    // "Senza cipolla"/"in più" choices, as sent: the line only becomes an order
    // line at submit time, so without this column the guest's removals would be
    // silently dropped by the group-order cart.
    ingredientOverridesJson: text("ingredient_overrides_json").notNull().default("[]"),
    notes: text("notes"),
    updatedByParticipantId: text("updated_by_participant_id"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    sessionParticipantIdx: index("group_order_cart_items_session_participant_idx").on(
      table.tenantId,
      table.sessionId,
      table.participantId,
    ),
  }),
);

export const tenants = pgTable("tenants", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  subdomain: text("subdomain"),
  domain: text("domain"),
  isActive: integer("is_active").notNull().default(1),
  resolutionOrder: text("resolution_order").notNull().default("subdomain,slug,header,jwt"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tenantModules = pgTable("tenant_modules", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  moduleKey: text("module_key").notNull(),
  enabled: integer("enabled").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const tenantModuleConfigs = pgTable("tenant_module_configs", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  moduleKey: text("module_key").notNull(),
  config: text("config").notNull().default("{}"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const roles = pgTable("roles", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const permissions = pgTable("permissions", {
  id: text("id").primaryKey(),
  key: text("key").notNull(),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rolePermissions = pgTable("role_permissions", {
  roleId: text("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  permissionId: text("permission_id").notNull().references(() => permissions.id, { onDelete: "cascade" }),
}, (table) => ({
  pk: primaryKey({ columns: [table.roleId, table.permissionId] }),
}));

export const tenantAuditLogs = pgTable("tenant_audit_logs", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
  actor: text("actor").notNull().default("system"),
  event: text("event").notNull(),
  payload: text("payload").notNull().default("{}"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const superadminUsers = pgTable("superadmin_users", {
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  passwordHash: text("password_hash").notNull(),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
});

export const superadminSessions = pgTable("superadmin_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => superadminUsers.id, { onDelete: "cascade" }),
  refreshTokenHash: text("refresh_token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

export const loyaltyPoints = pgTable("loyalty_points", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  customerId: text("customer_id").notNull(),
  points: integer("points").notNull().default(0),
  totalEarned: integer("total_earned").notNull().default(0),
  totalRedeemed: integer("total_redeemed").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const loyaltyTransactions = pgTable("loyalty_transactions", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  customerId: text("customer_id").notNull(),
  type: text("type").notNull(),
  points: integer("points").notNull(),
  orderId: text("order_id"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const coupons = pgTable("coupons", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  code: text("code").notNull(),
  type: text("type").notNull(),
  value: integer("value").notNull(),
  minOrderAmount: integer("min_order_amount").notNull().default(0),
  maxUses: integer("max_uses"),
  usedCount: integer("used_count").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const stockMovements = pgTable("stock_movements", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  ingredientId: text("ingredient_id")
    .references(() => inventory.id, { onDelete: "cascade" }),
  prepItemId: text("prep_item_id")
    .references(() => prepItems.id, { onDelete: "cascade" }),
  orderId: text("order_id").references(() => orders.id, { onDelete: "set null" }),
  movementType: text("movement_type").notNull(),
  quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
  previousQuantity: numeric("previous_quantity", { precision: 12, scale: 3 }).notNull(),
  newQuantity: numeric("new_quantity", { precision: 12, scale: 3 }).notNull(),
  notes: text("notes"),
  staffId: text("staff_id").references(() => staff.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const inventoryAudit = pgTable("inventory_audit", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  inventoryId: text("inventory_id").notNull().references(() => inventory.id, { onDelete: "cascade" }),
  field: text("field").notNull(),
  oldValue: text("old_value"),
  newValue: text("new_value"),
  changedBy: text("changed_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  index("inventory_audit_tenant_idx").on(t.tenantId),
  index("inventory_audit_item_idx").on(t.inventoryId),
]);

export const prepItems = pgTable(
  "prep_items",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    sourceType: text("source_type").notNull(),
    sourceId: text("source_id").notNull(),
    name: text("name").notNull(),
    inputQuantity: numeric("input_quantity", { precision: 14, scale: 6 }).notNull(),
    inputUnit: text("input_unit").notNull(),
    outputQuantity: numeric("output_quantity", { precision: 14, scale: 6 }).notNull(),
    outputUnit: text("output_unit").notNull(),
    stockQuantity: numeric("stock_quantity", { precision: 14, scale: 6 }).notNull().default("0"),
    isActive: integer("is_active").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("prep_items_tenant_name_idx").on(t.tenantId, t.name),
    index("prep_items_tenant_idx").on(t.tenantId),
    index("prep_items_tenant_source_idx").on(t.tenantId, t.sourceType, t.sourceId),
  ],
);

export const printBridgeOnboardingSecrets = pgTable("print_bridge_onboarding_secrets", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull().default("tenant_legacy"),
  secretHash: text("secret_hash").notNull(),
  suggestedBridgeId: text("suggested_bridge_id").notNull(),
  boundBridgeId: text("bound_bridge_id"),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdByStaffId: text("created_by_staff_id"),
  shortCodeHash: text("short_code_hash"),
  shortCodeExpiresAt: timestamp("short_code_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("print_bridge_onboarding_secrets_tenant_idx").on(t.tenantId, t.revokedAt),
  uniqueIndex("print_bridge_onboarding_secrets_hash_unique_idx").on(t.secretHash),
  // Partial index lets verifyBridgeOrOnboardingSecret lookup 6-digit codes without scanning null rows.
  uniqueIndex("print_bridge_onboarding_secrets_short_code_idx")
    .on(t.shortCodeHash)
    .where(sql`${t.shortCodeHash} IS NOT NULL`),
]);



/**
 * Canonical menu-first recipe edges. Replaces the three legacy menu recipe
 * tables. Quantities are always expressed in the referenced component's
 * canonical/output unit.
 */
export const menuItemComponents = pgTable(
  "menu_item_components",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    menuItemId: text("menu_item_id")
      .notNull()
      .references(() => menuItems.id, { onDelete: "cascade" }),
    componentType: text("component_type").notNull(),
    componentId: text("component_id").notNull(),
    quantity: numeric("quantity", { precision: 14, scale: 6 }).notNull(),
    unit: text("unit").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("menu_item_components_unique_idx").on(t.tenantId, t.menuItemId, t.componentType, t.componentId),
    index("menu_item_components_menu_idx").on(t.tenantId, t.menuItemId),
  ],
);



/** Immutable stock effect captured when an order is created. */
export const orderStockImpacts = pgTable(
  "order_stock_impacts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    orderItemId: integer("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    componentType: text("component_type").notNull(),
    componentId: text("component_id").notNull(),
    quantity: numeric("quantity", { precision: 14, scale: 6 }).notNull(),
    unit: text("unit").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("order_stock_impacts_tenant_order_idx").on(t.tenantId, t.orderId),
    index("order_stock_impacts_tenant_item_idx").on(t.tenantId, t.orderItemId),
  ],
);

export const inventoryUnitConversions = pgTable(
  "inventory_unit_conversions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    inventoryId: text("inventory_id")
      .notNull()
      .references(() => inventory.id, { onDelete: "cascade" }),
    fromUnit: text("from_unit").notNull(),
    toUnit: text("to_unit").notNull(),
    factor: numeric("factor", { precision: 14, scale: 8 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("inventory_unit_conversions_tenant_idx").on(t.tenantId),
    index("inventory_unit_conversions_inventory_idx").on(t.inventoryId),
    uniqueIndex("inventory_unit_conversions_unique_idx").on(t.tenantId, t.inventoryId, t.fromUnit),
  ],
);

// ─── Production tracking ─────────────────────────────────────────────────────

/** Audit trail for prep production runs. */
export const prepProductionRuns = pgTable(
  "prep_production_runs",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    prepId: text("prep_id")
      .notNull()
      .references(() => prepItems.id, { onDelete: "restrict" }),
    quantity: numeric("quantity", { precision: 14, scale: 6 }).notNull(),
    unit: text("unit").notNull(),
    staffId: text("staff_id").references(() => staff.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("prep_production_runs_tenant_prep_idx").on(t.tenantId, t.prepId),
  ],
);

/** Ingredient/prep consumption during a production run. */
export const prepProductionImpacts = pgTable(
  "prep_production_impacts",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    productionId: text("production_id")
      .notNull()
      .references(() => prepProductionRuns.id, { onDelete: "cascade" }),
    componentType: text("component_type").notNull(),
    componentId: text("component_id").notNull(),
    quantity: numeric("quantity", { precision: 14, scale: 6 }).notNull(),
    unit: text("unit").notNull(),
  },
  (t) => [
    index("prep_production_impacts_tenant_production_idx").on(t.tenantId, t.productionId),
  ],
);

// ─── Web Push subscriptions ────────────────────────────────────────────────
//
// One row per browser registration (endpoint) per tenant. A device can be a
// staff terminal AND a public-menu visitor at the same time, so the staff
// identity and the consumer contexts live side by side, each with its own
// category list. Deleting a tracking/group session must NOT drop the whole
// subscription (the device may still be used for other flows) → `set null`.
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull().default("tenant_legacy").references(() => tenants.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    staffId: text("staff_id").references(() => staff.id, { onDelete: "set null" }),
    // Categories enabled per side. JSON arrays of the shared PushCategory enum.
    staffCategories: jsonb("staff_categories").notNull().default(["orders", "reservations", "low_stock", "printing"]),
    consumerCategories: jsonb("consumer_categories").notNull().default(["takeaway_status", "group_order"]),
    trackingSessionId: text("tracking_session_id").references(() => publicTakeawayTrackingSessions.id, {
      onDelete: "set null",
    }),
    groupSessionId: text("group_session_id").references(() => groupOrderSessions.id, { onDelete: "set null" }),
    deviceLabel: text("device_label"),
    userAgent: text("user_agent"),
    lastNotifiedAt: timestamp("last_notified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("push_subscriptions_tenant_endpoint_idx").on(t.tenantId, t.endpoint),
    index("push_subscriptions_staff_idx").on(t.tenantId, t.staffId),
    index("push_subscriptions_tracking_idx").on(t.tenantId, t.trackingSessionId),
    index("push_subscriptions_group_idx").on(t.tenantId, t.groupSessionId),
  ],
);
