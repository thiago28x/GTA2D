import {describe,expect,test} from "bun:test";
import {ZONE_TYPES,ZONE_BY_ID,emptyZones,normalizeZones,paintZoneCells,zoneAt,zoneCellCount,protectedCellCount} from "../../shared/island-zones.js";
import {createDefaultIslandMap,normalizeIslandMap,validateIslandMap} from "../../shared/island-map-schema.js";

describe("seven-district zoning grid",()=>{
  test("paint, sample, repaint and erase districts",()=>{
    const z=emptyZones();
    expect(paintZoneCells(z,0,0,16,"housing-rich")).toBeGreaterThan(0);
    expect(zoneAt(z,0,0)).toBe("housing-rich");
    expect(zoneAt(z,100,100)).toBeNull();
    paintZoneCells(z,0,0,16,"housing-budget");
    expect(zoneAt(z,0,0)).toBe("housing-budget");
    const before=zoneCellCount(z);
    expect(paintZoneCells(z,0,0,16,null)).toBe(before);
    expect(zoneCellCount(z)).toBe(0);
  });
  test("three housing and two commercial choices with different building pools",()=>{
    expect(ZONE_TYPES).toHaveLength(7);
    expect(ZONE_BY_ID.industry.label).toBe("Industrial");
    expect(ZONE_BY_ID.farm.label).toBe("Farm");
    expect(ZONE_TYPES.filter(z=>z.mode==="residential")).toHaveLength(3);
    expect(ZONE_TYPES.filter(z=>z.mode==="commerce")).toHaveLength(2);
    expect(ZONE_BY_ID["housing-rich"].pools).toEqual(["rich"]);
    expect(ZONE_BY_ID["housing-budget"]).toMatchObject({ label:"Poors", pools:["trailer","stilt"] });
    expect(ZONE_BY_ID["housing-middle"]).toMatchObject({ label:"Middle Class", pools:["family"] });
    expect(ZONE_BY_ID["commercial-budget"].pools).toContain("shops");
    expect(ZONE_BY_ID["commercial-premium"].pools).toContain("hotels");
  });
  test("migrate legacy paint and keep reserves separate",()=>{
    expect(normalizeZones(null)).toBeNull();
    expect(normalizeZones({cell:8,cells:{}})).toBeNull();
    expect(normalizeZones({cells:{"0,0":"nope",bad:"rich","999,0":"rich"}})).toBeNull();
    const z=normalizeZones({cell:8,cells:{"0,0":"civic","1,-2":"hotels","2,2":"trailer","3,2":"family"}});
    expect(z.cells).toEqual({"1,-2":"commercial-premium","2,2":"housing-budget","3,2":"housing-middle"});
    expect(z.protected).toEqual({"0,0":"civic"});
    expect(zoneAt(z,0,0)).toBe("civic");
    expect(paintZoneCells(z,4,4,3,"housing-rich")).toBe(0);
    expect(paintZoneCells(z,4,4,3,null)).toBe(0);
    expect(protectedCellCount(z)).toBe(1);
  });
  test("districts and protected cells survive map normalize/validate",()=>{
    const map=createDefaultIslandMap();
    map.zones={cell:8,cells:{"0,0":"rich","-3,2":"trailer","6,0":"industrial"}};
    const n=normalizeIslandMap(map), validated=validateIslandMap(map);
    expect(validated.ok).toBe(true);
    expect(n.zones.cells).toEqual({"0,0":"housing-rich","-3,2":"housing-budget"});
    expect(n.zones.protected).toEqual({"6,0":"industrial"});
    expect(validateIslandMap(n).map.zones).toEqual(n.zones);
    expect(normalizeIslandMap(createDefaultIslandMap()).zones).toBeUndefined();
    expect(validateIslandMap({...createDefaultIslandMap(),zones:"rich"}).ok).toBe(false);
  });
});
