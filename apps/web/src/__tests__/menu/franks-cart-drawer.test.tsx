import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { normalizePublicTakeawayConfig } from '@gustopos/shared';
import type { CartDrawerProps, MenuAppearance, PublicCartLine } from '../../menu/types';
import FranksCartDrawer from '../../menu/scaffolds/franks/CartDrawer';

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

const line: PublicCartLine = {
  id: 'm1#base:bun',
  name: 'AGOSTO BURGER',
  basePrice: 7,
  modifierPriceDelta: 0,
  quantity: 1,
  category: 'BURGERS',
  ingredients: [],
  selectedModifiers: [{ groupId: 'base', optionId: 'bun' }],
  ingredientOverrides: [],
};

function build(overrides: Partial<CartDrawerProps> = {}): CartDrawerProps {
  return {
    appearance,
    currency: 'EUR',
    formatPrice: (value) => `€${value.toFixed(2)}`,
    open: true,
    onClose: vi.fn(),
    tenantSlug: 'franks',
    cart: [],
    cartCount: 0,
    cartTotal: 0,
    checkoutStep: 'cart',
    setCheckoutStep: vi.fn(),
    onIncrement: vi.fn(),
    onDecrement: vi.fn(),
    onRemove: vi.fn(),
    optionNameById: new Map([['bun', 'Bun']]),
    ingredientNameById: new Map(),
    imageByItemId: new Map(),
    takeawayConfig: normalizePublicTakeawayConfig({ pickup: { enabled: false } }),
    submitting: false,
    successId: '',
    submitError: '',
    blockedReason: '',
    onSubmit: vi.fn(),
    customer: {
      name: '',
      phone: '',
      pickupEta: '',
      notes: '',
      setName: vi.fn(),
      setPhone: vi.fn(),
      setPickupEta: vi.fn(),
      setNotes: vi.fn(),
    },
    auth: {
      user: null,
      mode: 'login',
      setMode: vi.fn(),
      fullName: '',
      email: '',
      phone: '',
      password: '',
      setFullName: vi.fn(),
      setEmail: vi.fn(),
      setPhone: vi.fn(),
      setPassword: vi.fn(),
      error: '',
      loading: false,
      submit: vi.fn(async () => undefined),
      logout: vi.fn(async () => undefined),
    },
    ...overrides,
  };
}

describe('Franks cart drawer', () => {
  it('mostra il pannello di successo anche a carrello vuoto', () => {
    render(
      <MemoryRouter>
        <FranksCartDrawer {...build({ successId: 'ord-123' })} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Ordine inviato')).toBeTruthy();
    expect(screen.getByText(/ID ord-123/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Traccia ordine' })).toBeTruthy();
  });

  it('non mostra il blocco del nome nel passo carrello, ma solo in conferma', () => {
    const { rerender } = render(
      <MemoryRouter>
        <FranksCartDrawer {...build({ cart: [line], cartCount: 1, cartTotal: 7, blockedReason: 'Inserisci un nome cliente valido' })} />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Inserisci un nome cliente valido')).toBeNull();

    rerender(
      <MemoryRouter>
        <FranksCartDrawer
          {...build({
            cart: [line],
            cartCount: 1,
            cartTotal: 7,
            checkoutStep: 'confirm',
            blockedReason: 'Inserisci un nome cliente valido',
          })}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Inserisci un nome cliente valido')).toBeTruthy();
  });
});
