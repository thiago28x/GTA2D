// Selection keeps Map insertion order and expands only direct selected
// parents. The index stores membership, not cached visibility or transforms.
export class EditorRecordIndex extends Map {
  #relationIndex = null;
  #version = 0;

  get version() { return this.#version; }

  constructor(entries) {
    super();
    for (const [id, record] of entries ?? []) this.set(id, record);
  }

  set(id, record) {
    if (this.get(id) !== record) { this.#relationIndex = null; this.#version++; }
    return super.set(id, record);
  }

  delete(id) {
    const removed = super.delete(id);
    if (removed) { this.#relationIndex = null; this.#version++; }
    return removed;
  }

  clear() {
    this.#relationIndex = null;
    this.#version++;
    return super.clear();
  }

  linkParent(record, parentId) {
    if (record.parentId !== parentId) {
      record.parentId = parentId;
      this.#relationIndex = null;
    }
  }

  linkLot(record, lotId) {
    if (record.lotId !== lotId) {
      record.lotId = lotId;
      this.#relationIndex = null;
    }
  }

  #relations() {
    if (this.#relationIndex) return this.#relationIndex;
    const parents = new Map(), lots = new Map();
    const append = (dict, key, record) => {
      if (key == null) return;
      let members = dict.get(key);
      if (!members) dict.set(key, members = []);
      members.push(record);
    };
    for (const record of this.values()) {
      append(parents, record.parentId, record);
      append(lots, record.lotId, record);
    }
    return this.#relationIndex = { parents, lots };
  }

  lotMembers(id) {
    return (this.#relations().lots.get(id) ?? []).filter(record => !record.deleted);
  }

  selection(ids) {
    const out = new Map();
    for (const id of ids) {
      const record = this.get(id);
      if (record && !record.deleted) out.set(record.id, record);
    }
    if (out.size) {
      const parents = this.#relations().parents;
      // Iterate a copy of the explicit selection: adding a direct child
      // must not start following grandchildren or malformed authored cycles.
      for (const { id } of [...out.values()]) {
        for (const child of parents.get(id) ?? []) if (!child.deleted) out.set(child.id, child);
      }
    }
    return [...out.values()];
  }
}

export function screenRectProjector(canvas) {
  const { left, top } = canvas.getBoundingClientRect();
  const sx = canvas.clientWidth * .5, sy = canvas.clientHeight * .5;
  return (clip, rect) => {
    if (!(clip.z >= -1 && clip.z <= 1)) return false;
    const x = left + (clip.x + 1) * sx;
    const y = top + (1 - clip.y) * sy;
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  };
}
