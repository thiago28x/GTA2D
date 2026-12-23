import * as THREE from "three";

const attrs=new WeakMap();
const MAX_RANGES=8;
const MIN_SAVED=.4;
const MERGE_VERTEX_GAP=16;

// Only editor-owned cap position/normal attributes opt in. Preserve an
// unrelated/custom onUpload callback by leaving that attribute unregistered.
function register(attribute){
  if(!attribute||attrs.has(attribute)||attribute.isInterleavedBufferAttribute||
    attribute.onUploadCallback!==THREE.BufferAttribute.prototype.onUploadCallback||
    typeof attribute.addUpdateRange!=="function")return;
  const state={expectedVersion:attribute.version,forceFull:attribute.version!==0};
  attrs.set(attribute,state);
  // Three r170 invokes this after complete bufferData on first allocation
  // /context restoration and after bufferSubData on updates. Thus clear
  // saved ranges only after the actual upload, including initial allocation.
  attribute.onUpload(function(){
    this.clearUpdateRanges();
    state.expectedVersion=this.version;state.forceFull=false;
  });
}

export function registerEditorTerrainUpload(geometry){
  register(geometry?.attributes?.position);register(geometry?.attributes?.normal);
}

// Sorted half-open scalar ranges are compacted without ever dropping a
// changed scalar. Keep the largest gaps when there are too many GL calls;
// sacrifice a few unchanged bytes to cap calls and favor a single full
// upload unless at least 40% bandwidth is avoided.
export function compactEditorUploadRanges(ranges,total,{maxRanges=MAX_RANGES,minSaved=MIN_SAVED}={}){
  const sorted=ranges.filter(r=>r.count>0).map(r=>({start:r.start,end:r.start+r.count}))
    .sort((a,b)=>a.start-b.start);
  const merged=[];
  for(const r of sorted){
    const previous=merged.at(-1);
    if(previous&&r.start<=previous.end)previous.end=Math.max(previous.end,r.end);
    else merged.push(r);
  }
  if(merged.length>maxRanges){
    const large=new Set(merged.slice(1).map((r,i)=>({i,gap:r.start-merged[i].end}))
      .sort((a,b)=>b.gap-a.gap||a.i-b.i).slice(0,maxRanges-1).map(e=>e.i));
    const compressed=[{...merged[0]}];
    for(let i=1;i<merged.length;i++){
      if(large.has(i-1))compressed.push({...merged[i]});
      else compressed.at(-1).end=merged[i].end;
    }
    merged.splice(0,merged.length,...compressed);
  }
  const result=merged.map(r=>({start:r.start,count:r.end-r.start}));
  const bytes=result.reduce((n,r)=>n+r.count,0);
  return bytes>total*(1-minSaved)?[{start:0,count:total}]:result;
}

function queue(attribute,runs,bounded){
  if(!attribute)return;
  const state=attrs.get(attribute);
  if(!state){attribute.needsUpdate=true;return;}
  const external=attribute.version!==state.expectedVersion;
  const total=attribute.array.length;
  const next=bounded&&!external&&!state.forceFull?runs.map(([a,b])=>({start:a*attribute.itemSize,count:(b-a+1)*attribute.itemSize})):
    [{start:0,count:total}];
  // Previous unrendered updates remain represented, even full -> partial.
  // Clear only to replace the pending list with an equal/superset coverage.
  const pending=compactEditorUploadRanges([...attribute.updateRanges,...next],total);
  attribute.clearUpdateRanges();
  for(const r of pending)attribute.addUpdateRange(r.start,r.count);
  attribute.needsUpdate=true;
  state.expectedVersion=attribute.version;
  state.forceFull=pending.length===1&&pending[0].start===0&&pending[0].count===total;
}

export function beginEditorTerrainUpload(geometry,bounds){
  const pos=geometry?.attributes?.position,norm=geometry?.attributes?.normal;
  if(!attrs.has(pos)&&!attrs.has(norm))return null;
  const bounded=Boolean(bounds),runs=[];
  return {
    mark(i){
      if(!bounded)return;
      const last=runs.at(-1);
      if(last&&i-last[1]<=MERGE_VERTEX_GAP)last[1]=i;
      else runs.push([i,i]);
    },
    finish(){
      queue(pos,runs,bounded);queue(norm,runs,bounded);
    },
  };
}
