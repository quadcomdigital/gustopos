/**
 * Invariante: una bozza risolta altrove (cassa/altro terminale) può rimuovere
 * SOLO le righe del carrello che le appartenevano. Svuotare l'intero carrello
 * perderebbe le righe aggiunte dopo l'invio e, se il debounce ricrea la bozza,
 * farebbe contare due volte lo stesso totale. Serve inoltre riconoscere la
 * bozza anche dopo un remount, quando il binding locale è andato perso: in
 * quel caso è l'owner (operatore della postazione) a identificarla.
 */

export interface GhostRemovalLike {
  id: string;
  reason: string;
  ownerStaffId?: string;
  tableId?: string;
  cartItemIds?: string[];
}

export interface GhostRemovalIdentity {
  boundGhostId: string | null;
  currentStaffId: string | null;
}

export type GhostRemovalPlan =
  | { applies: false }
  | { applies: true; mode: 'remove'; cartItemIds: string[]; contextKey: string | null }
  | { applies: true; mode: 'clear'; contextKey: null };

export function planGhostRemoval(
  event: GhostRemovalLike,
  identity: GhostRemovalIdentity,
): GhostRemovalPlan {
  // Una bozza è "nostra" se è quella agganciata al carrello corrente oppure
  // se l'owner è l'operatore di questa postazione. Il tableId serve a capire
  // su QUALE carrello intervenire (il POS può essere su un altro tavolo).
  const bound = identity.boundGhostId !== null && event.id === identity.boundGhostId;
  const owned =
    event.ownerStaffId != null &&
    identity.currentStaffId != null &&
    event.ownerStaffId === identity.currentStaffId;
  if (!bound && !owned) return { applies: false };

  const cartItemIds = [...new Set(
    (event.cartItemIds ?? []).filter(
      (id): id is string => typeof id === 'string' && id.length > 0,
    ),
  )];
  const contextKey = event.tableId ? `dine_in:${event.tableId}` : null;

  if (cartItemIds.length > 0) {
    return { applies: true, mode: 'remove', cartItemIds, contextKey };
  }
  // Payload legacy (senza ids) o bozza svuotata: possiamo svuotare tutto solo
  // quando l'evento riguarda la bozza agganciata a questo carrello.
  if (bound) return { applies: true, mode: 'clear', contextKey: null };
  return { applies: false };
}
