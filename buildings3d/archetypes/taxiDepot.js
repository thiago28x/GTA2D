import { createWorldBox, createGroundPad } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createRooftopSign } from "../props.js";
import { addChainLink } from "../chain-link.js";
import { bayPitch, cabin, depotFences, depotSpots } from "../../shared/taxi-depot.js";

export function addTaxiDepot(root, textures, paint) {
  const steel = createPixelMaterial("#82979d");
  const trim = createPixelMaterial("#202c37");
  const gold = createPixelMaterial("#ffbd2b");
  const glass = createPixelMaterial("#426979");
  const cream = createPixelMaterial("#e9dec2");
  function box(x, y, z, w, h, d, material) {
    const part = createWorldBox(w, h, d, material);
    part.position.set(x, y, z);
    root.add(part);
  }
  addChainLink(root, textures, depotFences, box, steel);

  for (const { offset: [x, z] } of depotSpots) {
    const side = Math.sign(x);
    for (const edge of z === 0 ? [-1, 1] : [Math.sign(z)]) {
      const stripe = createGroundPad(4.8, .02, .1, paint);
      stripe.position.set(x, .105, z + edge * bayPitch / 2);
      stripe.castShadow = false;
      root.add(stripe);
    }
    box(x + side * 1.85, .18, z, .22, .16, 1.55, gold);
  }

  // Dispatch office with wraparound glazing and a sheltered ticket counter.
  const [cx, cz, w, d] = cabin;
  const front = cz + d / 2;
  box(cx, 1.35, cz, w, 2.5, d, cream);
  box(cx, .33, cz, w + .06, .46, d + .06, trim);
  box(cx, 1.77, cz, w + .04, 1.1, d + .04, glass);
  for (const side of [-1, 1]) {
    for (const z of [front, cz, cz - d / 2]) {
      box(side * w / 2, 1.77, z, .11, 1.18, .11, trim);
    }
  }
  for (const x of [-1.65, -.68, .62]) box(x, 1.77, front, .09, 1.2, .1, trim);
  box(-1.16, 1.22, front + .055, 1, 2.24, .1, trim);
  box(-1.16, 1.24, front + .12, .82, 2.1, .05, gold);
  box(-1.16, 1.74, front + .16, .65, .9, .04, glass);
  box(-.87, 1.08, front + .2, .09, .17, .08, trim);
  box(.64, 1.2, front + .15, 2.54, .1, .38, trim);
  box(.64, .89, front + .03, 2.52, .42, .06, gold);
  for (let i = 0; i < 12; i++) {
    box(-.515 + i * .21, .785 + (i % 2) * .21, front + .07, .21, .21, .03, trim);
  }
  box(cx, 2.53, cz + .2, w + .48, .2, d + .68, gold);
  box(cx, 2.7, cz + .2, w + .6, .16, d + .8, trim);
  const { group: sign } = createRooftopSign({
    text: "TAXI DEPOT", width: 4.1, height: .86,
    bgColor: "#ffcb37", textColor: "#191d26", postColor: "#252833",
  });
  sign.position.set(cx, 2.78, front);
  root.add(sign);
}
