import { z } from "zod";
import {
  appDataSchema,
  bomItemSchema,
  bomUpsertComponentsRequestSchema,
  createOrderRequestSchema,
  courseRoundsConfigSchema,
  uiSettingsSchema,
  updateUiSettingsRequestSchema,
  menuItemAdminListResponseSchema,
  menuItemAdminSchema,
  orderSchema,
  orderHistoryFiltersSchema,
  orderHistoryListResponseSchema,
  salesSummaryQuerySchema,
  salesSummarySchema,
  type SalesSummary,
  type SalesSummaryQuery,
  orderTypeSchema,
  categoryScopeSchema,
  printBridgePrinterMappingSchema,
  type PrintBridgePrinterMapping,
  type PrintStation,
  printJobSchema,
  printJobsListResponseSchema,
  printJobsQuerySchema,
  publicMenuBrandingSchema,
  publicMenuModuleConfigSchema,
  normalizePublicMenuConfig,
  modifierGroupSchema,
  modifierOptionSchema,
  categoryModifierPoolSchema,
  publicTakeawayCreateRequestSchema,
  publicTakeawayCreateResponseSchema,
  publicTakeawayTrackingResponseSchema,
  publicTakeawayPickupSlotsResponseSchema,
  normalizePublicTakeawayConfig,
  publicMenuResponseSchema,
  publicOrderPricedLineSchema,
  type PublicOrderLine,
  type PublicOrderPricedLine,
  computeGroupModifierDelta,
  groupOrderCreateSessionRequestSchema,
  groupOrderCreateSessionResponseSchema,
  groupOrderJoinSessionRequestSchema,
  groupOrderJoinSessionResponseSchema,
  groupOrderPatchCartRequestSchema,
  groupOrderPatchCartResponseSchema,
  groupOrderSubmitRequestSchema,
  groupOrderSubmitResponseSchema,
  groupOrderReviewQueueResponseSchema,
  groupOrderReviewResponseSchema,
  orderDraftReviewResponseSchema,
  groupOrderSessionSchema,
  groupOrderParticipantSchema,
  groupOrderCartItemSchema,
  selfOrderCreateRequestSchema,
  selfOrderCreateResponseSchema,
  selfOrderResolveResponseSchema,
  selfOrderSessionRotateResponseSchema,
  voidOrderRequestSchema,
  voidOrderResponseSchema,
  updateOrderRequestSchema,
  hasTenantOverride,
  type AppData,
  type BomItem,
  type BomUpsertComponentsRequest,
  type CreateOrderRequest,
  type PrepItem,
  type PrintBridgeOnboardingSecret,
  type PrintBridgeOnboardingSecretCreateCode6DigitResponse,
  type PrintBridgeOnboardingSecretCreateResponse,
  type UnitConversion,
  type Ingredient,
  type Category,
  type CategoryModifierPool,
  type Customer,
  type OrderHistoryFilters,
  type CustomerAnalytics,
  type MenuItem,
  type MenuItemAdmin,
  type Order,
  type OrderStatus,
  type GroupOrderReviewQueueResponse,
  type GroupOrderReviewResponse,
  type OrderDraftReviewResponse,
  type PaymentsListResponse,
  type StaffAdmin,
  type Staff,
  type ModuleKey,
  type UiSettings,
  type UpdateUiSettingsRequest,
  type Table,
  type OrderType,
  type PrintArea,
  type PrintJob,
  type PrintJobsQuery,
  type PrintBridge,
  type PublicMenuResponse,
  type GroupOrderCreateSessionRequest,
  type GroupOrderCreateSessionResponse,
  type GroupOrderJoinSessionRequest,
  type GroupOrderJoinSessionResponse,
  type GroupOrderPatchCartRequest,
  type GroupOrderPatchCartResponse,
  type GroupOrderSubmitRequest,
  type GroupOrderSubmitResponse,
  type GroupOrderSession,
  type GroupOrderParticipant,
  type GroupOrderCartItem,
  type PublicFunnelEventRequest,
  type PublicTakeawayCreateRequest,
  type PublicTakeawayCreateResponse,
  type PublicTakeawayTrackingResponse,
  type SelfOrderCreateRequest,
  type SelfOrderCreateResponse,
  type SelfOrderResolveResponse,
  type SelfOrderSessionRotateResponse,
  type VoidOrderRequest,
  type VoidOrderResponse,
  type UpdateOrderRequest,
  ghostOrderSchema,
  ghostOrderCreateRequestSchema,
  ghostOrderPatchRequestSchema,
  ghostOrderDiscardRequestSchema,
  ghostOrderCommitRequestSchema,
  ghostOrderListResponseSchema,
  type GhostOrder,
  type GhostOrderCreateRequest,
  type GhostOrderPatchRequest,
  type GhostOrderDiscardRequest,
  type GhostOrderCommitRequest,
  type GhostOrderItem,
  defaultUiSettings,
  convertUnit,
} from "@gustopos/shared";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, ne, or, SQL, sql, lt} from "drizzle-orm";
import { Injectable, Inject } from "@nestjs/common";
import crypto from "node:crypto";
import { db, withTenantTx, type DbClient } from "../db/client";
import { getTenantIdOrDefault } from "../tenant/tenant-context.store";
import { hasTenantOverrideFor } from "../tenant/tenant-overrides";
import { assertOrderStatusTransition } from "../orders/order-status-policy";
import { isStockTrackingEnabled } from "../orders/stock-tracking";
import {
  bomComponents,
  bomItems,
  inventory,
  menuItemComponents,
  menuItems,
  menuModifierGroups,
  menuModifierOptions,
  menuModifierOptionOverrides,
  orderItems,
  orders,
  payments,
  paymentItems,
  appSettings,
  categories,
  customers,
  printJobs,
  reservations,
  deliveryOrders,
  suppliers,
  supplierIngredients,
  staff,
  tenants,
  tenantAuditLogs,
  tenantModuleConfigs,
  tenantModules,
  publicTakeawayTrackingSessions,
  groupOrderSessions,
  groupOrderParticipants,
  groupOrderCartItems,
  selfOrderSessions,
  tables,
  stockMovements,
  inventoryAudit,
  categoryModifierPools,
  categoryModifierPoolOptions,
  categoryModifierPoolCategories,
  prepItems,
  inventoryUnitConversions,
  orderStockImpacts,
  ghostOrders,
  ghostOrderItems,
  printBridges,
  printBridgeOnboardingSecrets,
} from "../db/schema";
import {
  GhostOrderConflictError,
  GhostOrderForbiddenError,
  GhostOrderInvalidError,
  GhostOrderNotFoundError,
} from "../orders/ghost-order-errors";
import { StaffRepository } from "./staff.repository";
import { ShiftsRepository } from "./shifts.repository";
import { SuppliersRepository } from "./suppliers.repository";
import { InventoryRepository } from "./inventory.repository";
import { TablesRepository } from "./tables.repository";
import { ConsumerRepository } from "./consumer.repository";
import { CustomerRepository } from "./customer.repository";
import { PaymentsRepository } from "./payments.repository";
import { PrintJobsRepository } from "./print-jobs.repository";
import { PrintStationsRepository } from "./print-stations.repository";
import { ProductionReferencesRepository } from "./production-references.repository";
import { buildReferenceTally, resolveItemReference } from "../orders/production-references";
import { resolveStationItemName } from "../orders/ticket-names";
import { EscPosBuilder, RECEIPT_WIDTH, padRight, formatRomeTime, formatRomeDateTime, orderStationTicketItems, selectStationTicketItems, isValidLogoRaster } from "./utils/escpos-builder";
import { parsePrintAreas as parsePrintAreasUtil } from "./utils/json-parsers";
import { formatIngredientOverrides } from "./utils/order-labels";
import { generatePickupDays, pickupSlotIsAvailable } from "./utils/pickup-slots";
import {
  freeTableByNumberTx,
  lockTableTx,
  occupyTableTx,
  openOrReuseVirtualContoTx,
} from "./kernel/table-lifecycle";
import { makeTicketNumber } from "./utils/ticket-number";
import { sanitizeActiveStationIds } from "./print-areas";


type InventoryRow = typeof inventory.$inferSelect;
type BomRow = typeof bomItems.$inferSelect;
type BomComponentRow = typeof bomComponents.$inferSelect;

function toNumeric(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

function parseHexColor(hex: string): { r: number; g: number; b: number } {
  const normalized = hex.replace("#", "");
  return {
    r: Number.parseInt(normalized.slice(0, 2), 16),
    g: Number.parseInt(normalized.slice(2, 4), 16),
    b: Number.parseInt(normalized.slice(4, 6), 16),
  };
}

function channelToLinear(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  const lr = channelToLinear(r);
  const lg = channelToLinear(g);
  const lb = channelToLinear(b);
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = luminance(fgHex);
  const l2 = luminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}


export function parsePrintAreas(raw: string | null | undefined): PrintArea[] {
  return parsePrintAreasUtil(raw);
}

export function parseSelectedModifiers(raw: string | null | undefined): Array<{ groupId: string; optionId: string }> {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (entry): entry is { groupId: string; optionId: string } =>
          typeof entry === "object" &&
          entry !== null &&
          "groupId" in entry &&
          "optionId" in entry &&
          typeof (entry as { groupId: unknown }).groupId === "string" &&
          typeof (entry as { optionId: unknown }).optionId === "string",
      )
      .map((entry) => ({ groupId: entry.groupId, optionId: entry.optionId }));
  } catch {
    return [];
  }
}

export function parseIngredientOverrides(raw: string | null | undefined): Array<{ ingredientId: string; action: "add" | "remove" }> {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .filter(
        (entry): entry is { ingredientId: string; action: "add" | "remove" } =>
          typeof entry === "object" &&
          entry !== null &&
          "ingredientId" in entry &&
          "action" in entry &&
          typeof (entry as { ingredientId: unknown }).ingredientId === "string" &&
          ((entry as { action: unknown }).action === "add" || (entry as { action: unknown }).action === "remove"),
      )
      .map((entry) => ({ ingredientId: entry.ingredientId, action: entry.action }));
  } catch {
    return [];
  }
}

/**
 * Resolves the code-side scaffold key for a tenant's public menu. The web
 * registry (`apps/web/src/menu/scaffolds`) maps this key to a dedicated
 * component; unknown/absent keys fall back to the default shell + preset.
 * Keep this list in sync with the web registry.
 */
const PUBLIC_MENU_SCAFFOLD_KEYS: Record<string, string> = {
  franks: "franks",
};

function resolvePublicMenuScaffoldKey(slug: string, tenantId: string): string | null {
  return PUBLIC_MENU_SCAFFOLD_KEYS[slug] ?? PUBLIC_MENU_SCAFFOLD_KEYS[tenantId] ?? null;
}

@Injectable()
export class AppRepository {
  private readonly selfOrderTokenTtlMinutes = Number(process.env.SELF_ORDER_TOKEN_TTL_MINUTES ?? 30);
  private readonly takeawayTrackingTtlMinutes = Number(process.env.PUBLIC_TAKEAWAY_TRACKING_TTL_MINUTES ?? 360);

  private readonly settingsKey = "global_ui_settings";

  private currentTenantId(): string {
    return getTenantIdOrDefault();
  }

  private async validateCourseRoundsOrder(orderType: OrderType, items: CreateOrderRequest["items"]): Promise<void> {
    const tenantId = this.currentTenantId();
    const enabledModules = await this.getEnabledModulesRows(tenantId);
    const configRows = await db
      .select({ config: tenantModuleConfigs.config })
      .from(tenantModuleConfigs)
      .where(and(eq(tenantModuleConfigs.tenantId, tenantId), eq(tenantModuleConfigs.moduleKey, "course_rounds")))
      .limit(1);
    const config = courseRoundsConfigSchema.parse(configRows[0] ? JSON.parse(configRows[0].config) : {});
    const moduleActive = enabledModules.includes("course_rounds") && config.enabled;
    const hasRound = items.some((item) => item.round !== undefined && item.round !== null);

    if (!moduleActive) {
      if (hasRound) {
        throw new Error("Course rounds are disabled for this tenant");
      }
      return;
    }

    if (orderType !== "dine_in") {
      if (hasRound) {
        throw new Error("Course rounds are only valid for dine-in orders");
      }
      return;
    }

    for (const item of items) {
      if (item.round !== undefined && item.round !== null && item.round >= config.labels.length) {
        throw new Error(`Invalid course round ${item.round}; expected a value from 0 to ${config.labels.length - 1}`);
      }
    }

    if (hasRound) {
      // Rounds must be contiguous and start at 0 (no gaps: 0,1,2…).
      const used = [...new Set(items
        .map((item) => item.round)
        .filter((round): round is number => round !== undefined && round !== null))]
        .sort((a, b) => a - b);
      if (used[0] !== 0) {
        throw new Error("Course rounds must start from the first course");
      }
      for (let i = 0; i < used.length; i++) {
        if (used[i] !== i) {
          throw new Error("Course rounds must be contiguous (no gaps between courses)");
        }
      }
    }

    if (config.required && items.some((item) => item.round === undefined || item.round === null)) {
      throw new Error("Every dine-in order item requires a course round");
    }
  }

  private validateThemeContrast(settings: UiSettings) {
    const checks = [
      {
        label: "textMain vs bg",
        ratio: contrastRatio(settings.theme.textMain, settings.theme.bg),
        min: 4.5,
      },
      {
        label: "textMuted vs bg",
        ratio: contrastRatio(settings.theme.textMuted, settings.theme.bg),
        min: 3,
      },
      {
        label: "white vs primary",
        ratio: contrastRatio("#ffffff", settings.theme.primary),
        min: 4.5,
      },
      {
        label: "white vs accent",
        ratio: contrastRatio("#ffffff", settings.theme.accent),
        min: 4.5,
      },
    ];

    const invalid = checks.filter((check) => check.ratio < check.min);
    if (invalid.length > 0) {
      const messages = invalid.map((check) => `${check.label} (${check.ratio.toFixed(2)} < ${check.min})`);
      throw new Error(`Theme contrast check failed: ${messages.join(", ")}`);
    }
  }

  private validatePrintingSettings(settings: UiSettings) {
    if (settings.printing.protocol === "escpos") {
      if (settings.printing.logoMode === "bitmap") {
        if (!settings.printing.logoBitmap) {
          throw new Error("Bitmap logo mode requires a logo bitmap payload");
        }
      }
    }
  }

  /**
   * Runs on every settings write: resolves `activeStationIds` ("which zones
   * print") against the live registry, then validates the rest.
   *
   * Resolving here instead of at read time keeps the stored value honest — a
   * station that was deleted or deactivated cannot linger as a phantom id, and
   * a stale id can never silently filter every ticket out.
   *
   * `activeAreas` (legacy kitchen/bar/cashier enum) no longer gates anything:
   * it used to reject any save with zero areas, even though routing is driven
   * entirely by stations.
   */
  private async normalizePrintingSettings(settings: UiSettings): Promise<void> {
    const activeStations = await this.printStationsRepo.listActiveStations();
    settings.printing.activeStationIds = sanitizeActiveStationIds(
      settings.printing.activeStationIds,
      new Set(activeStations.map((station) => station.id)),
    );
    // Copies to the cashier are production-only and must point at live zones;
    // the cashier station itself can never be its own copy source.
    settings.printing.cashierCopyStationIds = sanitizeActiveStationIds(
      settings.printing.cashierCopyStationIds,
      new Set(activeStations.filter((station) => station.kind === "production").map((station) => station.id)),
    );
    this.validatePrintingSettings(settings);
  }

  private mergeUiSettingsWithDefaults(raw: unknown): UiSettings {
    const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const theme = obj.theme && typeof obj.theme === "object" ? (obj.theme as Record<string, unknown>) : {};
    const printing = obj.printing && typeof obj.printing === "object" ? (obj.printing as Record<string, unknown>) : {};

    return uiSettingsSchema.parse({
      ...defaultUiSettings,
      ...obj,
      theme: {
        ...defaultUiSettings.theme,
        ...theme,
      },
      printing: {
        ...defaultUiSettings.printing,
        ...printing,
      },
    });
  }

  private async getRawUiSettingsJson(): Promise<{ value: unknown } | null> {
    const tenantId = this.currentTenantId();
    const rows = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(and(eq(appSettings.tenantId, tenantId), eq(appSettings.key, this.settingsKey)))
      .limit(1);
    if (rows.length === 0) {
      return null;
    }

    try {
      return { value: JSON.parse(rows[0].value) };
    } catch {
      return { value: null };
    }
  }

  private hashSelfOrderToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  private hashTakeawayTrackingToken(token: string): string {
    return crypto.createHash("sha256").update(`takeaway:${token}`).digest("hex");
  }

  private hashGroupOrderJoinCode(joinCode: string): string {
    return crypto.createHash("sha256").update(`group-order:join:${joinCode}`).digest("hex");
  }

  private hashGroupOrderParticipantToken(token: string): string {
    return crypto.createHash("sha256").update(`group-order:participant:${token}`).digest("hex");
  }

  private hashGroupOrderSubmitIdempotencyKey(idempotencyKey: string): string {
    return crypto.createHash("sha256").update(`group-order:submit:${idempotencyKey}`).digest("hex");
  }

  /**
   * Deterministic cart line id: the same participant + item + modifier set +
   * notes always maps to the same row, so re-adding a configuration collapses
   * into a quantity bump instead of creating duplicate lines.
   */
  private hashGroupOrderCartLine(
    participantId: string,
    menuItemId: string,
    selectedModifiers: Array<{ groupId: string; optionId: string }>,
    notes?: string,
    ingredientOverrides: Array<{ ingredientId: string; action: "add" | "remove" }> = [],
  ): string {
    const modifierKey = selectedModifiers
      .map((entry) => `${entry.groupId}:${entry.optionId}`)
      .sort()
      .join(",");
    // "Senza cipolla" is a different dish for the kitchen, so it must be a
    // different line instead of collapsing into the plain one.
    const overrideKey = ingredientOverrides
      .map((entry) => `${entry.ingredientId}:${entry.action}`)
      .sort()
      .join(",");
    const key = `${participantId}|${menuItemId}|${modifierKey}|${overrideKey}|${notes ?? ""}`;
    return `goc_${crypto.createHash("sha256").update(key).digest("hex").slice(0, 24)}`;
  }

  /** Dedupe + stable-order ingredient overrides so ids stay canonical. */
  private normalizeIngredientOverrides(
    overrides?: Array<{ ingredientId: string; action: "add" | "remove" }>,
  ): Array<{ ingredientId: string; action: "add" | "remove" }> {
    const seen = new Set<string>();
    const normalized: Array<{ ingredientId: string; action: "add" | "remove" }> = [];
    for (const entry of overrides ?? []) {
      const key = `${entry.ingredientId}:${entry.action}`;
      if (seen.has(key)) continue;
      seen.add(key);
      normalized.push({ ingredientId: entry.ingredientId, action: entry.action });
    }
    return normalized.sort((a, b) =>
      a.ingredientId === b.ingredientId
        ? a.action.localeCompare(b.action)
        : a.ingredientId.localeCompare(b.ingredientId),
    );
  }

  /** Dedupe + stable-order a modifier selection so ids/pricing stay canonical. */
  private normalizeGroupOrderModifiers(
    selectedModifiers?: Array<{ groupId: string; optionId: string }>,
  ): Array<{ groupId: string; optionId: string }> {
    const seen = new Set<string>();
    const normalized: Array<{ groupId: string; optionId: string }> = [];
    for (const entry of selectedModifiers ?? []) {
      const key = `${entry.groupId}:${entry.optionId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      normalized.push({ groupId: entry.groupId, optionId: entry.optionId });
    }
    return normalized.sort((a, b) =>
      a.groupId === b.groupId ? a.optionId.localeCompare(b.optionId) : a.groupId.localeCompare(b.groupId),
    );
  }

  async findGroupOrderParticipantByToken(
    sessionId: string,
    participantToken: string,
  ): Promise<{ id: string; tenantId: string } | null> {
    const sessionRows = await db
      .select({ id: groupOrderSessions.id, tenantId: groupOrderSessions.tenantId })
      .from(groupOrderSessions)
      .where(eq(groupOrderSessions.id, sessionId))
      .limit(1);
    const session = sessionRows[0];
    if (!session) return null;

    const participantRows = await db
      .select({ id: groupOrderParticipants.id, tenantId: groupOrderParticipants.tenantId })
      .from(groupOrderParticipants)
      .where(
        and(
          eq(groupOrderParticipants.tenantId, session.tenantId),
          eq(groupOrderParticipants.sessionId, sessionId),
          eq(groupOrderParticipants.participantTokenHash, this.hashGroupOrderParticipantToken(participantToken.trim())),
        ),
      )
      .limit(1);
    return participantRows[0] ?? null;
  }

  private async logTenantAudit(params: {
    tenantId: string;
    actor: string;
    event: string;
    payload?: Record<string, unknown>;
  }): Promise<void> {
    await db.insert(tenantAuditLogs).values({
      id: `tal_${crypto.randomUUID()}`,
      tenantId: params.tenantId,
      actor: params.actor,
      event: params.event,
      payload: JSON.stringify(params.payload ?? {}),
      createdAt: new Date(),
    });
  }

  private async getEnabledModulesRows(tenantId: string): Promise<ModuleKey[]> {
    const rows = await db
      .select({ moduleKey: tenantModules.moduleKey })
      .from(tenantModules)
      .where(and(eq(tenantModules.tenantId, tenantId), eq(tenantModules.enabled, 1)));

    return rows
      .map((row) => row.moduleKey)
      .filter((value): value is ModuleKey =>
        value === "kitchen" ||
        value === "course_rounds" ||
        value === "inventory" ||
        value === "customers" ||
        value === "analytics" ||
        value === "printing" ||
        value === "public_menu" ||
        value === "public_takeaway" ||
        value === "consumer_accounts" ||
        value === "loyalty_points" ||
        value === "self_order_qr" ||
        value === "reservations" ||
        value === "delivery" ||
        value === "purchasing_suppliers" ||
        value === "staff_shifts_timeclock" ||
        value === "fiscal_exports" ||
        value === "simple_catalog" ||
        value === "public_group_order",
      );
  }

  async assertSelfOrderPublicEnabled(tenantId: string): Promise<void> {
    const enabledModules = await this.getEnabledModulesRows(tenantId);
    if (!enabledModules.includes("self_order_qr") || !enabledModules.includes("public_menu")) {
      throw new Error("Self order module is disabled for this tenant");
    }
  }

  async assertPublicTakeawayEnabled(tenantId: string): Promise<void> {
    const enabledModules = await this.getEnabledModulesRows(tenantId);
    if (
      !enabledModules.includes("public_takeaway") ||
      !enabledModules.includes("public_menu") ||
      !enabledModules.includes("kitchen")
    ) {
      throw new Error("Public takeaway module is disabled for this tenant");
    }
  }

  async assertPublicGroupOrderEnabled(tenantId: string): Promise<void> {
    const enabledModules = await this.getEnabledModulesRows(tenantId);
    if (
      !enabledModules.includes("public_group_order") ||
      !enabledModules.includes("public_menu") ||
      !enabledModules.includes("kitchen")
    ) {
      throw new Error("Public group order module is disabled for this tenant");
    }
  }

  private async resolveSelfOrderStaffId(tenantId: string): Promise<string> {
    const staffRows = await db
      .select({ id: staff.id })
      .from(staff)
      .where(and(eq(staff.tenantId, tenantId), eq(staff.isActive, 1)))
      .limit(1);

    const staffId = staffRows[0]?.id;
    if (!staffId) {
      throw new Error("No active staff available for self order");
    }

    return staffId;
  }

  /**
   * Explicit station resolution for menu items: item.station_id, else the
   * category station, else the tenant default station. There is intentionally
   * no name/regex inference — the assignment is decided in Inventory.
   */
  private async resolveStationForMenuIds(menuIds: string[]): Promise<Map<string, string | null>> {
    if (menuIds.length === 0) {
      return new Map();
    }

    const tenantId = this.currentTenantId();

    const menuRows = await db
      .select({ id: menuItems.id, stationId: menuItems.stationId, categoryId: menuItems.categoryId })
      .from(menuItems)
      .where(and(eq(menuItems.tenantId, tenantId), inArray(menuItems.id, menuIds)));

    const categoryIds = [...new Set(menuRows.map((row) => row.categoryId).filter((value): value is string => Boolean(value)))];
    const categoryRows =
      categoryIds.length > 0
          ? await db
              .select({ id: categories.id, stationId: categories.stationId })
              .from(categories)
              .where(and(eq(categories.tenantId, tenantId), inArray(categories.id, categoryIds)))
        : [];
    const categoryStationById = new Map(categoryRows.map((row) => [row.id, row.stationId]));

    const defaultStation = await this.printStationsRepo.getDefaultStation();
    const defaultStationId = defaultStation?.id ?? null;

    const result = new Map<string, string | null>();
    for (const row of menuRows) {
      const categoryStationId = row.categoryId ? categoryStationById.get(row.categoryId) : null;
      result.set(row.id, row.stationId ?? categoryStationId ?? defaultStationId);
    }

    return result;
  }

  private async resolveWaiterName(tenantId: string, staffId: string): Promise<string | null> {
    if (!staffId) return null;
    const rows = await db
      .select({ name: staff.name })
      .from(staff)
      .where(and(eq(staff.tenantId, tenantId), eq(staff.id, staffId)))
      .limit(1);
    return rows[0]?.name ?? null;
  }

  /**
   * Combined station ticket. One job per receiving station prints the WHOLE
   * order: the receiving station's own items are 2xl, items belonging to the
   * other stations print at normal size. Header carries time, waiter and
   * order number; a summary block closes the ticket.
   */
  private buildStationTicketPayload(params: {
    order: Order;
    waiterName: string | null;
    station: PrintStation;
    items: Array<{ name: string; ticketName?: string | null; quantity: number; price: number; notes: string; modifiers: string[]; modifierOptionIds: string[]; overrides: string[]; stationId: string | null; round?: number | null }>;
    summary: Array<{ name: string; count: number }>;
    totalItems: number;
    settings: UiSettings;
    priceDeltaByOptionId: Map<string, number>;
    roundLabels?: string[];
    /** `stationNotes2x1` override: print item notes at GS 2x1 (casale). */
    notes2x1: boolean;
    /** `stationHideComandaLine` override: drop the `Comanda: <numero>` line (casale). */
    hideComandaLine: boolean;
    /** `stationTable2x1` override: print the table number at GS 2x1 (casale). */
    table2x1: boolean;
  }): string {
    const { order, waiterName, station, items, summary, totalItems, settings, priceDeltaByOptionId, roundLabels = [], notes2x1, hideComandaLine, table2x1 } = params;
    const showPrice = station.kind === "cashier";
    const ep = new EscPosBuilder();

    ep.init();
    // Pin the base font (Font A) so different printer models don't fall back
    // to their own default glyph set. Own-area items stay 2xl; other areas
    // print at the normal Font A size.
    ep.font("a");

    // The logo is intentionally NOT printed on station tickets: it renders
    // only on the cashier scontrino (buildCashierReceiptPayload).

    ep.align("center").doubleSize(true).bold(true);
    ep.line(station.name.toUpperCase());
    ep.doubleSize(false).bold(false);
    ep.align("left").line();

    const orderTypeLabel = order.orderType === "takeaway" ? "Take away" : order.orderType === "delivery" ? "Delivery" : order.orderType === "dine_in" ? "Dine-in" : order.orderType;
    const isDineIn = order.orderType === "dine_in";
    const refLabel = isDineIn ? "Tavolo" : "Cliente";
    const refValue = isDineIn ? order.table ?? "-" : order.customerName ?? "-";
    const orderTime = (() => {
      try {
        return formatRomeTime(new Date(order.timestamp));
      } catch {
        return "--:--";
      }
    })();
    ep.line(`Ordine: ${order.id.slice(0, 8)} | ${orderTypeLabel}`);
    if (table2x1 && isDineIn) {
      // Casale (`stationTable2x1`): the table number runs at GS 2x1 — double
      // width, SAME height — so the header stays one line tall while the
      // number is readable from across the kitchen. The label stays Font A.
      ep.text(`${refLabel}: `).charSize(2, 1).text(refValue).charSize(1, 1).line();
    } else {
      ep.line(`${refLabel}: ${refValue}`);
    }
    ep.line(`Orario: ${orderTime}`);
    if (waiterName) {
      ep.line(`Cameriere: ${waiterName}`);
    }
    // Casale (`stationHideComandaLine`): without a ticket number the line just
    // repeats the `Ordine:` hash, so the production comanda drops it. The
    // cashier station keeps it — that copy is the order's reference there.
    if (!(hideComandaLine && station.kind === "production")) {
      ep.line(`Comanda: ${order.ticketNumber ?? order.id.slice(0, 8)}`);
    }
    if (order.customerPhone) {
      ep.line(`Telefono: ${order.customerPhone}`);
    }
    if (order.scheduledFor) {
      const scheduledDate = new Date(order.scheduledFor);
      const time = formatRomeTime(scheduledDate);
      // Delivery/pickup time is the single most time-critical element for
      // asporto/delivery: print it at "GRANDE x2" (double width + height).
      const scheduleLabel = order.orderType === "takeaway" ? "Ritiro" : "Consegna";
      ep.doubleSize(true).line(`${scheduleLabel} ${time}`).doubleSize(false);
    }
    if (order.orderType === "takeaway" && order.paymentStatus === "paid") {
      ep.line("PAGATO");
    }
    ep.line();

    const hasRoundPresentation = !showPrice && items.some((item) => item.round !== undefined && item.round !== null);
    // Station tickets group the recipient station's own items first (2xl) and
    // the other stations' items after them (small). Rounds stay the primary
    // key when portate are in use, so each section header stays unique.
    const printItems = showPrice
      ? items
      : orderStationTicketItems(items, station.id, { groupByRound: hasRoundPresentation });

    let printedRound: number | null | undefined = undefined;
    for (const item of printItems) {
      if (hasRoundPresentation && item.round !== printedRound) {
        printedRound = item.round ?? null;
        const sectionLabel = item.round === null || item.round === undefined
          ? "SENZA PORTATA"
          : roundLabels[item.round] ?? `PORTATA ${item.round + 1}`;
        ep.bold(true).align("center").line(`--- ${sectionLabel} ---`).align("left").bold(false);
      }
      const label = `${item.quantity}x ${resolveStationItemName(item, station.kind)}`;
      if (showPrice) {
        const priceStr = `EUR ${(item.price * item.quantity).toFixed(2)}`;
        const pad = RECEIPT_WIDTH - label.length - priceStr.length;
        ep.line(`${label}${" ".repeat(Math.max(1, pad))}${priceStr}`);
      } else if (item.stationId === station.id) {
        // Receiving station items are printed 2xl (double width + height).
        ep.doubleSize(true).line(label).doubleSize(false);
      } else {
        // Items belonging to the other stations print at normal size.
        ep.line(label);
      }

      for (let i = 0; i < item.modifiers.length; i++) {
        const modName = item.modifiers[i];
        if (showPrice) {
          const optId = item.modifierOptionIds[i];
          const pd = priceDeltaByOptionId.get(optId) ?? 0;
          ep.line(pd > 0 ? `  ${modName} +EUR ${pd.toFixed(2)}` : `  ${modName}`);
        } else {
          // Sandwich customizations: 2x1 + bold so the kitchen can't miss them.
          ep.charSize(2, 1).bold(true).line(`  ${modName}`).bold(false).charSize(1, 1);
        }
      }
      for (const ovr of item.overrides) {
        // All sandwich modifications (additions AND removals): 2x1 + bold.
        ep.charSize(2, 1).bold(true).line(`  ${ovr}`).bold(false).charSize(1, 1);
      }
      if (item.notes) {
        if (notes2x1) {
          // Casale (`stationNotes2x1`): notes get the same double width the
          // customizations use, so they can't be skimmed over in the kitchen.
          ep.charSize(2, 1).line(`  * ${item.notes}`).charSize(1, 1);
        } else {
          ep.line(`  * ${item.notes}`);
        }
      }
      ep.line();
    }

    if (!showPrice && summary.length > 0) {
      const sep = "-".repeat(RECEIPT_WIDTH);
      ep.line(sep);
      ep.align("center").bold(true).line("RIEPILOGO").bold(false).align("left");
      for (const row of summary) {
        ep.line(`${padRight(row.name.toUpperCase(), 28)} ${String(row.count).padStart(4)}`);
      }
      ep.line(`${padRight("TOTALE", 28)} ${String(totalItems).padStart(4)}`);
      ep.line(sep);
    }

    if (showPrice) {
      const sep = "-".repeat(RECEIPT_WIDTH);
      ep.line(sep);
      const totalLabel = "TOTALE";
      const totalVal = `EUR ${order.total.toFixed(2)}`;
      const pad = RECEIPT_WIDTH - totalLabel.length - totalVal.length;
      ep.bold(true).line(`${totalLabel}${" ".repeat(Math.max(1, pad))}${totalVal}`).bold(false);
      ep.line();
      if (settings.printing.receiptFooter) {
        ep.align("center").line(settings.printing.receiptFooter);
      }
    }

    // Feed before a full cut so the last line and modifiers clear the platen.
    ep.feed(5);
    ep.cut();
    return ep.build();
  }

  /**
   * Enqueue della stampa DOPO il commit dell'ordine: non deve MAI far fallire
   * la risposta. Se l'enqueue lancia, l'ordine è già scritto e l'API risponde
   * 5xx → il middleware rilascia il lock di idempotenza → il retry del POS
   * creerebbe un SECONDO ordine. La stampa è un effetto collaterale: si logga
   * e si lascia la diagnostica all'operatore.
   */
  private async enqueuePrintJobsSafely(order: Order): Promise<void> {
    try {
      await this.createPrintJobsForOrder(order);
    } catch (error) {
      console.error("[print] enqueue failed after commit", {
        orderId: order.id,
        table: order.table,
        error: error instanceof Error ? error.message : error,
      });
    }
  }

  private async createPrintJobsForOrder(order: Order, opts: { force?: boolean } = {}): Promise<void> {
    const tenantId = this.currentTenantId();
    const settings = await this.getUiSettings();
    if (settings.printing.protocol !== "escpos") {
      return;
    }
    // `autoPrintKitchen` era un toggle senza effetto: la lettura non esisteva.
    // Ora spegne solo l'invio automatico dei ticket di produzione; il reinvio
    // manuale ("Reinvia in cucina") passa `force` e continua a funzionare.
    if (!opts.force && !settings.printing.autoPrintKitchen) {
      return;
    }

    const menuIds = [...new Set(order.items.map((item) => item.id))];

    const allIngredientIds = new Set<string>();
    for (const item of order.items) {
      for (const entry of item.ingredientOverrides ?? []) {
        allIngredientIds.add(entry.ingredientId);
      }
    }
    const ingredientRows =
      allIngredientIds.size > 0
        ? await db
            .select({ id: inventory.id, name: inventory.name })
            .from(inventory)
            .where(and(eq(inventory.tenantId, tenantId), inArray(inventory.id, [...allIngredientIds])))
        : [];
    const inventoryNameById = new Map(ingredientRows.map((row) => [row.id, row.name]));

    // Overrides can reference an inventory item, a prep item or a BoM (e.g.
    // "- Smash" / "- Cartoccio pronto"). Resolve all three so the ticket never
    // prints an opaque id such as `prep_…`.
    const overrideNameById = new Map<string, string>(inventoryNameById);
    if (allIngredientIds.size > 0) {
      const overrideIds = [...allIngredientIds];
      const [prepNameRows, bomNameRows] = await Promise.all([
        db
          .select({ id: prepItems.id, name: prepItems.name })
          .from(prepItems)
          .where(and(eq(prepItems.tenantId, tenantId), inArray(prepItems.id, overrideIds))),
        db
          .select({ id: bomItems.id, name: bomItems.name })
          .from(bomItems)
          .where(and(eq(bomItems.tenantId, tenantId), inArray(bomItems.id, overrideIds))),
      ]);
      for (const row of prepNameRows) overrideNameById.set(row.id, row.name);
      for (const row of bomNameRows) overrideNameById.set(row.id, row.name);
    }

    const allOptionIds = new Set<string>();
    for (const item of order.items) {
      for (const mod of item.selectedModifiers ?? []) {
        allOptionIds.add(mod.optionId);
      }
    }

    let optionNameByOptionId = new Map<string, string>();
    let priceDeltaByOptionId = new Map<string, number>();
    if (allOptionIds.size > 0) {
      const optionRows = await db
        .select({ id: menuModifierOptions.id, name: menuModifierOptions.name, priceDelta: menuModifierOptions.priceDelta, inventoryItemId: menuModifierOptions.inventoryItemId })
        .from(menuModifierOptions)
        .where(and(eq(menuModifierOptions.tenantId, tenantId), inArray(menuModifierOptions.id, [...allOptionIds])));
      for (const row of optionRows) {
        optionNameByOptionId.set(row.id, row.name);
        priceDeltaByOptionId.set(row.id, Number(row.priceDelta));
      }

      const poolOptionRows = await db
        .select({
          id: categoryModifierPoolOptions.id,
          name: categoryModifierPoolOptions.name,
          priceDelta: categoryModifierPoolOptions.priceDelta,
          inventoryItemId: categoryModifierPoolOptions.inventoryItemId,
          componentId: categoryModifierPoolOptions.componentId,
        })
        .from(categoryModifierPoolOptions)
        .where(and(eq(categoryModifierPoolOptions.tenantId, tenantId), inArray(categoryModifierPoolOptions.id, [...allOptionIds])));

      for (const row of poolOptionRows) {
        if (!priceDeltaByOptionId.has(row.id)) {
          priceDeltaByOptionId.set(row.id, Number(row.priceDelta));
        }
      }

      // Resolve the referenced inventory / prep / BoM names, then label the
      // options. Pool options without an explicit name used to print the raw
      // `cmpo_…` id (e.g. "Tanqueray" added from the Gin pool).
      const poolInventoryIds = [...new Set(poolOptionRows.map((row) => row.inventoryItemId).filter((value): value is string => Boolean(value)))];
      const poolComponentIds = [...new Set(poolOptionRows.map((row) => row.componentId).filter((value): value is string => Boolean(value)))];
      const poolInvNameRows = poolInventoryIds.length > 0
        ? await db
            .select({ id: inventory.id, name: inventory.name })
            .from(inventory)
            .where(and(eq(inventory.tenantId, tenantId), inArray(inventory.id, poolInventoryIds)))
        : [];
      const poolPrepNameRows = poolComponentIds.length > 0
        ? await db
            .select({ id: prepItems.id, name: prepItems.name })
            .from(prepItems)
            .where(and(eq(prepItems.tenantId, tenantId), inArray(prepItems.id, poolComponentIds)))
        : [];
      const poolBomNameRows = poolComponentIds.length > 0
        ? await db
            .select({ id: bomItems.id, name: bomItems.name })
            .from(bomItems)
            .where(and(eq(bomItems.tenantId, tenantId), inArray(bomItems.id, poolComponentIds)))
        : [];
      for (const row of poolInvNameRows) inventoryNameById.set(row.id, row.name);
      const poolComponentNameById = new Map<string, string>();
      for (const row of poolPrepNameRows) poolComponentNameById.set(row.id, row.name);
      for (const row of poolBomNameRows) poolComponentNameById.set(row.id, row.name);

      for (const row of poolOptionRows) {
        if (optionNameByOptionId.has(row.id)) continue;
        const resolvedName = row.name
          || (row.inventoryItemId ? inventoryNameById.get(row.inventoryItemId) : undefined)
          || (row.componentId ? poolComponentNameById.get(row.componentId) : undefined)
          || row.componentId
          || row.id;
        optionNameByOptionId.set(row.id, resolvedName);
      }
    }

    const roundsConfigRows = await db
      .select({ config: tenantModuleConfigs.config })
      .from(tenantModuleConfigs)
      .where(and(eq(tenantModuleConfigs.tenantId, tenantId), eq(tenantModuleConfigs.moduleKey, "course_rounds")))
      .limit(1);
    const enabledModules = await this.getEnabledModulesRows(tenantId);
    const roundsConfig = courseRoundsConfigSchema.parse(roundsConfigRows[0] ? JSON.parse(roundsConfigRows[0].config) : {});
    const roundsPresentationEnabled = order.orderType === "dine_in"
      && enabledModules.includes("course_rounds")
      && roundsConfig.enabled
      && order.items.some((item) => item.round !== undefined && item.round !== null);

    const stationByMenuId = await this.resolveStationForMenuIds(menuIds);
    const activeStations = await this.printStationsRepo.listActiveStations();
    const activeStationIds = new Set(activeStations.map((station) => station.id));
    const stationKindById = new Map(activeStations.map((station) => [station.id, station.kind]));
    const allowedFilter = settings.printing.activeStationIds;
    const isAllowed = (id: string) => activeStationIds.has(id) && (allowedFilter.length === 0 || allowedFilter.includes(id));
    // Reserved cashier station: receives receipts/pre-bills and the copies of
    // production tickets listed in `printing.cashierCopyStationIds`. Null when
    // the tenant has no active cashier station or it was excluded by the
    // "which zones print" filter — in that case no copy is produced.
    const cashierStation = activeStations.find(
      (station) => station.kind === "cashier" && isAllowed(station.id),
    ) ?? null;

    // Production reference ("contenitore") resolution for the RIEPILOGO tally.
    // Precedence: main modifier (lowest sort_order) > product > category.
    const activeReferences = await this.productionReferencesRepo.listActiveReferences();
    const refMenuRows = menuIds.length > 0
      ? await db
          .select({ id: menuItems.id, referenceId: menuItems.referenceId, categoryId: menuItems.categoryId, ticketName: menuItems.ticketName, isOpenPrice: menuItems.isOpenPrice })
          .from(menuItems)
          .where(and(eq(menuItems.tenantId, tenantId), inArray(menuItems.id, menuIds)))
      : [];
    const refMenuById = new Map(refMenuRows.map((row) => [row.id, row]));
    const refCategoryIds = [...new Set(refMenuRows.map((row) => row.categoryId).filter((value): value is string => Boolean(value)))];
    const refCategoryRows = refCategoryIds.length > 0
      ? await db
          .select({ id: categories.id, referenceId: categories.referenceId })
          .from(categories)
          .where(and(eq(categories.tenantId, tenantId), inArray(categories.id, refCategoryIds)))
      : [];
    const refCategoryById = new Map(refCategoryRows.map((row) => [row.id, row.referenceId]));

    const selectedOptionIds = [...new Set(order.items.flatMap((item) => (item.selectedModifiers ?? []).map((mod) => mod.optionId)))];
    const optionRefById = new Map<string, { referenceId: string; sortOrder: number }>();
    if (selectedOptionIds.length > 0) {
      const modOptionRefs = await db
        .select({ id: menuModifierOptions.id, referenceId: menuModifierOptions.referenceId, sortOrder: menuModifierOptions.sortOrder })
        .from(menuModifierOptions)
        .where(and(eq(menuModifierOptions.tenantId, tenantId), inArray(menuModifierOptions.id, selectedOptionIds)));
      for (const row of modOptionRefs) {
        if (row.referenceId) optionRefById.set(row.id, { referenceId: row.referenceId, sortOrder: row.sortOrder ?? 0 });
      }
      const poolOptionRefs = await db
        .select({ id: categoryModifierPoolOptions.id, referenceId: categoryModifierPoolOptions.referenceId, sortOrder: categoryModifierPoolOptions.sortOrder })
        .from(categoryModifierPoolOptions)
        .where(and(eq(categoryModifierPoolOptions.tenantId, tenantId), inArray(categoryModifierPoolOptions.id, selectedOptionIds)));
      for (const row of poolOptionRefs) {
        if (row.referenceId && !optionRefById.has(row.id)) optionRefById.set(row.id, { referenceId: row.referenceId, sortOrder: row.sortOrder ?? 0 });
      }
    }
    const richItems: Array<{
      name: string; quantity: number; price: number; notes: string;
      // Internal comanda name from `menu_items.ticket_name` (null = `name`).
      // Only production stations print it; the cashier ticket keeps `name`.
      ticketName: string | null;
      modifiers: string[]; modifierOptionIds: string[]; overrides: string[];
      stationId: string | null; referenceId: string | null; round?: number | null;
      skipKitchenPrint?: boolean;
    }> = [];
    const involvedStationIds = new Set<string>();

    for (const item of order.items) {
      const stationId = stationByMenuId.get(item.id) ?? null;

      const modStrings: string[] = [];
      const modOptionIds: string[] = [];
      for (const mod of item.selectedModifiers ?? []) {
        const oName = optionNameByOptionId.get(mod.optionId) ?? mod.optionId;
        modStrings.push(oName);
        modOptionIds.push(mod.optionId);
      }

      const ovrStrings: string[] = formatIngredientOverrides(item.ingredientOverrides ?? [], overrideNameById);

      const menuRef = refMenuById.get(item.id);
      const categoryRef = menuRef?.categoryId ? refCategoryById.get(menuRef.categoryId) : null;
      const modifierRefs = (item.selectedModifiers ?? [])
        .map((mod) => optionRefById.get(mod.optionId))
        .filter((candidate): candidate is { referenceId: string; sortOrder: number } => Boolean(candidate));
      const resolvedReferenceId = resolveItemReference({
        modifierRefs,
        itemRef: menuRef?.referenceId ?? null,
        categoryRef: categoryRef ?? null,
      });

      richItems.push({
        name: item.name,
        ticketName: menuRef?.ticketName ?? null,
        quantity: item.quantity,
        price: item.price,
        notes: item.notes ?? "",
        modifiers: modStrings,
        modifierOptionIds: modOptionIds,
        overrides: ovrStrings,
        stationId,
        referenceId: resolvedReferenceId,
        // An open-price line never prints on a production station: the price is
        // typed at the POS. Server-authoritative so a resend stays silent too.
        ...(item.skipKitchenPrint || menuRef?.isOpenPrice === 1 ? { skipKitchenPrint: true } : {}),
        ...(roundsPresentationEnabled ? { round: item.round ?? null } : {}),
      });

      // "Salta stampa cucina" is a spot, production-only exclusion: skip the
      // item from its station ticket (and don't let it pull a station in).
      const skippedForProduction =
        item.skipKitchenPrint === true &&
        stationId !== null &&
        stationKindById.get(stationId) === "production";

      if (stationId && isAllowed(stationId) && !skippedForProduction) {
        involvedStationIds.add(stationId);
      }
    }

    // One combined ticket per involved, active station: the whole order, with
    // the recipient station's own items emphasized (2xl).
    const recipientStations = activeStations.filter((station) => involvedStationIds.has(station.id));
    if (recipientStations.length === 0) {
      return;
    }

    // The RIEPILOGO is computed per station from the items actually printed on
    // that station's ticket, so with `ownItemsOnly` beverages never count as
    // containers on the kitchen comanda.
    const buildReferenceSummary = (stationItems: typeof richItems) => {
      const tally = buildReferenceTally(stationItems.map((item) => ({ referenceId: item.referenceId, quantity: item.quantity })));
      const summary = activeReferences
        .filter((reference) => tally.has(reference.id))
        .map((reference) => ({ name: reference.name, count: tally.get(reference.id) ?? 0 }));
      const total = summary.reduce((sum, row) => sum + row.count, 0);
      return { summary, total };
    };

    const waiterName = await this.resolveWaiterName(tenantId, order.staffId);

    const now = new Date();
    const jobs = recipientStations.flatMap((station) => {
      const selectedItems = selectStationTicketItems(
        richItems,
        station.id,
        station.kind === "production" && station.ownItemsOnly,
      );
      // Items flagged "Salta stampa cucina" are dropped from production
      // tickets only; the cashier station ticket still lists them.
      const stationItems = station.kind === "production"
        ? selectedItems.filter((item) => item.skipKitchenPrint !== true)
        : selectedItems;
      if (stationItems.length === 0) return [];
      const { summary: referenceSummary, total: totalItems } = buildReferenceSummary(stationItems);
      const payload = this.buildStationTicketPayload({
        order,
        waiterName,
        station,
        items: stationItems,
        summary: referenceSummary,
        totalItems,
        settings,
        priceDeltaByOptionId,
        roundLabels: roundsPresentationEnabled ? roundsConfig.labels : undefined,
        // `stationNotes2x1` (casale): item notes print at GS 2x1.
        notes2x1: hasTenantOverrideFor("stationNotes2x1"),
        // `stationHideComandaLine` (casale): production comanda drops the
        // `Comanda:` line. `stationTable2x1` (casale): table number at GS 2x1.
        hideComandaLine: hasTenantOverrideFor("stationHideComandaLine"),
        table2x1: hasTenantOverrideFor("stationTable2x1"),
      });
      const job = {
        id: `pj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        tenantId,
        orderId: order.id,
        area: station.id,
        protocol: settings.printing.protocol,
        status: "pending" as const,
        payload,
        error: null,
        createdAt: now,
        updatedAt: now,
        dispatchedAt: null,
      };

      // `cashierCopyStationIds`: enqueue the SAME production ticket on the
      // cashier station (bar tickets also reach the till). The copy keeps the
      // original station layout/name — only the routing area changes. It is
      // skipped when there is no active cashier station or the cashier itself
      // is the source.
      if (
        station.kind === "production"
        && settings.printing.cashierCopyStationIds.includes(station.id)
        && cashierStation
        && cashierStation.id !== station.id
      ) {
        return [
          job,
          {
            ...job,
            id: `pj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            area: cashierStation.id,
          },
        ];
      }
      return [job];
    });

    if (jobs.length === 0) return;

    await withTenantTx(async (tx) => {
      await tx.insert(printJobs).values(jobs);
    });
  }

  async getUiSettings(): Promise<UiSettings> {
    const tenantId = this.currentTenantId();
    const rows = await db
      .select()
      .from(appSettings)
      .where(and(eq(appSettings.tenantId, tenantId), eq(appSettings.key, this.settingsKey)))
      .limit(1);
    if (rows.length === 0) {
      return defaultUiSettings;
    }

    const row = rows[0];
    try {
      const raw = JSON.parse(row.value) as unknown;
      const parsed = uiSettingsSchema.safeParse(raw);
      if (parsed.success) {
        return parsed.data;
      }

      console.error("[settings] uiSettingsSchema parse failed, merging defaults", {
        tenantId,
        key: this.settingsKey,
        error: parsed.error.flatten(),
      });

      return this.mergeUiSettingsWithDefaults(raw);
    } catch (error) {
      console.error("[settings] Failed to parse settings JSON, falling back to defaults", {
        tenantId,
        key: this.settingsKey,
        error: error instanceof Error ? error.message : String(error),
      });
      return defaultUiSettings;
    }
  }

  async getBootstrapData(enabledModules: string[], role?: string): Promise<{
    data: AppData;
    staff: Staff[];
    uiSettings: UiSettings;
    staffAdmin: StaffAdmin[];
    payments: PaymentsListResponse;
    printJobs: PrintJob[];
    inventoryItems: Ingredient[];
    bomItems: BomItem[];
    prepItems: PrepItem[];
    menuItemsAdmin: MenuItemAdmin[];
    categories: Category[];
    customers: Customer[];
    orderHistory: Order[];
    customerAnalytics: CustomerAnalytics | null;
  }> {
    const tenantId = this.currentTenantId();
    const inventoryEnabled = enabledModules.includes('inventory');
    const simpleCatalogOnly = enabledModules.includes('simple_catalog') && !inventoryEnabled;
    const kitchenEnabled = enabledModules.includes('kitchen');
    const analyticsEnabled = enabledModules.includes('analytics');
    const printingEnabled = enabledModules.includes('printing');
    const customersEnabled = enabledModules.includes('customers');

    // C4 — bootstrap per-dominio: carichiamo SOLO i domini accessibili al ruolo
    // (allineato a route-guards.ts). Un cameriere non scarica payments, analytics,
    // orderHistory o inventory admin che non può aprire; i domini admin si caricano
    // lazy alla prima apertura della view tramite le refresh* dello store.
    const isAdmin = role === "admin";
    const isChef = role === "chef";
    const isWaiter = role === "waiter";
    // Se il ruolo non è risolvibile, mantieni il comportamento precedente (tutto).
    const isAdminOrUnresolved = isAdmin || role === undefined;
    const canViewInventory = isAdmin || isChef;
    const canViewCustomers = isAdmin || isWaiter;

    // Parallel fetch all data in a single round-trip
    const [
      data,
      staff,
      uiSettings,
      staffAdmin,
      payments,
      printJobs,
      inventoryItems,
      bomItems,
      prepItems,
      categories,
      customers,
      orderHistory,
      customerAnalytics,
    ] = await Promise.all([
      kitchenEnabled ? this.getPublicData() : Promise.resolve({ staff: [], tables: [], inventory: [], bomItems: [], menu: [], orders: [], categories: [], categoryModifierPools: [] } as AppData),
      this.staffRepo.listStaffPublic(),
      this.getUiSettings(),
      isAdminOrUnresolved && kitchenEnabled ? this.staffRepo.listStaffAdmin() : Promise.resolve([]),
      isAdminOrUnresolved && analyticsEnabled ? this.paymentsRepo.listPayments({ limit: 200 }) : Promise.resolve([]),
      isAdminOrUnresolved && printingEnabled ? this.printJobsRepo.listPrintJobs({ limit: 100 }) : Promise.resolve([]),
      canViewInventory && inventoryEnabled ? this.inventoryRepo.listInventoryItems() : Promise.resolve([]),
      canViewInventory && inventoryEnabled ? this.inventoryRepo.listBomItems() : Promise.resolve([]),
      canViewInventory && inventoryEnabled ? this.inventoryRepo.listPrepItems() : Promise.resolve([]),
      canViewInventory && (inventoryEnabled || simpleCatalogOnly)
        ? this.inventoryRepo.listCategories()
        : Promise.resolve([]),
      canViewCustomers && customersEnabled ? this.customerRepo.listCustomers({ limit: 100 }) : Promise.resolve([]),
      isAdminOrUnresolved && analyticsEnabled ? this.listOrderHistory({ limit: 200 }) : Promise.resolve([]),
      isAdminOrUnresolved && analyticsEnabled ? this.customerRepo.getCustomerAnalytics({}) : Promise.resolve(null),
    ]);

    const menuItemsAdmin = canViewInventory && (inventoryEnabled || simpleCatalogOnly)
      ? await this.inventoryRepo.listMenuItemsAdmin()
      : [];

    return {
      data,
      staff,
      uiSettings,
      staffAdmin,
      payments,
      printJobs,
      inventoryItems,
      bomItems,
      prepItems,
      menuItemsAdmin,
      categories,
      customers,
      orderHistory,
      customerAnalytics,
    };
  }

  async updateUiSettings(payload: UpdateUiSettingsRequest): Promise<UiSettings> {
    const parsed = updateUiSettingsRequestSchema.parse(payload);
    const tenantId = this.currentTenantId();
    const raw = await this.getRawUiSettingsJson();
    const existing = raw?.value ? this.mergeUiSettingsWithDefaults(raw.value) : null;
    const themeChanged =
      !existing || JSON.stringify(existing.theme) !== JSON.stringify(parsed.theme);
    if (themeChanged) {
      this.validateThemeContrast(parsed);
    }
    await this.normalizePrintingSettings(parsed);

    await db
      .insert(appSettings)
      .values({
        key: this.settingsKey,
        tenantId,
        value: JSON.stringify(parsed),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [appSettings.tenantId, appSettings.key],
        set: {
          tenantId,
          value: JSON.stringify(parsed),
          updatedAt: new Date(),
        },
      });

    return parsed;
  }

  async updatePrintingSettings(payload: { printing: Partial<UiSettings["printing"]> }): Promise<UiSettings> {
    const tenantId = this.currentTenantId();
    const raw = await this.getRawUiSettingsJson();

    const base = raw?.value ? this.mergeUiSettingsWithDefaults(raw.value) : defaultUiSettings;
    const next: UiSettings = uiSettingsSchema.parse({
      ...base,
      printing: {
        ...base.printing,
        ...(payload.printing ?? {}),
      },
    });

    await this.normalizePrintingSettings(next);

    await db
      .insert(appSettings)
      .values({
        key: this.settingsKey,
        tenantId,
        value: JSON.stringify(next),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [appSettings.tenantId, appSettings.key],
        set: {
          tenantId,
          value: JSON.stringify(next),
          updatedAt: new Date(),
        },
      });

    return next;
  }

  private explodeBomRequirements(params: {
    bomId: string;
    multiplier: number;
    bomById: Map<string, BomRow>;
    componentsByBomId: Map<string, BomComponentRow[]>;
    visited?: Set<string>;
  }): { ingredients: Map<string, number>; preps: Map<string, number> } {
    const { bomId, multiplier, bomById, componentsByBomId } = params;
    const visited = params.visited ?? new Set<string>();

    if (visited.has(bomId)) {
      const bomName = bomById.get(bomId)?.name ?? bomId;
      throw new Error(`BoM recursion cycle detected at "${bomName}" (${bomId})`);
    }

    const bom = bomById.get(bomId);
    if (!bom) {
      throw new Error(`BoM item ${bomId} not found`);
    }

    if (bom.isActive !== 1) {
      throw new Error(`BoM "${bom.name}" (${bomId}) is not active`);
    }

    const yieldQty = toNumeric(bom.yieldQuantity);
    if (yieldQty <= 0) {
      throw new Error(`Invalid BoM yield for ${bomId}`);
    }

    const normalizedMultiplier = multiplier / yieldQty;
    const components = componentsByBomId.get(bomId) ?? [];
    const ingredients = new Map<string, number>();
    const preps = new Map<string, number>();

    const nextVisited = new Set(visited);
    nextVisited.add(bomId);

    for (const component of components) {
      const qty = toNumeric(component.quantity) * normalizedMultiplier;

      if (component.componentType === "ingredient") {
        ingredients.set(component.componentId, (ingredients.get(component.componentId) ?? 0) + qty);
      } else if (component.componentType === "bom") {
        const nested = this.explodeBomRequirements({
          bomId: component.componentId,
          multiplier: qty,
          bomById,
          componentsByBomId,
          visited: nextVisited,
        });

        for (const [ingredientId, nestedQty] of nested.ingredients) {
          ingredients.set(ingredientId, (ingredients.get(ingredientId) ?? 0) + nestedQty);
        }
        for (const [prepId, nestedQty] of nested.preps) {
          preps.set(prepId, (preps.get(prepId) ?? 0) + nestedQty);
        }
      } else if (component.componentType === "prep") {
        preps.set(component.componentId, (preps.get(component.componentId) ?? 0) + qty);
      }
    }

    return { ingredients, preps };
  }

  /**
   * Display-only recipe expansion. A `prep` component materialized from a BoM
   * (`sourceType === "bom"`) is exploded into its leaf ingredients so the POS
   * "Togli" modal and the public menu expose the removable ingredients instead
   * of the opaque prep name (e.g. "Cartoccio pronto" → Prosciutto + Mozzarella).
   * The stock pipeline is unaffected: it consumes the prep through
   * `canonicalMenuComponents`. Falls back to the prep entry when the BoM is
   * missing/inactive/cyclic so the read path can never fail on display.
   */
  private expandPrepBomForDisplay(params: {
    componentType: string;
    componentId: string;
    quantity: number;
    fallbackName: string;
    fallbackUnit: string;
    prepSourceById: Map<string, { sourceType: string; sourceId: string }>;
    bomById: Map<string, BomRow>;
    componentsByBomId: Map<string, BomComponentRow[]>;
    ingredientNameById: Map<string, string>;
    ingredientUnitById: Map<string, string>;
  }): Array<{ componentType: "ingredient" | "bom" | "prep"; componentId: string; componentName: string; quantity: number; unit: string }> {
    if (params.componentType === "prep") {
      const source = params.prepSourceById.get(params.componentId);
      if (source?.sourceType === "bom") {
        try {
          const exploded = this.explodeBomRequirements({
            bomId: source.sourceId,
            multiplier: params.quantity,
            bomById: params.bomById,
            componentsByBomId: params.componentsByBomId,
          });
          const entries = [...exploded.ingredients.entries()].map(([ingredientId, qty]) => ({
            componentType: "ingredient" as const,
            componentId: ingredientId,
            componentName: params.ingredientNameById.get(ingredientId) ?? ingredientId,
            quantity: qty,
            unit: params.ingredientUnitById.get(ingredientId) ?? "",
          }));
          if (entries.length > 0) return entries;
        } catch {
          // Defensive: display must never fail on a broken/cyclic BoM.
        }
      }
    }
    return [{
      componentType: params.componentType as "ingredient" | "bom" | "prep",
      componentId: params.componentId,
      componentName: params.fallbackName,
      quantity: params.quantity,
      unit: params.fallbackUnit,
    }];
  }

  private async mapBomItems(executor: typeof db = db): Promise<BomItem[]> {
    const tenantId = getTenantIdOrDefault();
    const [bomRows, componentRows] = await Promise.all([
      executor.select().from(bomItems).where(eq(bomItems.tenantId, tenantId)),
      executor.select().from(bomComponents).where(eq(bomComponents.tenantId, tenantId)),
    ]);

    const componentsByBomId = new Map<string, typeof componentRows>();
    for (const component of componentRows) {
      const existing = componentsByBomId.get(component.bomId) ?? [];
      existing.push(component);
      componentsByBomId.set(component.bomId, existing);
    }

    return bomRows.map((row) =>
      bomItemSchema.parse({
        id: row.id,
        name: row.name,
        outputUnit: row.outputUnit,
        yieldQuantity: Number(row.yieldQuantity),
        isActive: row.isActive === 1,
        categoryId: row.categoryId ?? undefined,
        components: (componentsByBomId.get(row.id) ?? []).map((component) => ({
          id: String(component.id),
          componentType: component.componentType,
          componentId: component.componentId,
          quantity: Number(component.quantity),
          unit: component.unit,
        })),
      }),
    );
  }

  private mapInventoryRows(rows: { id: string; name: string; quantity: unknown; unit: string; minThreshold: unknown; categoryId: string | null; unitCost: unknown; salePrice: string | null; isActive: number; isStockTracked?: number; supplierName?: string | null; brandName?: string | null; sku?: string | null }[]): Ingredient[] {
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      sku: row.sku ?? null,
      quantity: Number(row.quantity),
      unit: row.unit,
      minThreshold: Number(row.minThreshold),
      categoryId: row.categoryId ?? undefined,
      unitCost: Number(row.unitCost ?? 0),
      salePrice: row.salePrice != null ? Number(row.salePrice) : null,
      isActive: row.isActive === 1,
      isStockTracked: row.isStockTracked == null || row.isStockTracked === 1,
      supplierName: row.supplierName ?? null,
      brandName: row.brandName ?? null,
    }));
  }

  private mapCategoryRow(row: typeof categories.$inferSelect): Category {
    return {
      id: row.id,
      name: row.name,
      scope: categoryScopeSchema.parse(row.scope),
      isActive: row.isActive === 1,
      sortOrder: row.sortOrder,
      stationId: row.stationId,
      referenceId: row.referenceId,
      printAreas: parsePrintAreas(row.printAreas),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }


  async getPublicData(): Promise<AppData> {
    const tenantId = getTenantIdOrDefault();
    // JOLLY (a POS-only line whose price is composed by the selections) is a
    // per-tenant capability: tenants that never opted into it never receive the
    // flag, so the POS keeps treating that product as an ordinary one.
    const jollyEnabled = hasTenantOverrideFor("jolly");
    // Open-price lines (waiter types the price by hand) are a per-tenant
    // capability too: tenants without it never receive the flag, so the POS
    // keeps treating that product as an ordinary one.
    const openPriceEnabled = hasTenantOverrideFor("openPrice");
    // Same story for the ×2 (MAXI) modifier multiplier: without the override
    // every option resolves to plain additive pricing, exactly like legacy.
    const multiplierEnabled = hasTenantOverrideFor("modifierMultiplier");
    const [staffRows, tableRows, inventoryRows, menuRows, canonicalMenuComponents, prepRows, orderRows, orderItemRows, mappedBomItems, modifierGroupRows, modifierOptionRows, modifierOptionOverrideRows, catPoolRows, catPoolOptionRows, catPoolCategoryRows, categoryRows, deliveryOrderRows] =
      // Run the whole read set on ONE pooled connection inside a transaction
      // with a single transaction-local RLS set_config. Previously each of the
      // ~20 standalone queries paid connect + set_config + query + clear (4
      // round trips), and the Promise.all needed ~20 concurrent pool
      // connections while the pool max is 10, so bursts queued under load.
      await withTenantTx(async (executor) => Promise.all([
        executor.select().from(staff).where(eq(staff.tenantId, tenantId)),
        // Soft-deleted tables never reach the POS map / management view.
        executor.select().from(tables).where(and(eq(tables.tenantId, tenantId), eq(tables.isActive, 1))),
        executor.select().from(inventory).where(eq(inventory.tenantId, tenantId)),
        executor.select().from(menuItems).where(eq(menuItems.tenantId, tenantId)),
        executor.select().from(menuItemComponents).where(eq(menuItemComponents.tenantId, tenantId)),
        executor.select().from(prepItems).where(eq(prepItems.tenantId, tenantId)),
        // Draft group orders (pending/rejected approval) never reach the
        // POS/kitchen map: they only exist in the review queue until approved.
        executor.select().from(orders).where(and(
          eq(orders.tenantId, tenantId),
          ne(orders.status, "paid"),
          ne(orders.status, "cancelled"),
          ne(orders.approvalStatus, "pending_approval"),
          ne(orders.approvalStatus, "rejected"),
        )),
        // Solo item degli ordini aperti (specchia il filtro su orders): gli item
        // degli ordini paid/cancelled non servono mai a getPublicData e, senza
        // questo filtro, si scaricavano TUTTI gli item storici del tenant.
        executor.select({
          id: orderItems.id,
          orderId: orderItems.orderId,
          menuItemId: orderItems.menuItemId,
          name: orderItems.name,
          price: orderItems.price,
          quantity: orderItems.quantity,
          ingredientOverrides: orderItems.ingredientOverrides,
          selectedModifiers: orderItems.selectedModifiers,
          round: orderItems.round,
        })
          .from(orderItems)
          .where(and(
            eq(orderItems.tenantId, tenantId),
            inArray(
              orderItems.orderId,
              executor.select({ id: orders.id }).from(orders).where(and(
                eq(orders.tenantId, tenantId),
                ne(orders.status, "paid"),
                ne(orders.status, "cancelled"),
                ne(orders.approvalStatus, "pending_approval"),
                ne(orders.approvalStatus, "rejected"),
              )),
            ),
          )),
        this.mapBomItems(executor),
        executor.select().from(menuModifierGroups).where(eq(menuModifierGroups.tenantId, tenantId)),
        executor.select().from(menuModifierOptions).where(eq(menuModifierOptions.tenantId, tenantId)),
        executor.select().from(menuModifierOptionOverrides).where(eq(menuModifierOptionOverrides.tenantId, tenantId)),
        executor.select().from(categoryModifierPools).where(eq(categoryModifierPools.tenantId, tenantId)),
        executor.select().from(categoryModifierPoolOptions).where(eq(categoryModifierPoolOptions.tenantId, tenantId)),
        executor.select().from(categoryModifierPoolCategories).where(eq(categoryModifierPoolCategories.tenantId, tenantId)),
        // Category order is tenant-owned (`categories.sortOrder`, edited in
        // Magazzino → Categorie): the POS pill row follows it, name breaks ties.
        executor.select().from(categories).where(eq(categories.tenantId, tenantId)).orderBy(categories.sortOrder, categories.name),
        executor.select({ orderId: deliveryOrders.orderId, eta: deliveryOrders.eta }).from(deliveryOrders).where(eq(deliveryOrders.tenantId, tenantId)),
      ]));

    const publicStaff: Staff[] = staffRows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      name: row.name,
      role: row.role as Staff["role"],
    }));

    const mappedTables: Table[] = tableRows
      .map((row) => ({
        id: row.id,
        number: row.number,
        status: row.status as Table["status"],
        currentOrderId: row.currentOrderId ?? undefined,
        zone: row.zone ?? undefined,
        isVirtual: row.isVirtual === 1,
      }))
      .sort((a, b) => {
        const aNum = Number(a.number);
        const bNum = Number(b.number);
        const aIsNum = Number.isFinite(aNum);
        const bIsNum = Number.isFinite(bNum);

        if (aIsNum && bIsNum) {
          return aNum - bNum;
        }

        return a.number.localeCompare(b.number, "it", { numeric: true, sensitivity: "base" });
      });

    const mappedInventory = this.mapInventoryRows(inventoryRows);

    const ingredientNameById = new Map(inventoryRows.map((row) => [row.id, row.name]));
    const ingredientUnitById = new Map(inventoryRows.map((row) => [row.id, row.unit]));
    const prepNameById = new Map(prepRows.map((row) => [row.id, row.name]));
    const prepUnitById = new Map(prepRows.map((row) => [row.id, row.outputUnit]));
    const bomNameById = new Map(mappedBomItems.map((item) => [item.id, item.name]));
    const bomById = new Map<string, BomRow>(
      mappedBomItems.map((item) => [item.id, {
        id: item.id,
        tenantId,
        name: item.name,
        outputUnit: item.outputUnit,
        yieldQuantity: String(item.yieldQuantity),
        categoryId: item.categoryId ?? null,
        isActive: item.isActive ? 1 : 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as BomRow]),
    );
    const componentsByBomId = new Map<string, BomComponentRow[]>(
      mappedBomItems.map((item) => [item.id, item.components.map((component) => ({
        id: Number(component.id),
        tenantId,
        bomId: item.id,
        componentType: component.componentType,
        componentId: component.componentId,
        quantity: String(component.quantity),
        unit: component.unit,
        createdAt: new Date(),
      } as BomComponentRow))]),
    );
    const prepSourceById = new Map(prepRows.map((row) => [row.id, { sourceType: row.sourceType, sourceId: row.sourceId }]));

    const recipeByMenuId = new Map<string, Array<{ componentType: "ingredient" | "bom" | "prep"; componentId: string; componentName: string; quantity: number; unit: string }>>();
    for (const component of canonicalMenuComponents) {
      const existing = recipeByMenuId.get(component.menuItemId) ?? [];
      const name = component.componentType === "ingredient"
        ? ingredientNameById.get(component.componentId) ?? component.componentId
        : component.componentType === "prep"
          ? prepNameById.get(component.componentId) ?? component.componentId
          : bomNameById.get(component.componentId) ?? component.componentId;
      // Prefer the inventory unit, but fall back to the unit recorded on the
      // recipe edge: `simple_catalog` compositions reference free-text names
      // (no inventory row) and must never serialise an empty unit (the shared
      // contract requires min 1 char).
      const unit = component.componentType === "ingredient"
        ? component.unit || ingredientUnitById.get(component.componentId) || ""
        : component.componentType === "prep"
          ? prepUnitById.get(component.componentId) ?? ""
          : mappedBomItems.find((item) => item.id === component.componentId)?.outputUnit ?? "";
      existing.push(...this.expandPrepBomForDisplay({
        componentType: component.componentType,
        componentId: component.componentId,
        quantity: toNumeric(component.quantity),
        fallbackName: name,
        fallbackUnit: unit,
        prepSourceById,
        bomById,
        componentsByBomId,
        ingredientNameById,
        ingredientUnitById,
      }));
      recipeByMenuId.set(component.menuItemId, existing);
    }

    // `ingredients` mirrors the (possibly exploded) ingredient recipe entries.
    const ingredientsByMenuId = new Map<string, string[]>();
    for (const [menuItemId, entries] of recipeByMenuId) {
      const ids: string[] = [];
      for (const entry of entries) {
        if (entry.componentType !== "ingredient") continue;
        if (!ids.includes(entry.componentId)) ids.push(entry.componentId);
      }
      ingredientsByMenuId.set(menuItemId, ids);
    }

    const overridesByOptionId = new Map<string, Array<{ ingredientId: string; action: "add" | "remove" | "replace" }>>();
    for (const override of modifierOptionOverrideRows) {
      const existing = overridesByOptionId.get(override.optionId) ?? [];
      existing.push({ ingredientId: override.ingredientId, action: override.action as "add" | "remove" | "replace" });
      overridesByOptionId.set(override.optionId, existing);
    }

    const optionsByGroupId = new Map<string, Array<{ id: string; name: string; inventoryItemId?: string; componentType: "ingredient" | "prep" | "bom"; componentId?: string; quantity: number; unit: "mg" | "g" | "kg" | "ml" | "L" | "pz"; priceDelta: number; priceMultiplier?: number | null; isDefault: boolean; isActive: boolean; sortOrder: number; ingredientOverrides: Array<{ ingredientId: string; action: "add" | "remove" | "replace" }> }>>();
    for (const opt of modifierOptionRows) {
      const existing = optionsByGroupId.get(opt.groupId) ?? [];
      existing.push({
        id: opt.id,
        name: opt.name,
        inventoryItemId: opt.inventoryItemId ?? undefined,
        componentType: (opt.componentType as "ingredient" | "prep" | "bom") ?? "ingredient",
        componentId: opt.componentId ?? undefined,
        quantity: Number(opt.quantity ?? 1),
        unit: (opt.unit as "mg" | "g" | "kg" | "ml" | "L" | "pz") ?? "pz",
        priceDelta: Number(opt.priceDelta),
        priceMultiplier: multiplierEnabled && opt.priceMultiplier != null ? Number(opt.priceMultiplier) : null,
        isDefault: Boolean(opt.isDefault),
        isActive: Boolean(opt.isActive),
        sortOrder: opt.sortOrder ?? 0,
        ingredientOverrides: overridesByOptionId.get(opt.id) ?? [],
      });
      optionsByGroupId.set(opt.groupId, existing);
    }

    const modifierGroupsByMenuId = new Map<string, Array<{ id: string; name: string; required: boolean; minSelections: number; maxSelections: number; multiSelectPriceMode: "max" | "sum" | "none"; sortOrder: number; options: Array<{ id: string; name: string; inventoryItemId?: string; componentType: "ingredient" | "prep" | "bom"; componentId?: string; quantity: number; unit: "mg" | "g" | "kg" | "ml" | "L" | "pz"; priceDelta: number; isDefault: boolean; isActive: boolean; sortOrder: number; ingredientOverrides: Array<{ ingredientId: string; action: "add" | "remove" | "replace" }> }> }>>();
    for (const group of modifierGroupRows) {
      const existing = modifierGroupsByMenuId.get(group.menuItemId) ?? [];
      existing.push({
        id: group.id,
        name: group.name,
        required: Boolean(group.required),
        minSelections: group.minSelections,
        maxSelections: group.maxSelections,
        multiSelectPriceMode: (group.multiSelectPriceMode as "max" | "sum" | "none") ?? "max",
        sortOrder: group.sortOrder ?? 0,
        options: optionsByGroupId.get(group.id) ?? [],
      });
      modifierGroupsByMenuId.set(group.menuItemId, existing);
    }
    // Respect the per-group sort order. Array.sort is stable, so groups that
    // share a sort order keep their previous relative order.
    for (const groups of modifierGroupsByMenuId.values()) {
      groups.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    }

    const inventoryNameById = new Map(inventoryRows.map((row) => [row.id, row.name]));

    const catPoolOptionsByPoolId = new Map<string, Array<{ id: string; name: string; componentType: "ingredient" | "prep" | "bom"; componentId?: string; quantity: number; unit: string; priceDelta: number; priceMultiplier?: number | null; isDefault: boolean; isActive: boolean; ingredientOverrides: Array<{ ingredientId: string; action: "add" | "remove" | "replace" }> }>>();
    for (const opt of catPoolOptionRows) {
      const existing = catPoolOptionsByPoolId.get(opt.poolId) ?? [];
      const optionName = opt.name
        ?? (opt.inventoryItemId ? inventoryNameById.get(opt.inventoryItemId) : undefined)
        ?? (opt.componentId ? prepNameById.get(opt.componentId) ?? bomNameById.get(opt.componentId) : undefined)
        ?? opt.componentId
        ?? opt.inventoryItemId
        ?? '';
      existing.push({
        id: opt.id,
        name: optionName,
        componentType: (opt.componentType as "ingredient" | "prep" | "bom") ?? "ingredient",
        componentId: opt.componentId ?? opt.inventoryItemId ?? undefined,
        quantity: Number(opt.quantity ?? 1),
        unit: opt.unit ?? "pz",
        priceDelta: Number(opt.priceDelta),
        priceMultiplier: multiplierEnabled && opt.priceMultiplier != null ? Number(opt.priceMultiplier) : null,
        isDefault: false,
        isActive: opt.isActive !== 0,
        ingredientOverrides: opt.inventoryItemId ? [{ ingredientId: opt.inventoryItemId, action: "add" as const }] : [],
      });
      catPoolOptionsByPoolId.set(opt.poolId, existing);
    }

    const catPoolCategoriesByPoolId = new Map<string, string[]>();
    for (const cat of catPoolCategoryRows) {
      const existing = catPoolCategoriesByPoolId.get(cat.poolId) ?? [];
      existing.push(cat.categoryId);
      catPoolCategoriesByPoolId.set(cat.poolId, existing);
    }

    const catPoolGroupsByCategoryId = new Map<string, Array<{ id: string; name: string; required: boolean; minSelections: number; maxSelections: number; options: Array<{ id: string; name: string; componentType: "ingredient" | "prep" | "bom"; componentId?: string; priceDelta: number; isDefault: boolean; isActive: boolean; ingredientOverrides: Array<{ ingredientId: string; action: "add" | "remove" | "replace" }> }> }>>();
    for (const pool of catPoolRows) {
      const poolCategoryIds = catPoolCategoriesByPoolId.get(pool.id) ?? (pool.categoryId ? [pool.categoryId] : []);
      const poolGroup = {
        id: pool.id,
        name: pool.name,
        required: false,
        minSelections: 0,
        maxSelections: 99,
        options: catPoolOptionsByPoolId.get(pool.id) ?? [],
      };
      for (const catId of poolCategoryIds) {
        const existing = catPoolGroupsByCategoryId.get(catId) ?? [];
        existing.push(poolGroup);
        catPoolGroupsByCategoryId.set(catId, existing);
      }
    }

    const mappedMenu: MenuItem[] = menuRows
      .map((row) => {
        const categoryPoolModifiers = row.categoryId ? (catPoolGroupsByCategoryId.get(row.categoryId) ?? []) : [];
        return {
          id: row.id,
          name: row.name,
          price: Number(row.price),
          category: row.category,
          categoryId: row.categoryId ?? undefined,
          stationId: row.stationId,
          referenceId: row.referenceId,
          printAreas: parsePrintAreas(row.printAreas),
          isJolly: jollyEnabled && row.isJolly === 1,
          isOpenPrice: openPriceEnabled && row.isOpenPrice === 1,
          ingredients: ingredientsByMenuId.get(row.id) ?? [],
          recipe: recipeByMenuId.get(row.id) ?? [],
          modifiers: [],
          modifierGroups: modifierGroupsByMenuId.get(row.id) ?? [],
        };
      })
      .filter((item) => {
        const row = menuRows.find((menu) => menu.id === item.id);
        return row?.isActive === 1;
      });

    const itemsByOrderId = new Map<string, Order["items"]>();
    for (const item of orderItemRows) {
      const existing = itemsByOrderId.get(item.orderId) ?? [];
      existing.push({
        id: item.menuItemId,
        orderItemId: item.id,
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity,
        ingredientOverrides: parseIngredientOverrides(item.ingredientOverrides),
        selectedModifiers: parseSelectedModifiers(item.selectedModifiers),
        round: item.round ?? undefined,
      });
      itemsByOrderId.set(item.orderId, existing);
    }

    const deliveryEtaByOrderId = new Map<string, Date>();
    for (const row of deliveryOrderRows) {
      if (row.eta) deliveryEtaByOrderId.set(row.orderId, row.eta);
    }

    const mappedOrders: Order[] = orderRows.map((row) => {
      const pickupEta = row.pickupEta;
      const deliveryEta = deliveryEtaByOrderId.get(row.id);
      const scheduledFor = (pickupEta ?? deliveryEta)?.toISOString();

      return orderSchema.parse({
        id: row.id,
        orderType: orderTypeSchema.parse(row.orderType as OrderType),
        table: row.tableNumber ?? undefined,
        ticketNumber: row.ticketNumber ?? undefined,
        customerName: row.customerName ?? undefined,
        customerId: row.customerId ?? undefined,
        customerPhone: row.customerPhone ?? undefined,
        scheduledFor,
        items: itemsByOrderId.get(row.id) ?? [],
        total: Number(row.total),
        status: row.status,
        timestamp: row.timestamp.toISOString(),
        staffId: row.staffId,
        paymentStatus: row.paymentStatus,
        paymentProvider: row.paymentProvider ?? undefined,
        paymentReference: row.paymentReference ?? undefined,
        paidAt: row.paidAt?.toISOString(),
      });
    });

    const mappedCategories: Category[] = categoryRows.map((row) => this.mapCategoryRow(row));

    const categoryModifierPoolsResult: CategoryModifierPool[] = [];
    const catPoolOptionsByPoolIdForResponse = new Map<string, CategoryModifierPool["options"]>();
    for (const opt of catPoolOptionRows) {
      const existing = catPoolOptionsByPoolIdForResponse.get(opt.poolId) ?? [];
      existing.push({
        id: opt.id,
        name: opt.name
          ?? (opt.inventoryItemId ? inventoryNameById.get(opt.inventoryItemId) : undefined)
          ?? (opt.componentId ? prepNameById.get(opt.componentId) ?? bomNameById.get(opt.componentId) : undefined)
          ?? opt.componentId
          ?? opt.inventoryItemId
          ?? undefined,
        inventoryItemId: opt.inventoryItemId ?? undefined,
        componentType: (opt.componentType as "ingredient" | "prep" | "bom") ?? "ingredient",
        componentId: opt.componentId ?? opt.inventoryItemId ?? undefined,
        quantity: Number(opt.quantity ?? 1),
        unit: opt.unit ?? "pz",
        priceDelta: Number(opt.priceDelta),
        priceMultiplier: multiplierEnabled && opt.priceMultiplier != null ? Number(opt.priceMultiplier) : null,
        isActive: opt.isActive !== 0,
        sortOrder: opt.sortOrder ?? 0,
      });
      catPoolOptionsByPoolIdForResponse.set(opt.poolId, existing);
    }
    for (const pool of catPoolRows) {
      const categoryIds = catPoolCategoriesByPoolId.get(pool.id) ?? [];
      categoryModifierPoolsResult.push({
        id: pool.id,
        categoryId: pool.categoryId ?? undefined,
        categoryIds,
        name: pool.name,
        sortOrder: pool.sortOrder ?? 0,
        options: catPoolOptionsByPoolIdForResponse.get(pool.id) ?? [],
      });
    }

    const ghostOrders = hasTenantOverrideFor("ghostOrders") ? await this.listGhostOrders() : [];

    return appDataSchema.parse({
      staff: publicStaff,
      tables: mappedTables,
      inventory: mappedInventory,
      bomItems: mappedBomItems,
      menu: mappedMenu,
      orders: mappedOrders,
      categories: mappedCategories,
      categoryModifierPools: categoryModifierPoolsResult,
      ghostOrders,
    });
  }

  async getPublicMenu(tenantSlug: string): Promise<PublicMenuResponse> {
    const [tenantRows] = await Promise.all([
      db.select().from(tenants).where(eq(tenants.slug, tenantSlug)).limit(1),
    ]);

    const tenant = tenantRows[0];
    if (!tenant) {
      throw new Error("Tenant not found for public menu");
    }

    // The ×2 (MAXI) modifier multiplier is a per-tenant capability. Without the
    // override every option here resolves to null, so the shared pricing engine
    // falls back to the legacy additive rule for this tenant's public orders.
    const multiplierEnabled = hasTenantOverride("modifierMultiplier", tenant.slug, tenant.id);

    const enabledModules = await this.staffRepo.getEnabledModulesForTenant(tenant.id);
    if (!enabledModules.includes("public_menu")) {
      throw new Error("Public menu module is disabled for this tenant");
    }

    const [categoryRows, menuRows, componentRows, moduleConfigRows, takeawayConfigRows, modifierGroupRows, modifierOptionRows, modifierOptionOverrideRows, catPoolRows, catPoolOptionRows, catPoolCategoryRows, inventoryRows, prepRows, bomRows, bomComponentRows] = await Promise.all([
      db
        .select()
        .from(categories)
        .where(and(eq(categories.tenantId, tenant.id), eq(categories.isActive, 1))),
      db
        .select()
        .from(menuItems)
        .where(
          and(
            eq(menuItems.tenantId, tenant.id),
            eq(menuItems.isActive, 1),
            // JOLLY items are POS-only: their price is composed at the POS from
            // the selected halves, so the public menu can never price them.
            eq(menuItems.isJolly, 0),
            // Open-price items are POS-only too: their price is typed by the
            // waiter, so there is no price the public menu could show.
            eq(menuItems.isOpenPrice, 0),
          ),
        ),
      db.select().from(menuItemComponents).where(eq(menuItemComponents.tenantId, tenant.id)),
      db
        .select()
        .from(tenantModuleConfigs)
        .where(and(eq(tenantModuleConfigs.tenantId, tenant.id), eq(tenantModuleConfigs.moduleKey, "public_menu")))
        .limit(1),
      db
        .select()
        .from(tenantModuleConfigs)
        .where(and(eq(tenantModuleConfigs.tenantId, tenant.id), eq(tenantModuleConfigs.moduleKey, "public_takeaway")))
        .limit(1),
      db.select().from(menuModifierGroups).where(eq(menuModifierGroups.tenantId, tenant.id)),
      db
        .select()
        .from(menuModifierOptions)
        .where(and(eq(menuModifierOptions.tenantId, tenant.id), eq(menuModifierOptions.isActive, 1))),
      db.select().from(menuModifierOptionOverrides).where(eq(menuModifierOptionOverrides.tenantId, tenant.id)),
      db.select().from(categoryModifierPools).where(eq(categoryModifierPools.tenantId, tenant.id)),
      db.select().from(categoryModifierPoolOptions).where(eq(categoryModifierPoolOptions.tenantId, tenant.id)),
      db.select().from(categoryModifierPoolCategories).where(eq(categoryModifierPoolCategories.tenantId, tenant.id)),
      db.select({ id: inventory.id, name: inventory.name, unit: inventory.unit }).from(inventory).where(eq(inventory.tenantId, tenant.id)),
      db.select({ id: prepItems.id, name: prepItems.name, outputUnit: prepItems.outputUnit, sourceType: prepItems.sourceType, sourceId: prepItems.sourceId }).from(prepItems).where(eq(prepItems.tenantId, tenant.id)),
      db.select().from(bomItems).where(eq(bomItems.tenantId, tenant.id)),
      db.select().from(bomComponents).where(eq(bomComponents.tenantId, tenant.id)),
    ]);

    const moduleConfigRaw = moduleConfigRows[0]?.config;
    let moduleConfig: unknown = {};
    if (moduleConfigRaw) {
      try {
        moduleConfig = JSON.parse(moduleConfigRaw);
      } catch {
        moduleConfig = {};
      }
    }

    const menuConfig = normalizePublicMenuConfig(moduleConfig);
    const branding = publicMenuBrandingSchema.parse(menuConfig);

    const takeawayConfigRaw = takeawayConfigRows[0]?.config;
    let takeawayConfig: unknown = {};
    if (takeawayConfigRaw) {
      try {
        takeawayConfig = JSON.parse(takeawayConfigRaw);
      } catch {
        takeawayConfig = {};
      }
    }
    const publicTakeawayConfig = normalizePublicTakeawayConfig(takeawayConfig);

    // Resolve component names so the public menu shows human-readable recipe
    // entries (exactly like the POS) instead of raw inventory/prep/bom ids.
    const ingredientNameById = new Map(inventoryRows.map((row) => [row.id, row.name]));
    const ingredientUnitById = new Map(inventoryRows.map((row) => [row.id, row.unit ?? ""]));
    const prepNameById = new Map(prepRows.map((row) => [row.id, row.name]));
    const prepUnitById = new Map(prepRows.map((row) => [row.id, row.outputUnit ?? ""]));
    const bomNameById = new Map(bomRows.map((row) => [row.id, row.name]));
    const bomById = new Map<string, BomRow>(bomRows.map((row) => [row.id, row]));
    const componentsByBomId = new Map<string, BomComponentRow[]>();
    for (const component of bomComponentRows) {
      const existing = componentsByBomId.get(component.bomId) ?? [];
      existing.push(component);
      componentsByBomId.set(component.bomId, existing);
    }
    const prepSourceById = new Map(prepRows.map((row) => [row.id, { sourceType: row.sourceType, sourceId: row.sourceId }]));

    const recipeByMenuId = new Map<string, Array<{ componentType: "ingredient" | "prep" | "bom"; componentId: string; componentName: string; quantity: number; unit: string }>>();
    const bomByMenuId = new Map<string, string[]>();
    for (const row of componentRows) {
      const componentType = row.componentType as "ingredient" | "prep" | "bom";
      const resolvedName = componentType === "ingredient"
        ? ingredientNameById.get(row.componentId) ?? row.componentId
        : componentType === "prep"
          ? prepNameById.get(row.componentId) ?? row.componentId
          : bomNameById.get(row.componentId) ?? row.componentId;
      // Prefer the inventory unit; fall back to the unit on the recipe edge so
      // simple_catalog free-name compositions never serialise an empty unit.
      const resolvedUnit = componentType === "ingredient"
        ? row.unit || ingredientUnitById.get(row.componentId) || ""
        : componentType === "prep"
          ? prepUnitById.get(row.componentId) ?? ""
          : "";
      const recipe = recipeByMenuId.get(row.menuItemId) ?? [];
      recipe.push(...this.expandPrepBomForDisplay({
        componentType,
        componentId: row.componentId,
        quantity: toNumeric(row.quantity),
        fallbackName: resolvedName,
        fallbackUnit: resolvedUnit,
        prepSourceById,
        bomById,
        componentsByBomId,
        ingredientNameById,
        ingredientUnitById,
      }));
      recipeByMenuId.set(row.menuItemId, recipe);

      if (componentType === "bom") {
        const existing = bomByMenuId.get(row.menuItemId) ?? [];
        existing.push(row.componentId);
        bomByMenuId.set(row.menuItemId, existing);
      }
    }

    // `ingredients` mirrors the (possibly exploded) ingredient recipe entries.
    const ingredientsByMenuId = new Map<string, string[]>();
    for (const [menuItemId, entries] of recipeByMenuId) {
      const names: string[] = [];
      for (const entry of entries) {
        if (entry.componentType !== "ingredient") continue;
        if (!names.includes(entry.componentName)) names.push(entry.componentName);
      }
      ingredientsByMenuId.set(menuItemId, names);
    }

    // ── Modifiers (per-item groups + category pools), mirroring getPublicData
    const overridesByOptionId = new Map<string, Array<{ ingredientId: string; action: "add" | "remove" | "replace" }>>();
    for (const override of modifierOptionOverrideRows) {
      const existing = overridesByOptionId.get(override.optionId) ?? [];
      existing.push({ ingredientId: override.ingredientId, action: override.action as "add" | "remove" | "replace" });
      overridesByOptionId.set(override.optionId, existing);
    }

    const optionsByGroupId = new Map<string, Array<z.infer<typeof modifierOptionSchema>>>();
    for (const opt of modifierOptionRows) {
      const existing = optionsByGroupId.get(opt.groupId) ?? [];
      existing.push({
        id: opt.id,
        name: opt.name,
        inventoryItemId: opt.inventoryItemId ?? undefined,
        referenceId: opt.referenceId ?? undefined,
        componentType: (opt.componentType as "ingredient" | "prep" | "bom") ?? "ingredient",
        componentId: opt.componentId ?? undefined,
        quantity: Number(opt.quantity ?? 1),
        unit: (opt.unit as z.infer<typeof modifierOptionSchema>["unit"]) ?? "pz",
        priceDelta: Number(opt.priceDelta),
        priceMultiplier: multiplierEnabled && opt.priceMultiplier != null ? Number(opt.priceMultiplier) : null,
        isDefault: Boolean(opt.isDefault),
        isActive: Boolean(opt.isActive),
        sortOrder: opt.sortOrder ?? 0,
        ingredientOverrides: overridesByOptionId.get(opt.id) ?? [],
      });
      optionsByGroupId.set(opt.groupId, existing);
    }

    const modifierGroupsByMenuId = new Map<string, Array<z.infer<typeof modifierGroupSchema>>>();
    for (const group of modifierGroupRows) {
      const existing = modifierGroupsByMenuId.get(group.menuItemId) ?? [];
      existing.push({
        id: group.id,
        name: group.name,
        required: Boolean(group.required),
        minSelections: group.minSelections,
        maxSelections: group.maxSelections,
        multiSelectPriceMode: (group.multiSelectPriceMode as "max" | "sum" | "none") ?? "max",
        sortOrder: group.sortOrder ?? 0,
        options: optionsByGroupId.get(group.id) ?? [],
      });
      modifierGroupsByMenuId.set(group.menuItemId, existing);
    }
    for (const groups of modifierGroupsByMenuId.values()) {
      groups.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    }

    const catPoolOptionsByPoolId = new Map<string, Array<{ id: string; name: string; componentType: "ingredient" | "prep" | "bom"; componentId?: string; quantity: number; unit: string; priceDelta: number; priceMultiplier?: number | null; isActive: boolean; sortOrder: number }>>();
    for (const opt of catPoolOptionRows) {
      const existing = catPoolOptionsByPoolId.get(opt.poolId) ?? [];
      existing.push({
        id: opt.id,
        name: opt.name || opt.componentId || opt.inventoryItemId || "",
        componentType: (opt.componentType as "ingredient" | "prep" | "bom") ?? "ingredient",
        componentId: opt.componentId ?? opt.inventoryItemId ?? undefined,
        quantity: Number(opt.quantity ?? 1),
        unit: opt.unit ?? "pz",
        priceDelta: Number(opt.priceDelta),
        priceMultiplier: multiplierEnabled && opt.priceMultiplier != null ? Number(opt.priceMultiplier) : null,
        isActive: opt.isActive !== 0,
        sortOrder: opt.sortOrder ?? 0,
      });
      catPoolOptionsByPoolId.set(opt.poolId, existing);
    }
    const catPoolCategoriesByPoolId = new Map<string, string[]>();
    for (const cat of catPoolCategoryRows) {
      const existing = catPoolCategoriesByPoolId.get(cat.poolId) ?? [];
      if (!existing.includes(cat.categoryId)) existing.push(cat.categoryId);
      catPoolCategoriesByPoolId.set(cat.poolId, existing);
    }
    const catPoolById = new Map(catPoolRows.map((pool) => [pool.id, pool]));
    const catPoolIdsForCategory = (categoryId: string): string[] =>
      catPoolRows
        .filter((pool) => {
          const ids = catPoolCategoriesByPoolId.get(pool.id) ?? (pool.categoryId ? [pool.categoryId] : []);
          return ids.includes(categoryId);
        })
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((pool) => pool.id);

    const hiddenCategories = new Set(menuConfig.hiddenCategoryIds);
    const hiddenItems = new Set(menuConfig.hiddenItemIds);
    const featuredItems = new Set(menuConfig.featuredItemIds);
    const soldOutItems = new Set(menuConfig.soldOutItemIds);

    const visibleCategories = categoryRows
      .filter((row) => !hiddenCategories.has(row.id))
      .sort((a, b) => {
        const ai = menuConfig.categoryOrder.indexOf(a.id);
        const bi = menuConfig.categoryOrder.indexOf(b.id);
        const av = ai === -1 ? Number.MAX_SAFE_INTEGER : ai;
        const bv = bi === -1 ? Number.MAX_SAFE_INTEGER : bi;
        return av - bv;
      });

    const visibleCategoryIds = new Set(visibleCategories.map((row) => row.id));
    const categoryLabelByName = new Map(
      visibleCategories.map((row) => [row.name, menuConfig.categoryLabels[row.id] ?? row.name]),
    );
    const categoryIdByName = new Map(visibleCategories.map((row) => [row.name, row.id]));

    const catPoolsByCategoryCache = new Map<string, Array<z.infer<typeof categoryModifierPoolSchema>>>();
    const categoryPoolsFor = (categoryId: string): Array<z.infer<typeof categoryModifierPoolSchema>> => {
      const cached = catPoolsByCategoryCache.get(categoryId);
      if (cached) return cached;
      const pools = catPoolIdsForCategory(categoryId).map((poolId) => {
        const pool = catPoolById.get(poolId)!;
        return {
          id: pool.id,
          categoryId: pool.categoryId ?? undefined,
          categoryIds: catPoolCategoriesByPoolId.get(pool.id) ?? (pool.categoryId ? [pool.categoryId] : []),
          name: pool.name,
          sortOrder: pool.sortOrder ?? 0,
          options: catPoolOptionsByPoolId.get(pool.id) ?? [],
        };
      });
      catPoolsByCategoryCache.set(categoryId, pools);
      return pools;
    };
    const allCategoryPools: Array<z.infer<typeof categoryModifierPoolSchema>> = [];
    const seenPoolIds = new Set<string>();
    for (const row of menuRows) {
      const categoryId = row.categoryId;
      if (!categoryId) continue;
      for (const pool of categoryPoolsFor(categoryId)) {
        if (seenPoolIds.has(pool.id)) continue;
        seenPoolIds.add(pool.id);
        allCategoryPools.push(pool);
      }
    }

    const publicItems = menuRows
      .filter((row) => (!row.categoryId || visibleCategoryIds.has(row.categoryId)) && !hiddenItems.has(row.id))
      .map((row) => {
        // Some imported catalogue rows only carry the category name, not the
        // id. Resolve it so the public category filter still works and the
        // presentation label is applied consistently.
        const resolvedCategoryId = row.categoryId ?? categoryIdByName.get(row.category);
        // Presentation media: a per-dish override wins over the category
        // default. Missing media is valid — the shell falls back to its own
        // branded artwork.
        const media =
          menuConfig.itemMedia[row.id] ??
          (resolvedCategoryId ? menuConfig.categoryMedia[resolvedCategoryId] : undefined);
        return {
          id: row.id,
          name: row.name,
          price: Number(row.price),
          description: menuConfig.itemDescriptions[row.id],
          categoryId: resolvedCategoryId,
          category: resolvedCategoryId
            ? (menuConfig.categoryLabels[resolvedCategoryId] ?? row.category)
            : (categoryLabelByName.get(row.category) ?? row.category),
          ingredients: ingredientsByMenuId.get(row.id) ?? [],
          recipe: recipeByMenuId.get(row.id) ?? [],
          bomIds: bomByMenuId.get(row.id) ?? [],
          stationId: row.stationId,
          referenceId: row.referenceId,
          printAreas: parsePrintAreas(row.printAreas),
          isFeatured: featuredItems.has(row.id),
          isSoldOut: soldOutItems.has(row.id),
          modifierGroups: modifierGroupsByMenuId.get(row.id) ?? [],
          imageUrl: media?.url,
          imageAlt: media?.url ? media.alt ?? row.name : undefined,
          imagePosition: media?.position,
          badge: media?.badge,
        };
      })
      .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.name.localeCompare(b.name));

    return publicMenuResponseSchema.parse({
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        name: tenant.name,
      },
      branding,
      config: menuConfig,
      scaffoldKey: resolvePublicMenuScaffoldKey(tenant.slug, tenant.id),
      capabilities: {
        takeawayOrder:
          enabledModules.includes("public_takeaway") &&
          enabledModules.includes("public_menu") &&
          enabledModules.includes("kitchen"),
        groupOrder:
          enabledModules.includes("public_group_order") &&
          enabledModules.includes("public_menu") &&
          enabledModules.includes("kitchen"),
        // Stripe scaffolding: no tenant/provider wiring yet, so always off.
        onlinePayments: false,
        takeawayConfig: publicTakeawayConfig,
      },
      categories: visibleCategories.map((row) => ({
        id: row.id,
        name: menuConfig.categoryLabels[row.id] ?? row.name,
        stationId: row.stationId,
        referenceId: row.referenceId,
        printAreas: parsePrintAreas(row.printAreas),
      })),
      items: publicItems,
      categoryModifierPools: allCategoryPools,
      generatedAt: new Date().toISOString(),
    });
  }

  private async buildGroupOrderSessionState(params: {
    tenantId: string;
    sessionId: string;
    joinCode: string;
  }): Promise<GroupOrderSession> {
    const { tenantId, sessionId, joinCode } = params;
    const [sessionRows, participantRows, itemRows] = await Promise.all([
      db
        .select()
        .from(groupOrderSessions)
        .where(and(eq(groupOrderSessions.tenantId, tenantId), eq(groupOrderSessions.id, sessionId)))
        .limit(1),
      db
        .select()
        .from(groupOrderParticipants)
        .where(and(eq(groupOrderParticipants.tenantId, tenantId), eq(groupOrderParticipants.sessionId, sessionId))),
      db
        .select()
        .from(groupOrderCartItems)
        .where(and(eq(groupOrderCartItems.tenantId, tenantId), eq(groupOrderCartItems.sessionId, sessionId))),
    ]);
    const sessionRow = sessionRows[0];
    if (!sessionRow) {
      throw new Error("Group order session not found");
    }

    const participants: GroupOrderParticipant[] = participantRows.map((row) =>
      groupOrderParticipantSchema.parse({
        id: row.id,
        sessionId: row.sessionId,
        displayName: row.displayName,
        role: row.role,
        isOnline: !row.disconnectedAt,
        joinedAt: row.joinedAt.toISOString(),
        lastSeenAt: row.lastSeenAt.toISOString(),
      }),
    );

    const participantNameById = new Map(participantRows.map((row) => [row.id, row.displayName]));
    const items: GroupOrderCartItem[] = itemRows.map((row) => {
      const price = Number(row.price);
      const modifierPriceDelta = Number(row.modifierPriceDelta);
      const lineTotal = Number(((price + modifierPriceDelta) * row.quantity).toFixed(2));
      return groupOrderCartItemSchema.parse({
        id: row.id,
        sessionId: row.sessionId,
        participantId: row.participantId,
        participantName: participantNameById.get(row.participantId) ?? "?",
        menuItemId: row.menuItemId,
        name: row.name,
        price,
        modifierPriceDelta,
        lineTotal,
        quantity: row.quantity,
        category: row.category,
        ingredients: JSON.parse(row.ingredientsJson) as string[],
        selectedModifiers: JSON.parse(row.selectedModifiersJson) as Array<{ groupId: string; optionId: string }>,
        ingredientOverrides: this.normalizeIngredientOverrides(
          JSON.parse(row.ingredientOverridesJson) as Array<{ ingredientId: string; action: "add" | "remove" }>,
        ),
        notes: row.notes ?? undefined,
        updatedByParticipantId: row.updatedByParticipantId ?? undefined,
        updatedAt: row.updatedAt.toISOString(),
      });
    });

    const total = Number(items.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2));
    return groupOrderSessionSchema.parse({
      id: sessionRow.id,
      tenantId: sessionRow.tenantId,
      tenantSlug: sessionRow.tenantSlug,
      joinCode,
      status: sessionRow.status,
      version: sessionRow.version,
      masterParticipantId: sessionRow.masterParticipantId,
      submittedOrderId: sessionRow.submittedOrderId ?? undefined,
      reviewedAt: sessionRow.reviewedAt?.toISOString(),
      reviewedByStaffId: sessionRow.reviewedByStaffId ?? undefined,
      rejectionReason: sessionRow.rejectionReason ?? undefined,
      expiresAt: sessionRow.expiresAt.toISOString(),
      participants,
      items,
      total,
      createdAt: sessionRow.createdAt.toISOString(),
      updatedAt: sessionRow.updatedAt.toISOString(),
    });
  }

  async createPublicGroupOrderSession(
    tenantSlug: string,
    payload: GroupOrderCreateSessionRequest,
  ): Promise<GroupOrderCreateSessionResponse> {
    const parsed = groupOrderCreateSessionRequestSchema.parse(payload);
    const tenant = await this.staffRepo.getTenantBySlug(tenantSlug);
    if (!tenant) {
      throw new Error("Tenant not found for public group order");
    }
    await this.assertPublicGroupOrderEnabled(tenant.id);
    const joinCode = crypto.randomBytes(6).toString("hex");
    const participantToken = crypto.randomBytes(24).toString("hex");
    const now = new Date();
    const sessionId = `gos_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const masterParticipantId = `gop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const expiresAt = new Date(now.getTime() + 2 * 60 * 60_000);

    await withTenantTx(async (tx) => {
      await tx.insert(groupOrderSessions).values({
        id: sessionId,
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        joinCodeHash: this.hashGroupOrderJoinCode(joinCode),
        status: "open",
        version: 0,
        masterParticipantId,
        submittedOrderId: null,
        submitIdempotencyKeyHash: null,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(groupOrderParticipants).values({
        id: masterParticipantId,
        tenantId: tenant.id,
        sessionId,
        displayName: parsed.displayName.trim(),
        role: "master",
        participantTokenHash: this.hashGroupOrderParticipantToken(participantToken),
        joinedAt: now,
        lastSeenAt: now,
        disconnectedAt: null,
      });
    });

    const session = await this.buildGroupOrderSessionState({ tenantId: tenant.id, sessionId, joinCode });
    const participant = session.participants.find((entry) => entry.id === masterParticipantId);
    if (!participant) {
      throw new Error("Group order participant not found");
    }
    await this.logTenantAudit({
      tenantId: tenant.id,
      actor: `group_order:${participant.id}`,
      event: "group_order_session_created",
      payload: { sessionId, joinCode },
    });

    return groupOrderCreateSessionResponseSchema.parse({
      session,
      participant,
      participantToken,
      joinUrl: `/${tenant.slug}/group-order/${joinCode}`,
    });
  }

  async joinPublicGroupOrderSession(
    tenantSlug: string,
    joinCode: string,
    payload: GroupOrderJoinSessionRequest,
  ): Promise<GroupOrderJoinSessionResponse> {
    const parsed = groupOrderJoinSessionRequestSchema.parse(payload);
    const tenant = await this.staffRepo.getTenantBySlug(tenantSlug);
    if (!tenant) {
      throw new Error("Tenant not found for public group order");
    }
    await this.assertPublicGroupOrderEnabled(tenant.id);
    const normalizedCode = joinCode.trim().toLowerCase();
    const joinCodeHash = this.hashGroupOrderJoinCode(normalizedCode);

    const sessionRows = await db
      .select()
      .from(groupOrderSessions)
      .where(and(eq(groupOrderSessions.tenantId, tenant.id), eq(groupOrderSessions.joinCodeHash, joinCodeHash)))
      .limit(1);
    const sessionRow = sessionRows[0];
    if (!sessionRow || sessionRow.expiresAt.getTime() <= Date.now() || sessionRow.status !== "open") {
      throw new Error("Group order session not found or expired");
    }

    const participantId = `gop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const participantToken = crypto.randomBytes(24).toString("hex");
    const now = new Date();
    await db.insert(groupOrderParticipants).values({
      id: participantId,
      tenantId: tenant.id,
      sessionId: sessionRow.id,
      displayName: parsed.displayName.trim(),
      role: "guest",
      participantTokenHash: this.hashGroupOrderParticipantToken(participantToken),
      joinedAt: now,
      lastSeenAt: now,
      disconnectedAt: null,
    });

    const session = await this.buildGroupOrderSessionState({ tenantId: tenant.id, sessionId: sessionRow.id, joinCode: normalizedCode });
    const participant = session.participants.find((entry) => entry.id === participantId);
    if (!participant) {
      throw new Error("Group order participant not found");
    }
    await this.logTenantAudit({
      tenantId: tenant.id,
      actor: `group_order:${participant.id}`,
      event: "group_order_session_joined",
      payload: { sessionId: sessionRow.id, joinCode: normalizedCode },
    });
    return groupOrderJoinSessionResponseSchema.parse({ session, participant, participantToken });
  }

  /**
   * Resume/refresh a session for an already-authenticated participant (the
   * master arriving from the menu, or a guest after a page reload). The join
   * code + participant token from the client are the credential.
   */
  async getPublicGroupOrderSession(
    tenantSlug: string,
    sessionId: string,
    joinCode: string,
    participantToken: string,
  ): Promise<GroupOrderSession> {
    const tenant = await this.staffRepo.getTenantBySlug(tenantSlug);
    if (!tenant) {
      throw new Error("Tenant not found for public group order");
    }
    await this.assertPublicGroupOrderEnabled(tenant.id);

    const sessionRows = await db
      .select()
      .from(groupOrderSessions)
      .where(and(eq(groupOrderSessions.tenantId, tenant.id), eq(groupOrderSessions.id, sessionId)))
      .limit(1);
    const session = sessionRows[0];
    if (!session || session.joinCodeHash !== this.hashGroupOrderJoinCode(joinCode.trim().toLowerCase())) {
      throw new Error("Group order session not found");
    }

    const participantRows = await db
      .select({ id: groupOrderParticipants.id })
      .from(groupOrderParticipants)
      .where(
        and(
          eq(groupOrderParticipants.tenantId, tenant.id),
          eq(groupOrderParticipants.sessionId, sessionId),
          eq(groupOrderParticipants.participantTokenHash, this.hashGroupOrderParticipantToken(participantToken.trim())),
        ),
      )
      .limit(1);
    if (participantRows.length === 0) {
      throw new Error("Group order participant not authorized");
    }

    const now = new Date();
    await db
      .update(groupOrderParticipants)
      .set({ lastSeenAt: now, disconnectedAt: null })
      .where(and(eq(groupOrderParticipants.tenantId, tenant.id), eq(groupOrderParticipants.id, participantRows[0].id)));

    return this.buildGroupOrderSessionState({ tenantId: tenant.id, sessionId, joinCode });
  }

  async patchPublicGroupOrderCart(
    tenantSlug: string,
    sessionId: string,
    joinCode: string,
    participantToken: string,
    payload: GroupOrderPatchCartRequest,
  ): Promise<GroupOrderPatchCartResponse & { byParticipantId: string }> {
    const parsed = groupOrderPatchCartRequestSchema.parse(payload);
    const tenant = await this.staffRepo.getTenantBySlug(tenantSlug);
    if (!tenant) {
      throw new Error("Tenant not found for public group order");
    }
    await this.assertPublicGroupOrderEnabled(tenant.id);

    const sessionRows = await db
      .select()
      .from(groupOrderSessions)
      .where(and(eq(groupOrderSessions.tenantId, tenant.id), eq(groupOrderSessions.id, sessionId)))
      .limit(1);
    const session = sessionRows[0];
    if (!session || session.joinCodeHash !== this.hashGroupOrderJoinCode(joinCode.trim().toLowerCase())) {
      throw new Error("Group order session not found");
    }
    if (session.status !== "open" || session.expiresAt.getTime() <= Date.now()) {
      throw new Error("Group order session locked or expired");
    }
    // Resolve the acting participant BEFORE the version check so a reconciled
    // response can still report who acted.
    const participantRows = await db
      .select()
      .from(groupOrderParticipants)
      .where(
        and(
          eq(groupOrderParticipants.tenantId, tenant.id),
          eq(groupOrderParticipants.sessionId, sessionId),
          eq(groupOrderParticipants.participantTokenHash, this.hashGroupOrderParticipantToken(participantToken.trim())),
        ),
      )
      .limit(1);
    const participant = participantRows[0];
    if (!participant) {
      throw new Error("Group order participant not authorized");
    }

    if (session.version !== parsed.expectedVersion) {
      const canonical = await this.buildGroupOrderSessionState({ tenantId: tenant.id, sessionId, joinCode });
      return {
        ...groupOrderPatchCartResponseSchema.parse({ session: canonical, reconciled: true }),
        byParticipantId: participant.id,
      };
    }

    const isMaster = participant.id === session.masterParticipantId;
    const menu = await this.getPublicMenu(tenant.slug);
    const menuById = new Map(menu.items.map((item) => [item.id, item]));
    const existingLineRows = await db
      .select()
      .from(groupOrderCartItems)
      .where(and(eq(groupOrderCartItems.tenantId, tenant.id), eq(groupOrderCartItems.sessionId, sessionId)));
    const existingLineById = new Map(existingLineRows.map((row) => [row.id, row]));

    // First pass: resolve every operation against the catalog and existing
    // lines (ownership), and collect the authoritative pricing requests.
    type PlannedUpsert = {
      lineId: string;
      menuItemId: string;
      menuItem: (typeof menu.items)[number];
      quantity: number;
      modifiers: Array<{ groupId: string; optionId: string }>;
      ingredientOverrides: Array<{ ingredientId: string; action: "add" | "remove" }>;
      notes?: string;
      priceRequestIndex: number;
    };
    const plannedDeletes: string[] = [];
    const plannedUpserts: PlannedUpsert[] = [];
    const priceRequests: PublicOrderLine[] = [];

    for (const op of parsed.items) {
      const menuItem = menuById.get(op.menuItemId);
      if (!menuItem || menuItem.isSoldOut) {
        continue;
      }
      const modifiers = this.normalizeGroupOrderModifiers(op.selectedModifiers);
      const ingredientOverrides = this.normalizeIngredientOverrides(op.ingredientOverrides);
      const notes = op.notes?.trim() || undefined;

      let lineId: string;
      if (op.lineId) {
        const existing = existingLineById.get(op.lineId);
        if (!existing) {
          continue; // line was already removed elsewhere
        }
        if (!isMaster && existing.participantId !== participant.id) {
          throw new Error("Group order line is not owned by participant");
        }
        lineId = op.lineId;
      } else {
        lineId = this.hashGroupOrderCartLine(participant.id, menuItem.id, modifiers, notes, ingredientOverrides);
      }

      if (op.quantity <= 0) {
        plannedDeletes.push(lineId);
        continue;
      }

      plannedUpserts.push({
        lineId,
        menuItemId: menuItem.id,
        menuItem,
        quantity: op.quantity,
        modifiers,
        ingredientOverrides,
        notes,
        priceRequestIndex: priceRequests.length,
      });
      priceRequests.push({
        menuItemId: menuItem.id,
        quantity: op.quantity,
        notes,
        selectedModifiers: modifiers.length > 0 ? modifiers : undefined,
        ingredientOverrides: ingredientOverrides.length > 0 ? ingredientOverrides : undefined,
      });
    }

    const pricedLines = priceRequests.length > 0
      ? (await this.pricePublicOrderLines(tenant.id, priceRequests)).lines
      : [];

    const now = new Date();
    await withTenantTx(async (tx) => {
      for (const lineId of plannedDeletes) {
        await tx
          .delete(groupOrderCartItems)
          .where(
            and(
              eq(groupOrderCartItems.tenantId, tenant.id),
              eq(groupOrderCartItems.sessionId, sessionId),
              eq(groupOrderCartItems.id, lineId),
            ),
          );
      }

      for (const op of plannedUpserts) {
        const line = pricedLines[op.priceRequestIndex];
        if (!line) continue;
        const basePrice = Number((line.unitPrice - line.modifierPriceDelta).toFixed(2));
        await tx
          .insert(groupOrderCartItems)
          .values({
            id: op.lineId,
            tenantId: tenant.id,
            sessionId,
            participantId: participant.id,
            menuItemId: op.menuItemId,
            name: line.name,
            price: String(basePrice),
            modifierPriceDelta: String(line.modifierPriceDelta),
            quantity: op.quantity,
            category: op.menuItem.category,
            ingredientsJson: JSON.stringify(op.menuItem.ingredients),
            selectedModifiersJson: JSON.stringify(op.modifiers),
            ingredientOverridesJson: JSON.stringify(op.ingredientOverrides),
            notes: op.notes ?? null,
            updatedByParticipantId: participant.id,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: groupOrderCartItems.id,
            set: {
              name: line.name,
              price: String(basePrice),
              modifierPriceDelta: String(line.modifierPriceDelta),
              quantity: op.quantity,
              notes: op.notes ?? null,
              selectedModifiersJson: JSON.stringify(op.modifiers),
              ingredientOverridesJson: JSON.stringify(op.ingredientOverrides),
              updatedByParticipantId: participant.id,
              updatedAt: now,
            },
          });
      }

      await tx
        .update(groupOrderParticipants)
        .set({ lastSeenAt: now, disconnectedAt: null })
        .where(and(eq(groupOrderParticipants.tenantId, tenant.id), eq(groupOrderParticipants.id, participant.id)));

      await tx
        .update(groupOrderSessions)
        .set({ version: session.version + 1, updatedAt: now })
        .where(and(eq(groupOrderSessions.tenantId, tenant.id), eq(groupOrderSessions.id, sessionId)));
    });

    const updated = await this.buildGroupOrderSessionState({ tenantId: tenant.id, sessionId, joinCode });
    await this.logTenantAudit({
      tenantId: tenant.id,
      actor: `group_order:${participant.id}`,
      event: "group_order_cart_updated",
      payload: { sessionId, version: updated.version },
    });
    return {
      ...groupOrderPatchCartResponseSchema.parse({ session: updated, reconciled: false }),
      byParticipantId: participant.id,
    };
  }

  async submitPublicGroupOrder(
    tenantSlug: string,
    sessionId: string,
    joinCode: string,
    participantToken: string,
    payload: GroupOrderSubmitRequest,
  ): Promise<GroupOrderSubmitResponse> {
    const parsed = groupOrderSubmitRequestSchema.parse(payload);
    const tenant = await this.staffRepo.getTenantBySlug(tenantSlug);
    if (!tenant) {
      throw new Error("Tenant not found for public group order");
    }
    await this.assertPublicGroupOrderEnabled(tenant.id);

    const sessionRows = await db
      .select()
      .from(groupOrderSessions)
      .where(and(eq(groupOrderSessions.tenantId, tenant.id), eq(groupOrderSessions.id, sessionId)))
      .limit(1);
    const session = sessionRows[0];
    if (!session || session.joinCodeHash !== this.hashGroupOrderJoinCode(joinCode.trim().toLowerCase())) {
      throw new Error("Group order session not found");
    }

    const participantRows = await db
      .select()
      .from(groupOrderParticipants)
      .where(
        and(
          eq(groupOrderParticipants.tenantId, tenant.id),
          eq(groupOrderParticipants.sessionId, sessionId),
          eq(groupOrderParticipants.participantTokenHash, this.hashGroupOrderParticipantToken(participantToken.trim())),
        ),
      )
      .limit(1);
    const participant = participantRows[0];
    if (!participant || participant.id !== session.masterParticipantId) {
      throw new Error("Only master can submit group order");
    }
    // Already submitted: return the draft (pending staff review) or the
    // approved order idempotently instead of creating a second one.
    if (session.submittedOrderId && (session.status === "pending_review" || session.status === "approved")) {
      const existingOrder = await this.getOrderById(session.submittedOrderId);
      if (!existingOrder) {
        throw new Error("Group order submitted but order missing");
      }
      const mapped = await this.buildGroupOrderSessionState({ tenantId: tenant.id, sessionId, joinCode });
      return groupOrderSubmitResponseSchema.parse({ session: mapped, order: existingOrder });
    }
    if (session.status === "rejected") {
      throw new Error("Group order was rejected by staff");
    }
    if (session.status !== "open" || session.version !== parsed.expectedVersion) {
      throw new Error("Group order submit conflict");
    }

    const itemRows = await db
      .select()
      .from(groupOrderCartItems)
      .where(and(eq(groupOrderCartItems.tenantId, tenant.id), eq(groupOrderCartItems.sessionId, sessionId)));
    if (itemRows.length === 0) {
      throw new Error("Group order cart is empty");
    }

    const idempotencyHash = parsed.idempotencyKey ? this.hashGroupOrderSubmitIdempotencyKey(parsed.idempotencyKey) : null;
    if (idempotencyHash && session.submitIdempotencyKeyHash && session.submitIdempotencyKeyHash === idempotencyHash && session.submittedOrderId) {
      const existingOrder = await this.getOrderById(session.submittedOrderId);
      if (!existingOrder) {
        throw new Error("Group order submitted but order missing");
      }
      const mapped = await this.buildGroupOrderSessionState({ tenantId: tenant.id, sessionId, joinCode });
      return groupOrderSubmitResponseSchema.parse({ session: mapped, order: existingOrder });
    }

    const sessionParticipantRows = await db
      .select({ id: groupOrderParticipants.id, displayName: groupOrderParticipants.displayName })
      .from(groupOrderParticipants)
      .where(and(eq(groupOrderParticipants.tenantId, tenant.id), eq(groupOrderParticipants.sessionId, sessionId)));
    const participantNameById = new Map(sessionParticipantRows.map((row) => [row.id, row.displayName]));

    // Re-price every line against the live catalog at submit time: the cart
    // snapshot may be stale (price change, sold out) and client prices are
    // never trusted.
    const priceRequests: PublicOrderLine[] = itemRows.map((row) => {
      const modifiers = JSON.parse(row.selectedModifiersJson) as Array<{ groupId: string; optionId: string }>;
      const ingredientOverrides = this.normalizeIngredientOverrides(
        JSON.parse(row.ingredientOverridesJson) as Array<{ ingredientId: string; action: "add" | "remove" }>,
      );
      return {
        menuItemId: row.menuItemId,
        quantity: row.quantity,
        notes: row.notes ?? undefined,
        selectedModifiers: modifiers.length > 0 ? modifiers : undefined,
        ingredientOverrides: ingredientOverrides.length > 0 ? ingredientOverrides : undefined,
      };
    });
    const priced = await this.pricePublicOrderLines(tenant.id, priceRequests);

    const staffId = await this.resolveSelfOrderStaffId(tenant.id);
    const ticketNumber = makeTicketNumber("GR");
    const draftOrder: Order = orderSchema.parse({
      id: crypto.randomUUID(),
      orderType: "takeaway",
      ticketNumber,
      customerName: parsed.customerName,
      customerPhone: parsed.customerPhone,
      scheduledFor: parsed.pickupEta,
      items: priced.items,
      total: priced.total,
      status: "pending",
      timestamp: new Date().toISOString(),
      staffId,
      approvalStatus: "pending_approval",
      notes: parsed.notes,
    });

    // Draft = a real order row deliberately held back: no virtual asporto
    // conto, no stock deduction and no printing until staff approves it.
    await withTenantTx(async (tx) => {
      await tx.insert(orders).values({
        id: draftOrder.id,
        tenantId: tenant.id,
        orderType: draftOrder.orderType,
        tableNumber: null,
        ticketNumber: draftOrder.ticketNumber ?? null,
        customerName: draftOrder.customerName ?? null,
        customerId: null,
        customerPhone: parsed.customerPhone ?? null,
        pickupEta: parsed.pickupEta ? new Date(parsed.pickupEta) : null,
        total: String(draftOrder.total),
        status: draftOrder.status,
        timestamp: new Date(draftOrder.timestamp),
        staffId: draftOrder.staffId,
        approvalStatus: "pending_approval",
        notes: parsed.notes ?? null,
        groupSessionId: sessionId,
      });

      for (let index = 0; index < draftOrder.items.length; index += 1) {
        const item = draftOrder.items[index];
        const sourceRow = itemRows[index];
        await tx.insert(orderItems).values({
          tenantId: tenant.id,
          orderId: draftOrder.id,
          menuItemId: item.id,
          name: item.name,
          price: String(item.price),
          quantity: item.quantity,
          ingredientOverrides: JSON.stringify(item.ingredientOverrides ?? []),
          notes: item.notes ?? null,
          selectedModifiers: JSON.stringify(item.selectedModifiers ?? []),
          round: item.round ?? null,
          groupParticipantId: sourceRow?.participantId ?? null,
          groupParticipantName: sourceRow ? participantNameById.get(sourceRow.participantId) ?? null : null,
        });
      }

      await tx
        .update(groupOrderSessions)
        .set({
          status: "pending_review",
          submittedOrderId: draftOrder.id,
          submitIdempotencyKeyHash: idempotencyHash,
          version: session.version + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(groupOrderSessions.tenantId, tenant.id), eq(groupOrderSessions.id, sessionId)));
    });

    const mapped = await this.buildGroupOrderSessionState({ tenantId: tenant.id, sessionId, joinCode });
    await this.logTenantAudit({
      tenantId: tenant.id,
      actor: `group_order:${participant.id}`,
      event: "group_order_submitted",
      payload: { sessionId, orderId: draftOrder.id },
    });
    return groupOrderSubmitResponseSchema.parse({ session: mapped, order: draftOrder });
  }

  /**
   * Staff review queue: submitted group-order drafts awaiting approval, with
   * the per-participant line breakdown. Drafts are excluded from getPublicData,
   * so this is the only list that surfaces them.
   */
  async listPendingGroupOrderDrafts(): Promise<GroupOrderReviewQueueResponse> {
    const tenantId = getTenantIdOrDefault();
    const orderRows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.approvalStatus, "pending_approval")))
      .orderBy(orders.timestamp);

    if (orderRows.length === 0) {
      return [];
    }

    const orderIds = orderRows.map((row) => row.id);
    const itemRows = await db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.tenantId, tenantId), inArray(orderItems.orderId, orderIds)));

    const itemsByOrderId = new Map<string, typeof itemRows>();
    for (const item of itemRows) {
      const existing = itemsByOrderId.get(item.orderId) ?? [];
      existing.push(item);
      itemsByOrderId.set(item.orderId, existing);
    }

    // One lookup for every override in the queue, so the staff reads "senza
    // cipolla" instead of an opaque inventory id.
    const overrideNameById = await this.resolveOverrideNames(
      tenantId,
      itemRows.flatMap((item) => parseIngredientOverrides(item.ingredientOverrides)),
    );

    return groupOrderReviewQueueResponseSchema.parse(orderRows.map((row) => {
      const lines = itemsByOrderId.get(row.id) ?? [];
      const mappedItems: Order["items"] = lines.map((item) => ({
        id: item.menuItemId,
        orderItemId: item.id,
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity,
        ingredientOverrides: parseIngredientOverrides(item.ingredientOverrides),
        selectedModifiers: parseSelectedModifiers(item.selectedModifiers),
        round: item.round ?? undefined,
      }));
      return {
        order: orderSchema.parse({
          id: row.id,
          orderType: orderTypeSchema.parse(row.orderType as OrderType),
          table: row.tableNumber ?? undefined,
          ticketNumber: row.ticketNumber ?? undefined,
          customerName: row.customerName ?? undefined,
          customerId: row.customerId ?? undefined,
          customerPhone: row.customerPhone ?? undefined,
          scheduledFor: row.pickupEta?.toISOString(),
          items: mappedItems,
          total: Number(row.total),
          status: row.status,
          timestamp: row.timestamp.toISOString(),
          staffId: row.staffId,
          approvalStatus: row.approvalStatus,
          paymentStatus: row.paymentStatus,
          paymentProvider: row.paymentProvider ?? undefined,
          paymentReference: row.paymentReference ?? undefined,
          paidAt: row.paidAt?.toISOString(),
          notes: row.notes ?? undefined,
        }),
        sessionId: row.groupSessionId ?? undefined,
        // A draft without a session is a plain public (takeaway) order waiting
        // for approval: the staff queue labels the two cases differently.
        source: row.groupSessionId ? "group_order" : "takeaway",
        items: lines.map((item) => {
          const overrides = parseIngredientOverrides(item.ingredientOverrides);
          return {
            id: item.id,
            menuItemId: item.menuItemId,
            name: item.name,
            price: Number(item.price),
            quantity: item.quantity,
            participantId: item.groupParticipantId ?? undefined,
            participantName: item.groupParticipantName ?? undefined,
            notes: item.notes ?? undefined,
            selectedModifiers: parseSelectedModifiers(item.selectedModifiers),
            ingredientOverrides: overrides,
            ingredientOverrideLabels: overrides.map((override) => {
              const name = overrideNameById.get(override.ingredientId) ?? override.ingredientId;
              return override.action === "remove" ? `senza ${name}` : `con ${name}`;
            }),
          };
        }),
      };
    }));
  }

  /**
   * Human names for ingredient override ids: an override can point at an
   * inventory item, a prep or a BoM leaf, so all three are looked up before
   * falling back to the raw id.
   */
  private async resolveOverrideNames(
    tenantId: string,
    overrides: Array<{ ingredientId: string; action: "add" | "remove" }>,
  ): Promise<Map<string, string>> {
    const ids = [...new Set(overrides.map((override) => override.ingredientId))];
    const names = new Map<string, string>();
    if (ids.length === 0) return names;

    const inventoryRows = await db
      .select({ id: inventory.id, name: inventory.name })
      .from(inventory)
      .where(and(eq(inventory.tenantId, tenantId), inArray(inventory.id, ids)));
    for (const row of inventoryRows) names.set(row.id, row.name);

    const missing = ids.filter((id) => !names.has(id));
    if (missing.length > 0) {
      const prepRows = await db
        .select({ id: prepItems.id, name: prepItems.name })
        .from(prepItems)
        .where(and(eq(prepItems.tenantId, tenantId), inArray(prepItems.id, missing)));
      for (const row of prepRows) names.set(row.id, row.name);

      const bomRows = await db
        .select({ id: bomItems.id, name: bomItems.name })
        .from(bomItems)
        .where(and(eq(bomItems.tenantId, tenantId), inArray(bomItems.id, missing)));
      for (const row of bomRows) names.set(row.id, row.name);
    }
    return names;
  }

  /** Pending draft row, or a clear error when it is missing/already reviewed. */
  private async getPendingDraftOrThrow(
    orderId: string,
    tenantId: string,
  ): Promise<{
    id: string;
    total: string;
    customerName: string | null;
    customerPhone: string | null;
    pickupEta: Date | null;
    notes: string | null;
    groupSessionId: string | null;
    orderType: string;
    paymentStatus: string;
    paymentProvider: string | null;
    paymentReference: string | null;
    paidAt: Date | null;
  }> {
    const orderRows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)))
      .limit(1);
    const draft = orderRows[0];
    if (!draft) {
      throw new Error("Order draft not found");
    }
    if (draft.approvalStatus !== "pending_approval") {
      throw new Error("Order draft is not pending approval");
    }
    return draft;
  }

  /**
   * Re-creates a pending draft through the NORMAL order pipeline: stock
   * deduction, virtual asporto conto, printing, customer linkage and the
   * stock-inventory side effects all happen exactly once, and only from here —
   * i.e. never before a staff member approves the draft.
   */
  private async createOrderFromDraft(params: {
    tenantId: string;
    draft: {
      id: string;
      total: string;
      customerName: string | null;
      customerPhone: string | null;
      pickupEta: Date | null;
      notes: string | null;
      paymentStatus: string;
      paymentProvider: string | null;
      paymentReference: string | null;
      paidAt: Date | null;
    };
    staffId: string;
  }): Promise<{ order: Order; inventory: Ingredient[] }> {
    const { tenantId, draft, staffId } = params;
    const itemRows = await db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, draft.id)));

    return this.createOrder({
      orderType: "takeaway",
      items: itemRows.map((item) => ({
        id: item.menuItemId,
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity,
        notes: item.notes ?? undefined,
        selectedModifiers: parseSelectedModifiers(item.selectedModifiers),
        ingredientOverrides: parseIngredientOverrides(item.ingredientOverrides),
      })),
      total: Number(draft.total),
      // Group-order drafts already carry a composed name. A public takeaway
      // always sends one too, but `createOrder` requires a name for takeaway
      // orders, so fall back to a label that cannot mislead the kitchen.
      customerName: draft.customerName ?? "Asporto online",
      customerPhone: draft.customerPhone ?? undefined,
      pickupEta: draft.pickupEta?.toISOString(),
      staffId,
      paymentStatus: draft.paymentStatus as "not_required" | "unpaid" | "paid",
      paymentProvider: draft.paymentProvider ?? undefined,
      paymentReference: draft.paymentReference ?? undefined,
      paidAt: draft.paidAt?.toISOString(),
      // The guest's note must survive approval: it is part of what the kitchen
      // needs to see on the ticket.
      notes: draft.notes ?? undefined,
    });
  }

  /**
   * Manual Flatpay stub: staff confirm they saw the payment on the provider
   * portal. No money is captured here; the order stays a draft until approval.
   */
  async markPublicTakeawayPaymentVerified(params: {
    orderId: string;
    staffId: string;
    reference?: string;
  }): Promise<Order> {
    const tenantId = getTenantIdOrDefault();
    const draft = await this.getPendingDraftOrThrow(params.orderId, tenantId);
    if (draft.orderType !== "takeaway") {
      throw new Error("Only public takeaway drafts have a payment link");
    }
    if (draft.paymentStatus === "not_required") {
      throw new Error("This order does not require online payment");
    }
    if (draft.paymentStatus !== "paid") {
      const paidAt = new Date();
      await withTenantTx(async (tx) => {
        await tx
          .update(orders)
          .set({
            paymentStatus: "paid",
            paymentReference: params.reference?.trim() || null,
            paidAt,
            paidByStaffId: params.staffId,
          })
          .where(and(eq(orders.tenantId, tenantId), eq(orders.id, params.orderId)));
      });
      await this.logTenantAudit({
        tenantId,
        actor: `staff:${params.staffId}`,
        event: "public_takeaway_payment_verified",
        payload: { orderId: params.orderId, reference: params.reference?.trim() || null },
      });
    }
    const order = await this.getOrderById(params.orderId);
    if (!order) throw new Error("Order draft not found after payment verification");
    return order;
  }

  /**
   * Staff decision on ANY pending draft — a group order, or a plain public
   * takeaway order. Approve materialises the draft through `createOrder` and
   * drops the draft row (so the POS never sees two orders); reject keeps it
   * unprinted as a cancelled, rejected row with the reason attached.
   */
  async reviewPendingOrderDraft(params: {
    orderId: string;
    staffId: string;
    action: "approve" | "reject";
    reason?: string;
  }): Promise<OrderDraftReviewResponse> {
    const { orderId, staffId, action, reason } = params;
    const tenantId = getTenantIdOrDefault();
    const draft = await this.getPendingDraftOrThrow(orderId, tenantId);
    const sessionId = draft.groupSessionId ?? undefined;
    const reviewedAt = new Date();

    if (action === "approve" && draft.orderType === "takeaway" && draft.paymentStatus === "unpaid") {
      throw new Error("Payment not verified: the order cannot be printed yet");
    }

    if (action === "reject") {
      await withTenantTx(async (tx) => {
        await tx
          .update(orders)
          .set({
            approvalStatus: "rejected",
            // Cancelling keeps a rejected draft out of the POS/kitchen map even
            // if some other query forgets the approvalStatus filter.
            status: "cancelled",
            rejectionReason: reason ?? null,
            reviewedAt,
            reviewedByStaffId: staffId,
          })
          .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)));
        if (sessionId) {
          await tx
            .update(groupOrderSessions)
            .set({
              status: "rejected",
              rejectionReason: reason ?? null,
              reviewedAt,
              reviewedByStaffId: staffId,
              updatedAt: reviewedAt,
            })
            .where(and(eq(groupOrderSessions.tenantId, tenantId), eq(groupOrderSessions.id, sessionId)));
        }
      });

      const order = await this.getOrderById(orderId);
      if (!order) {
        throw new Error("Order draft not found after reject");
      }
      await this.logTenantAudit({
        tenantId,
        actor: `staff:${staffId}`,
        event: "order_draft_rejected",
        payload: { orderId, sessionId, reason },
      });
      return orderDraftReviewResponseSchema.parse({
        order,
        action: "reject",
        sessionId,
        status: sessionId ? "rejected" : undefined,
      });
    }

    const created = await this.createOrderFromDraft({ tenantId, draft, staffId });

    await withTenantTx(async (tx) => {
      await tx
        .update(orders)
        .set({ approvalStatus: "approved", groupSessionId: sessionId ?? null, reviewedAt, reviewedByStaffId: staffId })
        .where(and(eq(orders.tenantId, tenantId), eq(orders.id, created.order.id)));
      await tx.delete(orders).where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)));
      if (sessionId) {
        await tx
          .update(groupOrderSessions)
          .set({
            status: "approved",
            submittedOrderId: created.order.id,
            reviewedAt,
            reviewedByStaffId: staffId,
            rejectionReason: null,
            updatedAt: reviewedAt,
          })
          .where(and(eq(groupOrderSessions.tenantId, tenantId), eq(groupOrderSessions.id, sessionId)));
      }
    });

    await this.logTenantAudit({
      tenantId,
      actor: `staff:${staffId}`,
      event: "order_draft_approved",
      payload: { draftOrderId: orderId, orderId: created.order.id, sessionId },
    });
    return orderDraftReviewResponseSchema.parse({
      order: created.order,
      action: "approve",
      sessionId,
      status: sessionId ? "approved" : undefined,
    });
  }

  /**
   * Staff decision on a submitted group-order draft.
   *
   * Reject: the draft is flagged rejected (its session too) and stays unprinted.
   * Approve: the draft is re-created through the normal `createOrder` pipeline —
   * stock deduction, virtual asporto conto, printing and customer linkage all
   * happen exactly once, only now — then the draft row is removed so it never
   * lingers in the POS/history as a second order.
   */
  async reviewGroupOrderDraft(params: {
    orderId: string;
    staffId: string;
    action: "approve" | "reject";
    reason?: string;
  }): Promise<GroupOrderReviewResponse> {
    const { orderId, staffId, action, reason } = params;
    const tenantId = getTenantIdOrDefault();
    const orderRows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)))
      .limit(1);
    const draft = orderRows[0];
    if (!draft) {
      throw new Error("Group order draft not found");
    }
    if (draft.approvalStatus !== "pending_approval") {
      throw new Error("Group order draft is not pending approval");
    }
    if (!draft.groupSessionId) {
      throw new Error("Group order draft has no session");
    }
    const sessionId = draft.groupSessionId;
    const reviewedAt = new Date();

    if (action === "reject") {
      await withTenantTx(async (tx) => {
        await tx
          .update(orders)
          .set({
            approvalStatus: "rejected",
            // Cancelling keeps a rejected draft out of the POS/kitchen map even
            // if some other query forgets the approvalStatus filter.
            status: "cancelled",
            rejectionReason: reason ?? null,
            reviewedAt,
            reviewedByStaffId: staffId,
          })
          .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)));
        await tx
          .update(groupOrderSessions)
          .set({
            status: "rejected",
            rejectionReason: reason ?? null,
            reviewedAt,
            reviewedByStaffId: staffId,
            updatedAt: reviewedAt,
          })
          .where(and(eq(groupOrderSessions.tenantId, tenantId), eq(groupOrderSessions.id, sessionId)));
      });

      const order = await this.getOrderById(orderId);
      if (!order) {
        throw new Error("Group order draft not found after reject");
      }
      await this.logTenantAudit({
        tenantId,
        actor: `staff:${staffId}`,
        event: "group_order_rejected",
        payload: { sessionId, orderId, reason },
      });
      return groupOrderReviewResponseSchema.parse({ sessionId, status: "rejected", order });
    }

    const created = await this.createOrderFromDraft({ tenantId, draft, staffId });

    await withTenantTx(async (tx) => {
      await tx
        .update(orders)
        .set({ approvalStatus: "approved", groupSessionId: sessionId, reviewedAt, reviewedByStaffId: staffId })
        .where(and(eq(orders.tenantId, tenantId), eq(orders.id, created.order.id)));
      await tx
        .delete(orders)
        .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)));
      await tx
        .update(groupOrderSessions)
        .set({
          status: "approved",
          submittedOrderId: created.order.id,
          reviewedAt,
          reviewedByStaffId: staffId,
          rejectionReason: null,
          updatedAt: reviewedAt,
        })
        .where(and(eq(groupOrderSessions.tenantId, tenantId), eq(groupOrderSessions.id, sessionId)));
    });

    await this.logTenantAudit({
      tenantId,
      actor: `staff:${staffId}`,
      event: "group_order_approved",
      payload: { sessionId, draftOrderId: orderId, orderId: created.order.id },
    });
    return groupOrderReviewResponseSchema.parse({ sessionId, status: "approved", order: created.order });
  }

  /**
   * Authoritative server-side pricing for PUBLIC orders (self-order/takeaway).
   *
   * The client only supplies identifiers and selections. Here we resolve every
   * line against the live catalog (base price), validate modifier selections
   * (they must belong to the item's own groups or its category pools) and
   * recompute the price delta with the shared rules. Sold-out/inactive items
   * and unknown options are rejected. Returns priced `orderItemSchema`-shaped
   * lines plus the recomputed total — client-sent prices are never trusted.
   */
  private async pricePublicOrderLines(
    tenantId: string,
    lines: PublicOrderLine[],
  ): Promise<{ items: CreateOrderRequest["items"]; total: number; lines: PublicOrderPricedLine[] }> {
    const menu = await this.getPublicMenuForTenantId(tenantId);
    const itemById = new Map(menu.items.map((item) => [item.id, item]));
    const poolsByCategoryId = new Map<string, typeof menu.categoryModifierPools>();
    for (const pool of menu.categoryModifierPools) {
      const categoryIds = pool.categoryIds.length > 0 ? pool.categoryIds : pool.categoryId ? [pool.categoryId] : [];
      for (const categoryId of categoryIds) {
        const existing = poolsByCategoryId.get(categoryId) ?? [];
        existing.push(pool);
        poolsByCategoryId.set(categoryId, existing);
      }
    }

    const pricedLines: PublicOrderPricedLine[] = [];
    const items: CreateOrderRequest["items"] = [];

    for (const line of lines) {
      const menuItem = itemById.get(line.menuItemId);
      if (!menuItem) {
        // Distinguish "never existed" from "exists but is POS-only": a JOLLY
        // item never reaches the public menu (see getPublicMenu), and its
        // price is composed at the POS from the selected halves, so pricing it
        // server-side here would charge 0. Reject explicitly instead of
        // silently selling free.
        const [hidden] = await db
          .select({ id: menuItems.id, name: menuItems.name, isJolly: menuItems.isJolly, isOpenPrice: menuItems.isOpenPrice })
          .from(menuItems)
          .where(and(eq(menuItems.tenantId, tenantId), eq(menuItems.id, line.menuItemId)))
          .limit(1);
        if (hidden && hidden.isJolly === 1) {
          throw new Error(`Public order item '${hidden.name}' is not available for online ordering`);
        }
        // An open-price line has no server-side price either: the waiter types
        // it at the POS, so it can never be ordered online.
        if (hidden && hidden.isOpenPrice === 1) {
          throw new Error(`Public order item '${hidden.name}' is not available for online ordering`);
        }
        throw new Error(`Public order item '${line.menuItemId}' not found in menu`);
      }
      if (menuItem.isSoldOut) {
        throw new Error(`Public order item '${menuItem.name}' is sold out`);
      }

      const categoryPools = menuItem.categoryId ? poolsByCategoryId.get(menuItem.categoryId) ?? [] : [];
      const groupsById = new Map<string, z.infer<typeof modifierGroupSchema>>();
      for (const group of menuItem.modifierGroups) groupsById.set(group.id, group);
      for (const pool of categoryPools) {
        groupsById.set(pool.id, {
          id: pool.id,
          name: pool.name,
          required: false,
          minSelections: 0,
          maxSelections: Math.max(1, pool.options.length),
          multiSelectPriceMode: "sum",
          sortOrder: pool.sortOrder,
          options: pool.options
            // Disabled options are not purchasable, server side too.
            .filter((option) => option.isActive !== false)
            .map((option) => ({
            id: option.id,
            name: option.name || option.componentId || option.id,
            inventoryItemId: option.inventoryItemId,
            referenceId: option.referenceId ?? undefined,
            componentType: option.componentType,
            componentId: option.componentId,
            quantity: option.quantity ?? 1,
            unit: (option.unit as z.infer<typeof modifierOptionSchema>["unit"]) ?? "pz",
            priceDelta: option.priceDelta ?? 0,
            priceMultiplier: option.priceMultiplier ?? undefined,
            isDefault: false,
            isActive: true,
            sortOrder: option.sortOrder ?? 0,
            ingredientOverrides: [],
          })),
        });
      }

      let modifierDelta = 0;
      const selectedModifiers: Array<{ groupId: string; optionId: string }> = [];
      const derivedOverrides: Array<{ ingredientId: string; action: "add" | "remove" }> = [];
      const perGroupSelections = new Map<string, string[]>();
      for (const selection of line.selectedModifiers ?? []) {
        const group = groupsById.get(selection.groupId);
        if (!group) {
          throw new Error(`Modifier group '${selection.groupId}' does not apply to '${menuItem.name}'`);
        }
        const option = group.options.find((candidate) => candidate.id === selection.optionId);
        if (!option) {
          throw new Error(`Modifier option '${selection.optionId}' does not belong to group '${group.name}'`);
        }
        selectedModifiers.push({ groupId: selection.groupId, optionId: selection.optionId });
        const list = perGroupSelections.get(selection.groupId) ?? [];
        list.push(selection.optionId);
        perGroupSelections.set(selection.groupId, list);
        for (const override of option.ingredientOverrides ?? []) {
          if (override.action === "add" || override.action === "replace") {
            derivedOverrides.push({ ingredientId: override.ingredientId, action: "add" });
          } else if (override.action === "remove") {
            derivedOverrides.push({ ingredientId: override.ingredientId, action: "remove" });
          }
        }
      }
      for (const [groupId, optionIds] of perGroupSelections) {
        const group = groupsById.get(groupId)!;
        // basePrice is required for priceMultiplier options (MAXI): without it
        // a "double the price" modifier would silently price at 0 extra.
        modifierDelta += computeGroupModifierDelta(group, optionIds, menuItem.price);
      }

      // The guest may only move ingredients the dish actually shows: the public
      // card renders `menuItem.recipe`, so an override that is not a recipe
      // component is a crafted payload (it would otherwise let a stranger add or
      // strip arbitrary inventory through stock deduction).
      const declaredOverrides = this.normalizeIngredientOverrides(line.ingredientOverrides);
      const recipeComponentIds = new Set((menuItem.recipe ?? []).map((component) => component.componentId));
      for (const override of declaredOverrides) {
        if (!recipeComponentIds.has(override.ingredientId)) {
          throw new Error(`Ingredient override '${override.ingredientId}' does not belong to '${menuItem.name}'`);
        }
      }
      const mergedOverrides = [...declaredOverrides, ...derivedOverrides].filter(
        (entry, index, all) =>
          all.findIndex((candidate) => candidate.ingredientId === entry.ingredientId && candidate.action === entry.action) === index,
      );

      const unitPrice = menuItem.price + modifierDelta;
      const lineTotal = Number((unitPrice * line.quantity).toFixed(2));
      pricedLines.push({
        ...line,
        name: menuItem.name,
        unitPrice,
        modifierPriceDelta: modifierDelta,
        lineTotal,
      });
      items.push({
        id: menuItem.id,
        name: menuItem.name,
        price: unitPrice,
        quantity: line.quantity,
        notes: line.notes,
        ingredientOverrides: mergedOverrides.length > 0 ? mergedOverrides : undefined,
        selectedModifiers: selectedModifiers.length > 0 ? selectedModifiers : undefined,
      });
    }

    const total = Number(pricedLines.reduce((sum, line) => sum + line.lineTotal, 0).toFixed(2));
    return { items, total, lines: pricedLines };
  }

  /** Public menu for a tenant resolved by its id (used by the pricing helper). */
  private async getPublicMenuForTenantId(tenantId: string): Promise<PublicMenuResponse> {
    const tenantRows = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    const tenant = tenantRows[0];
    if (!tenant) {
      throw new Error("Tenant not found for public menu");
    }
    return this.getPublicMenu(tenant.slug);
  }

  async getPublicTakeawayPickupSlots(tenantSlug: string): Promise<z.infer<typeof publicTakeawayPickupSlotsResponseSchema>> {
    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, tenantSlug))
      .limit(1);
    const tenant = tenantRows[0];
    if (!tenant) throw new Error("Tenant not found for pickup slots");

    await this.assertPublicTakeawayEnabled(tenant.id);

    const configRows = await db
      .select()
      .from(tenantModuleConfigs)
      .where(and(eq(tenantModuleConfigs.tenantId, tenant.id), eq(tenantModuleConfigs.moduleKey, "public_takeaway")))
      .limit(1);
    let rawConfig: unknown = {};
    if (configRows[0]?.config) {
      try {
        rawConfig = JSON.parse(configRows[0].config);
      } catch {
        rawConfig = {};
      }
    }
    const config = normalizePublicTakeawayConfig(rawConfig);
    const days = generatePickupDays(config.pickup, new Date(), { includePreviousServiceDay: true });

    return publicTakeawayPickupSlotsResponseSchema.parse({
      timezone: config.pickup.timezone,
      generatedAt: new Date().toISOString(),
      days,
    });
  }

  async createPublicTakeawayOrder(
    tenantSlug: string,
    payload: PublicTakeawayCreateRequest,
    consumerUserId?: string,
  ): Promise<PublicTakeawayCreateResponse> {
    const parsed = publicTakeawayCreateRequestSchema.parse(payload);

    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, tenantSlug))
      .limit(1);
    const tenant = tenantRows[0];
    if (!tenant) {
      throw new Error("Tenant not found for public takeaway");
    }

    await this.assertPublicTakeawayEnabled(tenant.id);

    const takeawayConfigRows = await db
      .select()
      .from(tenantModuleConfigs)
      .where(and(eq(tenantModuleConfigs.tenantId, tenant.id), eq(tenantModuleConfigs.moduleKey, "public_takeaway")))
      .limit(1);
    const configRaw = takeawayConfigRows[0]?.config;
    let rawConfig: unknown = {};
    if (configRaw) {
      try {
        rawConfig = JSON.parse(configRaw);
      } catch {
        rawConfig = {};
      }
    }
    const config = normalizePublicTakeawayConfig(rawConfig);

    const itemCount = parsed.items.reduce((sum, item) => sum + item.quantity, 0);
    if (itemCount > config.maxItems) {
      throw new Error(`Takeaway max items exceeded (${config.maxItems})`);
    }

    if (config.pickupEtaRequired && !parsed.pickupEta) {
      throw new Error("Takeaway pickup ETA is required");
    }
    if (parsed.pickupEta && config.pickup.enabled && !pickupSlotIsAvailable(config.pickup, parsed.pickupEta)) {
      throw new Error("Selected pickup time is not available");
    }

    if (!config.allowNotes && parsed.notes) {
      throw new Error("Takeaway notes are disabled for this tenant");
    }

    const staffId = await this.resolveSelfOrderStaffId(tenant.id);
    const requestedLines: PublicOrderLine[] = parsed.items.map((item) => ({
      menuItemId: item.id,
      quantity: item.quantity,
      notes: item.notes,
      ingredientOverrides: item.ingredientOverrides,
      selectedModifiers: item.selectedModifiers,
    }));
    const priced = await this.pricePublicOrderLines(tenant.id, requestedLines);

    if (priced.total < config.minOrderAmount) {
      throw new Error(`Takeaway minimum order is ${config.minOrderAmount.toFixed(2)}`);
    }
    const payment = config.payment.provider === "flatpay" && config.payment.linkUrl
      ? {
          required: config.payment.requireBeforePickup,
          provider: "flatpay" as const,
          status: config.payment.requireBeforePickup ? "unpaid" as const : "not_required" as const,
          linkUrl: config.payment.linkUrl,
          label: config.payment.label,
          note: config.payment.note,
          amount: priced.total,
        }
      : null;

    // A public takeaway order is a DRAFT: exactly like a group order, nothing is
    // printed, deducted, sent to the kitchen or charged until a waiter/admin
    // approves it (see `reviewPendingOrderDraft`). Everything below only records
    // the guest's request; the lines were already re-priced server-side above.
    const ticketNumber = makeTicketNumber("TA");
    const draftOrder: Order = orderSchema.parse({
      id: crypto.randomUUID(),
      orderType: "takeaway",
      ticketNumber,
      customerName: parsed.customerName,
      customerPhone: parsed.customerPhone,
      scheduledFor: parsed.pickupEta,
      items: priced.items,
      total: priced.total,
      status: "pending",
      timestamp: new Date().toISOString(),
      staffId,
      approvalStatus: "pending_approval",
      paymentStatus: payment?.status ?? "not_required",
      paymentProvider: payment?.provider,
      notes: parsed.notes,
    });

    await withTenantTx(async (tx) => {
      await tx.insert(orders).values({
        id: draftOrder.id,
        tenantId: tenant.id,
        orderType: draftOrder.orderType,
        tableNumber: null,
        ticketNumber: draftOrder.ticketNumber ?? null,
        customerName: draftOrder.customerName ?? null,
        customerId: null,
        customerPhone: parsed.customerPhone ?? null,
        pickupEta: parsed.pickupEta ? new Date(parsed.pickupEta) : null,
        total: String(draftOrder.total),
        status: draftOrder.status,
        timestamp: new Date(draftOrder.timestamp),
        staffId: draftOrder.staffId,
        approvalStatus: "pending_approval",
        paymentStatus: draftOrder.paymentStatus,
        paymentProvider: draftOrder.paymentProvider ?? null,
        notes: parsed.notes ?? null,
      });

      for (const item of draftOrder.items) {
        await tx.insert(orderItems).values({
          tenantId: tenant.id,
          orderId: draftOrder.id,
          menuItemId: item.id,
          name: item.name,
          price: String(item.price),
          quantity: item.quantity,
          ingredientOverrides: JSON.stringify(item.ingredientOverrides ?? []),
          notes: item.notes ?? null,
          selectedModifiers: JSON.stringify(item.selectedModifiers ?? []),
          round: item.round ?? null,
        });
      }
    });

    if (consumerUserId) {
      await this.consumerRepo.linkConsumerToOrder(tenant.id, draftOrder.id, consumerUserId);
    }

    const trackingToken = crypto.randomBytes(24).toString("hex");
    const trackingHash = this.hashTakeawayTrackingToken(trackingToken);
    const expiresAt = new Date(Date.now() + this.takeawayTrackingTtlMinutes * 60_000);

    await db.insert(publicTakeawayTrackingSessions).values({
      id: `pubtrk_${draftOrder.id}`,
      tenantId: tenant.id,
      orderId: draftOrder.id,
      tokenHash: trackingHash,
      expiresAt,
      createdAt: new Date(),
      revokedAt: null,
    });

    return publicTakeawayCreateResponseSchema.parse({
      order: draftOrder,
      trackingToken,
      trackingUrl: `/api/public/${tenant.slug}/takeaway/orders/${draftOrder.id}/track?token=${trackingToken}`,
      payment,
    });
  }

  async getPublicTakeawayTracking(
    tenantSlug: string,
    orderId: string,
    trackingToken: string,
  ): Promise<PublicTakeawayTrackingResponse> {
    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, tenantSlug))
      .limit(1);
    const tenant = tenantRows[0];
    if (!tenant) {
      throw new Error("Tenant not found for takeaway tracking");
    }

    await this.assertPublicTakeawayEnabled(tenant.id);

    const sessionId = `pubtrk_${orderId}`;
    const trackingHash = this.hashTakeawayTrackingToken(trackingToken);
    const sessionRows = await db
      .select()
      .from(publicTakeawayTrackingSessions)
      .where(
        and(
          eq(publicTakeawayTrackingSessions.tenantId, tenant.id),
          eq(publicTakeawayTrackingSessions.id, sessionId),
          eq(publicTakeawayTrackingSessions.orderId, orderId),
          eq(publicTakeawayTrackingSessions.tokenHash, trackingHash),
          isNull(publicTakeawayTrackingSessions.revokedAt),
        ),
      )
      .limit(1);
    const session = sessionRows[0];
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      throw new Error("Takeaway tracking token invalid or expired");
    }

    const orderRows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, tenant.id), eq(orders.id, orderId), eq(orders.orderType, "takeaway")))
      .limit(1);
    const row = orderRows[0];
    if (!row) {
      throw new Error("Takeaway order not found");
    }

    const itemsRows = await db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.tenantId, tenant.id), eq(orderItems.orderId, orderId)));

    const configRows = await db
      .select()
      .from(tenantModuleConfigs)
      .where(and(eq(tenantModuleConfigs.tenantId, tenant.id), eq(tenantModuleConfigs.moduleKey, "public_takeaway")))
      .limit(1);
    let rawConfig: unknown = {};
    if (configRows[0]?.config) {
      try {
        rawConfig = JSON.parse(configRows[0].config);
      } catch {
        rawConfig = {};
      }
    }
    const config = normalizePublicTakeawayConfig(rawConfig);
    const payment = config.payment.provider === "flatpay" && config.payment.linkUrl
      ? {
          required: config.payment.requireBeforePickup,
          provider: "flatpay" as const,
          status: row.paymentStatus === "paid"
            ? "paid" as const
            : row.paymentStatus === "not_required"
              ? "not_required" as const
              : "unpaid" as const,
          linkUrl: config.payment.linkUrl,
          label: config.payment.label,
          note: config.payment.note,
          amount: Number(row.total),
        }
      : null;

    const order = orderSchema.parse({
      id: row.id,
      orderType: row.orderType,
      table: row.tableNumber ?? undefined,
      ticketNumber: row.ticketNumber ?? undefined,
      customerName: row.customerName ?? undefined,
      customerId: row.customerId ?? undefined,
      customerPhone: row.customerPhone ?? undefined,
      scheduledFor: row.pickupEta?.toISOString(),
      items: itemsRows.map((item) => ({
        id: item.menuItemId,
        orderItemId: item.id,
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity,
        ingredientOverrides: parseIngredientOverrides(item.ingredientOverrides),
        selectedModifiers: parseSelectedModifiers(item.selectedModifiers),
        round: item.round ?? undefined,
      })),
      total: Number(row.total),
      status: row.status,
      timestamp: row.timestamp.toISOString(),
      staffId: row.staffId,
      // The guest must be able to tell "received" from "not confirmed yet":
      // a public takeaway order stays a draft until staff approves it.
      approvalStatus: row.approvalStatus,
      rejectionReason: row.rejectionReason ?? undefined,
      paymentStatus: row.paymentStatus,
      paymentProvider: row.paymentProvider ?? undefined,
      paymentReference: row.paymentReference ?? undefined,
      paidAt: row.paidAt?.toISOString(),
      notes: row.notes ?? undefined,
    });

    return publicTakeawayTrackingResponseSchema.parse({ order, payment });
  }

  async trackPublicFunnelEvent(tenantSlug: string, payload: PublicFunnelEventRequest): Promise<void> {
    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, tenantSlug))
      .limit(1);
    const tenant = tenantRows[0];
    if (!tenant) {
      throw new Error("Tenant not found for public funnel tracking");
    }

    await db.insert(tenantAuditLogs).values({
      id: `tal_${crypto.randomUUID()}`,
      tenantId: tenant.id,
      actor: "public",
      event: payload.event,
      payload: JSON.stringify(payload.details ?? {}),
      createdAt: new Date(),
    });
  }

  async rotateSelfOrderSessionForTable(tableId: string): Promise<SelfOrderSessionRotateResponse | null> {
    const tenantId = getTenantIdOrDefault();
    await this.assertSelfOrderPublicEnabled(tenantId);

    const tableRows = await db
      .select()
      .from(tables)
      .where(and(eq(tables.tenantId, tenantId), eq(tables.id, tableId), eq(tables.isActive, 1)))
      .limit(1);
    const table = tableRows[0];
    if (!table) {
      return null;
    }

    const token = crypto.randomBytes(24).toString("hex");
    const tokenHash = this.hashSelfOrderToken(token);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.selfOrderTokenTtlMinutes * 60_000);

    await db.transaction(async (tx) => {
      await tx
        .update(selfOrderSessions)
        .set({ isActive: 0, updatedAt: now })
        .where(and(eq(selfOrderSessions.tenantId, tenantId), eq(selfOrderSessions.tableId, tableId), eq(selfOrderSessions.isActive, 1)));

      await tx.insert(selfOrderSessions).values({
        id: `sos_${crypto.randomUUID()}`,
        tenantId,
        tableId,
        tokenHash,
        expiresAt,
        isActive: 1,
        createdAt: now,
        updatedAt: now,
      });
    });

    const tenantRows = await db.select({ slug: tenants.slug }).from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    const tenantSlug = tenantRows[0]?.slug ?? tenantId;
    const publicUrl = `/${tenantSlug}/self-order/${token}`;
    return selfOrderSessionRotateResponseSchema.parse({
      tableId: table.id,
      tableNumber: table.number,
      token,
      expiresAt: expiresAt.toISOString(),
      publicUrl,
    });
  }

  async resolveSelfOrderSessionByToken(token: string, tenantSlug: string): Promise<SelfOrderResolveResponse> {
    const tokenHash = this.hashSelfOrderToken(token);
    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, tenantSlug))
      .limit(1);
    const tenant = tenantRows[0];
    if (!tenant) {
      throw new Error("Tenant not found for self order");
    }

    await this.assertSelfOrderPublicEnabled(tenant.id);

    const now = new Date();
    const sessionRows = await db
      .select()
      .from(selfOrderSessions)
      .where(
        and(
          eq(selfOrderSessions.tenantId, tenant.id),
          eq(selfOrderSessions.tokenHash, tokenHash),
          eq(selfOrderSessions.isActive, 1),
          gt(selfOrderSessions.expiresAt, now),
        ),
      )
      .limit(1);
    const session = sessionRows[0];
    if (!session) {
      throw new Error("Self order session not found or expired");
    }

    const tableRows = await db
      .select()
      .from(tables)
      .where(and(eq(tables.tenantId, tenant.id), eq(tables.id, session.tableId), eq(tables.isActive, 1)))
      .limit(1);
    const table = tableRows[0];
    if (!table) {
      throw new Error("Table not found for self order session");
    }

    const menu = await this.getPublicMenu(tenantSlug);
    return selfOrderResolveResponseSchema.parse({
      session: {
        tableId: table.id,
        tableNumber: table.number,
        expiresAt: session.expiresAt.toISOString(),
      },
      menu,
    });
  }

  async createSelfOrder(
    tenantSlug: string,
    payload: SelfOrderCreateRequest,
    consumerUserId?: string,
  ): Promise<SelfOrderCreateResponse> {
    const parsed = selfOrderCreateRequestSchema.parse(payload);

    const tenantRows = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, tenantSlug))
      .limit(1);
    const tenant = tenantRows[0];
    if (!tenant) {
      throw new Error("Tenant not found for self order");
    }

    await this.assertSelfOrderPublicEnabled(tenant.id);

    const tokenHash = this.hashSelfOrderToken(parsed.token);
    const now = new Date();
    const sessionRows = await db
      .select()
      .from(selfOrderSessions)
      .where(
        and(
          eq(selfOrderSessions.tenantId, tenant.id),
          eq(selfOrderSessions.tokenHash, tokenHash),
          eq(selfOrderSessions.isActive, 1),
          gt(selfOrderSessions.expiresAt, now),
        ),
      )
      .limit(1);
    const session = sessionRows[0];
    if (!session) {
      throw new Error("Self order session not found or expired");
    }

    const tableRows = await db
      .select()
      .from(tables)
      .where(and(eq(tables.tenantId, tenant.id), eq(tables.id, session.tableId), eq(tables.isActive, 1)))
      .limit(1);
    const table = tableRows[0];
    if (!table) {
      throw new Error("Table not found for self order session");
    }

    const selfOrderStaffId = await this.resolveSelfOrderStaffId(tenant.id);

    const requestedLines: PublicOrderLine[] = parsed.items.map((item) => ({
      menuItemId: item.id,
      quantity: item.quantity,
      notes: item.notes,
      ingredientOverrides: item.ingredientOverrides,
      selectedModifiers: item.selectedModifiers,
    }));
    const priced = await this.pricePublicOrderLines(tenant.id, requestedLines);

    const tableKey = table.number;
    const order = await this.createOrder({
      orderType: "dine_in",
      table: tableKey,
      items: priced.items,
      total: priced.total,
      customerName: parsed.customerName,
      customerPhone: parsed.customerPhone,
      staffId: selfOrderStaffId,
    });

    if (consumerUserId) {
      await this.consumerRepo.linkConsumerToOrder(tenant.id, order.order.id, consumerUserId);
    }

    return selfOrderCreateResponseSchema.parse({
      order: order.order,
      sessionExpiresAt: session.expiresAt.toISOString(),
    });
  }


  async listInventoryAudit(inventoryId: string, limit = 50, offset = 0): Promise<{
    items: Array<{
      id: string;
      tenantId: string;
      inventoryId: string;
      field: string;
      oldValue: string | null;
      newValue: string | null;
      changedBy: string | null;
      createdAt: string;
    }>;
    total: number;
  }> {
    const tenantId = getTenantIdOrDefault();
    const conditions: SQL[] = [
      eq(inventoryAudit.tenantId, tenantId),
      eq(inventoryAudit.inventoryId, inventoryId),
    ];

    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(inventoryAudit)
      .where(and(...conditions));
    const total = countResult[0]?.count ?? 0;

    const rows = await db
      .select()
      .from(inventoryAudit)
      .where(and(...conditions))
      .orderBy(desc(inventoryAudit.createdAt))
      .limit(limit)
      .offset(offset);

    return {
      items: rows.map((r) => ({
        id: r.id,
        tenantId: r.tenantId,
        inventoryId: r.inventoryId,
        field: r.field,
        oldValue: r.oldValue,
        newValue: r.newValue,
        changedBy: r.changedBy,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
    };
  }


  /**
   * Public order creation. The whole order + stock + table mutation is one
   * transaction; print jobs are created immediately after it, exactly as
   * before. `createOrderTx` is also used by the ghost-order commit so that a
   * draft can become an order atomically with its own deletion.
   */
  async createOrder(payload: CreateOrderRequest): Promise<{ order: Order; inventory: Ingredient[] }> {
    const parsed = createOrderRequestSchema.parse(payload);
    const result = await withTenantTx((tx) => this.createOrderTx(parsed, tx, { skipPrint: true }));
    await this.enqueuePrintJobsSafely(result.order);
    return result;
  }

  /**
   * Transactional core of order creation. It deliberately does NOT print:
   * callers decide when to enqueue station tickets (normal send: immediately
   * after commit; ghost commit: after the draft has been marked committed).
   */
  private async createOrderTx(
    payload: CreateOrderRequest,
    tx: DbClient,
    options: { skipPrint?: boolean } = {},
  ): Promise<{ order: Order; inventory: Ingredient[] }> {
    const parsed = createOrderRequestSchema.parse(payload);
    const tenantId = getTenantIdOrDefault();
    const orderType: OrderType = parsed.orderType ?? "dine_in";

    if (orderType === "dine_in" && !parsed.table) {
      throw new Error("Per un ordine in sala serve un tavolo.");
    }

    await this.validateCourseRoundsOrder(orderType, parsed.items);

    let customerRecord: typeof customers.$inferSelect | null = null;
    if (orderType === "takeaway" || orderType === "delivery") {
      if (!parsed.customerId && !parsed.customerName) {
        throw new Error("Per asporto e consegna serve un cliente o un nome.");
      }

      if (parsed.customerId) {
        const rows = await db
          .select()
          .from(customers)
          .where(and(eq(customers.tenantId, tenantId), eq(customers.id, parsed.customerId)))
          .limit(1);
        customerRecord = rows[0] ?? null;
        if (!customerRecord) {
          throw new Error("Cliente non trovato.");
        }
      } else if (parsed.customerName) {
        customerRecord = await this.customerRepo.createOrReuseCustomer({
          fullName: parsed.customerName,
          ...(parsed.customerPhone ? { phone: parsed.customerPhone } : {}),
        });
      }
    }

    const isVirtualOrder = orderType === "takeaway" || orderType === "delivery";
    // 6 cifre casuali, non le ultime 4 del timestamp (che si ripetevano ogni 10 s).
    const ticketNumber =
      orderType === "takeaway"
        ? makeTicketNumber("TA")
        : orderType === "delivery"
          ? makeTicketNumber("DL")
          : undefined;

    // Non-dine-in orders attach to a hidden virtual "conto" table so the table
    // payment stack (closeTable / split / pay-items) can settle them. When the
    // caller passes an existing virtual table number we reuse it (adding items
    // to an open asporto/delivery); otherwise we open a new one keyed by ticket.
    const requestedVirtualTable = isVirtualOrder ? parsed.table?.trim() : undefined;
    const virtualTableNumber = isVirtualOrder
      ? requestedVirtualTable && requestedVirtualTable.length > 0
        ? requestedVirtualTable
        : ticketNumber
      : undefined;

    // ─── Serializzazione con la cassa (audit A1) ─────────────────────────────
    // `closeTable`/`settleTable`/`paySelectedItems` lockano la riga `tables`.
    // Senza lo stesso lock qui, una portata inviata mentre la cassa sta
    // chiudendo non entra nel conteggio (la sua riga non è ancora visibile) e
    // lo scontrino esce senza quella consumazione. Il lock va preso PRIMA di
    // inserire l'ordine, così una delle due transazioni aspetta l'altra.
    // Il guard "il tavolo esiste" viene eseguito qui, nello stesso punto.
    let lockedTableId: string | null = null;
    if (orderType === "dine_in" && parsed.table) {
      const targetRows = await tx
        .select({ id: tables.id })
        .from(tables)
        .where(and(eq(tables.tenantId, tenantId), eq(tables.number, parsed.table), eq(tables.isActive, 1)))
        .limit(1);
      if (targetRows.length === 0) {
        throw new Error(`Tavolo "${parsed.table}" non trovato`);
      }
      lockedTableId = targetRows[0].id;
      await lockTableTx(tx, tenantId, lockedTableId);
    } else if (isVirtualOrder && virtualTableNumber) {
      // Se il conto esiste già (aggiunta voci) si locka la sua riga; se è nuovo
      // non c'è nulla da lockare — il lock arriva con l'insert del tavolo.
      const existingRows = requestedVirtualTable
        ? await tx
            .select({ id: tables.id })
            .from(tables)
            .where(and(eq(tables.tenantId, tenantId), eq(tables.number, virtualTableNumber), eq(tables.isActive, 1)))
            .limit(1)
        : [];
      if (existingRows.length > 0) {
        lockedTableId = existingRows[0].id;
        await lockTableTx(tx, tenantId, lockedTableId);
      }
    }

    const order: Order = orderSchema.parse({
      ...parsed,
      id: crypto.randomUUID(),
      orderType,
      table: orderType === "dine_in" ? parsed.table : virtualTableNumber,
      ticketNumber,
      customerName: customerRecord?.fullName ?? parsed.customerName,
      customerId: customerRecord?.id ?? parsed.customerId,
      customerPhone: customerRecord?.phone ?? parsed.customerPhone,
      scheduledFor: parsed.pickupEta,
      status: "pending",
      timestamp: new Date().toISOString(),
    });

    const updatedInventory = await (async () => {
      await tx.insert(orders).values({
        id: order.id,
        tenantId,
        orderType: order.orderType,
        tableNumber: order.table ?? null,
        ticketNumber: order.ticketNumber ?? null,
        customerName: order.customerName ?? null,
        customerId: order.customerId ?? null,
        customerPhone: parsed.customerPhone ?? null,
        pickupEta: parsed.pickupEta ? new Date(parsed.pickupEta) : null,
        total: String(order.total),
        status: order.status,
        timestamp: new Date(order.timestamp),
        staffId: order.staffId,
        paymentStatus: order.paymentStatus ?? "not_required",
        paymentProvider: order.paymentProvider ?? null,
        paymentReference: order.paymentReference ?? null,
        paidAt: order.paidAt ? new Date(order.paidAt) : null,
        notes: order.notes ?? null,
      });

      const insertedOrderItems: Array<{ id: number; menuItemId: string }> = [];
      for (const item of order.items) {
        const [insertedItem] = await tx.insert(orderItems).values({
          tenantId,
          orderId: order.id,
          menuItemId: item.id,
          name: item.name,
          price: String(item.price),
          quantity: item.quantity,
          ingredientOverrides: JSON.stringify(item.ingredientOverrides ?? []),
          notes: item.notes ?? null,
          selectedModifiers: JSON.stringify(item.selectedModifiers ?? []),
          round: item.round ?? null,
        }).returning({ id: orderItems.id, menuItemId: orderItems.menuItemId });
        if (!insertedItem) throw new Error("Failed to persist order item");
        insertedOrderItems.push(insertedItem);
      }

      if (order.orderType === "dine_in" && lockedTableId) {
        // `currentOrderId` anche in sala: senza puntatore la guardia di
        // cancellazione tavolo non vedeva il conto aperto.
        await occupyTableTx(tx, tenantId, lockedTableId, order.id);
      } else if (isVirtualOrder && virtualTableNumber) {
        // Riuso SOLO se il conto è stato indicato esplicitamente dal client:
        // un numero auto-generato che collide non deve fondere due clienti.
        await openOrReuseVirtualContoTx(tx, tenantId, virtualTableNumber, order.id, {
          reuseExisting: Boolean(requestedVirtualTable),
        });
      }

      const menuIds = [...new Set(order.items.map((item) => item.id))];
      const orderedMenuRows =
        menuIds.length > 0
          ? await tx
              .select({ id: menuItems.id, name: menuItems.name, isActive: menuItems.isActive })
              .from(menuItems)
              .where(and(eq(menuItems.tenantId, tenantId), inArray(menuItems.id, menuIds)))
          : [];

      const menuNameById = new Map(orderedMenuRows.map((row) => [row.id, row.name]));

      if (orderedMenuRows.length !== menuIds.length) {
        const foundIds = new Set(orderedMenuRows.map((row) => row.id));
        const missingId = menuIds.find((id) => !foundIds.has(id));
        const itemName = order.items.find((i) => i.id === missingId)?.name ?? missingId ?? "unknown";
        throw new Error(`Menu item "${itemName}" (${missingId ?? "unknown"}) not found in catalog`);
      }

      const inactiveMenuItem = orderedMenuRows.find((row) => row.isActive !== 1);
      if (inactiveMenuItem) {
        throw new Error(`Menu item "${inactiveMenuItem.name}" (${inactiveMenuItem.id}) is not active`);
      }

      const canonicalComponents =
        menuIds.length > 0
          ? await tx
              .select()
              .from(menuItemComponents)
              .where(and(eq(menuItemComponents.tenantId, tenantId), inArray(menuItemComponents.menuItemId, menuIds)))
          : [];

      // Load modifier options with inventoryItemId for selectedModifiers deduction
      const modifierOptionIds = new Set<string>();
      for (const item of order.items) {
        for (const mod of item.selectedModifiers ?? []) {
          modifierOptionIds.add(mod.optionId);
        }
      }

      let modifierOptionsByOptionId = new Map<string, { inventoryItemId: string | null; componentType: "ingredient" | "prep" | "bom"; componentId: string | null; quantity: number; unit: string }>();
      if (modifierOptionIds.size > 0) {
        const modOptionRows = await tx
          .select({ id: menuModifierOptions.id, inventoryItemId: menuModifierOptions.inventoryItemId, componentType: menuModifierOptions.componentType, componentId: menuModifierOptions.componentId, quantity: menuModifierOptions.quantity, unit: menuModifierOptions.unit })
          .from(menuModifierOptions)
          .where(
            and(
              eq(menuModifierOptions.tenantId, tenantId),
              inArray(menuModifierOptions.id, [...modifierOptionIds]),
            ),
          );
        modifierOptionsByOptionId = new Map(
          modOptionRows.map((row) => [row.id, { inventoryItemId: row.inventoryItemId, componentType: (row.componentType as "ingredient" | "prep" | "bom") ?? "ingredient", componentId: row.componentId, quantity: Number(row.quantity ?? 1), unit: (row.unit as string) ?? "pz" }]),
        );
      }

      // Load category pool options with canonical component reference.
      let poolOptionsByOptionId = new Map<string, { inventoryItemId: string | null; componentType: "ingredient" | "prep" | "bom"; componentId: string | null; quantity: number; unit: string }>();
      if (modifierOptionIds.size > 0) {
        const poolOptionRows = await tx
          .select({ id: categoryModifierPoolOptions.id, inventoryItemId: categoryModifierPoolOptions.inventoryItemId, componentType: categoryModifierPoolOptions.componentType, componentId: categoryModifierPoolOptions.componentId, quantity: categoryModifierPoolOptions.quantity, unit: categoryModifierPoolOptions.unit })
          .from(categoryModifierPoolOptions)
          .where(
            and(
              eq(categoryModifierPoolOptions.tenantId, tenantId),
              inArray(categoryModifierPoolOptions.id, [...modifierOptionIds]),
            ),
          );
        poolOptionsByOptionId = new Map(
          poolOptionRows.map((row) => [row.id, { inventoryItemId: row.inventoryItemId, componentType: (row.componentType as "ingredient" | "prep" | "bom") ?? "ingredient", componentId: row.componentId, quantity: Number(row.quantity ?? 1), unit: row.unit ?? "pz" }]),
        );
      }

      const overridesByOptionId = new Map<string, Array<{ ingredientId: string; action: string }>>();
      if (modifierOptionIds.size > 0) {
        const overrideRows = await tx
          .select()
          .from(menuModifierOptionOverrides)
          .where(
            and(
              eq(menuModifierOptionOverrides.tenantId, tenantId),
              inArray(menuModifierOptionOverrides.optionId, [...modifierOptionIds]),
            ),
          );
        for (const row of overrideRows) {
          const existing = overridesByOptionId.get(row.optionId) ?? [];
          existing.push({ ingredientId: row.ingredientId, action: row.action });
          overridesByOptionId.set(row.optionId, existing);
        }
      }

      const enabledModules = await this.getEnabledModulesRows(tenantId);
      // Stock tracking (recipe/BoM explosion, shortage checks, deductions and
      // stock movements) is active only for the complex "inventory" module.
      // In "simple_catalog" mode orders are recorded without touching stock, so
      // a tenant can operate without maintaining ingredients/BoM.
      const stockTrackingEnabled = isStockTrackingEnabled(enabledModules);

      const modifierBomIds = [
        ...[...modifierOptionsByOptionId.values()].filter((option) => option.componentType === "bom").map((option) => option.componentId),
        ...[...poolOptionsByOptionId.values()].filter((option) => option.componentType === "bom").map((option) => option.componentId),
      ];
      const bomIds = [...new Set(canonicalComponents
        .filter((component) => component.componentType === "bom")
        .map((component) => component.componentId)
        .concat(modifierBomIds.filter((id): id is string => Boolean(id))))];
      let bomRows: BomRow[] = [];
      let bomComponentRows: BomComponentRow[] = [];

      if (bomIds.length > 0) {
        // Fetch BOMs and components, then recursively fetch any nested BOMs
        const visitedBomIds = new Set<string>();
        const pendingBomIds = [...bomIds];

        while (pendingBomIds.length > 0) {
          const batch = pendingBomIds.splice(0);
          for (const id of batch) visitedBomIds.add(id);

          const [rows, componentRows] = await Promise.all([
            tx.select().from(bomItems).where(and(eq(bomItems.tenantId, tenantId), inArray(bomItems.id, batch))),
            tx.select().from(bomComponents).where(and(eq(bomComponents.tenantId, tenantId), inArray(bomComponents.bomId, batch))),
          ]);

          bomRows.push(...rows);
          bomComponentRows.push(...componentRows);

          // Discover nested BOM references
          for (const comp of componentRows) {
            if (comp.componentType === "bom" && !visitedBomIds.has(comp.componentId)) {
              pendingBomIds.push(comp.componentId);
            }
          }
        }
      }

      const canonicalIngredientsByMenuId = new Map<string, Array<{ ingredientId: string; quantity: number }>>();
      const canonicalPrepsByMenuId = new Map<string, Array<{ prepItemId: string; quantity: number }>>();
      const canonicalBomsByMenuId = new Map<string, Array<{ bomId: string; quantity: number }>>();
      for (const component of canonicalComponents) {
        if (component.componentType === "ingredient") {
          const existing = canonicalIngredientsByMenuId.get(component.menuItemId) ?? [];
          existing.push({ ingredientId: component.componentId, quantity: Number(component.quantity) });
          canonicalIngredientsByMenuId.set(component.menuItemId, existing);
        } else if (component.componentType === "prep") {
          const existing = canonicalPrepsByMenuId.get(component.menuItemId) ?? [];
          existing.push({ prepItemId: component.componentId, quantity: Number(component.quantity) });
          canonicalPrepsByMenuId.set(component.menuItemId, existing);
        } else if (component.componentType === "bom") {
          const existing = canonicalBomsByMenuId.get(component.menuItemId) ?? [];
          existing.push({ bomId: component.componentId, quantity: Number(component.quantity) });
          canonicalBomsByMenuId.set(component.menuItemId, existing);
        }
      }

      const consumptionByIngredient = new Map<string, number>();
      const consumptionByPrep = new Map<string, number>();
      const bomById = new Map<string, BomRow>(bomRows.map((row) => [row.id, row]));
      const bomComponentsById = new Map<string, BomComponentRow[]>();
      for (const component of bomComponentRows) {
        const existing = bomComponentsById.get(component.bomId) ?? [];
        existing.push(component);
        bomComponentsById.set(component.bomId, existing);
      }
      const modifierPrepRows = await tx
        .select({ id: prepItems.id, outputUnit: prepItems.outputUnit })
        .from(prepItems)
        .where(eq(prepItems.tenantId, tenantId));
      const modifierPrepUnitById = new Map(modifierPrepRows.map((row) => [row.id, row.outputUnit]));
      const inventoryRowsForValidation = await tx.select().from(inventory).where(eq(inventory.tenantId, tenantId));
      const inventoryNameById = new Map(inventoryRowsForValidation.map((row) => [row.id, row.name]));
      const inventoryUnitById = new Map(inventoryRowsForValidation.map((row) => [row.id, row.unit as string]));
      const untrackedIngredientIds = new Set(
        inventoryRowsForValidation.filter((row) => row.isStockTracked === 0).map((row) => row.id),
      );

      const conversionRows = await tx
        .select()
        .from(inventoryUnitConversions)
        .where(eq(inventoryUnitConversions.tenantId, tenantId));
      const conversionsByInventoryId = new Map<string, Array<{ fromUnit: string; toUnit: string; factor: number }>>();
      for (const row of conversionRows) {
        const existing = conversionsByInventoryId.get(row.inventoryId) ?? [];
        existing.push({ fromUnit: row.fromUnit, toUnit: row.toUnit, factor: Number(row.factor) });
        conversionsByInventoryId.set(row.inventoryId, existing);
      }

      for (const item of order.items) {
        const baseIngredients = canonicalIngredientsByMenuId.get(item.id) ?? [];
        const removedIngredientIds = new Set(
          (item.ingredientOverrides ?? []).filter((entry) => entry.action === "remove").map((entry) => entry.ingredientId),
        );
        const addedIngredientIds = (item.ingredientOverrides ?? [])
          .filter((entry) => entry.action === "add")
          .map((entry) => entry.ingredientId);

        for (const ingredientId of addedIngredientIds) {
          // Stock tracking off (inventory module disabled, e.g. simple_catalog):
          // there is nothing to resolve these ids against — pool options carry
          // free-text names ("Bufala") instead of inventory ids, so validating
          // them here rejected every order that added a topping. Every reader of
          // the consumption maps lives inside a `stockTrackingEnabled` block
          // below, so skipping is safe.
          if (!stockTrackingEnabled) continue;
          // Added pool options can reference a prep (componentId) or an
          // inventory ingredient. Route prep adds to the prep consumption map
          // (one unit in the prep's own output unit); ingredient adds resolve
          // the custom pz→unit conversion so we never scale raw kg per add.
          if (modifierPrepUnitById.has(ingredientId)) {
            const current = consumptionByPrep.get(ingredientId) ?? 0;
            consumptionByPrep.set(ingredientId, current + 1 * item.quantity);
            continue;
          }
          if (!inventoryNameById.has(ingredientId)) {
            const menuName = menuNameById.get(item.id) ?? item.name;
            throw new Error(`Ingredient ${ingredientId} not found in inventory (added to "${menuName}")`);
          }
          const ingredientUnit = inventoryUnitById.get(ingredientId) ?? "kg";
          const conversions = conversionsByInventoryId.get(ingredientId) ?? [];
          const conv = conversions.find((c) => c.fromUnit === "pz" && c.toUnit === ingredientUnit);
          const addQty = conv ? 1 * conv.factor : 1;
          const current = consumptionByIngredient.get(ingredientId) ?? 0;
          consumptionByIngredient.set(ingredientId, current + addQty * item.quantity);
        }

        for (const { ingredientId, quantity } of baseIngredients) {
          if (removedIngredientIds.has(ingredientId)) {
            continue;
          }
          const current = consumptionByIngredient.get(ingredientId) ?? 0;
          consumptionByIngredient.set(ingredientId, current + quantity * item.quantity);
        }

        for (const mod of item.selectedModifiers ?? []) {
          const modOption = modifierOptionsByOptionId.get(mod.optionId);
          const poolOption = poolOptionsByOptionId.get(mod.optionId);
          const componentType = modOption?.componentType ?? poolOption?.componentType ?? "ingredient";
          const componentId = modOption?.componentId ?? poolOption?.componentId ?? modOption?.inventoryItemId ?? poolOption?.inventoryItemId;
          const modQuantity = modOption?.quantity ?? poolOption?.quantity ?? 1;
          const modUnit = modOption?.unit ?? poolOption?.unit ?? "pz";

          if (componentId && componentType === "ingredient") {
            const ingredientUnit = inventoryUnitById.get(componentId) ?? "kg";
            let consumedQty: number;
            if (modUnit === ingredientUnit) {
              consumedQty = modQuantity;
            } else {
              const conversions = conversionsByInventoryId.get(componentId) ?? [];
              const conv = conversions.find((c) => c.fromUnit === modUnit && c.toUnit === ingredientUnit);
              consumedQty = conv ? modQuantity * conv.factor : modQuantity;
            }
            const current = consumptionByIngredient.get(componentId) ?? 0;
            consumptionByIngredient.set(componentId, current + consumedQty * item.quantity);
          } else if (componentId && componentType === "prep") {
            if (!removedIngredientIds.has(componentId)) {
              const prepUnit = modifierPrepUnitById.get(componentId) ?? modUnit;
              const consumedQty = convertUnit(modQuantity, modUnit, prepUnit) ?? modQuantity;
              const current = consumptionByPrep.get(componentId) ?? 0;
              consumptionByPrep.set(componentId, current + consumedQty * item.quantity);
            }
          } else if (componentId && componentType === "bom") {
            const bomUnit = bomById.get(componentId)?.outputUnit ?? modUnit;
            const consumedQty = convertUnit(modQuantity, modUnit, bomUnit) ?? modQuantity;
            const exploded = this.explodeBomRequirements({
              bomId: componentId,
              multiplier: consumedQty * item.quantity,
              bomById,
              componentsByBomId: bomComponentsById,
            });
            for (const [ingredientId, qty] of exploded.ingredients) {
              consumptionByIngredient.set(ingredientId, (consumptionByIngredient.get(ingredientId) ?? 0) + qty);
            }
            for (const [prepId, qty] of exploded.preps) {
              if (removedIngredientIds.has(prepId)) continue;
              consumptionByPrep.set(prepId, (consumptionByPrep.get(prepId) ?? 0) + qty);
            }
          }

          const overrides = overridesByOptionId.get(mod.optionId) ?? [];
          for (const override of overrides) {
            if (override.action === "add") {
              const current = consumptionByIngredient.get(override.ingredientId) ?? 0;
              consumptionByIngredient.set(override.ingredientId, current + 1 * item.quantity);
            } else if (override.action === "remove") {
              consumptionByIngredient.delete(override.ingredientId);
              consumptionByPrep.delete(override.ingredientId);
            }
          }
        }

        const prepReqs = canonicalPrepsByMenuId.get(item.id) ?? [];
        for (const req of prepReqs) {
          if (removedIngredientIds.has(req.prepItemId)) continue;
          const current = consumptionByPrep.get(req.prepItemId) ?? 0;
          consumptionByPrep.set(req.prepItemId, current + req.quantity * item.quantity);
        }
      }

      const bomByMenuId = new Map<string, Array<{ bomId: string; quantity: number }>>();
      for (const requirement of canonicalComponents) {
        if (requirement.componentType !== "bom") continue;
        const existing = bomByMenuId.get(requirement.menuItemId) ?? [];
        existing.push({ bomId: requirement.componentId, quantity: toNumeric(requirement.quantity) });
        bomByMenuId.set(requirement.menuItemId, existing);
      }

      for (const item of order.items) {
        const removedIngredientIds = new Set(
          (item.ingredientOverrides ?? []).filter((entry) => entry.action === "remove").map((entry) => entry.ingredientId),
        );
        const requirements = bomByMenuId.get(item.id) ?? [];
        for (const requirement of requirements) {
          const exploded = this.explodeBomRequirements({
            bomId: requirement.bomId,
            multiplier: requirement.quantity * item.quantity,
            bomById,
            componentsByBomId: bomComponentsById,
          });

          for (const [ingredientId, qty] of exploded.ingredients) {
            consumptionByIngredient.set(ingredientId, (consumptionByIngredient.get(ingredientId) ?? 0) + qty);
          }
          for (const [prepId, qty] of exploded.preps) {
            if (removedIngredientIds.has(prepId)) continue;
            consumptionByPrep.set(prepId, (consumptionByPrep.get(prepId) ?? 0) + qty);
          }
        }
      }

      const menuNamesByIngredientId = new Map<string, Set<string>>();
      const menuNamesByPrepId = new Map<string, Set<string>>();
      for (const item of order.items) {
        const menuName = menuNameById.get(item.id) ?? item.name;
        const baseIngredients = canonicalIngredientsByMenuId.get(item.id) ?? [];
        for (const { ingredientId } of baseIngredients) {
          const existing = menuNamesByIngredientId.get(ingredientId) ?? new Set();
          existing.add(menuName);
          menuNamesByIngredientId.set(ingredientId, existing);
        }
        const requirements = bomByMenuId.get(item.id) ?? [];
        for (const requirement of requirements) {
          const exploded = this.explodeBomRequirements({
            bomId: requirement.bomId,
            multiplier: requirement.quantity * item.quantity,
            bomById,
            componentsByBomId: bomComponentsById,
          });
          for (const ingredientId of exploded.ingredients.keys()) {
            const existing = menuNamesByIngredientId.get(ingredientId) ?? new Set();
            existing.add(menuName);
            menuNamesByIngredientId.set(ingredientId, existing);
          }
          for (const prepId of exploded.preps.keys()) {
            const existing = menuNamesByPrepId.get(prepId) ?? new Set();
            existing.add(menuName);
            menuNamesByPrepId.set(prepId, existing);
          }
        }
        const prepReqs = canonicalPrepsByMenuId.get(item.id) ?? [];
        for (const req of prepReqs) {
          const existing = menuNamesByPrepId.get(req.prepItemId) ?? new Set();
          existing.add(menuName);
          menuNamesByPrepId.set(req.prepItemId, existing);
        }
      }

      const ingredientIds = [...consumptionByIngredient.keys()];
      if (stockTrackingEnabled && ingredientIds.length > 0) {
        // `orderBy` esplicito: due ordini con gli stessi ingredienti devono
        // acquisire i lock nello STESSO ordine, altrimenti possono incrociarsi
        // e Postgres aborta uno dei due con `deadlock detected`.
        const inventoryRows = await tx
          .select()
          .from(inventory)
          .where(and(eq(inventory.tenantId, tenantId), inArray(inventory.id, ingredientIds)))
          .orderBy(inventory.id)
          .for("update");

        const inventoryMap = new Map(inventoryRows.map((r) => [r.id, r]));

        for (const [ingredientId, consumed] of consumptionByIngredient) {
          if (untrackedIngredientIds.has(ingredientId)) continue;
          const row = inventoryMap.get(ingredientId);
          const ingredientName = row?.name ?? ingredientId;
          const usedBy = [...(menuNamesByIngredientId.get(ingredientId) ?? [])].join(", ");
          const suffix = usedBy ? ` (used by: ${usedBy})` : "";
          if (row && row.isActive !== 1) {
            throw new Error(`Ingredient "${ingredientName}" is not active${suffix}`);
          }
          const currentQty = Number(row?.quantity ?? 0);
          if (currentQty < consumed) {
            throw new Error(
              `Insufficient stock for "${ingredientName}": required ${consumed.toFixed(3)}, available ${currentQty.toFixed(3)}${suffix}`,
            );
          }
        }

        const inventoryUpdates: Array<{ ingredientId: string; newQty: number; currentQty: number; consumed: number }> = [];
        for (const [ingredientId, consumed] of consumptionByIngredient) {
          if (untrackedIngredientIds.has(ingredientId)) continue;
          const row = inventoryMap.get(ingredientId)!;
          const currentQty = Number(row.quantity);
          const newQty = currentQty - consumed;
          inventoryUpdates.push({ ingredientId, newQty, currentQty, consumed });
        }

        if (inventoryUpdates.length > 0) {
          await Promise.all(inventoryUpdates.map((u) =>
            tx.update(inventory)
              .set({ quantity: String(u.newQty) })
              .where(and(eq(inventory.tenantId, tenantId), eq(inventory.id, u.ingredientId)))
          ));

          await tx.insert(stockMovements).values(inventoryUpdates.map((u) => ({
            id: crypto.randomUUID(),
            tenantId,
            ingredientId: u.ingredientId,
            prepItemId: null,
            orderId: order.id,
            movementType: "order_deduction" as const,
            quantity: String(-u.consumed),
            previousQuantity: String(u.currentQty),
            newQuantity: String(u.newQty),
            notes: `Order ${order.id}`,
            staffId: order.staffId ?? null,
          })));
        }
      }

      const canonicalPrepIds = [...new Set(canonicalComponents
        .filter((component) => component.componentType === "prep")
        .map((component) => component.componentId))];
      const canonicalPrepRows = canonicalPrepIds.length > 0
        ? await tx.select({ id: prepItems.id, outputUnit: prepItems.outputUnit })
            .from(prepItems)
            .where(and(eq(prepItems.tenantId, tenantId), inArray(prepItems.id, canonicalPrepIds)))
        : [];
      const canonicalPrepUnitById = new Map(canonicalPrepRows.map((row) => [row.id, row.outputUnit]));
      const canonicalBomUnitById = new Map(bomRows.map((row) => [row.id, row.outputUnit]));

      const canonicalImpactRows = insertedOrderItems.flatMap((insertedItem, itemIndex) => {
        const source = canonicalComponents.filter((component) => component.menuItemId === insertedItem.menuItemId);
        // Keep the returned row paired with its original input position. Using
        // find(menuItemId) is incorrect when an order contains the same menu
        // item on more than one line with different quantities.
        const itemQuantity = order.items[itemIndex]?.quantity ?? 0;
        return source.map((component) => ({
          id: crypto.randomUUID(),
          tenantId,
          orderId: order.id,
          orderItemId: insertedItem.id,
          componentType: component.componentType,
          componentId: component.componentId,
          quantity: String(Number(component.quantity) * itemQuantity),
          unit: component.componentType === "ingredient"
            ? (inventoryRowsForValidation.find((row) => row.id === component.componentId)?.unit ?? "")
            : component.componentType === "prep"
              ? (canonicalPrepUnitById.get(component.componentId) ?? "")
              : (canonicalBomUnitById.get(component.componentId) ?? ""),
        }));
      }).filter((impact) => Number(impact.quantity) > 0 && impact.unit.length > 0
        && !(impact.componentType === "ingredient" && untrackedIngredientIds.has(impact.componentId)));
      if (stockTrackingEnabled && canonicalImpactRows.length > 0) {
        await tx.insert(orderStockImpacts).values(canonicalImpactRows);
      }

      const prepIds = [...consumptionByPrep.keys()];
      if (stockTrackingEnabled && prepIds.length > 0) {
        const prepRows = await tx
          .select()
          .from(prepItems)
          .where(and(eq(prepItems.tenantId, tenantId), inArray(prepItems.id, prepIds)))
          .orderBy(prepItems.id)
          .for("update");

        const prepMap = new Map(prepRows.map((r) => [r.id, r]));

        for (const [prepId, consumed] of consumptionByPrep) {
          const row = prepMap.get(prepId);
          const prepName = row?.name ?? prepId;
          const usedBy = [...(menuNamesByPrepId.get(prepId) ?? [])].join(", ");
          const suffix = usedBy ? ` (used by: ${usedBy})` : "";
          const currentQty = Number(row?.stockQuantity ?? 0);
          if (currentQty < consumed) {
            throw new Error(
              `Insufficient prep item "${prepName}": required ${consumed.toFixed(3)}, available ${currentQty.toFixed(3)}${suffix}`,
            );
          }
        }

        const prepUpdates: Array<{ prepId: string; newQty: number; currentQty: number; consumed: number }> = [];
        for (const [prepId, consumed] of consumptionByPrep) {
          const row = prepMap.get(prepId)!;
          const currentQty = Number(row.stockQuantity);
          const newQty = currentQty - consumed;
          prepUpdates.push({ prepId, newQty, currentQty, consumed });
        }

        if (prepUpdates.length > 0) {
          await Promise.all(prepUpdates.map((u) =>
            tx.update(prepItems)
              .set({ stockQuantity: String(u.newQty) })
              .where(and(eq(prepItems.tenantId, tenantId), eq(prepItems.id, u.prepId)))
          ));

          await tx.insert(stockMovements).values(prepUpdates.map((u) => ({
            id: crypto.randomUUID(),
            tenantId,
            ingredientId: null,
            prepItemId: u.prepId,
            orderId: order.id,
            movementType: "prep_consumption" as const,
            quantity: String(-u.consumed),
            previousQuantity: String(u.currentQty),
            newQuantity: String(u.newQty),
            notes: `Order ${order.id}`,
            staffId: order.staffId ?? null,
          })));
        }
      }

      const inventoryRows = await tx.select().from(inventory).where(eq(inventory.tenantId, tenantId));

      if (order.orderType === "takeaway" && order.customerId) {
        await tx
          .update(customers)
          .set({
            lastSeenAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(customers.tenantId, tenantId), eq(customers.id, order.customerId)));
      }

      return inventoryRows.map((row) => ({
        id: row.id,
        name: row.name,
        quantity: Number(row.quantity),
        unit: row.unit,
        minThreshold: Number(row.minThreshold),
        categoryId: row.categoryId ?? undefined,
        unitCost: Number(row.unitCost ?? 0),
        salePrice: row.salePrice != null ? Number(row.salePrice) : null,
        isActive: row.isActive === 1,
        isStockTracked: row.isStockTracked == null || row.isStockTracked === 1,
      }));
    })();

    if (!options.skipPrint) {
      await this.enqueuePrintJobsSafely(order);
    }

    return { order, inventory: updatedInventory };
  }

  // ─── Ghost orders (unsent POS drafts) ───────────────────────────────────
  //
  // A ghost is the server-side mirror of a waiter's cart. It is intentionally
  // not an order: no kitchen feed, no stock, no print, no table status. The
  // only transition to a real order is `commitGhostOrder`, which runs inside
  // the same transaction as the draft's tombstone update.

  private async loadGhostOrderItems(
    tx: DbClient,
    tenantId: string,
    ghostOrderId: string,
  ): Promise<GhostOrderItem[]> {
    const rows = await tx
      .select()
      .from(ghostOrderItems)
      .where(and(
        eq(ghostOrderItems.tenantId, tenantId),
        eq(ghostOrderItems.ghostOrderId, ghostOrderId),
      ))
      .orderBy(asc(ghostOrderItems.sortOrder), asc(ghostOrderItems.createdAt));

    return rows.map((row) => ({
      cartItemId: row.cartItemId,
      menuItemId: row.menuItemId,
      name: row.name,
      basePrice: Number(row.basePrice),
      quantity: row.quantity,
      ...(row.round != null ? { round: row.round } : {}),
      notes: row.notes ?? "",
      ingredientOverrides: parseIngredientOverrides(row.ingredientOverrides),
      selectedModifiers: parseSelectedModifiers(row.selectedModifiers),
      modifierPriceDelta: Number(row.modifierPriceDelta),
      ...(row.skipKitchenPrint === 1 ? { skipKitchenPrint: true } : {}),
    }));
  }

  private async mapGhostOrderRows(
    tx: DbClient,
    rows: Array<{ ghost: typeof ghostOrders.$inferSelect; ownerName?: string | null }>,
  ): Promise<GhostOrder[]> {
    if (rows.length === 0) return [];
    const tenantId = getTenantIdOrDefault();
    const ids = rows.map((row) => row.ghost.id);
    const itemRows = await tx
      .select()
      .from(ghostOrderItems)
      .where(and(
        eq(ghostOrderItems.tenantId, tenantId),
        inArray(ghostOrderItems.ghostOrderId, ids),
      ))
      .orderBy(asc(ghostOrderItems.sortOrder), asc(ghostOrderItems.createdAt));

    const itemsByGhostId = new Map<string, GhostOrderItem[]>();
    for (const row of itemRows) {
      const list = itemsByGhostId.get(row.ghostOrderId) ?? [];
      list.push({
        cartItemId: row.cartItemId,
        menuItemId: row.menuItemId,
        name: row.name,
        basePrice: Number(row.basePrice),
        quantity: row.quantity,
        ...(row.round != null ? { round: row.round } : {}),
        notes: row.notes ?? "",
        ingredientOverrides: parseIngredientOverrides(row.ingredientOverrides),
        selectedModifiers: parseSelectedModifiers(row.selectedModifiers),
        modifierPriceDelta: Number(row.modifierPriceDelta),
        ...(row.skipKitchenPrint === 1 ? { skipKitchenPrint: true } : {}),
      });
      itemsByGhostId.set(row.ghostOrderId, list);
    }

    return rows.map(({ ghost, ownerName }) => ghostOrderSchema.parse({
      id: ghost.id,
      contextKey: ghost.contextKey,
      ownerStaffId: ghost.ownerStaffId,
      ...(ownerName ? { ownerStaffName: ownerName } : {}),
      orderType: "dine_in",
      tableId: ghost.tableId,
      tableNumber: ghost.tableNumber,
      status: ghost.status,
      version: ghost.version,
      items: itemsByGhostId.get(ghost.id) ?? [],
      total: Number(ghost.total),
      itemCount: ghost.itemCount,
      ...(ghost.committedOrderId ? { committedOrderId: ghost.committedOrderId } : {}),
      ...(ghost.committedAt ? { committedAt: ghost.committedAt.toISOString() } : {}),
      ...(ghost.discardedAt ? { discardedAt: ghost.discardedAt.toISOString() } : {}),
      createdAt: ghost.createdAt.toISOString(),
      updatedAt: ghost.updatedAt.toISOString(),
    }));
  }

  private async validateGhostItems(
    tx: DbClient,
    tenantId: string,
    items: GhostOrderItem[],
  ): Promise<{ total: number; itemCount: number }> {
    if (items.length === 0) {
      throw new GhostOrderInvalidError("A ghost order needs at least one item");
    }

    const seenCartIds = new Set<string>();
    for (const item of items) {
      if (seenCartIds.has(item.cartItemId)) {
        throw new GhostOrderInvalidError("Duplicate cart line in ghost order");
      }
      seenCartIds.add(item.cartItemId);
    }

    const menuIds = [...new Set(items.map((item) => item.menuItemId))];
    const menuRows = await tx
      .select({ id: menuItems.id, name: menuItems.name, isActive: menuItems.isActive })
      .from(menuItems)
      .where(and(eq(menuItems.tenantId, tenantId), inArray(menuItems.id, menuIds)));
    const menuById = new Map(menuRows.map((row) => [row.id, row]));

    for (const item of items) {
      const menuItem = menuById.get(item.menuItemId);
      if (!menuItem) {
        throw new GhostOrderInvalidError(`Menu item "${item.name}" not found in catalog`);
      }
      if (menuItem.isActive !== 1) {
        throw new GhostOrderInvalidError(`Menu item "${menuItem.name}" is not active`);
      }
    }

    const total = items.reduce(
      (sum, item) => sum + (item.basePrice + item.modifierPriceDelta) * item.quantity,
      0,
    );
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    return { total: Number(total.toFixed(2)), itemCount };
  }

  private async resolveGhostTable(
    tx: DbClient,
    tenantId: string,
    tableId: string,
  ): Promise<typeof tables.$inferSelect> {
    const rows = await tx
      .select()
      .from(tables)
      .where(and(eq(tables.tenantId, tenantId), eq(tables.id, tableId), eq(tables.isActive, 1)))
      .limit(1);
    const table = rows[0];
    if (!table || table.isVirtual === 1) {
      throw new GhostOrderInvalidError("Le bozze possono essere legate solo a un tavolo fisico attivo.");
    }
    return table;
  }

  async listGhostOrders(): Promise<GhostOrder[]> {
    const tenantId = getTenantIdOrDefault();
    const rows = await db
      .select({ ghost: ghostOrders, ownerName: staff.name })
      .from(ghostOrders)
      .leftJoin(staff, and(eq(staff.tenantId, ghostOrders.tenantId), eq(staff.id, ghostOrders.ownerStaffId)))
      .where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.status, "open")))
      .orderBy(desc(ghostOrders.updatedAt));
    return ghostOrderListResponseSchema.parse(await this.mapGhostOrderRows(db, rows));
  }

  async getGhostOrderById(id: string): Promise<GhostOrder | null> {
    return this.getGhostOrderByIdTx(db, id);
  }

  /**
   * Guard against the legacy/direct send path duplicating an open draft.
   * Returns the open ghost only when the incoming order payload matches it
   * exactly, so a genuinely different direct send is not blocked.
   */
  async findOpenGhostMatchingOrder(
    staffId: string,
    tableNumber: string,
    items: CreateOrderRequest["items"],
  ): Promise<GhostOrder | null> {
    const tenantId = getTenantIdOrDefault();
    const tableRows = await db
      .select({ id: tables.id })
      .from(tables)
      .where(and(
        eq(tables.tenantId, tenantId),
        eq(tables.number, tableNumber),
        eq(tables.isActive, 1),
        eq(tables.isVirtual, 0),
      ))
      .limit(1);
    const tableId = tableRows[0]?.id;
    if (!tableId) return null;

    const rows = await db
      .select({ id: ghostOrders.id })
      .from(ghostOrders)
      .where(and(
        eq(ghostOrders.tenantId, tenantId),
        eq(ghostOrders.tableId, tableId),
        eq(ghostOrders.ownerStaffId, staffId),
        eq(ghostOrders.status, "open"),
      ))
      .limit(1);
    const ghostId = rows[0]?.id;
    if (!ghostId) return null;

    const ghost = await this.getGhostOrderById(ghostId);
    if (!ghost) return null;

    const normalize = (list: Array<{
      id?: string;
      menuItemId?: string;
      quantity: number;
      notes?: string | null;
      round?: number | null;
      skipKitchenPrint?: boolean;
      selectedModifiers?: Array<{ groupId: string; optionId: string }>;
      ingredientOverrides?: Array<{ ingredientId: string; action: string }>;
    }>) => list.map((item) => JSON.stringify({
      menuItemId: item.menuItemId ?? item.id,
      quantity: item.quantity,
      notes: item.notes ?? "",
      round: item.round ?? null,
      skipKitchenPrint: item.skipKitchenPrint === true,
      selectedModifiers: [...(item.selectedModifiers ?? [])]
        .map((mod) => `${mod.groupId}:${mod.optionId}`)
        .sort(),
      ingredientOverrides: [...(item.ingredientOverrides ?? [])]
        .map((override) => `${override.ingredientId}:${override.action}`)
        .sort(),
    })).sort();

    return JSON.stringify(normalize(ghost.items)) === JSON.stringify(normalize(items))
      ? ghost
      : null;
  }

  private async getGhostOrderByIdTx(tx: DbClient, id: string): Promise<GhostOrder | null> {
    const tenantId = getTenantIdOrDefault();
    const rows = await tx
      .select({ ghost: ghostOrders, ownerName: staff.name })
      .from(ghostOrders)
      .leftJoin(staff, and(eq(staff.tenantId, ghostOrders.tenantId), eq(staff.id, ghostOrders.ownerStaffId)))
      .where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, id)))
      .limit(1);
    if (rows.length === 0) return null;
    const [mapped] = await this.mapGhostOrderRows(tx, rows);
    return mapped ?? null;
  }

  async createGhostOrder(
    payload: GhostOrderCreateRequest,
    ownerStaffId: string,
  ): Promise<GhostOrder> {
    const parsed = ghostOrderCreateRequestSchema.parse(payload);
    const tenantId = getTenantIdOrDefault();

    return withTenantTx(async (tx) => {
      const table = await this.resolveGhostTable(tx, tenantId, parsed.tableId);
      const contextKey = `dine_in:${table.id}`;

      const existingRows = await tx
        .select({ ghost: ghostOrders, ownerName: staff.name })
        .from(ghostOrders)
        .leftJoin(staff, and(eq(staff.tenantId, ghostOrders.tenantId), eq(staff.id, ghostOrders.ownerStaffId)))
        .where(and(
          eq(ghostOrders.tenantId, tenantId),
          eq(ghostOrders.contextKey, contextKey),
          eq(ghostOrders.ownerStaffId, ownerStaffId),
          eq(ghostOrders.status, "open"),
        ))
        .limit(1);
      if (existingRows.length > 0) {
        const [existing] = await this.mapGhostOrderRows(tx, existingRows);
        if (existing) return existing;
      }

      const { total, itemCount } = await this.validateGhostItems(tx, tenantId, parsed.items);
      const now = new Date();
      const id = `gho_${crypto.randomUUID()}`;
      const inserted = await tx
        .insert(ghostOrders)
        .values({
          id,
          tenantId,
          contextKey,
          ownerStaffId,
          orderType: "dine_in",
          tableId: table.id,
          tableNumber: table.number,
          status: "open",
          version: 0,
          total: String(total),
          itemCount,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing()
        .returning();

      // A concurrent create won the partial-unique race: return its canonical
      // state instead of duplicating the draft.
      if (inserted.length === 0) {
        const racedRows = await tx
          .select({ ghost: ghostOrders, ownerName: staff.name })
          .from(ghostOrders)
          .leftJoin(staff, and(eq(staff.tenantId, ghostOrders.tenantId), eq(staff.id, ghostOrders.ownerStaffId)))
          .where(and(
            eq(ghostOrders.tenantId, tenantId),
            eq(ghostOrders.contextKey, contextKey),
            eq(ghostOrders.ownerStaffId, ownerStaffId),
            eq(ghostOrders.status, "open"),
          ))
          .limit(1);
        const [raced] = await this.mapGhostOrderRows(tx, racedRows);
        if (raced) return raced;
        throw new GhostOrderConflictError(null, "Ghost order could not be created");
      }

      await tx.insert(ghostOrderItems).values(parsed.items.map((item, index) => ({
        id: `ghoi_${crypto.randomUUID()}`,
        tenantId,
        ghostOrderId: id,
        cartItemId: item.cartItemId,
        menuItemId: item.menuItemId,
        name: item.name,
        basePrice: String(item.basePrice),
        modifierPriceDelta: String(item.modifierPriceDelta),
        quantity: item.quantity,
        round: item.round ?? null,
        notes: item.notes ?? null,
        ingredientOverrides: JSON.stringify(item.ingredientOverrides ?? []),
        selectedModifiers: JSON.stringify(item.selectedModifiers ?? []),
        skipKitchenPrint: item.skipKitchenPrint ? 1 : 0,
        sortOrder: index,
        createdAt: now,
      })));

      const [created] = await this.mapGhostOrderRows(tx, [{
        ghost: inserted[0]!,
        ownerName: await this.resolveStaffName(tx, tenantId, ownerStaffId),
      }]);
      if (!created) throw new GhostOrderConflictError(null, "Ghost order could not be created");
      return created;
    });
  }

  private async resolveStaffName(
    tx: DbClient,
    tenantId: string,
    staffId: string,
  ): Promise<string | undefined> {
    const rows = await tx
      .select({ name: staff.name })
      .from(staff)
      .where(and(eq(staff.tenantId, tenantId), eq(staff.id, staffId)))
      .limit(1);
    return rows[0]?.name;
  }

  async patchGhostOrder(
    id: string,
    payload: GhostOrderPatchRequest,
    actorStaffId: string,
  ): Promise<GhostOrder> {
    const parsed = ghostOrderPatchRequestSchema.parse(payload);
    const tenantId = getTenantIdOrDefault();

    return withTenantTx(async (tx) => {
      const rows = await tx
        .select()
        .from(ghostOrders)
        .where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, id)))
        .limit(1)
        .for("update");
      const current = rows[0];
      if (!current) throw new GhostOrderNotFoundError();
      if (current.ownerStaffId !== actorStaffId) throw new GhostOrderForbiddenError();
      if (current.status !== "open") {
        throw new GhostOrderConflictError(
          await this.getGhostOrderByIdTx(tx, id),
          current.status === "committed" ? "Ghost order already committed" : "Ghost order is no longer open",
        );
      }
      if (current.version !== parsed.expectedVersion) {
        throw new GhostOrderConflictError(await this.getGhostOrderByIdTx(tx, id));
      }

      const tableRows = await tx
        .select({ id: tables.id, number: tables.number, isActive: tables.isActive, isVirtual: tables.isVirtual })
        .from(tables)
        .where(and(eq(tables.tenantId, tenantId), eq(tables.id, current.tableId)))
        .limit(1);
      const table = tableRows[0];
      if (!table || table.isActive !== 1 || table.isVirtual === 1) {
        // Leave the tombstone for the table-cleanup hook; throwing here must
        // not silently commit a partial state inside the transaction.
        throw new GhostOrderConflictError(await this.getGhostOrderByIdTx(tx, id), "Il tavolo non è più disponibile.");
      }

      const now = new Date();
      if (parsed.items.length === 0) {
        await tx.delete(ghostOrderItems).where(and(
          eq(ghostOrderItems.tenantId, tenantId),
          eq(ghostOrderItems.ghostOrderId, id),
        ));
        await tx.update(ghostOrders).set({
          status: "discarded",
          version: current.version + 1,
          total: "0",
          itemCount: 0,
          discardedAt: now,
          discardedByStaffId: actorStaffId,
          updatedAt: now,
        }).where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, id)));
        const updated = await this.getGhostOrderByIdTx(tx, id);
        if (!updated) throw new GhostOrderNotFoundError();
        return updated;
      }

      const { total, itemCount } = await this.validateGhostItems(tx, tenantId, parsed.items);
      await tx.delete(ghostOrderItems).where(and(
        eq(ghostOrderItems.tenantId, tenantId),
        eq(ghostOrderItems.ghostOrderId, id),
      ));
      await tx.insert(ghostOrderItems).values(parsed.items.map((item, index) => ({
        id: `ghoi_${crypto.randomUUID()}`,
        tenantId,
        ghostOrderId: id,
        cartItemId: item.cartItemId,
        menuItemId: item.menuItemId,
        name: item.name,
        basePrice: String(item.basePrice),
        modifierPriceDelta: String(item.modifierPriceDelta),
        quantity: item.quantity,
        round: item.round ?? null,
        notes: item.notes ?? null,
        ingredientOverrides: JSON.stringify(item.ingredientOverrides ?? []),
        selectedModifiers: JSON.stringify(item.selectedModifiers ?? []),
        skipKitchenPrint: item.skipKitchenPrint ? 1 : 0,
        sortOrder: index,
        createdAt: now,
      })));
      await tx.update(ghostOrders).set({
        tableNumber: table.number,
        version: current.version + 1,
        total: String(total),
        itemCount,
        updatedAt: now,
      }).where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, id)));

      const updated = await this.getGhostOrderByIdTx(tx, id);
      if (!updated) throw new GhostOrderNotFoundError();
      return updated;
    });
  }

  async discardGhostOrder(
    id: string,
    payload: GhostOrderDiscardRequest,
    actorStaffId: string,
    canDiscardAny: boolean,
  ): Promise<GhostOrder> {
    const parsed = ghostOrderDiscardRequestSchema.parse(payload);
    const tenantId = getTenantIdOrDefault();

    return withTenantTx(async (tx) => {
      const rows = await tx
        .select()
        .from(ghostOrders)
        .where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, id)))
        .limit(1)
        .for("update");
      const current = rows[0];
      if (!current) throw new GhostOrderNotFoundError();
      if (current.ownerStaffId !== actorStaffId && !canDiscardAny) {
        throw new GhostOrderForbiddenError();
      }
      if (current.status === "committed") {
        throw new GhostOrderConflictError(await this.getGhostOrderByIdTx(tx, id), "Ghost order already committed");
      }
      if (current.status === "discarded") {
        const already = await this.getGhostOrderByIdTx(tx, id);
        if (!already) throw new GhostOrderNotFoundError();
        return already;
      }
      if (parsed.expectedVersion != null && current.version !== parsed.expectedVersion) {
        throw new GhostOrderConflictError(await this.getGhostOrderByIdTx(tx, id));
      }

      const now = new Date();
      await tx.update(ghostOrders).set({
        status: "discarded",
        version: current.version + 1,
        discardedAt: now,
        discardedByStaffId: actorStaffId,
        updatedAt: now,
      }).where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, id)));

      const updated = await this.getGhostOrderByIdTx(tx, id);
      if (!updated) throw new GhostOrderNotFoundError();
      return updated;
    });
  }

  async commitGhostOrder(params: {
    id: string;
    payload: GhostOrderCommitRequest;
    actorStaffId: string;
    canCommitAny: boolean;
    print: boolean;
  }): Promise<{ order: Order; inventory: Ingredient[]; ghostOrder: GhostOrder }> {
    const parsed = ghostOrderCommitRequestSchema.parse(params.payload);
    const tenantId = getTenantIdOrDefault();

    const committed = await withTenantTx(async (tx) => {
      const initialRows = await tx
        .select()
        .from(ghostOrders)
        .where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, params.id)))
        .limit(1);
      const initial = initialRows[0];
      if (!initial) throw new GhostOrderNotFoundError();
      if (initial.ownerStaffId !== params.actorStaffId && !params.canCommitAny) {
        throw new GhostOrderForbiddenError("You cannot commit another operator's ghost order");
      }

      // Lock order: table first, then the draft. This mirrors closeTable /
      // transferTable and avoids a deadlock with a concurrent table operation.
      await tx.execute(sql`
        SELECT id FROM tables
        WHERE tenant_id = ${tenantId} AND id = ${initial.tableId}
        FOR UPDATE
      `);

      const currentRows = await tx
        .select()
        .from(ghostOrders)
        .where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, params.id)))
        .limit(1)
        .for("update");
      const current = currentRows[0];
      if (!current) throw new GhostOrderNotFoundError();
      if (current.tableId !== initial.tableId) {
        throw new GhostOrderConflictError(await this.getGhostOrderByIdTx(tx, params.id), "Ghost order moved to another table");
      }
      if (current.status !== "open") {
        throw new GhostOrderConflictError(
          await this.getGhostOrderByIdTx(tx, params.id),
          current.status === "committed" ? "Ghost order already committed" : "Ghost order is no longer open",
        );
      }
      if (current.version !== parsed.expectedVersion) {
        throw new GhostOrderConflictError(await this.getGhostOrderByIdTx(tx, params.id));
      }

      // A non-owner must not snapshot a draft while the waiter is mid-edit:
      // the debounce window would make the commit silently miss the last
      // additions. The owner's own send is exempt (it carries the final cart).
      if (
        current.ownerStaffId !== params.actorStaffId &&
        Date.now() - current.updatedAt.getTime() < 3000
      ) {
        throw new GhostOrderConflictError(
          await this.getGhostOrderByIdTx(tx, params.id),
          "La bozza è in modifica: riprova tra qualche secondo",
        );
      }

      const tableRows = await tx
        .select()
        .from(tables)
        .where(and(eq(tables.tenantId, tenantId), eq(tables.id, current.tableId)))
        .limit(1);
      const table = tableRows[0];
      if (!table || table.isActive !== 1 || table.isVirtual === 1) {
        throw new GhostOrderInvalidError("Il tavolo non è più disponibile.");
      }

      let finalItems: GhostOrderItem[];
      if (parsed.items) {
        // Only the owner may replace the draft content at commit time; the
        // cashier/admin commits exactly what they saw.
        if (current.ownerStaffId !== params.actorStaffId) {
          throw new GhostOrderForbiddenError("Solo il proprietario della bozza può inviare il carrello finale.");
        }
        finalItems = parsed.items;
      } else {
        finalItems = await this.loadGhostOrderItems(tx, tenantId, current.id);
      }

      const { total, itemCount } = await this.validateGhostItems(tx, tenantId, finalItems);
      if (parsed.expectedTotal != null && Math.abs(total - parsed.expectedTotal) > 0.009) {
        throw new GhostOrderConflictError(
          await this.getGhostOrderByIdTx(tx, params.id),
          "Ghost order total changed since confirmation",
        );
      }

      const orderPayload: CreateOrderRequest = {
        orderType: "dine_in",
        table: table.number,
        items: finalItems.map((item) => ({
          id: item.menuItemId,
          name: item.name,
          price: Number((item.basePrice + item.modifierPriceDelta).toFixed(2)),
          quantity: item.quantity,
          ...(item.round != null ? { round: item.round } : {}),
          ...(item.notes ? { notes: item.notes } : {}),
          ...(item.skipKitchenPrint ? { skipKitchenPrint: true } : {}),
          ...(item.ingredientOverrides && item.ingredientOverrides.length > 0
            ? { ingredientOverrides: item.ingredientOverrides }
            : {}),
          ...(item.selectedModifiers && item.selectedModifiers.length > 0
            ? { selectedModifiers: item.selectedModifiers }
            : {}),
        })),
        total,
        // Attribution stays with the waiter who composed the cart; the actor
        // who pressed "send" is recorded in the ghost tombstone + audit log.
        staffId: current.ownerStaffId,
      };

      const created = await this.createOrderTx(orderPayload, tx, { skipPrint: true });
      const now = new Date();

      // Keep the tombstone's items in sync with what was actually sent, so the
      // cashier can still inspect the draft for a short while after commit.
      await tx.delete(ghostOrderItems).where(and(
        eq(ghostOrderItems.tenantId, tenantId),
        eq(ghostOrderItems.ghostOrderId, current.id),
      ));
      if (finalItems.length > 0) {
        await tx.insert(ghostOrderItems).values(finalItems.map((item, index) => ({
          id: `ghoi_${crypto.randomUUID()}`,
          tenantId,
          ghostOrderId: current.id,
          cartItemId: item.cartItemId,
          menuItemId: item.menuItemId,
          name: item.name,
          basePrice: String(item.basePrice),
          modifierPriceDelta: String(item.modifierPriceDelta),
          quantity: item.quantity,
          round: item.round ?? null,
          notes: item.notes ?? null,
          ingredientOverrides: JSON.stringify(item.ingredientOverrides ?? []),
          selectedModifiers: JSON.stringify(item.selectedModifiers ?? []),
          skipKitchenPrint: item.skipKitchenPrint ? 1 : 0,
          sortOrder: index,
          createdAt: now,
        })));
      }

      await tx.update(ghostOrders).set({
        status: "committed",
        version: current.version + 1,
        tableNumber: table.number,
        total: String(total),
        itemCount,
        committedOrderId: created.order.id,
        committedAt: now,
        committedByStaffId: params.actorStaffId,
        updatedAt: now,
      }).where(and(eq(ghostOrders.tenantId, tenantId), eq(ghostOrders.id, current.id)));

      const ghostOrder = await this.getGhostOrderByIdTx(tx, current.id);
      if (!ghostOrder) throw new GhostOrderNotFoundError();
      return { ...created, ghostOrder };
    });

    if (params.print) {
      // Printing is best-effort, exactly like the normal send path: the order
      // and the ghost tombstone are already committed. A printer/job failure
      // must not turn a successful send into a 500 (the client would retry a
      // committed draft and get a confusing conflict).
      try {
        await this.enqueuePrintJobsSafely(committed.order);
      } catch (error) {
        console.warn(
          `[ghost-order] print jobs failed for committed order ${committed.order.id}:`,
          error instanceof Error ? error.message : error,
        );
      }
    }
    return committed;
  }

  async updateOrderItemQuantity(orderId: string, orderItemId: number, quantity: number): Promise<Order | null> {
    const tenantId = getTenantIdOrDefault();

    await withTenantTx(async (tx) => {
      const orderRows = await tx
        .select({ id: orders.id, status: orders.status, staffId: orders.staffId, total: orders.total, tableNumber: orders.tableNumber })
        .from(orders)
        .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)))
        .limit(1)
        .for("update");
      const order = orderRows[0];
      if (!order) return;
      if (order.status === "paid" || order.status === "cancelled") {
        throw new Error(`Non puoi modificare le quantità di un conto ${order.status}.`);
      }
      const itemRows = await tx
        .select({ id: orderItems.id, menuItemId: orderItems.menuItemId, quantity: orderItems.quantity, price: orderItems.price })
        .from(orderItems)
        .where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, orderId), eq(orderItems.id, orderItemId)))
        .for("update");
      const item = itemRows[0];
      if (!item) return;

      // Le quantità già incassate con paga-selezione non possono essere ridotte:
      // altrimenti il totale dell'ordine scenderebbe sotto il denaro preso.
      const paidItemRows = await tx
        .select()
        .from(paymentItems)
        .where(and(eq(paymentItems.tenantId, tenantId), eq(paymentItems.orderItemId, orderItemId)));
      const paidQty = paidItemRows.reduce((sum, row) => sum + row.quantity, 0);
      if (quantity < paidQty) {
        throw new Error(`Impossibile ridurre a ${quantity}: ${paidQty} già pagati per questa voce`);
      }

      const impacts = await tx
        .select()
        .from(orderStockImpacts)
        .where(and(
          eq(orderStockImpacts.tenantId, tenantId),
          eq(orderStockImpacts.orderId, orderId),
          eq(orderStockImpacts.orderItemId, orderItemId),
        ))
        .for("update");

      // Items in simple_catalog mode (or without recipe components) have no
      // persisted stock impacts: quantity editing must still work, it simply
      // does not adjust any stock. The delta blocks below no-op on empty input.
      const deltaByComponent = new Map<string, { componentType: string; componentId: string; delta: number; unit: string }>();
      for (const impact of impacts) {
        const oldQuantity = Number(impact.quantity);
        const unitQuantity = oldQuantity / item.quantity;
        const nextQuantity = unitQuantity * quantity;
        const key = `${impact.componentType}:${impact.componentId}`;
        const existing = deltaByComponent.get(key);
        if (existing) {
          existing.delta += nextQuantity - oldQuantity;
        } else {
          deltaByComponent.set(key, {
            componentType: impact.componentType,
            componentId: impact.componentId,
            delta: nextQuantity - oldQuantity,
            unit: impact.unit,
          });
        }
      }

      const ingredientDeltas = [...deltaByComponent.values()].filter((entry) => entry.componentType === "ingredient" && entry.delta !== 0);
      const prepDeltas = [...deltaByComponent.values()].filter((entry) => entry.componentType === "prep" && entry.delta !== 0);

      if (ingredientDeltas.length > 0) {
        const rows = await tx
          .select()
          .from(inventory)
          .where(and(eq(inventory.tenantId, tenantId), inArray(inventory.id, ingredientDeltas.map((entry) => entry.componentId))))
          .for("update");
        const rowsById = new Map(rows.map((row) => [row.id, row]));
        for (const entry of ingredientDeltas) {
          const row = rowsById.get(entry.componentId);
          if (!row) throw new Error(`Ingredient ${entry.componentId} not found`);
          if (row.isActive !== 1) throw new Error(`Ingredient "${row.name}" is not active`);
          const currentQuantity = Number(row.quantity);
          const nextQuantity = currentQuantity - entry.delta;
          if (nextQuantity < 0) {
            throw new Error(`Insufficient stock for ingredient "${row.name}"`);
          }
          await tx.update(inventory)
            .set({ quantity: String(nextQuantity) })
            .where(and(eq(inventory.tenantId, tenantId), eq(inventory.id, row.id)));
          await tx.insert(stockMovements).values({
            id: crypto.randomUUID(),
            tenantId,
            ingredientId: row.id,
            prepItemId: null,
            orderId,
            movementType: entry.delta > 0 ? "order_deduction" : "order_reversal",
            quantity: String(-entry.delta),
            previousQuantity: String(currentQuantity),
            newQuantity: String(nextQuantity),
            notes: `Order item quantity updated: ${orderId}`,
            staffId: order.staffId ?? null,
          });
        }
      }

      if (prepDeltas.length > 0) {
        const rows = await tx
          .select()
          .from(prepItems)
          .where(and(eq(prepItems.tenantId, tenantId), inArray(prepItems.id, prepDeltas.map((entry) => entry.componentId))))
          .for("update");
        const rowsById = new Map(rows.map((row) => [row.id, row]));
        for (const entry of prepDeltas) {
          const row = rowsById.get(entry.componentId);
          if (!row) throw new Error(`Prep item ${entry.componentId} not found`);
          const currentQuantity = Number(row.stockQuantity);
          const nextQuantity = currentQuantity - entry.delta;
          if (nextQuantity < 0) {
            throw new Error(`Insufficient stock for prep "${row.name}"`);
          }
          await tx.update(prepItems)
            .set({ stockQuantity: String(nextQuantity) })
            .where(and(eq(prepItems.tenantId, tenantId), eq(prepItems.id, row.id)));
          await tx.insert(stockMovements).values({
            id: crypto.randomUUID(),
            tenantId,
            ingredientId: null,
            prepItemId: row.id,
            orderId,
            movementType: entry.delta > 0 ? "prep_consumption" : "prep_restoration",
            quantity: String(-entry.delta),
            previousQuantity: String(currentQuantity),
            newQuantity: String(nextQuantity),
            notes: `Order item quantity updated: ${orderId}`,
            staffId: order.staffId ?? null,
          });
        }
      }

      if (quantity === 0) {
        await tx
          .delete(orderItems)
          .where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, orderId), eq(orderItems.id, orderItemId)));
      } else {
        await tx
          .update(orderItems)
          .set({ quantity })
          .where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, orderId), eq(orderItems.id, orderItemId)));
      }

      await tx
        .update(orders)
        .set({ total: String(Number(order.total) + (quantity - item.quantity) * Number(item.price)) })
        .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)));

      // Removing the last line leaves an empty, unpayable order behind: it
      // would keep its status and hold the table "occupied", making it
      // impossible to close ("No payable balance"). Cancel it and, when no
      // other open order shares the table, free the table.
      if (quantity === 0) {
        const remainingItem = await tx
          .select({ id: orderItems.id })
          .from(orderItems)
          .where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, orderId)))
          .limit(1);
        if (remainingItem.length === 0) {
          await tx
            .update(orders)
            .set({ status: "cancelled" })
            .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)));

          if (order.tableNumber) {
            const otherOpenOrder = await tx
              .select({ id: orders.id })
              .from(orders)
              .where(and(
                eq(orders.tenantId, tenantId),
                eq(orders.tableNumber, order.tableNumber),
                ne(orders.status, "paid"),
                ne(orders.status, "cancelled"),
              ))
              .limit(1);
            if (otherOpenOrder.length === 0) {
              await freeTableByNumberTx(tx, tenantId, order.tableNumber);
            }
          }
        }
      }

      if (impacts.length > 0 && quantity > 0) {
        await tx
          .delete(orderStockImpacts)
          .where(and(
            eq(orderStockImpacts.tenantId, tenantId),
            eq(orderStockImpacts.orderId, orderId),
            eq(orderStockImpacts.orderItemId, orderItemId),
          ));

        const replacementImpacts = impacts
          .map((impact) => ({
            id: crypto.randomUUID(),
            tenantId,
            orderId,
            orderItemId,
            componentType: impact.componentType,
            componentId: impact.componentId,
            quantity: String((Number(impact.quantity) / item.quantity) * quantity),
            unit: impact.unit,
          }))
          .filter((impact) => Number(impact.quantity) > 0);
        if (replacementImpacts.length > 0) {
          await tx.insert(orderStockImpacts).values(replacementImpacts);
        }
      }
    });

    return this.getOrderById(orderId);
  }

  async updateOrder(id: string, payload: UpdateOrderRequest): Promise<Order | null> {
    const tenantId = getTenantIdOrDefault();
    const parsed = updateOrderRequestSchema.parse(payload);
    if (!parsed.status) {
      return this.getOrderById(id);
    }
    if (parsed.status === "paid") {
      throw new Error("Order status 'paid' can be set only through checkout/split payment flows");
    }

    const currentRows = await db
      .select({ status: orders.status })
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)))
      .limit(1);
    const current = currentRows[0];
    if (!current) {
      return null;
    }
    assertOrderStatusTransition(current.status as OrderStatus, parsed.status);

    const updated = await db
      .update(orders)
      .set({ status: parsed.status })
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)))
      .returning({ id: orders.id });

    if (updated.length === 0) {
      return null;
    }

    return this.getOrderById(id);
  }

  async voidOrder(id: string, payload: VoidOrderRequest, actorStaffId: string): Promise<VoidOrderResponse | null> {
    const parsed = voidOrderRequestSchema.parse(payload);
    const tenantId = getTenantIdOrDefault();

    return withTenantTx(async (tx) => {
      const orderRows = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)))
        .limit(1);
      const order = orderRows[0];
      if (!order) {
        return null;
      }

      if (order.status === "paid") {
        throw new Error("Cannot cancel a paid order");
      }

      if (order.status === "cancelled") {
        throw new Error("Order already cancelled");
      }

      const itemRows = await tx
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, id)));

      const persistedCanonicalImpacts = await tx
        .select()
        .from(orderStockImpacts)
        .where(and(eq(orderStockImpacts.tenantId, tenantId), eq(orderStockImpacts.orderId, id)));
      const canonicalIngredientRestores = new Map<string, number>();
      const canonicalPrepRestores = new Map<string, number>();
      for (const impact of persistedCanonicalImpacts) {
        if (impact.componentType === "ingredient") {
          canonicalIngredientRestores.set(impact.componentId, (canonicalIngredientRestores.get(impact.componentId) ?? 0) + Number(impact.quantity));
        } else if (impact.componentType === "prep") {
          canonicalPrepRestores.set(impact.componentId, (canonicalPrepRestores.get(impact.componentId) ?? 0) + Number(impact.quantity));
        }
      }

      if (canonicalIngredientRestores.size > 0) {
        const rows = await tx.select().from(inventory)
          .where(and(eq(inventory.tenantId, tenantId), inArray(inventory.id, [...canonicalIngredientRestores.keys()])))
          .for("update");
        const rowsById = new Map(rows.map((row) => [row.id, row]));
        for (const [ingredientId, delta] of canonicalIngredientRestores) {
          const row = rowsById.get(ingredientId);
          if (!row) continue;
          const previousQty = Number(row.quantity);
          const restoredQty = previousQty + delta;
          await tx.update(inventory)
            .set({ quantity: String(restoredQty) })
            .where(and(eq(inventory.tenantId, tenantId), eq(inventory.id, ingredientId)));
          await tx.insert(stockMovements).values({
            id: crypto.randomUUID(),
            tenantId,
            ingredientId,
            prepItemId: null,
            orderId: id,
            movementType: "order_reversal",
            quantity: String(delta),
            previousQuantity: String(previousQty),
            newQuantity: String(restoredQty),
            notes: `Order cancelled: ${parsed.reason}`,
            staffId: actorStaffId,
          });
        }
      }

      if (canonicalPrepRestores.size > 0) {
        const rows = await tx.select().from(prepItems)
          .where(and(eq(prepItems.tenantId, tenantId), inArray(prepItems.id, [...canonicalPrepRestores.keys()])))
          .for("update");
        const rowsById = new Map(rows.map((row) => [row.id, row]));
        for (const [prepId, delta] of canonicalPrepRestores) {
          const row = rowsById.get(prepId);
          if (!row) continue;
          const previousQty = Number(row.stockQuantity);
          const restoredQty = previousQty + delta;
          await tx.update(prepItems)
            .set({ stockQuantity: String(restoredQty) })
            .where(and(eq(prepItems.tenantId, tenantId), eq(prepItems.id, prepId)));
          await tx.insert(stockMovements).values({
            id: crypto.randomUUID(),
            tenantId,
            ingredientId: null,
            prepItemId: prepId,
            orderId: id,
            movementType: "prep_restoration",
            quantity: String(delta),
            previousQuantity: String(previousQty),
            newQuantity: String(restoredQty),
            notes: `Order cancelled: ${parsed.reason}`,
            staffId: actorStaffId,
          });
        }
      }

      await tx
        .update(orders)
        .set({
          status: "cancelled",
          cancelReason: parsed.reason,
          cancelledByStaffId: actorStaffId,
        })
        .where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)));

      // If no open orders remain on the table/conto, release it. Otherwise a
      // cancelled dine-in order (or the last line of an asporto/delivery conto)
      // would leave the table stuck as "occupied" with nothing on it.
      if (order.tableNumber) {
        const remaining = await tx
          .select({ id: orders.id })
          .from(orders)
          .where(and(
            eq(orders.tenantId, tenantId),
            eq(orders.tableNumber, order.tableNumber),
            ne(orders.status, "paid"),
            ne(orders.status, "cancelled"),
          ))
          .limit(1);
        if (remaining.length === 0) {
          await freeTableByNumberTx(tx, tenantId, order.tableNumber);
        }
      }

      const cancelled = orderSchema.parse({
        id: order.id,
        orderType: orderTypeSchema.parse(order.orderType as OrderType),
        table: order.tableNumber ?? undefined,
        ticketNumber: order.ticketNumber ?? undefined,
        customerName: order.customerName ?? undefined,
        customerId: order.customerId ?? undefined,
        items: itemRows.map((item) => ({
          id: item.menuItemId,
          orderItemId: item.id,
          name: item.name,
          price: Number(item.price),
          quantity: item.quantity,
          ingredientOverrides: parseIngredientOverrides(item.ingredientOverrides),
          selectedModifiers: parseSelectedModifiers(item.selectedModifiers),
          round: item.round ?? undefined,
        })),
        total: Number(order.total),
        status: "cancelled",
        timestamp: order.timestamp.toISOString(),
        staffId: order.staffId,
      });

      return voidOrderResponseSchema.parse({
        success: true,
        order: cancelled,
      });
    });
  }

  async getOrderByIdPublic(id: string): Promise<Order | null> {
    return this.getOrderById(id);
  }

  async listOrderHistory(filters: OrderHistoryFilters): Promise<Order[]> {
    const parsed = orderHistoryFiltersSchema.parse(filters);
    const tenantId = getTenantIdOrDefault();
    const conditions: SQL[] = [];

    conditions.push(eq(orders.tenantId, tenantId));
    // Draft/rejected group orders stay out of the history until approved.
    conditions.push(ne(orders.approvalStatus, "pending_approval"));
    conditions.push(ne(orders.approvalStatus, "rejected"));

    if (parsed.from) {
      conditions.push(gte(orders.timestamp, new Date(parsed.from)));
    }
    if (parsed.to) {
      conditions.push(lte(orders.timestamp, new Date(parsed.to)));
    }
    if (parsed.status) {
      conditions.push(eq(orders.status, parsed.status));
    }
    if (parsed.orderType) {
      conditions.push(eq(orders.orderType, parsed.orderType));
    }
    if (parsed.staffId) {
      conditions.push(eq(orders.staffId, parsed.staffId));
    }
    if (parsed.table) {
      conditions.push(eq(orders.tableNumber, parsed.table));
    }
    if (parsed.customerId) {
      conditions.push(eq(orders.customerId, parsed.customerId));
    }

    const baseQuery = db
      .select()
      .from(orders)
      .orderBy(desc(orders.timestamp))
      .limit(parsed.limit ?? 200);

    const rows = conditions.length > 0 ? await baseQuery.where(and(...conditions)) : await baseQuery;
    const orderIds = rows.map((row) => row.id);
    const itemRows =
      orderIds.length > 0
        ? await db
            .select()
            .from(orderItems)
            .where(and(eq(orderItems.tenantId, tenantId), inArray(orderItems.orderId, orderIds)))
        : [];
    const itemsByOrderId = new Map<string, Order["items"]>();
    for (const item of itemRows) {
      const existing = itemsByOrderId.get(item.orderId) ?? [];
      existing.push({
        id: item.menuItemId,
        orderItemId: item.id,
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity,
        ingredientOverrides: parseIngredientOverrides(item.ingredientOverrides),
        selectedModifiers: parseSelectedModifiers(item.selectedModifiers),
        round: item.round ?? undefined,
      });
      itemsByOrderId.set(item.orderId, existing);
    }

    return orderHistoryListResponseSchema.parse(
      rows.map((row) => ({
        id: row.id,
        orderType: orderTypeSchema.parse(row.orderType as OrderType),
        table: row.tableNumber ?? undefined,
        ticketNumber: row.ticketNumber ?? undefined,
        customerName: row.customerName ?? undefined,
        customerId: row.customerId ?? undefined,
        items: itemsByOrderId.get(row.id) ?? [],
        total: Number(row.total),
        status: row.status,
        timestamp: row.timestamp.toISOString(),
        staffId: row.staffId,
        notes: row.notes ?? undefined,
      })),
    );
  }

  /**
   * Sales aggregates for the dashboard KPI cards (Incasso / Ordini /
   * Scontrino Medio / Top 5 Piatti).
   *
   * Deliberately server-side: the bootstrapped `data.orders` list only carries
   * OPEN orders (paid/cancelled are filtered out by getPublicData), so deriving
   * revenue from it yielded a permanent zero for every tenant.
   */
  async getSalesSummary(query: SalesSummaryQuery): Promise<SalesSummary> {
    const parsed = salesSummaryQuerySchema.parse(query);
    const tenantId = getTenantIdOrDefault();

    const conditions: SQL[] = [eq(orders.tenantId, tenantId), eq(orders.status, "paid")];
    if (parsed.from) {
      conditions.push(gte(orders.timestamp, new Date(parsed.from)));
    }
    if (parsed.to) {
      conditions.push(lte(orders.timestamp, new Date(parsed.to)));
    }
    const paidInRange = and(...conditions);

    // numeric → float8: pg returns numeric as a string, float8 as a JS number.
    const [totals] = await db
      .select({
        orders: sql<number>`count(*)::int`,
        revenue: sql<number>`coalesce(sum(${orders.total}), 0)::float8`,
      })
      .from(orders)
      .where(paidInRange);

    const topRows = await db
      .select({
        id: orderItems.menuItemId,
        name: orderItems.name,
        quantity: sql<number>`sum(${orderItems.quantity})::int`,
        revenue: sql<number>`coalesce(sum(${orderItems.price} * ${orderItems.quantity}), 0)::float8`,
      })
      .from(orderItems)
      .innerJoin(orders, and(eq(orderItems.orderId, orders.id), eq(orderItems.tenantId, tenantId)))
      .where(paidInRange)
      .groupBy(orderItems.menuItemId, orderItems.name)
      .orderBy(desc(sql`sum(${orderItems.quantity})`))
      .limit(5);

    const orderCount = Number(totals?.orders ?? 0);
    const revenue = Number(totals?.revenue ?? 0);

    return salesSummarySchema.parse({
      from: parsed.from ?? null,
      to: parsed.to ?? null,
      revenue,
      orders: orderCount,
      avgOrderValue: orderCount > 0 ? revenue / orderCount : 0,
      topDishes: topRows.map((row) => ({
        id: row.id,
        name: row.name,
        quantity: Number(row.quantity),
        revenue: Number(row.revenue),
      })),
    });
  }

  async getCategoryById(id: string): Promise<Category | null> {
    const tenantId = getTenantIdOrDefault();
    const rows = await db
      .select()
      .from(categories)
      .where(and(eq(categories.tenantId, tenantId), eq(categories.id, id)))
      .limit(1);

    if (rows.length === 0) {
      return null;
    }

    return this.mapCategoryRow(rows[0]);
  }

  private async getOrderById(id: string): Promise<Order | null> {
    const tenantId = getTenantIdOrDefault();
    const [orderRow] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, id)))
      .limit(1);
    if (!orderRow) {
      return null;
    }

    const itemRows = await db
      .select()
      .from(orderItems)
      .where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, id)));
    return orderSchema.parse({
      id: orderRow.id,
      orderType: orderTypeSchema.parse(orderRow.orderType as OrderType),
      table: orderRow.tableNumber ?? undefined,
      ticketNumber: orderRow.ticketNumber ?? undefined,
      customerName: orderRow.customerName ?? undefined,
      customerId: orderRow.customerId ?? undefined,
      items: itemRows.map((item) => ({
        id: item.menuItemId,
        orderItemId: item.id,
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity,
        ingredientOverrides: parseIngredientOverrides(item.ingredientOverrides),
        selectedModifiers: parseSelectedModifiers(item.selectedModifiers),
        round: item.round ?? undefined,
      })),
      total: Number(orderRow.total),
      status: orderRow.status,
      timestamp: orderRow.timestamp.toISOString(),
      staffId: orderRow.staffId,
      approvalStatus: orderRow.approvalStatus,
      rejectionReason: orderRow.rejectionReason ?? undefined,
      paymentStatus: orderRow.paymentStatus,
      paymentProvider: orderRow.paymentProvider ?? undefined,
      paymentReference: orderRow.paymentReference ?? undefined,
      paidAt: orderRow.paidAt?.toISOString(),
      notes: orderRow.notes ?? undefined,
    });
  }

  /** Re-emit print jobs for an existing order ("reinvia in cucina"). */
  async resendPrintJobs(orderId: string): Promise<{ dispatched: boolean }> {
    const order = await this.getOrderById(orderId);
    if (!order) {
      return { dispatched: false };
    }
    await this.createPrintJobsForOrder(order, { force: true });
    return { dispatched: true };
  }

  /**
   * Change the course round of a single order line after the order was sent.
   * Dine-in only, validated against the configured labels (no gaps).
   */
  async updateOrderItemRound(orderId: string, orderItemId: number, round: number | null): Promise<Order | null> {
    const tenantId = getTenantIdOrDefault();

    const orderRow = await db
      .select({ id: orders.id, orderType: orders.orderType, status: orders.status })
      .from(orders)
      .where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId)))
      .limit(1);
    const order = orderRow[0];
    if (!order) {
      return null;
    }
    if (order.status === "paid" || order.status === "cancelled") {
      throw new Error(`Non puoi cambiare la portata di un conto ${order.status}.`);
    }
    if (order.orderType !== "dine_in") {
      throw new Error("Course rounds are only valid for dine-in orders");
    }

    if (round !== null) {
      const configRows = await db
        .select({ config: tenantModuleConfigs.config })
        .from(tenantModuleConfigs)
        .where(and(eq(tenantModuleConfigs.tenantId, tenantId), eq(tenantModuleConfigs.moduleKey, "course_rounds")))
        .limit(1);
      const config = courseRoundsConfigSchema.parse(configRows[0] ? JSON.parse(configRows[0].config) : {});
      if (round < 0 || round >= config.labels.length) {
        throw new Error(`Invalid course round ${round}; expected a value from 0 to ${config.labels.length - 1}`);
      }
    }

    await db
      .update(orderItems)
      .set({ round })
      .where(and(eq(orderItems.tenantId, tenantId), eq(orderItems.orderId, orderId), eq(orderItems.id, orderItemId)));

    return this.getOrderById(orderId);
  }

  async getReorderSuggestions(): Promise<Array<{
    ingredientId: string;
    name: string;
    sku: string | null;
    currentQty: number;
    minThreshold: number;
    unit: string;
    deficit: number;
    preferredSupplierName?: string;
    lastUnitCost?: number;
  }>> {
    const tenantId = getTenantIdOrDefault();
    const rows = await db
      .select({
        id: inventory.id,
        name: inventory.name,
        sku: inventory.sku,
        quantity: inventory.quantity,
        minThreshold: inventory.minThreshold,
        unit: inventory.unit,
        unitCost: inventory.unitCost,
        supplierName: suppliers.name,
      })
      .from(inventory)
      .leftJoin(supplierIngredients, and(
        eq(supplierIngredients.ingredientId, inventory.id),
        eq(supplierIngredients.isPreferred, 1),
      ))
      .leftJoin(suppliers, eq(suppliers.id, supplierIngredients.supplierId))
      .where(and(
        eq(inventory.tenantId, tenantId),
        eq(inventory.isActive, 1),
        lte(inventory.quantity, inventory.minThreshold),
      ));

    return rows.map((r) => ({
      ingredientId: r.id,
      name: r.name,
      sku: r.sku,
      currentQty: Number(r.quantity),
      minThreshold: Number(r.minThreshold),
      unit: r.unit,
      deficit: Number(r.minThreshold) - Number(r.quantity),
      preferredSupplierName: r.supplierName ?? undefined,
      lastUnitCost: r.unitCost != null ? Number(r.unitCost) : undefined,
    }));
  }

  async testPrintFromBridge(bridgeId: string, area: PrintArea, message?: string): Promise<{ jobId: string; bridgeId: string; area: PrintArea; orderId: string }> {
    const tenantId = this.currentTenantId();

    // Validate the bridge exists and has claimed this area.
    const bridgeRow = await db.query.printBridges.findFirst({
      where: and(eq(printBridges.tenantId, tenantId), eq(printBridges.id, bridgeId)),
    });
    if (!bridgeRow) throw new Error(`Bridge ${bridgeId} not found`);

    // Build ESC/POS receipt for a "test stampa" using the existing EscPosBuilder.
    const settings = await this.getUiSettings();
    // Cashier test prints include the receipt logo (when configured) so the
    // operator can validate the bitmap without closing a real bill. Station
    // tickets never show the logo, matching the real receipt builders.
    const isCashierArea = area === "cashier"
      || (await this.printStationsRepo.getStation(area))?.kind === "cashier";
    const logoBitmap = settings.printing.logoBitmap;

    const hasTestLogo = isCashierArea && settings.printing.logoMode === "bitmap" && isValidLogoRaster(logoBitmap);
    const now = new Date();
    const ep = new EscPosBuilder();
    ep.init();
    ep.font("a");
    if (hasTestLogo) {
      const raster = Buffer.from(logoBitmap as string, "base64");
      ep.align("center");
      ep.raw(0x1B, 0x33, 0x0A);
      ep.bytes(raster);
      ep.raw(0x1B, 0x32);
      ep.line();
    } else {
      ep.align("center").doubleSize(true).bold(true).line(settings.brandName.toUpperCase()).doubleSize(false).bold(false);
    }
    ep.align("center").line("TEST STAMPA").line();
    ep.line(`Bridge: ${bridgeRow.name}${bridgeRow.host ? ` @ ${bridgeRow.host}` : ""}`);
    ep.line(`Area: ${area.toUpperCase()}`);
    if (message) ep.line(`Note: ${message}`);
    ep.line(`Quando: ${formatRomeDateTime(now)}`);
    ep.line(`Job ID: (assegnato dopo claim)`);
    ep.line();
    ep.line("Se leggi questo messaggio,");
    ep.line("la pipeline Phase B funziona:");
    ep.line("API -> claim bridge -> payload ESC/POS");
    ep.line("-> QZ Tray sul bridge PC.");
    ep.line();
    ep.cut();

    const jobId = `pj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const orderId = `TEST_${Date.now().toString(36)}`;

    await withTenantTx(async (tx) => {
      await tx.insert(printJobs).values({
        id: jobId,
        tenantId,
        orderId,
        area,
        bridgeId,
        protocol: "escpos",
        status: "pending",
        // Persist the encoded ESC/POS bytes built above. The previous
        // diagnostic string was not printable data, although the job could
        // still be acknowledged as completed by the transport.
        payload: ep.build(),
        error: null,
        createdAt: now,
        updatedAt: now,
        dispatchedAt: null,
      });
    });

    return { jobId, bridgeId, area, orderId };
  }

  constructor(
    @Inject(StaffRepository) private readonly staffRepo: StaffRepository,
    @Inject(ShiftsRepository) private readonly shiftsRepo: ShiftsRepository,
    @Inject(SuppliersRepository) private readonly suppliersRepo: SuppliersRepository,
    @Inject(InventoryRepository) private readonly inventoryRepo: InventoryRepository,
    @Inject(TablesRepository) private readonly tablesRepo: TablesRepository,
    @Inject(ConsumerRepository) private readonly consumerRepo: ConsumerRepository,
    @Inject(CustomerRepository) private readonly customerRepo: CustomerRepository,
    @Inject(PaymentsRepository) private readonly paymentsRepo: PaymentsRepository,
    @Inject(PrintJobsRepository) private readonly printJobsRepo: PrintJobsRepository,
    @Inject(PrintStationsRepository) private readonly printStationsRepo: PrintStationsRepository,
    @Inject(ProductionReferencesRepository) private readonly productionReferencesRepo: ProductionReferencesRepository,
  ) {}
}
