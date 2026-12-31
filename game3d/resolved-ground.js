import * as THREE from "three";
import { INDUSTRIAL_FENCE, SECURITY_FENCE_KIND, forEachIndustrialFenceWire } from "../shared/industrial-mesh-fence.js";
import { landHeight } from "../shared/island-math.js";
import { poolGroundOpenings } from "../shared/pool-depth.js";
import { clipPoolGroundParts } from "./pool-ground.js";
import { usesOriginalPadLayout } from "../shared/island-map-schema.js";
import { resolveGround, resolveStandaloneFences, pointInParts, partsArea, groupPatchesByMaterialAndChunk } from "../shared/ground-resolver.js";
import { buildGradedCap } from "./terrain-grade.js";
import { updatePads } from "./ground-pads.js";
import { applyPadTopUv, cloneDrivewayMaterial, drivewaySource } from "./driveway-surface.js";
import { createGrassTexture, createHedgeTexture } from "../buildings3d/textures.js";

export function fitSitePads(pads, ground, id, lotId, options, map, poolOpenings) {
  const owner = ground.getOwner(id);

  const trimmed = updatePads(pads, ground.getPadMask(id, lotId), options, map, true, id, poolOpenings);
  if (owner?.type === "building") {
    const automatic = !usesOriginalPadLayout(options);
    const yard = pads.find(pad => pad.userData.lawn)?.parent;
    for (const prop of yard?.children || []) {
      if (prop.userData.groundPad) continue;
      const {x,z} = prop.getWorldPosition(new THREE.Vector3());
      prop.visible = !automatic || (!prop.userData.picketFence && pointInParts(x,z,owner.lot)
        && !pointInParts(x,z,owner.driveway?.parts));
    }
    if (!automatic) return trimmed;
    for (const pad of pads) {
      if (pad.userData.lawn || (pad.userData.isDriveway && !pad.userData.keepPad)) pad.visible = false;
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

function makeSegmentRng(a, b) {
  let s = (
    Math.imul(Math.round(a[0] * 100), 73856093) ^
    Math.imul(Math.round(a[1] * 100), 19349663) ^
    Math.imul(Math.round(b[0] * 100), 83492791) ^
    Math.imul(Math.round(b[1] * 100), 2654435761)
  ) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pushTexturedBox(out, cx, cy, cz, angle, w, h, d, uvScale = 2.0) {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const c = Math.cos(angle), s = Math.sin(angle);
  const wu = w / uvScale, hu = h / uvScale, du = d / uvScale;
  const faces = [
    { n: [0, 0, 1],  v: [[-hw,-hh, hd], [ hw,-hh, hd], [ hw, hh, hd], [-hw, hh, hd]], uv: [[0,0],[wu,0],[wu,hu],[0,hu]] },
    { n: [0, 0, -1], v: [[ hw,-hh,-hd], [-hw,-hh,-hd], [-hw, hh,-hd], [ hw, hh,-hd]], uv: [[0,0],[wu,0],[wu,hu],[0,hu]] },
    { n: [0, 1, 0],  v: [[-hw, hh, hd], [ hw, hh, hd], [ hw, hh,-hd], [-hw, hh,-hd]], uv: [[0,0],[wu,0],[wu,du],[0,du]] },
    { n: [0, -1, 0], v: [[-hw,-hh,-hd], [ hw,-hh,-hd], [ hw,-hh, hd], [-hw,-hh, hd]], uv: [[0,0],[wu,0],[wu,du],[0,du]] },
    { n: [1, 0, 0],  v: [[ hw,-hh, hd], [ hw,-hh,-hd], [ hw, hh,-hd], [ hw, hh, hd]], uv: [[0,0],[du,0],[du,hu],[0,hu]] },
    { n: [-1, 0, 0], v: [[-hw,-hh,-hd], [-hw,-hh, hd], [-hw, hh, hd], [-hw, hh,-hd]], uv: [[0,0],[du,0],[du,hu],[0,hu]] },
  ];
  for (const face of faces) {
    const base = out.pos.length / 3;
    const [nx, ny, nz] = face.n;
    const rnx = nx * c + nz * s, rnz = -nx * s + nz * c;
    for (let i = 0; i < 4; i++) {
      const [vx, vy, vz] = face.v[i];
      out.pos.push(cx + vx * c + vz * s, cy + vy, cz - vx * s + vz * c);
      out.norm.push(rnx, ny, rnz);
      out.uv.push(face.uv[i][0], face.uv[i][1]);
    }
    out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

const BUSHY_TINTS = [0xffffff, 0xeef7e4, 0xd8ebd0, 0xc7deb9];
const HEDGE_TONE_HEX = {
  "": "#468234",
  deep: "#326129",
  dark: "#264a22",
  olive: "#4b6632",
};

const UP = new THREE.Vector3(0, 1, 0), FORWARD = new THREE.Vector3(0, 0, 1);

function addSecurityFenceBay(boxes, posts, pose, a, b, length, angle, map) {
  const {length: sourceLength, bay, height, post, rails, railHeight, railDepth, wire, wireOffset, steel, mesh} = INDUSTRIAL_FENCE;
  const ax = a[0], az = a[1], dx = (b[0]-ax)/length, dz = (b[1]-az)/length;
  const ya = landHeight(ax,az,map), yb = landHeight(...b,map), rise = (yb-ya)/length;
  pose.yaw.setFromAxisAngle(UP,angle);
  for (const [point, y] of [[a,ya],[b,yb]]) {
    const key = point.join(",");
    if (posts.has(key)) continue;
    posts.add(key);
    pose.position.set(point[0],y+height/2,point[1]);
    pose.scale.set(post,height,post);
    boxes.push({matrix:new THREE.Matrix4().compose(pose.position,pose.yaw,pose.scale), color:steel});
  }
  function bar(a, yaLocal, b, ybLocal, z, w, d, color) {
    const mid = (a+b)*.5, dy = ybLocal-yaLocal+rise*(b-a);
    pose.position.set(ax+mid*dx-z*dz,ya+rise*mid+(yaLocal+ybLocal)*.5,az+mid*dz+z*dx);
    pose.rotation.copy(pose.yaw).multiply(pose.roll.setFromAxisAngle(FORWARD,Math.atan2(a-b,dy)));
    pose.scale.set(w,Math.hypot(b-a,dy),d);
    boxes.push({matrix:new THREE.Matrix4().compose(pose.position,pose.rotation,pose.scale), color});
  }
  for (const y of rails) bar(0,y,length,y,0,railHeight,railDepth,steel);
  // Copy the original 4 m bay between its two interior posts. At a short
  // last segment, cut the same bay to fit rather than scaling its pitch.
  forEachIndustrialFenceWire(sourceLength,(a,ya,b,yb)=>{
    bar(a-bay,ya,b-bay,yb,ya>yb?wireOffset:0,wire,wire,mesh);
  },{start:bay,end:bay+Math.min(bay,length)});
}

function fenceBoxes(layer, fences, map) {
  const boxes = [];
  const hedgeGroups = new Map();
  const getHedgeGroup = (tone) => {
    const key = HEDGE_TONE_HEX[tone] ? tone : "";
    let group = hedgeGroups.get(key);
    if (!group) {
      group = { buf: { pos: [], norm: [], uv: [], idx: [] }, clumps: [] };
      hedgeGroups.set(key, group);
    }
    return group;
  };
  const dummy = new THREE.Object3D();
  let securityPosts, securityPose;

  for (const {a, b, kind, height = 1, color = ""} of fences) {
    const dx = b[0]-a[0], dz = b[1]-a[1];
    const length = Math.hypot(dx,dz);
    if (length < 0.01) continue;
    const angle = -Math.atan2(dz,dx);
    const add = (t,y,w,h,d,c) => {
      const x = a[0]+dx*t, z = a[1]+dz*t;
      const matrix = new THREE.Matrix4().makeRotationY(angle);
      matrix.scale(new THREE.Vector3(w,h,d));
      matrix.setPosition(x,landHeight(x,z,map)+y,z);
      boxes.push({matrix,color:c});
    };
    if (kind === SECURITY_FENCE_KIND) {
      securityPosts ??= new Set();
      securityPose ??= { position:new THREE.Vector3(), scale:new THREE.Vector3(),
        rotation:new THREE.Quaternion(), yaw:new THREE.Quaternion(), roll:new THREE.Quaternion() };
      addSecurityFenceBay(boxes,securityPosts,securityPose,a,b,length,angle,map);
    } else if (kind === "hedge") {
      const { buf } = getHedgeGroup(color);
      const mx = a[0] + dx * 0.5, mz = a[1] + dz * 0.5;
      pushTexturedBox(buf, mx, landHeight(mx, mz, map) + height * 0.5, mz, angle, length, height, 0.24, 2.0);
    } else if (kind === "box-hedge") {
      const { buf } = getHedgeGroup(color);
      const nx = -dz / length, nz = dx / length;
      const rng = makeSegmentRng(a, b);
      // Wide continuous squared base core so there are no seams
      const mx = a[0] + dx * 0.5, mz = a[1] + dz * 0.5;
      const baseH = height * 0.94;
      pushTexturedBox(buf, mx, landHeight(mx, mz, map) + baseH * 0.5, mz, angle, length, baseH, 0.60, 2.0);
      // Overlapping trimmed squared bush blocks along the run for thick boxwood volume
      const segs = Math.max(2, Math.ceil(length / 0.72));
      const step = length / segs;
      for (let i = 0; i < segs; i++) {
        const t = (i + 0.5) / segs;
        const off = (rng() - 0.5) * 0.08;
        const x = a[0] + dx * t + nx * off;
        const z = a[1] + dz * t + nz * off;
        const bw = step * (0.94 + rng() * 0.16);
        const bh = height * (0.94 + rng() * 0.14);
        const bd = 0.62 + rng() * 0.12;
        pushTexturedBox(buf, x, landHeight(x, z, map) + bh * 0.5, z, angle, bw, bh, bd, 2.0);
      }
    } else if (kind === "bushy-hedge") {
      const { buf, clumps } = getHedgeGroup(color);
      const mx = a[0] + dx * 0.5, mz = a[1] + dz * 0.5;
      const coreH = height * 0.82;
      pushTexturedBox(buf, mx, landHeight(mx, mz, map) + coreH * 0.5, mz, angle, length, coreH, 0.54, 2.0);
      const nx = -dz / length, nz = dx / length;
      const rng = makeSegmentRng(a, b);
      const count = Math.max(2, Math.ceil(length / 0.52));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const bx = a[0] + dx * t, bz = a[1] + dz * t;
        const side = i % 2 === 0 ? 1 : -1;
        // Main wide body clump
        const off1 = side * (0.07 + rng() * 0.13);
        const x1 = bx + nx * off1, z1 = bz + nz * off1;
        dummy.position.set(x1, landHeight(x1, z1, map) + height * (0.44 + rng() * 0.22), z1);
        dummy.rotation.set((rng() - 0.5) * 0.5, rng() * Math.PI * 2, (rng() - 0.5) * 0.5);
        dummy.scale.set(0.95 + rng() * 0.35, 0.85 + rng() * 0.32, 0.95 + rng() * 0.35);
        dummy.updateMatrix();
        clumps.push({ matrix: dummy.matrix.clone(), color: BUSHY_TINTS[Math.floor(rng() * BUSHY_TINTS.length)] });
        // Opposite-side / crown puff for organic bushy silhouette
        const off2 = -side * (0.14 + rng() * 0.14);
        const x2 = bx + nx * off2, z2 = bz + nz * off2;
        dummy.position.set(x2, landHeight(x2, z2, map) + height * (0.58 + rng() * 0.34), z2);
        dummy.rotation.set((rng() - 0.5) * 0.6, rng() * Math.PI * 2, (rng() - 0.5) * 0.6);
        dummy.scale.set(0.72 + rng() * 0.32, 0.68 + rng() * 0.28, 0.72 + rng() * 0.32);
        dummy.updateMatrix();
        clumps.push({ matrix: dummy.matrix.clone(), color: BUSHY_TINTS[Math.floor(rng() * BUSHY_TINTS.length)] });
      }
    } else if (kind === "wall") {
      add(.5,height/2,length,height,.18,0xc7bb9d);
    } else {
      for (const y of [.3,.78]) add(.5,height*y,length,.08,.07,0xa58b69);
      const count = Math.ceil(length / (kind === "picket" ? .24 : 1.6));
      for (let i=0; i<=count; i++) add(i/count,height/2,.1,height,.1,0xe2d5b9);
    }
  }

  if (boxes.length) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial(),boxes.length);
    boxes.forEach(({matrix,color},i) => {
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,new THREE.Color(color));
    });
    mesh.name = "Property fence boxes";
    mesh.userData.staticWorldFrustumBatch = true;
    mesh.castShadow = mesh.receiveShadow = true;
    layer.add(mesh);
  }

  if (hedgeGroups.size) {
    const textures = [];
    layer.userData.hedgeTextures = textures;
    let toneIdx = 0;
    for (const [tone, { buf, clumps }] of hedgeGroups) {
      // Headless geometry checks have no canvas; still construct the same meshes.
      const hedgeTex = typeof document === "undefined" ? null : createHedgeTexture(HEDGE_TONE_HEX[tone], 707 + toneIdx * 31);
      if (hedgeTex) textures.push(hedgeTex);
      toneIdx++;

      if (buf.pos.length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(buf.pos, 3));
        geo.setAttribute("normal", new THREE.Float32BufferAttribute(buf.norm, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(buf.uv, 2));
        geo.setIndex(buf.idx);
        const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: hedgeTex }));
        mesh.name = tone ? `Property hedges (${tone})` : "Property hedges";
        mesh.userData.staticWorldFrustumBatch = true;
        mesh.castShadow = mesh.receiveShadow = true;
        layer.add(mesh);
      }

      if (clumps.length) {
        const clumpGeo = new THREE.DodecahedronGeometry(0.46, 0);
        const uvAttr = clumpGeo.attributes.uv;
        for (let i = 0; i < uvAttr.count; i++) {
          uvAttr.setXY(i, uvAttr.getX(i) * 1.5, uvAttr.getY(i) * 1.5);
        }
        const mesh = new THREE.InstancedMesh(clumpGeo, new THREE.MeshLambertMaterial({ map: hedgeTex }), clumps.length);
        clumps.forEach(({matrix, color}, i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, new THREE.Color(color));
        });
        mesh.name = tone ? `Property bushy hedges (${tone})` : "Property bushy hedges";
        mesh.userData.staticWorldFrustumBatch = true;
        mesh.castShadow = mesh.receiveShadow = true;
        layer.add(mesh);
      }
    }
  }
}

function helipadTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#485057";
  ctx.fillRect(0,0,256,256);
  const random = makeSegmentRng([0,0],[256,256]);
  for (let i=0; i<2600; i++) {
    ctx.fillStyle = i%2 ? "#ffffff12" : "#0000001a";
    ctx.fillRect(Math.floor(random()*256),Math.floor(random()*256),2,2);
  }
  ctx.translate(128,128);
  ctx.strokeStyle = ctx.fillStyle = "#f7f4df";
  ctx.lineWidth = 4;
  for (let i=0; i<4; i++) {
    ctx.beginPath();
    ctx.moveTo(-68,-116);
    ctx.lineTo(-116,-116);
    ctx.lineTo(-116,-68);
    ctx.stroke();
    ctx.rotate(Math.PI/2);
  }
  ctx.fillRect(-43,-56,19,112);
  ctx.fillRect(24,-56,19,112);
  ctx.fillRect(-24,-10,48,20);
  ctx.strokeStyle = "#ffbf32";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(0,0,95,0,Math.PI*2);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Keep intact authored models and their painted details wherever they fit.
export function createGroundLayer(map, ground, { editor = false, deferDriveways = false } = {}) {
  const layer = new THREE.Group();
  const patchMeshes = [];
  const drivewayMeshes = [];
  const surfaceMaterials = new Map();
  const replaced = new Set(ground.diagnostics
    .filter(issue => issue.type === "override-suppress")
    .map(issue => issue.objectId));
  for (const id of ground.displacedFoliage) replaced.add(id);
  const poolOpenings = editor ? [] : poolGroundOpenings(map);
  const patches = ground.patches.map(patch=>{
    const parts = clipPoolGroundParts(patch.parts,poolOpenings);
    return parts === patch.parts ? patch : {...patch,parts,poolOpening:true};
  }).filter(patch => {
    if (patch.poolOpening || patch.source !== "surface") return true;
    const site = ground.getSurface(patch.objectId);
    return site.override?.color || site.override?.material ||
      partsArea(site.allowed) < site.fp.w * site.fp.d - .01;
  });
  for (const site of ground.surfaces) {
    if (!site.allowed.length || site.override?.hideSurface) replaced.add(site.entry.id);
  }
  for (const patch of patches) if (patch.source === "surface") replaced.add(patch.objectId);
  const registerPatchMesh = (mesh, patches) => {
    if (editor) {
      mesh.userData.editorPatches = patches;
      patchMeshes.push(mesh);
    }
    layer.add(mesh);
    return mesh;
  };
  const renderFlatPatchGroup = ({patches}) => {
    const first = patches[0];
    const material = new THREE.MeshLambertMaterial({
      color: first.color || "#aaa598",
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shapes = patches.flatMap(p => p.parts.map(polygonShape));
    const mesh = buildGradedCap(shapes,map,material);
    if (first.helipad) {
      // Project onto the clipped, graded pavement itself. Never stretch the
      // circle to the remaining bounds or draw over a neighboring lot.
      const {x,z,heading,size} = first.helipad;
      const c = Math.cos(heading), s = Math.sin(heading);
      const {position,uv} = mesh.geometry.attributes;
      for (let i=0; i<position.count; i++) {
        const dx = position.getX(i)-x, dz = position.getZ(i)-z;
        uv.setXY(i, .5+(dx*c-dz*s)/size, .5+(dx*s+dz*c)/size);
      }
      material.color.set(0xffffff);
      material.map = layer.userData.helipadTexture ??= helipadTexture();
    }
    mesh.position.y = first.height + 0.025;
    for (const patch of patches) if (patch.source === "surface") surfaceMaterials.set(patch.objectId, material);
    return registerPatchMesh(mesh, patches);
  };
  const drivewayPatches = patches.filter(p => p.source === "driveway" && p.parts.length);
  const flatPatches = [];
  for (const patch of patches) {
    if (!patch.parts.length) continue;
    if (patch.helipad) renderFlatPatchGroup({patches:[patch]});
    else if (patch.source !== "driveway") flatPatches.push(patch);
  }
  for (const group of groupPatchesByMaterialAndChunk(flatPatches)) {
    renderFlatPatchGroup(group);
  }
  const updateDriveways = (padsByOwner, gradeMap = map) => {
    for (const mesh of drivewayMeshes) {
      layer.remove(mesh);
      if (editor) patchMeshes.splice(patchMeshes.indexOf(mesh), 1);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    drivewayMeshes.length = 0;
    const unmatched = [];
    for (const patch of drivewayPatches) {
      const owner = ground.getOwner(patch.objectId);
      const clipped = (owner?.childSurfaces || []).flatMap(surface => {
        const material = surfaceMaterials.get(surface.entry.id);
        if (!material) return [];
        return [{ material, priority: surface.parkable ? 1 : 0,
          contains: (x,z) => pointInParts(x,z,surface.allowed,.03) }];
      });
      const source = drivewaySource(patch,padsByOwner?.get(patch.objectId),clipped);
      if (!source) { unmatched.push(patch); continue; }
      const mesh = buildGradedCap(patch.parts.map(polygonShape),gradeMap,cloneDrivewayMaterial(source.material));
      mesh.position.y = patch.height + 0.025;
      if (source.project) applyPadTopUv(mesh.geometry,source.project);
      drivewayMeshes.push(registerPatchMesh(mesh,[patch]));
    }
    for (const group of groupPatchesByMaterialAndChunk(unmatched)) drivewayMeshes.push(renderFlatPatchGroup(group));
  };
  if (!deferDriveways) updateDriveways();
  const floorMeshes = addTerraces(layer,map,ground);
  const fences = [...ground.fences];
  for (const fence of ground.authoredFences) {
    if (!fence.clipped) continue;
    replaced.add(fence.id);
    for (const segment of fence.segments) fences.push({...segment,kind:fence.kind,height:fence.height});
  }
  fenceBoxes(layer,fences,map);
  for (const [id,car] of ground.carResults) if (!car.valid) replaced.add(id);
  return {layer,replaced,floorMeshes,patchMeshes,updateDriveways};
}

export function disposeGroundLayer(layer) {
  layer.removeFromParent();
  for (const mesh of layer.children) {
    mesh.geometry.dispose();
    mesh.material.dispose();
    if (mesh.isInstancedMesh) mesh.dispose();
  }
  layer.userData.foundationTexture?.dispose();
  layer.userData.helipadTexture?.dispose();
  for (const tex of layer.userData.hedgeTextures || []) tex.dispose();
}

// Keep authored landscaping intact on maps without automatic lots.
export function standaloneTerraces(map) {
  const terraces = map?.objects?.some(o => !o.deleted && o.foundation === "flatten");
  const lines = map?.ground?.fenceLines?.length;
  if (!terraces && !lines) return null;
  const ground = terraces ? resolveGround(map) : null;
  const layer = new THREE.Group();
  if (lines) fenceBoxes(layer, resolveStandaloneFences(map).fences, map);
  return {layer, floorMeshes:ground ? addTerraces(layer,map,ground) : [], getOwner:id => ground?.getOwner(id)};
}

function addTerraces(layer,map,ground) {
  const floorMeshes = [];
  if (ground.flattenedLots?.length) {
    const levelMap = { ...map, terrain: { ...(map.terrain || {}), elevationZones: [], flattenZones: [], heightEdits: null } };
    const texture = createGrassTexture("#7dc243", 901);
    layer.userData.foundationTexture = texture;
    for (const lot of ground.flattenedLots) {
      if (!lot.height) continue;
      const sides = [];
      for (const rings of lot.parts) for (const ring of rings) {
        for (let i=1; i<ring.length; i++) {
          const [x,z] = ring[i-1], [u,v] = ring[i], h = lot.height;
          sides.push(x,h,z, u,h,v, x,-.1,z, x,-.1,z, u,h,v, u,-.1,v);
        }
      }
      const walls = new THREE.BufferGeometry();
      walls.setAttribute("position",new THREE.Float32BufferAttribute(sides,3));
      walls.computeVertexNormals();
      layer.add(new THREE.Mesh(walls,new THREE.MeshLambertMaterial({color:0x887761,side:THREE.DoubleSide})));
      const shapes = lot.parts.map(polygonShape);
      const material = new THREE.MeshLambertMaterial({ map: texture });
      const mesh = buildGradedCap(shapes, levelMap, material);
      mesh.position.y = lot.height;
      mesh.userData.groundPad = true;
      mesh.updateMatrixWorld();
      floorMeshes.push(mesh);
      layer.add(mesh);
    }
  }
  return floorMeshes;
}
