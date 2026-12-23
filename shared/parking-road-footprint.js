import { closestPointOnSegment2D } from "./road-network.js";

/** Returns false when an oriented car footprint overlaps a sampled road surface. */
export function isVehicleFootprintClearOfRoads(x, z, heading, halfLength, halfWidth, sampledRoads, clearance = 0.15) {
  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);

  for (const road of sampledRoads || []) {
    const roadHalfWidth = road.width * 0.5 + clearance;
    const samples = road.samples;
    for (let i = 0; i < samples.length - 1; i++) {
      const [ax, az] = samples[i];
      const [bx, bz] = samples[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1e-5) continue;
      const tx = dx / len;
      const tz = dz / len;
      const nx = -tz;
      const nz = tx;
      const halfAlong = Math.abs(forwardX * tx + forwardZ * tz) * halfLength +
        Math.abs(rightX * tx + rightZ * tz) * halfWidth;
      const halfAcross = Math.abs(forwardX * nx + forwardZ * nz) * halfLength +
        Math.abs(rightX * nx + rightZ * nz) * halfWidth;
      const along = (x - ax) * tx + (z - az) * tz;
      const across = Math.abs((x - ax) * nx + (z - az) * nz);
      if (
        along >= -halfAlong && along <= len + halfAlong &&
        across <= roadHalfWidth + halfAcross
      ) return false;

      // Account for the rounded ends of an individual sampled segment.
      const closest = closestPointOnSegment2D(x, z, ax, az, bx, bz);
      if (closest.dist <= roadHalfWidth && closest.t >= 0 && closest.t <= 1) return false;
    }
  }
  return true;
}


/** Build-local broad phase for the immutable sampled roads used by one layout.
 * Keep the public standalone footprint checker unchanged for editor drag callers.
 */
export function createParkingRoadQuery(sampledRoads) {
  const linear = (x,z,heading,halfLength,halfWidth,clearance=.15) =>
    isVehicleFootprintClearOfRoads(x,z,heading,halfLength,halfWidth,sampledRoads,clearance);
  if ((sampledRoads || []).reduce((n,road)=>n+road.samples.length-1,0)<500) return linear;
  const bounds = [];
  for (const road of sampledRoads || []) {
    const width = road.width;
    if (!Number.isFinite(width) || width < 0 || width > 1e5) return linear;
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    for(const [x,z] of road.samples) {
      if (![x,z].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e7)) return linear;
      x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
    }
    const pad=width*.5 + 1e-6;
    bounds.push({road,x0:x0-pad,x1:x1+pad,z0:z0-pad,z1:z1+pad});
  }
  return (x,z,heading,halfLength,halfWidth,clearance=.15)=>{
    if (![x,z,heading,halfLength,halfWidth,clearance].every(Number.isFinite) ||
        halfLength<0 || halfWidth<0 || Math.abs(x)>1e7 || Math.abs(z)>1e7 ||
        halfLength>1e5 || halfWidth>1e5 || Math.abs(clearance)>1e5)
      return linear(x,z,heading,halfLength,halfWidth,clearance);
    // Segment tangent/normal expansion is conservatively bounded by sqrt(2)
    // times the car half-diagonal plus positive clearance and road half-width.
    const r=Math.SQRT2*Math.hypot(halfLength,halfWidth)+Math.max(0,clearance)+1e-6;
    const roads=[];
    for(const b of bounds) if(x>=b.x0-r && x<=b.x1+r && z>=b.z0-r && z<=b.z1+r) roads.push(b.road);
    return isVehicleFootprintClearOfRoads(x,z,heading,halfLength,halfWidth,roads,clearance);
  };
}
