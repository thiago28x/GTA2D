import { BOARD_SEAT_MS } from "./boarding-timing.js";
// Dockside Drop opening sequence: meet Redban in person, take his van,
// get loaded at the fish packing warehouse, then deliver against the clock.
// The room authority (shared/room-dockside.js) owns the van identity; this
// module owns the stage state machine so it can be unit-tested headless.

export const DOCKSIDE_STAGES = Object.freeze(["meet", "van", "load", "delivery"]);

// Redban's introduction. He is the boss behind several later jobs, so the
// first meeting establishes who he is, why he trusts the player, and what
// the run is — in person, not over text.
export const REDBAN_INTRO_LINES = Object.freeze([
  { line: "I'm Redban Sunburn. Take my van to Citrus Fish Packing. Travis rides with you. My stuff gets to Sundial cold or nobody gets paid.", durationMs: 5800 },
]);
export const REDBAN_LOADED_LINE = "Package is in. Sundial Bait & Ice — clock's ticking, kid.";
export const WORKER_LOAD_LINE = "Leave it running. I'm riding shotgun.";

export const TALK_RANGE = 3.4;
export const TALK_LEAVE_RANGE = 8;
// Worker sequence: walk crate to the van, load pause, sprint around and board.
export const LOAD_WALK_MS = 3400;
export const LOAD_PAUSE_MS = 1400;
export const LOAD_SPRINT_MS = 560;
export const LOAD_TOTAL_MS = LOAD_WALK_MS + LOAD_PAUSE_MS + LOAD_SPRINT_MS + BOARD_SEAT_MS + 250;
export const UNLOAD_MS = 1400;
const STOPPED_SPEED = 0.7;
const DRIVE_OFF_SPEED = 4;

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function docksideRunState(stage) {
  return { stage, phase: "waiting", phaseStartedAt: 0, lineIndex: 0, caption: null, stoppedMs: 0 };
}

function setCaption(state, id, line, now, durationMs, speaker = "redban") {
  state.caption = { id, line, speaker, startedAt: now, durationMs };
}

/**
 * Advance one dockside stage. ctx: { now, target, drivingVan, vanSpeed,
 * vanPos, timeLimitSec, elapsedSec }. Returns { complete, changed, failure }.
 * `changed` means the client needs a fresh mission state (caption/phase).
 */
export function stepDocksideStage(player, run, stage, ctx) {
  const state = run.dockside?.stage === stage ? run.dockside : (run.dockside = docksideRunState(stage));
  const { now, target } = ctx;

  if (stage === "meet") {
    // Old same-version checkpoints could be partway through the former
    // four-box introduction. Restart its one short box, rather than
    // indexing a removed line or skipping the stage.
    if (!Number.isInteger(state.lineIndex) || state.lineIndex < 0 || state.lineIndex >= REDBAN_INTRO_LINES.length) {
      state.lineIndex = 0;
      state.phase = "waiting";
      state.caption = null;
      state.phaseStartedAt = 0;
    }
    const near = player.mode === "foot" && target && dist(player, target) <= TALK_RANGE;
    if (state.phase === "talking" && !state.caption) state.phase = "waiting"; // restored visit
    if (state.phase === "waiting") {
      if (!near) return {};
      state.phase = "talking";
      state.phaseStartedAt = now;
      const { line, durationMs } = REDBAN_INTRO_LINES[state.lineIndex];
      setCaption(state, "dockside:intro:" + state.lineIndex, (state.lineIndex === 0 && run.mission?.docksideDialogue?.intro) || line, now, durationMs);
      return { changed: true };
    }
    // Talking: walking away pauses the conversation where it left off.
    if (player.mode !== "foot" || (target && dist(player, target) > TALK_LEAVE_RANGE)) {
      state.phase = "waiting";
      state.caption = null;
      return { changed: true };
    }
    const current = REDBAN_INTRO_LINES[state.lineIndex];
    if (now - state.phaseStartedAt < current.durationMs) return {};
    state.lineIndex += 1;
    if (state.lineIndex >= REDBAN_INTRO_LINES.length) {
      state.caption = null;
      return { complete: true, changed: true };
    }
    state.phaseStartedAt = now;
    const next = REDBAN_INTRO_LINES[state.lineIndex];
    setCaption(state, "dockside:intro:" + state.lineIndex, next.line, now, next.durationMs);
    return { changed: true };
  }

  if (stage === "van") {
    return ctx.drivingVan ? { complete: true, changed: true } : {};
  }

  if (stage === "load") {
    const inZone = ctx.drivingVan && target && ctx.vanPos && dist(ctx.vanPos, target) <= target.radius;
    if (state.phase === "waiting") {
      // The van must actually stop at the dock — touching the zone at
      // speed never starts the loading sequence.
      if (!inZone || Math.abs(ctx.vanSpeed ?? 99) > STOPPED_SPEED) {
        state.stoppedMs = 0;
        return {};
      }
      state.stoppedMs += ctx.dtMs ?? 50;
      if (state.stoppedMs < 500) return {};
      state.phase = "loading";
      state.phaseStartedAt = now;
      state.stoppedMs = 0;
      setCaption(state, "dockside:loading", run.mission?.docksideDialogue?.loading ?? WORKER_LOAD_LINE, now, 3600, "worker");
      return { changed: true };
    }
    // Loading: driving off resets the sequence; the worker takes the
    // crate back and waits for the van to stop at the dock again.
    const droveOff = !ctx.drivingVan || !ctx.vanPos
      || dist(ctx.vanPos, target) > target.radius + 5
      || Math.abs(ctx.vanSpeed ?? 0) > DRIVE_OFF_SPEED;
    if (droveOff) {
      state.phase = "waiting";
      state.caption = null;
      state.stoppedMs = 0;
      return { changed: true };
    }
    if (now - state.phaseStartedAt >= LOAD_TOTAL_MS) {
      state.caption = null; // The next objective gives the destination; do not repeat it in another box.
      return { complete: true, changed: true };
    }
    return {};
  }

  if (stage === "delivery") {
    if (ctx.timeLimitSec !== undefined && ctx.elapsedSec >= ctx.timeLimitSec) {
      return { failure: "timeout", changed: true };
    }
    const inZone = ctx.chaseResolved !== false && ctx.drivingVan && target && ctx.vanPos && dist(ctx.vanPos, target) <= target.radius;
    if (!inZone || Math.abs(ctx.vanSpeed ?? 99) > STOPPED_SPEED) {
      if (state.phase !== "waiting") {
        state.phase = "waiting";
        state.stoppedMs = 0;
        return { changed: true };
      }
      state.stoppedMs = 0;
      return {};
    }
    if (state.phase === "waiting") {
      state.phase = "unloading";
      state.phaseStartedAt = now;
      return { changed: true };
    }
    if (now - state.phaseStartedAt >= UNLOAD_MS) return { complete: true, changed: true };
    return {};
  }

  return {};
}
