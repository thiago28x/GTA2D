import * as THREE from "three";
import {isImmutableNpcPaintMaterial} from "../npcs3d/textures.js";

// Draw exactly the original ordered atlas tile layout. The texture alone
// is immutable/shareable; each actor keeps its own mutable material.
export function createNpcAtlasTexture(tiles,width,height) {
  const canvas=document.createElement("canvas");
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d");
  for(const [mat,{x}] of tiles){
    if(mat.map)ctx.drawImage(mat.map.image,x,0);
    else{ctx.fillStyle=mat.color.getStyle();ctx.fillRect(x,0,1,1);}
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.minFilter=map.magFilter=THREE.NearestFilter;
  map.generateMipmaps=false;
  return map;
}
export function uncachedNpcAtlas(tiles,width,height) {
  const texture=createNpcAtlasTexture(tiles,width,height);
  let released=false;
  return {texture,release(){if(!released){released=true;texture.dispose();}}};
}
function atlasKey(tiles,width,height){
  let key=width+"x"+height+"/"+THREE.ColorManagement.enabled+":"+THREE.ColorManagement.workingColorSpace;
  for(const [mat,{x,w,h}] of tiles){
    if(!isImmutableNpcPaintMaterial(mat))return null;
    // Source identity/version/image reference/color validated by immutable
    // paint metadata. Include dimensions and tile order, never preset name.
    key+="|"+mat.id+":"+(mat.map?.id??"")+":"+(mat.map?.version??"")+":"+x+":"+w+":"+h;
  }
  return key;
}

// One cache per NPC renderer/context. Live texture leases are never evicted.
// Idle textures are bounded by LRU and released whenever the renderer clears.
export class NpcAtlasCache {
  constructor(maxIdle=24) {
    this.maxIdle=Math.max(0,Math.min(64,Math.floor(maxIdle)||0));
    this.entries=new Map();
    this.idle=new Map();
  }

  acquire(tiles,width,height) {
    const key=atlasKey(tiles,width,height);
    if(key===null)return uncachedNpcAtlas(tiles,width,height);
    let entry=this.entries.get(key);
    if(!entry){
      entry={refs:0,texture:createNpcAtlasTexture(tiles,width,height)};
      this.entries.set(key,entry);
    }
    this.idle.delete(key);
    entry.refs++;
    let released=false;
    return {texture:entry.texture,release:()=>{
      if(released)return;
      released=true;
      if(--entry.refs!==0)return;
      this.idle.set(key,entry);
      while(this.idle.size>this.maxIdle){
        const oldest=this.idle.keys().next().value;
        this._evict(oldest);
      }
    }};
  }

  _evict(key) {
    const entry=this.idle.get(key);
    if(!entry||entry.refs!==0)return;
    this.idle.delete(key);
    this.entries.delete(key);
    entry.texture.dispose();
  }

  clearIdle() {
    for(const key of this.idle.keys())this._evict(key);
  }
}
