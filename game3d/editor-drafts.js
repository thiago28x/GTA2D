import { normalizeIslandMap } from "../shared/island-map-schema.js";

function usableStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function editorMapAlias(value, aliases) {
  return typeof value === "string" && Object.hasOwn(aliases, value) ? aliases[value] : value;
}

function parseDraft(text, mapId, aliases) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || !Array.isArray(raw.objects)) return null;
  for (const key of ["regionId", "mapId"]) {
    if (Object.hasOwn(raw,key) && editorMapAlias(raw[key], aliases) !== mapId) return null;
  }
  return raw;
}

export function createEditorDraftStore({
  storage = usableStorage(), namespace, legacyNamespace, aliases, autoSavePreference,
}) {
  const primary = mapId => namespace + "." + mapId;
  const recovery = mapId => namespace + ".recovery." + mapId;
  const conflictKey = mapId => namespace + ".conflict." + mapId;
  // A winning tab's normal draft cleanup must not erase a losing tab's
  // edits. Keep a separate recovery slot and an in-tab fallback if storage
  // is blocked, full, or already holding another conflicting draft.
  const conflicts = new Map();
  const keys = mapId => {
    const old = aliases.main === mapId ? legacyNamespace : legacyNamespace + "." + mapId;
    const ids = Object.entries(aliases).filter(([alias, id]) => id === mapId && alias !== "main")
      .map(([alias]) => legacyNamespace + "." + alias);
    return [primary(mapId), recovery(mapId), old, ...ids];
  };
  // One recent validated string avoids decoding the same prior autosave on
  // every drag; it is still compared against current storage content.
  let lastWrite = null;
  return {
    read(mapId) {
      try {
        for (const key of keys(mapId)) {
          const raw = parseDraft(storage?.getItem(key), mapId, aliases);
          if (!raw) continue;
          // An unscoped old snapshot is anchored by the recovery key; an
          // explicitly different island never reaches normalization.
          const draft = normalizeIslandMap({ ...raw, regionId:mapId }, mapId);
          if (draft.regionId === mapId) return draft;
        }
      } catch { /* blocked local storage cannot block the editor */ }
      return null;
    },
    write(mapId, json) {
      if (!storage) throw new Error("Browser draft storage unavailable.");
      if (!parseDraft(json, mapId, aliases)) throw new Error("Draft does not match the current island.");
      for (const key of [primary(mapId), recovery(mapId)]) {
        const previous = storage.getItem(key);
        const known = lastWrite?.key === key && lastWrite.json === previous && lastWrite.mapId === mapId;
        if (previous !== null && !known && !parseDraft(previous, mapId, aliases)) continue;
        storage.setItem(key, json);
        lastWrite = { key, mapId, json };
        return;
      }
      // Do not overwrite an older unreadable or wrong-island artifact.
      throw new Error("Browser draft storage contains an unrelated draft.");
    },
    clear(mapId) {
      if (lastWrite?.mapId === mapId) lastWrite = null;
      try {
        for (const key of keys(mapId)) {
          if (parseDraft(storage?.getItem(key), mapId, aliases)) storage.removeItem(key);
        }
      } catch { /* canonical Save File was already acknowledged */ }
    },
    readConflict(mapId) {
      let text;
      try { text = conflicts.get(mapId) ?? storage?.getItem(conflictKey(mapId)); }
      catch { text = conflicts.get(mapId); }
      const raw = parseDraft(text, mapId, aliases);
      if (!raw) return null;
      conflicts.set(mapId, text);
      return normalizeIslandMap({...raw, regionId:mapId}, mapId);
    },
    writeConflict(mapId, json) {
      if (!parseDraft(json, mapId, aliases)) throw new Error("Draft does not match the current island.");
      const previous = conflicts.get(mapId);
      conflicts.set(mapId, json);
      try {
        const key = conflictKey(mapId), stored = storage?.getItem(key);
        if (!storage || stored !== null && stored !== previous && stored !== json) return false;
        storage.setItem(key,json);
        return true;
      } catch { return false; }
    },
    clearConflict(mapId) {
      const confirmed = conflicts.get(mapId);
      if (confirmed === undefined) return;
      conflicts.delete(mapId);
      try {
        const key = conflictKey(mapId);
        if (storage?.getItem(key) === confirmed) storage.removeItem(key);
      } catch { /* confirmed disk receipt still stands */ }
    },
    autoSaveEnabled() {
      try { return Boolean(storage) && storage.getItem(autoSavePreference) !== "0"; }
      catch { return false; }
    },
    setAutoSaveEnabled(value) {
      try { storage?.setItem(autoSavePreference, value ? "1" : "0"); } catch {}
    },
  };
}
