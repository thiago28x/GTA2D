// Count submitted triangles, not every mesh nested under an invisible model.
// This is independent of Three imports and covers draw ranges, material groups
// and instanced copies as the renderer does.
function rangeCount(start,count,total,from,to){
  const a=Math.max(from,Number.isFinite(start)?Math.max(0,start):0);
  const end=Number.isFinite(count)?(Number.isFinite(start)?start:0)+Math.max(0,count):total;
  return Math.max(0,Math.min(to,total,end)-a);
}
export function visibleStudioTriangles(root){
  let triangles=0;
  function visit(node){
    if(!node||node.visible===false)return;
    if(node.isMesh&&node.geometry){
      const geo=node.geometry,total=geo.index?.count??geo.attributes?.position?.count??0;
      const from=Math.max(0,geo.drawRange?.start??0);
      const to=Math.min(total,Number.isFinite(geo.drawRange?.count)?from+Math.max(0,geo.drawRange.count):total);
      const copies=node.isInstancedMesh?Math.max(0,node.count??0):1;
      if(Array.isArray(node.material)){
        for(const g of geo.groups??[]){
          const mat=node.material[g.materialIndex??0];
          if(mat&&mat.visible!==false)triangles+=Math.floor(rangeCount(g.start,g.count,total,from,to)/3)*copies;
        }
      }else if(node.material&&node.material.visible!==false)triangles+=Math.floor(Math.max(0,to-from)/3)*copies;
    }
    for(const child of node.children??[])visit(child);
  }
  visit(root);return triangles;
}
export function sameStudioValues(a,b){
  if(!a||a.length!==b.length)return false;
  for(let i=0;i<b.length;i++)if(a[i]!==b[i])return false;
  return true;
}
export function studioTriangleStamp(entry,group,lightRevision,active){
  const stamp=[group,entry.polyRevision??0,lightRevision];
  if(active){
    for(const door of entry.doors??[])stamp.push(door.group?.visible,door.group?.parent,door.doorway?.visible,door.damageStatus);
    const damage=entry.deformation?.getState?.();
    stamp.push(damage?.hoodStatus,damage?.looseDoors,damage?.detachedDoors);
  }
  return stamp;
}
