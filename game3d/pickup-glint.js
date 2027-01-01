import * as THREE from "three";

// All sparks sample the same pulse curve, including staggered tree hints.
const pulse = Float32Array.from({length:129}, (_,i) => Math.sin(i*Math.PI/128));
export function glintPulse(progress) {
  return pulse[Math.round(progress*128)];
}

// A pin-sized cross, not an icon or a beacon. All glints in a view share
// the same geometry and material; nothing renders between short pulses.
export function createPickupGlints() {
  const vertices = [
    0,.055,0, .010,.012,0, .043,0,0, .010,-.012,0,
    0,-.055,0, -.010,-.012,0, -.043,0,0, -.010,.012,0,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute([0,0,0,...vertices],3));
  geo.setIndex(Array.from({length:8},(_,i)=>[0,i+1,(i+1)%8+1]).flat());
  const mat = new THREE.MeshBasicMaterial({color:"#fff0b1",transparent:true,opacity:.78,depthWrite:false,side:THREE.DoubleSide});
  return {
    createBatch(capacity) {
      const batch = new THREE.InstancedMesh(geo, mat, capacity);
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      batch.frustumCulled = false; // Only nearby, pulsing instances are submitted.
      batch.visible = false;
      return batch;
    },
    attach(parent, y) {
      const holder = new THREE.Group();
      holder.position.set(.035,y,.04);
      holder.visible = false;
      holder.add(new THREE.Mesh(geo,mat), new THREE.Mesh(geo,mat));
      holder.children[1].rotation.y = Math.PI/2;
      parent.add(holder);
      return holder;
    },
    update(holder, x, z, time, distance, available=true) {
      if (!available || distance > 6 || !Number.isFinite(distance)) {
        holder.visible = false;
        return;
      }
      const offset = Math.abs(x * 311 + z * 197) % 5200;
      const t = (time + offset) % 5200;
      holder.visible = t >= 0 && t < 310;
      if (holder.visible) {
        holder.rotation.y = time * .007;
        holder.scale.setScalar(glintPulse(t / 310));
      }
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
