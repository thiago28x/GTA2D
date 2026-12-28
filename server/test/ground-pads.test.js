import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";

mock.module("three", () => THREE);
const { createGroundPad } = await import("../../buildings3d/geometry.js");
const { modelPadKey, padMeshes, updatePads, unsupportedArea, padTerrain } = await import("../../game3d/ground-pads.js");
const { normalizeIslandMap } = await import("../../shared/island-map-schema.js");

function square(x, z, r) {
  return [[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]];
}
function yard() {
  const root = new THREE.Group();
  const pad = createGroundPad(10, 0.2, 10, new THREE.MeshBasicMaterial(), 2);
  pad.position.y = -0.1;
  root.add(pad);
  root.userData.supportSize = [4,4];
  return { root, pad };
}
function topArea(mesh) {
  const g = mesh.geometry;
  const { position, normal } = g.attributes;
  let area = 0;
  for (let i = 0; i < (g.index?.count ?? position.count); i += 3) {
    const ids = [i,i+1,i+2].map(j => g.index?.getX(j) ?? j);
    if (normal.getY(ids[0]) < 0.99) continue;
    const pts = ids.map(j => new THREE.Vector3().fromBufferAttribute(position,j));
    area += new THREE.Triangle(...pts).getArea();
  }
  return area;
}

test("shore setback, stable UVs, layer height and restoration after moving inland", () => {
  const land = [[square(0,0,20)]];
  const { root, pad } = yard();
  root.position.x = 17;
  expect(updatePads([pad],land,{setback:0.5})).toBe(true);
  expect(topArea(pad)).toBeCloseTo(75);
  expect(unsupportedArea(root,land)).toBeNull();
  const { position, normal, uv } = pad.geometry.attributes;
  for (let i = 0; i < position.count; i++) if (normal.getY(i) > 0.99) {
    expect(uv.getX(i)).toBeCloseTo((position.getX(i)+5)/2);
    expect(position.getY(i)+pad.position.y).toBeCloseTo(0.012,4);
  }
  root.position.x = 20;
  expect(unsupportedArea(root,land)).toBeTruthy();
  root.position.x = 0;
  updatePads([pad],land);
  expect(topArea(pad)).toBeCloseTo(100);
  const geo = pad.geometry;
  updatePads([pad],land);
  expect(pad.geometry).toBe(geo);
});

test("water holes and detached islands remain distinct under rotated, scaled pads", () => {
  const land = padTerrain({terrain:{
    polygon:square(0,0,30), holes:[square(0,0,4)], islets:[[square(0,0,1)]],
  }});
  const { root, pad } = yard();
  root.rotation.y = Math.PI/3;
  root.scale.setScalar(2);
  updatePads([pad],land,{setback:0});
  expect(topArea(pad)).toBeCloseTo(85);
  expect(unsupportedArea(root,land)).toBeTruthy();
  root.position.x = 50;
  updatePads([pad],land);
  expect(pad.visible).toBe(false);
  updatePads([pad],land,{mode:"original",width:1.5,depth:0.5,x:2});
  expect(topArea(pad)).toBeCloseTo(75);
  expect(new THREE.Box3().setFromBufferAttribute(pad.geometry.attributes.position).min.x).toBeCloseTo(-6.5);
  updatePads([pad],land,{mode:"hidden"});
  expect(pad.visible).toBe(false);
});

test("hidden pad mode still shows integrated parking and keepPad surfaces", () => {
  const land = [[square(0,0,20)]];
  const { pad } = yard();
  pad.userData.parking = true;
  updatePads([pad],land,{mode:"hidden"});
  expect(pad.visible).toBe(true);
  expect(topArea(pad)).toBeCloseTo(100);
  const { pad: stone } = yard();
  stone.userData.keepPad = true;
  updatePads([stone],land,{mode:"hidden"});
  expect(stone.visible).toBe(true);
});

test("editor pad settings survive schema normalization and invalid values are bounded", () => {
  const pad = {mode:"original", width:1.25, depth:0.75, x:-2, z:3, setback:8};
  const map = normalizeIslandMap({objects:[{id:"lot",source:"default",pad}]});
  expect(map.objects[0].pad).toEqual({...pad,setback:3});
});

test("sculpting terrain trims and restores a raised driveway without moving the building", () => {
  const { root, pad } = yard();
  const drive = createGroundPad(2, 0.04, 10, new THREE.MeshBasicMaterial());
  drive.position.set(3, 0.015, 0);
  root.add(drive);
  const land = [[square(0,0,20)]];
  const pads = [pad, drive];
  updatePads(pads,land);
  expect(topArea(drive)).toBeCloseTo(20);
  land[0].push(square(3,0,2));
  updatePads(pads,land,{setback:0});
  expect(topArea(drive)).toBeCloseTo(12);
  expect(topArea(pad)).toBeCloseTo(84);
  land[0].pop();
  updatePads(pads,land);
  expect(topArea(drive)).toBeCloseTo(20);
  expect(topArea(pad)).toBeCloseTo(100);
});

const { indexPadFloors, padHeight, originalDecks } = await import("../../game3d/ground-pads.js");
const { canPlayerMoveTo, isPlayerInWater } = await import("../../shared/player-physics.js");
const { buildIslandStaticLayout } = await import("../../shared/island-layout.js");

test("walk on a rotated hotel pad, including the corners inside its broad collision box", () => {
  const map = normalizeIslandMap({ objects: [{
    source:"added", id:"hotel", assetType:"house:colony_deco", pos:[0,0,0],
    rotY:Math.PI/4, scale:1, category:"building",
  }] });
  const { colliders } = buildIslandStaticLayout({map});
  const hotel = colliders.find(c => c.x === 0 && c.z === 0 && c.body);
  const {rotY, body} = hotel;
  const walk = z => canPlayerMoveTo(Math.sin(rotY)*z,Math.cos(rotY)*z,[hotel],[],0.42,0.7,{allowWater:true,map});
  expect(walk(body.halfD + 1)).toBe(true);
  expect(walk(body.halfD)).toBe(false);
  expect(walk(0)).toBe(false);
});

test("feet follow only visible pad triangles and saved original decks support walking over water", () => {
  const {root,pad} = yard();
  root.position.set(70,0,70);
  root.rotation.y = 0.55;
  const land = [[square(50,70,20)]];
  const map = { terrain:{polygon:land[0][0]}, roads:{paths:[]} };
  updatePads([pad],land);
  indexPadFloors(map,[pad]);
  expect(padHeight(map,69.7,70)).toBeCloseTo(0.012,4);
  expect(isPlayerInWater(69.7,70,0.7,map)).toBe(false);
  expect(padHeight(map,71,70)).toBe(0);
  expect(isPlayerInWater(71,70,0.7,map)).toBe(true);
  updatePads([pad],land,{mode:"original"});
  const saved = normalizeIslandMap({...map,objects:[{source:"added",id:"deck",pad:{mode:"original",decks:originalDecks([pad])}}]});
  expect(isPlayerInWater(71,70,0.7,saved)).toBe(false);
  expect(isPlayerInWater(78,70,0.7,saved)).toBe(true);
  updatePads([pad],land,{mode:"hidden"});
  indexPadFloors(map,[pad]);
  expect(padHeight(map,69,70)).toBe(0);
});

test("auto yards follow terrain after moving and switching modes without tilting the house", async () => {
  const { landHeight } = await import("../../shared/island-math.js");
  const land = [[square(0,0,250)]];
  const map = {terrain:{polygon:land[0][0], elevationZones:[
    {bounds:[10,-30,50,30], height:4, feather:20},
  ]}};
  const house = new THREE.Group();
  house.userData.modelScale = 1;
  house.scale.setScalar(1.25);
  house.rotation.y = Math.PI/2;
  const {root, pad:lawn} = yard();
  lawn.userData.lawn = true;
  house.add(root);
  const drive = createGroundPad(2,0.04,8,new THREE.MeshBasicMaterial(),2);
  drive.position.set(0,0.015,2);
  const fence = new THREE.Group();
  fence.userData.picketFence = true;
  fence.position.z = 4;
  fence.rotation.y = Math.PI/2;
  root.add(drive, fence);
  const pads = [lawn, drive];
  const fit = mode => {
    house.position.y = landHeight(house.position.x,0,map);
    updatePads(pads,land,{mode},map);
    indexPadFloors(map,pads);
  };
  fit("auto");
  const first = drive.geometry;
  fit("auto");
  expect(drive.geometry).toBe(first);
  expect(house.rotation.z).toBe(0);
  expect(lawn.visible).toBe(false);
  expect(fence.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(landHeight(5,0,map),5);
  expect(Math.abs(fence.rotation.z)).toBeGreaterThan(0.1);
  for (const x of [-1,1,4,6]) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x,10,0), new THREE.Vector3(0,-1,0));
    const surface = ray.intersectObject(drive)[0].point.y;
    expect(padHeight(map,x,0)).toBeCloseTo(surface,5);
    // The triangles interpolate a curved hill between samples.
    expect(Math.abs(surface-landHeight(x,0,map)-0.035*house.scale.y)).toBeLessThan(0.015);
  }
  fit("original");
  expect(lawn.visible).toBe(true);
  expect(fence.position.y).toBe(0);
  expect(fence.rotation.z).toBe(0);
  fit("hidden");
  expect(drive.visible).toBe(false);
  fit("auto");
  house.position.x = 23;
  fit("auto");
  expect(fence.position.y).toBe(0);
  expect(padHeight(map,27,0)).toBeCloseTo(4+0.035*house.scale.y,5);
});

test("a cottage without lawn pads clears rising ground at its porch and stays supported after editing", async () => {
  const {fitHouseFoundation} = await import("../../game3d/terrain-grade.js");
  const {batchEditableModel} = await import("../../game3d/static-batches.js");
  const {landHeight} = await import("../../shared/island-math.js");
  const map = {terrain:{polygon:square(0,0,250), elevationZones:[
    {bounds:[10,-30,50,30], height:4, feather:20},
  ]}};
  const house = new THREE.Group();
  house.userData.fitFoundation = true;
  house.rotation.y = Math.PI/2;
  house.scale.setScalar(1.25);
  const paint = new THREE.MeshLambertMaterial();
  function slab(w,d,z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,0.16,d),paint);
    mesh.position.set(0,0.08,z);
    mesh.userData.footing = "slab";
    house.add(mesh);
    return mesh;
  }
  const body = slab(5,4,0), porch = slab(5,1.5,2.75);
  const yard = new THREE.Group();
  yard.userData.groundY = 0;
  house.add(yard);
  batchEditableModel(house);
  expect(body.parent).toBe(house);
  const fit = () => {
    house.position.y = fitHouseFoundation(house,map);
    house.updateMatrixWorld(true);
  };
  fit();
  const first = house.position.y;
  fit();
  expect(house.position.y).toBeCloseTo(first,6);
  expect(first).toBeGreaterThan(landHeight(3.5*1.25,0,map));
  expect(yard.getWorldPosition(new THREE.Vector3()).y).toBeCloseTo(landHeight(0,0,map),6);
  const bottom = new THREE.Vector3(0,-0.08,-2).applyMatrix4(body.matrixWorld);
  expect(bottom.y).toBeLessThanOrEqual(landHeight(bottom.x,bottom.z,map)+1e-6);
  house.rotation.y = -Math.PI/2;
  fit();
  expect(house.position.y).toBeLessThan(first);
  house.position.x = 24;
  fit();
  expect(house.position.y).toBe(4);
  house.position.x = -24;
  fit();
  expect(house.position.y).toBe(0);
  expect(porch.scale.y).toBe(1);
  expect(body.scale.y).toBe(1);
  expect(yard.position.y).toBe(0);
});

test("Vice Key builds finite derived geometry and updates after a committed edit", async () => {
  const { resolveMapGround } = await import("../../shared/ground-resolver.js");
  const { createGroundLayer, disposeGroundLayer } = await import("../../game3d/resolved-ground.js");
  const map = await Bun.file(new URL("../../data/island-maps/vice-key-1.json", import.meta.url)).json();
  const before = JSON.stringify(map);
  const ground = resolveMapGround(map);
  expect(ground.driveways.length).toBeGreaterThan(0);
  expect(ground.fences.length).toBeGreaterThan(0);
  for (const drive of ground.driveways) expect(drive.parts.length).toBe(1);
  const {layer} = createGroundLayer(map, ground);
  expect(layer.children.length).toBeGreaterThan(1);
  for (const mesh of layer.children) {
    expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
    if (mesh.isInstancedMesh) expect(mesh.instanceMatrix.array.every(Number.isFinite)).toBe(true);
  }
  disposeGroundLayer(layer);
  expect(JSON.stringify(map)).toBe(before);
  const id = ground.driveways[0].objectId;
  const overrideMap = {...map, ground:{overrides:[{objectId:id, driveway:false}]}};
  expect(resolveMapGround(overrideMap).getOwner(id).driveway).toBeUndefined();
  const entry = map.objects.find(o => o.id === id);
  entry.deleted = true;
  expect(resolveMapGround(map).getOwner(id)).toBeNull();
  entry.deleted = false;
  expect(resolveMapGround(map)).toBe(ground);
}, 20000);

test("deleting one model pad is per instance, survives normalization and restores cleanly", () => {
  const { root, pad } = yard();
  const sibling = createGroundPad(2, 0.12, 3, new THREE.MeshBasicMaterial(), 1);
  sibling.position.set(6, 0, 0);
  root.add(sibling);
  const pads = padMeshes(root);
  const key = modelPadKey(pad, 0);
  const raw = { regionId: "vice-key-1", ground: { hiddenPads: [
    ["home-a", key], ["home-a", key], ["home-a", "unrelated"], ["", "driveway"], ["home-b", 2],
  ] } };
  const map = normalizeIslandMap(raw);
  expect(map.ground.hiddenPads).toEqual([["home-a", key]]);
  const land = [[square(0, 0, 20)]];
  updatePads(pads, land, {}, map, false, "home-a");
  expect(pad.visible).toBe(false);
  expect(sibling.visible).toBe(true);
  const next = yard();
  expect(modelPadKey(padMeshes(next.root)[0], 0)).toBe(key);
  updatePads([next.pad], land, {}, map, false, "home-b");
  expect(next.pad.visible).toBe(true);
  updatePads(pads, land, {}, normalizeIslandMap({ regionId: "vice-key-1" }), false, "home-a");
  expect(pad.visible).toBe(true);
  expect(sibling.visible).toBe(true);
});

test("painted pad selection skips terrain and selects the visible hardscape polygon only", async () => {
  const { paintedPadAt } = await import("../../game3d/editor-pad-selection.js");
  const points = [-2,-2, 2,-2, 2,2, -2,2];
  const asphalt = { shape: "polygon", surface: "asphalt", points };
  const concrete = { shape: "polygon", surface: "concrete", points };
  const grass = { shape: "polygon", surface: "turf-worn", points };
  const erase = { radius: 0.75, erase: true, points: [-1,0,1,0] };
  expect(paintedPadAt([grass], 0, 0)).toBeNull();
  expect(paintedPadAt([asphalt], 3, 0)).toBeNull();
  expect(paintedPadAt([asphalt, concrete], 0, 0).stroke).toBe(concrete);
  expect(paintedPadAt([asphalt, concrete, erase], 0, 0)).toBeNull();
  expect(paintedPadAt([asphalt, concrete, erase], 0, 1).stroke).toBe(concrete);
});

test("removing a generated surface does not delete its owner or alter adjacent access", async () => {
  const { resolveMapGround } = await import("../../shared/ground-resolver.js");
  const raw = await Bun.file(new URL("../../data/island-maps/vice-key-1.json", import.meta.url)).json();
  const base = resolveMapGround(normalizeIslandMap(raw));
  const drive = base.patches.find(p => p.source === "driveway");
  expect(drive).toBeDefined();
  const hiddenPads = [...(raw.ground?.hiddenPads ?? []), [drive.objectId, drive.source]];
  const state = normalizeIslandMap({ ...raw, ground: { ...raw.ground, hiddenPads } });
  const result = resolveMapGround(state);
  expect(result.patches.map(p => p.id)).toEqual(base.patches.filter(p => p.id !== drive.id).map(p => p.id));
  expect(result.getOwner(drive.objectId)?.driveway?.id).toBe(drive.id);
  expect(result.fences).toEqual(base.fences);
  expect(result.validCarEntries).toEqual(base.validCarEntries);
  expect(result.parkingPolygons).toEqual(base.parkingPolygons);
});

test("driveway continues the rotated and resized pad's exact top UVs", async () => {
  const { drivewaySource, applyPadTopUv, cloneDrivewayMaterial } = await import("../../game3d/driveway-surface.js");
  const { root, pad } = yard();
  const texture = new THREE.Texture();
  pad.material = new THREE.MeshLambertMaterial({ map:texture, color:"#c4a88d" });
  root.position.set(8,0,5);
  root.rotation.y = .39;
  root.scale.setScalar(1.3);
  const land = [[square(0,0,40)]];
  const settings = {width:1.2, depth:1.5, x:1, z:2, setback:0};
  updatePads(padMeshes(root),land,settings,null);
  // Offsets are world distances; geometry dimensions are in the pad's local space.
  const x = settings.x / root.scale.x, z = settings.z / root.scale.z;
  const localLip = z + settings.depth * pad.userData.groundPad.depth / 2;
  const [origin, edge, road, from] = [[x,0,z],[x,0,localLip+.15],[x,0,18],[x,0,13]].map(v => root.localToWorld(new THREE.Vector3(...v)));
  // A smaller white prop merely touching the road is not the original pad.
  const other = createGroundPad(.25,.15,2,new THREE.MeshLambertMaterial());
  other.position.set(edge.x,.1,edge.z);
  const patch = {port:[edge.x,edge.z],target:[road.x,road.z],width:3.2};
  const source = drivewaySource(patch,[other,pad]);
  expect(source.pad).toBe(pad);
  const minUv = [settings.width * 10 / 4, settings.depth * 10 / 4];
  const center = source.project(origin.x,origin.z);
  expect(center[0]).toBeCloseTo(minUv[0],5);
  expect(center[1]).toBeCloseTo(minUv[1],5);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute([origin.x,0,origin.z,from.x,0,from.z],3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute([0,0,0,0],2));
  applyPadTopUv(geo,source.project);
  expect(geo.attributes.uv.getY(1)).toBeCloseTo(center[1] + (from.distanceTo(origin) / 1.3) / 2,5);
  const mat = cloneDrivewayMaterial(source.material);
  expect(mat.map).toBe(texture);
  expect(mat.color.getHexString()).toBe("c4a88d");
  pad.visible = false;
  expect(drivewaySource(patch,[pad])).toBeNull();
  pad.visible = true;
  pad.position.set(25,0,0);
  expect(drivewaySource(patch,[pad])).toBeNull();
});


test("hidden pad remembers Original across normalization without adding a connector", async () => {
  const { resolveMapGround } = await import("../../shared/ground-resolver.js");
  const map = await Bun.file(new URL("../../data/island-maps/vice-key-1.json", import.meta.url)).json();
  const initial = resolveMapGround(map);
  const drive = initial.driveways.find(p => map.objects.some(o => o.id === p.objectId));
  const entry = map.objects.find(o => o.id === drive.objectId);
  const settings = { mode:"hidden", width:1.3, x:.45, restoreMode:"original" };
  const normalized = normalizeIslandMap({objects:[{id:"lot",source:"default",pad:settings}]});
  expect(normalized.objects[0].pad).toMatchObject(settings);
  entry.pad = normalized.objects[0].pad;
  const hiddenOriginal = resolveMapGround(map);
  expect(hiddenOriginal.getOwner(entry.id).driveway).toBeUndefined();
  entry.pad = { ...entry.pad, restoreMode: undefined };
  expect(resolveMapGround(map).getOwner(entry.id).driveway).toBeDefined();
});

