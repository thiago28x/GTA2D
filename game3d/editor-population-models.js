import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { batchNpcBody } from "./static-batches.js";
import { isWildlife } from "../shared/population-authoring.js";
import { surfaceHeight } from "../shared/island-math.js";
import { WildlifeRenderer } from "./wildlife-renderer.js";

// Use the game's exact procedural NPCs and poses, but share the model rig,
// geometry and texture atlas per preset. Each batched body part is instanced
// across that preset's population, rather than constructing hundreds of rigs.
function createRig(presetId) {
  const built = buildNpc(presetId);
  const original = new Set();
  built.group.traverse(m=>{if(m.isMesh)original.add(m.geometry);});
  const release = batchNpcBody(built);
  const parts = [];
  built.group.traverse(m=>{if(m.isMesh)parts.push({source:m,mesh:null});});
  for(const {source} of parts)original.delete(source.geometry);
  for(const g of original)g.dispose();
  return {built, release, parts, capacity:0};
}

export class EditorPopulationModels {
  constructor(scene, redraw) {
    this.group = new THREE.Group();
    this.group.name = "Population models";
    this.group.visible = false;
    scene.add(this.group);
    this.redraw = redraw;
    this.rigs = new Map();
    this.actors = [];
    this.placement = new THREE.Object3D();
    this.matrix = new THREE.Matrix4();
    this.wildlife = new WildlifeRenderer(this.group, null, {
      onReady:()=>{
        // A paused editor has no animation loop to upload the first matrices.
        if(this.group.visible){this.wildlife.sync(this.actors);this.redraw();}
      },
    });
  }

  setMap(map){this.map=map;this.wildlife.map=map;}

  ensureCapacity(rig, count) {
    if(rig.capacity>=count)return;
    rig.capacity=Math.max(4,2**Math.ceil(Math.log2(count)));
    for(const part of rig.parts){
      if(part.mesh){part.mesh.removeFromParent();part.mesh.dispose();}
      const m=part.mesh=new THREE.InstancedMesh(part.source.geometry,part.source.material,rig.capacity);
      m.name="Population "+rig.built.config.id;
      m.count=0;m.visible=false;m.frustumCulled=true;m.castShadow=false;m.receiveShadow=true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
    }
  }

  sync(actors) {
    this.actors=actors;
    const byPreset=new Map();
    for(const npc of actors){
      if(isWildlife(npc.presetId)||npc.inVehicle)continue;
      if(!byPreset.has(npc.presetId))byPreset.set(npc.presetId,[]);
      byPreset.get(npc.presetId).push(npc);
    }
    for(const rig of this.rigs.values())for(const part of rig.parts)if(part.mesh){part.mesh.count=0;part.mesh.visible=false;}
    for(const [id, people] of byPreset){
      let rig=this.rigs.get(id);
      if(!rig){rig=createRig(id);this.rigs.set(id,rig);}
      this.ensureCapacity(rig,people.length);
      const {built,parts}=rig;
      for(const npc of people){
        const t=this.placement;
        t.position.set(npc.x,surfaceHeight(npc.x,npc.z,this.map)+.04,npc.z);
        t.rotation.set(0,npc.heading,0);t.updateMatrix();
        built.setPose(npc.dead?"downed":npc.pose||"idle",npc.animPhase||0);
        built.group.updateMatrixWorld(true);
        for(const {source,mesh} of parts){
          if(!source.visible)continue;
          this.matrix.multiplyMatrices(t.matrix,source.matrixWorld);
          mesh.setMatrixAt(mesh.count++,this.matrix);
        }
      }
      for(const {mesh} of parts){
        mesh.visible=mesh.count>0;
        if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();}
      }
    }
    this.wildlife.sync(actors);
  }

  hide(){
    this.group.visible=false;
    this.actors=[];
    this.wildlife.clear();
    // Keep the bounded preset rigs for reopening the tool, with no draws.
    for(const rig of this.rigs.values())for(const {mesh} of rig.parts)if(mesh){mesh.count=0;mesh.visible=false;}
  }

  dispose(){
    this.hide();
    for(const rig of this.rigs.values()){
      for(const {mesh} of rig.parts)if(mesh){mesh.removeFromParent();mesh.dispose();}
      rig.release();rig.built.dispose();
    }
    this.rigs.clear();this.wildlife.dispose();this.group.removeFromParent();
  }
}
