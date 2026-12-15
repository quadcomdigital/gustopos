import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { menuItems, tenantModuleConfigs } from "../src/db/schema";
import { normalizePublicMenuConfig } from "@gustopos/shared";

/**
 * Removes placeholder/fallback photos from the Franks public menu.
 *
 * BURRO XXL and BURRO inherited the generic smash-burger still life from the
 * original seed; that file is now SMASH BURGER's dedicated photo, so both
 * cards showed the wrong sandwich (BURRO XXL is a piadina with crocchè and
 * onion rings; BURRO is a 180g burger with crocchè). A wrong photo is worse
 * than none: without an `itemMedia` entry the grid collapses these to
 * compact rows. Re-add entries here (or via the design editor) once real
 * photos exist.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... npx tsx apps/api/scripts/franks-remove-fallback-photos.ts --apply
 */
const TENANT_ID = process.env.FRANKS_TENANT_ID ?? "ten_26ed333e-9dbd-43f7-85b1-fe57054e9e6f";
const APPLY = process.argv.includes("--apply");

const REMOVE_NAMES = ["BURRO XXL", "BURRO"];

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
  const itemMedia = { ...((stored.itemMedia ?? {}) as Record<string, unknown>) };
  const missing: string[] = [];

  for (const name of REMOVE_NAMES) {
    const id = idByName.get(normaliseName(name));
    if (!id) {
      missing.push(name);
      continue;
    }
    const had = id in itemMedia;
    delete itemMedia[id];
    console.log(`${name} -> ${id}${had ? " (fallback photo removed)" : " (no photo entry)"}`);
  }

  if (missing.length > 0) {
    console.error(`missing items, aborting: ${missing.join(", ")}`);
    process.exitCode = 1;
    return;
  }

  const next = normalizePublicMenuConfig({ ...stored, itemMedia });

  if (!APPLY) {
    console.log(`Dry run. itemMedia entries would drop to ${Object.keys(itemMedia).length}.`);
    return;
  }

  await db
    .update(tenantModuleConfigs)
    .set({ config: JSON.stringify(next), updatedAt: new Date() })
    .where(eq(tenantModuleConfigs.id, row.id));

  console.log("Removed fallback photos (compact rows instead; POS unchanged).");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
