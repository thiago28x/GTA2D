/**
 * Tiered distance culling & LOD manager for static island/world geometry
 * and dynamic entities (vehicles, NPCs, remote players).
 *
 * Avoids hard camera.far clipping (sky dome & ocean need far=500) by toggling
 * visibility on categorized object groups and swapping close/far LOD children.
 * Overview mode disables culling so the entire island stays visible.
 */

export const DRAW_DISTANCE_PRESETS = [
  { id: 1, label: "Low", scale: 0.70, buildingDist: 95, fogStart: 56, fogEnd: 102 },
  { id: 2, label: "Medium", scale: 1.00, buildingDist: 135, fogStart: 78, fogEnd: 145 },
  { id: 3, label: "High", scale: 1.35, buildingDist: 180, fogStart: 108, fogEnd: 192 },
  { id: 4, label: "Max", scale: 2.00, buildingDist: 265, fogStart: 165, fogEnd: 280 },
];

// Base distances (meters) at Medium (scale = 1.0)
const BASE_TIER_DIST = {
  grass: 42,
  wire: 44,
  prop: 62,
  fence: 92,
  pole: 108,
  tree: 122,
  pier: 135,
  building: 135,
  npc: 76,
  vehicle: 96,
  remotePlayer: 112,
};

// Base LOD swap distance (detailed -> simplified) for fences at Medium
const BASE_FENCE_LOD_DIST = 38;
// Close garnish is additive; keep its cutoff below the building draw distance.
const TRAILER_DETAIL_ENTER_SQ = 32 ** 2;
const TRAILER_DETAIL_EXIT_SQ = 38 ** 2;

function prepareEntry(entry) {
  if (!entry?.obj || entry.obj.userData?.deletedByMap) return null;
  const detail = entry.obj.children?.find(obj => obj.userData.trailerCloseDetail);
  return detail ? { ...entry, detailNear: detail } : entry;
}

export function getDrawDistancePreset(level) {
  const id = Math.max(1, Math.min(DRAW_DISTANCE_PRESETS.length, Math.round(Number(level) || 2)));
  return DRAW_DISTANCE_PRESETS[id - 1];
}

export class DrawDistanceManager {
  constructor(initialLevel = 2) {
    this.entries = [];
    this.preset = getDrawDistancePreset(initialLevel);
    this._tierDistSq = {};
    this._fenceLodSq = 0;
    this._wasOverview = false;
    this._recomputeThresholds();
  }

  setLevel(level) {
    this.preset = getDrawDistancePreset(level);
    this._recomputeThresholds();
    return this.preset;
  }

  _recomputeThresholds() {
    const s = this.preset.scale;
    for (const [tier, base] of Object.entries(BASE_TIER_DIST)) {
      const d = base * s;
      this._tierDistSq[tier] = d * d;
    }
    // Keep fence LOD transition reasonably crisp even on High/Max so far fences don't shimmer
    const lodD = BASE_FENCE_LOD_DIST * Math.min(1.35, Math.max(0.8, s));
    this._fenceLodSq = lodD * lodD;
  }

  /**
   * Register a static cullable object or LOD pair.
   * @param {Object} entry
   * @param {THREE.Object3D} entry.obj - Root object whose visibility is toggled
   * @param {number} entry.x - World X center
   * @param {number} entry.z - World Z center
   * @param {string} entry.tier - Tier key (grass|prop|wire|fence|pole|tree|pier|building)
   * @param {THREE.Object3D} [entry.lodNear] - Optional detailed child shown when close
   * @param {THREE.Object3D} [entry.lodFar] - Optional simplified child shown at medium distance
   */
  add(entry) {
    const prepared = prepareEntry(entry);
    if (prepared) this.entries.push(prepared);
  }

  addMany(list) {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      this.add(list[i]);
    }
  }

  /**
   * Updates visibility & LOD states for all registered static objects and
   * optional dynamic collections (vehicles, NPCs, remote players).
   */
  update(refX, refZ, {
    isOverview = false,
    vehicles = null,
    activeVehicle = null,
    npcEntries = null,
    remotePlayers = null,
  } = {}) {
    const entries = this.entries;

    if (isOverview) {
      // Overview shows the entire island; swap fences to clean simplified strips to avoid ortho pixel static
      if (!this._wasOverview) {
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (!e.obj.parent || e.obj.userData?.deletedByMap) continue;
          e.obj.visible = true;
          if (e.lodNear && e.lodFar) {
            e.lodNear.visible = false;
            e.lodFar.visible = true;
          }
          if (e.detailNear) e.detailNear.visible = false;
        }
        this._wasOverview = true;
      }
      if (vehicles) {
        for (let i = 0; i < vehicles.length; i++) {
          const v = vehicles[i];
          if (v?.group) v.group.visible = true;
        }
      }
      if (remotePlayers) {
        for (const rp of remotePlayers.values()) {
          if (rp?.root) rp.root.visible = true;
        }
      }
      return;
    }

    this._wasOverview = false;
    const distSqMap = this._tierDistSq;
    const fenceLodSq = this._fenceLodSq;

    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (!e.obj.parent || e.obj.userData?.deletedByMap) continue;
      const maxSq = distSqMap[e.tier] ?? distSqMap.building;
      let vis;
      let dSq;
      if (e.x1 !== undefined) {
        const dx1 = e.x1 - refX;
        const dz1 = e.z1 - refZ;
        const dx2 = e.x2 - refX;
        const dz2 = e.z2 - refZ;
        dSq = Math.max(dx1 * dx1 + dz1 * dz1, dx2 * dx2 + dz2 * dz2);
        vis = dSq <= maxSq;
      } else {
        const dx = e.x - refX;
        const dz = e.z - refZ;
        dSq = dx * dx + dz * dz;
        vis = dSq <= maxSq;
      }
      if (e.obj.visible !== vis) e.obj.visible = vis;

      if (e.detailNear) {
        const threshold = e.detailNear.visible ? TRAILER_DETAIL_EXIT_SQ : TRAILER_DETAIL_ENTER_SQ;
        e.detailNear.visible = vis && dSq <= threshold;
      }
      if (vis && e.lodNear && e.lodFar) {
        const useNear = dSq <= fenceLodSq;
        if (e.lodNear.visible !== useNear) e.lodNear.visible = useNear;
        if (e.lodFar.visible !== !useNear) e.lodFar.visible = !useNear;
      }
    }

    if (vehicles) {
      const vehMaxSq = distSqMap.vehicle;
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (!v?.group) continue;
        if (v === activeVehicle) {
          v.group.visible = true;
          continue;
        }
        const dx = v.x - refX;
        const dz = v.z - refZ;
        const vis = dx * dx + dz * dz <= vehMaxSq;
        if (v.group.visible !== vis) v.group.visible = vis;
      }
    }

    if (npcEntries) {
      const npcMaxSq = distSqMap.npc;
      const vehMaxSq = distSqMap.vehicle;
      for (const entry of npcEntries.values()) {
        const grp = entry?.built?.group;
        if (!grp || !grp.visible) continue; // respect inVehicle hidden state
        const dx = grp.position.x - refX;
        const dz = grp.position.z - refZ;
        const maxSq = entry.seated ? vehMaxSq : npcMaxSq;
        if (dx * dx + dz * dz > maxSq) {
          grp.visible = false;
        }
      }
    }

    if (remotePlayers) {
      const rpMaxSq = distSqMap.remotePlayer;
      for (const rp of remotePlayers.values()) {
        if (!rp?.root) continue;
        const dx = rp.x - refX;
        const dz = rp.z - refZ;
        const vis = dx * dx + dz * dz <= rpMaxSq;
        if (rp.root.visible !== vis) rp.root.visible = vis;
      }
    }
  }
}
