import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { createNameTag } from "./nametag.js";
export function createCollectionCollectorView(parent,ground){
  const group=new THREE.Group();group.name="Beach shell collectors";parent.add(group);
  let entries=[];
  function clear(){for(const e of entries){e.tag.userData.dispose?.();e.tag.removeFromParent();e.built.group.removeFromParent();e.built.dispose();}entries=[];}
  function sync(sites){clear();for(const site of sites??[]){
    const built=buildNpc(site.presetId);built.group.position.set(site.x,ground(site.x,site.z)??0,site.z);built.group.rotation.y=site.heading??0;
    const tag=createNameTag(`${site.actorName} · Shell collector`,{y:1.9,color:"#f4d9a2",maxDist:15});built.group.add(tag);group.add(built.group);entries.push({site,built,tag});
  }}
  function update(player,visible){group.visible=visible;for(const {site,built} of entries){built.group.visible=visible&&Math.hypot(player.x-site.x,player.z-site.z)<45;}}
  function dispose(){clear();group.removeFromParent();}
  return {sync,update,dispose};
}
