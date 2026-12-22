import { describe, expect, test } from "bun:test";
import { ITEMS, SHOP_MENUS, STAND_MENUS, resolveMenu, shopForAnchor } from "../../shared/items-catalog.js";
import { INTERIOR_TYPES } from "../../shared/interiors.js";
import { buyAtShop } from "../../shared/shop-service.js";

describe("common items catalog", () => {
  test("every menu entry resolves to a catalog item", () => {
    for (const [menuId, entries] of Object.entries(SHOP_MENUS)) {
      const resolved = resolveMenu(menuId);
      expect(Object.keys(resolved).length).toBe(entries.length);
      for (const def of Object.values(resolved)) {
        expect(def.label).toBeTruthy();
        expect(def.price).toBeGreaterThan(0);
        expect("model" in def).toBe(true); // reserved for 3D counterparts
      }
    }
  });

  test("interior shops resolve through the same catalog", () => {
    expect(INTERIOR_TYPES.grocery.transactions.soda).toBe(ITEMS.soda);
    expect(INTERIOR_TYPES.donut.transactions.coffee).toBe(ITEMS.coffee);
    expect(INTERIOR_TYPES.ammuNation.transactions.rpg.weaponId).toBe("rpg");
    expect(INTERIOR_TYPES.tikiBar.transactions.special).toBe(ITEMS.limeCooler);
  });

  test("per-shop price overrides keep the shared item", () => {
    expect(resolveMenu("tacoStand").beer.price).toBe(10);
    expect(resolveMenu("bar").beer.price).toBe(12);
    expect(resolveMenu("tacoStand").beer.label).toBe(ITEMS.beer.label);
  });

  test("every little shop preset has a menu", () => {
    for (const menuId of Object.values(STAND_MENUS)) {
      expect(SHOP_MENUS[menuId]).toBeTruthy();
    }
    expect(shopForAnchor({ presetKey: "tacoStand" }).menuId).toBe("tacoStand");
    expect(shopForAnchor({ presetKey: "ref1" })).toBeNull();
    // Barber has an interior; no outdoor stand prompt/menu for haircuts.
    expect(shopForAnchor({ presetKey: "barberShop" })).toBeNull();
    expect(Object.keys(INTERIOR_TYPES.barber.transactions)).toEqual(["haircut"]);
  });

  test("buying at a stand charges and heals, server-side", async () => {
    const anchor = { id: "a1", presetKey: "tacoStand", x: 0, z: 0, radiusX: 2, radiusZ: 2 };
    const player = { id: "p1", x: 3, z: 0, money: 100, law: { hp: 50 }, armor: 0 };
    const store = {
      applyEconomyTx: async ({ deltaMoney }) => ({ ok: true, money: player.money + deltaMoney }),
    };
    const result = await buyAtShop(store, player, anchor, { itemId: "taco", txId: "t1" });
    expect(result.ok).toBe(true);
    expect(player.money).toBe(91);
    expect(player.law.hp).toBe(78);
    const far = await buyAtShop(store, { ...player, x: 100 }, anchor, { itemId: "taco", txId: "t2" });
    expect(far.code).toBe("TOO_FAR");
    const wrong = await buyAtShop(store, player, anchor, { itemId: "rpg", txId: "t3" });
    expect(wrong.code).toBe("UNKNOWN_ITEM");
  });
});
