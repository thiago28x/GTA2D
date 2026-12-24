import {test,expect} from "bun:test";
import {loadRegionMap} from "../world/map-loader.js";
import {resolveGround,clearGroundCache} from "../../shared/ground-resolver.js";
import {bridgeHeight} from "../../shared/island-math.js";

test("same-object shop width edit invalidates lot/footprint cache and undo reuses prior geometry",()=>{
 const map=structuredClone(loadRegionMap("vice-key-1",{strict:true}));
 const entry=map.objects.find(o=>o.id==="west-supplies"),original=entry.shopMassing;
 clearGroundCache();
 const before=resolveGround(map);
 const half=before.getOwner(entry.id).halfW;
 entry.shopMassing={...original,width:1.12};
 const changed=resolveGround(map);
 expect(changed === before).toBe(false);
 expect(changed.getOwner(entry.id).halfW).toBeGreaterThan(half);
 const changedWidth=changed.getOwner(entry.id).halfW;
 entry.shopMassing=original;
 expect(resolveGround(map)===before).toBe(true);
 entry.shopMassing={...original,width:1.12};
 clearGroundCache();
 expect(resolveGround(map).getOwner(entry.id).halfW).toBe(changedWidth);
});

test("authored bridge car and generated bridge car cannot share stale validity",()=>{
 const map=structuredClone(loadRegionMap("rust-harbor-3",{strict:true}));
 const [x,z]=[-120,142];
 expect(bridgeHeight(x,z,map)).toBeGreaterThan(0);
 const entry={id:"cache-bridge-fixture",category:"car",assetType:"car:yellowTaxiCab",source:"added",pos:[x,.06,z],scale:1,rotY:0};
 map.objects.push(entry);
 clearGroundCache();
 const before=resolveGround(map);
 expect(before.carResults.get(entry.id).reason).toBe("bridge");
 entry.roadGen="fixture-road";
 const changed=resolveGround(map);
 expect(changed === before).toBe(false);
 expect(changed.carResults.get(entry.id).reason).not.toBe("bridge");
 delete entry.roadGen;
 expect(resolveGround(map)===before).toBe(true);
});

test("supplemental site offset and footprint inputs cannot reuse the previous result",()=>{
 const map=structuredClone(loadRegionMap("vice-key-1",{strict:true}));
 const entry=map.objects.find(o=>o.id==="west-supplies");
 // A synthetic site's geometry is used if its asset has no footprint recipe.
 entry.assetType="fixture:unrecognized-site";
 const extra={id:entry.id,halfW:2,halfD:3,offsetZ:1,kind:"building"};
 clearGroundCache();
 const before=resolveGround(map,{extraSites:[extra]});
 expect(before.getOwner(entry.id).offsetZ).toBe(1);
 extra.offsetZ=4;
 const after=resolveGround(map,{extraSites:[extra]});
 expect(after === before).toBe(false);
 expect(after.getOwner(entry.id).offsetZ).toBe(4);
 extra.offsetZ=1;
 expect(resolveGround(map,{extraSites:[extra]})===before).toBe(true);
});
