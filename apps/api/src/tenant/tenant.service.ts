import { Injectable, Logger } from "@nestjs/common";
import type {
  ModuleKey,
  Tenant,
  TenantCreateRequest,
  TenantModule,
  TenantModuleConfig,
  TenantModuleConfigUpsertRequest,
  TenantModuleToggleRequest,
  TenantUpdateRequest,
  CourseRoundsConfig,
  PublicMenuModuleConfig,
  PublicTakeawayConfig,
} from "@gustopos/shared";
import {
  moduleKeySchema,
  courseRoundsConfigSchema,
  normalizePublicMenuConfig,
  mergeTenantPublicMenuConfig,
  normalizePublicTakeawayConfig,
  tenantCreateRequestSchema,
  tenantModuleConfigUpsertRequestSchema,
  tenantModuleToggleRequestSchema,
  tenantUpdateRequestSchema,
} from "@gustopos/shared";
import { and, eq } from "drizzle-orm";
import crypto from "node:crypto";
import Redis from "ioredis";
import { getRedisUrl } from "../config/redis.config";
import { db } from "../db/client";
import { categories, menuItems, tenantAuditLogs, tenantModuleConfigs, tenantModules, tenants } from "../db/schema";
import { BootstrapTenantService } from "./bootstrap-tenant.service";
import { planModuleToggle } from "./module-dependencies";

const DEFAULT_MODULES: ModuleKey[] = [
  "kitchen",
  "inventory",
  "customers",
  "analytics",
  "printing",
  "public_menu",
  "public_takeaway",
  "consumer_accounts",
  "self_order_qr",
  // `public_group_order` is deliberately NOT a default module: the shared cart
  // is opt-in per tenant (Superadmin) and only works as a child of `public_menu`.
  "loyalty_points",
  "reservations",
  "delivery",
  "purchasing_suppliers",
  "staff_shifts_timeclock",
  "fiscal_exports",
];

@Injectable()
export class TenantService {
  private readonly logger = new Logger(TenantService.name);
  private readonly redis = new Redis(getRedisUrl(), { lazyConnect: false });

  constructor(private readonly bootstrapService: BootstrapTenantService) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit();
  }

  async listTenants(): Promise<Tenant[]> {
    const rows = await db.select().from(tenants);
    return rows.map((row) => this.mapTenant(row));
  }

  async createTenant(payload: TenantCreateRequest): Promise<Tenant> {
    const parsed = tenantCreateRequestSchema.parse(payload);
    const id = `ten_${crypto.randomUUID()}`;
    const resolutionOrder = parsed.resolutionOrder ?? ["subdomain", "slug", "header", "jwt"];
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx.insert(tenants).values({
        id,
        slug: parsed.slug,
        name: parsed.name,
        subdomain: parsed.subdomain ?? null,
        domain: parsed.domain ?? null,
        isActive: 1,
        resolutionOrder: resolutionOrder.join(","),
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(tenantModules).values(
        DEFAULT_MODULES.map((moduleKey) => ({
          id: `tm_${crypto.randomUUID()}`,
          tenantId: id,
          moduleKey,
          enabled: 1,
          createdAt: now,
          updatedAt: now,
        })),
      );

      await tx.insert(tenantAuditLogs).values({
        id: `tal_${crypto.randomUUID()}`,
        tenantId: id,
        actor: "superadmin",
        event: "tenant.provisioned",
        payload: JSON.stringify({ slug: parsed.slug, modules: DEFAULT_MODULES }),
        createdAt: now,
      });
    });

    // Bootstrap initial operational data (staff, tables, categories)
    await this.bootstrapService.bootstrap(id);

    return (await this.getTenantById(id)) as Tenant;
  }

  async getTenantById(id: string): Promise<Tenant | null> {
    const rows = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    if (rows.length === 0) {
      return null;
    }
    return this.mapTenant(rows[0]);
  }

  async updateTenant(id: string, payload: TenantUpdateRequest): Promise<Tenant | null> {
    const parsed = tenantUpdateRequestSchema.parse(payload);
    const updated = await db
      .update(tenants)
      .set({
        ...(parsed.name !== undefined ? { name: parsed.name } : {}),
        ...(parsed.subdomain !== undefined ? { subdomain: parsed.subdomain } : {}),
        ...(parsed.domain !== undefined ? { domain: parsed.domain } : {}),
        ...(parsed.isActive !== undefined ? { isActive: parsed.isActive ? 1 : 0 } : {}),
        ...(parsed.resolutionOrder !== undefined ? { resolutionOrder: parsed.resolutionOrder.join(",") } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tenants.id, id))
      .returning();

    if (updated.length === 0) {
      return null;
    }

    await db.insert(tenantAuditLogs).values({
      id: `tal_${crypto.randomUUID()}`,
      tenantId: id,
      actor: "superadmin",
      event: "tenant.updated",
      payload: JSON.stringify(parsed),
      createdAt: new Date(),
    });

    return this.mapTenant(updated[0]);
  }

  async listTenantModules(tenantId: string): Promise<TenantModule[]> {
    const rows = await db.select().from(tenantModules).where(eq(tenantModules.tenantId, tenantId));
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId,
      moduleKey: moduleKeySchema.parse(row.moduleKey),
      enabled: row.enabled === 1,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  async toggleTenantModule(tenantId: string, payload: TenantModuleToggleRequest): Promise<TenantModule> {
    const parsed = tenantModuleToggleRequestSchema.parse(payload);
    const now = new Date();

    const toggledAndDisabled = await db.transaction(async (tx) => {
      const upsertModule = async (moduleKey: ModuleKey, enabled: boolean) => {
        const existing = await tx
          .select()
          .from(tenantModules)
          .where(and(eq(tenantModules.tenantId, tenantId), eq(tenantModules.moduleKey, moduleKey)))
          .limit(1);

        if (existing.length === 0) {
          const created = await tx
            .insert(tenantModules)
            .values({
              id: `tm_${crypto.randomUUID()}`,
              tenantId,
              moduleKey,
              enabled: enabled ? 1 : 0,
              createdAt: now,
              updatedAt: now,
            })
            .returning();
          return created[0];
        }

        const updated = await tx
          .update(tenantModules)
          .set({ enabled: enabled ? 1 : 0, updatedAt: now })
          .where(eq(tenantModules.id, existing[0].id))
          .returning();
        return updated[0];
      };

      const toggled = await upsertModule(parsed.moduleKey, parsed.enabled);
      const disabledModules: ModuleKey[] = [];

      // Load the current state once so the planner works on a consistent
      // snapshot (fewer queries, deterministic cascade).
      const currentRows = await tx
        .select({ moduleKey: tenantModules.moduleKey, enabled: tenantModules.enabled })
        .from(tenantModules)
        .where(eq(tenantModules.tenantId, tenantId));
      const currentState = new Map<ModuleKey, boolean>(
        currentRows.map((row) => [row.moduleKey as ModuleKey, row.enabled === 1]),
      );

      const plan = planModuleToggle({
        moduleKey: parsed.moduleKey,
        enabled: parsed.enabled,
        isEnabled: (moduleKey) => currentState.get(moduleKey) === true,
      });

      for (const moduleKey of plan.enable) {
        await upsertModule(moduleKey, true);
      }
      for (const moduleKey of plan.disable) {
        await upsertModule(moduleKey, false);
        if (!disabledModules.includes(moduleKey)) {
          disabledModules.push(moduleKey);
        }
      }

      return { toggled, disabledModules };
    });

    await this.invalidateModulesCache(tenantId);

    await db.insert(tenantAuditLogs).values({
      id: `tal_${crypto.randomUUID()}`,
      tenantId,
      actor: "superadmin",
      event: "tenant.module.toggled",
      payload: JSON.stringify({ ...parsed, autoDisabledModules: toggledAndDisabled.disabledModules }),
      createdAt: now,
    });

    return {
      id: toggledAndDisabled.toggled.id,
      tenantId: toggledAndDisabled.toggled.tenantId,
      moduleKey: moduleKeySchema.parse(toggledAndDisabled.toggled.moduleKey),
      enabled: toggledAndDisabled.toggled.enabled === 1,
      createdAt: toggledAndDisabled.toggled.createdAt.toISOString(),
      updatedAt: toggledAndDisabled.toggled.updatedAt.toISOString(),
    };
  }

  async upsertTenantModuleConfig(tenantId: string, payload: TenantModuleConfigUpsertRequest): Promise<TenantModuleConfig> {
    const parsed = tenantModuleConfigUpsertRequestSchema.parse(payload);
    // The superadmin builder posts a partial `public_menu` config; replacing
    // the stored object outright would reset every field it did not send
    // (sections, merchandising, media, content). Merge onto the existing
    // config before normalising so omitted keys keep their previous value.
    const publicMenuBase =
      parsed.moduleKey === "public_menu"
        ? ((await this.getTenantModuleConfig(tenantId, "public_menu"))?.config ?? {})
        : {};
    const takeawayBase =
      parsed.moduleKey === "public_takeaway"
        ? normalizePublicTakeawayConfig((await this.getTenantModuleConfig(tenantId, "public_takeaway"))?.config ?? {})
        : null;
    const config = parsed.moduleKey === "course_rounds"
      ? courseRoundsConfigSchema.parse(parsed.config)
      : parsed.moduleKey === "public_menu"
        ? normalizePublicMenuConfig({ ...publicMenuBase, ...parsed.config })
        : parsed.moduleKey === "public_takeaway" && takeawayBase
          ? normalizePublicTakeawayConfig({
              ...takeawayBase,
              ...(parsed.config as Record<string, unknown>),
              pickup: {
                ...takeawayBase.pickup,
                ...((parsed.config as { pickup?: Record<string, unknown> }).pickup ?? {}),
              },
              payment: {
                ...takeawayBase.payment,
                ...((parsed.config as { payment?: Record<string, unknown> }).payment ?? {}),
              },
            })
          : parsed.config;
    const now = new Date();

    const existing = await db
      .select()
      .from(tenantModuleConfigs)
      .where(and(eq(tenantModuleConfigs.tenantId, tenantId), eq(tenantModuleConfigs.moduleKey, parsed.moduleKey)))
      .limit(1);

    let row;
    if (existing.length === 0) {
      const created = await db
        .insert(tenantModuleConfigs)
        .values({
          id: `tmc_${crypto.randomUUID()}`,
          tenantId,
          moduleKey: parsed.moduleKey,
          config: JSON.stringify(config),
          updatedAt: now,
        })
        .returning();
      row = created[0];
    } else {
      const updated = await db
        .update(tenantModuleConfigs)
        .set({ config: JSON.stringify(config), updatedAt: now })
        .where(eq(tenantModuleConfigs.id, existing[0].id))
        .returning();
      row = updated[0];
    }

    await db.insert(tenantAuditLogs).values({
      id: `tal_${crypto.randomUUID()}`,
      tenantId,
      actor: "superadmin",
      event: "tenant.module.config.upserted",
      payload: JSON.stringify({ ...parsed, config }),
      createdAt: now,
    });

    return {
      id: row.id,
      tenantId: row.tenantId,
      moduleKey: moduleKeySchema.parse(row.moduleKey),
      config: parsed.moduleKey === "course_rounds"
        ? courseRoundsConfigSchema.parse(JSON.parse(row.config))
        : parsed.moduleKey === "public_menu"
          ? normalizePublicMenuConfig(JSON.parse(row.config))
          : parsed.moduleKey === "public_takeaway"
            ? normalizePublicTakeawayConfig(JSON.parse(row.config))
            : JSON.parse(row.config),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async getCourseRoundsConfig(tenantId: string): Promise<CourseRoundsConfig> {
    const config = await this.getTenantModuleConfig(tenantId, "course_rounds");
    return courseRoundsConfigSchema.parse(config?.config ?? {});
  }

  /**
   * Tenant-facing update: merges a whitelisted patch onto the stored config and
   * preserves superadmin-only fields. Used by the backoffice menu editor.
   */
  async upsertTenantPublicMenuConfig(tenantId: string, patch: unknown): Promise<PublicMenuModuleConfig> {
    const existing = await this.getTenantModuleConfig(tenantId, "public_menu");
    const merged = mergeTenantPublicMenuConfig(existing?.config ?? {}, patch);
    const saved = await this.upsertTenantModuleConfig(tenantId, { moduleKey: "public_menu", config: merged });
    return normalizePublicMenuConfig(saved.config);
  }

  async getPublicMenuConfig(tenantId: string): Promise<PublicMenuModuleConfig> {
    const config = await this.getTenantModuleConfig(tenantId, "public_menu");
    return normalizePublicMenuConfig(config?.config ?? {});
  }

  async getPublicTakeawayConfig(tenantId: string): Promise<PublicTakeawayConfig> {
    const config = await this.getTenantModuleConfig(tenantId, "public_takeaway");
    return normalizePublicTakeawayConfig(config?.config ?? {});
  }

  async upsertTenantPublicTakeawayConfig(tenantId: string, patch: unknown): Promise<PublicTakeawayConfig> {
    const existing = await this.getPublicTakeawayConfig(tenantId);
    const input = (patch ?? {}) as Record<string, unknown>;
    const merged = normalizePublicTakeawayConfig({
      ...existing,
      ...input,
      pickup: {
        ...existing.pickup,
        ...((input.pickup as Record<string, unknown> | undefined) ?? {}),
      },
      payment: {
        ...existing.payment,
        ...((input.payment as Record<string, unknown> | undefined) ?? {}),
      },
    });
    const saved = await this.upsertTenantModuleConfig(tenantId, {
      moduleKey: "public_takeaway",
      config: merged,
    });
    return normalizePublicTakeawayConfig(saved.config);
  }

  async getTenantModuleConfig(tenantId: string, moduleKey: ModuleKey): Promise<TenantModuleConfig | null> {
    const rows = await db
      .select()
      .from(tenantModuleConfigs)
      .where(and(eq(tenantModuleConfigs.tenantId, tenantId), eq(tenantModuleConfigs.moduleKey, moduleKey)))
      .limit(1);

    if (rows.length === 0) {
      return null;
    }

    const row = rows[0];
    return {
      id: row.id,
      tenantId: row.tenantId,
      moduleKey: moduleKeySchema.parse(row.moduleKey),
      config: moduleKey === "course_rounds"
        ? courseRoundsConfigSchema.parse(JSON.parse(row.config))
        : moduleKey === "public_menu"
          ? normalizePublicMenuConfig(JSON.parse(row.config))
          : JSON.parse(row.config),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listPublicMenuCatalog(tenantId: string): Promise<{
    categories: Array<{ id: string; name: string; isActive: boolean }>;
    items: Array<{ id: string; name: string; categoryId?: string; category: string; isActive: boolean }>;
  }> {
    const [categoryRows, itemRows] = await Promise.all([
      db
        .select()
        .from(categories)
        .where(and(eq(categories.tenantId, tenantId), eq(categories.scope, "menu"))),
      db.select().from(menuItems).where(eq(menuItems.tenantId, tenantId)),
    ]);

    return {
      categories: categoryRows.map((row) => ({
        id: row.id,
        name: row.name,
        isActive: row.isActive === 1,
      })),
      items: itemRows.map((row) => ({
        id: row.id,
        name: row.name,
        categoryId: row.categoryId ?? undefined,
        category: row.category,
        isActive: row.isActive === 1,
      })),
    };
  }

  async listTenantAuditLogs(limit = 200): Promise<Array<{ id: string; tenantId?: string; actor: string; event: string; payload: unknown; createdAt: string }>> {
    const rows = await db.select().from(tenantAuditLogs).limit(limit);
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenantId ?? undefined,
      actor: row.actor,
      event: row.event,
      payload: JSON.parse(row.payload),
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async getEnabledModulesForTenant(tenantId: string): Promise<ModuleKey[]> {
    const cacheKey = `tenant:${tenantId}:modules`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as string[];
        return parsed.map((entry) => moduleKeySchema.parse(entry));
      } catch {
        console.debug(`[tenant] module cache deserialization failed for key ${cacheKey}, refreshing from DB`);
      }
    }

    const rows = await db
      .select({ moduleKey: tenantModules.moduleKey })
      .from(tenantModules)
      .where(and(eq(tenantModules.tenantId, tenantId), eq(tenantModules.enabled, 1)));

    const modules = rows.map((row) => moduleKeySchema.parse(row.moduleKey));
    await this.redis.set(cacheKey, JSON.stringify(modules), "EX", 300);
    return modules;
  }

  async invalidateModulesCache(tenantId: string): Promise<void> {
    await this.redis.del(`tenant:${tenantId}:modules`);
  }

  async resolveTenantBySlug(slug: string): Promise<Tenant | null> {
    const rows = await db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
    if (rows.length === 0) {
      return null;
    }

    return this.mapTenant(rows[0]);
  }

  async resolveTenantBySubdomain(subdomain: string): Promise<Tenant | null> {
    const rows = await db.select().from(tenants).where(eq(tenants.subdomain, subdomain)).limit(1);
    if (rows.length === 0) {
      return null;
    }

    return this.mapTenant(rows[0]);
  }

  /**
   * Resolve a tenant from the full request host (e.g. "test.acme.it").
   * Checked before the first-label subdomain strategy so tenants that share a
   * leading label (both "test") but differ by domain resolve correctly.
   */
  async resolveTenantByDomain(host: string): Promise<Tenant | null> {
    const normalized = host.trim().toLowerCase();
    if (normalized.length === 0) {
      return null;
    }

    const rows = await db.select().from(tenants).where(eq(tenants.domain, normalized)).limit(1);
    if (rows.length === 0) {
      return null;
    }

    return this.mapTenant(rows[0]);
  }

  private mapTenant(row: typeof tenants.$inferSelect): Tenant {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      subdomain: row.subdomain ?? undefined,
      domain: row.domain ?? undefined,
      isActive: row.isActive === 1,
      resolutionOrder: row.resolutionOrder
        .split(",")
        .map((entry) => entry.trim())
        .filter((entry): entry is "subdomain" | "slug" | "header" | "jwt" =>
          ["subdomain", "slug", "header", "jwt"].includes(entry),
        ),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
