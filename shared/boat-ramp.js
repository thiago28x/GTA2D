export const BOAT_RAMP_ASSET = "prop:boat-launch-ramp";
export const BOAT_RAMP = Object.freeze({ halfWidth: 2.62, start: -2.7, crest: .86, end: 6.7, top: .084, bottom: -1.48 });
export const BOAT_RAMP_WATERLINE = -.72;
const rampCache = new WeakMap();

export function boatRampLocalHeight(z) {
  const { crest,end,top,bottom } = BOAT_RAMP;
  return top + (bottom-top) * Math.max(0,Math.min(1,(z-crest)/(end-crest)));
}

export function boatRampAt(map, x, z, margin = 0) {
  const objects = map?.objects;
  if (!objects) return null;
  let ramps = rampCache.get(objects);
  if (!ramps || ramps.count !== objects.length) {
    ramps = { count: objects.length, entries: objects.filter(o => !o.deleted && o.assetType === BOAT_RAMP_ASSET) };
    rampCache.set(objects,ramps);
  }
  for (const entry of ramps.entries) {
    if (entry.deleted || !entry.pos) continue;
    const [cx,cy,cz] = entry.pos;
    const dx=x-cx,dz=z-cz,s=Math.sin(entry.rotY),c=Math.cos(entry.rotY), scale=entry.scale || 1;
    const across=(dx*c-dz*s)/scale, along=(dx*s+dz*c)/scale;
    if (Math.abs(across) > BOAT_RAMP.halfWidth-Math.min(margin*.21,.45)/scale ||
        along < BOAT_RAMP.start || along > BOAT_RAMP.end) continue;
    return { x:cx,z:cz,y:cy+boatRampLocalHeight(along)*scale };
  }
  return null;
}
