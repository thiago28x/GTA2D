import * as THREE from "three";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";

const floatPoint=new THREE.Vector3();

// One purely cosmetic rod shared by the waterfront routines and Studio.
export function createNpcFishingRod(built){
  const rod = new THREE.Group();
  const tip = new THREE.Vector3(0, 0.49, 1.88);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.031, tip.length(), 5),
    new THREE.MeshStandardMaterial({ color: "#614227", roughness: 0.88 }),
  );
  shaft.position.copy(tip).multiplyScalar(0.5);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().normalize());
  rod.add(shaft);
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([tip, new THREE.Vector3(0.05, -1.24, 2.7)]),
    new THREE.LineBasicMaterial({ color: "#d8e8c9", transparent: true, opacity: 0.78 }),
  );
  line.frustumCulled=false; // The ambient endpoint is updated below.
  rod.add(line);
  const float = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.055),
    new THREE.MeshStandardMaterial({ color: "#e65350", roughness: 0.85 }),
  );
  float.position.set(0.05, -1.24, 2.7);
  rod.add(float);
  rod.userData.float=float;
  rod.userData.linePositions=line.geometry.attributes.position;
  built.parts.rightHandMount.add(rod);
  return rod;
}

// Keep the decoration on the same water plane as the map, independently
// of how a particular rig holds the shaft. The legacy waterfront poses
// still retain their old rod motion unless they call this explicitly.
export function settleNpcFishingLine(rod,built,phase,tug=0,waterY=OCEAN_SURFACE_Y){
  const {float,linePositions}=rod?.userData??{};
  if(!float||!linePositions)return;
  const scale=built.group.scale.x;
  built.group.localToWorld(floatPoint.set(-.21/scale,0,(2.40+.12*tug)/scale));
  floatPoint.y=waterY+.047+.017*Math.sin(phase*4.1)+.062*tug;
  rod.worldToLocal(floatPoint);
  float.position.copy(floatPoint);
  linePositions.setXYZ(1,floatPoint.x,floatPoint.y,floatPoint.z);
  linePositions.needsUpdate=true;
}
