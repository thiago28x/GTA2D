import {expect,test} from "bun:test";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import {AMBIENT_SERVICE_TYPES,planAmbientServings} from "../../shared/ambient-servings.js";
import {insideWalkable,sampleDateWalk} from "../../shared/date-venues.js";
import {createVisit} from "../../shared/interior-service.js";
import {INTERIOR_TYPES} from "../../shared/interiors.js";
import {AmbientInteriorService} from "../../game3d/ambient-interior-service.js";

function renderedEntry(actor){
  const group=new THREE.Group(), parts={};
  group.position.set(actor.x,actor.seat||(actor.vendor?.12:.04),actor.z);
  group.rotation.y=actor.heading;
  for(const name of ["bodyPivot","headPivot","leftKnee","rightKnee"])parts[name]=new THREE.Group();
  group.add(parts.bodyPivot,parts.headPivot);
  for(const side of ["left","right"]){
    const shoulder=new THREE.Group(),elbow=new THREE.Group(),mount=new THREE.Group();
    shoulder.position.set(side==="left"?.22:-.22,1.0,0);
    elbow.position.y=-.24;mount.position.y=-.22;
    parts.bodyPivot.add(shoulder);shoulder.add(elbow);elbow.add(mount);
    parts[side+"ArmPivot"]=shoulder;parts[side+"Elbow"]=elbow;parts[side+"HandMount"]=mount;
  }
  return {actor,built:{group,parts,setPose(){}},prop:new THREE.Group()};
}

test("existing seated guests in seven venues have clear, immutable staff routes",()=>{
  expect(AMBIENT_SERVICE_TYPES).toHaveLength(7);
  let guests=0;
  for(const type of AMBIENT_SERVICE_TYPES){
    const visit=createVisit(type,"fixture:"+type), before=structuredClone(visit.cast);
    const plans=planAmbientServings(type,visit.cast);
    expect(plans.length).toBeGreaterThan(0);
    for(const plan of plans){
      guests++;
      const guest=visit.cast.find(a=>a.id===plan.guestId);
      expect(guest.seat).toBeGreaterThan(0);
      expect(plan.kind).toBe(guest.serving);
      expect(plan.table.props).toHaveLength(1);
      for(const track of [plan.service.outward,plan.service.returning]){
        for(let elapsed=0;elapsed<=track.ms;elapsed+=45)
          expect(insideWalkable(visit,sampleDateWalk(track,elapsed),.23)).toBe(true);
      }
    }
    expect(visit.cast).toEqual(before);
  }
  expect(guests).toBe(11);
  expect(planAmbientServings("grocery",createVisit("grocery","no-service").cast)).toEqual([]);
});

test("ambient service has one tray and one serving, alternates tabletop and hand, and yields to the date and counter",()=>{
  const visit=createVisit("diner","test"), root=new THREE.Group(),entries=visit.cast.map(renderedEntry);
  for(const entry of entries)root.add(entry.built.group);
  const controller=new AmbientInteriorService(root,"diner",visit.cast), player={x:3.6,z:2.7};
  const childCount=root.children.length;
  const host=entries[0],hostX=host.actor.x,hostZ=host.actor.z;
  let first=null;
  for(let t=0;t<14;t+=.05){
    if(controller.tick(t,.05,player,entries)===host){first=t;break;}
  }
  expect(first).not.toBeNull();
  expect(controller.visual.tray.children).toHaveLength(2); // tray mesh and one plate
  expect(controller.visual.tableProps).toHaveLength(1);
  for(let t=first+.05;t<first+9;t+=.05){
    controller.tick(t,.05,player,entries);
    if(controller.active?.placed)break;
  }
  expect(controller.active?.placed).toBe(true);
  const guest=controller.active.guest,table=controller.visual.tableProps[0];
  expect(table.visible).toBe(true);
  controller.guestGrip(guest,{beat:0});
  expect(guest.prop.visible).toBe(false);
  expect(table.dateFood.visible).toBe(true);
  controller.guestGrip(guest,{beat:1});
  expect(guest.prop.visible).toBe(true);
  expect(table.dateFood.visible).toBe(false);

  const time=first+10;
  expect(controller.tick(time,.05,player,entries,true)).toBeNull();
  expect(controller.active).toBeNull();
  expect(controller.visual.tray).toBeNull();
  expect(guest.prop.visible).toBe(true);
  expect(root.children).toHaveLength(childCount);
  expect(host.built.group.position.x).toBe(hostX);
  expect(host.built.group.position.z).toBe(hostZ);
  expect(controller.tick(time+50,.05,INTERIOR_TYPES.diner.counter,entries)).toBeNull();
  expect(controller.active).toBeNull();
});
