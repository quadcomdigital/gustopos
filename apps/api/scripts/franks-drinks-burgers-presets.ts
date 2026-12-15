import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import {
  categories,
  menuItems,
  menuModifierGroups,
  menuModifierOptions,
  printStations,
  tenantModuleConfigs,
  tenants,
} from "../src/db/schema";

/**
 * One-off for tenant "franks": five POS presets that must NOT show up on the
 * public menu.
 *
 *   Drinks  → FRAGOLA REDBULL, PESCA LEMON, PESCA REDBULL   (€5.00)
 *   BURGERS → HAMBURGER, CHEDDAR E BACON                   (€6.00)
 *             CHICKEN, CHEDDAR E BACON                     (€6.00)
 *
 * The two burgers also get the standard "Base" group every franks burger
 * carries (Bun default +0, Panino +0, Piadina +1, A piatto +1). Its shape is
 * cloned from a template burger, so ingredient/container ids stay the tenant's
 * own instead of being hardcoded here.
 *
 * Station is pinned per preset and NOT inherited from the category: franks'
 * `Drinks` category points at Cucina while every drink overrides the station to
 * Bar, so the category default would send drink tickets to the wrong printer.
 *
 * Visibility: the rows stay in the catalog and remain orderable at the POS, and
 * their ids are appended to `hiddenItemIds` of the `public_menu` module config
 * (the tenant-editable per-dish switch), so the online menu never lists them.
 *
 * Idempotent: an item with the same name (unique per tenant) is reused and
 * realigned; ids already in `hiddenItemIds` are not duplicated. Run with
 * --dry-run first.
 *
 * Usage:
 *   DATABASE_URL=... npx tsx apps/api/scripts/franks-drinks-burgers-presets.ts [--dry-run]
 */
const DRY_RUN = process.argv.includes("--dry-run");
const TENANT_SLUG = "franks";
const TENANT_ID = process.env.FRANKS_TENANT_ID ?? "ten_26ed333e-9dbd-43f7-85b1-fe57054e9e6f";

type Preset = {
  name: string;
  price: string;
  categoryName: string;
  stationName: string;
  printArea: string;
  /** Burgers: attach the required "Base" group (Bun / Panino / Piadina / A piatto). */
  baseGroup?: boolean;
};

const BASE_GROUP_NAME = "Base";
/** Any existing BURGERS product can act as the shape donor; SMASH BURGER is the plainest. */
const BASE_GROUP_TEMPLATE_ITEM = "SMASH BURGER";

const PRESETS: Preset[] = [
  { name: "FRAGOLA REDBULL", price: "5.00", categoryName: "Drinks", stationName: "Bar", printArea: "bar" },
  { name: "PESCA LEMON", price: "5.00", categoryName: "Drinks", stationName: "Bar", printArea: "bar" },
  { name: "PESCA REDBULL", price: "5.00", categoryName: "Drinks", stationName: "Bar", printArea: "bar" },
  {
    name: "HAMBURGER, CHEDDAR E BACON",
    price: "6.00",
    categoryName: "BURGERS",
    stationName: "Cucina",
    printArea: "kitchen",
    baseGroup: true,
  },
  {
    name: "CHICKEN, CHEDDAR E BACON",
    price: "6.00",
    categoryName: "BURGERS",
    stationName: "Cucina",
    printArea: "kitchen",
    baseGroup: true,
  },
];

const newId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

async function main() {
  const log = (message: string) => console.log(message);

  const tenantRows = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, TENANT_SLUG))
    .limit(1);
  const tenantId = tenantRows[0]?.id ?? TENANT_ID;
  if (!tenantRows[0]?.id) {
    log(`tenant "${TENANT_SLUG}" non trovato per slug: uso l'id ${TENANT_ID}`);
  }
  log(`tenant ${tenantId}${DRY_RUN ? " (dry-run)" : ""}`);

  // ── Categories and stations the presets belong to ──────────────────────────
  const categoryRows = await db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(and(eq(categories.tenantId, tenantId), eq(categories.scope, "menu")));
  const categoryByName = new Map(categoryRows.map((row) => [row.name, row.id]));

  const stationRows = await db
    .select({ id: printStations.id, name: printStations.name })
    .from(printStations)
    .where(and(eq(printStations.tenantId, tenantId), eq(printStations.isActive, 1)));
  const stationByName = new Map(stationRows.map((row) => [row.name, row.id]));

  for (const preset of PRESETS) {
    if (!categoryByName.has(preset.categoryName)) {
      throw new Error(`categoria "${preset.categoryName}" non trovata per ${TENANT_SLUG}`);
    }
    if (!stationByName.has(preset.stationName)) {
      throw new Error(`stazione "${preset.stationName}" non trovata per ${TENANT_SLUG}`);
    }
  }

  // ── Items ──────────────────────────────────────────────────────────────────
  const touchedIds: string[] = [];
  const itemIdByName = new Map<string, string>();

  for (const preset of PRESETS) {
    const categoryId = categoryByName.get(preset.categoryName)!;
    const stationId = stationByName.get(preset.stationName)!;

    const existing = await db
      .select({
        id: menuItems.id,
        price: menuItems.price,
        category: menuItems.category,
        categoryId: menuItems.categoryId,
        stationId: menuItems.stationId,
        isActive: menuItems.isActive,
      })
      .from(menuItems)
      .where(and(eq(menuItems.tenantId, tenantId), eq(menuItems.name, preset.name)))
      .limit(1);

    const current = existing[0];
    if (current) {
      touchedIds.push(current.id);
      itemIdByName.set(preset.name, current.id);
      const priceMatches = Number(current.price) === Number(preset.price);
      const inPlace =
        priceMatches &&
        current.category === preset.categoryName &&
        current.categoryId === categoryId &&
        current.stationId === stationId &&
        current.isActive === 1;
      if (inPlace) {
        log(`[item] "${preset.name}" già a posto (${current.id}, €${Number(current.price).toFixed(2)})`);
        continue;
      }
      if (DRY_RUN) {
        log(`[item] (dry-run) allineerei "${preset.name}" → ${preset.categoryName}, €${preset.price}, stazione ${preset.stationName}`);
        continue;
      }
      await db
        .update(menuItems)
        .set({
          price: preset.price,
          category: preset.categoryName,
          categoryId,
          stationId,
          printAreas: JSON.stringify([preset.printArea]),
          isActive: 1,
          updatedAt: new Date(),
        })
        .where(eq(menuItems.id, current.id));
      log(`[item] "${preset.name}" allineato → ${preset.categoryName}, €${preset.price}, stazione ${preset.stationName} (${current.id})`);
      continue;
    }

    if (DRY_RUN) {
      log(`[item] (dry-run) creerei "${preset.name}" → ${preset.categoryName}, €${preset.price}, stazione ${preset.stationName}`);
      continue;
    }

    const itemId = newId("m");
    await db.insert(menuItems).values({
      id: itemId,
      tenantId,
      name: preset.name,
      price: preset.price,
      category: preset.categoryName,
      categoryId,
      stationId,
      printAreas: JSON.stringify([preset.printArea]),
      isActive: 1,
    });
    touchedIds.push(itemId);
    itemIdByName.set(preset.name, itemId);
    log(`[item] "${preset.name}" creato → ${preset.categoryName}, €${preset.price}, stazione ${preset.stationName} (${itemId})`);
  }

  // ── Standard "Base" group on the burgers ───────────────────────────────────
  // Every franks BURGERS product has exactly one required group, "Base", with
  // Bun (default, +0), Panino (+0), Piadina (+1) and A piatto (+1). The shape is
  // cloned from a template product (not hardcoded) so the ingredient and
  // container ids are this tenant's own.
  const burgerNames = PRESETS.filter((preset) => preset.baseGroup).map((preset) => preset.name);

  if (burgerNames.length > 0) {
    const templateRows = await db
      .select({ id: menuItems.id })
      .from(menuItems)
      .where(and(eq(menuItems.tenantId, tenantId), eq(menuItems.name, BASE_GROUP_TEMPLATE_ITEM)))
      .limit(1);
    const templateItemId = templateRows[0]?.id;
    if (!templateItemId) {
      throw new Error(`prodotto modello "${BASE_GROUP_TEMPLATE_ITEM}" non trovato per ${TENANT_SLUG}`);
    }

    const templateGroups = await db
      .select()
      .from(menuModifierGroups)
      .where(and(eq(menuModifierGroups.tenantId, tenantId), eq(menuModifierGroups.menuItemId, templateItemId)));
    const templateGroup = templateGroups.find((group) => group.name === BASE_GROUP_NAME);
    if (!templateGroup) {
      throw new Error(`gruppo "${BASE_GROUP_NAME}" non trovato su "${BASE_GROUP_TEMPLATE_ITEM}"`);
    }

    const templateOptions = await db
      .select()
      .from(menuModifierOptions)
      .where(and(eq(menuModifierOptions.tenantId, tenantId), eq(menuModifierOptions.groupId, templateGroup.id)))
      .orderBy(menuModifierOptions.sortOrder);

    for (const name of burgerNames) {
      const itemId = itemIdByName.get(name);
      if (!itemId) {
        log(`[base] (dry-run) creerei il gruppo "${BASE_GROUP_NAME}" su "${name}" con ${templateOptions.length} opzioni`);
        continue;
      }

      const existingGroups = await db
        .select({ id: menuModifierGroups.id, name: menuModifierGroups.name })
        .from(menuModifierGroups)
        .where(and(eq(menuModifierGroups.tenantId, tenantId), eq(menuModifierGroups.menuItemId, itemId)));
      if (existingGroups.some((group) => group.name === BASE_GROUP_NAME)) {
        log(`[base] "${name}" ha già il gruppo "${BASE_GROUP_NAME}"`);
        continue;
      }
      if (DRY_RUN) {
        log(`[base] (dry-run) creerei il gruppo "${BASE_GROUP_NAME}" su "${name}" con ${templateOptions.length} opzioni`);
        continue;
      }

      const groupId = newId("mg");
      await db.insert(menuModifierGroups).values({
        id: groupId,
        tenantId,
        menuItemId: itemId,
        name: templateGroup.name,
        required: templateGroup.required,
        minSelections: templateGroup.minSelections,
        maxSelections: templateGroup.maxSelections,
        multiSelectPriceMode: templateGroup.multiSelectPriceMode,
        sortOrder: templateGroup.sortOrder,
      });

      for (const option of templateOptions) {
        await db.insert(menuModifierOptions).values({
          id: newId("mo"),
          tenantId,
          groupId,
          name: option.name,
          inventoryItemId: option.inventoryItemId,
          referenceId: option.referenceId,
          componentType: option.componentType,
          componentId: option.componentId,
          priceDelta: option.priceDelta,
          priceMultiplier: option.priceMultiplier,
          isDefault: option.isDefault,
          isActive: option.isActive,
          sortOrder: option.sortOrder,
          quantity: option.quantity,
          unit: option.unit,
        });
      }

      log(
        `[base] "${name}" → gruppo "${BASE_GROUP_NAME}" con ${templateOptions.length} opzioni ` +
        `(${templateOptions.map((option) => option.name).join(", ")})`,
      );
    }
  }

  // ── Hide them from the public menu ─────────────────────────────────────────
  // `is_jolly` / `is_open_price` are capability flags, not storage for "hide
  // this preset": per-dish visibility lives in the public_menu module config.
  const configRows = await db
    .select({ id: tenantModuleConfigs.id, config: tenantModuleConfigs.config })
    .from(tenantModuleConfigs)
    .where(and(eq(tenantModuleConfigs.tenantId, tenantId), eq(tenantModuleConfigs.moduleKey, "public_menu")))
    .limit(1);
  const configRow = configRows[0];

  if (!configRow) {
    log(`[hidden] nessuna config public_menu per "${TENANT_SLUG}": nessun menu pubblico da nascondere`);
  } else if (DRY_RUN && touchedIds.length === 0) {
    log("[hidden] (dry-run) aggiungerei i 5 preset a hiddenItemIds");
  } else {
    let config: Record<string, unknown>;
    try {
      config = JSON.parse(configRow.config) as Record<string, unknown>;
    } catch {
      throw new Error("public_menu config non è JSON valido");
    }
    const hidden = Array.isArray(config.hiddenItemIds) ? (config.hiddenItemIds as string[]) : [];
    const missing = touchedIds.filter((id) => !hidden.includes(id));
    if (missing.length === 0) {
      log("[hidden] tutti i preset sono già nascosti dal menu pubblico");
    } else if (DRY_RUN) {
      log(`[hidden] (dry-run) aggiungerei ${missing.length} id a hiddenItemIds`);
    } else {
      config.hiddenItemIds = [...hidden, ...missing];
      await db
        .update(tenantModuleConfigs)
        .set({ config: JSON.stringify(config), updatedAt: new Date() })
        .where(eq(tenantModuleConfigs.id, configRow.id));
      log(`[hidden] ${missing.length} preset nascosti dal menu pubblico (hiddenItemIds)`);
    }
  }

  log("\n=== RIEPILOGO ===");
  log(
    JSON.stringify(
      {
        dryRun: DRY_RUN,
        tenantId,
        presets: PRESETS.map((preset) => ({
          name: preset.name,
          price: preset.price,
          category: preset.categoryName,
          station: preset.stationName,
          hiddenFromPublicMenu: true,
          baseGroup: preset.baseGroup === true,
        })),
        itemIds: touchedIds,
      },
      null,
      2,
    ),
  );
}

main()
  .then(() => pool.end())
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
    return pool.end();
  });
