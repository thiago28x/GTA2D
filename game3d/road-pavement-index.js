// Road markings, intersections and verge cuts use a deliberately broad
// axis-aligned candidate test in the original sampled-pavement order. Keep
// that exact predicate; only reduce the number of segments examined.
const CELL=16;
const PAD=1e-6;
const MAX_COORD=1e6;
const key=(x,z)=>x+","+z;
const valid=v=>Number.isFinite(v)&&Math.abs(v)<=MAX_COORD;

export function createPavementLookup(pavement,maxWidth,{indexed=true}={}){
  const filter=(segments,x,z,width,road,neighbor)=>segments.filter(s=>s.road!==road&&s.road!==neighbor&&
    Math.abs(x-s.x)<s.range+width&&Math.abs(z-s.z)<s.range+width);
  const linear=(x,z,width,road,neighbor)=>filter(pavement,x,z,width,road,neighbor);
  if(!indexed||!valid(maxWidth)||maxWidth<0)return linear;
  const cells=new Map();
  let assignments=0;
  for(const s of pavement){
    if(!valid(s.x)||!valid(s.z)||!valid(s.range)||s.range<0)return linear;
    const pad=s.range+maxWidth+PAD;
    const x0=Math.floor((s.x-pad)/CELL),x1=Math.floor((s.x+pad)/CELL);
    const z0=Math.floor((s.z-pad)/CELL),z1=Math.floor((s.z+pad)/CELL);
    const count=(x1-x0+1)*(z1-z0+1);
    if(count>4096||(assignments+=count)>1e6)return linear;
    // Each bucket receives entries in their original array order.
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const k=key(x,z);
      let bucket=cells.get(k);if(!bucket)cells.set(k,bucket=[]);
      bucket.push(s);
    }
  }
  return (x,z,width,road,neighbor)=>{
    if(!valid(x)||!valid(z)||!valid(width)||width<0||width>maxWidth)return linear(x,z,width,road,neighbor);
    return filter(cells.get(key(Math.floor(x/CELL),Math.floor(z/CELL)))??[],x,z,width,road,neighbor);
  };
}
