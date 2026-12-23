/**
 * Uniform 2D spatial hash grid for interest management on the XZ plane.
 */
export class SpatialGrid {
  constructor(cellSize = 48) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.entities = new Map();
  }

  get size() {
    return this.entities.size;
  }

  _cellCoord(v) {
    return Math.floor(v / this.cellSize);
  }

  _cellKey(cx, cz) {
    // Gameplay cells fit comfortably inside this signed 15-bit domain.
    // Pack both coordinates into an exact, non-negative 30-bit integer;
    // unusual coordinates retain the original string key without collision.
    if (Number.isInteger(cx) && Number.isInteger(cz) &&
        cx >= -16384 && cx < 16384 && cz >= -16384 && cz < 16384) {
      return ((cx + 16384) << 15) | (cz + 16384);
    }
    return `${cx},${cz}`;
  }

  upsert(id, x, z) {
    const cx = this._cellCoord(x);
    const cz = this._cellCoord(z);
    const nextKey = this._cellKey(cx, cz);
    const prev = this.entities.get(id);

    if (prev) {
      if (prev.key !== nextKey) {
        const oldBucket = this.cells.get(prev.key);
        if (oldBucket) {
          oldBucket.delete(id);
          if (oldBucket.size === 0) this.cells.delete(prev.key);
        }
        let nextBucket = this.cells.get(nextKey);
        if (!nextBucket) {
          nextBucket = new Set();
          this.cells.set(nextKey, nextBucket);
        }
        nextBucket.add(id);
        prev.key = nextKey;
      }
      prev.x = x;
      prev.z = z;
      return;
    }

    let bucket = this.cells.get(nextKey);
    if (!bucket) {
      bucket = new Set();
      this.cells.set(nextKey, bucket);
    }
    bucket.add(id);
    this.entities.set(id, { x, z, key: nextKey });
  }

  remove(id) {
    const prev = this.entities.get(id);
    if (!prev) return false;
    const bucket = this.cells.get(prev.key);
    if (bucket) {
      bucket.delete(id);
      if (bucket.size === 0) this.cells.delete(prev.key);
    }
    this.entities.delete(id);
    return true;
  }

  queryRadius(x, z, radius) {
    const r = Math.max(0, radius);
    const rSq = r * r;
    const minCx = this._cellCoord(x - r);
    const maxCx = this._cellCoord(x + r);
    const minCz = this._cellCoord(z - r);
    const maxCz = this._cellCoord(z + r);
    const result = [];

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.cells.get(this._cellKey(cx, cz));
        if (!bucket) continue;
        for (const id of bucket) {
          const ent = this.entities.get(id);
          if (!ent) continue;
          const dx = ent.x - x;
          const dz = ent.z - z;
          if (dx * dx + dz * dz <= rSq) {
            result.push(id);
          }
        }
      }
    }

    return result;
  }

  clear() {
    this.cells.clear();
    this.entities.clear();
  }
}
