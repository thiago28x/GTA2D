import { describe, expect, test } from "bun:test";
import { RESPONSE } from "../../shared/police.js";
import {
  CRIME,
  applyCrime,
  applyJob,
  bankSpree,
  createCrimeState,
  crimeAward,
  crimeSnapshot,
  heatMultiplier,
  levelFromPoints,
  levelProgress,
  loseHalfSpree,
  streakMultiplier,
  titleForLevel,
  totalXpForLevel,
  xpToNextLevel,
} from "../../shared/crime-levels.js";

describe("crime leveling curve", () => {
  test("xp to next level follows 15 * level^1.45 (10% scale)", () => {
    expect(xpToNextLevel(1)).toBe(15);
    expect(xpToNextLevel(2)).toBe(Math.round(15 * 2 ** 1.45));
    expect(xpToNextLevel(10)).toBe(Math.round(15 * 10 ** 1.45));
    expect(xpToNextLevel(5)).toBeGreaterThan(xpToNextLevel(4));
  });

  test("level derives from banked points", () => {
    expect(levelFromPoints(0)).toBe(1);
    expect(levelFromPoints(14)).toBe(1);
    expect(levelFromPoints(15)).toBe(2);
    expect(levelFromPoints(totalXpForLevel(6))).toBe(6);
    expect(levelFromPoints(totalXpForLevel(15))).toBe(15);
    expect(levelFromPoints(-50)).toBe(1);
  });

  test("progress reports into/needed/fraction", () => {
    const p = levelProgress(20);
    expect(p.level).toBe(2);
    expect(p.into).toBe(5);
    expect(p.needed).toBe(xpToNextLevel(2));
    expect(p.fraction).toBeCloseTo(5 / xpToNextLevel(2));
  });

  test("rank titles unlock every ~5 levels", () => {
    expect(titleForLevel(1)).toBe("Petty Thug");
    expect(titleForLevel(5)).toBe("Petty Thug");
    expect(titleForLevel(6)).toBe("Street Punk");
    expect(titleForLevel(11)).toBe("Hustler");
    expect(titleForLevel(16)).toBe("Enforcer");
    expect(titleForLevel(21)).toBe("Made Man");
    expect(titleForLevel(26)).toBe("Capo");
    expect(titleForLevel(31)).toBe("Kingpin");
    expect(titleForLevel(99)).toBe("Kingpin");
  });
});

describe("heat and streak multipliers", () => {
  test("heat scales x1 at 1 star to x3 at 5 stars", () => {
    expect(heatMultiplier(0)).toBe(1);
    expect(heatMultiplier(1)).toBe(1);
    expect(heatMultiplier(3)).toBe(2);
    expect(heatMultiplier(5)).toBe(3);
    expect(heatMultiplier(9)).toBe(3);
  });

  test("streak adds +10% per chained crime, capped at +100%", () => {
    expect(streakMultiplier(0)).toBe(1);
    expect(streakMultiplier(1)).toBeCloseTo(1.1);
    expect(streakMultiplier(10)).toBe(2);
    expect(streakMultiplier(50)).toBe(2);
  });

  test("crime award combines base, heat and streak", () => {
    expect(crimeAward("runOver", 1, 0)).toBe(1);
    expect(crimeAward("killNpc", 1, 0)).toBe(3);
    expect(crimeAward("killPolice", 5, 0)).toBe(15);
    expect(crimeAward("killNpc", 5, 10)).toBe(18);
  });
});

describe("spree pool banking", () => {
  test("crimes fill the pool, escape banks it plus per-star bonus", () => {
    const s = createCrimeState();
    applyCrime(s, "killNpc", { stars: 1, now: 0 });
    applyCrime(s, "carjack", { stars: 1, now: 5 });
    expect(s.spree).toBeGreaterThan(0);
    expect(s.points).toBe(0);
    const pool = s.spree;
    const events = bankSpree(s, 2, { now: 20 });
    expect(s.spree).toBe(0);
    expect(s.points).toBe(pool + 2 * CRIME.points.escapePerStar);
    expect(s.counters.escapes).toBe(1);
    expect(s.counters.kills).toBe(1);
    expect(s.counters.carsStolen).toBe(1);
    expect(events[0].kind).toBe("escape");
  });

  test("busted loses half the pool, banks the rest, never loses level", () => {
    const s = createCrimeState({ points: totalXpForLevel(3) });
    s.spree = 41;
    const events = loseHalfSpree(s, "BUSTED");
    expect(events[0].lost).toBe(20);
    expect(s.points).toBe(totalXpForLevel(3) + 21);
    expect(levelFromPoints(s.points)).toBeGreaterThanOrEqual(3);
    expect(s.counters.arrests).toBe(1);
  });

  test("streak chains inside 10s and resets after", () => {
    const s = createCrimeState();
    applyCrime(s, "runOver", { stars: 1, now: 0 });
    expect(s.streak).toBe(0);
    applyCrime(s, "runOver", { stars: 1, now: 9 });
    expect(s.streak).toBe(1);
    applyCrime(s, "runOver", { stars: 1, now: 30 });
    expect(s.streak).toBe(0);
  });

  test("per-minute cap stops farming", () => {
    const s = createCrimeState();
    for (let i = 0; i < 100; i++) applyCrime(s, "killPolice", { stars: 5, now: i * 0.1 });
    expect(s.spree).toBeLessThanOrEqual(CRIME.perMinuteCap);
    // After the minute rolls over, crimes pay again.
    const before = s.spree;
    applyCrime(s, "killNpc", { stars: 1, now: 120 });
    expect(s.spree).toBeGreaterThan(before);
  });
});

describe("jobs and level-ups", () => {
  test("mission and fare bank instantly with counters", () => {
    const s = createCrimeState();
    applyJob(s, "mission", { now: 0 });
    applyJob(s, "fare", { now: 1 });
    expect(s.points).toBe(4); // mission 3 + fare 1
    expect(s.spree).toBe(0);
    expect(s.counters.missions).toBe(1);
    expect(s.counters.fares).toBe(1);
  });

  test("level-up event carries cash bonus $100 x new level", () => {
    const s = createCrimeState({ points: 13 });
    const events = applyJob(s, "mission", { now: 0 });
    const up = events.find((e) => e.kind === "levelUp");
    expect(up.level).toBe(2);
    expect(up.cash).toBe(200);
    expect(up.title).toBe("Petty Thug");
  });

  test("snapshot drains events once", () => {
    const s = createCrimeState();
    applyJob(s, "fare", { now: 0 });
    const first = crimeSnapshot(s);
    expect(first.events.length).toBe(1);
    expect(first.level).toBe(1);
    const second = crimeSnapshot(s);
    expect(second.events).toBeUndefined();
  });
});

import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { getMainRoadZ } from "../../shared/island-math.js";
import { VEHICLE_STATE } from "../../shared/protocol.js";

describe("crime leveling in the room (server-authoritative)", () => {
  async function setup(options = {}) {
    const store = createStore();
    const room = new GameRoom({ store, trafficCount: 0, ...options });
    const { player: p, welcomePayload } = await room.addPlayer({ id: "p", username: "Driver" });
    Object.assign(p, { x: 0, z: getMainRoadZ(0), heading: Math.PI / 2 });
    room.police.people.npcs.length = 0;
    return { room, p, store, welcomePayload };
  }

  test("welcome carries crime state, snapshot drains popup events", async () => {
    const { room, p, welcomePayload } = await setup();
    expect(welcomePayload.crime.level).toBe(1);
    expect(welcomePayload.crime.title).toBe("Petty Thug");
    room.awardJob(p, true);
    const snap = room.buildSnapshotFor(p.id).snapshot;
    expect(snap.crime.points).toBe(1);
    expect(snap.crime.events[0].kind).toBe("fare");
    expect(room.buildSnapshotFor(p.id).snapshot.crime.events).toBeUndefined();
  });

  test("legacy/admin level never seeds points (level-69 leaderboard bug)", async () => {
    const store = createStore();
    await store.loadOrCreatePlayer({
      id: "p", username: "Tuffy", spawn: { x: 0, z: 0, heading: 0 }, vehicleModel: "redHatchback",
    });
    store.players.get("p").level = 69; // pre-crime-leveling admin/test level
    const room = new GameRoom({ store, trafficCount: 0 });
    const { player: p, welcomePayload } = await room.addPlayer({ id: "p", username: "Tuffy" });
    expect(p.crime.points).toBe(0);
    expect(p.level).toBe(1);
    expect(welcomePayload.crime.points).toBe(0);
  });

  test("carjack fills spree pool, escape banks it with bonus and persists", async () => {
    const { room, p, store } = await setup({
      parkedVehicles: [{ x: 0, z: getMainRoadZ(0), heading: Math.PI / 2, modelId: "redHatchback" }],
    });
    const car = room.vehicles.get(1);
    car.state = VEHICLE_STATE.TRAFFIC;
    Object.assign(car, { x: p.x, z: p.z });
    expect(room.handleVehicleEnter(p.id, car.netId).ok).toBe(true);
    expect(p.crime.spree).toBe(1);
    expect(p.crime.counters.carsStolen).toBe(1);
    room.police.report(p, RESPONSE[0][0] - p.law.points);
    room.police.clear(p, "ESCAPED");
    expect(p.crime.spree).toBe(0);
    expect(p.crime.points).toBe(1 + 1); // pool + 1 star escape bonus
    await p.crimeSavePending;
    const saved = await store.loadOrCreatePlayer({
      id: "p", username: "Driver", spawn: { x: 0, z: 0, heading: 0 }, vehicleModel: "redHatchback",
    });
    expect(saved.crime.points).toBe(2);
    expect(saved.crime.counters.escapes).toBe(1);
  });

  test("busted loses half the pool and pays level-up cash once", async () => {
    const { room, p } = await setup();
    p.crime.points = 14;
    p.crime.spree = 4;
    room.police.report(p, RESPONSE[1][0]);
    room.police.clear(p, "BUSTED");
    expect(p.crime.points).toBe(16); // 14 + half of 4
    expect(p.level).toBe(2);
    await p.levelUpPending;
    await p.finePending;
    // $500 start + $200 level-up bonus - fine (2 stars = $50)
    expect(p.money).toBe(650);
  });

  test("shooting an NPC dead awards kill points into the pool", async () => {
    const { room, p } = await setup();
    const n = room.police.people.spawnNpc({ x: 3, z: p.z, routineId: "stroll" });
    n.hp = 1;
    expect(room.handleAttack(p.id, { weaponId: "pistol", heading: p.heading })).toBe(true);
    expect(p.kills).toBe(1);
    expect(p.crime.spree).toBe(3);
    expect(p.crime.counters.kills).toBe(1);
  });
});

import { createLeaderboardService } from "../services/leaderboard-service.js";

describe("Most Wanted leaderboard", () => {
  test("top 10 by points with public fields only, cached", async () => {
    const store = createStore();
    for (let i = 0; i < 12; i++) {
      const id = `u${i}`;
      await store.loadOrCreatePlayer({
        id, username: `Driver${i}`, spawn: { x: 0, z: 0, heading: 0 }, vehicleModel: "redHatchback",
      });
      await store.saveCrimeStats(id, {
        points: (i + 1) * 100,
        level: 1,
        counters: { kills: i, missions: i, fares: 0, arrests: 0, escapes: 0, carsStolen: 0 },
      });
    }
    let queries = 0;
    const counting = { getLeaderboard: (n) => { queries++; return store.getLeaderboard(n); } };
    const service = createLeaderboardService(counting);
    const board = await service.getBoard();
    expect(board.entries.length).toBe(10);
    expect(board.entries[0]).toMatchObject({ rank: 1, name: "Driver11", points: 1200, kills: 11 });
    expect(board.entries[0].level).toBe(levelFromPoints(1200));
    expect(board.entries[0].title).toBe(titleForLevel(board.entries[0].level));
    expect(Object.keys(board.entries[0]).sort()).toEqual(
      ["kills", "level", "missions", "money", "name", "points", "rank", "title"],
    );
    await service.getBoard();
    expect(queries).toBe(1); // 60s cache
  });

  test("empty board when nobody has points", async () => {
    const service = createLeaderboardService(createStore());
    expect((await service.getBoard()).entries).toEqual([]);
  });
});
