import {expect,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {chooseDatePair,COMPANION_VENUES,dateService} from "../../shared/date-venues.js";
import {createVisit} from "../../shared/interior-service.js";

import {DateSceneVisual,makeDateServing,disposeDateProp} from "../../game3d/date-scene.js";

function rig() {
  const group=new THREE.Group(),parts={hipY:.94};
  for(const name of ["bodyPivot","headPivot","leftLegPivot","rightLegPivot","leftKnee","rightKnee",
    "leftArmPivot","rightArmPivot","leftElbow","rightElbow","rightHandMount"]){
    parts[name]=new THREE.Group();group.add(parts[name]);
  }
  return {group,parts,setPose(){}};
}

test("serve, sit, sip and discard actual Three scene props without moving player physics",()=>{
  const def=COMPANION_VENUES.diner,v=createVisit(def.type,def.doorId);
  const table=chooseDatePair(v,def),service=dateService(v,def,table);
  const room=new THREE.Group(),view=new DateSceneVisual(room),npc=rig();
  const player={...table.player.approach,interiorMode:true,npc,group:npc.group,speed:0};
  const host=v.cast.find(a=>a.vendor),staff={actor:host,built:rig()};
  const partner={actor:{companion:true,seat:table.partner.seat},built:rig()};
  const scene={id:"diner-ui",visitId:"diner",table,kind:"coffee",stage:"serving",seated:true,
    service,serviceAge:0,activityAge:null,activity:null};
  view.set(scene,0);
  expect(view.tableProps).toHaveLength(2);
  expect(view.actorService(staff,.24)).toBe(true);
  expect(view.tray.visible).toBe(true);
  view.tick(.50,player);
  expect(view.tableProps.every(g=>!g.visible)).toBe(true);
  expect(player.group.position.x).toBe(table.player.x);
  expect(player.x).toBe(table.player.approach.x);
  expect(player.group.position.y).toBeCloseTo(table.player.seat,5);
  const delivered=service.duration/1000;
  view.actorService(staff,delivered);
  view.tick(delivered,player);
  expect(view.tray.visible).toBe(false);
  expect(view.tableProps.every(g=>g.visible)).toBe(true);
  view.set({...scene,serviceAge:delivered*1000,stage:"activity",activity:"coffee",activityAge:0},delivered);
  view.tick(delivered+.88,player);
  expect(npc.parts.rightHandMount.children[0]?.visible).toBe(true);
  expect(view.tableProps[0].visible).toBe(true); // the saucer stays on the table
  expect(view.tableProps[0].dateFood.visible).toBe(false);
  view.partner(partner,delivered+1.39);
  expect(partner.built.parts.rightHandMount.children[0]?.visible).toBe(true);
  view.set(null,delivered+2);
  expect(room.children).toHaveLength(0);
  expect(npc.parts.rightHandMount.children).toHaveLength(0);
  expect(partner.built.parts.rightHandMount.children).toHaveLength(0);
  expect(staff.built.parts.rightHandMount.children).toHaveLength(0);
});

test("each food and drink prop has disposable geometry and can be cloned as a scene object",()=>{
  for(const kind of ["coffee","fish","meal","donut","beer","rum","cooler","shake"]){
    const serving=makeDateServing(kind);
    expect(serving.dateFood.children.length).toBeGreaterThan(1);
    expect(serving.clone()).toBeTruthy();
    let count=0;
    serving.traverse(child=>child.geometry?.addEventListener("dispose",()=>count++));
    disposeDateProp(serving);
    expect(count).toBeGreaterThan(1);
  }
});
