// An editor paint tool owns its authored stroke. The shared queue only
// coalesces input and projects samples, with no geometry/map dependencies.
export class EditorBrushInput {
  #tools = new Map();
  #batch = null;

  constructor(maxSamples = 8) { this.maxSamples = Math.max(2, Math.floor(maxSamples) || 8); }

  register(id, tool) {
    if (!id || this.#tools.has(id) || typeof tool?.stroke !== "function") throw new Error("Invalid editor brush");
    this.#tools.set(id, tool);
  }

  get pending() { return Boolean(this.#batch); }
  get painting() {
    const batch = this.#batch;
    return Boolean(batch?.scope && batch.scope === batch.tool.stroke());
  }

  clear() { this.#batch = null; }

  finish(pointerId) {
    for (const tool of this.#tools.values()) {
      if (pointerId == null || tool.stroke()?.pointerId === pointerId) tool.finish?.();
    }
    if (pointerId == null || this.#batch?.samples.at(-1)?.pointerId === pointerId) this.clear();
  }

  queue(id, e) {
    const tool = this.#tools.get(id);
    if (!tool || tool.active?.() === false) return false;
    const scope = tool.stroke() ?? null;
    if (scope && e.pointerId !== scope.pointerId) return false;
    if (this.#batch?.tool !== tool || this.#batch.scope !== scope) this.#batch = { id, tool, scope, samples: [] };
    const batch = this.#batch;
    if (!scope) batch.samples.length = 0;
    else if (batch.samples.length >= this.maxSamples) batch.samples = batch.samples.filter((_,i) => i % 2 === 0);
    batch.samples.push({ clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, shiftKey: e.shiftKey });
    return true;
  }

  drain(only, project) {
    const batch = this.#batch;
    if (!batch || only && batch.id !== only) return false;
    this.#batch = null;
    const { tool, scope, samples } = batch;
    if (tool.active?.() === false || (tool.stroke() ?? null) !== scope) return false;
    const latest = samples.at(-1);
    const point = project(latest);
    tool.preview?.(point, latest);
    if (scope) {
      for (const sample of samples) {
        if (tool.stroke() !== scope) break;
        const at = sample === latest ? point : project(sample);
        if (at) tool.apply?.(at, sample);
      }
    }
    tool.after?.(scope);
    return true;
  }
}
