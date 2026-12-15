import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { menuItems, tenantModuleConfigs } from "../src/db/schema";
import { normalizePublicMenuConfig } from "@gustopos/shared";

/**
 * One-off (idempotent) photo wiring for the Franks BURGERS heroes.
 *
 * The images themselves ship with the web app under
 * `apps/web/public/menu/franks/` (targeted 4:3 crops, WebP, produced with
 * sharp); this script only merges their entries into the `public_menu`
 * config's `itemMedia`, keyed by menu item id. Every other config key and
 * every pre-existing photo entry is preserved. `position` is the crop focal
 * point, which is what square thumbnails (cart) crop around.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... npx tsx apps/api/scripts/franks-burger-photos.ts --apply
 */
const TENANT_ID = process.env.FRANKS_TENANT_ID ?? "ten_26ed333e-9dbd-43f7-85b1-fe57054e9e6f";
const APPLY = process.argv.includes("--apply");

const BURGER_PHOTOS: Record<string, { url: string; alt: string; position: string }> = {
  "LUGLIO BURGER": {
    url: "/menu/franks/luglio-burger.webp",
    alt: "Luglio burger visto dall'alto con formaggio filante, cipolla rossa e patatine",
    position: "50% 46%",
  },
  "CARBO BURGER": {
    url: "/menu/franks/carbo-burger.webp",
    alt: "Carbo burger con bacon croccante, formaggio fuso e patatine",
    position: "50% 44%",
  },
  "SPICY COMBO": {
    url: "/menu/franks/spicy-combo.webp",
    alt: "Spicy combo burger con pancetta, formaggio e patatine",
    position: "50% 66%",
  },
  PORCELLUM: {
    url: "/menu/franks/porcellum.webp",
    alt: "Porcellum burger con formaggio fuso, pulled meat, onion ring e patatine con maionese",
    position: "50% 61%",
  },
  "PISTACCHIO BURGER": {
    url: "/menu/franks/pistacchio-burger.webp",
    alt: "Pistacchio burger con crema di pistacchio, mortadella, pomodoro e patatine",
    position: "50% 50%",
  },
  "SMOKY BURGER": {
    url: "/menu/franks/smoky-burger.webp",
    alt: "Smoky burger con doppio smashed, bacon, formaggio affumicato e patatine",
    position: "50% 57%",
  },
  "AGOSTO BURGER": {
    url: "/menu/franks/agosto-burger.webp",
    alt: "Agosto burger con mortadella, formaggio grigliato, salsa verde e patatine",
    position: "50% 44%",
  },
  "SMASH BURGER": {
    url: "/menu/franks/smash-burger.webp",
    alt: "Smash burger con doppio strato di carne, formaggio fuso, pomodoro e patatine",
    position: "50% 60%",
  },
};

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
  const storedMedia = (stored.itemMedia ?? {}) as Record<string, unknown>;
  const itemMedia: Record<string, unknown> = { ...storedMedia };
  const missing: string[] = [];

  for (const [name, media] of Object.entries(BURGER_PHOTOS)) {
    const id = idByName.get(normaliseName(name));
    if (!id) {
      missing.push(name);
      continue;
    }
    itemMedia[id] = media;
    console.log(`${name} -> ${id} ${media.url} (${media.position})`);
  }

  if (missing.length > 0) {
    console.error(`missing items, aborting: ${missing.join(", ")}`);
    process.exitCode = 1;
    return;
  }

  const next = normalizePublicMenuConfig({ ...stored, itemMedia });

  console.log(
    `itemMedia entries: ${Object.keys(storedMedia).length} -> ${Object.keys(itemMedia).length}`,
  );

  if (!APPLY) {
    console.log("Dry run. Re-run with --apply to write the config.");
    return;
  }

  await db
    .update(tenantModuleConfigs)
    .set({ config: JSON.stringify(next), updatedAt: new Date() })
    .where(eq(tenantModuleConfigs.id, row.id));

  console.log("Wired Franks burger photos into public_menu itemMedia.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
