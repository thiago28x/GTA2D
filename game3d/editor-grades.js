import { hasTerrainGrade, surfaceHeight } from "../shared/island-math.js";
import { fitHouseFoundation } from "./terrain-grade.js";
import { poolBasinSpec } from "../shared/pool-props.js";
import { poolBaseHeight } from "../shared/pool-depth.js";

// Grade edits are in world space, not camera space. After a stable map build,
// ordinary orbit/pan/zoom needs no record scan. Updates target edited poses;
// terrain/roads/lot geometry changes still request a full exact reconciliation.
export class EditorGrades {
  #map = null;
  #version = -1;
  #all = true;
  #dirty = new Set();

  invalidate() { this.#all = true; }
  mark(record) { if (record) this.#dirty.add(record); }

  sync(records, map, { assets, ground, onMoved }) {
    const full = this.#all || this.#map !== map || this.#version !== records.version;
    if (!full && !this.#dirty.size) return 0;
    const candidates = full ? records.values() : this.#dirty.values();
    const graded = hasTerrainGrade(map), terrain = map.terrain, roads = map.roads;
    let inspected = 0;
    for (const rec of candidates) {
      if (rec.deleted || records.get(rec.id) !== rec) continue;
      inspected++;
      const obj = rec.obj, { x, z } = obj.position, data = obj.userData;
      const surface = assets.get(rec.assetType)?.surface;
      const road = rec.category === "car" || surface === "road";
      if (surface === "water" || !road && !graded && !data.editorGrade ||
          !road && rec.source === "default" && !data.modelScale && !data.fitFoundation) continue;
      const support = !road && rec.foundation === "flatten" ? ground : null;
      if (data.gradeX === x && data.gradeZ === z && obj._gradeTerrain === terrain && obj._gradeRoads === roads &&
          obj._gradeSamplingMap === map && obj._gradeSupport === support && data.gradeFoundation === rec.foundation &&
          data.gradeYaw === obj.rotation.y && data.gradeScale === obj.scale.x) continue;
      const grade = road ? surfaceHeight(x, z, map)
        : poolBasinSpec(rec.assetType) ? poolBaseHeight({assetType:rec.assetType,pos:[x,0,z],scale:obj.scale.x,rotY:obj.rotation.y},map) ?? 0
        : support?.getOwner(rec.id)?.foundationHeight ?? fitHouseFoundation(obj, map);
      const previous = data.editorGrade ?? 0;
      obj.position.y += grade - previous;
      Object.assign(data, {
        editorGrade: grade, gradeX: x, gradeZ: z, gradeYaw: obj.rotation.y,
        gradeScale: obj.scale.x, gradeFoundation: rec.foundation,
      });
      obj._gradeTerrain = terrain; obj._gradeRoads = roads;
      obj._gradeSamplingMap = map; obj._gradeSupport = support;
      if (Math.abs(grade - previous) > 1e-4) onMoved(rec);
    }
    this.#dirty.clear();
    this.#map = map;
    this.#version = records.version;
    this.#all = false;
    return inspected;
  }
}

export function captureEditorPose(rec) {
  return { rec, pos: rec.obj.position.clone(), rotY: rec.obj.rotation.y, grade: rec.obj.userData.editorGrade };
}

export function applyEditorAxisPose({ rec, pos, grade }, axis, delta) {
  const currentGrade = rec.obj.userData.editorGrade ?? 0;
  rec.obj.position.copy(pos).addScaledVector(axis, delta);
  rec.obj.position.y += currentGrade - (grade ?? 0);
}

export function restoreEditorPose({ rec, pos, rotY, grade }) {
  rec.obj.position.copy(pos);
  rec.obj.rotation.y = rotY;
  if (grade === undefined) delete rec.obj.userData.editorGrade;
  else rec.obj.userData.editorGrade = grade;
}

export function changedEditorRecords(poses, { vertical = false, tolerance = 1e-7 } = {}) {
  const moved = [];
  for (const { rec, pos, rotY, grade } of poses) {
    const obj = rec.obj;
    if (Math.abs(obj.position.x - pos.x) > tolerance || Math.abs(obj.position.z - pos.z) > tolerance ||
        vertical && Math.abs(obj.position.y - (obj.userData.editorGrade ?? 0) - (pos.y - (grade ?? 0))) > tolerance ||
        Math.abs(obj.rotation.y - rotY) > tolerance) moved.push(rec);
  }
  return moved;
}
