import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Facebook,
  Instagram,
  Mail,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  UsersRound,
} from 'lucide-react';
import type { MenuShellActions, MenuShellData } from '../../../types';
import { FRANKS_LOGO_URL } from '../brand';
import { FRANKS_ASSETS } from '../media';
import { useScrolled } from '../useScrolled';

/** Smooth-scroll helper shared by every in-page CTA in the scaffold. */
function jumpToMenu() {
  document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
}

const HERO_FALLBACK = 'SMASHED HARD.\nSERVED HOT.';

/**
 * Sticky ink band. The wordmark is white, so it only reads on a dark surface:
 * this is the one constant in the chrome while the body of the menu goes light.
 */
export function FranksHeader({
  data,
  actions,
}: {
  data: MenuShellData;
  actions: MenuShellActions;
}) {
  const { appearance, menu } = data;
  const content = data.config.content ?? {};
  const logo = appearance.logoUrl ?? FRANKS_LOGO_URL;
  const microcopy = 'Meet for Smash';
  const hasPromo = !content.promoHidden && Boolean(content.promoTitle || content.promoPrice);

  return (
    <header className="franks-header sticky top-0 z-40 border-b-[3px] border-black bg-[#0b0b0a]/95 text-white backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#menu" className="relative block h-12 w-[156px] flex-none" aria-label={`${menu.tenant.name} — torna al menu`}>
          <img
            src={logo}
            alt={menu.tenant.name}
            className="absolute inset-0 h-12 w-auto object-contain object-left"
          />
          <span
            className="absolute bottom-[3px] right-0 max-w-[100px] truncate text-[7px] font-black uppercase leading-none tracking-[0.05em]"
            style={{ color: 'var(--brand-accent)' }}
          >
            {microcopy}
          </span>
        </a>

        <nav className="hidden items-center gap-8 text-sm font-bold md:flex" aria-label="Navigazione principale">
          <a href="#menu" className="franks-nav-link">Menu</a>
          {hasPromo && <a href="#story" className="franks-nav-link">La nostra storia</a>}
          <a href="#contatti" className="franks-nav-link">Contatti</a>
        </nav>

        {actions.takeawayEnabled && (
          <button
            type="button"
            onClick={actions.openCart}
            className="fr-press relative grid h-11 w-11 flex-none place-items-center border-2 border-white transition-transform active:translate-x-[3px] active:translate-y-[3px]"
            style={{
              backgroundColor: appearance.accent,
              color: appearance.ink,
              boxShadow: `3px 3px 0 ${appearance.accent}`,
            }}
            aria-label={`Apri carrello, ${actions.cartCount} ${actions.cartCount === 1 ? 'articolo' : 'articoli'}`}
          >
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            {actions.cartCount > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border border-black bg-white px-1 text-[10px] font-extrabold tabular-nums text-black">
                {actions.cartCount}
              </span>
            )}
          </button>
        )}
      </div>
    </header>
  );
}

/**
 * Editorial split hero: type on the left, grill on the right, one hard shadow.
 * All copy is tenant-editable; fallbacks keep the designed voice intact.
 */
export function FranksHero({ data }: { data: MenuShellData }) {
  const { appearance } = data;
  const content = data.config.content ?? {};
  const hero = appearance.heroImageUrl ?? FRANKS_ASSETS.hero;
  const kicker = content.heroKicker ?? 'Franks · Meet for Smash';
  const title = content.heroTitle ?? HERO_FALLBACK;
  const subtitle =
    content.heroSubtitle ??
    'Crosta croccante, formaggio filante, salsa della casa. Preparati al momento, pronti quando sei tu.';

  return (
    <section className="mx-auto max-w-7xl px-3 pt-3 sm:px-6 sm:pt-6" aria-label="Franks">
      <div className="franks-hero relative min-h-[520px] overflow-hidden border-[3px] border-black bg-[var(--brand-ink)] text-white sm:min-h-[550px]">
        <img
          src={hero}
          alt=""
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-85 sm:left-[42%] sm:w-[58%] sm:opacity-100"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent sm:bg-gradient-to-r sm:from-[#181713] sm:via-[#181713]/95 sm:to-transparent"
          aria-hidden="true"
        />

        {content.heroBadge && (
          <div
            className="franks-industrial-label absolute right-0 top-5 border-y-2 border-l-2 border-black px-5 py-3 text-right sm:right-8 sm:top-8 sm:border-2"
            style={{ backgroundColor: appearance.accent, color: appearance.ink }}
          >
            <span className="block text-[9px] font-black uppercase tracking-[0.18em]">Frank’s pick</span>
            <span className="display block text-2xl leading-none">{content.heroBadge}</span>
          </div>
        )}

        <div className="relative flex min-h-[520px] max-w-xl flex-col justify-end p-6 sm:min-h-[550px] sm:justify-center sm:p-12 lg:p-16">
          <p
            className="mb-3 w-fit border-b-2 pb-1 text-xs font-black uppercase tracking-[0.18em] text-white"
            style={{ borderColor: appearance.accent }}
          >
            {kicker}
          </p>
          <h1 className="franks-title display max-w-lg whitespace-pre-line text-[clamp(3.4rem,12vw,7rem)] tracking-[-0.045em]">
            {title}
          </h1>
          <p className="mt-5 max-w-sm text-sm leading-6 text-white/75 sm:text-base">{subtitle}</p>

          <button
            type="button"
            onClick={jumpToMenu}
            className="franks-industrial-button mt-6 flex w-fit items-center gap-3 border-2 px-5 py-3 text-sm font-black uppercase tracking-wide transition-colors hover:bg-white"
            style={{
              backgroundColor: appearance.accent,
              borderColor: appearance.accent,
              color: appearance.ink,
            }}
          >
            {content.ctaLabel ?? 'Ordina ora'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

const TICKER_WORDS = ['SMASHED THIN', 'LACED EDGES', 'STACKED HIGH', 'NO SHORTCUTS'];

/** Decorative marquee. Two identical halves make the -50% loop seamless. */
export function FranksTicker() {
  return (
    <div
      className="franks-ticker mt-5 overflow-hidden border-y-[3px] border-black bg-[var(--brand-ink)] py-2.5 text-white"
      aria-hidden="true"
    >
      <div className="franks-ticker-track display text-xl tracking-wide">
        {[0, 1].map((half) => (
          <div key={half} className="franks-ticker-half">
            {TICKER_WORDS.map((word) => (
              <span key={word} className="franks-ticker-word">
                {word}
                <i className="franks-ticker-slash">///</i>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Menu heading plus the sticky search/filter bar. The heading is part of the
 * `menu` anchor so CTA buttons land above the category chips, not behind them.
 */
export function FranksNav({
  data,
  actions,
}: {
  data: MenuShellData;
  actions: MenuShellActions;
}) {
  const { categories, activeCategory, appearance } = data;
  const content = data.config.content ?? {};
  const scrolled = useScrolled();

  return (
    <section id="menu" className="mx-auto max-w-7xl scroll-mt-16 pt-16 sm:pt-20">
      <div className="flex items-end justify-between gap-4 px-4 sm:px-6">
        <div className="min-w-0">
          <p className="mb-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-black/60">
            Frank’s online menu
          </p>
          <h2 className="franks-heading display text-5xl text-[var(--brand-ink)] sm:text-6xl">
            {content.menuTitle ?? 'THE SMASH LIST'}
          </h2>
        </div>
        {content.menuSubtitle && (
          <p className="hidden max-w-xs pb-1 text-right text-sm leading-5 text-black/50 md:block">
            {content.menuSubtitle}
          </p>
        )}
      </div>

      <div
        className="sticky top-16 z-30 mt-5 border-y-[3px] border-black bg-[#f4f1e7]/95 backdrop-blur-xl"
        style={{ boxShadow: scrolled ? '0 10px 30px -24px rgba(17,17,15,0.65)' : 'none' }}
      >
        <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
          <label className="relative block w-full max-w-sm">
            <span className="sr-only">Cerca piatti, ingredienti…</span>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: appearance.muted }}
              aria-hidden="true"
            />
            <input
              type="search"
              name="q"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              placeholder="Cerca piatti, ingredienti…"
              value={data.searchQuery}
              onChange={(event) => actions.onSearch(event.target.value)}
              className="franks-search min-h-[42px] w-full border-2 border-black bg-white pl-10 pr-3 text-sm font-bold outline-none"
            />
          </label>
        </div>

        <nav className="franks-no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 sm:px-6" aria-label="Categorie">
          {[{ id: 'all', name: 'Tutti' }, ...categories].map((category) => {
            const active = activeCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => actions.onSelectCategory(category.id)}
                aria-pressed={active}
                className={`franks-cat flex-none border-2 border-black px-5 py-2.5 text-sm font-black uppercase tracking-wide transition-colors ${
                  active ? 'franks-cat-active bg-black text-white' : 'bg-white hover:bg-[#f2f0e8]'
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </nav>
      </div>
    </section>
  );
}

/**
 * Optional editorial promo. Hidden by default: nothing is invented when the
 * tenant has not supplied a title or a price.
 */
export function FranksPromo({ data }: { data: MenuShellData }) {
  const content = data.config.content ?? {};
  if (content.promoHidden || (!content.promoTitle && !content.promoPrice)) return null;

  const { appearance } = data;
  return (
    <section id="story" className="mx-auto mt-20 max-w-7xl scroll-mt-16 px-4 sm:px-6">
      <div className="franks-promo relative overflow-hidden border-[3px] border-black bg-[var(--brand-ink)] px-6 py-9 text-white sm:flex sm:items-center sm:justify-between sm:px-10 sm:py-11">
        <div className="relative">
          {content.promoKicker && (
            <p
              className="text-[11px] font-extrabold uppercase tracking-[0.18em]"
              style={{ color: appearance.accent }}
            >
              {content.promoKicker}
            </p>
          )}
          {content.promoTitle && (
            <h2 className="display mt-1 max-w-xl text-4xl leading-[0.95] sm:text-6xl">
              {content.promoTitle}
            </h2>
          )}
        </div>
        <div className="relative mt-6 flex items-center justify-between gap-5 sm:mt-0 sm:flex-col sm:items-end">
          {content.promoPrice && (
            <span
              className="display border-b-4 px-2 py-1 text-5xl"
              style={{ borderColor: appearance.accent }}
            >
              {content.promoPrice}
            </span>
          )}
          {content.promoNote && <p className="max-w-xs text-sm text-white/65">{content.promoNote}</p>}
          <button
            type="button"
            onClick={jumpToMenu}
            className="franks-industrial-button flex items-center gap-2 border-2 px-5 py-3 text-sm font-black uppercase tracking-wide transition-colors hover:bg-white"
            style={{
              backgroundColor: appearance.accent,
              borderColor: appearance.accent,
              color: appearance.ink,
            }}
          >
            {content.ctaLabel ?? 'Ordina ora'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}

/**
 * Ink footer: identity, contact, hours, service/legal. Every block is
 * data-driven and disappears when the tenant has not supplied it, so the footer
 * never shows invented addresses, phone numbers or opening hours.
 */
export function FranksFooter({
  data,
  actions,
}: {
  data: MenuShellData;
  actions: MenuShellActions;
}) {
  const { appearance, menu } = data;
  const content = data.config.content ?? {};
  const hours = content.hours ?? [];
  const hoursNote = content.hoursNote?.trim();
  const logo = appearance.logoUrl ?? FRANKS_LOGO_URL;
  const hasPromo = !content.promoHidden && Boolean(content.promoTitle || content.promoPrice);
  const hasHours = hours.length > 0 || Boolean(hoursNote);
  const hasContact = Boolean(
    content.address ||
      content.phone ||
      content.email ||
      content.mapsUrl ||
      content.instagramUrl ||
      content.facebookUrl,
  );
  const columns = hasContact && hasHours
    ? 'md:grid-cols-[1.35fr_1fr_1fr]'
    : hasContact || hasHours
      ? 'md:grid-cols-[1.4fr_1fr]'
      : 'md:grid-cols-1';

  return (
    <footer
      id="footer"
      className="mt-20 scroll-mt-16 border-t-[3px] border-black bg-[var(--brand-ink)] text-white"
    >
      <div className={`mx-auto grid max-w-7xl gap-6 px-5 py-8 sm:px-6 md:gap-10 md:py-14 ${columns}`}>
        <div className="max-w-md">
          <div className="relative h-14 w-[184px] sm:h-16 sm:w-[210px]">
            <img
              src={logo}
              alt={menu.tenant.name}
              className="absolute inset-0 h-14 w-auto object-contain object-left sm:h-16"
            />
            <span
              className="absolute bottom-[4px] right-0 text-[9px] font-black uppercase leading-none tracking-[0.06em]"
              style={{ color: 'var(--brand-accent)' }}
            >
              Meet for Smash
            </span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-6 text-white/65">
            {content.footerNote ??
              'Carne fresca, crosta croccante, tutto preparato al momento. Semplice, come deve essere.'}
          </p>
          <nav className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-bold" aria-label="Navigazione footer">
            <a href="#menu" className="franks-footer-link">Menu</a>
            {hasPromo && <a href="#story" className="franks-footer-link">La nostra storia</a>}
            {hasContact && <a href="#contatti" className="franks-footer-link">Contatti</a>}
          </nav>
        </div>

        {hasContact && (
          <div id="contatti" className="scroll-mt-24">
            <p className="franks-footer-label flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Contatti
            </p>
            <ul className="mt-4 space-y-2.5 text-sm leading-5 text-white/65">
              {content.address && (
                <li>
                  {content.mapsUrl ? (
                    <a
                      href={content.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex items-start gap-2.5 transition-colors hover:text-white"
                    >
                      <MapPin className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
                      <span>{content.address}</span>
                      <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 flex-none opacity-40 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="flex items-start gap-2.5">
                      <MapPin className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
                      {content.address}
                    </span>
                  )}
                </li>
              )}
              {content.phone && (
                <li>
                  <a
                    href={`tel:${content.phone.replace(/[^\d+]/g, '')}`}
                    className="flex items-center gap-2.5 transition-colors hover:text-white"
                  >
                    <Phone className="h-4 w-4 flex-none" aria-hidden="true" />
                    {content.phone}
                  </a>
                </li>
              )}
              {content.email && (
                <li>
                  <a
                    href={`mailto:${content.email}`}
                    className="flex items-center gap-2.5 transition-colors hover:text-white"
                  >
                    <Mail className="h-4 w-4 flex-none" aria-hidden="true" />
                    {content.email}
                  </a>
                </li>
              )}
            </ul>

            <div className="mt-4 flex items-center gap-2">
              {content.instagramUrl && (
                <a
                  href={content.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram di Franks"
                  className="grid h-11 w-11 place-items-center border border-white/20 text-white/75 transition-colors hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)]"
                >
                  <Instagram className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              {content.facebookUrl && (
                <a
                  href={content.facebookUrl}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook di Franks"
                  className="grid h-11 w-11 place-items-center border border-white/20 text-white/75 transition-colors hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)]"
                >
                  <Facebook className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        )}

        {hasHours && (
          <div>
            <p className="franks-footer-label flex items-center gap-2">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Orari
            </p>
            {hours.length > 0 ? (
              <dl className="mt-4 space-y-2 text-sm text-white/65">
                {hours.map((row) => (
                  <div key={`${row.label}-${row.value}`} className="flex justify-between gap-6">
                    <dt>{row.label}</dt>
                    <dd className="font-bold text-white">{row.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-4 flex items-start gap-2.5 text-sm leading-6 text-white/65">
                <span className="mt-2 h-2 w-2 flex-none" style={{ backgroundColor: appearance.accent }} />
                {hoursNote}
              </p>
            )}

            {actions.groupOrderEnabled && (
              <button
                type="button"
                onClick={actions.onGroupOrder}
                className="fr-press mt-5 flex min-h-[46px] w-fit items-center gap-2 border-2 px-5 text-xs font-black uppercase tracking-[0.16em] transition-transform active:translate-x-[2px] active:translate-y-[2px]"
                style={{
                  borderColor: appearance.accent,
                  backgroundColor: appearance.accent,
                  color: appearance.ink,
                  boxShadow: `4px 4px 0 ${appearance.accent}`,
                }}
              >
                <UsersRound className="h-4 w-4" aria-hidden="true" />
                Ordina insieme
              </button>
            )}
          </div>
        )}

        {!hasHours && actions.groupOrderEnabled && (
          <div>
            <p className="franks-footer-label">Servizio</p>
            <button
              type="button"
              onClick={actions.onGroupOrder}
              className="fr-press mt-4 flex min-h-[46px] w-fit items-center gap-2 border-2 px-5 text-xs font-black uppercase tracking-[0.16em] transition-transform active:translate-x-[2px] active:translate-y-[2px]"
              style={{
                borderColor: appearance.accent,
                backgroundColor: appearance.accent,
                color: appearance.ink,
                boxShadow: `4px 4px 0 ${appearance.accent}`,
              }}
            >
              <UsersRound className="h-4 w-4" aria-hidden="true" />
              Ordina insieme
            </button>
          </div>
        )}
      </div>

      <div className="border-t border-white/15">
        <div className="mx-auto max-w-7xl px-5 py-4 sm:px-6">
          {content.allergenNote && (
            <p className="mb-2 max-w-2xl text-xs leading-5 text-white/55">{content.allergenNote}</p>
          )}
          <div className="flex flex-col gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white/50 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} {menu.tenant.name}. Tutti i diritti riservati.</p>
            <p>Meet for friends. Meet for smash.</p>
          </div>
        </div>
      </div>

      <div className="h-[6px] w-full" style={{ backgroundColor: appearance.accent }} />
    </footer>
  );
}
