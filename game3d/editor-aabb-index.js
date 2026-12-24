// Editor stroke-local broad phase. Original item ordinals are preserved
// across multiple buckets. Degenerate/invalid/huge bounds conservatively
// fall back to the original list, never reject a potential narrow-phase hit.
const CELL=16,MAX_CELLS=4096,MAX_ASSIGNMENTS=1e6;
function cellsFor({minX,maxX,minZ,maxZ}){
  if(![minX,maxX,minZ,maxZ].every(Number.isFinite)||minX>maxX||minZ>maxZ)return null;
  const range=[Math.floor(minX/CELL),Math.floor(maxX/CELL),Math.floor(minZ/CELL),Math.floor(maxZ/CELL)];
  if(!range.every(Number.isSafeInteger)||(range[1]-range[0]+1)*(range[3]-range[2]+1)>MAX_CELLS)return null;
  return range;
}
export class EditorAabbIndex{
  constructor(){this.items=[];this.cells=new Map();this.usable=true;this.assignments=0;}
  add(item,bounds=item){
    const index=this.items.length;this.items.push(item);
    if(!this.usable)return;
    const range=cellsFor(bounds);
    if(!range||this.assignments+(range[1]-range[0]+1)*(range[3]-range[2]+1)>MAX_ASSIGNMENTS){
      this.usable=false;this.cells.clear();return;
    }
    const [x0,x1,z0,z1]=range;
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const key=x+","+z;let cell=this.cells.get(key);
      if(!cell)this.cells.set(key,cell=[]);
      cell.push(index);this.assignments++;
    }
  }
  candidates(bounds){
    const range=this.usable?cellsFor(bounds):null;
    if(!range||this.items.length<32)return this.items;
    const [x0,x1,z0,z1]=range,indices=new Set();
    if((x1-x0+1)*(z1-z0+1)>Math.max(64,this.cells.size/4))return this.items;
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const cell=this.cells.get(x+","+z);
      if(cell)for(const i of cell)indices.add(i);
    }
    return [...indices].sort((a,b)=>a-b).map(i=>this.items[i]);
  }
}
