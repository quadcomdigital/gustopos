import test from "node:test";
import assert from "node:assert/strict";
import {
  mergeTenantPublicMenuConfig,
  normalizePublicMenuConfig,
  publicMenuItemSchema,
} from "@gustopos/shared";

test("legacy public menu config normalises without media maps", () => {
  const config = normalizePublicMenuConfig({
    preset: "modern_bistro",
    accentColor: "#fbda1b",
    brandTagline: "Benvenuti da Franks",
  });

  assert.deepEqual(config.itemMedia, {});
  assert.deepEqual(config.categoryMedia, {});
  assert.deepEqual(config.content.hours, []);
  assert.equal(config.content.promoHidden, false);
});

test("tenant patch merges media/content and keeps operator structural fields", () => {
  const stored = normalizePublicMenuConfig({
    categoryOrder: ["cat_burgers"],
    hiddenCategoryIds: ["cat_hidden"],
    content: { tagline: "Old tagline", footerNote: "Old footer" },
    itemMedia: { m_old: { url: "/menu/franks/old.webp", alt: "Old" } },
  });

  const merged = mergeTenantPublicMenuConfig(stored, {
    content: { tagline: "New tagline" },
    itemMedia: { m_new: { url: "https://cdn.test/new.webp", alt: "New" } },
    categoryMedia: { cat_burgers: { url: "/menu/franks/burger.webp" } },
  });

  // New media is saved …
  assert.equal(merged.itemMedia.m_new.url, "https://cdn.test/new.webp");
  assert.equal(merged.categoryMedia.cat_burgers.url, "/menu/franks/burger.webp");
  // … the existing media entry survives the patch …
  assert.equal(merged.itemMedia.m_old.url, "/menu/franks/old.webp");
  // … and content is merged, not replaced.
  assert.equal(merged.content.tagline, "New tagline");
  assert.equal(merged.content.footerNote, "Old footer");
  // Structural fields stay superadmin-owned.
  assert.deepEqual(merged.categoryOrder, ["cat_burgers"]);
  assert.deepEqual(merged.hiddenCategoryIds, ["cat_hidden"]);
});

test("public menu items accept resolved media and reject protocol-relative URLs", () => {
  const item = publicMenuItemSchema.parse({
    id: "m1",
    name: "AGOSTO BURGER",
    price: 7,
    category: "BURGERS",
    ingredients: [],
    bomIds: [],
    printAreas: [],
    imageUrl: "/menu/franks/smash-burger.webp",
    imageAlt: "Double smash burger",
    imagePosition: "50% 48%",
    badge: "Bestseller",
  });

  assert.equal(item.imageUrl, "/menu/franks/smash-burger.webp");
  assert.equal(item.badge, "Bestseller");

  assert.throws(() =>
    publicMenuItemSchema.parse({
      id: "m2",
      name: "BURRO",
      price: 7,
      category: "BURGERS",
      ingredients: [],
      bomIds: [],
      printAreas: [],
      imageUrl: "//evil.test/image.webp",
    }),
  );
});
