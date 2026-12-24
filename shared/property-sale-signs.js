import { resolveBuildingParkingSpot } from "./building-parking.js";
import { createCollectibleRoadGuard } from "./collectible-road-guard.js";
import { pointInParts, resolveMapGround } from "./ground-resolver.js";
import { onCustomLand } from "./island-math.js";
import { listProperties } from "./property-catalog.js";
import { canPlayerMoveTo } from "./player-physics.js";

const clearance = .48;

function inDriveway(x, z, drive) {
  if (!drive) return false;
  const dx=x-drive.x, dz=z-drive.z, s=Math.sin(drive.heading), c=Math.cos(drive.heading);
  const side=dx*c-dz*s, along=dx*s+dz*c;
  return Math.abs(side)<drive.width/2+clearance && along>-drive.length/2-clearance &&
    along<drive.length/2+3; // keep the outbound car lane clear, too
}

// Runtime-only decorations, resolved from the same addresses and clipped lots
// as the market. No sign is authored into the map or placed outside its lot.
export function propertySaleSignSites(map, colliders, properties=listProperties(map)) {
  if (map?.regionId!=="vice-key-1" || !properties.length) return [];
  const ground=resolveMapGround(map);
  if(!ground) return [];
  const lots=new Map(ground.owners.map(owner=>[owner.id,owner]));
  const entries=new Map(map.objects.filter(o=>o&&!o.deleted).map(o=>[o.id,o]));
  const road=createCollectibleRoadGuard(map);
  const covers=ground.patches.filter(p=>p.material!=="grass");
  const props=map.objects.filter(o=>!o?.deleted && o?.pos && ["prop","foliage","car","beach","fence"].includes(o.category));
  const sites=[];
  for(const p of properties) {
    if(p.storyOnly) continue;
    const owner=lots.get(p.placementId), entry=entries.get(p.placementId);
    if(!owner?.lot?.length || !entry) continue;
    const heading=entry.rotY??0, c=Math.cos(heading),s=Math.sin(heading);
    const [ox,,oz]=entry.pos, dx=p.x-ox,dz=p.z-oz;
    const doorX=dx*c-dz*s, doorZ=dx*s+dz*c;
    const drive=resolveBuildingParkingSpot(entry,{map,property:p});
    const valid=(x,z,lx,lz)=>{
      if (Math.abs(lx-doorX)<1.15 && lz>=doorZ-1) return false;
      if (Math.hypot(x-p.x,z-p.z)<2.8 || inDriveway(x,z,drive)) return false;
      if (!onCustomLand(x,z,.75,map.terrain) || road(x,z) || !pointInParts(x,z,owner.lot)) return false;
      if (!canPlayerMoveTo(x,z,colliders,[],clearance,0,{map})) return false;
      if (covers.some(patch=>pointInParts(x,z,patch.parts,clearance))) return false;
      return !props.some(o=>Math.hypot(x-o.pos[0],z-o.pos[2])<(o.category==="car"?2.6:.8)*Math.max(1,o.scale??1));
    };
    // Home-local +Z faces the street. Prefer left of the entrance, then
    // mirror/search the frontage when landscaping or a driveway occupies it.
    const forward=Math.max(doorZ+2.85,owner.halfD+.8);
    let chosen=null;
    for(const advance of [0,.65,1.3,1.95,2.6,-.65,-1.3,-1.95,3.25,3.9,4.55]) {
      for(const side of [-2.7,-3.5,-4.3,2.7,3.5,4.3,-1.65,1.65,-5.1,5.1,-5.9,5.9,-6.7,6.7]) {
        const lx=doorX+side,lz=forward+advance;
        if(lz<doorZ+.85) continue;
        const x=ox+lx*c+lz*s,z=oz-lx*s+lz*c;
        if(!valid(x,z,lx,lz)) continue;
        // Allow the board's full horizontal span to stay in the lot.
        if(![-clearance,clearance].every(d=>pointInParts(x+d*c,z-d*s,owner.lot)))continue;
        chosen={id:p.id,name:p.name,x,z,heading}; break;
      }
      if(chosen)break;
    }
    if(chosen) sites.push(chosen);
  }
  return sites;
}

export function availablePropertySignIds(status, regionId) {
  if(status?.purchaseEnabled!==true || !Array.isArray(status.properties))return new Set();
  return new Set(status.properties.filter(p=>p.regionId===regionId && !p.owned && !p.storyOnly &&
    typeof p.quoteVersion==="string" && p.quoteVersion && (!p.heatPrice || status.premiumEnabled===true)).map(p=>p.id));
}
