import * as THREE from "three";
import { BEEHIVE_PROP } from "../shared/beehive-prop.js";

export function createBackyardBeehive() {
  const group = new THREE.Group();
  group.name = BEEHIVE_PROP.label;
  const box = (w,h,d,x,y,z,color) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(x,y,z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  for (const x of [-.28,.28]) for (const z of [-.20,.20]) box(.09,.33,.09,x,.165,z,0x6d5140);
  box(.80,.068,.61,0,.346,0,0x90683f);
  box(.72,.21,.53,0,.49,0,0xe3d6aa);
  box(.735,.038,.545,0,.614,0,0xb6905c);
  box(.72,.21,.53,0,.735,0,0xf2e7c4);
  for (const y of [.51,.76]) box(.27,.06,.023,0,y,.271,0xb39058);
  box(.25,.036,.024,0,.393,.271,0x493321);
  box(.36,.033,.13,0,.364,.312,0xb78c50);
  box(BEEHIVE_PROP.w,.079,BEEHIVE_PROP.d,0,.881,0,0x75898d);
  box(.825,.031,.62,0,.936,0,0xa9b6b2);
  return group;
}

export const BEEHIVE_PROP_MESH = { ...BEEHIVE_PROP, category: "prop", make: createBackyardBeehive };
