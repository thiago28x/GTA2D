import { expect, test } from "bun:test";
import { AZULEJO_INTERIOR as plan, AZULEJO_PRESET as type } from "../../shared/azulejo-interior.js";
import { spec } from "../../shared/estate-azulejo.js";
import { luxuryEstateFootprint, luxuryGarageParts } from "../../shared/luxury-estates.js";
import { authoredBuildingAnchor } from "../../shared/island-layout.js";
import { canLinkInteriorType, deriveDoors, interiorRoom, interiorTypeForAnchor } from "../../shared/interiors.js";
import { createVisit } from "../../shared/interior-service.js";
import { interactionAt } from "../../shared/interior-life.js";
import { wardrobeAt } from "../../shared/home-wardrobe.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { homePropSpec } from "../../shared/home-prop-catalog.js";

const footprint=(p,x,z,margin=0)=>Math.abs(x-p.x)<=p.w/2+margin&&Math.abs(z-p.z)<=p.d/2+margin;

test("the exact arched exterior door and carriage leaves stay linked under an authored transform",()=>{
  const anchor=authoredBuildingAnchor({id:"azulejo-qa",source:"added",name:"QA",category:"building",
    assetType:"house:"+type,pos:[37,0,22],rotY:1.12,scale:1.21,seed:7643});
  const [main,,garage]=spec.parts;
  const [door]=deriveDoors([anchor]);
  expect(door.type).toBe(type);
  const dx=door.x-anchor.x,dz=door.z-anchor.z,c=Math.cos(anchor.rotY),s=Math.sin(anchor.rotY);
  expect(dx*c-dz*s).toBeCloseTo((main.x+spec.entry.doorOffsetX)*anchor.scale,7);
  expect(dx*s+dz*c).toBeCloseTo((main.z+main.d/2)*anchor.scale+1.15,7);
  expect(interiorTypeForAnchor({...anchor,interior:{enabled:false}})).toBeNull();
  expect(canLinkInteriorType({...anchor,presetKey:"mansion_aurelia"},type)).toBe(false);
  const outside=luxuryEstateFootprint(spec).parts.map(p=>({...p,rotY:p.heading}));
  expect(canPlayerMoveTo(plan.exteriorEntry.x,plan.exteriorEntry.z+1.15,outside,[],undefined,undefined,{interior:true})).toBe(true);

  const expected=luxuryGarageParts(spec);
  const walls=plan.walls.filter(w=>w.garageDoor);
  expect(walls).toHaveLength(expected.length);
  expect(plan.garageBays).toBe(expected.length);
  for(let i=0;i<expected.length;i++){
    const {x,w,h}=expected[i], leaf=walls[i];
    expect((leaf.x1+leaf.x2)/2).toBeCloseTo(garage.x+x);
    expect(leaf.x2-leaf.x1).toBeCloseTo(w);
    expect(leaf.doorHeight).toBe(h);
    expect(leaf.z1).toBeCloseTo(garage.z+garage.d/2);
    expect(plan.garageMats[i].x).toBeCloseTo(garage.x+x);
  }
});

test("the ground-floor cutaway shares the real footprint and every intended space is connected",()=>{
  const {cast,position,obstacles}=createVisit(type,"door:azulejo-qa");
  const garage=createVisit(type,"door:azulejo-qa",{viaGarage:true});
  expect(interiorRoom(type)).toBe(plan);
  expect(cast).toEqual([]);
  expect(garage.position).toMatchObject(plan.garageSpawn);
  const move=(x,z)=>canPlayerMoveTo(x,z,obstacles,[],undefined,undefined,{interior:true});
  expect(move(position.x,position.z)).toBe(true);
  expect(move(garage.position.x,garage.position.z)).toBe(true);
  const step=.14,seen=new Set(["0,0"]),queue=[[0,0]],rooms=new Set();
  let outside=null,exit=false,wardrobe=false,garageArrival=false;
  while(queue.length){
    const [i,j]=queue.pop(),x=position.x+i*step,z=position.z+j*step;
    const floor=plan.floors.find(f=>footprint(f,x,z));
    if(!floor || !spec.parts.some(p=>footprint(p,x,z))){outside={x,z};break;}
    rooms.add(floor.room);
    exit ||= Math.hypot(x-plan.exit.x,z-plan.exit.z)<plan.exit.radius;
    wardrobe ||= Boolean(wardrobeAt(type,{x,z}));
    garageArrival ||= Math.hypot(x-garage.position.x,z-garage.position.z)<.25;
    for(const [u,v] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]]){
      const id=u+","+v;
      if(seen.has(id))continue;
      seen.add(id);
      if(move(position.x+u*step,position.z+v*step))queue.push([u,v]);
    }
  }
  expect(outside).toBeNull();
  expect(rooms).toEqual(new Set(plan.floors.map(f=>f.room)));
  expect(exit && wardrobe && garageArrival).toBe(true);
  expect(interactionAt(type,cast,plan.exit)?.kind).toBe("exit");
  for(const p of plan.props){
    expect(homePropSpec(p)).not.toBeNull();
    expect(plan.floors.some(f=>footprint(f,p.x,p.z,.03))).toBe(true);
  }
});
