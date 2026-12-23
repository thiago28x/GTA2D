import * as THREE from "three";
import {hasTerrainGrade,landHeight} from "../shared/island-math.js";
import {ZONE_BY_ID} from "../shared/island-zones.js";

export function zoneLabelAnchors(zones) {
  const cell = zones.cell || 8;
  const pending = new Map(Object.entries({...zones.cells, ...zones.protected}));
  const anchors = [];
  for (const [key, id] of pending) {
    pending.delete(key);
    const spec = ZONE_BY_ID[id];
    if (!spec) continue;
    // Cardinal neighbors form a single district; touching corners do not.
    const region = [key.split(",").map(Number)];
    let sumX = 0, sumZ = 0;
    for (let i = 0; i < region.length; i++) {
      const [x, z] = region[i];
      sumX += x; sumZ += z;
      for (const [nx, nz] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) {
        const next = nx + "," + nz;
        if (pending.get(next) !== id) continue;
        pending.delete(next);
        region.push([nx, nz]);
      }
    }
    const centerX = sumX / region.length, centerZ = sumZ / region.length;
    let best = region[0], distance = Infinity;
    for (const point of region) {
      const d = (point[0] - centerX) ** 2 + (point[1] - centerZ) ** 2;
      if (d < distance) { best = point; distance = d; }
    }
    // A centroid can sit outside a concave district; anchor on a real cell.
    anchors.push({ x: (best[0] + .5) * cell, z: (best[1] + .5) * cell, spec });
  }
  return anchors;
}


// Zone rendering is a transient editor overlay, not authored map geometry.
// Retire old resources immediately and don't create hidden meshes at all.
// Inside one synchronous build, every repeated cell-grid corner has exactly
// the same height. Emit the old vertex/index order, reusing only its sample.
export function rebuildZoneMeshes(group,zones,terrain,{visible=true,heightAt=landHeight}={}) {
  while(group.children.length){
    const child=group.children[0];
    child.geometry.dispose();child.material.dispose();group.remove(child);
  }
  group.visible=visible;
  if(!visible)return;
  const cell=zones.cell||8,byZone=new Map(),map={terrain};
  for(const [key,id] of Object.entries({...zones.cells,...zones.protected})){
    if(!ZONE_BY_ID[id])continue;
    if(!byZone.has(id))byZone.set(id,[]);
    byZone.get(id).push(key);
  }
  const steps=hasTerrainGrade(terrain)?Math.ceil(cell/2.4):1;
  const stride=steps+1;
  // Scratch storage across cells; each cell is sampled afresh, so terrain
  // brush edits and different islands can never reuse old height samples.
  const xs=new Float64Array(stride),zs=new Float64Array(stride),ys=new Float64Array(stride*stride);
  for(const [id,keys] of byZone){
    const spec=ZONE_BY_ID[id],pos=[],indices=[];
    for(const key of keys){
      const [cx,cz]=key.split(",").map(Number);
      const margin=spec.mode==="reserved"?.22:.025;
      const x0=cx*cell+margin,z0=cz*cell+margin,x1=(cx+1)*cell-margin,z1=(cz+1)*cell-margin;
      for(let i=0;i<stride;i++){
        xs[i]=x0+(x1-x0)*i/steps;
        zs[i]=z0+(z1-z0)*i/steps;
      }
      for(let l=0;l<stride;l++)for(let m=0;m<stride;m++)ys[l*stride+m]=heightAt(xs[l],zs[m],map)+.165;
      for(let l=0;l<steps;l++)for(let m=0;m<steps;m++){
        const x=xs[l],X=xs[l+1],z=zs[m],Z=zs[m+1];
        const a=l*stride+m,b=(l+1)*stride+m,base=pos.length/3;
        pos.push(x,ys[a],z,x,ys[a+1],Z,X,ys[b],z,X,ys[b+1],Z);
        indices.push(base,base+1,base+2,base+2,base+1,base+3);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));geo.setIndex(indices);
    const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:spec.color,transparent:true,
      opacity:spec.mode==="reserved"?.27:.47,depthWrite:false}));
    mesh.renderOrder=900;group.add(mesh);
  }
}

// Dirty buckets limit preview reconstruction to the cells actually painted.
// Zone ownership/protection still comes from the same immutable read of the
// authored cells; this class only manages temporary scene resources.
const TILE_CELLS = 12;
const tileId = (key) => {
  const [x, z] = key.split(",").map(Number);
  return Math.floor(x / TILE_CELLS) + "," + Math.floor(z / TILE_CELLS);
};

export class EditorZoneOverlay {
  constructor(root, heightAt = landHeight) {
    this.root = root;
    this.heightAt = heightAt;
    this.tiles = new Map();
    this.zones = this.terrain = null;
  }

  clear() {
    for (const tile of this.tiles.values()) {
      rebuildZoneMeshes(tile.group, null, null, { visible: false });
      tile.group.removeFromParent();
    }
    this.tiles.clear();
    this.zones = this.terrain = null;
    this.root.visible = false;
  }

  #add(tile) {
    const group = new THREE.Group();
    group.name = "Zone overlay tile";
    this.root.add(group);
    const entry = { group, cells: Object.create(null), count: 0 };
    this.tiles.set(tile, entry);
    return entry;
  }

  #paint(entry) {
    rebuildZoneMeshes(entry.group, { cell: this.zones.cell, cells: entry.cells }, this.terrain, { heightAt: this.heightAt });
  }

  rebuild(zones, terrain, visible = true) {
    this.clear();
    if (!visible) return;
    this.zones = zones;
    this.terrain = terrain;
    this.root.visible = true;
    for (const [key, id] of Object.entries({ ...zones.cells, ...zones.protected })) {
      if (!Object.hasOwn(ZONE_BY_ID, id)) continue;
      const tile = tileId(key);
      const entry = this.tiles.get(tile) ?? this.#add(tile);
      entry.cells[key] = id;
      entry.count++;
    }
    for (const entry of this.tiles.values()) this.#paint(entry);
  }

  update(zones, terrain, keys, visible = true) {
    if (!visible || zones !== this.zones || terrain !== this.terrain || !this.root.visible) {
      if (visible || this.tiles.size) this.rebuild(zones, terrain, visible);
      return;
    }
    const dirty = new Set();
    for (const key of keys) {
      const tile = tileId(key);
      const existing = this.tiles.get(tile);
      const id = zones.protected?.[key] ?? zones.cells?.[key];
      if (!Object.hasOwn(ZONE_BY_ID, id)) {
        if (!existing || !Object.hasOwn(existing.cells, key)) continue;
        delete existing.cells[key];
        existing.count--;
      } else {
        const entry = existing ?? this.#add(tile);
        const prev = entry.cells[key];
        if (prev === id) continue;
        entry.cells[key] = id;
        if (prev === undefined) entry.count++;
      }
      dirty.add(tile);
    }
    for (const tile of dirty) {
      const entry = this.tiles.get(tile);
      if (entry.count) this.#paint(entry);
      else {
        rebuildZoneMeshes(entry.group, null, null, { visible: false });
        entry.group.removeFromParent();
        this.tiles.delete(tile);
      }
    }
  }
}
