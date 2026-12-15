import { describe, expect, it } from 'vitest';
import { planGhostRemoval } from './ghost-removal';

describe('planGhostRemoval', () => {
  it('rimuove solo gli ids della bozza agganciata al carrello', () => {
    expect(
      planGhostRemoval(
        { id: 'ghost-1', reason: 'committed', cartItemIds: ['cart-1', 'cart-2'] },
        { boundGhostId: 'ghost-1', currentStaffId: 'staff-1' },
      ),
    ).toEqual({
      applies: true,
      mode: 'remove',
      cartItemIds: ['cart-1', 'cart-2'],
      contextKey: null,
    });
  });

  it('riconosce la bozza dall owner dopo un remount e targetizza il suo tavolo', () => {
    expect(
      planGhostRemoval(
        {
          id: 'ghost-2',
          reason: 'discarded',
          ownerStaffId: 'staff-1',
          tableId: 'table-9',
          cartItemIds: ['cart-3'],
        },
        { boundGhostId: null, currentStaffId: 'staff-1' },
      ),
    ).toEqual({
      applies: true,
      mode: 'remove',
      cartItemIds: ['cart-3'],
      contextKey: 'dine_in:table-9',
    });
  });

  it('non agisce su una bozza posseduta da un altro operatore senza ids', () => {
    expect(
      planGhostRemoval(
        { id: 'ghost-3', reason: 'committed', ownerStaffId: 'staff-2' },
        { boundGhostId: null, currentStaffId: 'staff-1' },
      ),
    ).toEqual({ applies: false });
  });

  it('svuota il carrello solo per un payload legacy della bozza agganciata', () => {
    expect(
      planGhostRemoval(
        { id: 'ghost-4', reason: 'discarded' },
        { boundGhostId: 'ghost-4', currentStaffId: 'staff-1' },
      ),
    ).toEqual({ applies: true, mode: 'clear', contextKey: null });
  });

  it('ignora gli eventi di altro staff o altro tavolo', () => {
    expect(
      planGhostRemoval(
        {
          id: 'ghost-5',
          reason: 'committed',
          ownerStaffId: 'staff-2',
          tableId: 'table-2',
          cartItemIds: ['cart-5'],
        },
        { boundGhostId: 'ghost-1', currentStaffId: 'staff-1' },
      ),
    ).toEqual({ applies: false });
  });

  it('dedupe gli ids e scarta quelli non stringa o vuoti', () => {
    expect(
      planGhostRemoval(
        {
          id: 'ghost-6',
          reason: 'committed',
          cartItemIds: ['cart-1', 'cart-1', '', 'cart-2', 1 as unknown as string],
        },
        { boundGhostId: 'ghost-6', currentStaffId: null },
      ),
    ).toEqual({
      applies: true,
      mode: 'remove',
      cartItemIds: ['cart-1', 'cart-2'],
      contextKey: null,
    });
  });
});
