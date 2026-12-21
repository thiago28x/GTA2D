import { describe, expect, test } from "bun:test";
import { INTERIOR_TYPES } from "../../shared/interiors.js";
import { WEAPONS, createLoadout } from "../../shared/weapons.js";
import { WEAPON_ICONS } from "../../game3d/weapon-wheel.js";
import { baselineFirearmId, compareWeaponStats, weaponShopStats } from "../../game3d/interior-menu.js";

describe("Ammu-Nation weapon icons & stat comparison", () => {
  test("every weapon in catalog and Ammu-Nation has a shared weapon-wheel SVG icon", () => {
    for (const weapon of WEAPONS) {
      expect(typeof WEAPON_ICONS[weapon.id]).toBe("string");
      expect(WEAPON_ICONS[weapon.id]).toContain("<svg");
    }
    const soldWeapons = Object.values(INTERIOR_TYPES.ammuNation.transactions)
      .filter(def => def.weaponId)
      .map(def => def.weaponId);
    expect(soldWeapons.length).toBeGreaterThan(0);
    for (const id of soldWeapons) {
      expect(WEAPON_ICONS[id]).toContain("<svg");
      const stats = weaponShopStats(id);
      expect(stats).not.toBeNull();
      expect(stats.metrics).toHaveLength(4);
      for (const m of stats.metrics) {
        expect(m.pct).toBeGreaterThan(0);
        expect(m.pct).toBeLessThanOrEqual(100);
      }
    }
  });

  test("weaponShopStats accounts for multi-pellet damage and weapon traits", () => {
    const shotgun = weaponShopStats("shotgun");
    expect(shotgun.metrics[0].text).toBe("13×8");
    expect(shotgun.metrics[0].value).toBe(104);
    expect(shotgun.traits).toContain("8 Pellets");

    const smg = weaponShopStats("smg");
    expect(smg.traits).toContain("Full-Auto");
    expect(smg.traits).toContain("Drive-By");

    const rpg = weaponShopStats("rpg");
    expect(rpg.metrics[0].pct).toBe(100);
    expect(rpg.traits).toContain("Splash 7.5m");
  });

  test("baselineFirearmId prefers equipped firearm and falls back from melee to pistol", () => {
    const pistolLoadout = createLoadout({ selected: "fists", owned: ["fists", "knife", "pistol"] });
    expect(baselineFirearmId(pistolLoadout)).toBe("pistol");

    const rifleLoadout = createLoadout({ selected: "rifle", owned: ["fists", "pistol", "rifle"] });
    expect(baselineFirearmId(rifleLoadout)).toBe("rifle");
  });

  test("compareWeaponStats reports clear positive and negative deltas vs baseline", () => {
    const magnumVsPistol = compareWeaponStats("revolver", "pistol");
    const byKey = Object.fromEntries(magnumVsPistol.metrics.map(m => [m.key, m]));
    expect(byKey.damage.trend).toBe("up");
    expect(byKey.damage.deltaText).toBe("+32");
    expect(byKey.fireRate.trend).toBe("down");
    expect(byKey.fireRate.deltaText.startsWith("-")).toBe(true);
    expect(byKey.range.trend).toBe("up");
    expect(byKey.range.deltaText).toBe("+13m");
    expect(byKey.accuracy.trend).toBe("up");

    const same = compareWeaponStats("rifle", "rifle");
    expect(same.sameWeapon).toBe(true);
    expect(same.dpsDelta).toBe(0);
    expect(same.metrics.every(m => m.trend === "flat")).toBe(true);
  });
});
