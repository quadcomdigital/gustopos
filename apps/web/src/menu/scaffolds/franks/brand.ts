import type { PublicBrandOverride } from '../../types';
import { FRANKS_ASSETS } from './media';

/**
 * Franks palette: an industrial modern burger joint. Warm cream stock, near-black
 * ink, hard black rules and a single high-voltage yellow reserved for fills and
 * accents. The wordmark only reads on dark chrome, so the header/hero/footer
 * stay ink while the content canvas goes light.
 */
export const FRANKS_PALETTE = {
  /** Primary dark chrome: header, hero, ticker, promo, footer. */
  ink: '#11110f',
  /** Raised dark surfaces: ticker, nav shadow, cart bar. */
  inkSoft: '#181713',
  /** The one accent, used as a fill — never as small text on cream. */
  accent: '#fbda1b',
  /** Content canvas: warm neutral so it pairs with the yellow. */
  pageBg: '#f4f1e7',
  surface: '#ffffff',
  /** Hard, visible rules — this brand does not use hairline borders. */
  border: '#181713',
  muted: '#6b6a64',
} as const;

export const FRANKS_LOGO_URL = FRANKS_ASSETS.logo;

/** Brand contributed by this scaffold; the registry hands it to the shared layer. */
export const FRANKS_BRAND: PublicBrandOverride = {
  accent: FRANKS_PALETTE.accent,
  ink: FRANKS_PALETTE.ink,
  inkSoft: FRANKS_PALETTE.inkSoft,
  pageBg: FRANKS_PALETTE.pageBg,
  surface: FRANKS_PALETTE.surface,
  border: FRANKS_PALETTE.border,
  muted: FRANKS_PALETTE.muted,
  logoUrl: FRANKS_LOGO_URL,
};
