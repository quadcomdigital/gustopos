import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { tenantModuleConfigs } from "../src/db/schema";
import { normalizePublicTakeawayConfig } from "@gustopos/shared";

/**
 * One-off Franks takeaway presentation config:
 * - pickup every day 18:00 → 01:00, Thursday closed, last slot 00:30;
 * - 15-minute slots, 30-minute lead time, 7 bookable days;
 * - Flatpay provider left off until the tenant pastes a static link in the
 *   "Asporto" settings tab.
 *
 * The script is idempotent and only writes `public_takeaway` JSON.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... npx tsx apps/api/scripts/franks-takeaway-config-seed.ts --apply
 */
const TENANT_ID = process.env.FRANKS_TENANT_ID ?? "ten_26ed333e-9dbd-43f7-85b1-fe57054e9e6f";
const APPLY = process.argv.includes("--apply");

const config = normalizePublicTakeawayConfig({
  minOrderAmount: 0,
  maxItems: 20,
  pickupEtaRequired: true,
  allowNotes: true,
  pickup: {
    enabled: true,
    timezone: "Europe/Rome",
    leadMinutes: 30,
    slotMinutes: 15,
    maxDaysAhead: 7,
    lastSlotBeforeCloseMinutes: 30,
    weekly: [
      { weekday: 1, closed: false, open: "18:00", close: "01:00" },
      { weekday: 2, closed: false, open: "18:00", close: "01:00" },
      { weekday: 3, closed: false, open: "18:00", close: "01:00" },
      { weekday: 4, closed: true, open: "18:00", close: "01:00" },
      { weekday: 5, closed: false, open: "18:00", close: "01:00" },
      { weekday: 6, closed: false, open: "18:00", close: "01:00" },
      { weekday: 0, closed: false, open: "18:00", close: "01:00" },
    ],
    closedDates: [],
  },
  payment: {
    provider: "none",
    label: "Paga con Flatpay",
    note: "Completa il pagamento dal link, poi il locale verificherà l’incasso.",
    requireBeforePickup: true,
    showOnConfirmation: true,
  },
});

async function main() {
  const rows = await db
    .select()
    .from(tenantModuleConfigs)
    .where(and(
      eq(tenantModuleConfigs.tenantId, TENANT_ID),
      eq(tenantModuleConfigs.moduleKey, "public_takeaway"),
    ))
    .limit(1);

  const existing = rows[0];
  const next = normalizePublicTakeawayConfig({
    ...(existing ? JSON.parse(existing.config) : {}),
    ...config,
    pickup: {
      ...config.pickup,
    },
    payment: {
      // Keep a Flatpay link already configured by the tenant; only seed the
      // schedule and the safe default payment copy.
      ...config.payment,
      ...(existing ? (JSON.parse(existing.config).payment ?? {}) : {}),
    },
  });

  console.log(`tenant: ${TENANT_ID}`);
  console.log(JSON.stringify(next, null, 2));

  if (!APPLY) {
    console.log("Dry run. Re-run with --apply to write public_takeaway.");
    return;
  }

  if (existing) {
    await db
      .update(tenantModuleConfigs)
      .set({ config: JSON.stringify(next), updatedAt: new Date() })
      .where(eq(tenantModuleConfigs.id, existing.id));
  } else {
    await db.insert(tenantModuleConfigs).values({
      id: `tmc_${crypto.randomUUID()}`,
      tenantId: TENANT_ID,
      moduleKey: "public_takeaway",
      config: JSON.stringify(next),
      updatedAt: new Date(),
    });
  }
  console.log("Seeded Franks public_takeaway config.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
