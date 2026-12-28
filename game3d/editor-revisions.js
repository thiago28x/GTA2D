// Normalized map snapshots are plain JSON. Keep immutable row/section text
// once per change rather than storing 80 near-identical copies of an island.
const rowToken = (entry, json) => ({
  json, id: entry.id, name: entry.name, deleted: entry.deleted,
  category: entry.category, source: entry.source,
  ownsGround: entry.category !== "foliage" && entry.category !== "beach" || Boolean(entry.pad || entry.foundation),
});

function captureRows(entries, before = []) {
  let byId;
  let same = entries.length === before.length;
  const rows = entries.map((entry, index) => {
    const previous = before[index]?.id === entry.id ? before[index]
      : (byId ??= new Map(before.map(row => [row.id, row]))).get(entry.id);
    const json = JSON.stringify(entry);
    const row = previous?.json === json ? previous : rowToken(entry, json);
    if (same && row !== before[index]) same = false;
    return row;
  });
  return same ? before : rows;
}

function inspectChange(before, snapshot, state) {
  const fieldsChanged = key => before.fields.get(key) !== snapshot.fields.get(key);
  const terrain = fieldsChanged("terrain"), roads = fieldsChanged("roads"), zones = fieldsChanged("zones");
  let ground = terrain || roads || fieldsChanged("ground");
  let list = before.rows.length !== snapshot.rows.length;
  const ids = new Set();
  if (before.rows === snapshot.rows) return { ids, terrain, roads, zones, ground, list };
  const overrides = new Set(state.ground?.overrides?.map(o => o.objectId ?? o.id));
  const pending = new Map(before.rows.map(row => [row.id, row]));
  const flag = row => {
    if (!row) return;
    ids.add(row.id);
    ground ||= row.ownsGround || overrides.has(row.id);
  };
  for (let i = 0; i < snapshot.rows.length; i++) {
    const row = snapshot.rows[i], old = pending.get(row.id);
    pending.delete(row.id);
    list ||= row.id !== before.rows[i]?.id || old?.deleted !== row.deleted ||
      old?.name !== row.name || old?.category !== row.category || old?.source !== row.source;
    if (old !== row) { flag(old); flag(row); }
  }
  for (const row of pending.values()) flag(row);
  return { ids, terrain, roads, zones, ground, list };
}

function snapshotJson({ keys, fields, rows }) {
  return "{" + keys.map(key => JSON.stringify(key) + ":" + (key === "objects"
    ? "[" + rows.map(row => row.json).join(",") + "]" : fields.get(key))).join(",") + "}";
}

export class EditorRevisions {
  #items = [];
  #index = -1;
  #epoch = 0;

  constructor(limit = 80) { this.limit = Math.max(2, Math.floor(limit) || 80); }

  get canUndo() { return this.#index > 0; }
  get canRedo() { return this.#index + 1 < this.#items.length; }
  currentJson() { return this.#items[this.#index]?.json() ?? null; }

  reset() {
    this.#items = [];
    this.#index = -1;
    this.#epoch++;
  }

  prepare(state, terrainStroke = false, sculptBounds = null) {
    const previous = this.#items[this.#index];
    const rows = captureRows(state.objects, previous?.snapshot.rows);
    const keys = [];
    const fields = new Map();
    let same = Boolean(previous && rows === previous.snapshot.rows);
    for (const [key, value] of Object.entries(state)) {
      const text = key === "objects" ? null : JSON.stringify(value);
      if (text === undefined) continue; // Match JSON.stringify on plain objects.
      if (same && (previous.snapshot.keys[keys.length] !== key || previous.snapshot.fields.get(key) !== text)) same = false;
      keys.push(key);
      fields.set(key, text);
    }
    if (same && keys.length === previous.snapshot.keys.length) return null;
    const snapshot = { keys, fields, rows };
    return {
      epoch: this.#epoch, index: this.#index, snapshot, terrainStroke,
      sculptBounds: sculptBounds && { ...sculptBounds },
      changes: previous ? inspectChange(previous.snapshot, snapshot, state) : null,
      json: () => snapshotJson(snapshot),
    };
  }

  commit(prepared) {
    if (!prepared || prepared.epoch !== this.#epoch || prepared.index !== this.#index) return false;
    this.#items.length = this.#index + 1;
    this.#items.push(prepared);
    if (this.#items.length > this.limit) this.#items.shift();
    this.#index = this.#items.length - 1;
    this.#epoch++;
    return true;
  }

  step(direction) {
    if (direction !== -1 && direction !== 1) return null;
    const index = this.#index + direction;
    const target = this.#items[index];
    if (!target) return null;
    const crossing = this.#items[Math.max(index, this.#index)];
    return {
      epoch: this.#epoch, index, json: target.json(),
      changes: crossing.changes, terrainStroke: crossing.terrainStroke,
      sculptBounds: crossing.sculptBounds,
    };
  }

  accept(step) {
    if (!step || step.epoch !== this.#epoch || Math.abs(this.#index - step.index) !== 1 || !this.#items[step.index]) return false;
    this.#index = step.index;
    this.#epoch++;
    return true;
  }

  // Counts retained JSON text, not V8/Bun heap, array overhead, or disk usage.
  textInventory() {
    const uniqueRows = new Set(), uniqueFields = new Set();
    let jsonCodeUnits = 0;
    for (const { snapshot } of this.#items) {
      for (const row of snapshot.rows) uniqueRows.add(row);
      for (const text of snapshot.fields.values()) if (text !== null) uniqueFields.add(text);
      jsonCodeUnits += snapshotJson(snapshot).length;
    }
    const rowUnits = [...uniqueRows].reduce((n, row) => n + row.json.length, 0);
    const fieldUnits = [...uniqueFields].reduce((n, text) => n + text.length, 0);
    return { snapshots: this.#items.length, rows: uniqueRows.size, jsonCodeUnits, sharedCodeUnits: rowUnits + fieldUnits };
  }
}
