import type { PublicMenuResponse } from '@gustopos/shared';
import { Plus } from 'lucide-react';
import type { MenuAppearance, MenuShellActions, MenuShellData } from '../../../types';
import { formatPrice } from '../../../lib/display';
import { resolveFranksItemImage } from '../media';
import { Reveal } from '../Reveal';
import { FranksCategoryArt } from './FranksCategoryArt';

type PublicMenuItem = PublicMenuResponse['items'][number];

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fbda1b] focus-visible:ring-offset-2';

/**
 * "In evidenza": a horizontal snap strip of the operator-pinned featured dishes.
 * It only appears on the unfiltered menu so the flat grid never shows a dish
 * twice mid-scroll.
 */
export function FranksHighlights({ data, actions }: { data: MenuShellData; actions: MenuShellActions }) {
  const { appearance, searchQuery, activeCategory, enabledSections } = data;

  if (!enabledSections.has('highlights')) return null;
  if (searchQuery.trim() !== '' || activeCategory !== 'all') return null;

  const featured = data.menu.items.filter((item) => item.isFeatured);
  if (featured.length < 2) return null;

  return (
    <Reveal className="mx-auto mb-10 max-w-7xl px-4 pt-12 sm:px-6 sm:pt-14">
      <section aria-label="Piatti in evidenza">
        <div className="flex items-end justify-between gap-6">
          <div>
            <p className="mb-1 text-[11px] font-black uppercase tracking-[0.18em] text-black/60">
              I consigliati della casa
            </p>
            <h2
              className="display relative inline-block pb-2 text-4xl font-black uppercase tracking-[-0.03em] sm:text-5xl"
              style={{ color: appearance.ink }}
            >
              In evidenza
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 right-0 h-[5px]"
                style={{ backgroundColor: appearance.accent }}
              />
            </h2>
          </div>
          <span className="hidden pb-1 text-[11px] font-black uppercase tracking-[0.18em] text-black/50 sm:block">
            {featured.length} {featured.length === 1 ? 'piatto' : 'piatti'}
          </span>
        </div>

        <div className="fr-scroller -mx-4 mt-6 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-3 md:-mx-8 md:px-8">
          {featured.map((item) => (
            <HighlightCard
              key={item.id}
              item={item}
              appearance={appearance}
              takeawayEnabled={actions.takeawayEnabled}
              onQuickAdd={() => actions.onQuickAdd(item)}
            />
          ))}
        </div>
      </section>
    </Reveal>
  );
}

function HighlightCard({
  item,
  appearance,
  takeawayEnabled,
  onQuickAdd,
}: {
  item: PublicMenuItem;
  appearance: MenuAppearance;
  takeawayEnabled: boolean;
  onQuickAdd: () => void;
}) {
  const imageSrc = resolveFranksItemImage(item);
  const line = item.description;

  return (
    <article className="group flex w-64 flex-none snap-start flex-col overflow-hidden border-2 border-[#11110f] bg-white shadow-[4px_4px_0_#11110f] transition-[transform,box-shadow] duration-200 hover:-translate-x-[2px] hover:-translate-y-[2px] hover:shadow-[7px_7px_0_#11110f] sm:w-72">
      {imageSrc ? (
        <img
          src={imageSrc}
          alt={item.imageAlt ?? item.name}
          loading="lazy"
          decoding="async"
          style={{ objectPosition: item.imagePosition }}
          className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
        />
      ) : (
        <div className="relative aspect-[4/3] w-full">
          <FranksCategoryArt name={item.name} category={item.category} />
        </div>
      )}

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h3
            className="display text-2xl font-black uppercase leading-[0.95] tracking-[-0.02em]"
            style={{ color: appearance.ink }}
          >
            {item.name}
          </h3>
          {appearance.showPrices && (
            <span className="whitespace-nowrap text-sm font-black tabular-nums" style={{ color: appearance.ink }}>
              {formatPrice(appearance.currency, item.price)}
            </span>
          )}
        </div>
        {line && <p className="mt-2 line-clamp-2 text-sm leading-5 text-black/55">{line}</p>}

        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          {item.isSoldOut ? (
            <span className="border-2 border-[#11110f] bg-[#fde7e3] px-2 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-[#b42318]">
              Esaurito
            </span>
          ) : (
            <span aria-hidden="true" />
          )}
          {takeawayEnabled && (
            <button
              type="button"
              onClick={onQuickAdd}
              disabled={item.isSoldOut}
              aria-label={`Aggiungi ${item.name}`}
              className={`fr-press flex h-9 w-9 flex-none items-center justify-center border-2 border-[#11110f] bg-[#11110f] text-white transition-colors hover:bg-[#fbda1b] hover:text-[#11110f] active:translate-x-[2px] active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
            >
              <Plus className="h-4 w-4" strokeWidth={2.75} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
