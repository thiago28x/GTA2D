// Paint inputs are still applied individually to authored height/grass data.
// Only the expensive visible-mesh sync is framed; patch coverage remains the
// exact union of painted areas rather than a filled rectangle between them.
export class EditorSculptPreview {
  #target = null;
  #bounds = null;

  clear() {
    this.#target = this.#bounds = null;
  }

  add(target, rect) {
    if (!target || !rect) return;
    const patch = { minX: rect.minX, minZ: rect.minZ, maxX: rect.maxX, maxZ: rect.maxZ };
    if (this.#target !== target || !this.#bounds) {
      this.#target = target;
      this.#bounds = { ...patch, patches: [patch] };
      return;
    }
    const area = this.#bounds;
    area.minX = Math.min(area.minX, patch.minX);
    area.maxX = Math.max(area.maxX, patch.maxX);
    area.minZ = Math.min(area.minZ, patch.minZ);
    area.maxZ = Math.max(area.maxZ, patch.maxZ);
    if (area.patches.some(other => other.minX <= patch.minX && other.maxX >= patch.maxX &&
      other.minZ <= patch.minZ && other.maxZ >= patch.maxZ)) return;
    area.patches = area.patches.filter(other => !(patch.minX <= other.minX && patch.maxX >= other.maxX &&
      patch.minZ <= other.minZ && patch.maxZ >= other.maxZ));
    area.patches.push(patch);
  }

  flush(target, update) {
    const area = this.#target === target ? this.#bounds : null;
    this.clear();
    if (!area) return false;
    update(area.patches.length === 1 ? area.patches[0] : area);
    return true;
  }
}
