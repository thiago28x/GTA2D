// Standalone preview: event-driven exterior controls coalesce submissions.
// Interior simulation owns its RAF and flushes exactly once after its tick.
export function createStudioDrawQueue({ requestFrame, cancelFrame, draw, visible = true }) {
  let pending = null, continuous = false, dirty = false;
  function cancel() {
    if (pending !== null) cancelFrame(pending);
    pending = null;
  }
  function schedule() {
    if (!visible || continuous || pending !== null || !dirty) return;
    pending = requestFrame(() => {
      pending = null;
      flush();
    });
  }
  function request() {
    dirty = true;
    schedule();
  }
  function flush(force = false) {
    cancel();
    if (!visible) return false;
    if (!force && !dirty) return false;
    dirty = false;
    draw();
    return true;
  }
  function setVisible(next) {
    next = Boolean(next);
    if (visible === next) return;
    visible = next;
    if (!visible) cancel();
    else request();
  }
  function setContinuous(next) {
    next = Boolean(next);
    if (continuous === next) return;
    continuous = next;
    if (continuous) cancel();
    else request();
  }
  return { request, flush, setVisible, setContinuous };
}
