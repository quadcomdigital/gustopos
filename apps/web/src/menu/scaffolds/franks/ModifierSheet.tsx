import { useEffect, useMemo, useState } from 'react';
import type { ModifierGroup } from '@gustopos/shared';
import { computeGroupModifierDelta, isMultiSelectGroup, modifierOptionPriceBadge } from '@gustopos/shared';
import { Check, ChevronDown, RotateCcw, Search, X } from 'lucide-react';
import type { ModifierSheetProps } from '../../types';
import { removableComponents } from '../../lib/customization';
import { defaultSelectionsForGroups, modifierGroupsForItem } from '../../lib/modifier-defaults';
import { useDrawerChrome } from '../../lib/useDrawerChrome';
import { FRANKS_LOGO_URL } from './brand';
import { resolveFranksItemImage } from './media';

const sectionPanelId = (key: string) => `franks-modifier-panel-${key}`;

/** Required choice first, then the first group, then removals, then notes. */
function initialOpenSection(groups: ModifierGroup[], hasRemovals: boolean): string {
  return groups.find((group) => group.required)?.id ?? groups[0]?.id ?? (hasRemovals ? 'removals' : 'notes');
}

function deltaLabel(delta: number, formatPrice: (value: number) => string): string {
  if (delta === 0) return 'Incluso';
  return `${delta > 0 ? '+' : '−'}${formatPrice(Math.abs(delta))}`;
}

/**
 * Franks options overlay: identical pricing to the POS and the server, but
 * composed on the tenant's industrial chrome — ink header, yellow accents and
 * squared controls. The sheet is a compact bottom sheet on mobile and a centred
 * panel on desktop; only one accordion section is open at a time so tapping a
 * modifier never requires scrolling through the whole catalogue.
 */
export default function FranksModifierSheet({
  item,
  categoryPools,
  appearance,
  formatPrice,
  onClose,
  onConfirm,
}: ModifierSheetProps) {
  const groups = useMemo(() => (item ? modifierGroupsForItem(item, categoryPools) : []), [item, categoryPools]);
  const removable = useMemo(() => (item ? removableComponents(item) : []), [item]);

  // Defaults live in the catalogue: the server does not add them implicitly, so
  // the sheet must preselect them and send them back with the confirmation.
  const [selections, setSelections] = useState<Record<string, string[]>>(
    () => defaultSelectionsForGroups(groups, item?.price ?? 0).selected,
  );
  // Ingredient ids the guest asked to leave out ("senza cipolla").
  const [removed, setRemoved] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [lineNote, setLineNote] = useState('');
  const [openSection, setOpenSection] = useState<string | null>(() =>
    initialOpenSection(groups, removable.length > 0),
  );
  const [searchQuery, setSearchQuery] = useState('');

  useDrawerChrome(onClose);

  useEffect(() => {
    // The sheet instance can be reused for a different dish: start from that
    // dish's defaults instead of carrying over the previous choices.
    setSelections(defaultSelectionsForGroups(groups, item?.price ?? 0).selected);
    setQuantity(1);
    setRemoved([]);
    setSearchQuery('');
    setOpenSection(initialOpenSection(groups, removable.length > 0));
    // Keyed on the dish only: the groups are derived from that same item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  const toggleRemoved = (ingredientId: string) => {
    setRemoved((current) =>
      current.includes(ingredientId)
        ? current.filter((id) => id !== ingredientId)
        : [...current, ingredientId],
    );
  };

  const toggleSection = (key: string) => {
    setOpenSection((current) => (current === key ? null : key));
    setSearchQuery('');
  };

  const delta = useMemo(
    () =>
      groups.reduce(
        (sum, group) => sum + computeGroupModifierDelta(group, selections[group.id] ?? [], item?.price ?? 0),
        0,
      ),
    [groups, selections, item?.price],
  );

  const missingRequired = groups.some(
    (group) => group.required && (selections[group.id]?.length ?? 0) < Math.max(1, group.minSelections),
  );

  // One readable line: chosen options in group order, then the "senza …" notes.
  const summaryText = useMemo(() => {
    const names = groups.flatMap((group) =>
      (selections[group.id] ?? []).flatMap((optionId) => {
        const option = group.options.find((candidate) => candidate.id === optionId);
        return option ? [option.name] : [];
      }),
    );
    const without = removable.filter((component) => removed.includes(component.id)).map((component) => `senza ${component.name}`);
    return [...names, ...without].join(' · ');
  }, [groups, selections, removable, removed]);

  if (!item) return null;

  // Use the explicit tenant photo when configured; otherwise the header keeps
  // the dish initial, matching the card's honest no-photo fallback.
  const imageSrc = item.imageUrl ?? resolveFranksItemImage(item);

  const toggle = (group: ModifierGroup, optionId: string) => {
    setSelections((current) => {
      const selected = current[group.id] ?? [];
      if (isMultiSelectGroup(group)) {
        const next = selected.includes(optionId)
          ? selected.filter((id) => id !== optionId)
          : selected.length >= group.maxSelections
            ? selected
            : [...selected, optionId];
        return { ...current, [group.id]: next };
      }
      return { ...current, [group.id]: [optionId] };
    });
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="franks-modifier-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
        aria-label="Chiudi"
        onClick={onClose}
      />
      <div
        className="relative flex max-h-[82dvh] w-full flex-col overflow-hidden border-2 shadow-[8px_8px_0_rgba(11,11,12,0.28)] sm:max-h-[78vh] sm:max-w-xl"
        style={{ backgroundColor: appearance.pageBg, borderColor: appearance.ink }}
      >
        {/* Compact ink header: thumbnail, wordmark, dish name and unit price. */}
        <div
          className="flex shrink-0 items-center gap-3 border-b-2 px-3 py-2 text-white sm:px-4"
          style={{
            backgroundColor: appearance.ink,
            borderColor: appearance.ink,
            paddingTop: 'calc(0.5rem + env(safe-area-inset-top))',
          }}
        >
          {imageSrc ? (
            <img
              src={imageSrc}
              alt=""
              className="h-14 w-14 shrink-0 border-2 object-cover sm:h-16 sm:w-16"
              style={{ borderColor: appearance.accent, objectPosition: item.imagePosition }}
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center border-2 text-lg font-black uppercase sm:h-16 sm:w-16"
              style={{ borderColor: appearance.accent, color: appearance.accent }}
            >
              {item.name.charAt(0)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <img src={FRANKS_LOGO_URL} alt="Frank's" className="h-4 w-auto sm:h-5" />
            <h2
              id="franks-modifier-title"
              className="display truncate text-base font-black uppercase leading-tight sm:text-lg"
            >
              {item.name}
            </h2>
            <p className="text-xs font-black tabular-nums sm:text-sm" style={{ color: appearance.accent }}>
              {formatPrice(item.price + delta)}
            </p>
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

        {/* Sticky summary: one line of choices plus the live price delta. */}
        <div
          className="flex min-h-[36px] shrink-0 items-center justify-between gap-3 border-b-2 px-3 py-1.5 sm:px-4"
          style={{ backgroundColor: appearance.surface, borderColor: appearance.ink }}
          aria-live="polite"
        >
          {summaryText ? (
            <>
              <p className="min-w-0 truncate text-[11px] font-black uppercase tracking-[0.08em]" style={{ color: appearance.ink }}>
                {summaryText}
              </p>
              <span className="shrink-0 text-[11px] font-black tabular-nums" style={{ color: appearance.accentText }}>
                {deltaLabel(delta, formatPrice)}
              </span>
            </>
          ) : (
            <p className="truncate text-[11px] font-black uppercase tracking-[0.08em]" style={{ color: appearance.muted }}>
              Nessuna personalizzazione
            </p>
          )}
        </div>

        {/* Only the body scrolls; groups, removals and notes share one accordion. */}
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {groups.length === 0 && removable.length === 0 && (
            <p className="px-1 py-2 text-xs font-bold" style={{ color: appearance.muted }}>
              Nessuna opzione disponibile per questo piatto.
            </p>
          )}

          {groups.map((group) => {
            const selected = selections[group.id] ?? [];
            const multi = isMultiSelectGroup(group);
            const isOpen = openSection === group.id;
            const panelId = sectionPanelId(group.id);
            const searchable = group.options.length > 10;
            const query = searchQuery.trim().toLowerCase();
            const visibleOptions = searchable && query
              ? group.options.filter((option) => option.name.toLowerCase().includes(query))
              : group.options;
            const groupDelta = computeGroupModifierDelta(group, selected, item.price);
            return (
              <section key={group.id} className="border-2" style={{ borderColor: appearance.ink }}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleSection(group.id)}
                  className="flex min-h-[56px] w-full items-center gap-2 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                  style={{ backgroundColor: appearance.surface, color: appearance.ink }}
                >
                  <span className="min-w-0 flex-1 truncate text-[12px] font-black uppercase tracking-[0.12em]">
                    {group.name}
                  </span>
                  <span className="shrink-0 text-[10px] font-black tabular-nums" style={{ color: appearance.muted }}>
                    {selected.length}/{group.maxSelections}
                    {groupDelta !== 0 ? ` · ${deltaLabel(groupDelta, formatPrice)}` : ''}
                  </span>
                  {group.required && (
                    <span
                      className="shrink-0 border-2 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.1em] text-black"
                      style={{ backgroundColor: appearance.accent, borderColor: appearance.ink }}
                    >
                      Obbligatorio
                    </span>
                  )}
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                <div
                  id={panelId}
                  role={multi ? 'group' : 'radiogroup'}
                  aria-label={group.name}
                  hidden={!isOpen}
                  className="border-t-2"
                  style={{ borderColor: appearance.ink }}
                >
                  {searchable && (
                    <div className="flex items-center gap-2 border-b-2 p-2" style={{ borderColor: appearance.border }}>
                      <Search className="h-4 w-4 shrink-0" aria-hidden="true" style={{ color: appearance.muted }} />
                      <input
                        id={`${panelId}-search`}
                        type="text"
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder={`Cerca in ${group.name}`}
                        aria-label={`Cerca in ${group.name}`}
                        className="h-11 min-w-0 flex-1 border-2 px-3 text-xs font-bold uppercase outline-none placeholder:opacity-60 focus-visible:ring-2 focus-visible:ring-[#0b0b0c]"
                        style={{
                          backgroundColor: appearance.pageBg,
                          borderColor: appearance.ink,
                          color: appearance.ink,
                        }}
                      />
                    </div>
                  )}
                  {visibleOptions.length === 0 ? (
                    <p
                      className="px-3 py-4 text-center text-[11px] font-black uppercase tracking-[0.1em]"
                      style={{ color: appearance.muted }}
                    >
                      Nessun risultato
                    </p>
                  ) : (
                    visibleOptions.map((option, index) => {
                      const active = selected.includes(option.id);
                      // Multiplier options (MAXI) scale the item price: the shared
                      // badge renders them as "×2" instead of a fixed euro delta.
                      const badge = modifierOptionPriceBadge(option);
                      const priceLabel =
                        badge ?? (option.priceDelta > 0 ? `+${formatPrice(option.priceDelta)}` : 'Incluso');
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role={multi ? 'checkbox' : 'radio'}
                          aria-checked={active}
                          onClick={() => toggle(group, option.id)}
                          className="flex min-h-[48px] w-full items-center gap-3 border-b-2 px-3 py-2 text-left text-xs font-black uppercase tracking-wide transition-transform last:border-b-0 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                          style={{
                            backgroundColor: active ? appearance.accent : appearance.pageBg,
                            color: active ? appearance.accentForeground : appearance.ink,
                            borderColor: index === visibleOptions.length - 1 ? appearance.ink : appearance.border,
                          }}
                        >
                          <span className="min-w-0 flex-1 truncate">{option.name}</span>
                          <span
                            className="shrink-0 text-[11px] tabular-nums"
                            style={{ color: active ? appearance.accentForeground : appearance.muted }}
                          >
                            {priceLabel}
                          </span>
                          <span
                            aria-hidden="true"
                            className="flex h-6 w-6 shrink-0 items-center justify-center border-2"
                            style={{ borderColor: active ? appearance.accentForeground : appearance.ink }}
                          >
                            {active && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}

          {removable.length > 0 && (
            <section className="border-2" style={{ borderColor: appearance.ink }}>
              <div className="flex items-stretch">
                <button
                  type="button"
                  aria-expanded={openSection === 'removals'}
                  aria-controls={sectionPanelId('removals')}
                  onClick={() => toggleSection('removals')}
                  className="flex min-h-[56px] min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                  style={{ backgroundColor: appearance.surface, color: appearance.ink }}
                >
                  <span className="min-w-0 flex-1 truncate text-[12px] font-black uppercase tracking-[0.12em]">
                    Togli ingredienti
                  </span>
                  {removed.length > 0 && (
                    <span
                      className="flex h-6 min-w-6 shrink-0 items-center justify-center border-2 px-1 text-[10px] font-black tabular-nums"
                      style={{ backgroundColor: appearance.accent, borderColor: appearance.ink }}
                    >
                      {removed.length}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${openSection === 'removals' ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {removed.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRemoved([])}
                    aria-label="Ripristina ingredienti"
                    className="flex min-h-[56px] min-w-[76px] items-center justify-center gap-1 border-l-2 px-2 text-[10px] font-black uppercase tracking-[0.1em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                    style={{ borderColor: appearance.ink, color: appearance.muted, backgroundColor: appearance.surface }}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Ripristina
                  </button>
                )}
              </div>
              <div
                id={sectionPanelId('removals')}
                role="group"
                aria-label="Togli ingredienti"
                hidden={openSection !== 'removals'}
                className="border-t-2"
                style={{ borderColor: appearance.ink }}
              >
                <p className="px-3 pt-2 text-[10px] font-bold" style={{ color: appearance.muted }}>
                  Tocca un ingrediente per farlo togliere in cucina.
                </p>
                {removable.map((component, index) => {
                  const isRemoved = removed.includes(component.id);
                  return (
                    <button
                      key={component.id}
                      type="button"
                      role="checkbox"
                      aria-checked={isRemoved}
                      aria-label={`${component.name}: ${isRemoved ? 'rimetti' : 'rimuovi'}`}
                      onClick={() => toggleRemoved(component.id)}
                      className="flex min-h-[48px] w-full items-center gap-3 border-b-2 px-3 py-2 text-left text-xs font-black uppercase tracking-wide transition-transform last:border-b-0 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                      style={{
                        backgroundColor: isRemoved ? appearance.accent : appearance.pageBg,
                        color: appearance.ink,
                        borderColor: index === removable.length - 1 ? appearance.ink : appearance.border,
                      }}
                    >
                      <span
                        className="min-w-0 flex-1 truncate"
                        style={{ textDecorationLine: isRemoved ? 'line-through' : 'none' }}
                      >
                        {component.name}
                      </span>
                      <span className="shrink-0 text-[10px] tracking-[0.12em]">{isRemoved ? 'Rimetti' : 'Rimuovi'}</span>
                      <span
                        aria-hidden="true"
                        className="flex h-6 w-6 shrink-0 items-center justify-center border-2"
                        style={{ borderColor: appearance.ink }}
                      >
                        {isRemoved && <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="border-2" style={{ borderColor: appearance.ink }}>
            <button
              type="button"
              aria-expanded={openSection === 'notes'}
              aria-controls={sectionPanelId('notes')}
              onClick={() => toggleSection('notes')}
              className="flex min-h-[56px] w-full items-center gap-2 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
              style={{ backgroundColor: appearance.surface, color: appearance.ink }}
            >
              <span className="min-w-0 flex-1 truncate text-[12px] font-black uppercase tracking-[0.12em]">
                Nota per questo piatto
              </span>
              {lineNote.length > 0 && (
                <span className="shrink-0 text-[10px] font-black tabular-nums" style={{ color: appearance.muted }}>
                  {lineNote.length}/200
                </span>
              )}
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${openSection === 'notes' ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            <div
              id={sectionPanelId('notes')}
              hidden={openSection !== 'notes'}
              className="border-t-2 p-3"
              style={{ borderColor: appearance.ink }}
            >
              <label htmlFor="franks-modifier-note" className="sr-only">
                Nota per questo piatto
              </label>
              <textarea
                id="franks-modifier-note"
                value={lineNote}
                onChange={(event) => setLineNote(event.target.value)}
                maxLength={200}
                rows={2}
                placeholder="Es. ben cotta, senza sale…"
                className="w-full resize-none border-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#0b0b0c]"
                style={{
                  backgroundColor: appearance.pageBg,
                  borderColor: appearance.ink,
                  color: appearance.ink,
                }}
              />
            </div>
          </section>
        </div>

        {/* Always visible: quantity, live total and the add button. */}
        <div
          className="shrink-0 border-t-2 px-3 pt-3 sm:px-4"
          style={{
            borderColor: appearance.ink,
            backgroundColor: appearance.pageBg,
            paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))',
          }}
        >
          {missingRequired && (
            <p className="mb-2 text-[11px] font-bold text-rose-700">Seleziona le opzioni obbligatorie.</p>
          )}
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex items-center border-2" style={{ borderColor: appearance.ink }}>
              <button
                type="button"
                aria-label="Riduci quantità"
                disabled={quantity <= 1}
                onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                className="flex h-11 w-11 items-center justify-center border-r-2 text-lg font-black leading-none transition-transform active:translate-y-[1px] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                style={{ borderColor: appearance.ink, backgroundColor: appearance.surface }}
              >
                −
              </button>
              <span
                aria-live="polite"
                aria-label="Quantità selezionata"
                className="flex h-11 w-12 items-center justify-center text-sm font-black tabular-nums"
              >
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Aumenta quantità"
                disabled={quantity >= 99}
                onClick={() => setQuantity((current) => Math.min(99, current + 1))}
                className="flex h-11 w-11 items-center justify-center border-l-2 text-lg font-black leading-none transition-transform active:translate-y-[1px] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
                style={{ borderColor: appearance.ink, backgroundColor: appearance.surface }}
              >
                +
              </button>
            </div>
            <div className="text-right">
              <span
                className="block text-[10px] font-black uppercase tracking-[0.12em]"
                style={{ color: appearance.muted }}
              >
                Totale
              </span>
              <span className="block text-lg font-black tabular-nums" style={{ color: appearance.ink }}>
                {formatPrice((item.price + delta) * quantity)}
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={missingRequired}
            onClick={() => {
              const selectedModifiers = Object.entries(selections).flatMap(([groupId, optionIds]) =>
                optionIds.map((optionId) => ({ groupId, optionId })),
              );
              onConfirm({
                selectedModifiers,
                modifierPriceDelta: delta,
                ingredientOverrides: removed.map((ingredientId) => ({ ingredientId, action: 'remove' as const })),
                notes: lineNote.trim() || undefined,
                quantity,
              });
            }}
            className="min-h-[52px] w-full border-2 px-6 text-xs font-black uppercase tracking-[0.16em] shadow-[4px_4px_0_#fbda1b] transition-transform active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0b0b0c]"
            style={{
              backgroundColor: appearance.accent,
              color: appearance.accentForeground,
              borderColor: appearance.ink,
            }}
          >
            Aggiungi · {formatPrice((item.price + delta) * quantity)}
          </button>
        </div>
      </div>
    </div>
  );
}
