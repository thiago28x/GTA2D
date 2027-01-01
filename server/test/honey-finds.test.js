import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { BEEHIVE_PROP, beehivePropCollider } from "../../shared/beehive-prop.js";
import { mapAssetCategory } from "../../shared/map-asset-catalog.js";
import { createWorldCollectibles, BEACH_PROTECTION_RADIUS } from "../../shared/beach-collectibles.js";
import { HONEY_REFILL_MS, honeyFindSources } from "../../shared/honey-finds.js";
import { groundFindHabitats } from "../../shared/ground-find-habitats.js";
import { worldFindMotion } from "../../shared/world-find-motion.js";
import { handlePickupClaim } from "../../shared/room-pickups.js";
import { PLAYER_MODE } from "../../shared/protocol.js";
import { createStore } from "../db/store.js";

mock.module("three",()=>THREE);
const { createBackyardBeehive } = await import("../../buildings3d/beehive-prop.js");
const { createBeachCollectiblesView } = await import("../../game3d/beach-collectibles-view.js");

const placed = { id:"yard-bees", source:"added", category:"prop", assetType:BEEHIVE_PROP.type,
  pos:[30,0,10], rotY:Math.PI/2, scale:1.4 };
const tree = { id:"fixture-leaf", source:"added", category:"foliage", assetType:"poinciana",
  pos:[-28,0,-12], scale:1.3 };
const map = { terrain:{polygon:[[-60,-40],[60,-40],[60,40],[-60,40]]}, roads:{paths:[]},
  objects:[tree,placed,{...placed,id:"deleted",deleted:true},{...placed,id:"water",pos:[65,0,0]}] };

test("sources attach under leafy canopies or on authored beehive boxes; no loose honeycomb",()=>{
  const collider = beehivePropCollider(placed);
  expect(collider.ownerId).toBe(placed.id);
  expect(mapAssetCategory(BEEHIVE_PROP.type)).toBe("prop");
  const sources = honeyFindSources(map,[collider]);
  expect(sources).toHaveLength(2);
  expect(sources[0].sourceKind).toBe("treeHive");
  expect(Math.hypot(sources[0].x+28,sources[0].z+12)).toBeCloseTo(.59*1.3);
  expect(sources[0].y).toBeCloseTo(1.02*1.3);
  expect(sources[1].sourceKind).toBe("apiary");
  expect(sources[1].x).toBeCloseTo(30+(.33+.1)*1.4);
  const model = createBackyardBeehive();
  const bounds = new THREE.Box3().setFromObject(model);
  expect(bounds.min.y).toBeCloseTo(0);
  expect(bounds.max.y).toBeCloseTo(BEEHIVE_PROP.h);
  expect(createWorldCollectibles([],groundFindHabitats(map,[])).snapshot().some(d=>d.itemId==="honeycomb")).toBe(false);
});

test("honey harvest uses the real bag claim, preserves the hive and refills only offscreen",async()=>{
  const beachFinds = createWorldCollectibles([],{honey:honeyFindSources(map)});
  const hive = beachFinds.snapshot().find(d=>d.sourceKind==="treeHive");
  const store = createStore(), players = new Map();
  await store.init();
  for(const id of ["a","b"]) {
    await store.loadOrCreatePlayer({id,username:id,spawn:{x:hive.x,z:hive.z,heading:0}});
    players.set(id,{id,x:hive.x,z:hive.z,mode:PLAYER_MODE.ON_FOOT,sendFn(){}});
  }
  const room={store,players,beachFinds,combat:{time:300}};
  const claims=await Promise.all(["a","b"].map(id=>handlePickupClaim(room,id,hive.id)));
  expect(claims.filter(r=>r.ok)).toHaveLength(1);
  const winner=claims[0].ok?"a":"b";
  expect(await store.getInventory(winner)).toEqual([{itemId:"honeycomb",quantity:1}]);
  expect(beachFinds.snapshot().find(d=>d.id===hive.id).available).toBe(false);
  expect(beachFinds.advance(300+HONEY_REFILL_MS,players.values())).toBe(false);
  expect(beachFinds.advance(3300+HONEY_REFILL_MS,[{x:hive.x+BEACH_PROTECTION_RADIUS+1,z:hive.z}])).toBe(true);
  const fresh=beachFinds.snapshot().find(d=>d.sourceKind==="treeHive");
  expect(fresh.available).toBe(true);
  expect(fresh.id).not.toBe(hive.id);
  expect([fresh.x,fresh.y,fresh.z]).toEqual([hive.x,hive.y,hive.z]);
});

test("common pickups glint nearby, animals never glint, and spent hives bounce away once",()=>{
  const scene = new THREE.Scene();
  let now = 0, shakes = 0;
  const view = createBeachCollectiblesView(scene,()=>0,()=>()=>shakes++,()=>now);
  const player = {x:0,z:0};
  view.sync([{id:"plug",itemId:"sparkPlug",x:0,z:0,heading:0},
    {id:"crab",itemId:"crab-blue",x:0,z:0,heading:0,phase:0},
    {id:"hive",itemId:"honeycomb",x:1,z:0,y:1,heading:0,scale:1,sourceKind:"treeHive",available:true}],100);
  view.update(player,true);
  const [,crab,hive] = scene.children[0].children;
  const findGlint = root => root.children.find(c=>c.isGroup && c.children.some(m=>m.material?.isMeshBasicMaterial));
  expect(findGlint(scene.children[0].children[0]).visible).toBe(true);
  expect(findGlint(crab)).toBeUndefined();
  view.update({x:7,z:0},true);
  expect(findGlint(scene.children[0].children[0]).visible).toBe(false);
  view.remove("plug");view.remove("crab");view.remove("hive");
  view.update(player,true);
  expect(scene.children[0].children).toEqual([hive]);
  now = 540;
  view.update(player,true);
  const low = hive.position.y;
  expect(low).toBeLessThan(.2);
  view.remove("hive");
  now = 730;
  view.update(player,true);
  expect(hive.position.y).toBeGreaterThan(low);
  expect(hive.visible).toBe(true);
  expect(shakes).toBe(1);
  expect(findGlint(hive).visible).toBe(false);
  expect(view.nearestPickup(player)).toBeNull();
  now = 950;
  view.update(player,true);
  expect(hive.visible).toBe(false);
  const stock = {id:"new",itemId:"honeycomb",x:1,z:0,y:1,heading:0,scale:1,sourceKind:"treeHive"};
  view.sync([{...stock,available:false}],200);
  view.update(player,true);
  expect(scene.children[0].children[0].visible).toBe(false);
  view.sync([{...stock,id:"refill",available:true}],300);
  view.update(player,true);
  expect(view.nearestPickup(player)?.id).toBe("refill");
  view.dispose();
});

test("crabs and lizards travel much faster on the same lanes, while frogs still hop",()=>{
  const base={x:0,z:0,heading:0,speed:.85,idle:1.4,phase:0,path:[{x:0,z:0,d:0},{x:1.8,z:0,d:1.8}]};
  const crab = worldFindMotion({...base,itemId:"crab-red"},400);
  const lizard = worldFindMotion({...base,itemId:"lizard-green"},400);
  const frog = worldFindMotion({...base,itemId:"frog-green"},400);
  expect(crab.x).toBeGreaterThan(.85);
  expect(lizard.x).toBeGreaterThan(.85);
  expect(frog.x).toBeCloseTo(.6*.4/.46);
  expect(frog.hop).toBeGreaterThan(0);
  for (const itemId of ["crab-red","lizard-green","frog-green"]) {
    for (let now=0;now<5000;now+=16) {
      const pose=worldFindMotion({...base,itemId},now);
      if (pose.x<0 || pose.x>1.8 || pose.z!==0) throw new Error("Movement left the validated lane");
    }
  }
});

test("tree release shakes a frozen root and settles at the authorized pickup on time", async () => {
  const { createFruitTreeEffects } = await import("../../game3d/fruit-tree-effects.js");
  const { TREE_CROP_SIZE } = await import("../../shared/fruit-tree-config.js");
  const { FRUIT_READY_MS } = await import("../../shared/fruit-drops.js");
  const scene = new THREE.Scene(), root = new THREE.Group();
  root.matrixAutoUpdate = root.matrixWorldAutoUpdate = false;
  let now = 0;
  const fruit = "freshCoconut";
  let impacts = 0;
  const fx = createFruitTreeEffects(scene,[{id:"tree",fruit,root}],{
    now:()=>now, random:()=>.25, onImpact:(_point,_player,light)=>{ expect(light).toBe(false); impacts++; },
  });
  const drop = {id:"drop",itemId:fruit,x:1,z:2,readyInMs:FRUIT_READY_MS,ttlMs:22000};
  fx.trigger({treeId:"tree",fruit,count:1,remaining:TREE_CROP_SIZE-1,drops:[drop]});
  const mesh = scene.children[0].children.find(m=>m.isMesh && !m.isInstancedMesh && m.castShadow);
  const height = mesh.position.y;
  expect(impacts).toBe(0);
  now = FRUIT_READY_MS * .62;
  fx.update(.04);
  expect(root.rotation.z).not.toBe(0);
  expect(impacts).toBe(1);
  const low = mesh.position.y;
  expect(low).toBeLessThan(height);
  now = FRUIT_READY_MS * .81;
  fx.update(.04);
  expect(mesh.position.y).toBeGreaterThan(low);
  expect(fx.nearestPickup(drop)).toBeNull();
  now = FRUIT_READY_MS;
  fx.update(.04);
  expect(fx.nearestPickup(drop)?.id).toBe(drop.id);
  expect([mesh.position.x,mesh.position.z]).toEqual([drop.x,drop.z]);
  fx.sync([], [drop]);
  fx.update(.04);
  expect(impacts).toBe(1);
  fx.update(.04,false);
  expect(root.rotation.z).toBe(0);
  expect(root.matrixWorldAutoUpdate).toBe(false);
  fx.dispose();
});

test("fruit shine follows a remaining fruit, stops on depletion and returns on refill", async () => {
  const { createFruitTreeEffects } = await import("../../game3d/fruit-tree-effects.js");
  const scene = new THREE.Scene(), root = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  const player = {x:0,z:3};
  let time = 0;
  const fx = createFruitTreeEffects(scene,[{id:"tree",fruit:"freshCoconut",root}],{now:()=>time});
  const visibleStars = () => {
    fx.update(.016,true,player,camera);
    let count = 0;
    scene.traverseVisible(obj => {
      if (obj.isInstancedMesh && obj.material.transparent) count += obj.count;
    });
    return count;
  };
  const hasPulse = () => {
    for (let i=0;i<30;i++,time+=100) if (visibleStars()) return true;
    return false;
  };
  fx.applyCrop({treeId:"tree",remaining:1});
  expect(hasPulse()).toBe(true);
  fx.applyCrop({treeId:"tree",remaining:0,refillMs:5000});
  expect(hasPulse()).toBe(false);
  time += 5000;
  expect(hasPulse()).toBe(true);
  player.z = 100;
  expect(hasPulse()).toBe(false);
  fx.dispose();
});

test("wild hive supports reach their rendered hosts across authored regions",async()=>{
  const {REGIONS}=await import("../../shared/regions.js");
  const {normalizeIslandMap}=await import("../../shared/island-map-schema.js");
  const {buildIslandStaticLayout}=await import("../../shared/island-layout.js");
  const {landHeight}=await import("../../shared/island-math.js");
  const {createAssetObject}=await import("../../game3d/editor-assets.js");
  const scene=new THREE.Scene(), view=createBeachCollectiblesView(scene,()=>0);
  const totals={};
  function check(region,source) {
    const host=region.objects.find(o=>o.id===source.treeId);
    const {obj}=createAssetObject(host.assetType,host.seed,undefined,undefined,undefined,undefined,
      {regionId:region.regionId,stableId:host.id});
    obj.position.fromArray(host.pos);
    obj.position.y+=landHeight(obj.position.x,obj.position.z,region);
    obj.scale.setScalar(host.scale??1);
    obj.rotation.y=host.rotY??0;
    obj.updateMatrixWorld(true);
    view.sync([{...source,id:host.id,itemId:"honeycomb",available:true}],0);
    view.update(source,true);
    scene.updateMatrixWorld(true);
    const support=scene.getObjectByName("Hive support");
    const tip=support.localToWorld(new THREE.Vector3(0,0,.5));
    const base=support.localToWorld(new THREE.Vector3(0,0,-.5));
    const ray=new THREE.Raycaster(tip,base.clone().sub(tip).normalize(),0,tip.distanceTo(base));
    if (!ray.intersectObject(obj,true).length) throw Error("Disconnected hive on "+region.regionId+" "+host.id);
    totals[host.assetType]=(totals[host.assetType]??0)+1;
  }
  for (const {id} of REGIONS) {
    // Inspect authored placements even when a separate building validation
    // error would make the room loader substitute a default map.
    const region=normalizeIslandMap(await Bun.file(new URL("../../data/island-maps/"+id+".json",import.meta.url)).json(),id);
    const {colliders}=buildIslandStaticLayout({map:region});
    for(const source of honeyFindSources(region,colliders)) if(source.treeId) check(region,source);
  }
  console.log("Checked wild hive supports",totals);
  // Exercise all host families even if the current maps omit one.
  for (const assetType of ["leafy","poinciana","rust-oak","bay-cypress","rust-tamarack"]) {
    const region={...map,objects:[{...tree,fruit:"none",assetType,rotY:1.2}]};
    check(region,honeyFindSources(region)[0]);
  }
  view.dispose();
},30000);

test("melee knocks a hive down once, reconnects see ground honey, and refill restores the target",async()=>{
  const {Combat}=await import("../../shared/combat.js");
  const {HIVE_FALL_EVENT,HIVE_FALL_MS}=await import("../../shared/honey-finds.js");
  const {createWorldFruitTrees}=await import("../../game3d/world-fruit-trees.js");
  const {createLeafyTree}=await import("../../game3d/foliage.js");
  const {WEAPONS_BY_ID}=await import("../../shared/weapons.js");
  const beachFinds=createWorldCollectibles([],{honey:honeyFindSources(map)});
  const hive=beachFinds.snapshot().find(d=>d.treeId===tree.id);
  const events=[], p={id:"a",x:tree.pos[0],z:tree.pos[2]+1,mode:PLAYER_MODE.ON_FOOT,sendFn:s=>events.push(JSON.parse(s))};
  const room={map,beachFinds,players:new Map([[p.id,p]]),colliders:[],vehicles:{vehicles:new Map()},police:{units:[],people:{npcs:[]}}};
  const combat=new Combat(room);
  const scene=new THREE.Scene(), obj=createLeafyTree("poinciana");
  obj.userData.stableId=tree.id;
  obj.position.fromArray(tree.pos);
  scene.add(obj);
  const trees=createWorldFruitTrees(scene,{cullables:[{obj,tier:"tree"}]},map,()=>0);
  const view=createBeachCollectiblesView(scene,()=>0,trees.bindHive,()=>combat.time);
  view.sync([hive],0);
  view.update(p,true);
  const selected=trees.chooseTree(p,0,WEAPONS_BY_ID.fists,[]);
  expect(selected.hiveId).toBe(tree.id);
  const attack={weaponId:"fists",heading:0,treeAssist:{id:selected.hiveId}};
  expect(combat.attack(p,attack)).toBe(true);
  expect(events[0]).toMatchObject({event:HIVE_FALL_EVENT,pickupId:hive.id});
  view.dropHive(hive.id);
  const mesh=scene.getObjectByName("Hanging wild beehive");
  combat.time=HIVE_FALL_MS/2;
  view.update(p,true);
  expect(mesh.position.y).toBeLessThan(hive.y);
  expect(view.nearestPickup(p)).toBeNull();
  expect(beachFinds.reserve(hive.id,p,combat.time)).toBeNull();
  combat.attack(p,attack);
  expect(events).toHaveLength(1);
  combat.time=HIVE_FALL_MS;
  view.update(p,true);
  expect(mesh.position.y).toBe(0);
  expect(view.nearestPickup(p)?.id).toBe(hive.id);
  view.sync([],combat.time);
  view.sync(beachFinds.snapshot(),combat.time);
  view.update(p,true);
  expect(view.nearestPickup(p)?.fallen).toBe(true);
  const reserved=beachFinds.reserve(hive.id,p,combat.time);
  beachFinds.finish(reserved,true);
  view.remove(hive.id);
  expect(view.nearestPickup(p)).toBeNull();
  combat.time+=HONEY_REFILL_MS;
  beachFinds.advance(combat.time,[]);
  expect(combat.attack(p,{weaponId:"bat",heading:Math.PI})).toBe(true);
  expect(events).toHaveLength(2);
  expect(events[1].pickupId).not.toBe(hive.id);
  view.dispose();trees.dispose();
});
