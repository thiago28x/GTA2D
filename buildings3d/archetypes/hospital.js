import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignLettering } from "../world-sign.js";

// The projecting center bay separates public arrivals from emergency intake.
export function addHospital(root, recipe, textures, width, depth, roofY) {
  const front = depth / 2;
  const white = createPixelMaterial("#f5f5ed");
  const teal = createPixelMaterial(recipe.palette.awning);
  const deep = createPixelMaterial(recipe.palette.awningTrim);
  const glass = createPixelMaterial("#32627a");
  const sky = createPixelMaterial("#74aebc");
  const red = createPixelMaterial("#da3544");
  const light = new THREE.MeshBasicMaterial({ color: "#fff9e9" });
  function box(x, y, z, w, h, d, mat) {
    const mesh = createWorldBox(w, h, d, mat);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }

  // Ribbon windows, pale transoms and projecting sunshades on the ward floor.
  box(0, 3.45, 0, width + .16, .24, depth + .16, teal);
  box(0, 4.94, 0, width + .08, 1.62, depth + .08, deep);
  box(0, 5.83, 0, width + .46, .16, depth + .46, white);
  for (const side of [-1, 1]) {
    for (const x of [-4.28, -2.94, -1.6, 1.6, 2.94, 4.28]) {
      box(x, 4.86, side * (front + .05), 1.22, 1.14, .06, glass);
      box(x, 5.56, side * (front + .05), 1.22, .18, .06, sky);
    }
    for (const z of [-2.45, -.82, .82, 2.45]) {
      box(side * (width / 2 + .05), 4.86, z, .06, 1.14, 1.48, glass);
      box(side * (width / 2 + .05), 5.56, z, .06, .18, 1.48, sky);
    }
    box(side * .84, 4.94, -front - .1, .17, 1.62, .24, white);
  }

  // Raised heart and pulse relief, visible above both canopies.
  box(0, roofY / 2 + .25, front - .29, 1.98, roofY + .5, 1.35, deep);
  box(0, roofY + .54, front - .29, 2.15, .16, 1.51, white);
  for (const side of [-1, 1]) box(side * .93, 3.62, front + .4, .09, 6.96, .09, teal);
  const heart = new THREE.Shape();
  heart.moveTo(0, -.98);
  heart.lineTo(-1.04, .02);
  heart.bezierCurveTo(-1.55, .72, -.61, 1.42, 0, .72);
  heart.bezierCurveTo(.61, 1.42, 1.55, .72, 1.04, .02);
  heart.closePath();
  for (const [scale, z, mat] of [[1.12, .46, white], [1, .59, red]]) {
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(heart, {
      depth: .14, bevelEnabled: false, curveSegments: 6,
    }), mat);
    mesh.scale.set(scale, scale, 1);
    mesh.position.set(0, 5.66, front + z);
    mesh.name = "Hospital heart";
    root.add(mesh);
  }
  const pulse = [[-.88,.13],[-.48,.13],[-.27,.46],[.01,-.37],[.25,.33],[.42,.13],[.88,.13]];
  for (let i = 1; i < pulse.length; i++) {
    const [x,y] = pulse[i-1], [u,v] = pulse[i];
    const bar = box((x+u)/2, 5.66+(y+v)/2, front+.76, Math.hypot(u-x,v-y)+.055, .09, .055, light);
    bar.rotation.z = Math.atan2(v-y,u-x);
  }

  for (const side of [-1, 1]) {
    const emergency = side > 0;
    const x = side * 3.03;
    const color = emergency ? red : deep;
    const reach = emergency ? 2.48 : 1.35;
    box(x, 1.55, front+.04, 3.8, 2.76, .12, deep);
    for (const dir of [-1, 1]) {
      box(x+dir*1.51, 1.54, front+.11, .63, 2.55, .06, sky);
      box(x+dir*.59, 1.38, front+.14, 1.1, 2.34, .08, glass);
      box(x+dir*.59, 1.18, front+.19, 1.1, .14, .04, white);
      box(x+dir*1.15, 1.4, front+.17, .06, 2.44, .08, white);
      box(x+dir*1.34, 2.99, front+reach*.53, .16, .06, reach*.67, light);
    }
    box(x, 2.73, front+.14, 2.24, .26, .08, sky);
    box(x, 3.13, front+reach/2, 4.08, .24, reach, white);
    box(x, 3.34, front+reach, 4.08, .64, .17, color);
    const label = createSignLettering(emergency ? "EMERGENCY" : recipe.civic.signText, 3.84, .56);
    label.position.set(x, 3.34, front+reach+.02);
    root.add(label);
  }

  const concrete = createConcreteTexture("#c7c6bc", recipe.seed);
  textures.push(concrete);
  function pavement(x, w, y, mat) {
    const mesh = createGroundPad(w, .1, 4, mat);
    mesh.position.set(x, y, front+2);
    mesh.userData.civicApron = 14;
    root.add(mesh);
  }
  pavement(0, width, 0, createPixelMaterial(concrete));
  for (const x of [1.14, 4.26]) pavement(x, .12, .014, red);
}
