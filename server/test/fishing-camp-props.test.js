import { expect, test } from "bun:test";
import { FISHING_CAMP_PROPS, fishingCampCollider } from "../../shared/fishing-camp-props.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { canMoveTo } from "../../shared/vehicle-physics.js";

const entries = FISHING_CAMP_PROPS.map((p,i)=>({
  id: p.id, assetType:p.type, source:"added", category:"prop", pos:[i*6,0,0],
}));

test("the camp is compact and its loose pieces do not create invisible barriers",()=>{
  expect(FISHING_CAMP_PROPS).toHaveLength(4);
  expect(new Set(FISHING_CAMP_PROPS.map(p=>p.type)).size).toBe(4);
  expect(FISHING_CAMP_PROPS[0].w).toBeLessThan(4.1);
  for(const item of entries.slice(1)) expect(fishingCampCollider(item)).toBeNull();
});

test("authored shack has a rotated, scaled physical body but its porch remains open",()=>{
  const layout=buildIslandStaticLayout({map:{regionId:"vice-key-1",objects:entries}});
  const bodies=layout.colliders.filter(c=>entries.some(e=>e.id===c.ownerId));
  expect(bodies.map(c=>c.ownerId)).toEqual([entries[0].id]);
  expect(canMoveTo(0,0,bodies,.08,0,null,{allowWater:true})).toBe(false);
  expect(canMoveTo(0,1.30,bodies,.08,0,null,{allowWater:true})).toBe(true);
  const rot=fishingCampCollider({...entries[0],rotY:Math.PI/2,scale:2});
  expect(rot.drivingFootprint.halfW).toBeCloseTo(3.3);
  expect(rot.drivingFootprint.offsetZ).toBeCloseTo(-.66);
  expect(canMoveTo(-2.65,0,[rot],.08,0,null,{allowWater:true})).toBe(false);
  expect(canMoveTo(2.50,0,[rot],.08,0,null,{allowWater:true})).toBe(true);
  expect(fishingCampCollider({...entries[0],deleted:true})).toBeNull();
});
