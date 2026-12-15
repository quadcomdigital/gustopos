import { useEffect, useMemo, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import type { MenuItemAdmin, MenuSectionId, PublicMenuTenantEditable } from '@gustopos/shared';
import { Check, Eye, EyeOff, Flame, Star } from 'lucide-react';
import {
  fetchMenuItemsAdmin,
  fetchPublicMenuConfig,
  updatePublicMenuConfig,
} from '../shared/api/client';

type MenuContent = NonNullable<PublicMenuTenantEditable['content']>;
type MenuMedia = NonNullable<PublicMenuTenantEditable['itemMedia']>;
type MediaEntry = MenuMedia[string];
type ContentTextKey =
  | 'tagline'
  | 'footerNote'
  | 'ctaLabel'
  | 'heroKicker'
  | 'heroTitle'
  | 'heroSubtitle'
  | 'heroBadge'
  | 'menuTitle'
  | 'menuSubtitle'
  | 'promoKicker'
  | 'promoTitle'
  | 'promoPrice'
  | 'promoNote'
  | 'hoursNote'
  | 'address'
  | 'phone'
  | 'email'
  | 'mapsUrl'
  | 'instagramUrl'
  | 'facebookUrl'
  | 'allergenNote';

const PRESET_OPTIONS: Array<{ value: PublicMenuTenantEditable['preset']; label: string }> = [
  { value: 'minimal_elegant', label: 'Minimal elegante' },
  { value: 'rich_visual', label: 'Visual ricco' },
  { value: 'modern_bistro', label: 'Bistro moderno' },
];

const SECTION_LABELS: Record<MenuSectionId, string> = {
  hero: 'Intestazione',
  highlights: 'In evidenza',
  categories_nav: 'Navigazione categorie',
  item_grid: 'Griglia piatti',
  footer_note: 'Nota a piè di pagina',
};

const DESCRIPTION_MAX = 200;
const HOURS_MAX = 8;

/** Adds/removes an id from a toggle list, preserving the original order. */
function toggleId(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

/** Drops half-filled media rows (e.g. alt typed before a URL) before saving. */
function sanitizeMedia(map: MenuMedia): MenuMedia {
  const result: MenuMedia = {};
  for (const [id, entry] of Object.entries(map)) {
    const url = entry.url.trim();
    if (!url) continue;
    result[id] = {
      url,
      ...(entry.alt?.trim() ? { alt: entry.alt.trim() } : {}),
      ...(entry.position?.trim() ? { position: entry.position.trim() } : {}),
      ...(entry.badge?.trim() ? { badge: entry.badge.trim() } : {}),
    };
  }
  return result;
}

/** Edits one media field; clearing the URL removes the whole entry. */
function setMediaField(
  setter: Dispatch<SetStateAction<MenuMedia>>,
  id: string,
  field: keyof MediaEntry,
  value: string,
) {
  setter((current) => {
    const next = { ...current };
    if (field === 'url') {
      if (!value.trim()) delete next[id];
      else next[id] = { ...(next[id] ?? { url: '' }), url: value.trim() };
      return next;
    }
    const entry: MediaEntry = { ...(next[id] ?? { url: '' }) };
    if (field === 'alt') entry.alt = value || undefined;
    if (field === 'position') entry.position = value || undefined;
    if (field === 'badge') entry.badge = value || undefined;
    next[id] = entry;
    return next;
  });
}

function removeMedia(setter: Dispatch<SetStateAction<MenuMedia>>, id: string) {
  setter((current) => {
    const next = { ...current };
    delete next[id];
    return next;
  });
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <label className="space-y-1 text-xs font-bold uppercase tracking-wider text-text-muted">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        className="w-full min-h-[44px] px-3 rounded-lg border border-border text-sm"
      />
    </label>
  );
}

function MediaThumb({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  if (failed) return null;
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-12 w-12 rounded border border-border object-cover"
    />
  );
}

function MediaFields({
  title,
  entry,
  onChange,
  onClear,
}: {
  title: string;
  entry: MediaEntry | undefined;
  onChange: (field: keyof MediaEntry, value: string) => void;
  onClear: () => void;
}) {
  const hasMedia = Boolean(entry?.url || entry?.alt || entry?.position || entry?.badge);
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted">{title}</p>
        {hasMedia && (
          <button
            type="button"
            onClick={onClear}
            className="min-h-[44px] px-1 text-[10px] font-bold uppercase text-danger"
          >
            Rimuovi media
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <TextField
          label="URL"
          value={entry?.url ?? ''}
          onChange={(value) => onChange('url', value)}
          placeholder="https://…"
        />
        <TextField
          label="Testo alt"
          value={entry?.alt ?? ''}
          onChange={(value) => onChange('alt', value)}
          placeholder="Descrizione immagine"
        />
        <TextField
          label="Posizione"
          value={entry?.position ?? ''}
          onChange={(value) => onChange('position', value)}
          placeholder="50% 50%"
        />
        <TextField
          label="Badge"
          value={entry?.badge ?? ''}
          onChange={(value) => onChange('badge', value)}
          placeholder="Novità"
        />
      </div>
      {entry?.url && <MediaThumb url={entry.url} />}
    </div>
  );
}

/**
 * Tenant-facing editor for the public digital menu. It can only touch the
 * whitelisted subset (branding, content, sections) plus per-dish merchandising
 * (featured / sold out / hidden / short description / media); structural fields
 * are superadmin-only and are preserved server-side on save.
 */
export default function PublicMenuDesignEditor() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [draft, setDraft] = useState<PublicMenuTenantEditable>({
    preset: 'minimal_elegant',
    showIngredients: true,
    showPrices: true,
    currency: 'EUR',
    accentColor: '#0f172a',
  });
  const [content, setContent] = useState<MenuContent>({ hours: [], promoHidden: false });
  const [sections, setSections] = useState<Array<{ id: MenuSectionId; enabled: boolean; order: number }>>([]);
  const [items, setItems] = useState<MenuItemAdmin[]>([]);
  const [featuredItemIds, setFeaturedItemIds] = useState<string[]>([]);
  const [soldOutItemIds, setSoldOutItemIds] = useState<string[]>([]);
  const [hiddenItemIds, setHiddenItemIds] = useState<string[]>([]);
  const [itemDescriptions, setItemDescriptions] = useState<Record<string, string>>({});
  const [itemMedia, setItemMedia] = useState<MenuMedia>({});
  const [categoryMedia, setCategoryMedia] = useState<MenuMedia>({});
  const [categoryLabels, setCategoryLabels] = useState<Record<string, string>>({});
  const [itemQuery, setItemQuery] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchPublicMenuConfig(), fetchMenuItemsAdmin()])
      .then(([{ config }, menuItems]) => {
        setDraft({
          preset: config.preset,
          logoUrl: config.logoUrl,
          heroImageUrl: config.heroImageUrl,
          brandTagline: config.brandTagline,
          showIngredients: config.showIngredients,
          showPrices: config.showPrices,
          currency: config.currency,
          accentColor: config.accentColor,
          content: config.content,
        });
        setContent(config.content);
        setSections(config.sections);
        setFeaturedItemIds(config.featuredItemIds);
        setSoldOutItemIds(config.soldOutItemIds);
        setHiddenItemIds(config.hiddenItemIds);
        setItemDescriptions(config.itemDescriptions);
        setItemMedia(config.itemMedia);
        setCategoryMedia(config.categoryMedia);
        setCategoryLabels(config.categoryLabels);
        setItems(menuItems);
        setError('');
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Caricamento non riuscito'))
      .finally(() => setLoading(false));
  }, []);

  const save = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const config = await updatePublicMenuConfig({
        ...draft,
        sections,
        featuredItemIds,
        soldOutItemIds,
        hiddenItemIds,
        itemDescriptions,
        content,
        categoryLabels,
        itemMedia: sanitizeMedia(itemMedia),
        categoryMedia: sanitizeMedia(categoryMedia),
      });
      setDraft((current) => ({ ...current, ...config }));
      setContent(config.content);
      setSections(config.sections);
      setFeaturedItemIds(config.featuredItemIds);
      setSoldOutItemIds(config.soldOutItemIds);
      setHiddenItemIds(config.hiddenItemIds);
      setItemDescriptions(config.itemDescriptions);
      setItemMedia(config.itemMedia);
      setCategoryMedia(config.categoryMedia);
      setCategoryLabels(config.categoryLabels);
      setSuccess('Menu digitale aggiornato');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Salvataggio non riuscito');
    } finally {
      setSaving(false);
    }
  };

  const toggleSection = (id: MenuSectionId) => {
    setSections((current) =>
      current.map((section) => (section.id === id ? { ...section, enabled: !section.enabled } : section)),
    );
  };

  const setDescription = (itemId: string, value: string) => {
    setItemDescriptions((current) => {
      const next = { ...current };
      const trimmed = value.slice(0, DESCRIPTION_MAX);
      if (trimmed.length === 0) delete next[itemId];
      else next[itemId] = trimmed;
      return next;
    });
  };

  const setContentText = (key: ContentTextKey, value: string) => {
    setContent((current) => ({ ...current, [key]: value || undefined }));
  };

  const updateHour = (index: number, field: 'label' | 'value', value: string) => {
    setContent((current) => ({
      ...current,
      hours: (current.hours ?? []).map((row, position) => (position === index ? { ...row, [field]: value } : row)),
    }));
  };

  const addHour = () => {
    setContent((current) =>
      (current.hours ?? []).length >= HOURS_MAX
        ? current
        : { ...current, hours: [...(current.hours ?? []), { label: '', value: '' }] },
    );
  };

  const removeHour = (index: number) => {
    setContent((current) => ({ ...current, hours: (current.hours ?? []).filter((_, position) => position !== index) }));
  };

  /** Items grouped by category name, following the catalogue order. */
  const groupedItems = useMemo(() => {
    const query = itemQuery.trim().toLowerCase();
    const visible = query
      ? items.filter((item) => item.name.toLowerCase().includes(query) || item.category.toLowerCase().includes(query))
      : items;
    const buckets = new Map<string, MenuItemAdmin[]>();
    for (const item of visible) {
      const bucket = buckets.get(item.category);
      if (bucket) bucket.push(item);
      else buckets.set(item.category, [item]);
    }
    return [...buckets.entries()];
  }, [items, itemQuery]);

  /** One row per category, keyed by categoryId when present. */
  const categoryOptions = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const item of items) {
      const key = item.categoryId?.trim() || item.category.trim();
      if (key && !byKey.has(key)) byKey.set(key, item.category);
    }
    return [...byKey.entries()].map(([id, name]) => ({ id, name }));
  }, [items]);

  if (loading) {
    return <p className="text-sm text-text-muted">Caricamento design menu…</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-bold text-primary uppercase tracking-tight">Menu digitale</h3>
        <p className="text-text-muted text-sm">Personalizza l'aspetto e i contenuti del menu pubblico (asporto).</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="space-y-1 text-xs font-bold uppercase tracking-wider text-text-muted">
          Tema
          <select
            value={draft.preset}
            onChange={(event) => setDraft((current) => ({ ...current, preset: event.target.value as PublicMenuTenantEditable['preset'] }))}
            className="w-full min-h-[44px] px-3 rounded-lg border border-border text-sm font-medium text-secondary"
          >
            {PRESET_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-bold uppercase tracking-wider text-text-muted">
          Colore accento
          <input
            type="color"
            value={draft.accentColor ?? '#0f172a'}
            onChange={(event) => setDraft((current) => ({ ...current, accentColor: event.target.value }))}
            className="w-full min-h-[44px] px-1 rounded-lg border border-border"
          />
        </label>

        <label className="space-y-1 text-xs font-bold uppercase tracking-wider text-text-muted">
          Tagline
          <input
            value={draft.brandTagline ?? ''}
            onChange={(event) => setDraft((current) => ({ ...current, brandTagline: event.target.value }))}
            placeholder="Cucina contemporanea di stagione"
            className="w-full min-h-[44px] px-3 rounded-lg border border-border text-sm"
          />
        </label>

        <label className="space-y-1 text-xs font-bold uppercase tracking-wider text-text-muted">
          Valuta
          <input
            value={draft.currency ?? 'EUR'}
            onChange={(event) => setDraft((current) => ({ ...current, currency: event.target.value }))}
            className="w-full min-h-[44px] px-3 rounded-lg border border-border text-sm"
          />
        </label>

        <label className="space-y-1 text-xs font-bold uppercase tracking-wider text-text-muted">
          URL logo
          <input
            value={draft.logoUrl ?? ''}
            onChange={(event) => setDraft((current) => ({ ...current, logoUrl: event.target.value || undefined }))}
            placeholder="https://…"
            className="w-full min-h-[44px] px-3 rounded-lg border border-border text-sm"
          />
        </label>

        <label className="space-y-1 text-xs font-bold uppercase tracking-wider text-text-muted">
          URL immagine hero
          <input
            value={draft.heroImageUrl ?? ''}
            onChange={(event) => setDraft((current) => ({ ...current, heroImageUrl: event.target.value || undefined }))}
            placeholder="https://…"
            className="w-full min-h-[44px] px-3 rounded-lg border border-border text-sm"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-secondary">
          <input
            type="checkbox"
            checked={draft.showPrices ?? true}
            onChange={(event) => setDraft((current) => ({ ...current, showPrices: event.target.checked }))}
            className="h-5 w-5 rounded border-border"
          />
          Mostra prezzi
        </label>
        <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-secondary">
          <input
            type="checkbox"
            checked={draft.showIngredients ?? true}
            onChange={(event) => setDraft((current) => ({ ...current, showIngredients: event.target.checked }))}
            className="h-5 w-5 rounded border-border"
          />
          Mostra ingredienti
        </label>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-text-muted">Sezioni</p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => toggleSection(section.id)}
              aria-pressed={section.enabled}
              className={`min-h-[44px] rounded-lg border px-3 text-xs font-bold text-left transition-colors ${
                section.enabled ? 'border-accent bg-accent/10 text-accent' : 'border-border text-text-muted'
              }`}
            >
              {SECTION_LABELS[section.id]}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-text-muted">Nomi categorie</p>
        <p className="text-xs text-text-muted">Solo presentazione: il nome nel POS resta invariato.</p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {categoryOptions.map((category) => (
            <TextField
              key={category.id}
              label={category.name}
              value={categoryLabels[category.id] ?? ''}
              onChange={(value) =>
                setCategoryLabels((current) => {
                  const next = { ...current };
                  if (value.trim()) next[category.id] = value;
                  else delete next[category.id];
                  return next;
                })
              }
              placeholder={category.name}
              maxLength={40}
            />
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider text-text-muted">Testi</p>
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Intestazione (hero)</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TextField label="Soprattitolo" value={content.heroKicker ?? ''} onChange={(value) => setContentText('heroKicker', value)} maxLength={80} />
            <TextField label="Titolo" value={content.heroTitle ?? ''} onChange={(value) => setContentText('heroTitle', value)} maxLength={120} />
            <TextField label="Sottotitolo" value={content.heroSubtitle ?? ''} onChange={(value) => setContentText('heroSubtitle', value)} maxLength={240} />
            <TextField label="Badge" value={content.heroBadge ?? ''} onChange={(value) => setContentText('heroBadge', value)} maxLength={60} />
            <TextField label="Etichetta pulsante" value={content.ctaLabel ?? ''} onChange={(value) => setContentText('ctaLabel', value)} maxLength={40} />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Titoli menu</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TextField label="Titolo menu" value={content.menuTitle ?? ''} onChange={(value) => setContentText('menuTitle', value)} maxLength={80} />
            <TextField label="Sottotitolo menu" value={content.menuSubtitle ?? ''} onChange={(value) => setContentText('menuSubtitle', value)} maxLength={180} />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Promozione</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TextField label="Soprattitolo promo" value={content.promoKicker ?? ''} onChange={(value) => setContentText('promoKicker', value)} maxLength={80} />
            <TextField label="Titolo promo" value={content.promoTitle ?? ''} onChange={(value) => setContentText('promoTitle', value)} maxLength={120} />
            <TextField label="Prezzo promo" value={content.promoPrice ?? ''} onChange={(value) => setContentText('promoPrice', value)} maxLength={24} />
            <TextField label="Nota promo" value={content.promoNote ?? ''} onChange={(value) => setContentText('promoNote', value)} maxLength={160} />
          </div>
          <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold text-secondary">
            <input
              type="checkbox"
              checked={content.promoHidden}
              onChange={(event) => setContent((current) => ({ ...current, promoHidden: event.target.checked }))}
              className="h-5 w-5 rounded border-border"
            />
            Nascondi promozione
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Piè di pagina</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TextField label="Tagline" value={content.tagline ?? ''} onChange={(value) => setContentText('tagline', value)} maxLength={160} />
            <TextField label="Nota a piè di pagina" value={content.footerNote ?? ''} onChange={(value) => setContentText('footerNote', value)} maxLength={240} />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Contatti</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TextField label="Indirizzo" value={content.address ?? ''} onChange={(value) => setContentText('address', value)} maxLength={160} />
            <TextField label="Telefono" value={content.phone ?? ''} onChange={(value) => setContentText('phone', value)} placeholder="+39 …" maxLength={40} />
            <TextField label="Email" value={content.email ?? ''} onChange={(value) => setContentText('email', value)} placeholder="ciao@…" maxLength={120} />
            <TextField label="Link mappa" value={content.mapsUrl ?? ''} onChange={(value) => setContentText('mapsUrl', value)} placeholder="https://maps.google.com/…" maxLength={2048} />
            <TextField label="Instagram" value={content.instagramUrl ?? ''} onChange={(value) => setContentText('instagramUrl', value)} placeholder="https://instagram.com/…" maxLength={2048} />
            <TextField label="Facebook" value={content.facebookUrl ?? ''} onChange={(value) => setContentText('facebookUrl', value)} placeholder="https://facebook.com/…" maxLength={2048} />
            <TextField label="Nota allergeni" value={content.allergenNote ?? ''} onChange={(value) => setContentText('allergenNote', value)} maxLength={200} />
            <TextField label="Nota orari" value={content.hoursNote ?? ''} onChange={(value) => setContentText('hoursNote', value)} placeholder="Aperti tutti i giorni tranne…" maxLength={120} />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Orari di apertura</p>
            <button
              type="button"
              onClick={addHour}
              disabled={(content.hours ?? []).length >= HOURS_MAX}
              className="min-h-[44px] px-3 rounded-lg border border-border text-xs font-bold text-secondary disabled:opacity-50"
            >
              + Aggiungi orario
            </button>
          </div>
          <div className="max-h-[16rem] space-y-2 overflow-y-auto rounded-lg border border-border p-3">
            {(content.hours ?? []).length === 0 && (
              <p className="py-2 text-center text-xs text-text-muted">Nessun orario configurato.</p>
            )}
            {(content.hours ?? []).map((row, index) => (
              <div key={index} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                <TextField
                  label="Giorno"
                  value={row.label}
                  onChange={(value) => updateHour(index, 'label', value)}
                  maxLength={40}
                />
                <TextField
                  label="Orario"
                  value={row.value}
                  onChange={(value) => updateHour(index, 'value', value)}
                  maxLength={40}
                />
                <button
                  type="button"
                  onClick={() => removeHour(index)}
                  aria-label="Rimuovi orario"
                  className="min-h-[44px] px-3 rounded-lg border border-border text-xs font-bold text-danger"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-text-muted">Piatti</p>
          <p className="text-[11px] text-text-muted">
            {featuredItemIds.length} in evidenza · {soldOutItemIds.length} esauriti · {hiddenItemIds.length} nascosti
          </p>
        </div>

        <input
          type="search"
          value={itemQuery}
          onChange={(event) => setItemQuery(event.target.value)}
          placeholder="Cerca un piatto…"
          className="w-full min-h-[44px] px-3 rounded-lg border border-border text-sm"
        />

        <div className="max-h-[26rem] space-y-4 overflow-y-auto rounded-lg border border-border p-3">
          {groupedItems.length === 0 && (
            <p className="py-6 text-center text-sm text-text-muted">Nessun piatto trovato.</p>
          )}
          {groupedItems.map(([category, categoryItems]) => (
            <div key={category} className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">{category}</p>
              {categoryItems.map((item) => {
                const featured = featuredItemIds.includes(item.id);
                const soldOut = soldOutItemIds.includes(item.id);
                const hidden = hiddenItemIds.includes(item.id);
                return (
                  <div key={item.id} className={`rounded-lg border border-border p-3 ${item.isActive ? '' : 'opacity-60'}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-secondary">
                        {item.name}
                        {!item.isActive && <span className="ml-2 text-[10px] font-bold uppercase text-text-muted">non attivo</span>}
                      </span>
                      <ToggleChip
                        active={featured}
                        onClick={() => setFeaturedItemIds((current) => toggleId(current, item.id))}
                        icon={<Star size={13} />}
                        label="In evidenza"
                      />
                      <ToggleChip
                        active={soldOut}
                        onClick={() => setSoldOutItemIds((current) => toggleId(current, item.id))}
                        icon={<Flame size={13} />}
                        label="Esaurito"
                      />
                      <ToggleChip
                        active={hidden}
                        onClick={() => setHiddenItemIds((current) => toggleId(current, item.id))}
                        icon={hidden ? <EyeOff size={13} /> : <Eye size={13} />}
                        label="Nascosto"
                      />
                    </div>
                    <input
                      value={itemDescriptions[item.id] ?? ''}
                      onChange={(event) => setDescription(item.id, event.target.value)}
                      maxLength={DESCRIPTION_MAX}
                      placeholder="Descrizione breve (opzionale)"
                      className="mt-2 w-full min-h-[40px] px-3 rounded-lg border border-border text-sm"
                    />
                    <MediaFields
                      title="Media piatto"
                      entry={itemMedia[item.id]}
                      onChange={(field, value) => setMediaField(setItemMedia, item.id, field, value)}
                      onClear={() => removeMedia(setItemMedia, item.id)}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-text-muted">Media categorie</p>
        <div className="max-h-[26rem] space-y-2 overflow-y-auto rounded-lg border border-border p-3">
          {categoryOptions.length === 0 && (
            <p className="py-2 text-center text-xs text-text-muted">Nessuna categoria disponibile.</p>
          )}
          {categoryOptions.map(({ id, name }) => (
            <div key={id} className="rounded-lg border border-border p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-text-muted">{name}</p>
              <MediaFields
                title={`Media categoria: ${name}`}
                entry={categoryMedia[id]}
                onChange={(field, value) => setMediaField(setCategoryMedia, id, field, value)}
                onClear={() => removeMedia(setCategoryMedia, id)}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={() => void save()}
          disabled={saving}
          className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-lg bg-accent text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50"
        >
          <Check size={15} />
          {saving ? 'Salvataggio…' : 'Salva menu'}
        </button>
        {success && <span className="text-xs font-semibold text-success">{success}</span>}
        {error && <span className="text-xs font-semibold text-danger">{error}</span>}
      </div>
    </div>
  );
}

function ToggleChip({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-bold transition-colors ${
        active ? 'border-accent bg-accent/10 text-accent' : 'border-border text-text-muted'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
