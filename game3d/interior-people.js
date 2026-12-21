import * as THREE from "three";
import { buildNpc } from "../npcs3d/builders.js";
import { routinePose } from "../shared/interior-life.js";
import { applyDancePose, dancerTiming } from "./interior-dance.js";

function handProp(built, routine) {
  if (routine !== "sip" && routine !== "pour") return null;
  const prop = new THREE.Group();
  const bottle = routine === "pour";
  function piece(r,h,y,color) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r,r*.94,h,8),
      new THREE.MeshLambertMaterial({color}));
    mesh.position.y = y;
    prop.add(mesh);
  }
  piece(.086,.23,.058,bottle ? 0x167355 : 0xe78427);
  piece(.089,.054,.132,0xffe1a1);
  if (bottle) piece(.044,.16,.237,0x248865);
  prop.position.z = .076;
  built.parts.rightHandMount.add(prop);
  return prop;
}

export class InteriorPeople {
  constructor(parent, cast) {
    this.cast = cast;
    this.actors = cast.map(actor => {
      const built = buildNpc(actor.presetId,{articulated:true, scale:actor.vendor ? .86 : undefined});
      built.group.name = actor.id;
      built.group.position.set(actor.x,actor.seat || (actor.vendor ? .12 : .04),actor.z);
      built.group.rotation.y = actor.heading;
      parent.add(built.group);
      const dance = actor.routine === "dance" && !actor.vendor && !actor.seat ? dancerTiming(actor) : null;
      return {actor,built,prop:handProp(built,actor.routine),dance,speakingFrom:0,speakingUntil:0};
    });
  }

  respond(id, player) {
    const entry = this.actors.find(e => e.actor.id === id);
    if (!entry) return;
    const {actor} = entry;
    const turn = Math.atan2(player.x-actor.x,player.z-actor.z)-actor.heading;
    entry.look = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-.97,.97);
    if (this.time >= entry.speakingUntil) entry.speakingFrom = this.time;
    entry.speakingUntil = this.time+2.6;
  }

  tick(time) {
    this.time = time;
    this.actors.forEach(({actor,built,dance,look,speakingFrom,speakingUntil},i) => {
      const {seated,routine,beat,turn,responding} = routinePose(actor,time,i,time < speakingUntil);
      const p = built.parts;
      built.setPose("idle",time+i);
      p.headPivot.rotation.y = responding ? look : turn;
      p.headPivot.rotation.x = responding ? .09*Math.sin(time*10) : .035;
      if (dance) {
        const reply = responding ? Math.min(1,(time-speakingFrom)/.25,(speakingUntil-time)/.3) : 0;
        applyDancePose(p,dance,time,1-reply,responding);
        if (responding) {
          p.leftArmPivot.rotation.x -= reply*(.7+.19*Math.sin(time*5));
          p.leftElbow.rotation.x -= .32*reply;
        }
        return;
      }
      if (seated) {
        p.bodyPivot.position.y = .083 + .012*Math.sin(time*2+i);
        p.leftLegPivot.rotation.x = p.rightLegPivot.rotation.x = -1.49;
        p.leftKnee.rotation.x = p.rightKnee.rotation.x = 1.53;
        p.leftArmPivot.rotation.x = p.rightArmPivot.rotation.x = -.18;
        p.leftElbow.rotation.x = p.rightElbow.rotation.x = -1.14;
      }
      if (routine === "sip" || routine === "eat") {
        p.rightArmPivot.rotation.set(-.29-.56*beat,.18+.37*beat,0);
        p.rightElbow.rotation.x = -1.04-.98*beat;
        p.rightHandMount.rotation.x = -p.rightArmPivot.rotation.x-p.rightElbow.rotation.x-.57*beat;
        p.headPivot.rotation.x -= .14*beat;
      } else if (routine === "cut") {
        p.bodyPivot.rotation.x = .16;
        p.rightArmPivot.rotation.x = -1.57-.27*beat;
        p.rightElbow.rotation.x = -.47+.15*Math.sin(time*12);
        p.leftArmPivot.rotation.x = -1.53;
        p.leftElbow.rotation.x = -.63;
      } else if (routine === "trim") {
        p.headPivot.rotation.x += .28*beat;
        p.headPivot.rotation.y *= responding ? 1 : .42;
      } else if (routine === "play") {
        p.leftArmPivot.rotation.x = p.rightArmPivot.rotation.x = -1.46;
        p.leftElbow.rotation.x = -.29+.14*Math.sin(time*9);
        p.rightElbow.rotation.x = -.21+.15*Math.cos(time*12);
      } else if (routine === "pour" || routine === "serve") {
        p.rightArmPivot.rotation.x = -.44-.82*beat;
        p.rightElbow.rotation.x = -1.26;
        p.rightHandMount.rotation.x = -p.rightArmPivot.rotation.x+1.26+1.87*beat;
        p.leftArmPivot.rotation.x = -.32-.77*beat;
        p.leftElbow.rotation.x = -.93;
        p.bodyPivot.rotation.y = .25*Math.sin(time*1.6);
      } else if (routine === "browse") {
        p.rightArmPivot.rotation.x = -1.35*beat;
        p.headPivot.rotation.x += .32*beat;
      }
      if (responding) p.leftArmPivot.rotation.x = -.7-.19*Math.sin(time*5);
    });
  }

  dispose() {
    for (const {built,prop} of this.actors) {
      built.group.removeFromParent();
      prop?.children.forEach(mesh => mesh.material.dispose());
      built.dispose();
    }
  }
}
