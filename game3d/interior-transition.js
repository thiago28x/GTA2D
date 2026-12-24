/** Own the 210ms scene handoff. A later transition or a server WELCOME
 * can supersede a queued callback; stale work may never move the player. */
export function createInteriorTransition({
  overlay,
  delay = 210,
  schedule = (fn, ms) => setTimeout(fn, ms),
  unschedule = timer => clearTimeout(timer),
}) {
  let current = null;
  function clear() {
    if (current) unschedule(current.timer);
    current = null;
  }
  return {
    get pending() { return current !== null; },
    get phase() { return current?.phase ?? null; },
    run(phase, commit, streetPose = null) {
      clear();
      const job = { phase, streetPose, timer: null };
      current = job;
      overlay.style.opacity = "1";
      job.timer = schedule(() => {
        if (current !== job) return;
        current = null;
        try { commit(job.streetPose); }
        finally {
          if (!current) overlay.style.opacity = "0";
        }
      }, delay);
    },
    rememberStreetPose(pose) {
      if (current?.phase !== "exit" || !Number.isFinite(pose?.x) || !Number.isFinite(pose?.z) ||
          !Number.isFinite(pose?.heading)) return;
      current.streetPose = { x: pose.x, z: pose.z, heading: pose.heading, elevY: pose.elevY };
    },
    cancel() {
      clear();
      overlay.style.opacity = "0";
    },
  };
}
