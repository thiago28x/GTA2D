// Crime leveling — one config table drives the whole system.
// Tuning the game = editing numbers here. Used by server (authoritative
// awards) and client (XP bar / titles), so keep it dependency-free.
//
// Core idea: crimes earn points into an unbanked "spree pool" while wanted.
// Escape the police and the pool banks permanently (+ escape bonus per star).
// Get busted/wasted and half the pool is lost, the other half banks.
// Banked points are never lost and levels never go down — punishment is
// fear of losing the pool, not lost progress. Jobs (missions/fares) bank
// instantly with no wanted level needed.

export const CRIME = {
  // Base points per action, before heat/streak multipliers.
  points: {
    runOver: 1, // hit a pedestrian with a vehicle (not a kill)
    carjack: 1, // steal / carjack a vehicle
    destroyVehicle: 2, // wreck a vehicle
    killNpc: 3,
    killPolice: 5,
    escapePerStar: 1, // banked on escape, per wanted star escaped
    mission: 3, // banks instantly
    fare: 1, // taxi fare, banks instantly, repeatable
  },
  labels: {
    runOver: "Run over",
    carjack: "Car stolen",
    destroyVehicle: "Vehicle wrecked",
    killNpc: "Kill",
    killPolice: "Officer down",
    escape: "Escaped",
    mission: "Mission complete",
    fare: "Fare complete",
    busted: "Busted",
  },
  // Which lifetime counter each action increments.
  counters: {
    killNpc: "kills",
    killPolice: "kills",
    carjack: "carsStolen",
    mission: "missions",
    fare: "fares",
  },
  // Heat multiplier: x1 at 1 star scaling linearly to x3 at 5 stars.
  heat: { minStars: 1, maxStars: 5, minMult: 1, maxMult: 3 },
  // Streak: crimes chained within the window add +10% each, capped at +100%.
  streak: { windowSec: 10, step: 0.1, cap: 1 },
  // Anti-farm: max points (spree + job) earnable per rolling minute.
  // Whole system scaled to 10% (Thiago, 2026-12-20): totals were hitting
  // millions. Crime base values are already minimal units (1-5), so the
  // scale lands on curve/cap/jobs; migration 014 divides stored totals.
  perMinuteCap: 9,
  // XP needed to go from `level` to `level + 1` = round(base * level^exponent).
  // Pacing targets: Lv3 (island 2) ~56 pts, Lv15 (island 5) ~4.3k,
  // Lv31 Kingpin ~26.5k — hours-to-weeks of play, not one rampage.
  curve: { base: 15, exponent: 1.45 },
  // Cash paid on level-up, per new level reached.
  levelUpCashPerLevel: 100,
  // Rank titles by minimum level, ascending.
  titles: [
    [1, "Petty Thug"],
    [6, "Street Punk"],
    [11, "Hustler"],
    [16, "Enforcer"],
    [21, "Made Man"],
    [26, "Capo"],
    [31, "Kingpin"],
  ],
};

export const COUNTER_KEYS = ["kills", "missions", "fares", "arrests", "escapes", "carsStolen"];

export function xpToNextLevel(level) {
  const lvl = Math.max(1, Math.floor(level) || 1);
  return Math.round(CRIME.curve.base * lvl ** CRIME.curve.exponent);
}

/** Total banked points required to BE `level` (level 1 = 0 points). */
export function totalXpForLevel(level) {
  let total = 0;
  for (let lvl = 1; lvl < Math.max(1, Math.floor(level) || 1); lvl++) total += xpToNextLevel(lvl);
  return total;
}

/** Level is always derived from banked points — single source of truth. */
export function levelFromPoints(points) {
  let remaining = Math.max(0, Math.floor(Number(points) || 0));
  let level = 1;
  while (remaining >= xpToNextLevel(level)) {
    remaining -= xpToNextLevel(level);
    level++;
  }
  return level;
}

export function titleForLevel(level) {
  let title = CRIME.titles[0][1];
  for (const [minLevel, name] of CRIME.titles) {
    if (level >= minLevel) title = name;
  }
  return title;
}

/** Progress within the current level, for XP bars. */
export function levelProgress(points) {
  const total = Math.max(0, Math.floor(Number(points) || 0));
  const level = levelFromPoints(total);
  const into = total - totalXpForLevel(level);
  const needed = xpToNextLevel(level);
  return {
    level,
    title: titleForLevel(level),
    points: total,
    into,
    needed,
    fraction: needed > 0 ? Math.min(1, into / needed) : 0,
  };
}

export function heatMultiplier(stars) {
  const { minStars, maxStars, minMult, maxMult } = CRIME.heat;
  const s = Math.max(minStars, Math.min(maxStars, Math.floor(stars) || minStars));
  if (maxStars === minStars) return maxMult;
  return minMult + ((s - minStars) / (maxStars - minStars)) * (maxMult - minMult);
}

export function streakMultiplier(streak) {
  const bonus = Math.min(CRIME.streak.cap, Math.max(0, streak) * CRIME.streak.step);
  return 1 + bonus;
}

/** Points a crime is worth right now, before the per-minute cap. */
export function crimeAward(kind, stars, streak) {
  const base = CRIME.points[kind] ?? 0;
  if (!base) return 0;
  return Math.max(1, Math.round(base * heatMultiplier(stars) * streakMultiplier(streak)));
}

function emptyCounters(saved = {}) {
  const counters = {};
  for (const key of COUNTER_KEYS) counters[key] = Math.max(0, Math.floor(Number(saved[key]) || 0));
  return counters;
}

/**
 * Runtime crime state for one player. `points` is banked/permanent;
 * `spree` is the unbanked pool at risk while wanted.
 */
export function createCrimeState(saved = {}) {
  return {
    points: Math.max(0, Math.floor(Number(saved.points) || 0)),
    spree: 0,
    streak: 0,
    lastCrimeAt: -Infinity,
    minuteWindow: [], // [{ at, amount }] for the anti-farm cap
    counters: emptyCounters(saved.counters),
    events: [], // drained into snapshots for client popups/toasts
  };
}

function capAllowance(state, now) {
  state.minuteWindow = state.minuteWindow.filter((e) => now - e.at < 60);
  const used = state.minuteWindow.reduce((sum, e) => sum + e.amount, 0);
  return Math.max(0, CRIME.perMinuteCap - used);
}

function recordCapped(state, now, amount) {
  if (amount > 0) state.minuteWindow.push({ at: now, amount });
}

function levelUpEvent(state, levelBefore) {
  const progress = levelProgress(state.points);
  if (progress.level <= levelBefore) return null;
  let cash = 0;
  for (let lvl = levelBefore + 1; lvl <= progress.level; lvl++) {
    cash += CRIME.levelUpCashPerLevel * lvl;
  }
  return { kind: "levelUp", level: progress.level, title: progress.title, cash };
}

/**
 * Award a crime into the spree pool. Caller must have already reported the
 * crime to police (so `stars` reflects the new heat). Returns the event
 * pushed for the client, or null if capped/unknown.
 */
export function applyCrime(state, kind, { stars = 1, now = 0 } = {}) {
  if (!(kind in CRIME.points) || kind === "mission" || kind === "fare") return null;
  const chained = now - state.lastCrimeAt <= CRIME.streak.windowSec;
  state.streak = chained ? state.streak + 1 : 0;
  state.lastCrimeAt = now;
  const amount = Math.min(crimeAward(kind, stars, state.streak), capAllowance(state, now));
  const counter = CRIME.counters[kind];
  if (counter) state.counters[counter]++;
  if (amount <= 0) return null;
  recordCapped(state, now, amount);
  state.spree += amount;
  const event = {
    kind,
    label: CRIME.labels[kind] ?? kind,
    amount,
    spree: state.spree,
    streak: state.streak,
    stars,
  };
  state.events.push(event);
  return event;
}

/** Bank a job reward (mission/fare) instantly. Returns events pushed. */
export function applyJob(state, kind, { now = 0 } = {}) {
  if (kind !== "mission" && kind !== "fare") return [];
  const levelBefore = levelFromPoints(state.points);
  const amount = Math.min(CRIME.points[kind], capAllowance(state, now));
  const counter = CRIME.counters[kind];
  if (counter) state.counters[counter]++;
  const events = [];
  if (amount > 0) {
    recordCapped(state, now, amount);
    state.points += amount;
    events.push({ kind, label: CRIME.labels[kind], amount, banked: true });
  }
  const up = levelUpEvent(state, levelBefore);
  if (up) events.push(up);
  state.events.push(...events);
  return events;
}

/** Escape: bank the whole spree pool plus the per-star escape bonus. */
export function bankSpree(state, stars, { now = 0 } = {}) {
  const levelBefore = levelFromPoints(state.points);
  const bonus = CRIME.points.escapePerStar * Math.max(0, Math.floor(stars) || 0);
  const banked = state.spree + bonus;
  state.points += banked;
  state.spree = 0;
  state.streak = 0;
  state.counters.escapes++;
  const events = [];
  if (banked > 0) {
    events.push({
      kind: "escape",
      label: CRIME.labels.escape,
      amount: banked,
      bonus,
      stars,
      banked: true,
    });
  }
  const up = levelUpEvent(state, levelBefore);
  if (up) events.push(up);
  state.events.push(...events);
  return events;
}

/**
 * Busted/wasted: half the unbanked pool is lost, the other half banks.
 * Banked points and level are untouched.
 */
export function loseHalfSpree(state, outcome = "BUSTED") {
  const levelBefore = levelFromPoints(state.points);
  const lost = Math.floor(state.spree / 2);
  const banked = state.spree - lost;
  state.points += banked;
  state.spree = 0;
  state.streak = 0;
  state.counters.arrests++;
  const events = [];
  if (lost > 0 || banked > 0) {
    events.push({
      kind: "busted",
      label: outcome === "WASTED" ? "Wasted" : CRIME.labels.busted,
      amount: banked,
      lost,
      banked: true,
    });
  }
  const up = levelUpEvent(state, levelBefore);
  if (up) events.push(up);
  state.events.push(...events);
  return events;
}

/** Client-facing view: progress, pool, counters, and drained popup events. */
export function crimeSnapshot(state, { drainEvents = true } = {}) {
  const progress = levelProgress(state.points);
  const events = drainEvents ? state.events.splice(0) : [...state.events];
  return {
    points: progress.points,
    spree: state.spree,
    streak: state.streak,
    level: progress.level,
    title: progress.title,
    into: progress.into,
    needed: progress.needed,
    fraction: Math.round(progress.fraction * 1000) / 1000,
    counters: { ...state.counters },
    ...(events.length ? { events } : {}),
  };
}
