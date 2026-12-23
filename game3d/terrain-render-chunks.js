import * as THREE from "three";

const DEFAULT_CELL_METERS = 96;
const MIN_TRIANGLES = 30000;
const MAX_CELLS = 512;

// A cap is already a single opaque, indexed mesh. This is only an index
// permutation and a change in draw ranges/bounds, not a terrain simplifier.
// Every cell shares the original vertex attributes and one replacement index
// BufferAttribute. Three uploads those same attribute objects once.
export function buildGameplayTerrainChunks(mesh, {
  cellMeters = DEFAULT_CELL_METERS, minTriangles = MIN_TRIANGLES,
} = {}) {
  const geometry=mesh?.geometry, material=mesh?.material;
  const position=geometry?.attributes.position, source=geometry?.index;
  if (!mesh?.isMesh || !mesh.visible || mesh.isInstancedMesh || mesh.children.length || !mesh.frustumCulled ||
      mesh.renderOrder!==0 || mesh.customDepthMaterial || mesh.customDistanceMaterial || mesh.morphTargetInfluences ||
      !material?.isMeshLambertMaterial || material.transparent || material.opacity!==1 ||
      !material.depthWrite || !material.depthTest || material.alphaTest || material.alphaHash ||
      !position || position.itemSize!==3 || !source || source.count%3 || geometry.groups.length ||
      geometry.drawRange.start!==0 || geometry.drawRange.count<source.count ||
      source.count/3<minTriangles || !(cellMeters>0)) return null;
  const cells=new Map();
  // All coordinates use cap-local X/Z. Each indexed triangle is assigned
  // whole by centroid; the bound uses the actual vertices, including any
  // corners outside the chosen cell, guaranteeing conservative culling.
  function key(a,b,c) {
    return Math.floor((position.getX(a)+position.getX(b)+position.getX(c))/(3*cellMeters))+
      ","+Math.floor((position.getZ(a)+position.getZ(b)+position.getZ(c))/(3*cellMeters));
  }
  const point=new THREE.Vector3();
  for(let i=0;i<source.count;i+=3){
    const a=source.getX(i),b=source.getX(i+1),c=source.getX(i+2);
    if(![a,b,c].every(v=>Number.isInteger(v)&&v>=0&&v<position.count))return null;
    const id=key(a,b,c);
    if(id.includes("NaN")||id.includes("Infinity"))return null;
    let cell=cells.get(id);
    if(!cell){
      if(cells.size>=MAX_CELLS)return null;
      cells.set(id,cell={count:0,bounds:new THREE.Box3(),start:0,cursor:0});
    }
    cell.count+=3;
    cell.bounds.expandByPoint(point.fromBufferAttribute(position,a));
    cell.bounds.expandByPoint(point.fromBufferAttribute(position,b));
    cell.bounds.expandByPoint(point.fromBufferAttribute(position,c));
  }
  if(cells.size<2)return null;
  for(const {bounds} of cells.values()){
    if(![...bounds.min,...bounds.max].every(Number.isFinite))return null;
  }
  let offset=0;
  for(const cell of cells.values()){
    cell.start=cell.cursor=offset;
    offset+=cell.count;
  }
  const ordered=new source.array.constructor(source.count);
  for(let i=0;i<source.count;i+=3){
    const a=source.getX(i),b=source.getX(i+1),c=source.getX(i+2);
    const cell=cells.get(key(a,b,c));
    ordered[cell.cursor++]=a;ordered[cell.cursor++]=b;ordered[cell.cursor++]=c;
  }
  const sharedIndex=new THREE.BufferAttribute(ordered,1);
  sharedIndex.setUsage(source.usage);
  // Keep the original cap as a one-draw overview fallback with exactly the
  // same one index buffer. No extra full-sized GPU index allocation.
  geometry.setIndex(sharedIndex);
  const group=new THREE.Group();
  group.name="Gameplay terrain chunks";
  group.position.copy(mesh.position);
  group.quaternion.copy(mesh.quaternion);
  group.scale.copy(mesh.scale);
  group.matrix.copy(mesh.matrix);
  group.matrixAutoUpdate=mesh.matrixAutoUpdate;
  group.visible=mesh.visible;
  for(const [id,cell] of cells){
    const geo=new THREE.BufferGeometry();
    for(const [name,attr] of Object.entries(geometry.attributes))geo.setAttribute(name,attr);
    geo.setIndex(sharedIndex);
    geo.setDrawRange(cell.start,cell.count);
    geo.boundingBox=cell.bounds;
    geo.boundingSphere=cell.bounds.getBoundingSphere(new THREE.Sphere());
    // Tiny safety padding for float bounds at exact frustum tangencies.
    geo.boundingSphere.radius+=1e-6;
    const chunk=new THREE.Mesh(geo,material);
    chunk.name="Terrain cell "+id;
    chunk.userData.terrainChunk=true;
    chunk.castShadow=mesh.castShadow;
    chunk.receiveShadow=mesh.receiveShadow;
    chunk.layers.mask=mesh.layers.mask;
    chunk.frustumCulled=true;
    chunk.matrixAutoUpdate=false;
    group.add(chunk);
  }
  mesh.visible=false;
  return group;
}
