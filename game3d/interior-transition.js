/** Own the 210ms scene handoff. First entry may also wait for room assets.
 * A later transition or WELCOME supersedes either pending prerequisite. */
export function createInteriorTransition({
  overlay,
  delay = 210,
  schedule = (fn, ms) => setTimeout(fn, ms),
  unschedule = timer => clearTimeout(timer),
}) {
  let current = null;
  function clear() {
    if (current?.timer != null) unschedule(current.timer);
    current = null;
  }
  return {
    get pending() { return current !== null; },
    get phase() { return current?.phase ?? null; },
    run(phase, commit, streetPose = null, { ready = null, onError = null } = {}) {
      clear();
      const job = { phase, streetPose, timer: null, faded: false, loaded: !ready, failed: false };
      current = job;
      overlay.style.opacity = "1";
      function fail(error) {
        if (current !== job) return;
        job.failed = true;
        if (onError) {
          // Keep input locked and the cover up; only the server can replace
          // this visit. A failed asset request must not send a fake exit.
          onError(error);
        } else {
          clear();
          overlay.style.opacity = "0";
        }
      }
      function tryCommit() {
        if (current !== job || !job.faded || !job.loaded || job.failed) return;
        current = null;
        try {
          commit(job.streetPose);
        } catch (error) {
          if (!onError) throw error;
          if (!current) {
            current = job;
            fail(error);
          }
        } finally {
          if (!current) overlay.style.opacity = "0";
        }
      }
      job.timer = schedule(() => {
        if (current !== job) return;
        job.timer = null;
        job.faded = true;
        tryCommit();
      }, delay);
      if (ready) Promise.resolve(ready).then(() => {
        job.loaded = true;
        tryCommit();
      }, fail);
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
