import type { PublicMenuResponse } from '@gustopos/shared';
import { Search } from 'lucide-react';
import type { MenuShellActions, MenuShellData } from '../../../types';
import { formatPrice } from '../../../lib/display';
import { itemIsCustomizable } from '../../../lib/customization';
import { quickAddDefaults } from '../../../lib/modifier-defaults';
import FranksItemCard from './FranksItemCard';

type PublicMenuItem = PublicMenuResponse['items'][number];

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fbda1b] focus-visible:ring-offset-2';

/** Flat, industrial photo grid: every visible dish is the same hard-edged tile. */
export function FranksItemGrid({ data, actions }: { data: MenuShellData; actions: MenuShellActions }) {
  const { appearance, filteredItems } = data;
  const items: PublicMenuItem[] = filteredItems;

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
        <div className="grid grid-cols-1 gap-5 pt-7 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const quickAdd = quickAddDefaults(item, data.menu.categoryModifierPools);
            return (
              <FranksItemCard
                key={item.id}
                item={item}
                appearance={appearance}
                formatPrice={(value) => formatPrice(appearance.currency, value)}
                quickAdd={quickAdd}
                onQuickAdd={() => actions.onQuickAdd(item)}
                onCustomize={() => actions.onCustomizeItem(item)}
                takeawayEnabled={actions.takeawayEnabled}
                customizable={itemIsCustomizable(item, data.menu.categoryModifierPools)}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
