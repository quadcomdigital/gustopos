import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import {
  categories,
  categoryModifierPoolCategories,
  categoryModifierPoolOptions,
  categoryModifierPools,
  inventory,
  menuItemComponents,
  menuItems,
  prepItems,
  tenants,
} from "../src/db/schema";

/**
 * One-off per tenant "franks":
 *
 *  1. SHOT → € 1,50 (prima € 1,00).
 *  2. LUGLIO BURGER → i 2× prep "Smash" (180 g totali) diventano 1× ingrediente
 *     "Hamburger 180g", come FRANK'S e BURRO. Il prezzo del prodotto non cambia.
 *  3. Pool "AGGIUNTA" dei burgers → verifica che "SMASH2" ci sia; è già presente
 *     e punta di proposito al prep "Smash" (stessa preparazione, stock capiente),
 *     quindi normalmente non scrive nulla. Se mancasse, la ricrea identica e
 *     collega il pool alla categoria BURGERS.
 *
 * Idempotente: rieseguirlo non duplica né componenti né opzioni. Run con
 * --dry-run prima.
 *
 * Note operative:
 *  - La riga ingredienti del menu pubblico di LUGLIO BURGER guadagna
 *    "Hamburger 180g" (è un ingrediente, non un prep).
 *  - Gli ordini LUGLIO non consumano più il prep Smash ma 1 pz di
 *    "Hamburger 180g": la giacenza va mantenuta.
 *
 * Usage:
 *   DATABASE_URL=... npx tsx apps/api/scripts/franks-shot-price-luglio-hamburger.ts [--dry-run]
 */
const DRY_RUN = process.argv.includes("--dry-run");
const TENANT_SLUG = "franks";

const SHOT_NAME = "SHOT";
const SHOT_PRICE = "1.50";

const BURGER_ITEM_NAME = "LUGLIO BURGER";
const SMASH_PREP_NAME = "Smash";
const HAMBURGER_INGREDIENT_NAME = "Hamburger 180g";
const HAMBURGER_QUANTITY = "1";
/** Same unit used by FRANK'S/BURRO for Hamburger 180g, despite the kg inventory unit. */
const HAMBURGER_UNIT = "pz";

const POOL_NAME = "AGGIUNTA";
const POOL_CATEGORY_NAME = "BURGERS";
const SMASH2_OPTION_NAME = "SMASH2";
const SMASH2_PRICE_DELTA = "1.00";
const SMASH2_SORT_ORDER = 31;
/**
 * Confirmed by the venue: SMASH2 intentionally deducts the "Smash" prep, not
 * "Smash2" (same 90 g preparation, and prep Smash2 currently has zero stock).
 */
const SMASH2_COMPONENT_PREP_NAME = "Smash";

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;

async function main() {
  const log = (message: string) => console.log(message);

  const tenantRows = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, TENANT_SLUG))
    .limit(1);
  const tenantId = tenantRows[0]?.id;
  if (!tenantId) throw new Error(`tenant "${TENANT_SLUG}" non trovato`);
  log(`tenant ${tenantId}${DRY_RUN ? "  [dry-run: niente scritture]" : ""}`);

  // ── 1. SHOT → € 1,50 ───────────────────────────────────────────────────────
  log("\n── SHOT ──");
  const shotRows = await db
    .select()
    .from(menuItems)
    .where(and(eq(menuItems.tenantId, tenantId), eq(menuItems.name, SHOT_NAME)))
    .limit(1);
  const shot = shotRows[0];
  if (!shot) throw new Error(`prodotto "${SHOT_NAME}" non trovato`);

  const currentShotPrice = Number(shot.price);
  if (currentShotPrice === Number(SHOT_PRICE)) {
    log(`  già a € ${currentShotPrice.toFixed(2)}, nessuna modifica`);
  } else if (DRY_RUN) {
    log(`  (dry-run) porterei € ${currentShotPrice.toFixed(2)} → € ${SHOT_PRICE}`);
  } else {
    await db
      .update(menuItems)
      .set({ price: SHOT_PRICE, updatedAt: new Date() })
      .where(eq(menuItems.id, shot.id));
    log(`  prezzo € ${currentShotPrice.toFixed(2)} → € ${SHOT_PRICE}`);
  }

  // ── 2. LUGLIO BURGER: Smash ×2 → Hamburger 180g ×1 ────────────────────────
  log("\n── LUGLIO BURGER ──");
  const burgerRows = await db
    .select()
    .from(menuItems)
    .where(and(eq(menuItems.tenantId, tenantId), eq(menuItems.name, BURGER_ITEM_NAME)))
    .limit(1);
  const burger = burgerRows[0];
  if (!burger) throw new Error(`prodotto "${BURGER_ITEM_NAME}" non trovato`);
  log(`  prodotto ${burger.id} (€ ${Number(burger.price).toFixed(2)}, ${burger.category})`);

  const smashRows = await db
    .select({ id: prepItems.id })
    .from(prepItems)
    .where(and(eq(prepItems.tenantId, tenantId), eq(prepItems.name, SMASH_PREP_NAME)))
    .limit(1);
  const smashPrepId = smashRows[0]?.id;
  if (!smashPrepId) throw new Error(`prep "${SMASH_PREP_NAME}" non trovato`);

  const hamburgerRows = await db
    .select({ id: inventory.id, unit: inventory.unit })
    .from(inventory)
    .where(and(eq(inventory.tenantId, tenantId), eq(inventory.name, HAMBURGER_INGREDIENT_NAME)))
    .limit(1);
  const hamburger = hamburgerRows[0];
  if (!hamburger) throw new Error(`ingrediente "${HAMBURGER_INGREDIENT_NAME}" non trovato`);

  const recipeRows = await db
    .select()
    .from(menuItemComponents)
    .where(and(eq(menuItemComponents.tenantId, tenantId), eq(menuItemComponents.menuItemId, burger.id)));

  const smashEdge = recipeRows.find(
    (row) => row.componentType === "prep" && row.componentId === smashPrepId,
  );
  const hamburgerEdge = recipeRows.find(
    (row) => row.componentType === "ingredient" && row.componentId === hamburger.id,
  );

  if (smashEdge) {
    if (DRY_RUN) {
      log(`  (dry-run) rimuoverei ${SMASH_PREP_NAME} × ${Number(smashEdge.quantity)} ${smashEdge.unit}`);
    } else {
      await db
        .delete(menuItemComponents)
        .where(
          and(
            eq(menuItemComponents.tenantId, tenantId),
            eq(menuItemComponents.menuItemId, burger.id),
            eq(menuItemComponents.componentType, "prep"),
            eq(menuItemComponents.componentId, smashPrepId),
          ),
        );
      log(`  rimosso ${SMASH_PREP_NAME} × ${Number(smashEdge.quantity)} ${smashEdge.unit}`);
    }
  } else {
    log(`  ${SMASH_PREP_NAME} già assente dalla ricetta`);
  }

  if (!hamburgerEdge) {
    if (DRY_RUN) {
      log(`  (dry-run) aggiungerei ${HAMBURGER_INGREDIENT_NAME} × ${HAMBURGER_QUANTITY} ${HAMBURGER_UNIT}`);
    } else {
      await db.insert(menuItemComponents).values({
        id: newId("mic"),
        tenantId,
        menuItemId: burger.id,
        componentType: "ingredient",
        componentId: hamburger.id,
        quantity: HAMBURGER_QUANTITY,
        unit: HAMBURGER_UNIT,
      });
      log(`  aggiunto ${HAMBURGER_INGREDIENT_NAME} × ${HAMBURGER_QUANTITY} ${HAMBURGER_UNIT}`);
    }
  } else {
    const aligned =
      Number(hamburgerEdge.quantity) === Number(HAMBURGER_QUANTITY) &&
      hamburgerEdge.unit === HAMBURGER_UNIT;
    if (aligned) {
      log(`  ${HAMBURGER_INGREDIENT_NAME} già presente × ${HAMBURGER_QUANTITY} ${HAMBURGER_UNIT}`);
    } else if (DRY_RUN) {
      log(
        `  (dry-run) riallineerei ${HAMBURGER_INGREDIENT_NAME} ` +
          `${Number(hamburgerEdge.quantity)} ${hamburgerEdge.unit} → ${HAMBURGER_QUANTITY} ${HAMBURGER_UNIT}`,
      );
    } else {
      await db
        .update(menuItemComponents)
        .set({ quantity: HAMBURGER_QUANTITY, unit: HAMBURGER_UNIT })
        .where(eq(menuItemComponents.id, hamburgerEdge.id));
      log(
        `  riallineato ${HAMBURGER_INGREDIENT_NAME} ` +
          `${Number(hamburgerEdge.quantity)} ${hamburgerEdge.unit} → ${HAMBURGER_QUANTITY} ${HAMBURGER_UNIT}`,
      );
    }
  }
  log(`  nota: unità inventario "${HAMBURGER_INGREDIENT_NAME}" = ${hamburger.unit}; ricetta in ${HAMBURGER_UNIT} come FRANK'S/BURRO`);

  // ── 3. Pool AGGIUNTA → SMASH2 presente e collegata ai BURGERS ──────────────
  log("\n── POOL AGGIUNTA / SMASH2 ──");
  const poolRows = await db
    .select()
    .from(categoryModifierPools)
    .where(and(eq(categoryModifierPools.tenantId, tenantId), eq(categoryModifierPools.name, POOL_NAME)))
    .limit(1);
  const pool = poolRows[0];
  if (!pool) throw new Error(`pool "${POOL_NAME}" non trovata`);

  const burgerCategoryRows = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.tenantId, tenantId), eq(categories.name, POOL_CATEGORY_NAME)))
    .limit(1);
  const burgerCategoryId = burgerCategoryRows[0]?.id;
  if (!burgerCategoryId) throw new Error(`categoria "${POOL_CATEGORY_NAME}" non trovata`);

  const poolLinkRows = await db
    .select()
    .from(categoryModifierPoolCategories)
    .where(
      and(
        eq(categoryModifierPoolCategories.tenantId, tenantId),
        eq(categoryModifierPoolCategories.poolId, pool.id),
        eq(categoryModifierPoolCategories.categoryId, burgerCategoryId),
      ),
    )
    .limit(1);
  if (poolLinkRows.length > 0) {
    log(`  pool "${POOL_NAME}" già collegata a ${POOL_CATEGORY_NAME}`);
  } else if (DRY_RUN) {
    log(`  (dry-run) collegherei la pool "${POOL_NAME}" alla categoria ${POOL_CATEGORY_NAME}`);
  } else {
    await db.insert(categoryModifierPoolCategories).values({
      id: newId("cmpc"),
      tenantId,
      poolId: pool.id,
      categoryId: burgerCategoryId,
    });
    log(`  pool "${POOL_NAME}" collegata alla categoria ${POOL_CATEGORY_NAME}`);
  }

  // SMASH2 deducts the Smash prep on purpose (same 90 g preparation).
  const smash2PrepRows = await db
    .select({ id: prepItems.id })
    .from(prepItems)
    .where(and(eq(prepItems.tenantId, tenantId), eq(prepItems.name, SMASH2_COMPONENT_PREP_NAME)))
    .limit(1);
  const smash2PrepId = smash2PrepRows[0]?.id;
  if (!smash2PrepId) throw new Error(`prep "${SMASH2_COMPONENT_PREP_NAME}" non trovato`);

  const optionRows = await db
    .select()
    .from(categoryModifierPoolOptions)
    .where(
      and(
        eq(categoryModifierPoolOptions.tenantId, tenantId),
        eq(categoryModifierPoolOptions.poolId, pool.id),
        eq(categoryModifierPoolOptions.name, SMASH2_OPTION_NAME),
      ),
    )
    .limit(1);
  const smash2 = optionRows[0];

  if (!smash2) {
    if (DRY_RUN) {
      log(`  (dry-run) creerei "${SMASH2_OPTION_NAME}" (+€ ${SMASH2_PRICE_DELTA}, prep ${SMASH2_COMPONENT_PREP_NAME})`);
    } else {
      await db.insert(categoryModifierPoolOptions).values({
        id: newId("cmpo"),
        tenantId,
        poolId: pool.id,
        name: SMASH2_OPTION_NAME,
        componentType: "prep",
        componentId: smash2PrepId,
        quantity: "1",
        unit: "pz",
        priceDelta: SMASH2_PRICE_DELTA,
        isActive: 1,
        sortOrder: SMASH2_SORT_ORDER,
      });
      log(`  creata "${SMASH2_OPTION_NAME}" (+€ ${SMASH2_PRICE_DELTA}, prep ${SMASH2_COMPONENT_PREP_NAME})`);
    }
  } else {
    log(
      `  "${SMASH2_OPTION_NAME}" già presente (€ ${Number(smash2.priceDelta).toFixed(2)}, ` +
        `${smash2.componentType}:${smash2.componentId}, active=${smash2.isActive})`,
    );
    if (smash2.isActive !== 1) {
      if (DRY_RUN) {
        log("  (dry-run) la riattiverei");
      } else {
        await db
          .update(categoryModifierPoolOptions)
          .set({ isActive: 1 })
          .where(eq(categoryModifierPoolOptions.id, smash2.id));
        log("  riattivata");
      }
    }
  }

  log("\n=== RIEPILOGO ===");
  log(
    JSON.stringify(
      {
        dryRun: DRY_RUN,
        tenantId,
        shot: { id: shot.id, from: Number(shot.price), to: Number(SHOT_PRICE) },
        burger: {
          id: burger.id,
          name: BURGER_ITEM_NAME,
          removed: smashEdge ? `${SMASH_PREP_NAME} x${Number(smashEdge.quantity)}` : null,
          added: `${HAMBURGER_INGREDIENT_NAME} x${HAMBURGER_QUANTITY} ${HAMBURGER_UNIT}`,
        },
        smash2PoolOption: {
          pool: POOL_NAME,
          name: SMASH2_OPTION_NAME,
          existed: Boolean(smash2),
          component: `${smash2?.componentType ?? "prep"}:${smash2?.componentId ?? smash2PrepId}`,
        },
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
