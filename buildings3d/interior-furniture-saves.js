import {INTERIOR_FURNITURE_ROUTE, defaultFurnitureLayout, furnitureOffset,
  sameFurnitureOffset, validFurnitureOffset, findFurnitureSource} from "../shared/interior-furniture-layout.js";

// Bun's local watcher can restart the server between writing the file and
// acknowledging the PUT. Repeating the exact conditional write is idempotent.
async function request(options) {
  for (const delay of [0, 180, 450, 900, 1800]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    try {
      const response = await fetch(INTERIOR_FURNITURE_ROUTE, {
        ...options, cache:"no-store", signal:AbortSignal.timeout(5000),
      });
      if (response.status >= 500) continue;
      if (!response.ok) return {error:response.status};
      const data = await response.json();
      if (data.ok) return data;
    } catch { /* Reconnect after a local restart. */ }
  }
  return {error:503};
}

const draftKey = "models.interiorFurniture.pending.v1";
export function createFurnitureSaves(onChange) {
  const rooms = new Map();
  let drafts = {}, layouts;
  try {
    const stored = JSON.parse(sessionStorage.getItem(draftKey));
    if (stored && typeof stored === "object" && !Array.isArray(stored)) drafts = stored;
  } catch {}
  function persist(room) {
    if (room.queue.length) drafts[room.key] = room.queue;
    else delete drafts[room.key];
    try { sessionStorage.setItem(draftKey, JSON.stringify(drafts)); } catch {}
  }
  function open(plan) {
    const key = plan.furnitureLayoutId;
    if (rooms.has(key)) return rooms.get(key);
    const offsets = {...(layouts ? layouts[key] : defaultFurnitureLayout(key))}, queue = [];
    // Older tabs stored a single pending move per room.
    for (const move of [drafts[key]].flat()) {
      if (!move || !validFurnitureOffset(move.offset) || !validFurnitureOffset(move.expected)
        || !move.id || !findFurnitureSource(plan, move.id)) continue;
      if (sameFurnitureOffset(furnitureOffset(key, move.id, offsets), move.offset)) continue;
      queue.push({id:move.id, offset:move.offset, expected:move.expected});
      offsets[move.id] = move.offset;
    }
    const room = {key, offsets, queue, history:[], redo:[], busy:false, error:0, savedOnce:false};
    rooms.set(key, room);
    if (drafts[key]) persist(room);
    if (queue.length) void flush(room);
    return room;
  }
  async function flush(room) {
    if (room.busy || room.error) return;
    room.busy = true;
    while (room.queue.length) {
      const move = room.queue[0];
      const result = await request({
        method:"PUT", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({layout:room.key, ...move}),
      });
      if (!result.ok) {
        room.error = result.error;
        break;
      }
      room.savedOnce = true;
      room.queue.shift();
      persist(room);
    }
    room.busy = false;
    onChange(room);
  }
  function enqueue(room, id, offset, nudge=false) {
    const expected = furnitureOffset(room.key, id, room.offsets);
    const last = room.queue.at(-1);
    // Collapse repeated nudges without ever changing an in-flight write.
    if (last?.id === id && (room.queue.length > 1 || room.timer)) last.offset = offset;
    else room.queue.push({id, offset, expected});
    room.offsets[id] = offset;
    persist(room);
    clearTimeout(room.timer);
    room.timer = null;
    if (nudge && !room.busy && !room.error) {
      room.timer = setTimeout(() => {
        room.timer = null;
        void flush(room);
      }, 160);
    } else void flush(room);
    onChange(room);
  }
  async function recover(room, discard) {
    if (room.busy || !room.error) return;
    room.busy = true;
    onChange(room);
    const data = await request();
    room.busy = false;
    if (!data.ok) {
      room.error = data.error;
      onChange(room);
      return;
    }
    room.error = 0;
    room.offsets = {...data.layouts[room.key]};
    room.history.length = room.redo.length = 0;
    if (discard) {
      const rejected = room.queue[0].id;
      room.queue = room.queue.filter(move => move.id !== rejected);
    }
    for (const move of room.queue) {
      room.offsets[move.id] = move.offset;
      room.history.push({...move});
    }
    persist(room);
    if (room.queue.length) void flush(room);
    onChange(room, true);
  }
  return {
    async load() { layouts = (await request()).layouts; },
    open, enqueue, recover,
    pending:() => [...rooms.values()].some(room => room.queue.length),
  };
}
