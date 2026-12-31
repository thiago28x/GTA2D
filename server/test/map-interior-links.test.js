import { expect, test } from "bun:test";
import rawMap from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import { HOME_INTERIOR_PLANS } from "../../shared/home-interior-plans.js";
import { canLinkInteriorType, deriveDoors, interiorTypeForAnchor, isHomeInterior } from "../../shared/interiors.js";
import { authoredBuildingAnchor, buildIslandStaticLayout } from "../../shared/island-layout.js";
import { normalizeIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { createVisit } from "../../shared/interior-service.js";
import { homeFurnitureSites, homeRoute } from "../../shared/home-routines.js";
import { interactionAt } from "../../shared/interior-life.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";
import { withTravisOpeningAssets } from "../../shared/travis-opening-layout.js";

const map=normalizeIslandMap(rawMap,"vice-key-1");
const linkedType=key=>isHomeInterior(key)||key==="gatorGals";

test("Map 1 editor and client/server resolve the same doors on the authored exteriors",()=>{
  expect(validateIslandMap(rawMap,"vice-key-1").ok).toBe(true);
  const {buildingAnchors,colliders}=buildIslandStaticLayout({map});
  const runtime=deriveDoors(buildingAnchors).filter(d=>linkedType(d.type));
  const authored=map.objects.filter(o=>!o.deleted && o.source==="added");
  const visible=deriveDoors(authored.map(o=>authoredBuildingAnchor(o)).filter(Boolean))
    .filter(d=>linkedType(d.type));
  expect(visible).toEqual(runtime);
  expect(runtime.map(d=>d.type)).toContain("gatorGals");
  expect(runtime.map(d=>d.type)).toContain("trailer_gulfstream");
  expect(runtime.map(d=>d.type)).toContain("jake_blue_stilt");
  for(const door of runtime){
    const anchor=buildingAnchors.find(a=>a.id===door.buildingId);
    expect(anchor.presetKey).toBe(door.type);
    expect(canPlayerMoveTo(door.x,door.z,colliders,[],undefined,undefined,{map,elevY:door.elevY})).toBe(true);
  }
  const story = deriveDoors(buildIslandStaticLayout({map:withTravisOpeningAssets(map)}).buildingAnchors)
    .filter(d=>linkedType(d.type));
  // The live story substitutes Travis’s motorhome at the same immutable lot.
  expect(story.find(d=>d.buildingId==="vk-lot-3")?.type).toBe("travis_motorhome_70s");
  expect(story.filter(d=>d.buildingId!=="vk-lot-3")).toEqual(runtime.filter(d=>d.buildingId!=="vk-lot-3"));
});

test("placing, saving, and restoring a matching exterior preserves its interior and transform",()=>{
  for (const type of [...Object.keys(HOME_INTERIOR_PLANS),"jake_blue_stilt","travis_motorhome_70s","trailer_gulfstream","trailer_teardrop","gatorGals"]) {
    const assetType="house:"+type;
    const added={id:"link-example",source:"added",name:"Example",category:"building",
      assetType,pos:[44,0,-18],rotY:Math.PI*.38,scale:1.15,seed:2501};
    const saved=normalizeIslandMap({...map,objects:[...map.objects,added]},"vice-key-1");
    const fromEditor=authoredBuildingAnchor(saved.objects.find(o=>o.id===added.id));
    const fromGame=buildIslandStaticLayout({map:saved}).buildingAnchors.find(o=>o.id===added.id);
    expect(deriveDoors([fromEditor])).toEqual(deriveDoors([fromGame]));
    expect(interiorTypeForAnchor(fromGame)).toBe(type);
    expect(interiorTypeForAnchor({...fromGame,interior:{enabled:false,type}})).toBeNull();
    const generic=authoredBuildingAnchor({...added,assetType:"house:trailer_double_wide",interior:{enabled:true,type}});
    expect(canLinkInteriorType(generic,type)).toBe(false);
    expect(deriveDoors([generic])).toEqual([]);
  }
}, 15000);

test("authored mission venues use their actual pedestrian doors and a clear approach",async()=>{
  const { SERVICE_EXTERIOR_LINKS } = await import("../../shared/service-exterior-entries.js");
  const { roadFurnitureColliders } = await import("../../shared/road-furniture.js");
  const { isOnLandOrBridge } = await import("../../shared/island-math.js");
  const {buildingAnchors,colliders}=buildIslandStaticLayout({map});
  const obstacles=colliders.concat(roadFurnitureColliders(map));
  const authored=map.objects.filter(o=>!o.deleted&&o.source==="added");
  const inWorld=deriveDoors(buildingAnchors);
  const inEditor=deriveDoors(authored.map(o=>authoredBuildingAnchor(o)).filter(Boolean));
  for(const [type,{siteId,presetKey,allPlacements}] of Object.entries(SERVICE_EXTERIOR_LINKS)){
    // Retail links apply to every matching exterior, not a single mission site.
    if(allPlacements)continue;
    const door=inWorld.find(d=>d.buildingId===siteId&&d.type===type);
    expect(door).toBeDefined();
    expect(inEditor.find(d=>d.doorId===door.doorId)).toEqual(door);
    const anchor=buildingAnchors.find(a=>a.id===siteId);
    expect(anchor.presetKey).toBe(presetKey);
    for(let distance=0;distance<=2;distance+=.25){
      const x=door.x+Math.sin(door.exitHeading)*distance;
      const z=door.z+Math.cos(door.exitHeading)*distance;
      expect(isOnLandOrBridge(x,z,0,map)).toBe(true);
      expect(canPlayerMoveTo(x,z,obstacles,[],undefined,undefined,{map})).toBe(true);
    }
    expect(deriveDoors([{...anchor,interior:{enabled:false,type}}])).toEqual([]);
    expect(canLinkInteriorType({...anchor,presetKey:"trailer_double_wide"},type)).toBe(false);
    // Explicit link after moving the matching model, but no accidental
    // mission venue when another decorative copy of the model is placed.
    const clone={...anchor,id:"unrelated-copy",x:anchor.x+10};
    expect(interiorTypeForAnchor(clone)).not.toBe(type);
    const moved=deriveDoors([{...clone,interior:{enabled:true,type}}])[0];
    expect(moved.type).toBe(type);
    expect(moved.x-door.x).toBeCloseTo(10);
    expect(moved.z).toBeCloseTo(door.z);
  }
});

test("Aqua Paradise links the authored forecourt to a walkable visit and return", async () => {
  const { interiorRoom } = await import("../../shared/interiors.js");
  const { createVisit } = await import("../../shared/interior-service.js");
  const { isOnLandOrBridge } = await import("../../shared/island-math.js");
  const type = "tidalWaveMall", room = interiorRoom(type);
  const { buildingAnchors, colliders } = buildIslandStaticLayout({map});
  const entrances = buildingAnchors.filter(a => a.presetKey === room.exterior.presetKey);
  expect(entrances.length).toBeGreaterThan(0);
  for (const anchor of entrances) {
    const door = deriveDoors([anchor]).find(d => d.type === type);
    expect(door).toBeDefined();
    const object = map.objects.find(o => o.id === anchor.id);
    expect(deriveDoors([authoredBuildingAnchor(object)])).toContainEqual(door);
    for (let distance = -1; distance <= 1; distance += .25) {
      const x = door.x + Math.sin(door.exitHeading)*distance;
      const z = door.z + Math.cos(door.exitHeading)*distance;
      expect(isOnLandOrBridge(x,z,0,map)).toBe(true);
      expect(canPlayerMoveTo(x,z,colliders,[],undefined,undefined,{map,elevY:door.elevY})).toBe(true);
    }
  }
  const visit = createVisit(type,"preview");
  for (const {x,z} of [room.spawn,room.exit]) {
    expect(canPlayerMoveTo(x,z,visit.obstacles,[],undefined,undefined,{interior:true})).toBe(true);
  }
});

test("teardrop visitors can reach the bunk, galley and side exit",()=>{
  const type="trailer_teardrop";
  const anchor=authoredBuildingAnchor({id:"camper",source:"added",category:"building",
    assetType:"house:detailed_"+type,pos:[0,0,0],rotY:.7,scale:.95});
  const [door]=deriveDoors([anchor]);
  expect(door.type).toBe(type);
  const visit=createVisit(door.type,door.doorId);
  const {position,obstacles,cast}=visit;
  expect(canPlayerMoveTo(position.x,position.z,obstacles,[],undefined,undefined,{interior:true})).toBe(true);
  expect(interactionAt(type,cast,position)?.kind).toBe("exit");
  const sites=homeFurnitureSites(type);
  for(const action of ["sleep","cook","dishes","prep"]){
    const site=sites.find(s=>s.action.id===action);
    expect(site?.approach.some(p=>homeRoute(visit,position,p)?.length>0),action).toBe(true);
  }
});
