import { test, expect } from "bun:test";
import { existsSync, statSync } from "node:fs";
import { HOME_LISTINGS, findHomeListings, homeListingImage } from "../../shared/home-listings.js";
import { PRESETS } from "../../buildings3d/recipes.js";
import { MANGROVE_ASSETS } from "../../shared/mangrove-assets.js";
import { HARBOR_ASSETS } from "../../shared/rust-harbor.js";
import map from "../../data/island-maps/vice-key-1.json";

test("every residential model has one curated, priced listing with a local photo", () => {
  const expected = Object.entries(PRESETS).filter(([, p]) => ["family", "stilt", "trailer", "rich"].includes(p.category)).map(([id]) => id);
  expected.push(...Object.entries(MANGROVE_ASSETS).filter(([, p]) => p.kind === "bayhome").map(([id]) => "mb-" + id),
    ...Object.entries(HARBOR_ASSETS).filter(([, p]) => ["duplex", "trailerhome"].includes(p.kind)).map(([id]) => "rh-" + id));
  expect(HOME_LISTINGS.map(({ id }) => id).sort()).toEqual(expected.sort());
  for (const home of HOME_LISTINGS) {
    expect(home.curated).toBe(true);
    expect(Number.isSafeInteger(home.price) && home.price > 0).toBe(true);
    expect(home.description.length).toBeGreaterThan(10);
    const file = new URL("../../" + homeListingImage(home.id), import.meta.url);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(45000);
  }
});

test("Vice Key house aliases resolve to a single model listing, including both story homes", () => {
  const listings = new Set(HOME_LISTINGS.map(({ id }) => id));
  expect(listings.has("jake_blue_stilt")).toBe(true);
  expect(listings.has("travis_motorhome_70s")).toBe(true);
  const entries = Object.values(map).find((list) => Array.isArray(list) && list.some((item) => item?.assetType === "house:detailed_jake_blue_stilt"));
  expect(entries).toBeDefined();
  const residential = entries.map((item) => item.assetType?.replace(/^house:(?:detailed_)?/, ""))
    .filter((id) => ["family", "trailer", "stilt", "rich"].includes(PRESETS[id]?.category));
  expect(residential.length).toBeGreaterThan(40);
  expect(residential.every((id) => listings.has(id))).toBe(true);
});

test("price tiers, search, category, sort and favorites can be combined", () => {
  const cheap = findHomeListings()[0];
  const expensive = findHomeListings({ sort: "desc" })[0];
  expect(cheap.id).toBe("trailer_teardrop");
  expect(findHomeListings({ sort: "featured" })[0].id).toBe("palm_bend_garage_house");
  expect(expensive.id).toBe("mansion_aurelia");
  expect(Math.max(...findHomeListings({ type: "trailer" }).map(({ price }) => price)))
    .toBeLessThan(Math.min(...findHomeListings({ type: "rich" }).map(({ price }) => price)));
  expect(findHomeListings({ query: "Hammock veranda", type: "stilt" }).map(({ id }) => id)).toEqual(["mb-ridge"]);
  expect(findHomeListings({ query: "Trávis", saved: new Set(["travis_motorhome_70s"]) }).map(({ id }) => id))
    .toEqual(["travis_motorhome_70s"]);
  expect(findHomeListings({ saved: new Set() })).toEqual([]);
});
