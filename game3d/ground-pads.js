import * as THREE from "three";
import clip from "./vendor/polygon-clipping.js";
import { clipPoolGroundParts, overlappingPoolOpenings } from "./pool-ground.js";
import { drapeMeshes } from "./terrain-grade.js";
import { capsule } from "./land-brush.js";
import { resolveStandaloneFences } from "../shared/ground-resolver.js";
import { landParts, normalizePad } from "../shared/island-map-schema.js";
import { getCustomIslandPolygon, getIslandBoundsZ, getIslandHalfLen, hasTerrainGrade, landHeight, isPointInPolygon2D } from "../shared/island-math.js";

// Match the vertices used by the rendered plateau (not the wider sand rim).
export function plateauEdges(map) {
  const half = getIslandHalfLen(map);
  const north = [], south = [];
  for (let i = 0; i <= 72; i++) {
    const x = -half + 2 * half * (i / 72);
    const b = getIslandBoundsZ(x, map);
    if (!b) continue;
    north.push([x, b.northZ]);
    south.push([x, b.southZ]);
  }
  return { north, south };
}

export function padTerrain(map) {
  if (getCustomIslandPolygon(map)) return landParts(map.terrain);
  const { north, south } = plateauEdges(map);
  return [[[...north, ...south.reverse()]]];
}

function projectedBox(matrix, w, d, x = 0, z = 0) {
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) => {
    const p = new THREE.Vector3(x + i*w/2, 0, z + j*d/2).applyMatrix4(matrix);
    return [p.x, p.z];
  });
}

// Skip polygon operations on inland lots. Include edges entirely inside the
// rectangle too, so a small pond can't disappear underneath a large pad.
function nearbyEdges(rect, land, margin) {
  const xs = rect.map(p => p[0]), zs = rect.map(p => p[1]);
  const left = Math.min(...xs)-margin, right = Math.max(...xs)+margin;
  const back = Math.min(...zs)-margin, front = Math.max(...zs)+margin;
  const edges = [];
  for (const part of land) for (const ring of part) {
    let a = ring.at(-1);
    for (const b of ring) {
      if (Math.max(a[0],b[0]) >= left && Math.min(a[0],b[0]) <= right &&
          Math.max(a[1],b[1]) >= back && Math.min(a[1],b[1]) <= front) edges.push([a,b]);
      a = b;
    }
  }
  return edges;
}

function onLand([x,z], land) {
  return land.some(([outer,...holes]) => isPointInPolygon2D(x,z,outer) &&
    !holes.some(h => isPointInPolygon2D(x,z,h)));
}

function shapes(parts, inv) {
  const points = ring => ring.map(([x,z]) => {
    const p = new THREE.Vector3(x,0,z).applyMatrix4(inv);
    return new THREE.Vector2(p.x,-p.z);
  });
  return parts.map(([outer,...holes]) => {
    const shape = new THREE.Shape(points(outer));
    shape.holes = holes.map(h => new THREE.Path(points(h)));
    return shape;
  });
}

const cache = new WeakMap();

function trim(mesh, land, settings, grade, poolOpenings) {
  const {width, depth, height, tile} = mesh.userData.groundPad;
  const {mode, setback, x, z} = settings;
  const scale = mesh.getWorldScale(new THREE.Vector3());
  // Scale markings and secondary surfaces about the same local origin.
  const standalone = !mesh.parent || mesh.userData.lotId;
  const dx = x / scale.x + (standalone ? 0 : mesh.position.x * (settings.width - 1));
  const dz = z / scale.z + (standalone ? 0 : mesh.position.z * (settings.depth - 1));
  const w = width * settings.width, d = depth * settings.depth;
  const rect = projectedBox(mesh.matrixWorld, w, d, dx, dz);
  const edges = mode === "auto" ? nearbyEdges(rect, land, setback) : [];
  const inside = mode === "original" || (mode === "auto" && onLand(rect[0],land));
  const pools = overlappingPoolOpenings(rect,poolOpenings);
  const key = JSON.stringify([settings,scale.x,inside,edges,edges.length || grade || pools.length ? rect : null, grade?.base, pools]);
  const previous = cache.get(mesh);
  if (previous?.key === key && previous.terrain === grade?.map.terrain) {
    mesh.visible = previous.visible;
    return previous.trimmed;
  }

  let parts = inside ? [[rect]] : [];
  if (edges.length) {
    parts = clip.intersection([rect], land);
    if (mesh.userData.civicApron) {
      // Discard disconnected pieces across a narrow street.
      const start = new THREE.Vector3(0, 0, -d / 2 + 0.02).applyMatrix4(mesh.matrixWorld);
      parts = parts.filter(part => onLand([start.x, start.z], [part]));
    }
    if (parts.length && setback) {
      parts = clip.difference(parts, ...edges.map(([a,b]) => [capsule(a,b,setback)]));
    }
  }
  if (pools.length) parts = clipPoolGroundParts(parts,pools);
  const area = parts.reduce((sum, rings) => sum + rings.reduce((n,ring,i) =>
    n + (i ? -1 : 1)*Math.abs(THREE.ShapeUtils.area(ring.map(([x,z]) => new THREE.Vector2(x,z)))), 0), 0);
  const trimmed = (mode === "auto" || pools.length > 0) && area < w*d*scale.x*scale.z - 1e-6;

  // Rebuild from the authored box, never from a previous cut. Lift flush
  // lawns by up to 1 cm in world space, keeping paths and road paint above them.
  const top = mesh.position.y + height/2;
  // Only raise pads whose authored top is flush with the terrain.
  const lift = Math.abs(top) < 0.025 ? Math.min(Math.max(0.012-top, 0), 0.035) : 0;
  let geo;
  if (!parts.length) {
    geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([], 3));
  } else if (lift && mode === "auto" && !trimmed) {
    // A flush yard has no exposed curb. Vertical box faces would create
    // a dotted outline where the normal pass sees a subpixel side wall.
    geo = trimmed
      ? new THREE.ShapeGeometry(shapes(parts, mesh.matrixWorld.clone().invert()))
      : new THREE.PlaneGeometry(w,d).translate(dx,-dz,0);
    geo.rotateX(-Math.PI/2).translate(0, top + lift, 0);
  } else if (!trimmed) {
    // Sample across long parking areas and driveways, including their paint.
    const nx = grade ? Math.ceil(w*scale.x/1.5) : 1;
    const nz = grade ? Math.ceil(d*scale.z/1.5) : 1;
    geo = new THREE.BoxGeometry(w,height,d,nx,1,nz).translate(dx,lift,dz);
  } else {
    geo = new THREE.ExtrudeGeometry(shapes(parts, mesh.matrixWorld.clone().invert()),
      { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI/2).translate(0,lift-height/2,0);
  }
  const {position, normal, uv} = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = (position.getX(i)-dx+w/2)/tile;
    const v = (position.getZ(i)-dz+d/2)/tile;
    uv.setXY(i, Math.abs(normal.getX(i)) > 0.5 ? v : u,
      Math.abs(normal.getY(i)) > 0.5 ? v : (position.getY(i)-lift+height/2)/tile);
  }
  if (previous) mesh.geometry.dispose();
  mesh.geometry = geo;
  mesh.visible = !!parts.length;
  if (mesh.material) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (m && !m.polygonOffset) {
        m.polygonOffset = true;
        m.polygonOffsetFactor = -1;
        m.polygonOffsetUnits = -1;
      }
    }
  }
  if (grade && mesh.visible) drapeMeshes(mesh, grade.map, grade.base, grade.clearance || 0);
  cache.set(mesh, {key, trimmed, visible: mesh.visible, terrain: grade?.map.terrain});
  return trimmed;
}

export function padMeshes(obj) {
  const pads = [];
  obj.traverse(m => {
    if (!m.userData.groundPad) return;
    modelPadKey(m, pads.length);
    pads.push(m);
  });
  return pads;
}

const propOrigins = new WeakMap();

// Yard groups contain only surface pads and freestanding props. Leave models
// with a lawn directly on the building root (e.g. mansions) rigid.
function fitYard(yard, map, mode) {
  if (!yard?.parent?.userData.modelScale) return;
  const graded = mode === "auto" && hasTerrainGrade(map);
  const center = yard.parent.getWorldPosition(new THREE.Vector3());
  const base = graded ? landHeight(center.x,center.z,map) : 0;
  const scale = yard.getWorldScale(new THREE.Vector3()).y;
  for (const prop of yard.children) {
    if (prop.userData.groundPad) continue;
    const origin = propOrigins.get(prop) ?? {y: prop.position.y, tilt: prop.rotation.z};
    propOrigins.set(prop, origin);
    prop.position.y = origin.y;
    prop.rotation.z = origin.tilt;
    if (!graded) continue;
    const {x,z} = prop.getWorldPosition(new THREE.Vector3());
    prop.position.y += (landHeight(x,z,map)-base)/scale;
    if (prop.userData.picketFence) {
      // Both fence LODs share the same local X axis.
      const axis = new THREE.Vector3(1,0,0).transformDirection(prop.matrixWorld);
      const rise = landHeight(x+axis.x,z+axis.z,map)-landHeight(x-axis.x,z-axis.z,map);
      prop.rotation.z += Math.atan2(rise,2);
    }
  }
  if (graded) return {base, map};
}

const meshKeys = new WeakMap();
export function modelPadKey(mesh, index) {
  if (meshKeys.has(mesh)) return meshKeys.get(mesh);
  const { width, height, depth } = mesh.userData.groundPad;
  const nums = [width, height, depth, ...mesh.position, ...mesh.rotation.toArray().slice(0, 3)];
  const signature = mesh.name + ":" + nums.map(n => Math.round(n * 1000)).join(",");
  let hash = 2166136261;
  for (const c of signature) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  const key = "mesh:" + index + ":" + (hash >>> 0).toString(36);
  meshKeys.set(mesh, key);
  return key;
}

const hiddenPadIndex = new WeakMap();
export function hiddenModelPads(map, objectId) {
  const raw = map?.ground?.hiddenPads;
  if (!raw?.length || !objectId) return undefined;
  if (!hiddenPadIndex.has(raw)) {
    const byObject = new Map();
    for (const [id, part] of raw) {
      if (!part.startsWith("mesh:")) continue;
      if (!byObject.has(id)) byObject.set(id, new Set());
      byObject.get(id).add(part);
    }
    hiddenPadIndex.set(raw, byObject);
  }
  return hiddenPadIndex.get(raw).get(objectId);
}

export function updatePads(pads, land, options, map, lotMask = false, objectId = null, poolOpenings = []) {
  const settings = normalizePad(options);
  const yard = pads.find(p => p.userData.lawn)?.parent;
  const grade = fitYard(yard, map, settings.mode);
  let trimmed = false;
  let coastLand = null;
  const hidden = hiddenModelPads(map, objectId);
  for (let i = 0; i < pads.length; i++) {
    const mesh = pads[i];
    if (hidden?.has(modelPadKey(mesh, i))) {
      mesh.visible = false;
      continue;
    }
    // Use the island's continuous grass in the editor, previews and game.
    // Explicit original pads can still provide a deck over water.
    if (mesh.userData.lawn && settings.mode !== "original") {
      mesh.visible = false;
      continue;
    }
    if (mesh.userData.civicApron) {
      // Extend the preview slab from the threshold, then cut it at the lot or sidewalk.
      const pad = mesh.userData.groundPad;
      const depth = mesh.userData.civicApron;
      mesh.position.z += (depth - pad.depth) / 2;
      pad.depth = depth;
      mesh.updateWorldMatrix(true, false);
      const mask = lotMask || !map?.roads ? land : resolveStandaloneFences(map).buildable;
      const surface = map?.terrain ? { map, base: mesh.matrixWorld.elements[13], clearance: 0.035 } : undefined;
      if (trim(mesh, mask, { ...normalizePad(), mode: "auto", setback: 0 }, surface, poolOpenings)) trimmed = true;
      continue;
    }
    mesh.updateWorldMatrix(true,false);
    // Integrated parking lots (and their stripes, curbs, aprons & arrows) are
    // part of the building: clip them only against the coastline so a neighbor's
    // Voronoi bisector can never slice a parking lot diagonally, and the road
    // reserve can never pull the lot back from its entrance apron.
    const isParkingPiece = Boolean(mesh.userData.parking || mesh.userData.parkingPart);
    if (isParkingPiece) {
      if (!coastLand) coastLand = map?.terrain ? padTerrain(map) : land;
      const parkSettings = { ...settings, mode: "auto", setback: 0 };
      if (trim(mesh, coastLand, parkSettings, undefined, poolOpenings)) trimmed = true;
      continue;
    }
    const meshSettings = settings.mode === "hidden" && mesh.userData.keepPad
      ? { ...settings, mode: "auto" } : settings;
    if (trim(mesh,land,meshSettings,mesh.parent === yard ? grade : undefined, poolOpenings)) trimmed = true;
  }
  return trimmed;
}

// Editor only. Use the building body, excluding the larger yard and driveway.
export function unsupportedArea(obj, land) {
  const size = obj.userData.supportSize;
  if (!size) return null;
  obj.updateWorldMatrix(true,false);
  const rect = projectedBox(obj.matrixWorld,...size);
  if (!nearbyEdges(rect,land,0).length && onLand(rect[0], land)) return null;
  const water = clip.difference([rect], land);
  if (!water.length) return null;
  return new THREE.ShapeGeometry(shapes(water, new THREE.Matrix4())).rotateX(-Math.PI/2);
}

// Capture top faces before static batching removes the original meshes.
// Bucket triangles so height queries only inspect nearby surfaces.
const floors = new WeakMap();
const cell = (x,z) => Math.floor(x/12)*65536 + Math.floor(z/12);

export function indexPadFloors(map, pads) {
  if (!map) return;
  const grid = new Map();
  floors.set(map, grid);
  for (const mesh of pads) {
    if (!mesh.visible) continue;
    const g = mesh.geometry;
    const {position, normal} = g.attributes;
    for (let i=0; i<(g.index?.count ?? position.count); i+=3) {
      const ids = [i,i+1,i+2].map(j => g.index?.getX(j) ?? j);
      if (normal.getY(ids[0]) < 0.5) continue;
      const points = ids.map(j => new THREE.Vector3().fromBufferAttribute(position,j).applyMatrix4(mesh.matrixWorld));
      const tri = new THREE.Triangle(...points);
      const {min,max} = new THREE.Box3().setFromPoints(points);
      for (let x=Math.floor(min.x/12); x<=Math.floor(max.x/12); x++) {
        for (let z=Math.floor(min.z/12); z<=Math.floor(max.z/12); z++) {
          const key = cell(x*12,z*12);
          if (!grid.has(key)) grid.set(key, []);
          grid.get(key).push(tri);
        }
      }
    }
  }
}

const ab = new THREE.Vector3(), ac = new THREE.Vector3();
export function padHeight(map,x,z) {
  const faces = floors.get(map)?.get(cell(x,z));
  let y = 0;
  if (faces) for (const face of faces) {
    // Interpolate in XZ so a sloping pad supports feet at the query point.
    const {a,b,c} = face;
    ab.subVectors(b,a);
    ac.subVectors(c,a);
    const det = ab.x*ac.z - ab.z*ac.x;
    if (Math.abs(det) < 1e-12) continue;
    const u = ((x-a.x)*ac.z - (z-a.z)*ac.x)/det;
    const v = ((z-a.z)*ab.x - (x-a.x)*ab.z)/det;
    if (u >= -1e-8 && v >= -1e-8 && u+v <= 1+1e-8) y = Math.max(y, a.y + u*ab.y + v*ac.y);
  }
  return y;
}

// Original mode can intentionally extend over water. Save its uncut boxes
// with the map so the simulation doesn't need a renderer to detect them.
export function originalDecks(pads) {
  return pads.filter(m => m.visible).map(m => {
    m.updateWorldMatrix(true,false);
    m.geometry.computeBoundingBox();
    const box = m.geometry.boundingBox;
    const center = box.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld);
    const size = box.getSize(new THREE.Vector3()).multiply(m.getWorldScale(new THREE.Vector3()));
    return [center.x, center.z, size.x/2, size.z/2, Math.atan2(-m.matrixWorld.elements[2],m.matrixWorld.elements[0])];
  });
}
