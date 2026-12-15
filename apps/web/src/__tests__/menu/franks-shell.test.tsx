import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PublicMenuResponse, PublicMenuModuleConfig } from '@gustopos/shared';

import FranksMenuShell from '../../menu/scaffolds/franks';
import { PRESET_LAYOUTS } from '../../menu/presets';
import type { MenuAppearance, MenuShellActions, MenuShellData } from '../../menu/types';

type PublicMenuItem = PublicMenuResponse['items'][number];

function item(overrides: Partial<PublicMenuItem> & { id: string; name: string }): PublicMenuItem {
  return {
    price: 9,
    categoryId: 'c1',
    category: 'Primi',
    ingredients: ['Pomodoro', 'Basilico'],
    recipe: [],
    bomIds: [],
    printAreas: [],
    isFeatured: false,
    isSoldOut: false,
    modifierGroups: [],
    ...overrides,
  } as PublicMenuItem;
}

const BASE_APPEARANCE: MenuAppearance = {
  accent: '#fbda1b',
  accentForeground: '#0b0b0c',
  accentText: '#7a6a00',
  accentStrong: '#e0c118',
  accentSoft: '#fdf6cf',
  ink: '#0b0b0c',
  inkSoft: '#16161a',
  pageBg: '#f7f7f4',
  surface: '#ffffff',
  border: '#e8e6e0',
  muted: '#6b6a64',
  currency: 'EUR',
  preset: 'minimal_elegant',
  layout: PRESET_LAYOUTS.minimal_elegant,
  showPrices: true,
  showIngredients: true,
};

function build(overrides: Partial<MenuShellData> = {}, actionOverrides: Partial<MenuShellActions> = {}) {
  const items: PublicMenuItem[] = [
    item({ id: 'm1', name: 'CARBONARA', isFeatured: true, description: 'Con guanciale croccante' }),
    item({
      id: 'm2',
      name: 'AMATRICIANA',
      isFeatured: true,
      modifierGroups: [
        {
          id: 'g1',
          name: 'Formato',
          required: false,
          minSelections: 0,
          maxSelections: 1,
          multiSelectPriceMode: 'max',
          sortOrder: 0,
          options: [
            {
              id: 'o1',
              name: 'Doppia',
              componentType: 'ingredient',
              quantity: 1,
              unit: 'pz',
              priceDelta: 2,
              isDefault: false,
              isActive: true,
              sortOrder: 0,
              ingredientOverrides: [],
            },
          ],
        } as never,
      ],
    }),
    item({ id: 'm3', name: 'CACIO E PEPE' }),
  ];

  const data: MenuShellData = {
    menu: {
      tenant: { id: 'ten_1', slug: 'franks', name: 'Franks' },
      categories: [{ id: 'c1', name: 'Primi', printAreas: [] }],
      items,
      categoryModifierPools: [],
    } as unknown as PublicMenuResponse,
    config: {} as PublicMenuModuleConfig,
    appearance: BASE_APPEARANCE,
    categories: [{ id: 'c1', name: 'Primi' }],
    filteredItems: items,
    activeCategory: 'all',
    searchQuery: '',
    sectionOrder: ['hero', 'categories_nav', 'item_grid', 'footer_note'],
    enabledSections: new Set(['hero', 'categories_nav', 'item_grid', 'footer_note']),
    cartAffordance: 'shell',
    ...overrides,
  };

  const actions: MenuShellActions = {
    onSelectCategory: vi.fn(),
    onSearch: vi.fn(),
    onAddItem: vi.fn(),
    onQuickAdd: vi.fn(),
    onCustomizeItem: vi.fn(),
    openCart: vi.fn(),
    closeCart: vi.fn(),
    cartOpen: false,
    cartCount: 0,
    cartTotal: 0,
    cartLines: [],
    onIncrementLine: vi.fn(),
    onDecrementLine: vi.fn(),
    onRemoveLine: vi.fn(),
    takeawayEnabled: true,
    groupOrderEnabled: false,
    onGroupOrder: vi.fn(),
    ...actionOverrides,
  };

  return { data, actions };
}

describe('Franks menu shell', () => {
  it("usa heroImageUrl come sfondo dell'intestazione", () => {
    const { data, actions } = build({
      appearance: { ...BASE_APPEARANCE, heroImageUrl: 'https://cdn.test/hero.jpg' },
    });
    const { container } = render(<FranksMenuShell data={data} actions={actions} />);
    expect(container.querySelector('img[src="https://cdn.test/hero.jpg"]')).not.toBeNull();
  });

  it('usa foto e badge risolti dall’API', () => {
    const photoItem = item({
      id: 'm9',
      name: 'SMASH',
      imageUrl: '/menu/franks/smash-burger.webp',
      imageAlt: 'Smash burger con formaggio',
      badge: 'Bestseller',
    });
    const { data, actions } = build({ filteredItems: [photoItem] });
    render(<FranksMenuShell data={data} actions={actions} />);

    expect(screen.getByAltText('Smash burger con formaggio').getAttribute('src')).toBe(
      '/menu/franks/smash-burger.webp',
    );
    expect(screen.getByText('Bestseller')).toBeTruthy();
  });

  it('collassa i piatti senza foto in righe compatte, senza blocco fallback', () => {
    const photoItem = item({ id: 'm9', name: 'SMASH', imageUrl: '/menu/franks/smash-burger.webp' });
    const plainItem = item({ id: 'm10', name: 'ACQUA', description: 'Frizzante o naturale' });
    const { data, actions } = build({ filteredItems: [plainItem, photoItem] });
    render(<FranksMenuShell data={data} actions={actions} />);

    // Photo dish keeps its tile image; the photo-less one renders as a
    // compact row (name + description + CTA) with no 4:3 fallback artwork.
    expect(screen.getByAltText('SMASH')).toBeTruthy();
    expect(screen.getByText('ACQUA')).toBeTruthy();
    expect(screen.getByText('Frizzante o naturale')).toBeTruthy();
    expect(screen.queryByText('Franks · Menu')).toBeNull();
  });

  it('mostra il titolo di sezione categoria solo quando la vista mescola categorie', () => {
    const dolce = item({ id: 'd1', name: 'TIRAMISU', categoryId: 'c2', category: 'Dolci' });
    const primo = item({ id: 'p1', name: 'CARBONARA X', categoryId: 'c1', category: 'Primi' });
    const mixed = build({ filteredItems: [dolce, primo] });
    const { unmount } = render(<FranksMenuShell data={mixed.data} actions={mixed.actions} />);
    // 'Dolci' exists only as the section heading (the nav chips come from data.categories).
    expect(screen.getByText('Dolci')).toBeTruthy();
    unmount();

    const single = build({ filteredItems: [primo] });
    render(<FranksMenuShell data={single.data} actions={single.actions} />);
    // Single category: 'Primi' appears only as the nav chip, no duplicated heading.
    expect(screen.getAllByText('Primi')).toHaveLength(1);
  });

  it('ordina in Tutti per categoria (ordine chip), poi featured, poi A→Z', () => {
    const dolce = item({ id: 'd1', name: 'TIRAMISU', categoryId: 'c2', category: 'Dolci' });
    const alici = item({ id: 'p2', name: 'ALICI', categoryId: 'c1', category: 'Primi' });
    const zuppa = item({
      id: 'p3',
      name: 'ZUPPA DI PESCE',
      categoryId: 'c1',
      category: 'Primi',
      isFeatured: true,
    });
    const { data, actions } = build({
      categories: [
        { id: 'c1', name: 'Primi' },
        { id: 'c2', name: 'Dolci' },
      ],
      filteredItems: [dolce, alici, zuppa],
    });
    const { container } = render(<FranksMenuShell data={data} actions={actions} />);
    const text = container.textContent ?? '';
    const zuppaAt = text.indexOf('ZUPPA DI PESCE');
    const aliciAt = text.indexOf('ALICI');
    const tiramisuAt = text.indexOf('TIRAMISU');
    // Primi section first; inside it the featured dish precedes alphabetical order.
    expect(zuppaAt).toBeGreaterThan(-1);
    expect(zuppaAt).toBeLessThan(aliciAt);
    expect(aliciAt).toBeLessThan(tiramisuAt);
  });

  it('non mostra lo stato ritiro e il logo resta “Meet for Smash”', () => {
    const { data, actions } = build({
      appearance: { ...BASE_APPEARANCE, tagline: 'Benvenuti da Franks' },
      config: {
        content: {
          openLabel: 'Ordina online · ritiro in negozio',
          promoHidden: false,
          hours: [],
        },
      } as unknown as PublicMenuModuleConfig,
    });
    render(<FranksMenuShell data={data} actions={actions} />);

    expect(screen.queryByText(/Ordina online/)).toBeNull();
    expect(screen.queryByText('Benvenuti da Franks')).toBeNull();
    expect(screen.getAllByText('Meet for Smash').length).toBeGreaterThan(0);
  });

  it('quick add usa i default senza aprire il modal', () => {
    const onQuickAdd = vi.fn();
    const quickItem = item({
      id: 'mq',
      name: 'SMASH',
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
          ],
        } as never,
      ],
    });
    const { data, actions } = build({ filteredItems: [quickItem] }, { onQuickAdd });
    render(<FranksMenuShell data={data} actions={actions} />);

    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi SMASH' }));

    expect(onQuickAdd).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Personalizza' })).toBeTruthy();
  });

  it('chiede di scegliere le opzioni quando un gruppo obbligatorio non ha default', () => {
    const blockedItem = item({
      id: 'mb',
      name: 'AMARO',
      modifierGroups: [
        {
          id: 'tipo',
          name: 'Tipo',
          required: true,
          minSelections: 1,
          maxSelections: 1,
          multiSelectPriceMode: 'max',
          sortOrder: 0,
          options: [
            {
              id: 'erba',
              name: 'Erba',
              componentType: 'ingredient',
              quantity: 1,
              unit: 'pz',
              priceDelta: 0,
              isDefault: false,
              isActive: true,
              sortOrder: 0,
              ingredientOverrides: [],
            },
          ],
        } as never,
      ],
    });
    const { data, actions } = build({ filteredItems: [blockedItem] });
    render(<FranksMenuShell data={data} actions={actions} />);

    expect(screen.getByRole('button', { name: 'Scegli opzioni AMARO' })).toBeTruthy();
  });

  it('usa i testi hero configurati dal pannello', () => {
    const { data, actions } = build({
      config: {
        content: {
          heroTitle: 'TITOLO DAL PANNELLO',
          heroSubtitle: 'Sottotitolo configurato',
          promoHidden: false,
          hours: [],
        },
      } as unknown as PublicMenuModuleConfig,
    });
    render(<FranksMenuShell data={data} actions={actions} />);

    expect(screen.getByRole('heading', { name: /TITOLO DAL PANNELLO/ })).toBeTruthy();
    expect(screen.getByText('Sottotitolo configurato')).toBeTruthy();
  });

  it('mostra la descrizione scritta dal tenant', () => {
    const { data, actions } = build();
    render(<FranksMenuShell data={data} actions={actions} />);
    expect(screen.getByText('Con guanciale croccante')).toBeTruthy();
  });

  it('non mostra la lista ingredienti grezza quando manca una descrizione', () => {
    const plainItem = item({ id: 'm_plain', name: 'YOGURT', ingredients: ['YOGURT'], description: undefined });
    const { data, actions } = build({ filteredItems: [plainItem] });
    render(<FranksMenuShell data={data} actions={actions} />);

    expect(screen.queryByText(/Ingredienti:/)).toBeNull();
  });

  it('mostra contatti, orari e nota allergeni nel footer quando configurati', () => {
    const { data, actions } = build({
      config: {
        content: {
          promoHidden: true,
          hours: [],
          hoursNote: 'Aperti tutta la settimana tranne il giovedì',
          address: 'Via Falcone e Borsellino, 101 — Montelepre 90040 PA',
          phone: '+39 328 174 5730',
          instagramUrl: 'https://www.instagram.com/franksmeetforfriends/',
          allergenNote: 'Per allergie o intolleranze chiedi al personale.',
        },
      } as unknown as PublicMenuModuleConfig,
    });
    render(<FranksMenuShell data={data} actions={actions} />);

    expect(screen.getByText(/Via Falcone e Borsellino/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /\+39 328 174 5730/ })).toBeTruthy();
    expect(screen.getByText('Aperti tutta la settimana tranne il giovedì')).toBeTruthy();
    expect(screen.getByText('Per allergie o intolleranze chiedi al personale.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Instagram di Franks' })).toBeTruthy();
  });

  it('segnala i piatti personalizzabili con un bottone Personalizza', () => {
    const { data, actions } = build();
    render(<FranksMenuShell data={data} actions={actions} />);
    // The dish has an active option, so its CTA must open the sheet instead of
    // adding blindly.
    expect(screen.getAllByRole('button', { name: /^Personalizza / }).length).toBeGreaterThanOrEqual(1);
  });

  it('aggiunge direttamente un piatto senza opzioni né ingredienti rimovibili', () => {
    const { data, actions } = build();
    render(<FranksMenuShell data={data} actions={actions} />);
    // CARBONARA has no modifier group and an empty recipe: plain add button.
    expect(screen.getByRole('button', { name: 'Aggiungi CARBONARA' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Personalizza CARBONARA' })).toBeNull();
  });

  it('mostra la barra carrello fissa con totale quando il carrello non è vuoto', () => {
    const { data, actions } = build({}, { cartCount: 3, cartTotal: 24.5 });
    render(<FranksMenuShell data={data} actions={actions} />);
    expect(screen.getByRole('button', { name: /Vedi carrello/ })).toBeTruthy();
    expect(screen.getByText(/24,50/)).toBeTruthy();
  });

  it('non mostra la barra carrello a carrello vuoto', () => {
    const { data, actions } = build();
    render(<FranksMenuShell data={data} actions={actions} />);
    expect(screen.queryByRole('button', { name: /Vedi carrello/ })).toBeNull();
  });

  it('rende l\'entrata group order nella chrome quando è attiva', () => {
    const onGroupOrder = vi.fn();
    const { data, actions } = build({}, { groupOrderEnabled: true, onGroupOrder });
    render(<FranksMenuShell data={data} actions={actions} />);
    const entry = screen.getByRole('button', { name: /Ordina insieme/ });
    entry.click();
    expect(onGroupOrder).toHaveBeenCalledTimes(1);
  });

  it('non rende l\'entrata group order quando è disattivata', () => {
    const { data, actions } = build();
    render(<FranksMenuShell data={data} actions={actions} />);
    expect(screen.queryByRole('button', { name: /Ordina insieme/ })).toBeNull();
  });
});

describe('Franks menu shell — highlights', () => {
  it('nasconde "In evidenza" quando la sezione non è abilitata', () => {
    const { data, actions } = build();
    render(<FranksMenuShell data={data} actions={actions} />);
    expect(screen.queryByRole('heading', { name: 'In evidenza' })).toBeNull();
  });

  it('mostra "In evidenza" quando la sezione è abilitata', () => {
    const { data, actions } = build({
      enabledSections: new Set(['hero', 'categories_nav', 'highlights', 'item_grid', 'footer_note']),
    });
    render(<FranksMenuShell data={data} actions={actions} />);
    expect(screen.getByRole('heading', { name: 'In evidenza' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Piatti in evidenza' })).toBeTruthy();
  });

  it('nasconde "In evidenza" mentre si cerca', () => {
    const { data, actions } = build({
      enabledSections: new Set(['hero', 'categories_nav', 'highlights', 'item_grid', 'footer_note']),
      searchQuery: 'carbo',
    });
    render(<FranksMenuShell data={data} actions={actions} />);
    expect(screen.queryByRole('heading', { name: 'In evidenza' })).toBeNull();
  });
});
