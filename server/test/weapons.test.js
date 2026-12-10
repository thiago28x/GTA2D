import { describe, expect, test } from "bun:test";
import {
  WEAPONS,
  WEAPONS_BY_ID,
  createLoadout,
  createRng,
  fireWeapon,
  reloadWeapon,
  getAmmo,
} from "../../shared/weapons.js";

describe("weapons catalogue & shooting simulation", () => {
  test("defines the complete 5-weapon roster with required combat stats", () => {
    const ids = WEAPONS.map((w) => w.id);
    expect(ids).toEqual(["fists", "pistol", "smg", "shotgun", "rifle"]);

    for (const weapon of WEAPONS) {
      expect(typeof weapon.damage).toBe("number");
      expect(typeof weapon.fireRate).toBe("number");
      expect(typeof weapon.range).toBe("number");
      expect(typeof weapon.spread).toBe("number");
      expect(typeof weapon.pellets).toBe("number");
      expect(typeof weapon.magSize).toBe("number");
      expect(typeof weapon.reloadSec).toBe("number");
    }
  });

  test("enforces fire-rate cooldown gating", () => {
    const loadout = createLoadout({ selected: "pistol" });
    const pistol = WEAPONS_BY_ID.pistol;
    const cooldownMs = 1000 / pistol.fireRate;
    const rng = createRng(42);

    const first = fireWeapon(loadout, "pistol", { x: 0, z: 0 }, 0, [], 1000, rng);
    expect(first.fired).toBe(true);
    expect(first.ammoLeft).toBe(pistol.magSize - 1);

    const tooSoon = fireWeapon(loadout, "pistol", { x: 0, z: 0 }, 0, [], 1000 + cooldownMs * 0.5, rng);
    expect(tooSoon.fired).toBe(false);
    expect(tooSoon.reason).toBe("cooldown");
    expect(tooSoon.ammoLeft).toBe(pistol.magSize - 1);

    const allowed = fireWeapon(loadout, "pistol", { x: 0, z: 0 }, 0, [], 1000 + cooldownMs + 1, rng);
    expect(allowed.fired).toBe(true);
    expect(allowed.ammoLeft).toBe(pistol.magSize - 2);
  });

  test("depletes magazine to zero and reloads from limited reserve", () => {
    const loadout = createLoadout({ selected: "pistol" });
    const pistol = WEAPONS_BY_ID.pistol;
    const initialReserve = getAmmo(loadout, "pistol").reserve;
    let now = 1000;

    for (let i = 0; i < pistol.magSize; i++) {
      const shot = fireWeapon(loadout, "pistol", { x: 0, z: 0 }, 0, [], now, () => 0.5);
      expect(shot.fired).toBe(true);
      now += 500;
    }

    const emptyShot = fireWeapon(loadout, "pistol", { x: 0, z: 0 }, 0, [], now, () => 0.5);
    expect(emptyShot.fired).toBe(false);
    expect(emptyShot.reason).toBe("empty");
    expect(emptyShot.ammoLeft).toBe(0);

    const reloaded = reloadWeapon(loadout, "pistol");
    expect(reloaded.reloaded).toBe(true);
    expect(reloaded.mag).toBe(pistol.magSize);
    expect(reloaded.reserve).toBe(initialReserve - pistol.magSize);
  });

  test("shotgun fires 8 pellets and registers multiple hits on a close target", () => {
    const loadout = createLoadout({ selected: "shotgun" });
    const rng = createRng(1337);
    const target = { id: "npc_1", type: "npc", x: 0, z: 6, radius: 1.5 };

    const result = fireWeapon(loadout, "shotgun", { x: 0, z: 0 }, 0, [target], 1000, rng);
    expect(result.fired).toBe(true);
    expect(result.tracers.length).toBe(8);
    expect(result.hits.length).toBeGreaterThanOrEqual(6);
    for (const hit of result.hits) {
      expect(hit.targetId).toBe("npc_1");
      expect(hit.damage).toBe(WEAPONS_BY_ID.shotgun.damage);
    }
  });

  test("walls and building colliders occlude targets behind them", () => {
    const loadout = createLoadout({ selected: "rifle" });
    const wall = { id: "wall_1", type: "building", x: 0, z: 10, halfW: 5, halfD: 1 };
    const npcBehindWall = { id: "npc_hidden", type: "npc", x: 0, z: 20, radius: 1.0 };

    const blockedShot = fireWeapon(
      loadout,
      "rifle",
      { x: 0, z: 0 },
      0,
      [npcBehindWall, wall],
      1000,
      () => 0.5
    );
    expect(blockedShot.fired).toBe(true);
    expect(blockedShot.hits.length).toBe(0);
    expect(blockedShot.tracers[0].blockerId).toBe("wall_1");
    expect(blockedShot.tracers[0].distance).toBeCloseTo(9, 4);

    // Shooting without the wall hits the NPC
    const clearShot = fireWeapon(
      loadout,
      "rifle",
      { x: 0, z: 0 },
      0,
      [npcBehindWall],
      2000,
      () => 0.5
    );
    expect(clearShot.fired).toBe(true);
    expect(clearShot.hits.length).toBe(1);
    expect(clearShot.hits[0].targetId).toBe("npc_hidden");
  });

  test("fists have infinite ammo and respect short melee range", () => {
    const loadout = createLoadout({ selected: "fists" });
    const nearNpc = { id: "npc_near", type: "npc", x: 0, z: 1.5, radius: 0.5 };
    const farNpc = { id: "npc_far", type: "npc", x: 0, z: 8, radius: 0.5 };

    const miss = fireWeapon(loadout, "fists", { x: 0, z: 0 }, 0, [farNpc], 1000, () => 0.5);
    expect(miss.fired).toBe(true);
    expect(miss.hits.length).toBe(0);

    const punch = fireWeapon(loadout, "fists", { x: 0, z: 0 }, 0, [nearNpc], 2000, () => 0.5);
    expect(punch.fired).toBe(true);
    expect(punch.hits.length).toBe(1);
    expect(punch.hits[0].damage).toBe(WEAPONS_BY_ID.fists.damage);
  });
});
