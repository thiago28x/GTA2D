import * as THREE from "three";
import { landHeight } from "../shared/island-math.js";
import { pointInParts, partsArea, groupPatchesByMaterialAndChunk } from "../shared/ground-resolver.js";
import { buildGradedCap } from "./terrain-grade.js";
import { updatePads } from "./ground-pads.js";
import { createGrassTexture } from "../buildings3d/textures.js";

export function fitSitePads(pads, ground, id, lotId, options, map) {
  const owner = ground.getOwner(id);
  if (owner?.type === "building" && owner.entry.foundation === "flatten") return pads;
  const trimmed = updatePads(pads, ground.getPadMask(id, lotId), options, map);
  if (owner?.type === "building") {
    const automatic = options?.mode !== "original";
    const yard = pads.find(pad => pad.userData.lawn)?.parent;
    for (const prop of yard?.children || []) {
      if (prop.userData.groundPad) continue;
      const {x,z} = prop.getWorldPosition(new THREE.Vector3());
      prop.visible = !automatic || (!prop.userData.picketFence && pointInParts(x,z,owner.lot)
        && !pointInParts(x,z,owner.driveway?.parts));
    }
    if (!automatic) return trimmed;
    for (const pad of pads) {
      if (pad.userData.lawn || pad.userData.isDriveway) pad.visible = false;
    }
  }
  return trimmed;
}

function polygonShape([outer, ...holes]) {
  const points = ring => ring.map(([x,z]) => new THREE.Vector2(x,z));
  const shape = new THREE.Shape(points(outer));
  shape.holes = holes.map(ring => new THREE.Path(points(ring)));
  return shape;
}

function fenceBoxes(layer, fences, map) {
  const boxes = [];
  for (const {a, b, kind, height = 1} of fences) {
    const dx = b[0]-a[0], dz = b[1]-a[1];
    const length = Math.hypot(dx,dz);
    const angle = -Math.atan2(dz,dx);
    const add = (t,y,w,h,d,color) => {
      const x = a[0]+dx*t, z = a[1]+dz*t;
      const matrix = new THREE.Matrix4().makeRotationY(angle);
      matrix.scale(new THREE.Vector3(w,h,d));
      matrix.setPosition(x,landHeight(x,z,map)+y,z);
      boxes.push({matrix,color});
    };
    if (kind === "hedge" || kind === "wall") {
      add(.5,height/2,length,height,.18,kind === "hedge" ? 0x507442 : 0xc7bb9d);
    } else {
      for (const y of [.3,.78]) add(.5,height*y,length,.08,.07,0xa58b69);
      const count = Math.ceil(length / (kind === "picket" ? .24 : 1.6));
      for (let i=0; i<=count; i++) add(i/count,height/2,.1,height,.1,0xe2d5b9);
    }
  }
  if (!boxes.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),boxes.length);
  boxes.forEach(({matrix,color},i) => {
    mesh.setMatrixAt(i,matrix);
    mesh.setColorAt(i,new THREE.Color(color));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  layer.add(mesh);
}

// Keep intact authored models and their painted details wherever they fit.
export function createGroundLayer(map, ground) {
  const layer = new THREE.Group();
  const replaced = new Set(ground.diagnostics
    .filter(issue => issue.type === "override-suppress")
    .map(issue => issue.objectId));
  for (const id of ground.displacedFoliage) replaced.add(id);
  const patches = ground.patches.filter(patch => {
    if (patch.source !== "surface") return true;
    const site = ground.getSurface(patch.objectId);
    return site.override?.color || site.override?.material ||
      partsArea(site.allowed) < site.fp.w * site.fp.d - .01;
  });
  for (const site of ground.surfaces) {
    if (!site.allowed.length || site.override?.hideSurface) replaced.add(site.entry.id);
  }
  for (const patch of patches) if (patch.source === "surface") replaced.add(patch.objectId);
  for (const group of groupPatchesByMaterialAndChunk(patches)) {
    const first = group.patches[0];
    const material = new THREE.MeshLambertMaterial({color: first.color || "#aaa598"});
    const shapes = group.patches.flatMap(p => p.parts.map(polygonShape));
    const mesh = buildGradedCap(shapes,map,material);
    mesh.position.y = first.height;
    layer.add(mesh);
  }
  const floorMeshes = [];
  if (ground.flattenedLots?.length) {
    const levelMap = { ...map, terrain: { ...(map.terrain || {}), elevationZones: [] } };
    const texture = createGrassTexture("#7dc243", 901);
    layer.userData.foundationTexture = texture;
    for (const lot of ground.flattenedLots) {
      const shapes = lot.parts.map(polygonShape);
      const material = new THREE.MeshLambertMaterial({ map: texture });
      const mesh = buildGradedCap(shapes, levelMap, material);
      mesh.position.y = lot.height;
      mesh.userData.groundPad = true;
      floorMeshes.push(mesh);
      layer.add(mesh);
    }
  }
  const fences = [...ground.fences];
  for (const fence of ground.authoredFences) {
    if (!fence.clipped) continue;
    replaced.add(fence.id);
    for (const segment of fence.segments) fences.push({...segment,kind:fence.kind,height:fence.height});
  }
  fenceBoxes(layer,fences,map);
  for (const [id,car] of ground.carResults) if (!car.valid) replaced.add(id);
  return {layer,replaced,floorMeshes};
}

export function disposeGroundLayer(layer) {
  layer.removeFromParent();
  for (const mesh of layer.children) {
    mesh.geometry.dispose();
    mesh.material.dispose();
    if (mesh.isInstancedMesh) mesh.dispose();
  }
  layer.userData.foundationTexture?.dispose();
}
