/**
 * Per-player NPC relationship state: pure transition rules, shared by the
 * server (authoritative) and tests. Dating/marriage stages plug in here
 * later; the game stays the brain, any future LLM is only the mouth.
 *
 * Stages: stranger -> talking -> friend. Talking builds affection/trust/
 * respect slowly with a cooldown so it cannot be spam-farmed in a minute:
 * a talk only *counts* (gains + talkCount) once per TALK_COOLDOWN_MS per
 * NPC; talks inside the cooldown still return a line, just no progress.
 */

export const RELATIONSHIP_STAGES = ["stranger", "talking", "friend"];
export const COMPANION_RELATIONSHIP_STATUSES = Object.freeze(["stranger", "acquaintance", "fling", "dating", "exclusive"]);
export const TALK_COOLDOWN_MS = 60_000;
export const TALK_RANGE = 4.5; // metres, server-validated proximity
const MAX_MEMORIES = 12;

// Affection thresholds for stage promotion (friend also needs trust).
const FRIEND_AFFECTION = 30;
const FRIEND_TRUST = 15;

export function defaultNpcState(npcId) {
  return {
    npcId,
    stage: "stranger",
    affection: 0,
    trust: 0,
    respect: 0,
    storyStep: 0,
    flags: {},
    memories: [],
    talkCount: 0,
    lastTalkedAt: 0,
    lastLine: null,
  };
}

export function stageFor(state) {
  if (state.talkCount === 0) return "stranger";
  if (state.affection >= FRIEND_AFFECTION && state.trust >= FRIEND_TRUST) return "friend";
  return "talking";
}

export function companionRelationshipStatus(state) {
  const flags = state?.flags ?? {};
  const datesCompleted = Number(flags.datesCompleted) || 0;
  if (flags.homeVisit === true || datesCompleted >= 2) return "exclusive";
  if (datesCompleted >= 1 || ["diner_date", "bar_date", "shop_date"].includes(flags.companionMemory)) return "dating";
  if (flags.gotNumber === true || flags.companionRide === true) return "fling";
  if ((state?.talkCount || 0) > 0 || (state?.affection || 0) > 0) return "acquaintance";
  return "stranger";
}

/** Hearts 0-5 for UI, from affection 0-100. */
export function heartsFor(state) {
  return Math.max(0, Math.min(5, Math.round((state?.affection ?? 0) / 20)));
}

/**
 * Apply one talk. Returns { state, counted, stageBefore, stageAfter }.
 * `now` is injected for tests. Gains shrink as affection grows so reaching
 * friend takes a handful of real conversations across sessions, not clicks.
 */
export function applyTalk(prev, now = Date.now()) {
  const state = { ...defaultNpcState(prev?.npcId), ...prev };
  const stageBefore = stageFor(state);
  const counted = now - (state.lastTalkedAt || 0) >= TALK_COOLDOWN_MS || state.talkCount === 0;
  if (counted) {
    const falloff = state.affection >= 60 ? 1 : state.affection >= 30 ? 2 : 4;
    state.affection = Math.min(100, state.affection + falloff);
    state.trust = Math.min(100, state.trust + 2);
    state.respect = Math.min(100, state.respect + 1);
    state.talkCount += 1;
    state.lastTalkedAt = now;
    if (state.talkCount === 1) {
      state.memories = [...state.memories, "First met you in person."].slice(-MAX_MEMORIES);
    }
  }
  state.stage = stageFor(state);
  if (state.stage !== stageBefore && state.stage === "friend") {
    state.memories = [...state.memories, "Became friends with you."].slice(-MAX_MEMORIES);
  }
  return { state, counted, stageBefore, stageAfter: state.stage };
}

/** Record a memory (mission done for them, gift, betrayal...) capped FIFO. */
export function addMemory(state, text) {
  const clean = String(text ?? "").trim().slice(0, 140);
  if (!clean) return state;
  return { ...state, memories: [...(state.memories ?? []), clean].slice(-MAX_MEMORIES) };
}
