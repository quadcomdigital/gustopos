import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { menuItems, tenantModuleConfigs } from "../src/db/schema";
import { normalizePublicMenuConfig } from "@gustopos/shared";

/**
 * One-off (idempotent) hide-list for the Franks public menu.
 *
 * Adds internal/service or mis-categorised catalogue entries to the
 * `public_menu` config's `hiddenItemIds`, which filters them out of
 * `getPublicMenu` only — the POS catalogue (`menu_items.is_active`) is
 * untouched, so waiters keep selling them in house.
 *
 * Why these items (owner-confirmed 2026-12-15):
 *  - BASE           — bread-choice skeleton (Bun/Panino/Piadina/A piatto),
 *                     no recipe or description; a counter building block.
 *  - COCKTAIL       — "Base componibile" group with zero options, next to
 *                     the real named cocktails.
 *  - SHOT           — generic shot with no description or options.
 *  - TAGLIO TORTA   — service charge sitting in the drinks list.
 *  - Pacco Patatine — filed under Dolci; covered by Vaschetta Patatine.
 *  - GELATO / GELATO CONFEZIONATO — removed from the public menu by request.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... npx tsx apps/api/scripts/franks-hide-items.ts --apply
 */
const TENANT_ID = process.env.FRANKS_TENANT_ID ?? "ten_26ed333e-9dbd-43f7-85b1-fe57054e9e6f";
const APPLY = process.argv.includes("--apply");

const HIDE_NAMES = [
  "BASE",
  "COCKTAIL",
  "TAGLIO TORTA",
  "Pacco Patatine",
  "SHOT",
  "GELATO",
  "GELATO CONFEZIONATO",
];

function normaliseName(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, " ");
}

async function main() {
  const rows = await db
    .select()
    .from(tenantModuleConfigs)
    .where(
      and(eq(tenantModuleConfigs.tenantId, TENANT_ID), eq(tenantModuleConfigs.moduleKey, "public_menu")),
    )
    .limit(1);

  const row = rows[0];
  if (!row) throw new Error(`public_menu config not found for tenant ${TENANT_ID}`);

  const menuRows = await db
    .select({ id: menuItems.id, name: menuItems.name })
    .from(menuItems)
    .where(eq(menuItems.tenantId, TENANT_ID));

  const idByName = new Map(menuRows.map((item) => [normaliseName(item.name), item.id]));

  const stored = JSON.parse(row.config) as Record<string, unknown>;
  const storedHidden = Array.isArray(stored.hiddenItemIds)
    ? stored.hiddenItemIds.filter((entry): entry is string => typeof entry === "string")
    : [];
  const hiddenItemIds = [...storedHidden];
  const missing: string[] = [];

  for (const name of HIDE_NAMES) {
    const id = idByName.get(normaliseName(name));
    if (!id) {
      missing.push(name);
      continue;
    }
    if (!hiddenItemIds.includes(id)) hiddenItemIds.push(id);
    console.log(`${name} -> ${id}${storedHidden.includes(id) ? " (already hidden)" : ""}`);
  }

  if (missing.length > 0) {
    console.error(`missing items, aborting: ${missing.join(", ")}`);
    process.exitCode = 1;
    return;
  }

  const next = normalizePublicMenuConfig({ ...stored, hiddenItemIds });

  console.log(`hiddenItemIds: ${storedHidden.length} -> ${hiddenItemIds.length}`);

  if (!APPLY) {
    console.log("Dry run. Re-run with --apply to write the config.");
    return;
  }

  await db
    .update(tenantModuleConfigs)
    .set({ config: JSON.stringify(next), updatedAt: new Date() })
    .where(eq(tenantModuleConfigs.id, row.id));

  console.log("Hid the listed items from the Franks public menu (POS unchanged).");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
