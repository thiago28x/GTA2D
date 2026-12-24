import {expect,test} from "bun:test";
import {loadRegionMap} from "../world/map-loader.js";
import {REGIONS} from "../../shared/regions.js";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {registerStaticCoastline} from "../../shared/coastline-index.js";
import {registerStaticPierCollisionMap} from "../../shared/island-math.js";
import {registerStaticColliders} from "../../shared/static-collider-index.js";
import {sidewalkRoutes} from "../../shared/sidewalk-routes.js";
import {createPedestrianNetwork} from "../../shared/npc-manager.js";

test("indexed sidewalks have exactly the same points, gaps and ordering on every authored island",()=>{
  for(const {id} of REGIONS){
    const map=loadRegionMap(id,{strict:true});
    registerStaticCoastline(map.terrain,{preserveExisting:true});
    registerStaticPierCollisionMap(map);
    const {colliders}=buildIslandStaticLayout({map});
    expect(sidewalkRoutes(map,registerStaticColliders(colliders.slice()))).toEqual(sidewalkRoutes(map,colliders));
  }
},25000);

test("the broad phase preserves strict swept boundaries, ignores small props and leaves mutable maps live",()=>{
  const map={
    regionId:"vice-key-1",terrain:{authoredOnly:true,polygon:[[-70,-20],[70,-20],[70,20],[-70,20]]},
    roads:{paths:[{id:"fixture",type:"residential",sidewalk:"normal",smooth:false,points:[[-38,0],[38,0]]}]},
  };
  const distant=Array.from({length:70},(_,i)=>({x:i*2.9-100,z:13,halfW:1.2,halfD:1.7}));
  const baseline=sidewalkRoutes(map,distant);
  expect(baseline.length).toBeGreaterThan(0);
  const cover=baseline[0].points[Math.floor(baseline[0].points.length/2)];
  for(const dy of [-.001,0,.001]){
    const fixture=[...distant,{x:cover.x,z:cover.z+1.45+dy,halfW:1.7,halfD:1}];
    expect(sidewalkRoutes(map,registerStaticColliders(fixture.slice()))).toEqual(sidewalkRoutes(map,fixture));
  }
  distant.push({x:cover.x,z:cover.z,halfW:.90,halfD:.99});
  expect(sidewalkRoutes(map,distant)).toEqual(baseline);
  distant.at(-1).halfW=1.01;
  expect(sidewalkRoutes(map,distant)).not.toEqual(baseline);
  distant.at(-1).z+=11;
  expect(sidewalkRoutes(map,distant)).toEqual(baseline);
});

test("an exact sidewalk spawn keeps the first node on coincident routes; non-exact and filtered lookups match the scan",()=>{
  const road={type:"residential",sidewalk:"normal",smooth:false,points:[[-38,0],[38,0]]};
  const map={regionId:"vice-key-1",terrain:{authoredOnly:true,polygon:[[-70,-20],[70,-20],[70,20],[-70,20]]},
    roads:{paths:[{...road,id:"first"},{...road,id:"second"}]}};
  const network=createPedestrianNetwork(map,[]);
  const original=network.nodes.find(n=>n.roadId==="first");
  expect(original).toBeTruthy();
  expect(network.nodes.some(n=>n.roadId==="second"&&n.x===original.x&&n.z===original.z)).toBe(true);
  expect(network.findNearestNode(original.x,original.z)).toBe(original);
  expect(network.findNearestNode(original.x,original.z,n=>n.roadId==="second").roadId).toBe("second");
  for(let i=0;i<77;i++){
    const x=i-38+.014,z=i%3+.39;
    const expected=network.nodes.reduce((closest,n)=>!closest||Math.hypot(n.x-x,n.z-z)<Math.hypot(closest.x-x,closest.z-z)?n:closest,null);
    expect(network.findNearestNode(x,z)).toBe(expected);
  }
});
