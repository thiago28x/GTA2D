import * as THREE from "three";
import { buildWorldNpc, NPC_FLOOR_OFFSET } from "./world-npc-look.js";
import { resolveMissionNpc } from "../shared/npc-registry.js";
import { crateMesh } from "./mission-world.js";
import { createNameTag } from "./nametag.js";
import { missionInteractionTarget, missionPlayerMode, missionRoomCast } from "./mission-interaction.js";
import { PLAYER_MODE } from "../shared/protocol.js";
import { canPlayerMoveTo } from "../shared/player-physics.js";
import { AVAILABLE_ACTION_COLOR, AVAILABLE_ACTION_HEX } from "./interaction-colors.js";

function disposeProp(prop) {
  if (!prop) return;
  prop.removeFromParent();
  const materials = new Set();
  prop.traverse(node => {
    node.geometry?.dispose();
    if (node.material) for (const m of Array.isArray(node.material) ? node.material : [node.material]) materials.add(m);
  });
  for (const material of materials) material.dispose();
}

export function adjacentRoomActor(target, obstacles=[]) {
  for (const length of [1.1,1.45,.85]) {
    for (const angle of [Math.PI,Math.PI*.5,-Math.PI*.5,Math.PI*.75,-Math.PI*.75,0,Math.PI*.25,-Math.PI*.25]) {
      const x=target.x+Math.sin(angle)*length,z=target.z+Math.cos(angle)*length,elevY=target.elevY??0;
      if (canPlayerMoveTo(x,z,obstacles,[],.30,undefined,{interior:true,elevY})) return {x,z,elevY};
    }
  }
  return null;
}

/** A private, mission-scoped actor/parcel, never added to the social cast.
 * No authoritative NPC or collision is inferred from client scenery. */
export class MissionInteractionVisual {
  constructor(scene, groundHeight) {
    this.groundHeight = groundHeight;
    this.group = new THREE.Group();
    this.group.name = "MissionInteraction";
    this.group.visible = false;
    scene.add(this.group);
    this.marker = new THREE.Group();
    this.marker.name = "MissionActionCue";
    const material = new THREE.MeshBasicMaterial({
      color: AVAILABLE_ACTION_COLOR, toneMapped: false, transparent: true, opacity: .95, depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(.9,1,32), material);
    ring.rotation.x = -Math.PI/2;
    this.ring = ring;
    const pointer = new THREE.Mesh(new THREE.ConeGeometry(.15,.24,4),material);
    pointer.rotation.z = Math.PI;
    this.pointer = pointer;
    this.marker.add(ring,pointer);
    this.group.add(this.marker);
    this.key = "";
    this.actor = null;
    this.actorTag = null;
    this.targetParcel = null;
    this.carry = null;
    this.time = 0;
  }

  clearActor() {
    if (this.hiddenHost) this.hiddenHost.visible=true;
    this.hiddenHost=null;
    disposeProp(this.targetParcel);
    this.targetParcel = null;
    this.actorTag?.userData.dispose?.();
    this.actorTag?.removeFromParent();
    this.actorTag = null;
    if (this.resident) {
      const {entry,position,heading} = this.resident;
      entry.built.group.position.copy(position);
      entry.built.group.rotation.y = heading;
      entry.missionStaged = false;
      this.resident = null;
    } else if (this.actor) {
      this.actor.group.removeFromParent();
      this.actor.dispose();
    }
    this.actor = null;
  }

  update(run, player, visit, { enabled = true, giver = null, interiorActors = [] } = {}) {
    const objective = run?.status === "active" ? run.objective : null;
    const isAction = objective?.kind === "interaction" || objective?.kind === "choice";
    const target = isAction && missionInteractionTarget(objective, visit);
    const present = Boolean(target && enabled);
    const speaker = objective?.interaction?.speaker
      ?? (objective?.interaction?.npcId ? resolveMissionNpc({ npcId: objective.interaction.npcId }) : giver);
    const {resident,atTarget,counter} = present && visit ? missionRoomCast(interiorActors,speaker,target) : {};
    const key = present ? JSON.stringify([run.missionId,objective.stepId,visit?.visitId,
      target.x,target.z,target.elevY,speaker?.npcId,speaker?.presetId,resident?.actor?.id,counter?.actor?.id]) : "";
    if (key !== this.key) {
      this.clearActor();
      this.key = key;
      if (present) {
        const y = visit ? (target.elevY ?? 0) : (this.groundHeight(target.x,target.z) ?? 0);
        this.group.position.set(target.x,y+NPC_FLOOR_OFFSET,target.z);
        // Small object/spot cue only; the authored range still gates input.
        const cueRadius = Math.min(target.radius, .42);
        this.ring.scale.set(cueRadius,cueRadius,1);
        if (speaker?.presetId) {
          if (resident) {
            // Borrow the room's actual character, not just the outfit. A
            // worker can leave the service counter for the mission station.
            this.actor = resident.built;
            const group = this.actor.group;
            this.resident = {entry:resident,position:group.position.clone(),heading:group.rotation.y};
            resident.missionStaged = true;
            if (!atTarget) {
              const a = target.actor ?? adjacentRoomActor(target,visit.obstacles) ?? target;
              group.position.set(a.x,(a.elevY ?? y)+NPC_FLOOR_OFFSET,a.z);
            }
          } else {
            this.actor = buildWorldNpc(speaker.presetId,{articulated:true});
            this.group.add(this.actor.group);
            if (counter) {
              this.hiddenHost=counter.built.group;
              this.hiddenHost.visible=false;
              const {x,z,elevY=0}=counter.actor;
              this.actor.group.position.set(x-target.x,elevY-y,z-target.z);
            } else {
              const a=target.actor ?? (visit && adjacentRoomActor(target,visit.obstacles)) ?? target;
              this.actor.group.position.set(a.x-target.x,(a.elevY??target.elevY??0)-(target.elevY??0),a.z-target.z);
            }
          }
          this.actorTag = createNameTag(speaker.name,{
            y: visit ? (this.actor.meta.height + .12) / this.actor.group.scale.y : 2.06,
            color: AVAILABLE_ACTION_HEX, maxDist: 14,
          });
          this.actor.group.add(this.actorTag);
        }
        if (objective.interaction?.action === "receive") {
          // The worker's hand parcel uses the same wooden-crate art as Dockside.
          this.targetParcel = crateMesh(.34);
          if (this.actor?.parts?.leftHandMount) {
            this.targetParcel.position.set(0,0,.19);
            this.actor.parts.leftHandMount.add(this.targetParcel);
          } else {
            this.targetParcel.position.set(.48,.17,0);
            this.group.add(this.targetParcel);
          }
        }
      }
    }
    this.group.visible = present;
    if(this.hiddenHost)this.hiddenHost.visible=!present;
    // Outdoors the normal mission marker already draws the target; only the
    // matching private room needs a second, local marker.
    this.marker.visible = present && Boolean(visit);
    if (this.actor && present) {
      const {x,z} = this.actor.group.position;
      this.actor.group.rotation.y = Math.atan2(player.x-x-(this.resident ? 0 : target.x),
        player.z-z-(this.resident ? 0 : target.z));
      this.actor.setPose("idle",this.time);
    }
    if (this.marker.visible) {
      // Aim at the visible rig, not at the separate walkable interaction
      // point. This also works for a borrowed resident or a raised counter.
      this.ring.visible = !this.actor;
      if (this.actor) {
        this.actor.group.getWorldPosition(this.marker.position);
        this.group.worldToLocal(this.marker.position);
      } else this.marker.position.set(0,0,0);
      this.pointer.position.y = (this.actor ? this.actor.meta.height + .45 : .82)
        + Math.sin(this.time * 2.6) * .055;
      this.pointer.rotation.y = this.time * 1.4;
    }

    if (run?.status === "active" && run.cargo) {
      this.carry ??= crateMesh(.29);
      const hand = player.npc?.parts?.leftHandMount;
      if (hand && hand !== this.carry.parent) {
        hand.add(this.carry);
        this.carry.position.set(0,0,.17);
      }
      this.carry.visible = Boolean(enabled && hand && missionPlayerMode(player) === PLAYER_MODE.ON_FOOT);
    } else if (this.carry) {
      disposeProp(this.carry);
      this.carry = null;
    }
  }

  reset() {
    this.clearActor();
    this.key = "";
    this.group.visible = false;
  }

  tick(dt) { this.time += dt; }
}

/** A curbside worker walks from the authored entrance to the actual stopped
 * car, carries the same parcel and handles the handover. Only the server's
 * phase makes it happen, so stopping early or driving away cannot fake it. */
export class CurbsideMissionVisual {
  constructor(scene,groundHeight) {
    this.groundHeight=groundHeight;
    this.group=new THREE.Group();
    this.group.name="CurbsideMissionWorker";
    this.group.visible=false;
    scene.add(this.group);
    this.key="";
    this.time=0;
  }
  clear() {
    disposeProp(this.parcel);
    this.parcel=null;
    this.tag?.userData.dispose?.();
    this.tag?.removeFromParent();
    if (this.actor) {
      this.actor.group.removeFromParent();
      this.actor.dispose();
    }
    this.actor=null;
    this.tag=null;
    this.fallback=null;
  }
  update(run,player,{enabled,giver,dt=0}={}) {
    this.time += dt;
    const objective=run?.status==="active"?run.objective:null;
    const phase=objective?.curbside;
    const speaker=objective?.interaction?.speaker ?? giver;
    const key=phase ? JSON.stringify([run.missionId,run.stepIndex,speaker?.npcId,speaker?.presetId]) : "";
    if (key!==this.key) {
      this.clear();
      this.key=key;
      if (phase && speaker?.presetId) {
        this.actor=buildWorldNpc(speaker.presetId,{articulated:true});
        this.tag=createNameTag(speaker.name,{y:2.06,color:AVAILABLE_ACTION_HEX,maxDist:18});
        this.actor.group.add(this.tag);
        this.parcel=crateMesh(.38);
        this.actor.group.add(this.parcel);
        this.group.add(this.actor.group);
      }
    }
    this.group.visible=Boolean(enabled && phase && this.actor);
    if (!this.group.visible) return;
    const from=objective.handoffFrom ?? objective.passengerCurb ?? objective.door ?? this.fallback ??
      {x:objective.x+2.8,z:objective.z};
    this.fallback=from;
    const car=player.isInVehicle?player.vehicle:null;
    const h=car?.heading ?? objective.parkingBox?.heading ?? 0;
    const rx=Math.cos(h), rz=-Math.sin(h);
    const cx=car?.x??objective.x, cz=car?.z??objective.z;
    const side=(from.x-cx)*rx+(from.z-cz)*rz>=0?1:-1;
    const at={x:cx+rx*side*1.65,z:cz+rz*side*1.65};
    const elapsed=Math.max(0,Date.now()-(phase.phaseStartedAt||Date.now()));
    const progress=Math.max(0,Math.min(1,elapsed/(phase.durationMs || 2000)));
    const smooth=p=>p*p*(3-2*p);
    let amount=0;
    if (phase.phase==="walking" || phase.phase==="approaching") amount=smooth(progress);
    else if (phase.phase==="transferring") amount=1;
    else if (phase.phase==="returning") amount=1-smooth(progress);
    const x=from.x+(at.x-from.x)*amount,z=from.z+(at.z-from.z)*amount;
    const goal=amount===1?{x:cx,z:cz}:phase.phase==="returning"?from:at;
    this.actor.group.position.set(x,(this.groundHeight(x,z)??0)+.04,z);
    this.actor.group.rotation.y=Math.atan2(goal.x-x,goal.z-z);
    const walking=["walking","approaching","returning"].includes(phase.phase);
    this.actor.setPose(walking?"walk":"idle",this.time*1.8);
    const receive=objective.interaction?.action==="receive";
    const deliver=objective.interaction?.action==="deliver";
    const transfer=phase.phase==="transferring";
    const carry=receive ? phase.phase!=="returning" && (!transfer || progress<.65)
      : deliver && (phase.phase==="returning" || (transfer && progress>.35));
    this.parcel.visible=Boolean(carry);
    if (carry) {
      const parts=this.actor.parts;
      for (const arm of [parts.leftArmPivot,parts.rightArmPivot]) arm.rotation.x=-1.12+.26*(transfer?progress:0);
      for (const elbow of [parts.leftElbow,parts.rightElbow]) if(elbow)elbow.rotation.x=-.42;
      this.parcel.position.set(0,1.14+(walking?Math.abs(Math.sin(this.time*5))*.026:0),.47+(transfer?progress*.22:0));
    }
  }
}
