import { expect, test } from "bun:test";
import rawMap from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import { HOME_INTERIOR_PLANS } from "../../shared/home-interior-plans.js";
import { canLinkInteriorType, deriveDoors, interiorTypeForAnchor, isHomeInterior } from "../../shared/interiors.js";
import { authoredBuildingAnchor, buildIslandStaticLayout } from "../../shared/island-layout.js";
import { normalizeIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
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
  for (const type of [...Object.keys(HOME_INTERIOR_PLANS),"jake_blue_stilt","travis_motorhome_70s","trailer_gulfstream","gatorGals"]) {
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
