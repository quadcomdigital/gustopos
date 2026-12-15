import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PublicMenuResponse } from '@gustopos/shared';
import FranksModifierSheet from '../../menu/scaffolds/franks/ModifierSheet';
import type { MenuAppearance } from '../../menu/types';

type PublicMenuItem = PublicMenuResponse['items'][number];

const appearance: MenuAppearance = {
  accent: '#fbda1b',
  accentForeground: '#0b0b0c',
  accentText: '#7a6a00',
  accentStrong: '#e0c118',
  accentSoft: '#fdf6cf',
  ink: '#11110f',
  inkSoft: '#181713',
  pageBg: '#f4f1e7',
  surface: '#ffffff',
  border: '#181713',
  muted: '#6b6a64',
  currency: 'EUR',
  preset: 'modern_bistro',
  layout: { itemLayout: 'cards', heroHeight: 'compact', showHighlights: true, density: 'comfortable' },
  showPrices: true,
  showIngredients: true,
};

const burger = {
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
  modifierGroups: [
    {
      id: 'base',
      name: 'Base',
      required: true,
      minSelections: 1,
      maxSelections: 1,
      multiSelectPriceMode: 'max',
      sortOrder: 0,
      options: [
        {
          id: 'bun',
          name: 'Bun',
          componentType: 'ingredient',
          quantity: 1,
          unit: 'pz',
          priceDelta: 0,
          isDefault: true,
          isActive: true,
          sortOrder: 0,
          ingredientOverrides: [],
        },
        {
          id: 'piadina',
          name: 'Piadina',
          componentType: 'ingredient',
          quantity: 1,
          unit: 'pz',
          priceDelta: 1,
          isDefault: false,
          isActive: true,
          sortOrder: 1,
          ingredientOverrides: [],
        },
      ],
    },
  ],
} as unknown as PublicMenuItem;

describe('Franks modifier sheet', () => {
  it('apre un gruppo alla volta e filtra le aggiunte lunghe', () => {
    const extras = Array.from({ length: 11 }, (_, index) => ({
      id: `extra-${index}`,
      name: index === 0 ? 'Bacon' : `Extra ${index}`,
      componentType: 'ingredient',
      quantity: 1,
      unit: 'pz',
      priceDelta: 0.5,
      isDefault: false,
      isActive: true,
      sortOrder: index,
      ingredientOverrides: [],
    }));
    const withExtras = {
      ...burger,
      modifierGroups: [
        ...(burger.modifierGroups ?? []),
        {
          id: 'extras',
          name: 'AGGIUNTA',
          required: false,
          minSelections: 0,
          maxSelections: 11,
          multiSelectPriceMode: 'sum',
          sortOrder: 1,
          options: extras,
        },
      ],
    } as unknown as PublicMenuItem;

    render(
      <FranksModifierSheet
        item={withExtras}
        categoryPools={[]}
        appearance={appearance}
        currency="EUR"
        formatPrice={(value) => `€${value.toFixed(2)}`}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    // Base is the only open section, so its options are visible.
    expect(screen.getByRole('radio', { name: /Bun/ })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Bacon/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /AGGIUNTA/ }));
    expect(screen.getByRole('checkbox', { name: /Bacon/ })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /Bun/ })).toBeNull();

    fireEvent.change(screen.getByLabelText('Cerca in AGGIUNTA'), { target: { value: 'bacon' } });
    expect(screen.getByRole('checkbox', { name: /Bacon/ })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Extra 1/ })).toBeNull();
  });

  it('preseleziona il default, permette la quantità e invia i default al server', () => {
    const onConfirm = vi.fn();
    render(
      <FranksModifierSheet
        item={burger}
        categoryPools={[]}
        appearance={appearance}
        currency="EUR"
        formatPrice={(value) => `€${value.toFixed(2)}`}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('radio', { name: /Bun/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: /Piadina/ }).getAttribute('aria-checked')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Aumenta quantità' }));
    expect(screen.getByLabelText('Quantità selezionata').textContent).toBe('2');

    fireEvent.click(screen.getByRole('button', { name: /Aggiungi/ }));

    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        quantity: 2,
        selectedModifiers: [{ groupId: 'base', optionId: 'bun' }],
        modifierPriceDelta: 0,
      }),
    );
  });
});
