import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowUpRight, Check, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import type { CartDrawerProps, MenuAppearance, PublicCartLine } from '../../types';
import {
  AccountPrompt,
  CheckoutStepper,
  ConfirmSummary,
  CustomerFields,
} from '../../overlays/cartParts';
import { removedLabel } from '../../lib/customization';
import { FRANKS_LOGO_URL } from './brand';
import { useDrawerChrome } from '../../lib/useDrawerChrome';
import { FranksPickupCalendar } from './components/FranksPickupCalendar';

/** Compact cart row: same data as the generic CartLine, on the Franks chrome. */
function FranksCartLine({
  line,
  appearance,
  formatPrice,
  optionNameById,
  ingredientNameById,
  imageUrl,
  onIncrement,
  onDecrement,
  onRemove,
}: {
  line: PublicCartLine;
  appearance: MenuAppearance;
  formatPrice: (value: number) => string;
  optionNameById: Map<string, string>;
  ingredientNameById: Map<string, string>;
  imageUrl?: string;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const unit = line.basePrice + line.modifierPriceDelta;
  const modifiers = line.selectedModifiers
    .map((selection) => optionNameById.get(selection.optionId) ?? selection.optionId)
    .join(' · ');
  const removed = removedLabel(line.ingredientOverrides, ingredientNameById);

  return (
    <div className="flex gap-3 border-2 bg-white p-3" style={{ borderColor: appearance.ink }}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          className="h-16 w-16 shrink-0 border-2 object-cover"
          style={{ borderColor: appearance.ink }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-16 w-16 shrink-0 items-center justify-center border-2 text-2xl font-black uppercase"
          style={{
            borderColor: appearance.ink,
            color: appearance.ink,
            backgroundImage: `linear-gradient(135deg, ${appearance.accentSoft}, ${appearance.pageBg})`,
          }}
        >
          {line.name.charAt(0)}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3
            className="display min-w-0 truncate text-sm font-black uppercase leading-tight"
            style={{ color: appearance.ink }}
          >
            {line.name}
          </h3>
          <span className="shrink-0 text-sm font-black tabular-nums" style={{ color: appearance.ink }}>
            {formatPrice(unit * line.quantity)}
          </span>
        </div>
        <div className="mt-1 space-y-0.5">
          {modifiers && (
            <p className="line-clamp-1 text-[10px] font-bold uppercase tracking-wide" style={{ color: appearance.muted }} title={modifiers}>
              {modifiers}
            </p>
          )}
          {removed && (
            <p className="line-clamp-1 text-[10px] font-bold" style={{ color: appearance.accentText }} title={removed}>
              {removed}
            </p>
          )}
          {line.notes && (
            <p className="line-clamp-1 text-[10px] italic" style={{ color: appearance.muted }} title={line.notes}>
              “{line.notes}”
            </p>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center border-2" style={{ borderColor: appearance.ink }}>
            <button
              type="button"
              onClick={() => onDecrement(line.id)}
              aria-label={`Riduci ${line.name}`}
              className="flex h-10 w-10 items-center justify-center border-r-2 transition-transform active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
              style={{ borderColor: appearance.ink, backgroundColor: appearance.surface, color: appearance.ink }}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span
              className="flex h-10 w-8 items-center justify-center text-xs font-black tabular-nums"
              aria-label={`Quantità ${line.name}`}
            >
              {line.quantity}
            </span>
            <button
              type="button"
              onClick={() => onIncrement(line.id)}
              aria-label={`Aumenta ${line.name}`}
              className="flex h-10 w-10 items-center justify-center border-l-2 transition-transform active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
              style={{ borderColor: appearance.ink, backgroundColor: appearance.surface, color: appearance.ink }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => onRemove(line.id)}
            aria-label={`Rimuovi ${line.name}`}
            className="min-h-[40px] px-1 text-[10px] font-black uppercase tracking-[0.12em] text-rose-600 transition-colors hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
          >
            Rimuovi
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Franks cart overlay: the same ordering model as the generic drawer, but
 * re-composed on the tenant's industrial chrome — ink header and wordmark,
 * squared black rules, a yellow CTA with a hard shadow and a compact total.
 * It is a bottom sheet on mobile and a side drawer on desktop; no tenant
 * logic lives outside this folder.
 */
export default function FranksCartDrawer({
  appearance,
  formatPrice,
  onClose,
  tenantSlug,
  cart,
  cartCount,
  cartTotal,
  checkoutStep,
  setCheckoutStep,
  onIncrement,
  onDecrement,
  onRemove,
  optionNameById,
  ingredientNameById,
  imageByItemId,
  takeawayConfig,
  submitting,
  successId,
  successPayment,
  submitError,
  blockedReason,
  onSubmit,
  customer,
  auth,
}: CartDrawerProps) {
  useDrawerChrome(onClose);

  // The sheet rises from the bottom on phones and slides in from the right on
  // desktop; matchMedia keeps the exit direction in sync with the entry.
  const slideFromRight =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(min-width: 640px)').matches;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end overflow-hidden sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="franks-cart-title"
    >
      <motion.button
        type="button"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
        aria-label="Chiudi carrello"
      />
      <motion.section
        initial={slideFromRight ? { x: '100%' } : { y: '100%' }}
        animate={{ x: 0, y: 0 }}
        exit={slideFromRight ? { x: '100%' } : { y: '100%' }}
        transition={{ type: 'spring', damping: 24, stiffness: 190 }}
        className="relative flex max-h-[88dvh] w-full flex-col border-l-2 border-r-2 border-t-2 shadow-[8px_8px_0_rgba(11,11,12,0.28)] sm:h-full sm:max-h-none sm:max-w-md sm:border-r-0 sm:border-t-0"
        style={{ backgroundColor: appearance.pageBg, borderColor: appearance.ink }}
      >
        {/* Compact ink header: wordmark, title, count and a 44px close. */}
        <div
          className="flex min-h-[64px] shrink-0 items-center gap-3 border-b-2 px-3 py-2 text-white sm:px-4"
          style={{ backgroundColor: appearance.ink, borderColor: appearance.ink }}
        >
          <img src={FRANKS_LOGO_URL} alt="Frank's" className="h-6 w-auto shrink-0 sm:h-7" />
          <div className="min-w-0 flex-1">
            <h2
              id="franks-cart-title"
              className="display truncate text-sm font-black uppercase leading-none tracking-[0.14em] sm:text-base"
            >
              Il tuo ordine
            </h2>
            <span className="mt-1 block text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/55 tabular-nums">
              {cartCount} {cartCount === 1 ? 'articolo' : 'articoli'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-11 w-11 shrink-0 items-center justify-center border-2 bg-white text-black shadow-[3px_3px_0_#fbda1b] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
            style={{ borderColor: appearance.ink }}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {/* The signature yellow tick replaces the old full subheader. */}
        <div aria-hidden="true" className="h-1 shrink-0" style={{ backgroundColor: appearance.accent }} />

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3 sm:space-y-3 sm:p-4">
          {successId ? (
            <div className="space-y-2 border-2 bg-white p-3 text-center" style={{ borderColor: appearance.ink }}>
              <div
                className="mx-auto flex h-8 w-8 items-center justify-center border-2"
                style={{ backgroundColor: appearance.accent, borderColor: appearance.ink }}
              >
                <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" />
              </div>
              <p className="display text-base font-black uppercase tracking-[0.1em]" style={{ color: appearance.ink }}>
                Ordine inviato
              </p>
              <p className="text-[11px] font-bold tabular-nums" style={{ color: appearance.muted }}>
                ID {successId}
              </p>
              {successPayment?.linkUrl && takeawayConfig.payment.showOnConfirmation && (
                <div className="border-2 p-3 text-left" style={{ borderColor: appearance.ink }}>
                  <p className="text-[9px] font-black uppercase tracking-[0.16em]" style={{ color: appearance.muted }}>
                    Pagamento
                  </p>
                  <a
                    href={successPayment.linkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 flex min-h-[44px] w-full items-center justify-between gap-2 border-2 px-3 text-xs font-black uppercase tracking-[0.12em]"
                    style={{
                      borderColor: appearance.ink,
                      backgroundColor: appearance.accent,
                      color: appearance.ink,
                    }}
                  >
                    <span>{successPayment.label}</span>
                    <span className="flex items-center gap-1 tabular-nums">
                      {formatPrice(successPayment.amount)}
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </a>
                  {successPayment.note && (
                    <p className="mt-2 text-[11px] leading-5" style={{ color: appearance.muted }}>
                      {successPayment.note}
                    </p>
                  )}
                  <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.1em]" style={{ color: appearance.muted }}>
                    Lo staff verifica il pagamento prima di confermare l’ordine.
                  </p>
                </div>
              )}
              <Link
                className="text-[11px] font-black underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                style={{ color: appearance.accentText }}
                to={`/${tenantSlug}/takeaway/track`}
              >
                Traccia ordine
              </Link>
              <AccountPrompt
                auth={auth}
                appearance={appearance}
                label="Crea un account per ritrovare l'ordine"
              />
            </div>
          ) : cart.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center border-2 px-4 py-8 text-center"
              style={{ backgroundColor: appearance.surface, borderColor: appearance.ink }}
            >
              <div
                className="mb-3 flex h-12 w-12 items-center justify-center border-2"
                style={{ backgroundColor: appearance.accentSoft, borderColor: appearance.ink }}
              >
                <ShoppingBag className="h-6 w-6" style={{ color: appearance.accentText }} aria-hidden="true" />
              </div>
              <p className="display text-base font-black uppercase tracking-[0.1em]" style={{ color: appearance.ink }}>
                Il carrello è vuoto
              </p>
              <p className="mt-1 text-[11px]" style={{ color: appearance.muted }}>
                Aggiungi qualcosa di buono dal menu.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 min-h-[44px] border-2 px-4 text-[11px] font-black uppercase tracking-[0.12em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                style={{ backgroundColor: appearance.accent, color: appearance.accentForeground, borderColor: appearance.ink }}
              >
                Sfoglia il menu
              </button>
            </div>
          ) : (
            <>
              <div
                className="border-2 p-1.5 [&_button]:rounded-none"
                style={{ backgroundColor: appearance.surface, borderColor: appearance.ink }}
              >
                <CheckoutStepper
                  step={checkoutStep}
                  onChange={setCheckoutStep}
                  appearance={appearance}
                  activeVariant="accent"
                />
              </div>
              {checkoutStep === 'cart' ? (
                <div className="space-y-2">
                  {cart.map((line) => (
                    <motion.div key={line.id} layout initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }}>
                      <FranksCartLine
                        line={line}
                        appearance={appearance}
                        formatPrice={formatPrice}
                        optionNameById={optionNameById}
                        ingredientNameById={ingredientNameById}
                        imageUrl={imageByItemId?.get(line.id.split('#')[0])}
                        onIncrement={onIncrement}
                        onDecrement={onDecrement}
                        onRemove={onRemove}
                      />
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2 [&_button]:rounded-none [&_input]:rounded-none [&_textarea]:rounded-none sm:space-y-3">
                  <CustomerFields
                    customer={customer}
                    takeawayConfig={takeawayConfig}
                    appearance={appearance}
                    pickupControl={
                      takeawayConfig.pickup.enabled ? (
                        <FranksPickupCalendar
                          tenantSlug={tenantSlug}
                          pickup={takeawayConfig.pickup}
                          value={customer.pickupEta}
                          onChange={customer.setPickupEta}
                        />
                      ) : undefined
                    }
                  />
                  <ConfirmSummary customer={customer} appearance={appearance} />
                  {/* Accounts are offered at checkout, never required before it. */}
                  <AccountPrompt auth={auth} appearance={appearance} />
                </div>
              )}
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div
            className="shrink-0 border-t-2 px-3 pt-2 sm:px-4 sm:pt-3"
            style={{
              backgroundColor: appearance.pageBg,
              borderColor: appearance.ink,
              paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))',
            }}
          >
            {/* Ticket: count, perforation, then the total — no tax, no demo. */}
            <div className="flex items-end justify-between gap-3">
              <span
                className="text-[10px] font-black uppercase tracking-[0.16em] tabular-nums"
                style={{ color: appearance.muted }}
              >
                Prodotti {cartCount}
              </span>
              <div className="flex items-end gap-2">
                <span className="pb-0.5 text-[10px] font-black uppercase tracking-[0.16em]" style={{ color: appearance.ink }}>
                  Totale
                </span>
                <span className="display text-2xl font-black tabular-nums" style={{ color: appearance.ink }}>
                  {formatPrice(cartTotal)}
                </span>
              </div>
            </div>
            <div className="my-2 border-t border-dashed" style={{ borderColor: appearance.border }} />
            {(takeawayConfig.minOrderAmount > 0 || takeawayConfig.maxItems > 0 || takeawayConfig.pickupEtaRequired) && (
              <p className="mb-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-bold tabular-nums" style={{ color: appearance.muted }}>
                {takeawayConfig.minOrderAmount > 0 && <span>Min {formatPrice(takeawayConfig.minOrderAmount)}</span>}
                {takeawayConfig.maxItems > 0 && <span>Max {takeawayConfig.maxItems} articoli</span>}
                {takeawayConfig.pickupEtaRequired && !customer.pickupEta && <span>Orario di ritiro richiesto</span>}
              </p>
            )}
            <button
              type="button"
              onClick={() => (checkoutStep === 'confirm' ? onSubmit() : setCheckoutStep('confirm'))}
              disabled={submitting || (checkoutStep === 'confirm' && Boolean(blockedReason))}
              className="min-h-[52px] w-full border-2 px-6 text-xs font-black uppercase tracking-[0.16em] shadow-[4px_4px_0_#fbda1b] transition-transform active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
              style={{
                backgroundColor: appearance.accent,
                color: appearance.accentForeground,
                borderColor: appearance.ink,
              }}
            >
              {submitting ? 'Invio…' : checkoutStep === 'confirm' ? 'Conferma ordine' : 'Vai alla conferma'}
            </button>
            {checkoutStep === 'confirm' && blockedReason && (
              <p className="mt-1 text-[11px] font-bold text-amber-700">{blockedReason}</p>
            )}
            {submitError && <p className="mt-1 text-[11px] font-bold text-rose-600">{submitError}</p>}
          </div>
        )}
      </motion.section>
    </div>
  );
}
