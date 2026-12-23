// One committed map at a time. Reads may race, but only the latest request may
// apply; writes are ordered per map and always use the captured committed ID.
export class EditorMapSession {
  constructor() {
    this.loadedMapId = null;
    this.loading = false;
    this.generation = 0;
    this.pendingSaves = new Map();
    this.saveVersion = 0;
  }

  canSave(mapId) {
    return !this.loading && this.loadedMapId === mapId;
  }

  cancelLoad() {
    this.generation++;
    this.loading = false;
  }

  async load(mapId, read, apply) {
    const generation = ++this.generation;
    this.loading = true;
    try {
      // If the user returns to an island while its last write is still on the
      // wire, don't fetch the old revision and later overwrite that write.
      await this.pendingSaves.get(mapId)?.done;
      if (generation !== this.generation) return null;
      const map = await read(mapId);
      if (generation !== this.generation) return null;
      if (!map || map.regionId !== mapId) throw new Error("Loaded map does not match the selected island.");
      // A rendering exception during apply can leave a partial scene. Do not
      // authorize any save until a complete map has actually been applied.
      this.loadedMapId = null;
      const result = apply(map);
      this.loadedMapId = mapId;
      return result;
    } catch (err) {
      if (generation !== this.generation) return null;
      throw err;
    } finally {
      if (generation === this.generation) this.loading = false;
    }
  }

  save(mapId, write) {
    if (!this.canSave(mapId)) throw new Error("Wait for the selected map to finish loading.");
    const generation = this.generation;
    const version = ++this.saveVersion;
    const previous = this.pendingSaves.get(mapId);
    const promise = Promise.resolve(previous?.done).then(write);
    const done = promise.then(() => {}, () => {});
    const job = { done, version };
    this.pendingSaves.set(mapId, job);
    done.then(() => {
      if (this.pendingSaves.get(mapId) === job) this.pendingSaves.delete(mapId);
    });
    // This is a function, not a snapshot: a newer save/load may start before
    // the caller handles the acknowledgement.
    const isCurrent = () => {
      const pending = this.pendingSaves.get(mapId);
      return this.loadedMapId === mapId && !this.loading && this.generation === generation &&
        (!pending || pending.version === version) && this.saveVersion === version;
    };
    return { promise, isCurrent };
  }
}
