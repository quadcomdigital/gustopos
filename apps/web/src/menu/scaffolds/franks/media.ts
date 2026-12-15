import type { PublicMenuResponse } from '@gustopos/shared';

/**
 * Local artwork shipped with the Franks scaffold. Files live under
 * `apps/web/public/menu/franks/` so they are addressable from the public menu,
 * the cart and (if the tenant wants) the Design Editor without a build import.
 */
export const FRANKS_ASSETS = {
  logo: '/menu/franks/franks-wordmark.png',
  hero: '/menu/franks/smash-burger.webp',
  burger: '/menu/franks/smash-burger.webp',
  classic: '/menu/franks/classic-smash.webp',
  chicken: '/menu/franks/hot-honey-chicken.webp',
  fries: '/menu/franks/loaded-fries.webp',
  lemonade: '/menu/franks/house-lemonade.webp',
} as const;

export type FranksMenuItem = PublicMenuResponse['items'][number];

/**
 * Only an explicit, per-item photo is shown on a dish card. Category artwork
 * used to be inherited by every item, which made 48 drinks share the same
 * lemonade still life; a wrong photo is worse than no photo. Items without an
 * explicit image render the branded typographic tile instead.
 */
export function resolveFranksItemImage(item: Pick<FranksMenuItem, 'imageUrl'>): string | null {
  return item.imageUrl ?? null;
}

export function resolveFranksItemPosition(item: Pick<FranksMenuItem, 'imagePosition'>): string | undefined {
  return item.imagePosition;
}
