import {
  EXTERIOR_FURNITURE_ROUTE,
  defaultExteriorLayout,
  exteriorOffset,
  sameExteriorOffset,
  validExteriorOffset,
  validExteriorPropId,
} from "../shared/exterior-furniture-layout.js";

async function request(options) {
  for (const delay of [0, 180, 450, 900, 1800]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    try {
      const response = await fetch(EXTERIOR_FURNITURE_ROUTE, {
        ...options, cache: "no-store", signal: AbortSignal.timeout(5000),
      });
      if (response.status >= 500) continue;
      if (!response.ok) return { error: response.status };
      const data = await response.json();
      if (data.ok) return data;
    } catch { /* Reconnect after a local restart. */ }
  }
  return { error: 503 };
}

const draftKey = "models.exteriorFurniture.pending.v1";

export function createExteriorFurnitureSaves(onChange) {
  const models = new Map();
  let drafts = {}, layouts;
  try {
    const stored = JSON.parse(sessionStorage.getItem(draftKey));
    if (stored && typeof stored === "object" && !Array.isArray(stored)) drafts = stored;
  } catch {}

  function persist(model) {
    if (model.queue.length) drafts[model.key] = model.queue;
    else delete drafts[model.key];
    try { sessionStorage.setItem(draftKey, JSON.stringify(drafts)); } catch {}
  }

  function open(key, propIds) {
    if (models.has(key)) return models.get(key);
    const offsets = { ...(layouts ? layouts[key] : defaultExteriorLayout(key)) };
    const queue = [];
    for (const move of [drafts[key]].flat()) {
      if (!move || !validExteriorOffset(move.offset) || !validExteriorOffset(move.expected)
        || !validExteriorPropId(move.id) || (propIds && !propIds.has(move.id))) continue;
      if (sameExteriorOffset(exteriorOffset(key, move.id, offsets), move.offset)) continue;
      queue.push({ id: move.id, offset: move.offset, expected: move.expected });
      offsets[move.id] = move.offset;
    }
    const model = { key, offsets, queue, history: [], redo: [], busy: false, error: 0, savedOnce: false };
    models.set(key, model);
    if (drafts[key]) persist(model);
    if (queue.length) void flush(model);
    return model;
  }

  async function flush(model) {
    if (model.busy || model.error) return;
    model.busy = true;
    while (model.queue.length) {
      const move = model.queue[0];
      const result = await request({
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layout: model.key, ...move }),
      });
      if (!result.ok) {
        model.error = result.error;
        break;
      }
      model.savedOnce = true;
      model.queue.shift();
      persist(model);
    }
    model.busy = false;
    onChange(model);
  }

  function enqueue(model, id, offset, nudge = false) {
    const expected = exteriorOffset(model.key, id, model.offsets);
    const last = model.queue.at(-1);
    if (last?.id === id && (model.queue.length > 1 || model.timer)) last.offset = offset;
    else model.queue.push({ id, offset, expected });
    model.offsets[id] = offset;
    persist(model);
    clearTimeout(model.timer);
    model.timer = null;
    if (nudge && !model.busy && !model.error) {
      model.timer = setTimeout(() => {
        model.timer = null;
        void flush(model);
      }, 160);
    } else void flush(model);
    onChange(model);
  }

  async function recover(model, discard) {
    if (model.busy || !model.error) return;
    model.busy = true;
    onChange(model);
    const data = await request();
    model.busy = false;
    if (!data.ok) {
      model.error = data.error;
      onChange(model);
      return;
    }
    model.error = 0;
    model.offsets = { ...(data.layouts[model.key] ?? {}) };
    model.history.length = model.redo.length = 0;
    if (discard) {
      const rejected = model.queue[0].id;
      model.queue = model.queue.filter(move => move.id !== rejected);
    }
    for (const move of model.queue) {
      model.offsets[move.id] = move.offset;
      model.history.push({ ...move });
    }
    persist(model);
    if (model.queue.length) void flush(model);
    onChange(model, true);
  }

  return {
    async load() {
      const data = await request();
      if (data.ok && data.layouts) layouts = data.layouts;
    },
    open, enqueue, recover,
    pending: () => [...models.values()].some(model => model.queue.length),
  };
}
