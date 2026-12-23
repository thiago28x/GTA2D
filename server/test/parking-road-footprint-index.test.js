import { test, expect } from "bun:test";
import { REGIONS } from "../../shared/regions.js";
import { loadRegionMap } from "../world/map-loader.js";
import { getRoadLayout } from "../../shared/road-furniture.js";
import { createParkingRoadQuery, isVehicleFootprintClearOfRoads } from "../../shared/parking-road-footprint.js";

test("conservative road bounds keep exact footprint decisions on all authored maps", () => {
  let state=12345;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/2**32);
  let checked=0;
  for(const {id} of REGIONS){
    const map=loadRegionMap(id,{strict:true}),roads=getRoadLayout(map).sampledRoads;
    if(!roads.length)continue;
    const query=createParkingRoadQuery(roads);
    for(let i=0;i<5000;i++){
      const road=roads[Math.floor(rand()*roads.length)],a=road.samples[Math.floor(rand()*road.samples.length)];
      if(!a)continue;
      const [x,z,heading,length,width,clearance]=[a[0]+(rand()-.5)*40,a[1]+(rand()-.5)*40,rand()*2*Math.PI,rand()*7,rand()*4,(rand()-.2)*1.2];
      const actual=query(x,z,heading,length,width,clearance);
      const expected=isVehicleFootprintClearOfRoads(x,z,heading,length,width,roads,clearance);
      if (actual !== expected) throw new Error(JSON.stringify({id,x,z,heading,length,width,clearance,actual,expected}));
      checked++;
    }
  }
  expect(checked).toBe(50000);
});

test("long road endpoints, negative clearance, distant roads and malformed/outlier geometry retain original checks",()=>{
  const roads=[{width:7,samples:Array.from({length:501},(_,i)=>[0,i*2])},{width:4,samples:[[500,0],[504,4]]}];
  const compare=(sampled,args)=>{
    const [x,z,heading,length,width,clearance]=args;
    expect(createParkingRoadQuery(sampled)(...args)).toBe(isVehicleFootprintClearOfRoads(x,z,heading,length,width,sampled,clearance));
  };
  for (const args of [[-4,-3,.73,3,1.8,.15],[4,1002,2,3,1.8,.55],[10,1005,0,4,2,-.6],[502,2,0,1,1,0],[1e8,0,0,1,1,0],[0,2,0,-1,3,.5]])compare(roads,args);
  compare([...roads,{width:NaN,samples:[[0,0],[1,1]]}],[0,0,0,1,1,.15]);
  compare([...roads,{width:7,samples:[[1e12,0],[1e12+2,1]]}],[1e12,0,0,1,1,.15]);
});
