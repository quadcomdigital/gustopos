import { describe, expect, it } from 'vitest';
import type { PublicMenuResponse } from '@gustopos/shared';
import { defaultSelectionsForGroups, modifierGroupsForItem, quickAddDefaults } from '../../menu/lib/modifier-defaults';

type PublicMenuItem = PublicMenuResponse['items'][number];

function item(overrides: Partial<PublicMenuItem> = {}): PublicMenuItem {
  return {
    id: 'm1',
    name: 'AGOSTO BURGER',
    price: 7,
    category: 'BURGERS',
    categoryId: 'cat_burgers',
    ingredients: [],
    recipe: [],
    bomIds: [],
    printAreas: [],
    isFeatured: false,
    isSoldOut: false,
    modifierGroups: [],
    ...overrides,
  } as PublicMenuItem;
}

function baseGroup(defaultId: string | null) {
  return {
    id: 'base',
    name: 'Base',
    required: true,
    minSelections: 1,
    maxSelections: 1,
    multiSelectPriceMode: 'max' as const,
    sortOrder: 0,
    options: [
      {
        id: 'bun',
        name: 'Bun',
        componentType: 'ingredient' as const,
        quantity: 1,
        unit: 'pz' as const,
        priceDelta: 0,
        isDefault: defaultId === 'bun',
        isActive: true,
        sortOrder: 0,
        ingredientOverrides: [],
      },
      {
        id: 'piadina',
        name: 'Piadina',
        componentType: 'ingredient' as const,
        quantity: 1,
        unit: 'pz' as const,
        priceDelta: 1,
        isDefault: defaultId === 'piadina',
        isActive: true,
        sortOrder: 1,
        ingredientOverrides: [],
      },
    ],
  };
}

describe('modifier defaults', () => {
  it('preselects the required default and prices its delta', () => {
    const defaults = defaultSelectionsForGroups([baseGroup('bun')], 7);
    expect(defaults.selected).toEqual({ base: ['bun'] });
    expect(defaults.complete).toBe(true);
    expect(defaults.modifierPriceDelta).toBe(0);
  });

  it('keeps the default free even when its option lists a price delta', () => {
    // Shared pricing treats defaults as already baked into the item price.
    const defaults = defaultSelectionsForGroups([baseGroup('piadina')], 9);
    expect(defaults.selected).toEqual({ base: ['piadina'] });
    expect(defaults.modifierPriceDelta).toBe(0);
    expect(quickAddDefaults(item({ price: 9, modifierGroups: [baseGroup('piadina')] as never }), [])?.unitPrice).toBe(9);
  });

  it('marks quick add unavailable when a required group has no default', () => {
    expect(defaultSelectionsForGroups([baseGroup(null)], 7).complete).toBe(false);
    expect(quickAddDefaults(item({ modifierGroups: [baseGroup(null)] as never }), [])).toBeNull();
  });

  it('quick-add returns the complete default build for a burger', () => {
    const quickAdd = quickAddDefaults(item({ modifierGroups: [baseGroup('bun')] as never }), []);
    expect(quickAdd).not.toBeNull();
    expect(quickAdd?.selectedModifiers).toEqual([{ groupId: 'base', optionId: 'bun' }]);
    expect(quickAdd?.unitPrice).toBe(7);
  });

  it('builds category pools as optional multi-select groups', () => {
    const groups = modifierGroupsForItem(item(), [
      {
        id: 'extras',
        categoryId: 'cat_burgers',
        categoryIds: ['cat_burgers'],
        name: 'AGGIUNTA',
        sortOrder: 1,
        options: [
          {
            id: 'bacon',
            name: 'Bacon',
            componentType: 'ingredient',
            quantity: 1,
            unit: 'pz' as const,
            priceDelta: 0.5,
            isActive: true,
            sortOrder: 0,
          },
        ],
      },
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].required).toBe(false);
    expect(groups[0].maxSelections).toBeGreaterThan(1);
    expect(groups[0].options[0].name).toBe('Bacon');
  });
});
