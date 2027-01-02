import * as THREE from "three";
import { buildHomeInterior } from "../game3d/home-interior.js";
import { interiorRoom } from "../shared/interiors.js";

// A clear standing spot between the Cottage kitchen and sitting area.
// Staging transforms only the room root, never the authored plan or the rig.
const COTTAGE_ANCHOR = new THREE.Vector3(.43,0,-.72);
const STUDIO_STAND_Z = .25;

export function buildCottageReference(scene) {
  const house = buildHomeInterior(interiorRoom("ref1"), scene);
  house.group.name = "Cottage reference";
  house.group.rotation.y = Math.PI;
  house.group.position.set(COTTAGE_ANCHOR.x,0,STUDIO_STAND_Z+COTTAGE_ANCHOR.z);
  house.group.updateMatrixWorld(true);

  house.group.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.userData.studioScenery = true;
    const baked = mesh.material;
    if (!baked?.map || !mesh.name.startsWith("Baked floor finishes")) return;
    // Retain the game's baked boards and existing furniture contact shadows.
    // Let the shared Studio light add only the moving actor's shadow, rather
    // than relighting or duplicating the Cottage's baked floor geometry.
    const floor = new THREE.MeshLambertMaterial({
      map: baked.map, alphaTest: baked.alphaTest, toneMapped: false,
    });
    floor.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <shadowmap_pars_fragment>",
          "#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>")
        .replace("#include <opaque_fragment>",
          "outgoingLight = diffuseColor.rgb * mix(0.63, 1.0, getShadowMask());\n#include <opaque_fragment>");
    };
    mesh.material = floor;
    mesh.receiveShadow = true;
    baked.dispose();
  });

  const lastEye = new THREE.Vector3(Infinity,Infinity,Infinity);
  const localEye = new THREE.Vector3();
  return {
    updateCamera(camera) {
      if (lastEye.equals(camera.position)) return;
      lastEye.copy(camera.position);
      house.group.worldToLocal(localEye.copy(lastEye));
      house.updateCutaway(0,COTTAGE_ANCHOR,localEye);
    },
    dispose: () => house.dispose(),
  };
}
