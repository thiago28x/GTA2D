// Standalone art review only: validate candidate geometry before committing
// selection. A lazy import can resolve out of order or after page disposal.
export function createHolidayStudioSession({ build, validate, commit, release, onPending, onRestored, onError }) {
  let current = null, pending = null, revision = 0, closed = false;
  function discard(instance) {
    if (!instance) return;
    try { release(instance); } catch (error) { console.warn("[holiday studio] preview release failed", error); }
  }
  async function select(asset) {
    if (closed || !asset || pending?.asset.id === asset.id) return false;
    if (current?.asset.id === asset.id) {
      revision++;
      pending = null;
      onRestored?.(current);
      return true;
    }
    const ticket = ++revision;
    pending = { asset, ticket };
    onPending?.(asset);
    let candidate = null;
    try {
      candidate = await build(asset.id);
      if (closed || ticket !== revision) {
        discard(candidate);
        return false;
      }
      const metadata = validate(candidate, asset);
      const next = { asset, model: candidate, metadata };
      // The visible/selected identity changes only after candidate validation.
      commit(next, current);
      const previous = current;
      current = next;
      pending = null;
      discard(previous?.model);
      return true;
    } catch (error) {
      discard(candidate);
      if (!closed && ticket === revision) {
        pending = null;
        onError?.(asset, error, current);
      }
      return false;
    }
  }
  function dispose() {
    if (closed) return;
    closed = true;
    revision++;
    pending = null;
    discard(current?.model);
    current = null;
  }
  return { select, dispose, get current() { return current; }, get pending() { return pending?.asset ?? null; } };
}
