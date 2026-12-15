import type { PublicMenuResponse } from '@gustopos/shared';
import { Search } from 'lucide-react';
import type { MenuShellActions, MenuShellData } from '../../../types';
import { formatPrice } from '../../../lib/display';
import { itemIsCustomizable } from '../../../lib/customization';
import { quickAddDefaults } from '../../../lib/modifier-defaults';
import { resolveFranksItemImage } from '../media';
import FranksItemCard from './FranksItemCard';

type PublicMenuItem = PublicMenuResponse['items'][number];

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fbda1b] focus-visible:ring-offset-2';

/**
 * Flat, industrial menu: dishes with a real photo are hard-edged tiles in a
 * grid; dishes without one collapse to compact rows (name, curated
 * description, price, CTA) instead of spending a full 4:3 block on branded
 * fallback artwork. Relative order is preserved inside each group, and the
 * photo group renders first so hero dishes lead the filtered view. The
 * collapsed rows are height-cheap: a drinks list (mostly photo-less) fits
 * several times more entries per screen than the tile grid did.
 */
export function FranksItemGrid({ data, actions }: { data: MenuShellData; actions: MenuShellActions }) {
  const { appearance, filteredItems } = data;
  const items: PublicMenuItem[] = filteredItems;
  const withPhoto = items.filter((item) => resolveFranksItemImage(item));
  const withoutPhoto = items.filter((item) => !resolveFranksItemImage(item));
  // The category eyebrow on rows only earns its space when the current view
  // actually mixes categories ("Tutti" or a cross-category search).
  const showRowCategory =
    new Set(withoutPhoto.map((item) => item.categoryId ?? item.category)).size > 1;

  const renderCard = (item: PublicMenuItem, orientation: 'tile' | 'row') => (
    <FranksItemCard
      key={item.id}
      item={item}
      appearance={appearance}
      formatPrice={(value) => formatPrice(appearance.currency, value)}
      quickAdd={quickAddDefaults(item, data.menu.categoryModifierPools)}
      onQuickAdd={() => actions.onQuickAdd(item)}
      onCustomize={() => actions.onCustomizeItem(item)}
      takeawayEnabled={actions.takeawayEnabled}
      customizable={itemIsCustomizable(item, data.menu.categoryModifierPools)}
      orientation={orientation}
      showCategory={orientation === 'row' && showRowCategory}
    />
  );

  return (
    <section aria-label="Menu" className="pt-7">
      {items.length === 0 ? (
        <div className="mt-7 flex flex-col items-center border-2 border-[#11110f] bg-white px-6 py-20 text-center shadow-[4px_4px_0_#11110f]">
          <div className="mb-5 grid h-14 w-14 place-items-center border-2 border-[#11110f] bg-[#fbda1b]">
            <Search className="h-6 w-6 text-[#11110f]" aria-hidden="true" />
          </div>
          <h3 className="display text-3xl font-black uppercase text-[#11110f]">Nessun piatto trovato</h3>
          <p className="mt-2 max-w-xs text-sm leading-5 text-black/55">
            Prova a cambiare categoria o a modificare la ricerca.
          </p>
          <button
            type="button"
            onClick={() => {
              actions.onSearch('');
              actions.onSelectCategory('all');
            }}
            className={`fr-press mt-6 border-2 border-[#11110f] bg-[#11110f] px-5 py-3 text-xs font-black uppercase tracking-[0.16em] text-white transition-colors hover:bg-[#fbda1b] hover:text-[#11110f] active:translate-x-[2px] active:translate-y-[2px] ${FOCUS_RING}`}
          >
            Mostra tutto
          </button>
        </div>
      ) : (
        <>
          {withPhoto.length > 0 && (
            <div className="grid grid-cols-1 gap-5 pt-7 sm:grid-cols-2 lg:grid-cols-3">
              {withPhoto.map((item) => renderCard(item, 'tile'))}
            </div>
          )}
          {withoutPhoto.length > 0 && (
            <div
              className={`mx-auto w-full max-w-5xl border-t-2 border-[#11110f] ${withPhoto.length > 0 ? 'mt-10' : 'mt-7'}`}
            >
              {withoutPhoto.map((item) => renderCard(item, 'row'))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
