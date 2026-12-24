import * as THREE from "three";

// Only deliberately opted-in clothed adult feminine presets use this geometry.
export function hasContouredBodice(config) {
  return config.bustShape === "contoured" && (config.body === "glam" || config.body === "woman") && config.topStyle !== "shirtless";
}
export function bodiceChestFraction(config) { return config.body === "woman" ? .6 : 1; }

// The approved round profile has its apex below center and stays inside the
// existing waist/shoulder bounds. A whole-torso rig uses the upper 60% only.
export function createContouredBodice(w,h,d,chestFraction=1) {
  const geometry = new THREE.BoxGeometry(w,h,d);
  // Only the front face needs detail. Keep five untouched faces as single
  // quads instead of subdividing the entire torso for every ambient NPC.
  const front = new THREE.PlaneGeometry(w,h,8,Math.round(24/chestFraction));
  front.translate(0,0,d*.5);
  const position=front.attributes.position;
  const topRow=1, peakRow=6.5, bottomRow=11;
  const widthDepth=[.87,.97,1,.76,0];
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const row=(.5-y/h)*12/chestFraction;
    if(row<=topRow+1e-5 || row>=bottomRow-1e-5)continue;
    const t=(row-peakRow)/(row<peakRow ? peakRow-topRow : bottomRow-peakRow);
    const arc=Math.sqrt(Math.max(0,1-t*t));
    const column=Math.min(4,Math.round(Math.abs(x/w)*8));
    position.setZ(i,z+d*.56*arc*widthDepth[column]);
  }
  const baseVertexCount=geometry.attributes.position.count;
  const baseIndices=geometry.index.array;
  const groups=geometry.groups.slice();
  for(const name of ["position","normal","uv"]){
    const base=geometry.attributes[name], extra=front.attributes[name];
    const array=new Float32Array(base.array.length+extra.array.length);
    array.set(base.array); array.set(extra.array,base.array.length);
    geometry.setAttribute(name,new THREE.BufferAttribute(array,base.itemSize));
  }
  const indices=[];
  geometry.clearGroups();
  for(const group of groups){
    const start=indices.length;
    if(group.materialIndex===4) for(const index of front.index.array) indices.push(index+baseVertexCount);
    else for(let i=group.start;i<group.start+group.count;i++) indices.push(baseIndices[i]);
    geometry.addGroup(start,indices.length-start,group.materialIndex);
  }
  geometry.setIndex(indices);
  front.dispose();
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
