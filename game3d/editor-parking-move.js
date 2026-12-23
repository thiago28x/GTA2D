import { localOffsetToWorldSpot } from "../shared/parking-spots.js";

// Pixel threshold keeps normal click-to-pick independent from click-and-drag.
export const PARKING_DRAG_THRESHOLD = 5;
export function movedEnough(start, current) {
  return Math.hypot(current.x - start.x, current.y - start.y) >= PARKING_DRAG_THRESHOLD;
}

export function mapToParkingOffset(transform, x, z) {
  const dx = x - transform.pos[0], dz = z - transform.pos[2];
  const c = Math.cos(transform.rotY), s = Math.sin(transform.rotY), scale = transform.scale || 1;
  return [(dx * c - dz * s) / scale, (dx * s + dz * c) / scale].map(n => Math.round(n * 100) / 100);
}

export function createMapParkingMove({ startContext, pointAt, evaluate, paint, clearPaint, showPicker, commit, setStatus }) {
  let state = null, frame = 0, queued = null;
  const screen = e => ({ x: e.clientX, y: e.clientY });

  function context() {
    return state.context ?? (state.context = startContext(state.owner, state.spot));
  }

  function candidate(e) {
    const point = pointAt(e, state.owner);
    if (!point) return null;
    const ctx = context();
    return evaluate(state.owner, state.spot, point.x + state.grabX, point.z + state.grabZ, ctx);
  }

  function flush(e) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    queued = null;
    const next = candidate(e);
    if (next) paint(next, state);
    return next;
  }

  function cancel(message) {
    if (!state) return false;
    state = null;
    queued = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    clearPaint();
    if (message) setStatus(message);
    return true;
  }

  return {
    get ownerId() { return state?.owner.id ?? null; },
    get isCarrying() { return !!state?.carrying; },
    get isDragging() { return state?.pointerId != null; },
    get pointerId() { return state?.pointerId ?? null; },

    begin(owner, spot, transform, e) {
      const point = pointAt(e, owner);
      if (!point) return false;
      const pose = localOffsetToWorldSpot(transform, spot);
      state = { owner, spot, pointerId: e.pointerId, origin: screen(e),
        grabX: pose.x - point.x, grabZ: pose.z - point.z, moved: false, carrying: false };
      return true;
    },

    carry(owner, spot) {
      cancel();
      state = { owner, spot, carrying: true, pointerId: null, grabX: 0, grabZ: 0 };
      const ctx = context();
      const old = localOffsetToWorldSpot(ctx.transform, spot);
      paint(evaluate(owner, spot, old.x, old.z, ctx), state);
    },

    takePointer(e) {
      // The pending larger footprint follows the pointer without a click, but
      // can also be picked up and dropped by an ordinary drag.
      if (!state?.carrying || state.pointerId != null) return false;
      state.pointerId = e.pointerId;
      return true;
    },

    move(e) {
      if (!state || state.pointerId != null && state.pointerId !== e.pointerId) return false;
      if (!state.carrying && !state.moved) {
        state.moved = movedEnough(state.origin, screen(e));
        if (!state.moved) return true;
      }
      queued = e;
      if (!frame) frame = requestAnimationFrame(() => {
        if (state && queued) flush(queued);
      });
      return true;
    },

    finish(e) {
      if (state?.pointerId !== e.pointerId) return false;
      const current = state;
      if (!current.carrying && !current.moved && !movedEnough(current.origin, screen(e))) {
        cancel();
        showPicker(current.owner, current.spot.id, e);
        return true;
      }
      const next = flush(e);
      if (!next?.valid) {
        if (current.carrying) {
          state.pointerId = null;
          setStatus(next?.reason || "Choose a clear location for this parking spot. Esc cancels.");
        } else cancel((next?.reason || "That parking spot cannot go there.") + " Original spot kept.");
        return true;
      }
      cancel();
      commit(current.owner, next.spot, current.carrying);
      return true;
    },

    pointerLost(pointerId) {
      if (state?.pointerId !== pointerId) return false;
      return cancel("Parking move cancelled. Original spot kept.");
    },

    cancel,
  };
}
