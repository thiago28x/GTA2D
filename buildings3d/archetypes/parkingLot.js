import { buildImpoundYard } from "./impoundYard.js";
import * as THREE from "three";
import { createDrivewayTexture, createPixelMaterial } from "../textures.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createStreetlight, createTrashCan, createPottedShrub, createRooftopSign } from "../props.js";

/**
 * Archetype: Paved Parking Lot (Small, Medium, Big)
 * Local origin: ground center (0, 0, 0), front entrance facing +Z (toward the road).
 */
export function buildParkingLot(recipe, textures) {
  if (recipe.parking?.size === "impound") return buildImpoundYard(recipe, textures);
  const root = new THREE.Group();
  const cfg = recipe.parking || {};
  const size = cfg.size || "small";

  const w = cfg.width || (size === "big" ? 19.6 : size === "medium" ? 13.8 : 8.6);
  const d = cfg.depth || (size === "big" ? 14.2 : size === "medium" ? 9.6 : 6.8);
  const stallCount = cfg.stalls || (size === "big" ? 6 : size === "medium" ? 4 : 3);
  const doubleRow = cfg.doubleRow ?? (size === "big");

  const asphaltTex = createDrivewayTexture("#464d56", (recipe.seed || 100) + 19);
  textures.push(asphaltTex);
  const asphaltMat = createPixelMaterial(asphaltTex);
  const curbMat = createPixelMaterial("#b9b4a8");
  const lineMat = createPixelMaterial(size === "big" ? "#f2c84b" : "#eef1f5");
  const stopMat = createPixelMaterial("#cfd4da");

  // Concrete perimeter pad / curb
  const curb = createGroundPad(w + 0.5, 0.08, d + 0.5, curbMat);
  curb.position.y = 0.04;
  curb.castShadow = false;
  root.add(curb);

  // Asphalt surface
  const lot = createGroundPad(w, 0.1, d, asphaltMat, Math.max(w, d) / 4);
  lot.position.y = 0.05;
  lot.castShadow = false;
  root.add(lot);

  const stallW = 2.6;
  const stallD = 4.4;
  const totalStallsW = stallCount * stallW;
  const startX = -totalStallsW * 0.5;

  function addStallRow(rowZ, stopDir) {
    for (let i = 0; i <= stallCount; i++) {
      const lx = startX + i * stallW;
      const stripe = createGroundPad(0.11, 0.02, stallD, lineMat);
      stripe.position.set(lx, 0.105, rowZ);
      stripe.castShadow = false;
      root.add(stripe);
    }
    for (let i = 0; i < stallCount; i++) {
      const cx = startX + (i + 0.5) * stallW;
      const stop = createGroundPad(1.55, 0.14, 0.22, stopMat);
      stop.position.set(cx, 0.17, rowZ + stopDir * (stallD * 0.5 - 0.45));
      root.add(stop);
    }
  }

  if (doubleRow) {
    // Back-to-back or perimeter rows with a central driving aisle
    addStallRow(-d * 0.5 + stallD * 0.5 + 0.55, -1);
    addStallRow(d * 0.5 - stallD * 0.5 - 0.55, 1);

    // Center dashed lane divider
    for (let dx = -w * 0.38; dx <= w * 0.38; dx += 2.2) {
      const dash = createGroundPad(1.1, 0.02, 0.1, lineMat);
      dash.position.set(dx, 0.105, 0);
      dash.castShadow = false;
      root.add(dash);
    }
  } else {
    // Single row along the back (-Z), open driving apron in front (+Z)
    addStallRow(-d * 0.5 + stallD * 0.5 + 0.55, -1);
  }

  if (cfg.taxiSign) {
    // Short central apron reaches the road-facing verge between curb and lot.
    const apron = createGroundPad(4.8, 0.09, 2.5, asphaltMat);
    apron.position.set(0, 0.055, d * 0.5 + 1.12);
    root.add(apron);
    const { group: sign } = createRooftopSign({
      text: "TAXI DEPOT", width: 4.1, height: 0.86,
      bgColor: "#ffcb37", textColor: "#191d26", postColor: "#252833",
    });
    sign.position.set(-2.2, 2.2, -d * 0.5 + 0.45);
    root.add(sign);
    const postMat = createPixelMaterial("#252833");
    for (const x of [-3.9, -0.5]) {
      const post = createWorldBox(0.14, 2.2, 0.14, postMat);
      post.position.set(x, 1.1, -d * 0.5 + 0.45);
      root.add(post);
    }
  }

  // Streetlights & perimeter props
  const lightPositions =
    size === "big"
      ? [
          [-w * 0.5 + 0.35, -d * 0.5 + 0.35, 0],
          [w * 0.5 - 0.35, -d * 0.5 + 0.35, Math.PI],
          [-w * 0.5 + 0.35, d * 0.5 - 0.35, 0],
          [w * 0.5 - 0.35, d * 0.5 - 0.35, Math.PI],
        ]
      : size === "medium"
        ? [
            [-w * 0.5 + 0.35, -d * 0.5 + 0.35, 0],
            [w * 0.5 - 0.35, -d * 0.5 + 0.35, Math.PI],
          ]
        : [[-w * 0.5 + 0.35, -d * 0.5 + 0.35, 0]];

  for (const [lx, lz, rot] of lightPositions) {
    const light = createStreetlight();
    light.position.set(lx, 0.08, lz);
    light.rotation.y = rot;
    root.add(light);
  }

  const trash = createTrashCan();
  trash.position.set(w * 0.5 - 0.45, 0.08, -d * 0.5 + 0.55);
  root.add(trash);

  if (size !== "small") {
    const shrubL = createPottedShrub();
    shrubL.position.set(-w * 0.5 + 0.45, 0.08, d * 0.5 - 0.45);
    root.add(shrubL);

    const shrubR = createPottedShrub();
    shrubR.position.set(w * 0.5 - 0.45, 0.08, d * 0.5 - 0.45);
    root.add(shrubR);
  }

  if (size === "big") {
    // Entry booth / barrier arm on the front-left (+Z) entrance
    const booth = createWorldBox(0.55, 0.92, 0.55, createPixelMaterial("#2c3847"));
    booth.position.set(-w * 0.5 + 0.85, 0.54, d * 0.5 - 0.5);
    root.add(booth);

    const arm = createWorldBox(2.2, 0.09, 0.09, createPixelMaterial("#f2c84b"));
    arm.position.set(-w * 0.5 + 2.0, 0.86, d * 0.5 - 0.5);
    root.add(arm);
  }

  return root;
}
