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

type CategoryGroup = {
  key: string;
  label: string;
  withPhoto: PublicMenuItem[];
  withoutPhoto: PublicMenuItem[];
};

/**
 * Industrial menu grouped by category. The API ships items featured-first,
 * then alphabetical across ALL categories (the configured category order
 * only sorts the nav chips), so in the "Tutti" view categories would
 * interleave into an unreadable A→Z stream. Here the visible items are
 * re-sorted by (category rank from the chips order, featured, name) and
 * rendered one section per category: photo tiles first inside the section,
 * then compact editorial rows. A section heading appears only when the
 * current view actually mixes categories.
 */
export function FranksItemGrid({ data, actions }: { data: MenuShellData; actions: MenuShellActions }) {
  const { appearance, filteredItems } = data;
  const items: PublicMenuItem[] = filteredItems;

  const rankByCategoryId = new Map(data.categories.map((category, index) => [category.id, index]));
  const rankOf = (item: PublicMenuItem) =>
    (item.categoryId ? rankByCategoryId.get(item.categoryId) : undefined) ?? Number.MAX_SAFE_INTEGER;

  const sorted = [...items].sort(
    (a, b) =>
      rankOf(a) - rankOf(b) ||
      Number(b.isFeatured) - Number(a.isFeatured) ||
      a.name.localeCompare(b.name, 'it'),
  );

  const groups: CategoryGroup[] = [];
  for (const item of sorted) {
    const key = item.categoryId ?? item.category;
    let group = groups.find((candidate) => candidate.key === key);
    if (!group) {
      group = { key, label: item.category, withPhoto: [], withoutPhoto: [] };
      groups.push(group);
    }
    (resolveFranksItemImage(item) ? group.withPhoto : group.withoutPhoto).push(item);
  }
  const mixedCategories = groups.length > 1;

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
          {groups.map((group, groupIndex) => (
            <div key={group.key} className={groupIndex > 0 ? 'mt-14' : undefined}>
              {mixedCategories && (
                <div className="flex items-end justify-between gap-4">
                  <h3
                    className="display relative inline-block pb-2 text-4xl font-black uppercase tracking-[-0.03em]"
                    style={{ color: appearance.ink }}
                  >
                    {group.label}
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-[5px]"
                      style={{ backgroundColor: appearance.accent }}
                    />
                  </h3>
                  <span className="hidden pb-1 text-[11px] font-black uppercase tracking-[0.18em] text-black/50 tabular-nums sm:block">
                    {group.withPhoto.length + group.withoutPhoto.length}{' '}
                    {group.withPhoto.length + group.withoutPhoto.length === 1 ? 'piatto' : 'piatti'}
                  </span>
                </div>
              )}
              {group.withPhoto.length > 0 && (
                <div
                  className={`grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 ${mixedCategories ? 'mt-6' : 'pt-7'}`}
                >
                  {group.withPhoto.map((item) => renderCard(item, 'tile'))}
                </div>
              )}
              {group.withoutPhoto.length > 0 && (
                <div
                  className={`mx-auto w-full max-w-5xl border-t-2 border-[#11110f] ${
                    group.withPhoto.length > 0 ? 'mt-10' : mixedCategories ? 'mt-6' : 'mt-7'
                  }`}
                >
                  {group.withoutPhoto.map((item) => renderCard(item, 'row'))}
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
