/**
 * Tiered distance culling & LOD manager for static island/world geometry
 * and dynamic entities (vehicles, NPCs, remote players).
 *
 * Avoids hard camera.far clipping (sky dome & ocean need far=500) by toggling
 * visibility on categorized object groups and swapping close/far LOD children.
 * Overview mode disables culling so the entire island stays visible.
 */

export const DRAW_DISTANCE_PRESETS = [
  { id: 0, label: "Near", scale: 65 / 135, buildingDist: 65, shortShadows: true, depthOnly: true },
  { id: 1, label: "Low", scale: 0.70, buildingDist: 95, shortShadows: true },
  { id: 2, label: "Medium", scale: 1.00, buildingDist: 135 },
  { id: 3, label: "High", scale: 1.35, buildingDist: 180 },
  { id: 4, label: "Max", scale: 2.00, buildingDist: 265 },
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
export const BUILDING_DETAIL_RANGE = { restore: 32, hide: 38 };
export const BUILDING_SHADOW_RANGE = { restore: 20, hide: 26 };

const HAZE_PULL_IN_SECONDS = 0.45;
const HAZE_CLEAR_SECONDS = 0.65;

// Keep the street clear. Reach peak haze a little before the center-based
// culling edge, since the near sides of most buildings lie inside that edge.
export function coastalHazeBand(buildingDist) {
  const margin = Math.min(22, Math.max(10, buildingDist * 0.13));
  const width = Math.min(42, Math.max(16, buildingDist * 0.17));
  return { start: buildingDist - margin - width, end: buildingDist - margin };
}

export function sqDistanceToBuilding(bounds, x, z) {
  const dx = Math.max(bounds.minX - x, 0, x - bounds.maxX);
  const dz = Math.max(bounds.minZ - z, 0, z - bounds.maxZ);
  return dx * dx + dz * dz;
}

function inHysteresisBand(currentlyVisible, distanceSq, { restore, hide }) {
  const edge = currentlyVisible ? hide : restore;
  return distanceSq <= edge * edge;
}

function setDetailShadows(entry, visible) {
  if (entry.detailCasts === visible) return;
  entry.detailCasts = visible;
  for (const mesh of entry.detailCasters) mesh.castShadow = visible;
}

function prepareEntry(entry) {
  if (!entry?.obj || entry.obj.userData?.deletedByMap) return null;
  const detail = entry.obj.children?.find(obj => obj.userData.trailerCloseDetail);
  if (!entry.buildingDetail) return detail ? { ...entry, detailNear: detail } : entry;
  const detailCasters = [];
  if (entry.limitBuildingShadows) {
    entry.buildingDetail.traverse(obj => { if (obj.isMesh && obj.castShadow) detailCasters.push(obj); });
  }
  return {
    ...entry, detailNear: detail, detailCasters, detailCasts: true,
    detailStreetVisible: entry.buildingDetail.visible, detailStreetCasts: true,
  };
}

export function getDrawDistancePreset(level) {
  // Missing storage must still mean Medium. Zero is a saved Near setting.
  const id = level == null || level === "" ? 2 : Math.round(Number(level));
  return DRAW_DISTANCE_PRESETS[id] ?? DRAW_DISTANCE_PRESETS[2];
}

export class DrawDistanceManager {
  constructor(initialLevel = 2, { staticWindowMeters = 0 } = {}) {
    this.entries = [];
    this._staticWindowMeters = Number.isFinite(staticWindowMeters) ? Math.max(0, staticWindowMeters) : 0;
    this._staticWindowEntries = [];
    this._staticWindowReach = {};
    this._staticWindowX = this._staticWindowZ = null;
    this._tierDistSq = {};
    this._fenceLodSq = 0;
    this._wasOverview = false;
    this.setLevel(initialLevel);
  }

  setLevel(level, { transition = false } = {}) {
    this.limit = getDrawDistancePreset(level);
    this._slowMs = this._fastMs = 0;
    this._recoveryMs = 15000;
    if (transition && this.preset) {
      this._requestPreset(this.limit);
    } else {
      this._hazeTransition = null;
      this.hazeDistance = this.limit.buildingDist;
      this._setActivePreset(this.limit);
    }
    return this.preset;
  }

  _setActivePreset(preset) {
    this.preset = preset;
    this._recomputeThresholds();
  }

  _requestPreset(preset) {
    if (this._hazeTransition?.preset === preset) return;
    const expanding = preset.buildingDist > this.preset.buildingDist;
    // Draw the new scenery while the old haze still masks it. In the other
    // direction leave scenery visible until the tighter haze is in place.
    if (expanding) this._setActivePreset(preset);
    if (this.hazeDistance === preset.buildingDist) {
      this._hazeTransition = null;
      if (this.preset !== preset) this._setActivePreset(preset);
      return;
    }
    this._hazeTransition = {
      preset, from: this.hazeDistance, elapsed: 0,
      duration: preset.buildingDist < this.hazeDistance ? HAZE_PULL_IN_SECONDS : HAZE_CLEAR_SECONDS,
    };
  }

  advanceHaze(dt) {
    const transition = this._hazeTransition;
    if (!transition) return false;
    transition.elapsed += Math.max(0, dt);
    const t = Math.min(1, transition.elapsed / transition.duration);
    const eased = t * t * (3 - 2 * t);
    this.hazeDistance = transition.from + (transition.preset.buildingDist - transition.from) * eased;
    if (t === 1) {
      this._hazeTransition = null;
      if (this.preset !== transition.preset) {
        this._setActivePreset(transition.preset);
        return true;
      }
    }
    return false;
  }

  // Sample foreground play in half-second windows. Step down quickly, then
  // wait for sustained headroom before trying a more expensive view again.
  adjustForFps(fps, elapsedMs) {
    if (this._hazeTransition || elapsedMs > 1000 || elapsedMs <= 0) {
      this._slowMs = this._fastMs = 0;
      return null;
    }
    this._slowMs = fps < 50 ? this._slowMs + elapsedMs : 0;
    this._fastMs = fps >= 58 ? this._fastMs + elapsedMs : 0;
    let level = this.preset.id;
    if (level > 0 && this._slowMs >= 1500) {
      level--;
    } else if (level < this.limit.id && this._fastMs >= this._recoveryMs) {
      level++;
      // Back off repeated attempts if the next level proves too costly.
      this._recoveryMs = Math.min(120000, this._recoveryMs * 2);
    } else {
      return null;
    }
    this._slowMs = this._fastMs = 0;
    const next = getDrawDistancePreset(level);
    this._requestPreset(next);
    return next;
  }

  _recomputeThresholds() {
    this.invalidateStaticWindow();
    const s = this.preset.scale;
    for (const [tier, base] of Object.entries(BASE_TIER_DIST)) {
      // Short scenery ranges should not hide other players or oncoming
      // vehicles any sooner than Low. Keep riders paired with their vehicles.
      const actor = tier === "vehicle" || tier === "npc" || tier === "remotePlayer";
      const d = base * (actor ? Math.max(0.70, s) : s);
      this._tierDistSq[tier] = d * d;
      // A point visible from any position in the camera window cannot lie
      // outside these per-axis bounds (triangle inequality). The full
      // original circular distance test still controls visibility and LOD.
      this._staticWindowReach[tier] = d + this._staticWindowMeters + 1e-6;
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
    if (!prepared) return;
    this.entries.push(prepared);
    this.invalidateStaticWindow();
  }

  // Gameplay registers static island roots. Call this after replacing or
  // moving one outside the manager. Dynamic actors below never use it.
  invalidateStaticWindow() {
    this._staticWindowX = this._staticWindowZ = null;
  }

  addMany(list) {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      this.add(list[i]);
    }
  }

  updateVehicles(refX, refZ, vehicles, activeVehicle) {
    if (vehicles) {
      const vehMaxSq = this._tierDistSq.vehicle;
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
          if (!e.obj.visible) {
            e.obj.visible = true;
            e.setFoliageVisibility?.(true);
          }
          if (e.lodNear && e.lodFar) {
            e.lodNear.visible = false;
            e.lodFar.visible = true;
          }
          if (e.detailNear) e.detailNear.visible = false;
          if (e.buildingDetail) {
            e.buildingDetail.visible = !e.hideBuildingDetail;
            // Preserve structural shadows; only tiny casters are suppressed.
            if (e.limitBuildingShadows) setDetailShadows(e, false);
          }
        }
        this._wasOverview = true;
        this.invalidateStaticWindow();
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
    const windowSize = this._staticWindowMeters;
    const useWindow = windowSize > 0 && Number.isFinite(refX) && Number.isFinite(refZ);
    const rebuildWindow = useWindow && (this._staticWindowX === null ||
      Math.abs(refX - this._staticWindowX) > windowSize || Math.abs(refZ - this._staticWindowZ) > windowSize);
    if (rebuildWindow) {
      this._staticWindowX = refX;
      this._staticWindowZ = refZ;
      this._staticWindowEntries.length = 0;
    } else if (!useWindow && this._staticWindowX !== null) {
      this.invalidateStaticWindow();
    }
    // On every recenter use the full scan to retire objects left behind.
    // Between centers all omitted entries are already hidden, by proof, so
    // only the conservative original-order candidates can affect rendering.
    const staticEntries = useWindow && !rebuildWindow ? this._staticWindowEntries : entries;
    for (let i = 0; i < staticEntries.length; i++) {
      const e = staticEntries[i];
      if (rebuildWindow) {
        const reach = this._staticWindowReach[e.tier] ?? this._staticWindowReach.building;
        const segment = e.x1 !== undefined;
        const x = segment ? e.x1 : e.x, z = segment ? e.z1 : e.z;
        const known = Number.isFinite(x) && Number.isFinite(z);
        if (!known || (Math.abs(x - refX) <= reach && Math.abs(z - refZ) <= reach)) {
          this._staticWindowEntries.push(e);
        }
      }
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
      if (e.obj.visible !== vis) {
        e.obj.visible = vis;
        e.setFoliageVisibility?.(vis);
      }

      if (e.detailNear) {
        const threshold = e.detailNear.visible ? TRAILER_DETAIL_EXIT_SQ : TRAILER_DETAIL_ENTER_SQ;
        const detailVisible = vis && dSq <= threshold;
        if (e.detailNear.visible !== detailVisible) e.detailNear.visible = detailVisible;
      }
      if (e.buildingDetail) {
        const façadeSq = vis ? sqDistanceToBuilding(e.buildingBounds, refX, refZ) : Infinity;
        if (e.hideBuildingDetail) {
          e.detailStreetVisible = vis && inHysteresisBand(e.detailStreetVisible, façadeSq, BUILDING_DETAIL_RANGE);
          if (e.buildingDetail.visible !== e.detailStreetVisible) e.buildingDetail.visible = e.detailStreetVisible;
        }
        if (e.limitBuildingShadows) {
          e.detailStreetCasts = vis && inHysteresisBand(e.detailStreetCasts, façadeSq, BUILDING_SHADOW_RANGE);
          setDetailShadows(e, e.detailStreetCasts);
        }
      }
      if (vis && e.lodNear && e.lodFar) {
        const useNear = dSq <= fenceLodSq;
        if (e.lodNear.visible !== useNear) e.lodNear.visible = useNear;
        if (e.lodFar.visible !== !useNear) e.lodFar.visible = !useNear;
      }
    }

    this.updateVehicles(refX, refZ, vehicles, activeVehicle);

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
