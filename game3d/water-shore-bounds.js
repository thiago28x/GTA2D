// The largest shore-distance threshold in the water material is 95m.
// Animated shore noise can subtract at most .7m. All remaining shore terms
// saturate earlier (foam, seawall AO, wetland tints and motion preview).
// Add deliberate margin for Float32 uniform/edge rounding.
export const SATURATED_SHORE_DISTANCE = 96;
const PAD = SATURATED_SHORE_DISTANCE + .1;

export function saturatedShoreBounds(edgeData, count) {
  if (!Number.isInteger(count) || count < 3 || count*4 > edgeData.length) return null;
  let minX=Infinity, minZ=Infinity, maxX=-Infinity, maxZ=-Infinity;
  for(let i=0;i<count*4;i+=2) {
    const x=edgeData[i], z=edgeData[i+1];
    if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>1e6||Math.abs(z)>1e6) return null;
    minX=Math.min(minX,x); minZ=Math.min(minZ,z);
    maxX=Math.max(maxX,x); maxZ=Math.max(maxZ,z);
  }
  return [minX-PAD,minZ-PAD,maxX+PAD,maxZ+PAD];
}

export function outsideSaturatedShoreBounds(bounds,x,z) {
  return Boolean(bounds && (x<bounds[0] || z<bounds[1] || x>bounds[2] || z>bounds[3]));
}
