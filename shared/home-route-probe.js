import {spatialCellKey} from "./spatial-cell-key.js";

// A guest occasionally searches hundreds of short edges across a floor
// divided by several rooms. Only inspect nearby furniture on those searches.
// The local buckets are rebuilt for each synchronous route search, never
// retained across edits or visits. The original exact collision test remains.
const cell=1.44;
const empty=Object.freeze([]);

export function homeRouteColliderQuery(obstacles,radius){
  if(!Array.isArray(obstacles) || obstacles.length<12 || !(radius>=0 && radius<=.5))return null;
  const buckets=new Map();
  for(const body of obstacles){
    if(!body || body.platform)return null;
    const {x,z,halfW,halfD,rotY}=body;
    let w=halfW,d=halfD;
    if(body.body){
      const box=body.body,u=box.halfW,v=box.halfD+Math.abs(box.offsetZ);
      if(!(box.halfD>=0 && u>=0))return null;
      const c=Math.abs(Math.cos(rotY)),s=Math.abs(Math.sin(rotY));
      w=c*u+s*v;d=s*u+c*v;
    }
    if(![x,z,w,d].every(Number.isFinite) || w<0 || d<0)return null;
    const padding=radius+1e-7;
    const i0=Math.floor((x-w-padding)/cell),i1=Math.floor((x+w+padding)/cell);
    const j0=Math.floor((z-d-padding)/cell),j1=Math.floor((z+d+padding)/cell);
    if(![i0,i1,j0,j1].every(Number.isSafeInteger) || (i1-i0+1)*(j1-j0+1)>128)return null;
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      const key=spatialCellKey(i,j);
      let entries=buckets.get(key);
      if(!entries)buckets.set(key,entries=[]);
      entries.push(body);
    }
  }
  return (x,z)=>buckets.get(spatialCellKey(Math.floor(x/cell),Math.floor(z/cell)))??empty;
}
