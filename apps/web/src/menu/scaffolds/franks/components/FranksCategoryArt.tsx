import {
  Beer,
  Beef,
  Coffee,
  CupSoda,
  IceCreamBowl,
  Martini,
  Salad,
  Sandwich,
  Utensils,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const ICON_RULES: Array<[RegExp, LucideIcon]> = [
  [/BURGER|CLASSIC|SPECIAL|PANIN|SMASH/, Sandwich],
  [/ANTIPAST|FRITT|PATAT|SFIZI/, Utensils],
  [/COCKTAIL|DRINK|SPRITZ|MARTINI/, Martini],
  [/BIRRA|BEER/, Beer],
  [/VINO|WINE/, CupSoda],
  [/DOLC|GELAT|DESSERT/, IceCreamBowl],
  [/CAFF|COFFEE/, Coffee],
  [/SALAD|INSALAT/, Salad],
];

function iconFor(category: string) {
  const label = category.toUpperCase();
  return ICON_RULES.find(([pattern]) => pattern.test(label))?.[1] ?? Beef;
}

/**
 * Honest fallback for dishes without a real photo: a branded typographic tile
 * with the category, a faint item initial and one icon. It reads as an
 * intentional menu system instead of a missing image or a borrowed stock shot.
 */
export function FranksCategoryArt({
  name,
  category,
  className,
}: {
  name: string;
  category: string;
  className?: string;
}) {
  const Icon = iconFor(category);
  const initial = name.trim().charAt(0).toUpperCase() || 'F';

  return (
    <span
      className={`absolute inset-0 isolate overflow-hidden bg-[#11110f] ${className ?? ''}`}
      aria-hidden="true"
    >
      <span
        className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(135deg, #ffffff 0 1px, transparent 1px 11px)',
        }}
      />
      <span className="display absolute -right-2 -top-7 text-[9rem] leading-none text-white/[0.06]">
        {initial}
      </span>
      <span className="relative flex h-full flex-col justify-between p-4">
        <span className="flex items-start justify-between gap-3">
          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-white/45">
            Franks · Menu
          </span>
          <Icon className="h-5 w-5" style={{ color: 'var(--brand-accent)' }} strokeWidth={1.8} />
        </span>
        <span>
          <span className="display block text-2xl font-black uppercase leading-none text-white">
            {category}
          </span>
          <span className="mt-2 block h-[3px] w-12" style={{ backgroundColor: 'var(--brand-accent)' }} />
        </span>
      </span>
    </span>
  );
}
