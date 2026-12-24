import { expect, test } from "bun:test";
import raw from "../../data/island-maps/vice-key-1.json" with {type:"json"};
import { normalizeIslandMap } from "../../shared/island-map-schema.js";
import { buildIslandStaticLayout } from "../../shared/island-layout.js";
import { roadFurnitureColliders } from "../../shared/road-furniture.js";
import { resolveMapGround, pointInParts } from "../../shared/ground-resolver.js";
import { createCollectibleRoadGuard } from "../../shared/collectible-road-guard.js";
import { listProperties } from "../../shared/property-catalog.js";
import { propertySaleSignSites, availablePropertySignIds } from "../../shared/property-sale-signs.js";
import { canPlayerMoveTo } from "../../shared/player-physics.js";

const region="vice-key-1", map=normalizeIslandMap(raw,region);
const properties=listProperties(map);
test("one street-facing, walkable sale sign within each listed Vice Key home's lawn",()=>{
  const colliders=buildIslandStaticLayout({map}).colliders.concat(roadFurnitureColliders(map));
  const sites=propertySaleSignSites(map,colliders);
  expect(sites.map(s=>s.id)).toEqual(properties.filter(p=>!p.storyOnly).map(p=>p.id));
  const guard=createCollectibleRoadGuard(map);
  const ground=resolveMapGround(map);
  for(const sign of sites) {
    const p=properties.find(p=>p.id===sign.id);
    const entry=map.objects.find(o=>o.id===p.placementId);
    expect(sign.heading).toBe(entry.rotY??0);
    expect((sign.x-p.x)*Math.sin(sign.heading)+(sign.z-p.z)*Math.cos(sign.heading)).toBeGreaterThan(.8);
    expect(pointInParts(sign.x,sign.z,ground.owners.find(o=>o.id===p.placementId).lot)).toBe(true);
    expect(guard(sign.x,sign.z)).toBe(false);
    expect(canPlayerMoveTo(sign.x,sign.z,colliders,[],.48,0,{map})).toBe(true);
    expect(ground.patches.some(p=>p.material!=="grass"&&pointInParts(sign.x,sign.z,p.parts,.48))).toBe(false);
  }
  expect(propertySaleSignSites({...map,regionId:"mangrove-bay-2"},[])).toEqual([]);
});

test("market status allows only the listed unowned, purchasable addresses",()=>{
  const rows=properties.map(p=>({...p,quoteVersion:"test",owned:p.placementId==="vk-lot-78"}));
  const status={purchaseEnabled:true,premiumEnabled:true,properties:rows};
  const ids=options=>[...availablePropertySignIds({...status,...options},region)];
  expect(ids()).toEqual(rows.filter(p=>!p.storyOnly&&!p.owned).map(p=>p.id));
  expect(ids({premiumEnabled:false})).toEqual(rows.filter(p=>!p.storyOnly&&!p.owned&&!p.heatPrice).map(p=>p.id));
  expect(ids({purchaseEnabled:false})).toEqual([]);
  expect(ids({properties:rows.map(p=>({...p,quoteVersion:""}))})).toEqual([]);
  expect([...availablePropertySignIds(status,"mangrove-bay-2")]).toEqual([]);
});
