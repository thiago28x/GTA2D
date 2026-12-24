import * as THREE from "three";
import { createGroundPad } from "../buildings3d/geometry.js";
import { createDrivewayTexture, createPixelMaterial } from "../buildings3d/textures.js";
import { trailerParkingLocal } from "../shared/trailer-parking.js";

export function addPlacedTrailerParking(group,entry){
  const pad=trailerParkingLocal(entry);
  if(!pad)return;
  const k=group.userData.modelScale??1;
  const mesh=createGroundPad(pad.width/k,.035/k,pad.depth/k,createPixelMaterial(createDrivewayTexture("#a49a83",603)));
  mesh.position.set(pad.x/k,.025/k,pad.z/k);
  mesh.rotation.y=pad.heading;
  mesh.name="Trailer gravel parking";
  mesh.userData.parking=true;
  mesh.userData.isDriveway=true;
  mesh.userData.keepPad=true;
  mesh.castShadow=false;
  group.add(mesh);
}
