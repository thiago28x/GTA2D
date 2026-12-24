import { describe, expect, test } from "bun:test";
import {
  STORAGE_FIND_TYPES, STORAGE_FIND_WINDOW_MS, storageFindClaimKey, storageFindSpots,
  storageFindsForVisit, storageFindInRange,
} from "../../shared/collection-storage-finds.js";
import { COLLECTING_ITEMS } from "../../shared/collecting-items.js";
import { interiorColliders, STOCKROOM } from "../../shared/interiors.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";

describe("storage CAT finds",()=>{
  test("current storage rooms have reachable free spots and display only a valid rare CAT",()=>{
    const variants=new Set();
    for(const type of STORAGE_FIND_TYPES){
      const obstacles=interiorColliders(type),spots=storageFindSpots(type);
      expect(spots.length).toBeGreaterThan(0);
      for(const spot of spots){
        expect(canPlayerMoveTo(spot.x,spot.z,obstacles,[],.42,0,{interior:true})).toBe(true);
        if(type==="grocery")expect(spot.z).toBeLessThan(STOCKROOM.partitionZ);
      }
      const visit={type,doorId:"door:"+type};
      for(let hour=0;hour<72;hour+=6){
        const [find,...duplicates]=storageFindsForVisit(visit,hour*3600000);
        expect(duplicates).toEqual([]);
        expect(COLLECTING_ITEMS[find.itemId]?.worldSpawn).toBe("storage");
        expect(COLLECTING_ITEMS[find.itemId]?.rarity).toBe("rare");
        expect(spots.some(p=>p.x===find.x&&p.z===find.z)).toBe(true);
        expect(storageFindInRange(find,{x:find.x,z:find.z,elevY:0},obstacles)).toBe(true);
        variants.add(find.itemId);
      }
    }
    expect(variants.size).toBeGreaterThan(1);
  });

  test("reentry is stable and a persistent claim suppresses only that door/window",()=>{
    const visit={type:"grocery",doorId:"door:store-one"};
    const [first]=storageFindsForVisit(visit,0);
    expect(storageFindsForVisit(visit,STORAGE_FIND_WINDOW_MS-1)).toEqual([first]);
    const claimed=new Set([storageFindClaimKey(first.id)]);
    expect(storageFindsForVisit(visit,1,claimed)).toEqual([]);
    expect(storageFindsForVisit(visit,STORAGE_FIND_WINDOW_MS,claimed)[0].id).not.toBe(first.id);
    expect(storageFindsForVisit({...visit,doorId:"door:store-two"},0,claimed)).toHaveLength(1);
    expect(storageFindsForVisit({type:"bar",doorId:"door:bar"},0)).toEqual([]);
  });

  test("pickup cannot cross a wall or jump floors",()=>{
    const find={x:0,z:0,y:0};
    expect(storageFindInRange(find,{x:.4,z:.8,elevY:0},[])).toBe(true);
    expect(storageFindInRange(find,{x:0,z:0,elevY:2.7},[])).toBe(false);
    expect(storageFindInRange(find,{x:0,z:4,elevY:0},[])).toBe(false);
    expect(storageFindInRange(find,{x:1,z:0,elevY:0},[{x:.5,z:0,halfW:.1,halfD:.5}])).toBe(false);
  });
});
