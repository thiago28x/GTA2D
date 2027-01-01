import { expect, mock, test } from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { Combat } from "../../shared/combat.js";
import { createLoadout, fireWeapon, WEAPONS_BY_ID } from "../../shared/weapons.js";
import { TREE_CROP_SIZE, TREE_HIT_INTERVAL_MS } from "../../shared/fruit-tree-config.js";
mock.module("three",()=>THREE);
const {createWorldFruitTrees}=await import("../../game3d/world-fruit-trees.js");
const {createLeafyTree}=await import("../../game3d/foliage.js");

const tree=(id,x,z,fruit="mango")=>({id,source:"added",category:"foliage",assetType:"leafy",pos:[x,0,z],scale:1,fruit});
const player={x:0,z:0};
const fists=WEAPONS_BY_ID.fists;
function grove(objects) {
  const scene=new THREE.Scene();
  const cullables=objects.map(({id,pos})=>{
    const obj=createLeafyTree();
    obj.userData.stableId=id;
    obj.position.set(...pos);
    scene.add(obj);
    return {obj,tier:"tree"};
  });
  return createWorldFruitTrees(scene,{cullables},{objects},()=>0);
}

test("close assist favors similar-distance loaded trees and keeps a held swing on its original crop",()=>{
  const fx=grove([tree("bare",0,.95,"none"),tree("a",0,-1.15),tree("b",1.35,0)]);
  const first=fx.chooseTree(player,0,fists,[]);
  expect(first.trunk.cropId).toBe("a");
  expect(first.repeat).toBe(true);
  expect(Math.abs(first.heading)).toBeCloseTo(Math.PI);
  const moved={x:.47,z:0};
  expect(fx.chooseTree(moved,0,fists,[]).trunk.cropId).toBe("b");
  expect(fx.chooseTree(moved,0,fists,[],first.trunk).trunk.cropId).toBe("a");
  fx.applyCrop({treeId:"a",remaining:0});
  expect(fx.chooseTree(moved,0,fists,[],first.trunk)).toBeNull();
  expect(fx.chooseTree(player,0,fists,[]).trunk.cropId).toBeUndefined();
  expect(fx.chooseTree({x:5,z:0},0,fists,[])).toBeNull();
  fx.dispose();
});

test("intended combat beats a closer tree and cancels a held harvest",()=>{
  const fx=grove([tree("a",0,.7)]);
  const target={type:"npc",id:"enemy",x:0,z:1.6,radius:.5};
  const targets=[...fx.state.near(0,0),target];
  const locked=fx.chooseTree(player,Math.PI,fists,targets).trunk;
  expect(fx.chooseTree(player,0,fists,targets,locked)).toBeNull();
  expect(fx.chooseTree(player,0,fists,targets)).toBeNull();
  const result=fireWeapon(createLoadout(),"fists",{x:0,z:.35},0,targets,100);
  expect(result.hits[0].targetId).toBe("enemy");
  fx.dispose();
});

test("room validates assisted harvest at point blank, through depletion, against walls and at distance",()=>{
  const events=[];
  const p={...player,id:"p",sendFn:s=>events.push(JSON.parse(s))};
  const room={map:{objects:[tree("a",0,.2),tree("b",0,1.45),tree("far",0,6)]},
    players:new Map([[p.id,p]]),colliders:[],police:{units:[],people:{npcs:[]}},vehicles:{vehicles:new Map()}};
  const combat=new Combat(room);
  function swing(id,repeat=false) {
    combat.time+=Math.max(1000/fists.fireRate,TREE_HIT_INTERVAL_MS)+30;
    return combat.attack(p,{weaponId:"fists",heading:Math.PI,treeAssist:{id,repeat}});
  }
  expect(swing("far")).toBe(false);
  expect(swing("missing")).toBe(false);
  room.colliders.push({x:0,z:.8,halfW:1,halfD:.15});
  expect(swing("b")).toBe(false);
  room.colliders.length=0;
  for(let i=0;i<TREE_CROP_SIZE;i+=2) expect(swing("a",i>0)).toBe(true);
  expect(events.every(e=>e.treeId==="a")).toBe(true);
  expect(events.at(-1).remaining).toBe(0);
  expect(events.reduce((n,e)=>n+e.count,0)).toBe(TREE_CROP_SIZE);
});
