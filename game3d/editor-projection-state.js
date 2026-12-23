// Exact projection input cache. No rounded world coordinates: any change in
// camera or viewport invalidates projected labels, and a moved record updates
// even while the camera is stationary.
export function sameProjectionValues(a,b){
  if(!a||a.length!==b.length)return false;
  for(let i=0;i<b.length;i++)if(a[i]!==b[i])return false;
  return true;
}
export function createEditorProjectionFrame(){
  let matrix=null,projection=null,width,height,epoch=0;
  return {
    update(camera,w,h){
      const m=camera.matrixWorldInverse.elements,p=camera.projectionMatrix.elements;
      if(width!==w||height!==h||!sameProjectionValues(matrix,m)||!sameProjectionValues(projection,p)){
        width=w;height=h;matrix=Array.from(m);projection=Array.from(p);epoch++;
      }
      return epoch;
    }
  };
}
export function positionProjectionChanged(memo,epoch,x,y,z){
  if(memo.epoch===epoch&&memo.x===x&&memo.y===y&&memo.z===z)return false;
  Object.assign(memo,{epoch,x,y,z});return true;
}
export function cachedGroundHeight(memo,map,x,z,heightAt){
  if(memo.map!==map||memo.x!==x||memo.z!==z){
    memo.map=map;memo.x=x;memo.z=z;memo.height=heightAt(x,z,map);
  }
  return memo.height;
}
