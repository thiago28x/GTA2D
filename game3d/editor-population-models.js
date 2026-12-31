import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { batchNpcBody } from "./static-batches.js";
import { isWildlife } from "../shared/population-authoring.js";
import { surfaceHeight } from "../shared/island-math.js";
import { ambientBenchPose } from "../shared/ambient-bench.js";
import { applyAmbientBenchSeat } from "./ambient-bench-pose.js";
import { ambientPrecisionHands } from "../shared/ambient-life-activities.js";
import { WildlifeRenderer } from "./wildlife-renderer.js";

// Use the game's exact procedural NPCs and poses, but share the model rig,
// geometry and texture atlas per preset. Each batched body part is instanced
// across that preset's population, rather than constructing hundreds of rigs.
function createRig(presetId,articulated=false) {
  const built = buildNpc(presetId,{articulated});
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
      const articulated=ambientBenchPose(npc.pose)||ambientPrecisionHands(npc.pose);
      const key=npc.presetId+(articulated?":articulated":"");
      if(!byPreset.has(key))byPreset.set(key,[]);
      byPreset.get(key).push(npc);
    }
    for(const rig of this.rigs.values())for(const part of rig.parts)if(part.mesh){part.mesh.count=0;part.mesh.visible=false;}
    for(const [id, people] of byPreset){
      let rig=this.rigs.get(id);
      if(!rig){const [presetId,poseRig]=id.split(":");rig=createRig(presetId,poseRig==="articulated");this.rigs.set(id,rig);}
      this.ensureCapacity(rig,people.length);
      const {built,parts}=rig;
      for(const npc of people){
        const t=this.placement;
        t.position.set(npc.x,surfaceHeight(npc.x,npc.z,this.map)+.04,npc.z);
        t.rotation.set(0,npc.heading,0);t.updateMatrix();
        const phase=npc.animPhase||0,ambient=npc.pose?.startsWith("life:");
        built.setPose(npc.dead?"downed":ambient?"idle":npc.pose||"idle",phase);
        if(ambientBenchPose(npc.pose)&&npc.authoredPopulation?.seat){
          built.group.position.y=t.position.y;
          const station=npc.authoredPopulation.seat;
          applyAmbientBenchSeat(built,station.height,1,station.edge);
          built.group.position.y=0;
        }else if(npc.pose==="life:gossip"){
          built.parts.rightArmPivot.rotation.x=-.35-.65*Math.sin(phase*1.8)**2;
          built.parts.headPivot.rotation.y=.16*Math.sin(phase*2.2);
        }else if(npc.pose==="life:smoke"){
          const weight=Math.sin(phase*.7)**4;
          built.parts.rightArmPivot.rotation.x=-.34-1.03*weight;
          if(built.parts.rightElbow)built.parts.rightElbow.rotation.x=-.25-.98*weight;
        }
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
