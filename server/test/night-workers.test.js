import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { resolve } from "path";
import { NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import { districtAt } from "../../shared/island-zones.js";
import { NpcManager, registerRoutine } from "../../shared/npc-manager.js";
import { companionProfile } from "../../shared/companions.js";
import {
  HEART_REACTION_PALETTES,
  NIGHT_CROWD_RATIO,
  NIGHT_WORKER_LINES,
  NIGHT_WORKER_LINE_EVENT,
  NIGHT_WORKER_NAMES,
  NIGHT_WORKER_PRESET_IDS,
  NIGHT_WORKER_RADII,
  NIGHT_WORKER_TIMERS,
  SHADY_NIGHT_PRESET_IDS,
  carReactionHeartProfile,
  classifyClientVehicle,
  classifyNightVenue,
  collectNightWorkerSpots,
  createNightWorkerLineEmitter,
  evaluateNightWorkerApproach,
  isNightTime,
  isShadyNightPreset,
} from "../../shared/night-workers.js";
import { S2C, sanitizeInput } from "../../shared/protocol.js";

const ROOT = resolve(import.meta.dir, "../..");

describe("night workers", () => {
  test("all presets are glam girls carrying a purse and wearing a dress or mini-skirt", () => {
    expect(NIGHT_WORKER_PRESET_IDS.length).toBeGreaterThan(0);
    for (const id of NIGHT_WORKER_PRESET_IDS) {
      const preset = NPC_PRESETS_BY_ID[id];
      expect(preset, id).toBeTruthy();
      expect(preset.body).toBe("glam");
      expect(typeof preset.handbagColor).toBe("string");
      expect(preset.handbagColor.length).toBeGreaterThan(0);
      expect(
        preset.topStyle === "dress" ||
          preset.topStyle === "sundress" ||
          preset.bottomStyle === "miniSkirt" ||
          preset.bottomStyle === "skirt",
      ).toBe(true);
    }
  });

  test("isNightTime matches the day/night cycle boundaries", () => {
    expect(isNightTime(0)).toBe(true); // midnight
    expect(isNightTime(0.1)).toBe(true); // ~2:24 AM
    expect(isNightTime(0.9)).toBe(true); // ~9:36 PM
    expect(isNightTime(0.25)).toBe(false); // 6:00 AM
    expect(isNightTime(0.5)).toBe(false); // noon
    expect(isNightTime(0.75)).toBe(false); // 6:00 PM
    expect(isNightTime(NaN)).toBe(false);
  });

  test("classifyNightVenue matches clubs, parking, and suspicious spots without false positives", () => {
    expect(classifyNightVenue("house:rh-club")).toBe("club");
    expect(classifyNightVenue("house:midnightBar")).toBe("club");
    expect(classifyNightVenue("house:neonBar")).toBe("club");
    expect(classifyNightVenue("house:parkingSmall")).toBe("parking");
    expect(classifyNightVenue("house:enclosedGaragePublic")).toBe("parking");
    expect(classifyNightVenue("house:rh-pawn")).toBe("suspicious");
    expect(classifyNightVenue("house:afterhoursCustoms")).toBe("suspicious");
    expect(classifyNightVenue("house:barberShop")).toBeNull();
    expect(classifyNightVenue("house:rh-barge")).toBeNull();
    expect(classifyNightVenue("barrel")).toBeNull();
  });

  test("vice-key-1 spots include clubs/poor areas and never rich areas", () => {
    const map = JSON.parse(readFileSync(resolve(ROOT, "data/island-maps/vice-key-1.json"), "utf8"));
    const manager = new NpcManager({ map });
    const spots = collectNightWorkerSpots({
      map,
      sidewalkNodes: manager.network.nodes,
    });

    expect(spots.length).toBeGreaterThan(0);
    expect(spots.some((s) => s.kind === "club")).toBe(true);
    expect(spots.some((s) => s.kind === "poor_area")).toBe(true);
    for (const spot of spots) {
      expect(districtAt(map.zones, spot.x, spot.z)).not.toBe("housing-rich");
    }
  });

  test("shady night presets exist and exclude normal daytime presets like beach_aunt", () => {
    expect(SHADY_NIGHT_PRESET_IDS.length).toBeGreaterThan(0);
    for (const id of SHADY_NIGHT_PRESET_IDS) {
      expect(NPC_PRESETS_BY_ID[id], id).toBeTruthy();
      expect(isShadyNightPreset(id)).toBe(true);
    }
    expect(isShadyNightPreset("beach_aunt")).toBe(false);
    expect(isShadyNightPreset("grandma_hat")).toBe(false);
    expect(isShadyNightPreset("heavy_tourist")).toBe(false);
    expect(isShadyNightPreset("bikini_coral")).toBe(false);
  });

  test("syncNightWorkers spawns only at night, caps civilians at 30% shady presets, and restores at dawn", () => {
    const map = JSON.parse(readFileSync(resolve(ROOT, "data/island-maps/vice-key-1.json"), "utf8"));
    const manager = new NpcManager({ map: {...map, population: undefined} });
    // Seed a mix of normal daytime NPCs (including beach_aunt) and shady ones + 1 police
    const totalCivilians = 10;
    const daytimePresets = [
      "beach_aunt", "grandma_hat", "heavy_tourist", "resort_sunhat", "yoga_maya",
      "beach_aunt", "biker_heavy", "retro_rocker", "golfer_pro", "lifeguard_ray",
    ];
    for (const presetId of daytimePresets) {
      manager.spawnNpc({ presetId, routineId: "stroll", x: 0, z: 0 });
    }
    manager.spawnNpc({ presetId: "police_officer", routineId: "police_patrol", x: 0, z: 0 });
    const baseline = manager.npcs.length;

    expect(manager.syncNightWorkers(false)).toBe(0);
    expect(manager.npcs.length).toBe(baseline);

    const spawned = manager.syncNightWorkers(true);
    expect(spawned).toBeGreaterThan(0);
    const activeNightWorkers = manager.npcs.filter((n) => n.nightWorker);
    const activePolice = manager.npcs.filter((n) => n.routineId === "police_patrol");
    const activeCivilians = manager.npcs.filter(
      (n) => !n.nightWorker && n.routineId !== "police_patrol",
    );

    expect(activeNightWorkers.length).toBe(spawned);
    expect(activePolice.length).toBe(1);
    expect(activeCivilians.length).toBe(Math.round(totalCivilians * NIGHT_CROWD_RATIO));
    for (const npc of activeCivilians) {
      expect(isShadyNightPreset(npc.presetId)).toBe(true);
      expect(npc.presetId).not.toBe("beach_aunt");
    }

    // Calling again at night does not duplicate or shrink again
    expect(manager.syncNightWorkers(true)).toBe(0);
    expect(manager.npcs.length).toBe(spawned + activePolice.length + activeCivilians.length);

    // Dawn despawns only the night workers and restores the full daytime crowd + original presets
    const removed = manager.syncNightWorkers(false);
    expect(removed).toBe(spawned);
    expect(manager.npcs.length).toBe(baseline);
    expect(manager.npcs.filter((n) => n.nightWorker).length).toBe(0);
    expect(manager.npcs.filter((n) => n.presetId === "beach_aunt").length).toBe(2);
  });

  test("classifyClientVehicle and approach reject on-foot, bikes, beaters, and police", () => {
    expect(evaluateNightWorkerApproach({ vehicle: null })).toEqual({ verdict: "reject", reason: "on_foot" });

    for (const modelId of ["bicycle", "bmxBike", "scooter", "harleyCruiser", "sportBike", "dirtBike", "quadBike"]) {
      expect(classifyClientVehicle({ modelId }).class, modelId).toBe("bike");
      expect(evaluateNightWorkerApproach({ vehicle: { modelId } })).toEqual({ verdict: "reject", reason: "bike" });
    }

    for (const modelId of ["homerPinkSedan", "chevette", "unoMille", "flintstoneCar", "golQuadrado"]) {
      expect(classifyClientVehicle({ modelId }).class, modelId).toBe("beater");
      expect(evaluateNightWorkerApproach({ vehicle: { modelId } })).toEqual({ verdict: "reject", reason: "beater" });
    }

    for (const modelId of ["cargoVan", "mysteryMachine", "aTeamVan", "hippieBus", "kombi", "fiorino", "astroNah", "cityBus", "yellowTaxiCab", "garbageTruck", "fireTruck", "hoaEnforcer"]) {
      expect(evaluateNightWorkerApproach({ vehicle: { modelId } }), modelId)
        .toEqual({ verdict: "reject", reason: "service" });
    }

    // Smoke and low health do not disqualify a car that still drives.
    expect(evaluateNightWorkerApproach({ vehicle: { modelId: "testarossaVice", damage: { stage: "heavy_smoke", hp: 110 } } }))
      .toEqual({ verdict: "accept", reason: "luxury" });
    expect(evaluateNightWorkerApproach({ vehicle: { modelId: "testarossaVice", damage: { stage: "burning", hp: 0 } } }))
      .toEqual({ verdict: "reject", reason: "unusable" });

    // Police/emergency vehicles are rejected.
    expect(evaluateNightWorkerApproach({ vehicle: { modelId: "policeCruiser" } }))
      .toEqual({ verdict: "reject", reason: "police" });

    // Standard & luxury cars are accepted.
    expect(evaluateNightWorkerApproach({ vehicle: { modelId: "tanCompactSedan" } }))
      .toEqual({ verdict: "accept", reason: "standard" });
    expect(evaluateNightWorkerApproach({ vehicle: { modelId: "testarossaVice" } }))
      .toEqual({ verdict: "accept", reason: "luxury" });
    expect(evaluateNightWorkerApproach({ vehicle: { modelId: "silverLuxurySedan" } }))
      .toEqual({ verdict: "accept", reason: "luxury" });
  });

  test("night worker paces, beckons on pull-up/honk, rejects bikes/beaters/on-foot, and speaks ambient lines", () => {
    const map = {
      terrain: { polygon: [[-100, -100], [100, -100], [100, 100], [-100, 100]] },
      roads: { paths: [] },
      objects: [{ id: "club-1", assetType: "house:rh-club", pos: [0, 0, 0], rotY: 0 }],
    };
    const manager = new NpcManager({ map, seed: 42 });
    expect(manager.syncNightWorkers(true)).toBe(1);
    const worker = manager.npcs[0];
    expect(NIGHT_WORKER_NAMES).toContain(worker.displayName.split(" ")[0]);
    expect(worker.displayName).toBe(companionProfile(worker.companionId).name);
    const startX = worker.x;
    const startZ = worker.z;
    const events = [];
    const onNightWorkerLine = (evt) => events.push(evt);

    // 1) Short idle patrol / pace moves her along the curb without players nearby.
    for (let i = 0; i < 60; i++) manager.update(0.2, { players: [], onNightWorkerLine });
    expect(Math.hypot(worker.x - startX, worker.z - startZ)).toBeGreaterThan(0.25);

    // 2) Ambient street line on drive-by (above pull-up speed, inside ambient radius).
    events.length = 0;
    worker.routineState.ambientCooldown = 0;
    worker.routineState.phase = "idle";
    worker.routineState.phaseTimer = 5;
    manager.update(0.1, {
      players: [{ id: "p1", x: worker.x + 8, z: worker.z, speed: 7, vehicle: { modelId: "tanCompactSedan" } }],
      onNightWorkerLine,
    });
    expect(events.some((e) => e.kind === "ambient" && NIGHT_WORKER_LINES.ambient.club.includes(e.text))).toBe(true);

    // 3) Honk from 12m in a luxury car -> beckon with luxury line.
    events.length = 0;
    manager.update(0.1, {
      players: [{ id: "p1", x: worker.x + 12, z: worker.z, speed: 0, honking: true, vehicle: { modelId: "testarossaVice", x: worker.x + 12, z: worker.z } }],
      onNightWorkerLine,
    });
    expect(worker.pose).toBe("beckon");
    expect(events.some((e) => e.kind === "beckon" && NIGHT_WORKER_LINES.beckonLuxury.includes(e.text))).toBe(true);

    // 4) Switching to a beater car -> immediate reject reaction.
    events.length = 0;
    manager.update(0.1, {
      players: [{ id: "p1", x: worker.x + 6, z: worker.z, speed: 0, vehicle: { modelId: "chevette" } }],
      onNightWorkerLine,
    });
    expect(worker.pose).toBe("reject");
    expect(events.some((e) => e.kind === "reject" && e.reason === "beater")).toBe(true);

    // 5) On-foot close approach -> reject on_foot.
    events.length = 0;
    manager.update(0.1, {
      players: [{ id: "p1", x: worker.x + 3, z: worker.z, speed: 0, vehicle: null }],
      onNightWorkerLine,
    });
    expect(worker.pose).toBe("reject");
    expect(events.some((e) => e.kind === "reject" && e.reason === "on_foot")).toBe(true);

    // 6) Leaving past release radius clears reaction back to idle.
    manager.update(0.1, {
      players: [{ id: "p1", x: worker.x + 30, z: worker.z, speed: 0, vehicle: null }],
      onNightWorkerLine,
    });
    expect(worker.routineState.phase).toBe("idle");
  });

  test("dawn walk-off keeps worker walking away while observed and despawns once far or timed out", () => {
    const map = {
      terrain: { polygon: [[-200, -200], [200, -200], [200, 200], [-200, 200]] },
      roads: { paths: [] },
      objects: [{ id: "club-1", assetType: "house:rh-club", pos: [0, 0, 0], rotY: 0 }],
    };
    const manager = new NpcManager({ map, seed: 7 });
    expect(manager.syncNightWorkers(true)).toBe(1);
    const worker = manager.npcs[0];
    const observer = { id: "p1", x: worker.x, z: worker.z + 5, speed: 0, vehicle: null };
    const events = [];

    // Dawn with player right next to her: does NOT vanish immediately.
    expect(manager.syncNightWorkers(false, [observer])).toBe(0);
    expect(manager.npcs.length).toBe(1);
    expect(worker.leavingForDawn).toBe(true);
    expect(worker.routineState.phase).toBe("dawn_walk_off");

    const startDist = Math.hypot(worker.x - observer.x, worker.z - observer.z);
    for (let i = 0; i < 10; i++) {
      manager.update(0.25, {
        players: [observer],
        onNightWorkerLine: (e) => events.push(e),
      });
    }
    expect(worker.pose).toBe("walk");
    expect(Math.hypot(worker.x - observer.x, worker.z - observer.z)).toBeGreaterThan(startDist + 1.5);
    expect(events.some((e) => e.kind === "dawn")).toBe(true);

    // Timeout despawns her cleanly even if player follows her.
    for (let i = 0; i < 45; i++) {
      manager.update(0.5, {
        players: [{ ...observer, x: worker.x, z: worker.z + 3 }],
      });
    }
    expect(manager.npcs.length).toBe(0);
    expect(NIGHT_WORKER_TIMERS.dawnMaxSeconds).toBe(22);
  });

  test("sanitizeInput carries horn boolean and line emitter delivers events respecting indoors", () => {
    expect(sanitizeInput({ seq: 1, horn: true }).horn).toBe(true);
    expect(sanitizeInput({ seq: 1 }).horn).toBe(false);

    const sentOutdoor = [];
    const sentIndoor = [];
    const outdoor = { id: "out", x: 2, z: 2, interior: null, pendingRespawn: null, sendFn: (m) => sentOutdoor.push(JSON.parse(m)) };
    const indoor = { id: "in", x: 2, z: 2, interior: { id: "bar" }, pendingRespawn: null, sendFn: (m) => sentIndoor.push(JSON.parse(m)) };
    const room = {
      tickCount: 100,
      tickRate: 20,
      players: new Map([["out", outdoor], ["in", indoor]]),
      grid: { queryRadius: () => ["out", "in"] },
    };
    const emitter = createNightWorkerLineEmitter(room);
    const npc = { id: "npc_1", displayName: "Kandy", presetId: "diva_noite", x: 0, z: 0 };

    emitter.queue(npc, "ambient", "Nice headlights.");
    emitter.flush();
    expect(sentOutdoor.length).toBe(1);
    expect(sentOutdoor[0]).toMatchObject({
      type: S2C.PLAYER_EVENT,
      event: NIGHT_WORKER_LINE_EVENT,
      kind: "ambient",
      text: "Nice headlights.",
      npcId: "npc_1",
      name: "Kandy",
      presetId: "diva_noite",
    });
    expect(sentIndoor.length).toBe(0);

    // The same speaker's cooldown doesn't suppress another NPC. A honk
    // reaction can still interrupt the first speaker's ambient line.
    room.tickCount += 10;
    emitter.queue(npc, "ambient", "Another ambient line.");
    emitter.queue({ ...npc, id:"npc_2", x:4 }, "ambient", "Hello.");
    emitter.queue(npc, "reject", "No car, no ride, sweetie.");
    emitter.flush();
    expect(sentOutdoor.slice(1).map(({npcId,kind})=>[npcId,kind]))
      .toEqual([["npc_2","ambient"],["npc_1","reject"]]);
    expect(sentIndoor.length).toBe(0);

    // Repeat reject lines from other NPCs are throttled per-listener so screen
    // text stays uncluttered when driving a rejected vehicle past a crowd.
    room.tickCount += 20;
    emitter.queue({ ...npc, id:"npc_3", x:3 }, "reject", "Call a tow truck, not me.");
    emitter.queue({ ...npc, id:"npc_4", x:5 }, "reject", "Hard pass.");
    emitter.flush();
    expect(sentOutdoor.filter((m) => m.kind === "reject").length).toBe(1);

    // Once the per-listener reject cooldown elapses, at most one reject line fires per flush.
    room.tickCount += NIGHT_WORKER_TIMERS.rejectListenerCooldownSec * room.tickRate;
    emitter.queue({ ...npc, id:"npc_3", x:3 }, "reject", "Call a tow truck, not me.");
    emitter.queue({ ...npc, id:"npc_4", x:5 }, "reject", "Hard pass.");
    emitter.flush();
    expect(sentOutdoor.filter((m) => m.kind === "reject").length).toBe(2);
  });

  test("carReactionHeartProfile scales heart color and spawn rate by driving car price", () => {
    const gulf = carReactionHeartProfile({ carId: "redHatchback" });
    expect(gulf.tier).toBe("budget");
    expect(gulf.colors).toEqual(HEART_REACTION_PALETTES.blue);
    expect(gulf.interval).toBeGreaterThan(1.35);

    const muscle = carReactionHeartProfile({ carId: "classicMuscle" });
    expect(muscle.tier).toBe("fast");
    expect(muscle.colors).toEqual(HEART_REACTION_PALETTES.pink);
    expect(muscle.interval).toBeLessThan(gulf.interval);

    const skyline = carReactionHeartProfile({ carId: "r34Skyline" });
    const moonlight = carReactionHeartProfile({ carId: "moonlight" });
    expect(skyline.tier).toBe("sport");
    expect(moonlight.tier).toBe("sport");
    expect(skyline.interval).toBeLessThan(muscle.interval);

    const countach = carReactionHeartProfile({ carId: "redWedgeSuper" });
    const holidayCountach = carReactionHeartProfile({ carId: "xmas-countash-noel" });
    expect(countach.tier).toBe("exotic");
    expect(holidayCountach.tier).toBe("exotic");
    expect(countach.colors).toEqual(HEART_REACTION_PALETTES.exotic);
    expect(countach.interval).toBeLessThan(skyline.interval / 2);

    const hyper = carReactionHeartProfile({ carId: "bugattiHypercar" });
    expect(hyper.tier).toBe("hypercar");
    expect(hyper.interval).toBeLessThan(countach.interval);
  });

  test("rejected vehicles trigger far fewer passive reactions and no passive civilian reject text", () => {
    const map = {
      terrain: { polygon: [[-100, -100], [100, -100], [100, 100], [-100, 100]] },
      roads: { paths: [] },
      objects: [{ id: "club-1", assetType: "house:rh-club", pos: [0, 0, 0], rotY: 0 }],
    };
    const manager = new NpcManager({ map, seed: 13 });
    expect(manager.syncNightWorkers(true)).toBe(1);
    const worker = manager.npcs[0];
    const events = [];
    const onNightWorkerLine = (e) => events.push(e);

    // Night worker ignores a rejected vehicle outside the tighter rejectPullUp radius (e.g. 8.5m)
    // or moving faster than slow pull-up speed (e.g. 3.8 m/s).
    manager.update(0.1, {
      players: [{ id: "p1", x: worker.x + 8.5, z: worker.z, speed: 0, vehicle: { modelId: "beachBuggy", x: worker.x + 8.5, z: worker.z } }],
      onNightWorkerLine,
    });
    expect(worker.pose).not.toBe("reject");
    expect(events.filter((e) => e.kind === "reject")).toHaveLength(0);

    manager.update(0.1, {
      players: [{ id: "p1", x: worker.x + 5, z: worker.z, speed: 3.8, vehicle: { modelId: "beachBuggy", x: worker.x + 5, z: worker.z } }],
      onNightWorkerLine,
    });
    expect(worker.pose).not.toBe("reject");
    expect(events.filter((e) => e.kind === "reject")).toHaveLength(0);

    // Spawn 20 ambient civilian companions near a slow buggy: only a minority react,
    // and passive rejects emit zero text lines (leaving the reaction to disgusted face emojis).
    const civilians = [];
    for (let i = 0; i < 20; i++) {
      const npc = manager.spawnNpc({ presetId: "lucia_casual", routineId: "stroll", x: 30, z: 0 });
      npc.civilianCompanion = true;
      civilians.push(npc);
    }
    events.length = 0;
    manager.update(0.1, {
      players: [{ id: "p2", x: 30 + NIGHT_WORKER_RADII.rejectPullUp - 1, z: 0, speed: 0, vehicle: { modelId: "beachBuggy", x: 35, z: 0 } }],
      onNightWorkerLine,
    });
    const rejectingCivilians = civilians.filter((n) => n.pose === "reject").length;
    expect(rejectingCivilians).toBeGreaterThan(0);
    expect(rejectingCivilians).toBeLessThan(14);
    expect(events.filter((e) => e.kind === "reject")).toHaveLength(0);

    // Honking at a civilian in a rejected buggy still gets a reaction and a line.
    manager.update(0.1, {
      players: [{ id: "p2", x: 35, z: 0, speed: 0, honking: true, vehicle: { modelId: "beachBuggy", x: 35, z: 0 } }],
      onNightWorkerLine,
    });
    expect(civilians.every((n) => n.pose === "reject")).toBe(true);
    expect(events.some((e) => e.kind === "reject" && e.reason === "roofless")).toBe(true);
  });

  test("pedestrians react once while a car stays nearby, even as its speed changes", () => {
    const map = {
      terrain: { polygon: [[-100, -100], [100, -100], [100, 100], [-100, 100]] },
      roads: { paths: [] },
      objects: [{ id: "club-1", assetType: "house:rh-club", pos: [0, 0, 0], rotY: 0 }],
    };
    const manager = new NpcManager({ map, seed: 13 });
    manager.syncNightWorkers(true);
    const worker = manager.npcs[0];
    registerRoutine({ id: "test_social_walk", create(npc) { npc.routineState = {}; }, step(npc, dt) { npc.x += dt * 0.1; npc.pose = "walk"; } });
    const civilian = manager.spawnNpc({ presetId: "lucia_casual", routineId: "test_social_walk", x: 30, z: 0 });
    civilian.civilianCompanion = true;
    const players = [
      { id: "worker-driver", x: worker.x + 3, z: worker.z, speed: 0, vehicle: { modelId: "chevette" } },
      { id: "civilian-driver", x: 33, z: 0, speed: 0, honking: true, vehicle: { modelId: "chevette" } },
    ];
    manager.update(0.1, { players });
    expect(worker.pose).toBe("reject");
    expect(civilian.pose).toBe("reject");
    players[1].honking = false;
    for (let i = 0; i < 50; i++) manager.update(0.1, { players });
    expect(worker.pose).not.toBe("reject");
    expect(civilian.pose).not.toBe("reject");
    expect(civilian.x).toBeGreaterThan(30);
    players[0].speed = players[1].speed = 8;
    manager.update(0.1, { players });
    players[0].speed = players[1].speed = 0;
    players[1].honking = true;
    manager.update(0.1, { players });
    expect(worker.pose).not.toBe("reject");
    expect(civilian.pose).not.toBe("reject");
    players[1].x = 90;
    manager.update(0.1, { players });
    players[1].x = civilian.x + 3;
    manager.update(0.1, { players });
    expect(civilian.pose).toBe("reject");
  });
});
