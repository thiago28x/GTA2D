import { pointInParts } from "../shared/ground-resolver.js";

// Both inputs are normalized editor snapshots. Store only IDs and flags with
// the newer snapshot so the same change set works in either direction.
export function historyChanges(before, after) {
  const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  const terrain = differs(before.terrain, after.terrain);
  const roads = differs(before.roads, after.roads);
  const zones = differs(before.zones, after.zones);
  let ground = terrain || roads || differs(before.ground, after.ground);
  let list = before.objects.length !== after.objects.length;
  const overrides = new Set(after.ground?.overrides?.map(o => o.objectId ?? o.id));
  const ids = new Set();
  const previous = new Map(before.objects.map(o => [o.id, o]));
  function changed(o) {
    if (!o) return;
    ids.add(o.id);
    // Ordinary trees and beach decorations do not own lots or change parking.
    // Hedges are fences, so erasing one still recomputes the ground.
    if ((o.category !== "foliage" && o.category !== "beach") ||
        o.pad || o.foundation || overrides.has(o.id)) ground = true;
  }
  for (const [index, entry] of after.objects.entries()) {
    const old = previous.get(entry.id);
    previous.delete(entry.id);
    if (entry.id !== before.objects[index]?.id || old?.deleted !== entry.deleted ||
        old?.name !== entry.name || old?.category !== entry.category || old?.source !== entry.source) list = true;
    if (differs(old, entry)) {
      changed(old);
      changed(entry);
    }
  }
  for (const old of previous.values()) changed(old);
  return { ids, terrain, roads, zones, ground, list };
}

export function canReuseModel(rec, entry) {
  if (!entry || entry.source !== rec.source || entry.category !== rec.category) return false;
  if (rec.source === "clone") return entry.cloneFrom === rec.cloneFrom;
  return entry.assetType === rec.assetType && entry.seed === rec.seed &&
    (entry.roadGen ?? null) === rec.roadGen;
}

// Match the ground resolver's driveway/parking rule without rebuilding lots
// or mutating its cached displacedFoliage set.
export function refreshPaintedFoliage(state, ids, records, ground) {
  if (!ground || !ids.size) return;
  for (const entry of state.objects) {
    if (!ids.has(entry.id) || entry.category !== "foliage" || entry.source === "default") continue;
    const rec = records.get(entry.id);
    if (!rec || rec.deleted) continue;
    const [x,,z] = entry.pos;
    rec.obj.visible = !ground.parkingPolygons.some(parts => pointInParts(x, z, parts));
  }
}
