import type { CSSProperties, ReactNode } from 'react';
import type { PublicMenuResponse } from '@gustopos/shared';
import { Plus, SlidersHorizontal } from 'lucide-react';
import type { MenuAppearance } from '../../../types';
import type { QuickAddDefaults } from '../../../lib/modifier-defaults';
import { resolveFranksItemImage } from '../media';
import { FranksCategoryArt } from './FranksCategoryArt';

type PublicMenuItem = PublicMenuResponse['items'][number];

const INK = '#11110f';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fbda1b] focus-visible:ring-offset-2';

type BadgeTone = 'featured' | 'secondary' | 'sold-out';

function badgeStyle(tone: BadgeTone, appearance: MenuAppearance): CSSProperties {
  if (tone === 'sold-out') return { backgroundColor: '#fde7e3', color: '#b42318' };
  if (tone === 'featured') return { backgroundColor: appearance.accent, color: INK };
  return { backgroundColor: '#ffffff', color: INK };
}

function InlineBadge({
  label,
  tone,
  appearance,
}: {
  label: string;
  tone: BadgeTone;
  appearance: MenuAppearance;
}) {
  return (
    <span
      className="flex-none border-2 border-[#11110f] px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.14em]"
      style={badgeStyle(tone, appearance)}
    >
      {label}
    </span>
  );
}

/**
 * Franks photo card: a hard-bordered, offset-shadow tile led by a 4:3 picture.
 * `row` is kept as the compact list form; the photo card is the default used by
 * the flat menu grid. Nothing here is rounded — every edge is a 2px ink rule.
 */
export default function FranksItemCard({
  item,
  appearance,
  formatPrice,
  onQuickAdd,
  onCustomize,
  quickAdd,
  takeawayEnabled,
  customizable = false,
  orientation = 'tile',
  showCategory = false,
}: {
  item: PublicMenuItem;
  appearance: MenuAppearance;
  formatPrice: (value: number) => string;
  onQuickAdd: () => void;
  onCustomize: () => void;
  quickAdd: QuickAddDefaults | null;
  takeawayEnabled: boolean;
  /** Item exposes options or removable ingredients → the CTA opens the sheet. */
  customizable?: boolean;
  orientation?: 'row' | 'tile';
  /** Row-only: show the category eyebrow (the grid enables it for mixed views). */
  showCategory?: boolean;
}) {
  const imageSrc = resolveFranksItemImage(item);
  const imageAlt = item.imageAlt ?? item.name;
  // Only curated copy belongs on a menu card. The raw POS recipe stays in the
  // customizer, where guests can actually read and remove ingredients.
  const description = item.description;

  // Explicit badges only. "Featured" items already get the dedicated
  // "In evidenza" strip; stamping every one of them with CONSIGLIATO in the
  // grid only added noise.
  const badgeLabel = item.badge || (item.isSoldOut ? 'Esaurito' : '');
  const badgeTone: BadgeTone | null = !badgeLabel ? null : item.isSoldOut ? 'sold-out' : 'featured';

  // A paid default build is advertised "da" the base price: customizing to the
  // cheaper base build is always possible, so the lower number is the honest one.
  const priceLabel =
    quickAdd && quickAdd.modifierPriceDelta > 0 ? `da ${formatPrice(item.price)}` : formatPrice(item.price);

  const openDetail = () => {
    if (customizable) onCustomize();
    else onQuickAdd();
  };
  const detailAriaLabel = `${customizable ? 'Personalizza' : 'Apri'} ${item.name}`;

  const addButtonLabel =
    quickAdd && quickAdd.modifierPriceDelta > 0
      ? `Aggiungi · ${formatPrice(quickAdd.unitPrice)}`
      : 'Aggiungi';

  // One prominent CTA, with a quiet customize link when catalogue defaults make
  // a direct add possible. No ambiguous "+" when a required choice has no default.
  const addButton: ReactNode = !takeawayEnabled ? (
    <span className="text-[11px] font-black uppercase tracking-[0.14em] text-black/45">Solo tavolo</span>
  ) : quickAdd ? (
    <div
      className={
        orientation === 'row'
          ? 'flex flex-wrap items-center gap-x-3 gap-y-1 sm:flex-col sm:items-stretch sm:justify-start'
          : 'flex flex-wrap items-center gap-x-3 gap-y-1'
      }
    >
      {customizable && (
        <button
          type="button"
          onClick={onCustomize}
          disabled={item.isSoldOut}
          className={`text-xs text-black/55 underline underline-offset-2 transition-colors hover:text-[#11110f] disabled:cursor-not-allowed disabled:opacity-40 ${orientation === 'row' ? 'sm:w-full sm:justify-center' : ''} ${FOCUS_RING}`}
        >
          Personalizza
        </button>
      )}
      <button
        type="button"
        onClick={onQuickAdd}
        disabled={item.isSoldOut}
        aria-label={`${addButtonLabel} ${item.name}`}
        className={`fr-press flex flex-none items-center gap-2 border-2 border-[#11110f] bg-[#11110f] py-1.5 pl-4 pr-1.5 text-sm font-black uppercase tracking-wide text-white transition-colors hover:bg-[#fbda1b] hover:text-[#11110f] active:translate-x-[2px] active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-40 ${orientation === 'row' ? 'sm:w-full sm:justify-center' : ''} ${FOCUS_RING}`}
      >
        <span>{addButtonLabel}</span>
        <span className="grid h-8 w-8 place-items-center border-l border-white/30 bg-white/10">
          <Plus className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
        </span>
      </button>
    </div>
  ) : customizable ? (
    <button
      type="button"
      onClick={onCustomize}
      disabled={item.isSoldOut}
      aria-label={`Scegli opzioni ${item.name}`}
      className={`fr-press flex flex-none items-center gap-2 border-2 border-[#11110f] bg-[#11110f] py-1.5 pl-4 pr-1.5 text-sm font-black uppercase tracking-wide text-white transition-colors hover:bg-[#fbda1b] hover:text-[#11110f] active:translate-x-[2px] active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-40 ${orientation === 'row' ? 'sm:w-full sm:justify-center' : ''} ${FOCUS_RING}`}
    >
      <span>Scegli opzioni</span>
      <span className="grid h-8 w-8 place-items-center border-l border-white/30 bg-white/10">
        <SlidersHorizontal className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
      </span>
    </button>
  ) : (
    <button
      type="button"
      onClick={onQuickAdd}
      disabled={item.isSoldOut}
      aria-label={`Aggiungi ${item.name}`}
      className={`fr-press flex flex-none items-center gap-2 border-2 border-[#11110f] bg-[#11110f] py-1.5 pl-4 pr-1.5 text-sm font-black uppercase tracking-wide text-white transition-colors hover:bg-[#fbda1b] hover:text-[#11110f] active:translate-x-[2px] active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-40 ${orientation === 'row' ? 'sm:w-full sm:justify-center' : ''} ${FOCUS_RING}`}
    >
      <span>Aggiungi</span>
      <span className="grid h-8 w-8 place-items-center border-l border-white/30 bg-white/10">
        <Plus className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
      </span>
    </button>
  );

  if (orientation === 'row') {
    // Airy editorial row: generous vertical rhythm, a readable description
    // measure, and the price + CTA in a dedicated rail (stacked row on
    // mobile, right column from sm up) instead of competing with the title.
    return (
      <article className="flex flex-col gap-4 border-b-2 border-[#11110f] py-6 sm:grid sm:grid-cols-[minmax(0,1fr)_176px] sm:items-start sm:gap-x-8">
        <div className="min-w-0">
          {showCategory && (
            <p className="mb-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-black/50">
              {item.category}
            </p>
          )}
          <button
            type="button"
            onClick={openDetail}
            aria-label={detailAriaLabel}
            className={`text-left ${FOCUS_RING}`}
          >
            <h3
              className="display text-[26px] font-black uppercase leading-[1.05] tracking-[-0.02em] sm:text-[28px]"
              style={{ color: appearance.ink }}
            >
              {item.name}
            </h3>
          </button>
          {description && (
            <p className="mt-2 max-w-[58ch] text-[15px] leading-6 text-black/70">{description}</p>
          )}
          {badgeTone && (
            <div className="mt-3">
              <InlineBadge label={badgeLabel} tone={badgeTone} appearance={appearance} />
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-stretch sm:gap-2">
          {appearance.showPrices && (
            <span
              className="text-right text-base font-black tabular-nums sm:text-lg"
              style={{ color: appearance.ink }}
            >
              {priceLabel}
            </span>
          )}
          {addButton}
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col overflow-hidden border-2 border-[#11110f] bg-white shadow-[4px_4px_0_#11110f] transition-[transform,box-shadow] duration-200 hover:-translate-x-[2px] hover:-translate-y-[2px] hover:shadow-[7px_7px_0_#11110f]">
      <button
        type="button"
        onClick={openDetail}
        aria-label={detailAriaLabel}
        className={`relative block aspect-[4/3] w-full overflow-hidden bg-[#27211c] text-left ${FOCUS_RING}`}
      >
        {imageSrc ? (
          <img
            src={imageSrc}
            alt={imageAlt}
            loading="lazy"
            decoding="async"
            style={{ objectPosition: item.imagePosition }}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
          />
        ) : (
          <FranksCategoryArt name={item.name} category={item.category} />
        )}
        {appearance.showPrices && (
          <span
            className="absolute right-0 top-0 border-b-2 border-l-2 border-[#11110f] px-3 py-2 text-xs font-black tabular-nums"
            style={{ backgroundColor: appearance.accent, color: INK }}
          >
            {priceLabel}
          </span>
        )}
        {badgeTone && (
          <span
            className="absolute left-0 top-0 border-b-2 border-r-2 border-[#11110f] px-3 py-2 text-[10px] font-black uppercase tracking-[0.14em]"
            style={badgeStyle(badgeTone, appearance)}
          >
            {badgeLabel}
          </span>
        )}
      </button>

      <div className="flex min-h-[12rem] flex-1 flex-col p-5 sm:p-6">
        <button
          type="button"
          onClick={openDetail}
          aria-label={detailAriaLabel}
          className={`text-left ${FOCUS_RING}`}
        >
          <h3
            className="display text-[27px] font-black uppercase leading-[0.95] tracking-[-0.02em]"
            style={{ color: appearance.ink }}
          >
            {item.name}
          </h3>
        </button>
        {description && <p className="mt-2 text-sm leading-5 text-black/55">{description}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">{addButton}</div>
      </div>
    </article>
  );
}
