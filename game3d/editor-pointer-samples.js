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


// Browser pointer IDs are shared by the tool adapters. A touch or stylus
// must never clear another tool's buffered brush while the mouse owns it.
export function editorPointerMayStart(pointerId, ...scopes) {
  return !scopes.some(scope => scope?.pointerId != null && scope.pointerId !== pointerId);
}

// Capture can be re-established before a delayed old loss is delivered.
// The browser's live ownership wins over the historical event.
export function shouldCancelEditorPointer(canvas, event) {
  return event.type !== "lostpointercapture" || !canvas.hasPointerCapture?.(event.pointerId);
}
