import { describe, expect, test } from "bun:test";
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
  test("xp to next level follows 100 * level^1.35", () => {
    expect(xpToNextLevel(1)).toBe(100);
    expect(xpToNextLevel(2)).toBe(Math.round(100 * 2 ** 1.35));
    expect(xpToNextLevel(10)).toBe(Math.round(100 * 10 ** 1.35));
    expect(xpToNextLevel(5)).toBeGreaterThan(xpToNextLevel(4));
  });

  test("level derives from banked points", () => {
    expect(levelFromPoints(0)).toBe(1);
    expect(levelFromPoints(99)).toBe(1);
    expect(levelFromPoints(100)).toBe(2);
    expect(levelFromPoints(totalXpForLevel(6))).toBe(6);
    expect(levelFromPoints(totalXpForLevel(15))).toBe(15);
    expect(levelFromPoints(-50)).toBe(1);
  });

  test("progress reports into/needed/fraction", () => {
    const p = levelProgress(150);
    expect(p.level).toBe(2);
    expect(p.into).toBe(50);
    expect(p.needed).toBe(xpToNextLevel(2));
    expect(p.fraction).toBeCloseTo(50 / xpToNextLevel(2));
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
    expect(s.points).toBe(35);
    expect(s.spree).toBe(0);
    expect(s.counters.missions).toBe(1);
    expect(s.counters.fares).toBe(1);
  });

  test("level-up event carries cash bonus $100 x new level", () => {
    const s = createCrimeState({ points: 90 });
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
