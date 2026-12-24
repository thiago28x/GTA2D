import {expect,test} from "bun:test";
import {createVisit} from "../../shared/interior-service.js";
import {interiorRoom,INTERIOR_TYPES,isHomeInterior} from "../../shared/interiors.js";
import {HOME_GUEST_RADIUS,homeCanStand,homeFurnitureSites,homeRoute} from "../../shared/home-routines.js";
import {dateRoute} from "../../shared/date-venues.js";
import {homeRouteColliderQuery} from "../../shared/home-route-probe.js";

const types=Object.keys(INTERIOR_TYPES).filter(isHomeInterior),radius=HOME_GUEST_RADIUS+.015;
const randomFrom=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

test("small-room collision buckets produce the same authored floor results",()=>{
  const random=randomFrom(1551);
  for(const type of types){
    const visit=createVisit(type,"probe"),room=interiorRoom(type);
    const index=homeRouteColliderQuery(visit.obstacles,radius);
    if(visit.obstacles.length<12){expect(index).toBeNull();continue;}
    expect(index,type).toBeFunction();
    for(let i=0;i<1700;i++){
      const p={x:(room.centerX??0)+(random()-.5)*room.width,z:(room.centerZ??0)+(random()-.5)*room.depth};
      expect(homeCanStand(visit,p,radius,index(p.x,p.z)),type).toBe(homeCanStand(visit,p,radius));
    }
  }
  const synthetic=Array.from({length:14},(_,i)=>({x:i,z:-i,halfW:.5,halfD:.6}));
  expect(homeRouteColliderQuery(synthetic,radius)).toBeFunction();
  expect(homeRouteColliderQuery([...synthetic,{x:0,z:0,halfW:1,halfD:1,platform:{}}],radius)).toBeNull();
  expect(homeRouteColliderQuery([...synthetic,{x:Infinity,z:0,halfW:1,halfD:1}],radius)).toBeNull();
});

test("guest routes retain exact waypoints with an occupied approach and after a fixture moves",()=>{
  const random=randomFrom(8056);
  for(const type of types){
    const visit=createVisit(type,"probe"),room=interiorRoom(type);
    const targets=[room.spawn,...homeFurnitureSites(type).flatMap(s=>s.approach.slice(0,2))];
    const original=(from,to,extra=null)=>dateRoute(visit,from,to,HOME_GUEST_RADIUS,p=>
      homeCanStand(visit,p,radius) && (!extra || extra(p)));
    for(let i=0;i<42;i++){
      const from=targets[Math.floor(random()*targets.length)],to=targets[Math.floor(random()*targets.length)];
      const extra=i%4===0?p=>Math.hypot((from.x+to.x)*.5-p.x,(from.z+to.z)*.5-p.z)>.64:null;
      expect(homeRoute(visit,from,to,extra),type).toEqual(original(from,to,extra));
    }
    const target=targets.at(-1);
    visit.obstacles.push({x:target.x,z:target.z,halfW:.40,halfD:.38});
    expect(homeRoute(visit,room.spawn,target),type).toEqual(original(room.spawn,target));
    expect(homeRoute(visit,room.spawn,target),type).toBeNull();
    visit.obstacles.pop();
    expect(homeRoute(visit,room.spawn,target),type).toEqual(original(room.spawn,target));
  }
});
