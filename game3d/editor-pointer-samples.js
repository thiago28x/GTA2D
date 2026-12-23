// Absolute transforms may skip intermediate pixels but never a release or a
// change of gesture. Relative camera travel and brush paths stay independent.
export class EditorPointerSamples {
  #sample = null;

  offer(scope, event) {
    if (!scope || (scope.pointerId != null && event.pointerId !== scope.pointerId)) return false;
    this.#sample = { scope, event };
    return true;
  }

  drain(scope, apply, finalEvent) {
    if (!scope || (finalEvent && scope.pointerId != null && finalEvent.pointerId !== scope.pointerId)) return false;
    const sample = this.#sample;
    this.#sample = null;
    const event = finalEvent ?? (sample?.scope === scope ? sample.event : null);
    if (!event) return false;
    apply(event);
    return true;
  }

  clear(pointerId) {
    if (pointerId == null || this.#sample?.event.pointerId === pointerId) this.#sample = null;
  }
}
