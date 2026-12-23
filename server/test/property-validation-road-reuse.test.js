import {test,expect} from "bun:test";
import {loadRegionMap} from "../world/map-loader.js";
import {getRoadLayout,registerStaticRoadLayout,withStaticRoadLayout} from "../../shared/road-furniture.js";
import {validatePropertyPlacements} from "../../shared/property-map-validation.js";

test("temporary road-layout reuse does not leave an editor map stale, including exceptions and existing registrations",()=>{
  const map=structuredClone(loadRegionMap("vice-key-1",{strict:true}));
  const initial=getRoadLayout(map);
  let scoped;
  withStaticRoadLayout(map,()=>{
    scoped=getRoadLayout(map);
    expect(getRoadLayout(map)).toBe(scoped);
    expect(scoped).toEqual(initial);
    withStaticRoadLayout(map,()=>expect(getRoadLayout(map)).not.toBe(scoped));
    expect(getRoadLayout(map)).toBe(scoped);
  });
  expect(getRoadLayout(map)).not.toBe(scoped);
  expect(()=>withStaticRoadLayout(map,()=>{throw new Error("fixture");})).toThrow("fixture");
  map.roads.paths[0].points[0][0]+=10;
  const changed=getRoadLayout(map);
  expect(changed).not.toEqual(initial);
  expect(getRoadLayout(map)).not.toBe(changed);
  registerStaticRoadLayout(map);
  const registered=getRoadLayout(map);
  expect(()=>withStaticRoadLayout(map,()=>{
    expect(getRoadLayout(map)).not.toBe(registered);
    throw new Error("fixture 2");
  })).toThrow("fixture 2");
  expect(getRoadLayout(map)).toBe(registered);
});

test("property validation reruns the actual map after a same-object edit and leaves no cached layout",()=>{
  const map=structuredClone(loadRegionMap("vice-key-1",{strict:true}));
  expect(validatePropertyPlacements(map)).toEqual([]);
  const first=getRoadLayout(map);
  map.objects.find(o=>o.id==="vk-lot-15").deleted=true;
  expect(validatePropertyPlacements(map).some(e=>e.includes("vk-lot-15"))).toBe(true);
  const second=getRoadLayout(map);
  expect(second).not.toBe(first);
  expect(getRoadLayout(map)).not.toBe(second);
});
