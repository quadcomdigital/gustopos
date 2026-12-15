import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db/client";
import { menuItems, tenantModuleConfigs } from "../src/db/schema";
import { normalizePublicMenuConfig } from "@gustopos/shared";

/**
 * One-off (idempotent) seed for the Franks public menu presentation layer.
 *
 * The catalogue, prices, modifiers and orders are untouched: this script only
 * writes `public_menu` config. It replaces the reference mock copy with the
 * real Franks menu descriptions, the business contact details and a small,
 * honest set of item photos. Products without a matching photo intentionally
 * fall back to the branded typographic tile instead of borrowing a wrong image.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... npx tsx apps/api/scripts/franks-public-menu-seed.ts --apply
 */
const TENANT_ID = process.env.FRANKS_TENANT_ID ?? "ten_26ed333e-9dbd-43f7-85b1-fe57054e9e6f";
const APPLY = process.argv.includes("--apply");

const SEED_BRAND_TAGLINE = "Meet for Smash";

const SEED_CONTENT = {
  heroKicker: "Franks · Meet for Smash",
  heroTitle: "SMASHED HARD.\nSERVED HOT.",
  heroSubtitle:
    "Crosta croccante, formaggio filante, salsa della casa. Preparati al momento, pronti quando sei tu.",
  heroBadge: "SMASH BURGER",
  ctaLabel: "Ordina ora",
  menuTitle: "THE SMASH LIST",
  menuSubtitle:
    "Niente freezer, niente misteri. Solo ottimi ingredienti schiacciati su una piastra bollente.",
  footerNote: "Carne fresca, crosta croccante, tutto preparato al momento.",
  hoursNote: "Aperti tutta la settimana tranne il giovedì",
  address: "Via Falcone e Borsellino, 101 — Montelepre 90040 PA",
  phone: "+39 328 174 5730",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Via+Falcone+e+Borsellino+101+Montelepre+90040+PA",
  instagramUrl: "https://www.instagram.com/franksmeetforfriends/",
  facebookUrl: "https://www.facebook.com/franksmeetforfriends",
  allergenNote: "Per allergie o intolleranze chiedi al personale.",
  promoHidden: true,
} as const;

/**
 * Internal POS categories that must never appear as public filters. `vv` holds
 * the "SEPARA CONTO" service line; PRODOTTO is an empty open-price category.
 */
const SEED_HIDDEN_CATEGORY_IDS = ["cat_msi0tqhl", "cat_mv2zaas0_561s"];

/** Burger-first order; Drinks are cocktails, Bevande is soft drinks/beer/wine. */
const SEED_CATEGORY_ORDER = [
  "cat_burgers",
  "cat_classici",
  "cat_special",
  "cat_antipasti",
  "cat_msf5kvxd",
  "cat_msf7ybzg",
  "cat_msf62lzj",
];

/** Presentation-only labels; POS category names stay untouched. */
const SEED_CATEGORY_LABELS: Record<string, string> = {
  cat_burgers: "BURGERS",
  cat_classici: "CLASSICI",
  cat_special: "SPECIALI",
  cat_antipasti: "ANTIPASTI",
  cat_msf5kvxd: "COCKTAIL",
  cat_msf7ybzg: "BEVANDE",
  cat_msf62lzj: "DOLCI",
};

/**
 * Curated card copy from the Franks menu (franksbar.it / docs/compose/specs).
 * Short enough for two lines on a phone, factual, no invented ingredients.
 */
const SEED_DESCRIPTIONS: Record<string, string> = {
  "PATATINE, CHEDDAR E BACON": "Patatine fritte con cheddar fuso e bacon croccante.",
  "MISTO CARNE":
    "Burger di bovino 180g, salsiccia locale, pancetta, pollo grigliato e wurstel fritti.",
  "MISTO CALDO": "Patatine fritte, panelle, crocchè, mozzarelline e nuggets.",
  VASCHETTA: "A scelta tra nuggets, mozzarelline, wurstel o crocchè.",
  "VASCHETTA PATATINE": "Vaschetta di patatine fritte, disponibile da 1€ o 2€.",
  CONTADINO: "Pollo alla griglia, funghi, olive, pomodoro e songino.",
  VENTIMIGLIA: "Salsiccia, salame piccante, songino e pomodoro.",
  LADY: "Prosciutto crudo, mozzarella e pomodoro.",
  MONTAGNOLO: "Funghi, salsiccia locale, songino e pomodoro.",
  VEGETARIANO: "Lattuga, pomodoro, rucola e scaglie di grana.",
  "SPOOKY BURGER":
    "Bun nero, salad mix, pomodoro, doppio hamburger di salsiccia 180g, scamorza affumicata, bacon affumicato e crema di zucca.",
  PORCELLUM:
    "Anelli di cipolla, smash, pulled pork, scamorza affumicata e cipolla caramellata.",
  "SPICY COMBO":
    "Doppio burger di salsiccia piccante 200g, emmental, salame piccante, anelli di cipolla, salad mix, pomodoro e peperoncino.",
  "SMOKY BURGER":
    "Salad mix, pomodoro, doppio hamburger di salsiccia 180g, scamorza affumicata, bacon affumicato e crema di zucca.",
  "PISTACCHIO BURGER":
    "Salad mix, pomodoro, mortadella, chicken, mozzarella e pesto di pistacchio.",
  "AGOSTO BURGER":
    "Chicken, mortadella, scamorza affumicata, pomodoro, rucola e salsa basilico-lime.",
  "LUGLIO BURGER":
    "Hamburger 180g, salad mix, pomodoro, pecorino romano, cipolla caramellata e chips di cipolla.",
  "SMASH BURGER":
    "Bun con doppio smash burger di bovino 180g, doppio cheddar, bacon, pomodoro e salad mix.",
  "CARBO BURGER":
    "Bun con doppio hamburger di bovino 200g, carbocrema, pecorino, pepe, guanciale e sottiletta.",
  BURRO:
    "Bun con burger di bovino 180g, bacon, sottiletta, crocchette, anelli di cipolla e salsa Frank’s.",
  CHICKEN: "Bun con chicken, salad mix e pomodoro.",
  "FRANK'S":
    "Bun con burger di bovino 180g, salad mix, pomodoro, scaglie di grana, emmental e tabasco.",
  "CHICKEN WRAP": "Wrap con chicken, mozzarella, prosciutto e patatine fritte.",
  "BURRO XXL":
    "Doppio burger di bovino 200g, bacon, sottilette, crocchè, anelli di cipolla, salsa Frank’s e piadina.",
  CAFFE: "Caffè espresso.",
  YOGURT: "Yogurt con topping a scelta e granelle: smarties, noccioline o pistacchio.",
  CREPES: "Nutella, cioccolato bianco o crema di pistacchio, con topping e granelle a scelta.",
  WAFFEL: "Nutella, cioccolato bianco o crema di pistacchio, con topping e granelle a scelta.",
  GRANITA: "Granita in tre formati: piccolo, medio o grande.",
  FRAPPE: "Gelato a scelta con topping e granelle.",
  GELATO:
    "Cono, coppetta o brioche. Gusti: nocciola, cioccolato, bacio, fragola, pistacchio, zuppa inglese e vaniglia.",
  "GELATO CONFEZIONATO": "Gelato confezionato, gusti a scelta.",
  "APEROL SPRITZ": "Aperol, prosecco e tonica.",
  MARGARITA: "Tequila, Triple Sec, succo di limone e sale.",
  "HUGO SPRITZ": "Sambuco, prosecco, sprite e menta.",
  CAIPIROSKA: "Vodka, fragole, succo di limone e zucchero di canna.",
  "ANGELO AZZURRO": "Gin, Triple Sec e Blue Curacao.",
  COSMOPOLITAN: "Vodka, Cointreau, lime e succo di mirtillo.",
  "CUBA LIBRE": "Rum, lime, Coca Cola e zucchero di canna.",
  "GIN LEMON": "Gin a scelta con lemon.",
  "GIN TONIC": "Gin a scelta con tonica.",
  "LA TORRE": "Vodka mela verde, vodka k-guar, granatina e lemon.",
  "LEMON SPRITZ": "Limoncello, prosecco e lemon.",
  MOJITO: "Menta fresca, limone pestato, zucchero di canna, rum bianco, rum scuro e tonica.",
  "MOSCOW MULE": "Vodka, succo di limone e ginger beer.",
  NEGRONI: "Campari, vermouth rosso e gin.",
  PINK: "Vodka, vodka fragola, liquore ai frutti della passione e lemon.",
  "PINA COLADA": "Liquore al cocco, rum bianco e succo d’ananas.",
  "CAMPARI SPRITZ": "Campari, prosecco e tonica.",
  ANALCOLICO: "Bitter rosso, bitter bianco, Crodino o Campari Soda.",
  "THE LIMONE": "Tè freddo al limone.",
  "THE PESCA": "Tè freddo alla pesca.",
};

/** Only where the shipped photo genuinely matches the dish. */
const SEED_ITEM_MEDIA: Record<string, { url: string; alt: string; position?: string }> = {
  "SMASH BURGER": {
    url: "/menu/franks/smash-burger.webp",
    alt: "Smash burger con doppio cheddar, bacon e cetriolini",
    position: "50% 48%",
  },
  BURRO: {
    url: "/menu/franks/smash-burger.webp",
    alt: "Burger con bacon, sottiletta e anelli di cipolla",
    position: "50% 52%",
  },
  "BURRO XXL": {
    url: "/menu/franks/smash-burger.webp",
    alt: "Doppio burger con bacon, formaggio e salsa Frank’s",
    position: "50% 52%",
  },
  PORCELLUM: {
    url: "/menu/franks/smash-burger.webp",
    alt: "Smash burger con pulled pork e cipolla caramellata",
    position: "50% 52%",
  },
  CHICKEN: {
    url: "/menu/franks/hot-honey-chicken.webp",
    alt: "Chicken burger con salad mix e pomodoro",
    position: "50% 50%",
  },
  "PATATINE, CHEDDAR E BACON": {
    url: "/menu/franks/loaded-fries.webp",
    alt: "Patatine caricate con cheddar e bacon",
    position: "50% 55%",
  },
  "VASCHETTA PATATINE": {
    url: "/menu/franks/loaded-fries.webp",
    alt: "Vaschetta di patatine fritte",
    position: "50% 55%",
  },
  "LEMON SODA": {
    url: "/menu/franks/house-lemonade.webp",
    alt: "Lemon soda con ghiaccio e limone",
    position: "50% 50%",
  },
  "THE LIMONE": {
    url: "/menu/franks/house-lemonade.webp",
    alt: "Tè freddo al limone con ghiaccio",
    position: "50% 50%",
  },
};

const SEED_FEATURED_NAMES = ["SMASH BURGER", "BURRO XXL", "CHICKEN", "PATATINE, CHEDDAR E BACON"];

function normaliseName(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, " ");
}

async function main() {
  const rows = await db
    .select()
    .from(tenantModuleConfigs)
    .where(and(
      eq(tenantModuleConfigs.tenantId, TENANT_ID),
      eq(tenantModuleConfigs.moduleKey, "public_menu"),
    ))
    .limit(1);

  const row = rows[0];
  if (!row) throw new Error(`public_menu config not found for tenant ${TENANT_ID}`);

  const menuRows = await db
    .select({ id: menuItems.id, name: menuItems.name })
    .from(menuItems)
    .where(eq(menuItems.tenantId, TENANT_ID));

  const idByName = new Map(menuRows.map((item) => [normaliseName(item.name), item.id]));
  const missing: string[] = [];
  const idFor = (name: string): string | undefined => {
    const id = idByName.get(normaliseName(name));
    if (!id) missing.push(name);
    return id;
  };

  const itemDescriptions: Record<string, string> = {};
  for (const [name, description] of Object.entries(SEED_DESCRIPTIONS)) {
    const id = idFor(name);
    if (id) itemDescriptions[id] = description;
  }

  const itemMedia: Record<string, { url: string; alt: string; position?: string }> = {};
  for (const [name, media] of Object.entries(SEED_ITEM_MEDIA)) {
    const id = idFor(name);
    if (id) itemMedia[id] = media;
  }

  const featuredItemIds = SEED_FEATURED_NAMES.map(idFor).filter((id): id is string => Boolean(id));

  const stored = JSON.parse(row.config) as Record<string, unknown>;
  const storedContent = (stored.content ?? {}) as Record<string, unknown>;
  const storedSections = Array.isArray(stored.sections) ? stored.sections : [];
  const storedHiddenCategories = Array.isArray(stored.hiddenCategoryIds)
    ? stored.hiddenCategoryIds.filter((entry): entry is string => typeof entry === "string")
    : [];

  // Keep any operator-defined hours: `hoursNote` is the fallback for irregular
  // schedules, not a replacement for a real weekly grid.
  const content = { ...storedContent, ...SEED_CONTENT };
  const sections = [
    { id: "hero", enabled: true, order: 0 },
    { id: "categories_nav", enabled: true, order: 1 },
    { id: "highlights", enabled: true, order: 2 },
    { id: "item_grid", enabled: true, order: 3 },
    { id: "footer_note", enabled: true, order: 4 },
  ].map((section) => {
    const existing = storedSections.find(
      (entry): entry is { id: string; enabled?: boolean } =>
        typeof entry === "object" && entry !== null && (entry as { id?: string }).id === section.id,
    );
    return { ...section, enabled: existing?.enabled ?? section.enabled };
  });

  const next = normalizePublicMenuConfig({
    ...stored,
    brandTagline: SEED_BRAND_TAGLINE,
    categoryOrder: SEED_CATEGORY_ORDER,
    categoryLabels: SEED_CATEGORY_LABELS,
    hiddenCategoryIds: [...new Set([...storedHiddenCategories, ...SEED_HIDDEN_CATEGORY_IDS])],
    featuredItemIds,
    itemDescriptions,
    // Replace the old category-wide mock mapping. Per-item photos are explicit;
    // everything else falls back to the branded typographic tile.
    itemMedia,
    categoryMedia: {},
    content,
    sections,
  });

  console.log(`tenant: ${TENANT_ID}`);
  console.log(`items: ${menuRows.length}; descriptions: ${Object.keys(itemDescriptions).length}; photos: ${Object.keys(itemMedia).length}`);
  console.log(`featured: ${SEED_FEATURED_NAMES.filter((name) => idByName.has(normaliseName(name))).join(", ") || "(none)"}`);
  if (missing.length > 0) console.warn(`missing item names: ${[...new Set(missing)].join(", ")}`);

  if (!APPLY) {
    console.log("Dry run. Re-run with --apply to write the config.");
    return;
  }

  await db
    .update(tenantModuleConfigs)
    .set({ config: JSON.stringify(next), updatedAt: new Date() })
    .where(eq(tenantModuleConfigs.id, row.id));

  console.log("Seeded Franks public-menu content, media and footer details.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
