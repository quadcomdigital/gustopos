import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import {
  menuItems,
  menuItemComponents,
  menuModifierGroups,
  menuModifierOptions,
  menuModifierOptionOverrides,
  tenantModuleConfigs,
  tenants,
} from "../src/db/schema";

/**
 * One-off per tenant "franks": duplica SMOKY BURGER in SPOOKY BURGER.
 *
 * Clone completo: campi prodotto (categoria, stazione, aree di stampa,
 * riferimento contenitore, nome interno) + composizione (ingredienti/prep/BoM)
 * + gruppo modificatori "Base" con le sue opzioni. Il prezzo NON viene copiato:
 * SPOOKY BURGER nasce a € 8,00.
 *
 * Visibilità: nessun id aggiunto a `hiddenItemIds` della config `public_menu`,
 * quindi il prodotto compare sul menu pubblico come SMOKY BURGER (con la stessa
 * riga ingredienti). Se per errore l'id fosse nascosto, viene rimosso.
 *
 * Idempotente: un prodotto omonimo viene riusato e riallineato; componenti e
 * opzioni già presenti non vengono duplicati (l'indice unico su
 * (tenant, prodotto, tipo, componente) lo impedirebbe comunque). Run con
 * --dry-run prima.
 *
 * Usage:
 *   DATABASE_URL=... npx tsx apps/api/scripts/franks-spooky-burger.ts [--dry-run]
 */
const DRY_RUN = process.argv.includes("--dry-run");
const TENANT_SLUG = "franks";
const SOURCE_ITEM_NAME = "SMOKY BURGER";
const TARGET_ITEM_NAME = "SPOOKY BURGER";
const TARGET_PRICE = "8.00";
const BASE_GROUP_NAME = "Base";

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

  // ── Sorgente ───────────────────────────────────────────────────────────────
  const sourceRows = await db
    .select()
    .from(menuItems)
    .where(and(eq(menuItems.tenantId, tenantId), eq(menuItems.name, SOURCE_ITEM_NAME)))
    .limit(1);
  const source = sourceRows[0];
  if (!source) throw new Error(`prodotto sorgente "${SOURCE_ITEM_NAME}" non trovato`);
  log(`sorgente ${SOURCE_ITEM_NAME} → ${source.id} (€ ${Number(source.price).toFixed(2)}, ${source.category})`);

  // ── Prodotto (riuso per nome) ──────────────────────────────────────────────
  const existingRows = await db
    .select()
    .from(menuItems)
    .where(and(eq(menuItems.tenantId, tenantId), eq(menuItems.name, TARGET_ITEM_NAME)))
    .limit(1);
  const existing = existingRows[0];

  let targetId = existing?.id;

  if (existing) {
    log(`prodotto "${TARGET_ITEM_NAME}" già presente → ${existing.id}`);
    const updates = {
      price: TARGET_PRICE,
      category: source.category,
      categoryId: source.categoryId,
      stationId: source.stationId,
      referenceId: source.referenceId,
      printAreas: source.printAreas,
      ticketName: source.ticketName,
      isActive: 1,
      isJolly: source.isJolly,
      isOpenPrice: source.isOpenPrice,
      updatedAt: new Date(),
    };
    const differences = Object.entries(updates).filter(([key, value]) => {
      if (key === "updatedAt") return false;
      return (existing as Record<string, unknown>)[key] !== value;
    });
    if (differences.length === 0) {
      log("  già allineato al sorgente (prezzo € 8,00)");
    } else if (DRY_RUN) {
      log(`  (dry-run) allineerei: ${differences.map(([key]) => key).join(", ")}`);
    } else {
      await db.update(menuItems).set(updates).where(eq(menuItems.id, existing.id));
      log(`  allineato: ${differences.map(([key]) => key).join(", ")}`);
    }
  } else if (DRY_RUN) {
    log(`  (dry-run) creerei "${TARGET_ITEM_NAME}" a € ${TARGET_PRICE} in "${source.category}" (stazione ${source.stationId})`);
  } else {
    targetId = newId("m");
    await db.insert(menuItems).values({
      id: targetId,
      tenantId,
      name: TARGET_ITEM_NAME,
      price: TARGET_PRICE,
      category: source.category,
      categoryId: source.categoryId,
      stationId: source.stationId,
      referenceId: source.referenceId,
      printAreas: source.printAreas,
      ticketName: source.ticketName,
      isActive: 1,
      isJolly: source.isJolly,
      isOpenPrice: source.isOpenPrice,
    });
    log(`  prodotto creato → ${targetId}`);
  }

  // ── Composizione ───────────────────────────────────────────────────────────
  const sourceComponents = await db
    .select()
    .from(menuItemComponents)
    .where(and(eq(menuItemComponents.tenantId, tenantId), eq(menuItemComponents.menuItemId, source.id)))
    .orderBy(menuItemComponents.componentType, menuItemComponents.componentId);
  log(`composizione sorgente: ${sourceComponents.length} componenti`);

  if (!targetId) {
    log(`  (dry-run) copierei ${sourceComponents.length} componenti sul nuovo prodotto`);
  } else {
    const targetComponents = await db
      .select()
      .from(menuItemComponents)
      .where(and(eq(menuItemComponents.tenantId, tenantId), eq(menuItemComponents.menuItemId, targetId)));
    const targetByKey = new Map(
      targetComponents.map((row) => [`${row.componentType}:${row.componentId}`, row]),
    );

    const toInsert = sourceComponents.filter(
      (row) => !targetByKey.has(`${row.componentType}:${row.componentId}`),
    );
    const toUpdate = sourceComponents.filter((row) => {
      const current = targetByKey.get(`${row.componentType}:${row.componentId}`);
      return current !== undefined && (current.quantity !== row.quantity || current.unit !== row.unit);
    });

    if (toInsert.length === 0 && toUpdate.length === 0) {
      log("  composizione già allineata");
    } else if (DRY_RUN) {
      log(`  (dry-run) aggiungerei ${toInsert.length} componenti, aggiornerei ${toUpdate.length}`);
    } else {
      if (toInsert.length > 0) {
        await db.insert(menuItemComponents).values(
          toInsert.map((row) => ({
            id: newId("mic"),
            tenantId,
            menuItemId: targetId!,
            componentType: row.componentType,
            componentId: row.componentId,
            quantity: row.quantity,
            unit: row.unit,
          })),
        );
      }
      for (const row of toUpdate) {
        await db
          .update(menuItemComponents)
          .set({ quantity: row.quantity, unit: row.unit })
          .where(
            and(
              eq(menuItemComponents.tenantId, tenantId),
              eq(menuItemComponents.menuItemId, targetId!),
              eq(menuItemComponents.componentType, row.componentType),
              eq(menuItemComponents.componentId, row.componentId),
            ),
          );
      }
      log(`  +${toInsert.length} componenti, ${toUpdate.length} aggiornati`);
    }
  }

  // ── Gruppo modificatori "Base" ─────────────────────────────────────────────
  const sourceGroups = await db
    .select()
    .from(menuModifierGroups)
    .where(and(eq(menuModifierGroups.tenantId, tenantId), eq(menuModifierGroups.menuItemId, source.id)));
  const sourceGroup = sourceGroups.find((group) => group.name === BASE_GROUP_NAME);
  if (!sourceGroup) throw new Error(`gruppo "${BASE_GROUP_NAME}" non trovato su "${SOURCE_ITEM_NAME}"`);

  const sourceOptions = await db
    .select()
    .from(menuModifierOptions)
    .where(and(eq(menuModifierOptions.tenantId, tenantId), eq(menuModifierOptions.groupId, sourceGroup.id)))
    .orderBy(menuModifierOptions.sortOrder);

  if (!targetId) {
    log(
      `  (dry-run) copierei il gruppo "${BASE_GROUP_NAME}" con ${sourceOptions.length} opzioni ` +
        `(${sourceOptions.map((option) => option.name).join(", ")})`,
    );
  } else {
    const targetGroups = await db
      .select()
      .from(menuModifierGroups)
      .where(and(eq(menuModifierGroups.tenantId, tenantId), eq(menuModifierGroups.menuItemId, targetId)));
    const targetGroup = targetGroups.find((group) => group.name === BASE_GROUP_NAME);

    if (targetGroup) {
      log(`  gruppo "${BASE_GROUP_NAME}" già presente → ${targetGroup.id}`);
    } else if (DRY_RUN) {
      log(`  (dry-run) creerei il gruppo "${BASE_GROUP_NAME}" con ${sourceOptions.length} opzioni`);
    } else {
      const groupId = newId("mg");
      await db.insert(menuModifierGroups).values({
        id: groupId,
        tenantId,
        menuItemId: targetId,
        name: sourceGroup.name,
        required: sourceGroup.required,
        minSelections: sourceGroup.minSelections,
        maxSelections: sourceGroup.maxSelections,
        multiSelectPriceMode: sourceGroup.multiSelectPriceMode,
        sortOrder: sourceGroup.sortOrder,
      });

      for (const option of sourceOptions) {
        const optionId = newId("mo");
        await db.insert(menuModifierOptions).values({
          id: optionId,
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

        // Override per-opzione (es. "togli ingredienti"): rari, ma vanno clonati
        // con il nuovo option id, non con quello del prodotto sorgente.
        const overrides = await db
          .select()
          .from(menuModifierOptionOverrides)
          .where(
            and(
              eq(menuModifierOptionOverrides.tenantId, tenantId),
              eq(menuModifierOptionOverrides.optionId, option.id),
            ),
          );
        if (overrides.length > 0) {
          await db.insert(menuModifierOptionOverrides).values(
            overrides.map((override) => ({
              id: newId("moo"),
              tenantId,
              optionId,
              ingredientId: override.ingredientId,
              action: override.action,
            })),
          );
        }
      }

      log(
        `  gruppo "${BASE_GROUP_NAME}" creato → ${groupId} ` +
          `(${sourceOptions.map((option) => option.name).join(", ")})`,
      );
    }
  }

  // ── Visibilità menu pubblico ───────────────────────────────────────────────
  if (!targetId) {
    log("  (dry-run) lascerei il nuovo prodotto visibile sul menu pubblico");
  } else {
    const configRows = await db
      .select({ id: tenantModuleConfigs.id, config: tenantModuleConfigs.config })
      .from(tenantModuleConfigs)
      .where(
        and(
          eq(tenantModuleConfigs.tenantId, tenantId),
          eq(tenantModuleConfigs.moduleKey, "public_menu"),
        ),
      )
      .limit(1);
    const configRow = configRows[0];

    if (!configRow) {
      log("  nessuna config public_menu: niente da fare");
    } else {
      let config: Record<string, unknown>;
      try {
        config = JSON.parse(configRow.config) as Record<string, unknown>;
      } catch {
        throw new Error("public_menu config non è JSON valido");
      }
      const hidden = Array.isArray(config.hiddenItemIds) ? (config.hiddenItemIds as string[]) : [];
      if (!hidden.includes(targetId)) {
        log("  già visibile sul menu pubblico");
      } else if (DRY_RUN) {
        log("  (dry-run) rimuoverei il prodotto da hiddenItemIds");
      } else {
        config.hiddenItemIds = hidden.filter((id) => id !== targetId);
        await db
          .update(tenantModuleConfigs)
          .set({ config: JSON.stringify(config), updatedAt: new Date() })
          .where(eq(tenantModuleConfigs.id, configRow.id));
        log("  rimosso da hiddenItemIds: visibile sul menu pubblico");
      }
    }
  }

  log("\n=== RIEPILOGO ===");
  log(
    JSON.stringify(
      {
        dryRun: DRY_RUN,
        tenantId,
        source: { id: source.id, name: SOURCE_ITEM_NAME },
        target: { id: targetId ?? null, name: TARGET_ITEM_NAME, price: TARGET_PRICE },
        components: sourceComponents.length,
        modifierGroup: { name: BASE_GROUP_NAME, options: sourceOptions.length },
        publicMenuVisible: true,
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
