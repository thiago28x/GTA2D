// Resolve a warning's blocker to the same first matching authored object as
// the old linear scan. For many warnings, build one tiny spatial index.
const EPS=.01,CELL=.1;
const valid=o=>!o.deleted&&o.name&&Number.isFinite(o.pos?.[0])&&Number.isFinite(o.pos?.[2]);
const matches=(o,b)=>valid(o)&&Math.abs(o.pos[0]-b.x)<EPS&&Math.abs(o.pos[2]-b.z)<EPS;
const cell=n=>Math.floor(n/CELL);
export function flowBlockerLookup(objects=[],lookups=0){
  if(lookups<128||objects.length<128)return blocker=>blocker&&objects.find(o=>matches(o,blocker));
  const buckets=new Map();
  for(let i=0;i<objects.length;i++){
    const o=objects[i];if(!valid(o))continue;
    const x=cell(o.pos[0]),z=cell(o.pos[2]);
    let row=buckets.get(x);
    if(!row){row=new Map();buckets.set(x,row);}
    const bucket=row.get(z);
    if(bucket)bucket.push({object:o,index:i});else row.set(z,[{object:o,index:i}]);
  }
  return blocker=>{
    if(!blocker||!Number.isFinite(blocker.x)||!Number.isFinite(blocker.z))return undefined;
    let best;
    // The slightly expanded bin range is only a conservative broad phase;
    // the original strict 0.01m test selects the final match.
    const minX=cell(blocker.x-EPS-1e-9),maxX=cell(blocker.x+EPS+1e-9);
    const minZ=cell(blocker.z-EPS-1e-9),maxZ=cell(blocker.z+EPS+1e-9);
    for(let x=minX;x<=maxX;x++){
      const row=buckets.get(x);if(!row)continue;
      for(let z=minZ;z<=maxZ;z++){
        const bucket=row.get(z);if(!bucket)continue;
        for(const candidate of bucket)if((!best||candidate.index<best.index)&&matches(candidate.object,blocker))best=candidate;
      }
    }
    return best?.object;
  };
}
