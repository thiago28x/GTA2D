import * as THREE from "three";
import { NPC_BODY_TYPES } from "./archetypes.js";

export { NPC_EMOTES } from "../shared/npc-emote-catalog.js";

const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;
const swell = (u, start, raised, release, end) =>
  smooth(u, start, raised) * (1 - smooth(u, release, end));
const hop = (u, start, end) => Math.sin(Math.PI * clamp((u - start) / (end - start), 0, 1));
const mix = THREE.MathUtils.lerp;
const TAU = Math.PI * 2;

// Elbow-guided reach in body-local coordinates. Solve to the actual hand block
// lengths so the same facepalm and clap still work on the wider Heavy rig.
const reach = new THREE.Vector3();
const bend = new THREE.Vector3();
const upper = new THREE.Vector3();
const lower = new THREE.Vector3();
const axisX = new THREE.Vector3();
const axisY = new THREE.Vector3();
const axisZ = new THREE.Vector3();
const basis = new THREE.Matrix4();
const face = new THREE.Vector3();

function handTo(arm, elbow, hand, x, y, z, guideX, guideY, guideZ, gain) {
  if (!gain || !elbow) return;
  const a = -elbow.position.y;
  const b = -hand.position.y;
  const shoulder = arm.position;
  reach.set(mix(shoulder.x, x, gain), mix(shoulder.y - a - b, y, gain), mix(0, z, gain))
    .sub(shoulder);
  const length = clamp(reach.length(), Math.abs(a - b) + .0001, a + b - .0001);
  reach.normalize();
  bend.set(guideX, guideY, guideZ).addScaledVector(reach, -reach.dot(bend)).normalize();
  const along = (a * a - b * b + length * length) / (2 * length);
  upper.copy(reach).multiplyScalar(along).addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
  lower.copy(reach).multiplyScalar(length).sub(upper).normalize();
  upper.normalize();
  axisX.crossVectors(lower, upper).normalize();
  axisY.copy(upper).negate();
  axisZ.crossVectors(axisX, axisY);
  arm.quaternion.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ));
  elbow.rotation.x = -Math.acos(clamp(upper.dot(lower), -1, 1));
}

// Preview clips animate solid blocks only: root, shoulders, elbows, hips,
// knees and whole-head turns. They finish back in the same neutral pose.
export function applyNpcEmote(npc, clip, seconds, {seated=false}={}) {
  const u = clamp(seconds / clip.duration, 0, 1);
  const arch = NPC_BODY_TYPES[npc.config.body];
  const {
    bodyPivot: body, headPivot: head, hipY,
    leftArmPivot: la, rightArmPivot: ra, leftElbow: le, rightElbow: re,
    leftHandMount: lh, rightHandMount: rh,
    leftLegPivot: ll, rightLegPivot: rl, leftKnee: lk, rightKnee: rk,
  } = npc.parts;

  // Start every frame neutral so replay, a paused preset swap, or returning
  // to locomotion leaves no residual transform on the mesh.
  npc.setPose("idle", 0);
  const g = swell(u, .02, .20, .77, .98);
  const sit=()=>{
    body.position.y=.083;
    ll.rotation.set(-1.49,0,0);rl.rotation.set(-1.49,0,0);
    lk.rotation.x=rk.rotation.x=1.53;
  };
  if(seated)sit();
  if (!g) return;
  const shoulderY = la.position.y;
  const front = arch.torso.d * .5;

  switch (clip.id) {
    case "wave":
      ra.rotation.set(-1.53*g,0,-.06-.54*g);
      re.rotation.x=-1.13*g;ra.rotation.y=.36*Math.sin(u*TAU*4)*g;
      head.rotation.z=-.11*g;
      break;
    case "chuckle":
      body.rotation.x=(.10+.05*Math.sin(u*TAU*4))*g;
      body.position.y+=.021*Math.sin(u*TAU*5)**2*g;
      la.rotation.x=-.54*g;ra.rotation.x=-.54*g;
      le.rotation.x=-1.44*g;re.rotation.x=-1.38*g;
      head.rotation.x=.11+.09*Math.sin(u*TAU*4)*g;
      break;
    case "shy":
      head.rotation.set(.23*g,-.39*g,-.14*g);
      ra.rotation.set(-.25*g,.14*g,-.15*g);re.rotation.x=-1.28*g;
      body.rotation.y=-.12*g;body.rotation.z=-.08*g;
      break;
    case "kiss": {
      const flick=swell(u,.46,.66,.72,.94);
      face.set(-arch.head.w*.15,-arch.head.h*.31,arch.head.d*.5+arch.arm.d*.64)
        .applyQuaternion(head.quaternion).add(head.position);
      handTo(ra,re,rh,face.x-.08*flick,face.y-.10*flick,face.z+.28*flick,-.81,-.65,.16,g);
      head.rotation.x=-.12*flick;head.rotation.z=-.10*g;
      break;
    }
    case "cheer":
      la.rotation.set(-2.39*g,0,.06+.22*g);ra.rotation.set(-2.47*g,0,-.06-.22*g);
      le.rotation.x=(-.74+.19*Math.sin(u*TAU*3))*g;
      re.rotation.x=(-.74-.19*Math.sin(u*TAU*3))*g;
      head.rotation.x=-.22*g;
      body.rotation.z=.08*Math.sin(u*TAU*2)*g;
      break;
    case "shrug":
      la.rotation.set(-.38 * g, 0, .06 + .65 * g);
      ra.rotation.set(-.38 * g, 0, -.06 - .65 * g);
      le.rotation.x = re.rotation.x = -1.32 * g;
      body.rotation.x = -.06 * g;
      head.rotation.z = (.19 + Math.sin(u * TAU) * .10) * g;
      head.rotation.y = .23 * g;
      break;
    case "facepalm":
      head.rotation.set(.26 * g, -.12 * g, Math.sin(u * 4 * Math.PI) * .09 * g);
      face.set(-arch.head.w * .34, arch.head.h * .10, arch.head.d * .5 + arch.arm.d * .46)
        .applyQuaternion(head.quaternion).add(head.position);
      handTo(ra, re, rh, face.x, face.y, face.z, -.9, -.7, .15, g);
      body.rotation.x = .08 * g;
      break;
    case "clap": {
      const clap = beat => swell(u, beat - .048, beat, beat + .015, beat + .10);
      const slap = Math.max(clap(.32), clap(.50), clap(.68));
      const spread = mix(la.position.x * .77, arch.arm.w * .37, slap);
      const z = front + .19 + .05 * slap;
      handTo(la, le, lh, spread, shoulderY - .21, z, 1, -.65, .15, g);
      handTo(ra, re, rh, -spread, shoulderY - .21, z, -1, -.65, .15, g);
      head.rotation.x = (.08 + .14 * slap) * g;
      head.rotation.z = -.13 * g;
      break;
    }
    case "robot": {
      // A fast transition, then a long mechanical hold on each beat.
      const step = u * 8;
      const a = Math.floor(step) % 2 ? 1 : -1;
      const snap = a * (2 * smooth(step % 1, .12, .34) - 1);
      body.rotation.y = snap * .25 * g;
      body.rotation.z = snap * .11 * g;
      head.rotation.y = -snap * .38 * g;
      la.rotation.set((-.72 + snap * .65) * g, 0, .06 + .40 * g);
      ra.rotation.set((-.72 - snap * .65) * g, 0, -.06 - .40 * g);
      le.rotation.x = re.rotation.x = -1.52 * g;
      ll.rotation.x = snap * .17 * g;
      rl.rotation.x = -snap * .17 * g;
      break;
    }
    case "guitar": {
      const strum = Math.sin(u * TAU * 7);
      const riff = Math.sin(u * TAU * 2);
      handTo(la, le, lh, la.position.x + .23 + .04 * riff, shoulderY - .04, front + .13, .55, -1, 0, g);
      handTo(ra, re, rh, -.07 + .09 * strum, shoulderY - .31 + .09 * strum, front + .14, -1, -.55, .2, g);
      body.rotation.set(-.10 * g, -.27 * g, -.12 * riff * g);
      head.rotation.x = (.13 + .27 * riff) * g;
      ll.rotation.z = .14 * g;
      rl.rotation.z = -.14 * g;
      break;
    }
    case "flex": {
      const pump = .04 * Math.sin(u * TAU * 3);
      handTo(la, le, lh, la.position.x + .19, shoulderY + .22 + pump, .10, 1, -.48, .1, g);
      handTo(ra, re, rh, ra.position.x - .19, shoulderY + .22 - pump, .10, -1, -.48, .1, g);
      body.rotation.y = .28 * Math.sin(u * TAU) * g;
      head.rotation.x = -.14 * g;
      break;
    }
    case "victory": {
      const jump = .29 * hop(u, .15, .46) + .20 * hop(u, .52, .81);
      const punch = swell(u, .09, .23, .36, .49) + .9 * swell(u, .47, .60, .71, .86);
      body.position.y = hipY + jump;
      la.rotation.set(-2.68 * punch, 0, .06 + .26 * punch);
      ra.rotation.set(-2.80 * punch, 0, -.06 - .24 * punch);
      le.rotation.x = re.rotation.x = -.45 * punch;
      ll.rotation.x = -jump * .85;
      rl.rotation.x = jump * .68;
      lk.rotation.x = jump * 1.45;
      rk.rotation.x = jump * .95;
      head.rotation.x = -.25 * punch;
      break;
    }
    case "tantrum": {
      const left = Math.max(swell(u, .14, .24, .27, .30), swell(u, .49, .57, .60, .63));
      const right = Math.max(swell(u, .30, .40, .43, .46), swell(u, .63, .71, .74, .77));
      const shake = Math.sin(u * TAU * 9) * g;
      body.rotation.x = .17 * g;
      body.rotation.z = (right - left) * .13;
      head.rotation.set(.16 * g, .13 * shake, 0);
      la.rotation.set((-.52 + .26 * shake) * g, 0, .06 + .35 * g);
      ra.rotation.set((-.52 - .26 * shake) * g, 0, -.06 - .35 * g);
      le.rotation.x = re.rotation.x = -1.25 * g;
      ll.rotation.x = -body.rotation.x - .56 * left;
      rl.rotation.x = -body.rotation.x - .56 * right;
      lk.rotation.x = .48 * left;
      rk.rotation.x = .48 * right;
      break;
    }
    case "sass": {
      const hip = arch.pelvis.w * .5 + arch.arm.w * .37;
      const handY = Math.max(.22, shoulderY - arch.arm.upperH - arch.arm.lowerH + .10);
      handTo(la, le, lh, hip, handY, .09, 1, -.1, .08, g);
      handTo(ra, re, rh, -hip, handY, .09, -1, -.1, .08, g);
      body.rotation.z = .09 * g;
      head.rotation.set(-.11 * g, (.40 + .18 * Math.sin(u * TAU)) * g, -.18 * g);
      break;
    }
    case "bow": {
      const dip = swell(u, .20, .45, .61, .91);
      body.rotation.x = 1.00 * dip;
      ll.rotation.x = rl.rotation.x = -body.rotation.x;
      head.rotation.x = .21 * dip;
      handTo(ra, re, rh, mix(-.43, .12, dip), shoulderY - .33, front + .13, -.85, -.7, .2, g);
      la.rotation.set(.42 * dip, 0, .06 + .58 * g * (1 - dip * .6));
      break;
    }
  }
  if(seated)sit();
}
