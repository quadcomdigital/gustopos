import { computeGroupModifierDelta } from '@gustopos/shared';
import type { ModifierGroup, ModifierOption, PublicMenuResponse } from '@gustopos/shared';

type PublicMenuItem = PublicMenuResponse['items'][number];
type CategoryPools = PublicMenuResponse['categoryModifierPools'];

export type SelectedModifier = { groupId: string; optionId: string };

/**
 * Build the same group list the modifier sheet renders: the item's own groups
 * first, then the category pools that apply to its category. Disabled options
 * are dropped here, so callers never select something the server would refuse.
 */
export function modifierGroupsForItem(item: PublicMenuItem, categoryPools: CategoryPools): ModifierGroup[] {
  const own = (item.modifierGroups ?? [])
    .map((group) => ({
      ...group,
      options: group.options.filter((option) => option.isActive),
    }))
    .filter((group) => group.options.length > 0);

  const pools = item.categoryId
    ? categoryPools
        .filter((pool) => {
          const ids = pool.categoryIds.length > 0 ? pool.categoryIds : pool.categoryId ? [pool.categoryId] : [];
          return ids.includes(item.categoryId!);
        })
        .map<ModifierGroup>((pool) => {
          const activeOptions = pool.options.filter((option) => option.isActive !== false);
          return {
            id: pool.id,
            name: pool.name,
            required: false,
            minSelections: 0,
            // Pools remain optional multi-select even with a single option:
            // max=1 would turn them into a single-select the guest cannot clear.
            maxSelections: Math.max(2, activeOptions.length),
            multiSelectPriceMode: 'sum',
            sortOrder: pool.sortOrder,
            options: activeOptions.map<ModifierOption>((option) => ({
              id: option.id,
              name: option.name || option.componentId || option.id,
              inventoryItemId: option.inventoryItemId,
              componentType: option.componentType,
              componentId: option.componentId,
              quantity: option.quantity ?? 1,
              unit: 'pz',
              priceDelta: option.priceDelta ?? 0,
              priceMultiplier: option.priceMultiplier ?? undefined,
              isDefault: false,
              isActive: true,
              sortOrder: option.sortOrder ?? 0,
              ingredientOverrides: [],
            })),
          };
        })
    : [];

  return [...own, ...pools].sort((a, b) => a.sortOrder - b.sortOrder);
}

export type DefaultSelectionState = {
  /** Group id → selected option ids, ready for the sheet's controlled state. */
  selected: Record<string, string[]>;
  selectedModifiers: SelectedModifier[];
  modifierPriceDelta: number;
  /** All required groups have a default (or minSelections defaults). */
  complete: boolean;
};

/**
 * Preselect every option the catalogue marks `isDefault`. The server does not
 * apply defaults implicitly, so the same selections must travel with quick-add
 * and with the sheet's confirmation.
 */
export function defaultSelectionsForGroups(groups: ModifierGroup[], basePrice: number): DefaultSelectionState {
  const selected: Record<string, string[]> = {};

  for (const group of groups) {
    const defaults = group.options
      .filter((option) => option.isActive && option.isDefault)
      .slice(0, group.maxSelections)
      .map((option) => option.id);
    if (defaults.length > 0) selected[group.id] = defaults;
  }

  const selectedModifiers = Object.entries(selected).flatMap(([groupId, optionIds]) =>
    optionIds.map((optionId) => ({ groupId, optionId })),
  );

  const modifierPriceDelta = groups.reduce(
    (sum, group) => sum + computeGroupModifierDelta(group, selected[group.id] ?? [], basePrice),
    0,
  );

  const complete = groups.every((group) => {
    if (!group.required) return true;
    return (selected[group.id]?.length ?? 0) >= Math.max(1, group.minSelections);
  });

  return { selected, selectedModifiers, modifierPriceDelta, complete };
}

export type QuickAddDefaults = DefaultSelectionState & {
  /** Item price with the default modifier delta already applied. */
  unitPrice: number;
};

/**
 * What a quick-add should put in the cart, or `null` when the dish has a
 * required choice without a default (then the guest must open the sheet).
 */
export function quickAddDefaults(item: PublicMenuItem, categoryPools: CategoryPools): QuickAddDefaults | null {
  const groups = modifierGroupsForItem(item, categoryPools);
  const defaults = defaultSelectionsForGroups(groups, item.price);
  if (!defaults.complete) return null;
  return { ...defaults, unitPrice: item.price + defaults.modifierPriceDelta };
}
