import type { CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ShoppingBag } from 'lucide-react';
import type { MenuShellProps } from '../../types';
import './franks.css';
import {
  FranksFooter,
  FranksHeader,
  FranksHero,
  FranksNav,
  FranksPromo,
  FranksTicker,
} from './components/FranksChrome';
import { FranksHighlights } from './components/FranksHighlights';
import { FranksItemGrid } from './components/FranksItemGrid';
import { formatPrice } from '../../lib/display';

/**
 * Franks menu shell — the tenant's own layout. It deliberately shares nothing
 * with the default shell's components: the shared layer only hands it the data
 * contract (`MenuShellProps`) and the brand tokens, so nothing here can leak
 * back into another tenant's menu.
 *
 * Design language: cream stock, ink chrome, hard black rules and one yellow
 * accent. The scaffold owns the cart affordance (`cartButton: 'shell'`) at every
 * breakpoint, so the shared floating pill is suppressed by the registry.
 */
export default function FranksMenuShell({ data, actions }: MenuShellProps) {
  const { appearance, enabledSections } = data;

  const showHero = enabledSections.has('hero');
  const showCartBar = actions.takeawayEnabled && actions.cartCount > 0 && !actions.cartOpen;

  // Brand tokens published as CSS variables so focus rings, hard shadows and
  // every CSS-only state inside the scaffold stay on the same palette.
  const rootStyle = {
    backgroundColor: appearance.pageBg,
    color: appearance.ink,
    '--brand-accent': appearance.accent,
    '--brand-on-accent': appearance.accentForeground,
    '--brand-ink': appearance.ink,
    '--brand-border': appearance.border,
    '--brand-muted': appearance.muted,
  } as CSSProperties;

  return (
    <div
      className={`franks-menu min-h-[100dvh] ${showCartBar ? 'pb-28' : ''}`}
      style={rootStyle}
    >
      <FranksHeader data={data} actions={actions} />

      {showHero && <FranksHero data={data} />}
      {showHero && <FranksTicker />}
      {enabledSections.has('categories_nav') && <FranksNav data={data} actions={actions} />}

      {enabledSections.has('highlights') && <FranksHighlights data={data} actions={actions} />}

      <main className="pb-4">
        {enabledSections.has('item_grid') && (
          <div
            id={enabledSections.has('categories_nav') ? undefined : 'menu'}
            className="mx-auto max-w-7xl scroll-mt-16 px-4 pt-2 sm:px-6"
          >
            <FranksItemGrid data={data} actions={actions} />
          </div>
        )}
        <FranksPromo data={data} />
      </main>

      {enabledSections.has('footer_note') && <FranksFooter data={data} actions={actions} />}

      {/* One cart affordance at ALL breakpoints: full width on phones, a
          right-aligned 390px slab on desktop. Never covers the footer thanks to
          the root padding above. */}
      <AnimatePresence>
        {showCartBar && (
          <motion.div
            key="franks-cart-bar"
            initial={{ y: 96, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 96, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 240 }}
            className="franks-cart-safe fixed inset-x-0 bottom-0 z-50 p-3 sm:left-auto sm:right-5 sm:w-[390px] sm:p-0 sm:pb-5"
          >
            <button
              type="button"
              onClick={actions.openCart}
              aria-label={`Vedi carrello, ${actions.cartCount} ${actions.cartCount === 1 ? 'articolo' : 'articoli'} — ${formatPrice(appearance.currency, actions.cartTotal)}`}
              className="franks-cart-button fr-press flex w-full items-center justify-between gap-3 border-2 p-4 text-white"
              style={{
                borderColor: appearance.accent,
                backgroundColor: appearance.inkSoft,
                boxShadow: `5px 5px 0 ${appearance.accent}`,
              }}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span
                  className="grid h-8 min-w-8 flex-none place-items-center px-2 text-sm font-black tabular-nums"
                  style={{ backgroundColor: appearance.accent, color: appearance.ink }}
                >
                  {actions.cartCount}
                </span>
                <span className="franks-display flex items-center gap-2 text-lg uppercase tracking-wide">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  Vedi carrello
                </span>
              </span>
              <span className="franks-display flex-none text-xl tabular-nums">
                {formatPrice(appearance.currency, actions.cartTotal)}
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
