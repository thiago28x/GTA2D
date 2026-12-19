import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  WEAPONS,
  WEAPONS_BY_ID,
  createLoadout,
  createRng,
  chooseArcadeAim,
  fireWeapon,
  reloadWeapon,
  getAmmo,
  isDriveByWeapon,
  isMeleeWeapon,
  resolveExplosion,
  getWeaponBloom,
} from "../../shared/weapons.js";

describe("weapons catalogue & shooting simulation", () => {
  test("defines the complete 10-weapon roster from melee to heavy and matches data/weapons.json", () => {
    const ids = WEAPONS.map((w) => w.id);
    expect(ids).toEqual([
      "fists",
      "knife",
      "bat",
      "pistol",
      "revolver",
      "smg",
      "shotgun",
      "rifle",
      "sniper",
      "rpg",
    ]);

    const jsonData = JSON.parse(readFileSync(new URL("../../data/weapons.json", import.meta.url), "utf8"));
    expect(jsonData.weapons.map((w) => w.id)).toEqual(ids);

    for (const weapon of WEAPONS) {
      expect(typeof weapon.damage).toBe("number");
      expect(typeof weapon.fireRate).toBe("number");
      expect(typeof weapon.range).toBe("number");
      expect(typeof weapon.spread).toBe("number");
      expect(typeof weapon.pellets).toBe("number");
      expect(typeof weapon.magSize).toBe("number");
      expect(typeof weapon.reloadSec).toBe("number");
      const source = jsonData.weapons.find((entry) => entry.id === weapon.id);
      for (const key of ["fireRate", "reloadSec", "magSize", "reserveMax"]) {
        expect(weapon[key]).toBe(source[key]);
      }
      expect(typeof weapon.holdStyle).toBe("string");
      expect(typeof weapon.driveBy).toBe("boolean");
    }
  });

  test("marks light one-handed firearms as drive-by capable and heavy/melee as non-drive-by", () => {
    expect(isDriveByWeapon("pistol")).toBe(true);
    expect(isDriveByWeapon("revolver")).toBe(true);
    expect(isDriveByWeapon("smg")).toBe(true);

    expect(isDriveByWeapon("fists")).toBe(false);
    expect(isDriveByWeapon("knife")).toBe(false);
    expect(isDriveByWeapon("bat")).toBe(false);
    expect(isDriveByWeapon("shotgun")).toBe(false);
    expect(isDriveByWeapon("rifle")).toBe(false);
    expect(isDriveByWeapon("sniper")).toBe(false);
    expect(isDriveByWeapon("rpg")).toBe(false);

    expect(isMeleeWeapon("fists")).toBe(true);
    expect(isMeleeWeapon("knife")).toBe(true);
    expect(isMeleeWeapon("bat")).toBe(true);
    expect(isMeleeWeapon("pistol")).toBe(false);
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

  test("fists, knife, and baseball bat sweep melee arcs and respect range & wall occlusion", () => {
    const loadout = createLoadout({ selected: "bat" });
    const nearLeft = { id: "npc_l", type: "npc", x: -0.7, z: 2.0, radius: 0.5 };
    const nearRight = { id: "npc_r", type: "npc", x: 0.7, z: 2.0, radius: 0.5 };
    const behind = { id: "npc_back", type: "npc", x: 0, z: -2.0, radius: 0.5 };
    const far = { id: "npc_far", type: "npc", x: 0, z: 8, radius: 0.5 };

    // Baseball bat wide arc hits both targets in front, ignores behind & far
    const batSwing = fireWeapon(loadout, "bat", { x: 0, z: 0 }, 0, [nearLeft, nearRight, behind, far], 1000);
    expect(batSwing.fired).toBe(true);
    expect(batSwing.hits.length).toBe(2);
    expect(batSwing.hits[0].damage).toBe(WEAPONS_BY_ID.bat.damage);

    // Combat knife deals crisp melee damage and respects short range
    const knifeSlash = fireWeapon(loadout, "knife", { x: 0, z: 0 }, 0, [nearLeft, far], 2000);
    expect(knifeSlash.fired).toBe(true);
    expect(knifeSlash.hits.length).toBe(1);
    expect(knifeSlash.hits[0].damage).toBe(WEAPONS_BY_ID.knife.damage);

    // Fists have infinite ammo and miss far targets
    const fistMiss = fireWeapon(loadout, "fists", { x: 0, z: 0 }, 0, [far], 3000);
    expect(fistMiss.fired).toBe(true);
    expect(fistMiss.hits.length).toBe(0);
  });

  test("RPG launches explosive projectile and resolveExplosion applies splash damage with occlusion", () => {
    const loadout = createLoadout({ selected: "rpg" });
    const launch = fireWeapon(loadout, "rpg", { x: 0, z: 0 }, 0, [], 1000, () => 0.5);
    expect(launch.fired).toBe(true);
    expect(launch.projectile).not.toBeNull();
    expect(launch.projectile.weaponId).toBe("rpg");
    expect(launch.projectile.splashRadius).toBeGreaterThan(5);
    expect(launch.ammoLeft).toBe(0);

    const closeNpc = { id: "npc_close", type: "npc", x: 1, z: 0, radius: 0.5 };
    const edgeNpc = { id: "npc_edge", type: "npc", x: 6, z: 0, radius: 0.5 };
    const wall = { id: "wall", type: "building", x: 0, z: 3, halfW: 5, halfD: 0.5 };
    const shieldedNpc = { id: "npc_safe", type: "npc", x: 0, z: 5, radius: 0.5 };

    const hits = resolveExplosion(
      { x: 0, z: 0 },
      launch.projectile.splashRadius,
      launch.projectile.damage,
      [closeNpc, edgeNpc, wall, shieldedNpc]
    );
    const byId = Object.fromEntries(hits.map((h) => [h.targetId, h]));
    expect(byId.npc_close).toBeDefined();
    expect(byId.npc_edge).toBeDefined();
    expect(byId.npc_safe).toBeUndefined();
    expect(byId.npc_close.damage).toBeGreaterThan(byId.npc_edge.damage);
  });

  test("tracks weapon recoil bloom on rapid shots and resets bloom on reload", () => {
    const loadout = createLoadout({ selected: "rifle" });
    expect(getWeaponBloom(loadout, "rifle", 1000)).toBe(0);

    fireWeapon(loadout, "rifle", { x: 0, z: 0 }, 0, [], 1000, () => 0.5);
    const bloomAfterShot = getWeaponBloom(loadout, "rifle", 1010);
    expect(bloomAfterShot).toBeGreaterThan(0);

    const bloomLater = getWeaponBloom(loadout, "rifle", 2500);
    expect(bloomLater).toBeLessThan(bloomAfterShot);

    reloadWeapon(loadout, "rifle");
    expect(getWeaponBloom(loadout, "rifle", 2500)).toBe(0);
  });
});

describe("arcade aim assist", () => {
  const source = { x: 0, z: 0 };
  const npc = (id, x, z, type = "npc") => ({ id, x, z, radius: 0.65, type });
  const car = { id: "car", x: -4, z: 9, halfW: 1, halfD: 2, heading: 0, type: "vehicle" };
  const project = (target) => ({ x: 400 + 25 * target.x, y: 260, halfW: 10, halfH: 27 });
  const pick = (targets, options = {}) => chooseArcadeAim({
    source, heading: 0, range: 62, targets, project, ...options,
  });

  test("mouse picks an NPC near its visible silhouette or a car, not arbitrary neighbors", () => {
    const civilian = npc("civilian", 4, 10);
    expect(pick([civilian, car], { pointer: { x: 519, y: 230 } }).target.id).toBe("civilian");
    expect(pick([civilian, car], { pointer: { x: 295, y: 270 } }).target.id).toBe("car");
    expect(pick([civilian, car], { pointer: { x: 453, y: 255 } })).toBeNull();
  });

  test("touch prefers a visible officer to a near-heading civilian without excluding cars", () => {
    const civilian = npc("civilian", -0.1, 8);
    const officer = npc("officer", 3, 11, "police");
    expect(pick([civilian, car, officer]).target.id).toBe("officer");
    expect(pick([car]).target.id).toBe("car");
    expect(pick([civilian]).target.id).toBe("civilian");
    expect(pick([npc("bystander", -8, 9)])).toBeNull();
    expect(pick([npc("behind", 0, -7, "police")])).toBeNull();
  });

  test("touch keeps its acquired target as they cross the cone, but lets go outside it", () => {
    const next = npc("next", 0, 8, "police");
    expect(pick([next, npc("held", 10, 7, "police")], { lockedId: "held" }).target.id).toBe("held");
    expect(pick([next, npc("held", 12, 4, "police")], { lockedId: "held" }).target.id).toBe("next");
    expect(pick([next, npc("held", 2, 16, "police")], {
      lockedId: "held", project: (t) => t.id === "held" ? null : project(t),
    }).target.id).toBe("next");
  });

  test("cover and closer shot candidates break a lock; dead, off-screen and unsupported targets cannot lock", () => {
    const officer = npc("officer", 0, 12, "police");
    const wall = { type: "collider", blocker: true, x: 0, z: 6, halfW: 3, halfD: 0.3 };
    const atOfficer = { pointer: { x: 400, y: 255 }, lockedId: "officer" };
    expect(pick([wall, officer], atOfficer)).toBeNull();
    expect(pick([wall, officer], { lockedId: "officer" })).toBeNull();
    const nearer = { ...car, x: 0, z: 6, assist: false };
    expect(pick([nearer, officer], atOfficer)).toBeNull();
    expect(pick([
      { ...officer, ref: { dead: true } }, { ...officer, id: "too-far", z: 90 },
      npc("another-player", 0, 8, "player"), { ...car, assist: false },
    ])).toBeNull();
  });

  test("the assisted heading lands using the ordinary firearm ray; the raw near miss does not", () => {
    const target = npc("civilian", 4, 10);
    const assisted = pick([target], { pointer: { x: 511, y: 256 } });
    const pistol = WEAPONS_BY_ID.pistol;
    const shoot = (heading) => fireWeapon(
      createLoadout({ owned: [pistol.id] }), pistol.id,
      { x: Math.sin(heading) * 0.65, z: Math.cos(heading) * 0.65 },
      heading, [target], 1000, () => 0.5,
    );
    expect(shoot(Math.atan2(5.25, 10)).hits).toHaveLength(0);
    expect(shoot(assisted.heading).hits.map((hit) => hit.targetId)).toEqual(["civilian"]);
  });
});
