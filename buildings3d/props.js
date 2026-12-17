import * as THREE from "three";
import { createWorldBox, createLeanToRoof } from "./geometry.js";
import { createPixelMaterial, createWoodPlankTexture, createSignTexture } from "./textures.js";

/**
 * Night-glow material: dark by day, emissive after dusk. The game
 * NightLighting system collects materials flagged userData.nightGlow
 * and drives emissiveIntensity with the dusk factor (same system as
 * house WindowGlass panes and hotel facade emissive maps).
 */
export function createGlowMaterial(color, { emissive = color, intensity = 1.6, flicker = false, map = null, emissiveMap = null } = {}) {
  const mat = createPixelMaterial(map || color, {
    emissive,
    emissiveIntensity: 0,
    ...(emissiveMap ? { emissiveMap } : {}),
  });
  mat.userData.nightGlow = { intensity, flicker, seed: Math.random() * 100 };
  return mat;
}

export function createNeonMaterial(color, opts = {}) {
  return createGlowMaterial(color, { intensity: 1.7, ...opts });
}

export function createBulbMaterial(color = "#ffd9a0") {
  return createGlowMaterial(color, { intensity: 1.5 });
}

/** Thin neon tube strip (box) added to parent. Returns the mesh. */
export function addNeonStrip(parent, mat, w, h, d, x, y, z, ry = 0) {
  const strip = createWorldBox(w, h, d, mat);
  strip.position.set(x, y, z);
  strip.rotation.y = ry;
  strip.castShadow = false;
  parent.add(strip);
  return strip;
}

/** Row/string of small glowing bulbs between two points, optional sag. */
export function addBulbRow(parent, mat, from, to, count, { r = 0.05, sag = 0 } = {}) {
  const geo = new THREE.SphereGeometry(r, 8, 6);
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const bulb = new THREE.Mesh(geo, mat);
    bulb.position.set(
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t - Math.sin(t * Math.PI) * sag,
      from[2] + (to[2] - from[2]) * t
    );
    parent.add(bulb);
  }
}

/**
 * 4-pane window with crisp dark frame, white mullions, recessed blue-teal glass,
 * and optional protruding window AC unit.
 * Local origin: center of window, mounted flat on a wall facing +Z.
 */
export function createWindow({
  width = 0.78,
  height = 0.86,
  frameColor = "#1f353d",
  mullionColor = "#d9e3e8",
  glassColor = "#2c4c63",
  hasAC = false,
} = {}) {
  const group = new THREE.Group();
  const frameMat = createPixelMaterial(frameColor);
  const mullionMat = createPixelMaterial(mullionColor);
  const glassMat = createPixelMaterial(glassColor);

  const frameT = 0.08;
  const frameD = 0.1;

  // Recessed glass pane
  const glass = createWorldBox(width - frameT * 1.4, height - frameT * 1.4, 0.04, glassMat);
  glass.name = "WindowGlass";
  glass.position.z = 0.02;
  group.add(glass);

  // Outer frame (top, bottom, left, right)
  const topBar = createWorldBox(width + 0.06, frameT, frameD, frameMat);
  topBar.position.set(0, height * 0.5 - frameT * 0.5, frameD * 0.45);
  group.add(topBar);

  const sill = createWorldBox(width + 0.1, frameT * 1.15, frameD + 0.06, frameMat);
  sill.position.set(0, -height * 0.5 + frameT * 0.4, frameD * 0.6);
  group.add(sill);

  const leftBar = createWorldBox(frameT, height, frameD, frameMat);
  leftBar.position.set(-width * 0.5 + frameT * 0.5, 0, frameD * 0.45);
  group.add(leftBar);

  const rightBar = createWorldBox(frameT, height, frameD, frameMat);
  rightBar.position.set(width * 0.5 - frameT * 0.5, 0, frameD * 0.45);
  group.add(rightBar);

  // Crisp cross mullions
  const vMullion = createWorldBox(0.065, height - frameT * 1.2, 0.05, mullionMat);
  vMullion.position.set(0, 0, 0.045);
  group.add(vMullion);

  const hMullion = createWorldBox(width - frameT * 1.2, 0.065, 0.05, mullionMat);
  hMullion.position.set(0, 0.02, 0.045);
  group.add(hMullion);

  // Optional window AC unit protruding from bottom half
  if (hasAC) {
    const acBodyMat = createPixelMaterial("#cfd6db");
    const acVentMat = createPixelMaterial("#3f4952");
    const acW = width * 0.68;
    const acH = height * 0.42;
    const acD = 0.36;

    const acBox = createWorldBox(acW, acH, acD, acBodyMat);
    acBox.position.set(0, -height * 0.5 + acH * 0.5 + 0.05, acD * 0.5 + 0.02);
    group.add(acBox);

    const vent = createWorldBox(acW * 0.72, acH * 0.55, 0.04, acVentMat);
    vent.position.set(0, -height * 0.5 + acH * 0.52 + 0.05, acD + 0.025);
    group.add(vent);
  }

  return group;
}

/**
 * Boarded / wooden-shuttered bay window (like the brown slatted panel next to the door in ref #6).
 * Local origin: center, facing +Z.
 */
export function createShutteredWindow({
  width = 1.05,
  height = 0.92,
  woodColor = "#8d5836",
  frameColor = "#4e2f1d",
  seed = 77,
} = {}) {
  const group = new THREE.Group();
  const woodTex = createWoodPlankTexture(woodColor, seed);
  const woodMat = createPixelMaterial(woodTex);
  const frameMat = createPixelMaterial(frameColor);

  const panel = createWorldBox(width, height, 0.1, woodMat, 1.4);
  panel.position.z = 0.05;
  group.add(panel);

  // Top & bottom trim rails
  const topTrim = createWorldBox(width + 0.1, 0.08, 0.14, frameMat);
  topTrim.position.set(0, height * 0.5, 0.06);
  group.add(topTrim);

  const botTrim = createWorldBox(width + 0.1, 0.08, 0.15, frameMat);
  botTrim.position.set(0, -height * 0.5, 0.07);
  group.add(botTrim);

  return group;
}

/**
 * Front door with frame, inset panel, doorknob, stoop, and optional lean-to awning.
 * Local origin: bottom-center of door on wall plane, facing +Z.
 */
export function createFrontDoor({
  width = 0.88,
  height = 1.72,
  doorColor = "#d96b27",
  frameColor = "#4c2b1a",
  hasAwning = true,
  awningColor = "#1f6f68",
  awningTrimColor = "#144946",
} = {}) {
  const group = new THREE.Group();
  const doorMat = createPixelMaterial(doorColor);
  const frameMat = createPixelMaterial(frameColor);
  const knobMat = createPixelMaterial("#f1cf65");
  const stoopMat = createPixelMaterial("#d8cfb8");

  // Door leaf
  const leaf = createWorldBox(width - 0.12, height - 0.08, 0.08, doorMat);
  leaf.position.set(0, height * 0.5, 0.03);
  group.add(leaf);

  // Frame posts & lintel
  const leftPost = createWorldBox(0.08, height, 0.11, frameMat);
  leftPost.position.set(-width * 0.5 + 0.04, height * 0.5, 0.05);
  group.add(leftPost);

  const rightPost = createWorldBox(0.08, height, 0.11, frameMat);
  rightPost.position.set(width * 0.5 - 0.04, height * 0.5, 0.05);
  group.add(rightPost);

  const lintel = createWorldBox(width + 0.08, 0.09, 0.12, frameMat);
  lintel.position.set(0, height - 0.03, 0.05);
  group.add(lintel);

  // Doorknob
  const knob = createWorldBox(0.07, 0.07, 0.07, knobMat);
  knob.position.set(width * 0.28, height * 0.48, 0.09);
  group.add(knob);

  // Concrete front stoop
  const stoop = createWorldBox(width + 0.45, 0.12, 0.72, stoopMat);
  stoop.position.set(0, 0.06, 0.36);
  group.add(stoop);

  // Lean-to teal canopy / awning above door (just like ref #6!)
  if (hasAwning) {
    const awningMat = createPixelMaterial(awningColor);
    const trimMat = createPixelMaterial(awningTrimColor);
    const awning = createLeanToRoof({
      width: width + 0.55,
      depth: 0.78,
      slopeDrop: 0.24,
      thickness: 0.09,
      roofMaterial: awningMat,
      trimMaterial: trimMat,
    });
    awning.position.set(0, height + 0.06, 0.38);
    group.add(awning);

    // Side brackets
    const bracketL = createWorldBox(0.06, 0.26, 0.55, trimMat);
    bracketL.position.set(-(width + 0.32) * 0.5, height - 0.02, 0.28);
    group.add(bracketL);

    const bracketR = createWorldBox(0.06, 0.26, 0.55, trimMat);
    bracketR.position.set((width + 0.32) * 0.5, height - 0.02, 0.28);
    group.add(bracketR);
  }

  return group;
}

/**
 * Stucco / masonry chimney with dark cap
 */
export function createChimney({
  width = 0.56,
  depth = 0.56,
  height = 1.25,
  bodyColor = "#d8d6cf",
  capColor = "#2b3036",
} = {}) {
  const group = new THREE.Group();
  const body = createWorldBox(width, height, depth, createPixelMaterial(bodyColor));
  body.position.y = height * 0.5;
  group.add(body);

  const cap = createWorldBox(width + 0.12, 0.16, depth + 0.12, createPixelMaterial(capColor));
  cap.position.y = height + 0.06;
  group.add(cap);

  return group;
}

/**
 * Roof vent pipe (small dark cylinder/box)
 */
export function createRoofVent(color = "#262b30") {
  const group = new THREE.Group();
  const mat = createPixelMaterial(color);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.5, 8), mat);
  pipe.position.y = 0.25;
  pipe.castShadow = true;
  pipe.receiveShadow = true;
  group.add(pipe);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 8), mat);
  top.position.y = 0.5;
  top.castShadow = true;
  group.add(top);

  return group;
}

/**
 * Roof skylight (light grey-blue glazed panel with crisp dark frame)
 */
export function createSkylight({ width = 0.72, depth = 0.98 } = {}) {
  const group = new THREE.Group();
  const frameMat = createPixelMaterial("#2c383b");
  const glassMat = createPixelMaterial("#b8c8cf");

  const frame = createWorldBox(width + 0.14, 0.1, depth + 0.14, frameMat);
  group.add(frame);

  const glass = createWorldBox(width, 0.12, depth, glassMat);
  glass.position.y = 0.015;
  group.add(glass);

  return group;
}

/**
 * Classic retro Yagi TV antenna mounted on roof
 */
export function createTVAntenna(color = "#23282e") {
  const group = new THREE.Group();
  const mat = createPixelMaterial(color);

  const mast = createWorldBox(0.08, 1.15, 0.08, mat);
  mast.position.y = 0.55;
  group.add(mast);

  const boom = createWorldBox(0.07, 0.07, 0.95, mat);
  boom.position.set(0, 1.05, 0);
  group.add(boom);

  const bar1 = createWorldBox(0.75, 0.06, 0.06, mat);
  bar1.position.set(0, 1.05, -0.32);
  group.add(bar1);

  const bar2 = createWorldBox(0.55, 0.06, 0.06, mat);
  bar2.position.set(0, 1.05, 0.0);
  group.add(bar2);

  const bar3 = createWorldBox(0.38, 0.06, 0.06, mat);
  bar3.position.set(0, 1.05, 0.3);
  group.add(bar3);

  return group;
}

/**
 * White water / propane tank cylinder tucked next to the house wall (as in ref #6)
 */
export function createWaterTank({ color = "#e7e8e3", capColor = "#b8bcc0" } = {}) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.88, 10),
    createPixelMaterial(color)
  );
  body.position.y = 0.44;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.28, 0.08, 10),
    createPixelMaterial(capColor)
  );
  rim.position.y = 0.9;
  rim.castShadow = true;
  group.add(rim);

  return group;
}

/**
 * Small potted shrub / doorway topiary
 */
export function createPottedShrub({ potColor = "#a85d3c", foliageColor = "#4e8f35" } = {}) {
  const group = new THREE.Group();
  const pot = createWorldBox(0.32, 0.26, 0.32, createPixelMaterial(potColor));
  pot.position.y = 0.13;
  group.add(pot);

  const bush = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.26, 0),
    createPixelMaterial(foliageColor)
  );
  bush.position.y = 0.42;
  bush.castShadow = true;
  bush.receiveShadow = true;
  group.add(bush);

  return group;
}

/**
 * Roadside mailbox on wooden post
 */
export function createMailbox() {
  const group = new THREE.Group();
  const post = createWorldBox(0.12, 0.72, 0.12, createPixelMaterial("#6d452c"));
  post.position.y = 0.36;
  group.add(post);

  const box = createWorldBox(0.26, 0.24, 0.44, createPixelMaterial("#2c4257"));
  box.position.set(0, 0.8, 0);
  group.add(box);

  const flag = createWorldBox(0.04, 0.18, 0.06, createPixelMaterial("#d93b2b"));
  flag.position.set(0.15, 0.88, 0.08);
  group.add(flag);

  return group;
}

/**
 * Framed rooftop billboard sign with crisp pixel-art lettering (HONEY, FRUIT, etc.)
 * Returns { group, texture } so the caller can dispose the texture cleanly.
 */
export function createRooftopSign({
  text = "HONEY",
  width = 2.5,
  height = 0.92,
  bgColor = "#f2c144",
  textColor = "#241d29",
  borderColor = "#241d29",
  postColor = "#2a2d34",
  neonColor = null,
  neonFlicker = false,
  mounted = false,
} = {}) {
  const group = new THREE.Group();
  const signTex = createSignTexture(text, { bgColor, textColor, borderColor });
  // Restrained backlit boards keep the silhouette of letters at night.
  // Don't light the outline as brightly as the ink: on small angled signs
  // its bleed otherwise competes with the only row of text.
  const emissiveTex = neonColor
    ? createSignTexture(text, { bgColor: "#272735", textColor: neonColor, borderColor: "#39333c" })
    : null;
  const faceMat = createGlowMaterial("#ffffff", {
    map: signTex, emissiveMap: emissiveTex ?? signTex, emissive: "#ffffff",
    intensity: neonColor ? 1.22 : 0.72, flicker: neonFlicker,
  });
  faceMat.userData.nightGlow.dayBase = .12;
  faceMat.emissiveIntensity = .12;
  const frameMat = createPixelMaterial(borderColor);
  const postMat = createPixelMaterial(postColor);

  const mats = [
    frameMat,
    frameMat,
    frameMat,
    frameMat,
    faceMat, // +Z front sign face
    faceMat, // -Z back sign face
  ];

  const board = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.16), mats);
  board.position.y = height * 0.5 + 0.18;
  board.castShadow = true;
  board.receiveShadow = true;
  group.add(board);

  // Two short mounting struts (wall-mounted boards need neither struts nor bulbs).
  for (const sx of mounted ? [] : [-width * 0.34, width * 0.34]) {
    const strut = createWorldBox(0.1, 0.3, 0.1, postMat);
    strut.position.set(sx, 0.12, 0);
    group.add(strut);
  }

  // Bulb row under the solid board rather than over the bottom of the letters.
  if (neonColor && !mounted) {
    const bulbMat = createBulbMaterial("#ffd9a0");
    const count = Math.max(5, Math.round(width / 0.34));
    addBulbRow(
      group, bulbMat,
      [-width / 2 + 0.14, 0.11, 0.13],
      [width / 2 - 0.14, 0.11, 0.13],
      count, { r: 0.045 }
    );
    addBulbRow(
      group, bulbMat,
      [-width / 2 + 0.14, 0.11, -0.13],
      [width / 2 - 0.14, 0.11, -0.13],
      count, { r: 0.045 }
    );
  }

  return { group, texture: signTex, emissiveTexture: emissiveTex };
}

/**
 * Wooden roadside picnic table (Refs #5 & #7)
 */
export function createPicnicTable({ woodColor = "#8c5733", darkColor = "#5e3820" } = {}) {
  const group = new THREE.Group();
  const topMat = createPixelMaterial(woodColor);
  const legMat = createPixelMaterial(darkColor);

  // Tabletop
  const top = createWorldBox(1.35, 0.09, 0.68, topMat);
  top.position.y = 0.66;
  group.add(top);

  // Two benches
  for (const bz of [-0.54, 0.54]) {
    const bench = createWorldBox(1.35, 0.08, 0.24, topMat);
    bench.position.set(0, 0.36, bz);
    group.add(bench);
  }

  // A-frame legs
  for (const lx of [-0.46, 0.46]) {
    const cross = createWorldBox(0.09, 0.08, 1.24, legMat);
    cross.position.set(lx, 0.3, 0);
    group.add(cross);

    const legA = createWorldBox(0.09, 0.72, 0.09, legMat);
    legA.position.set(lx, 0.34, -0.22);
    legA.rotation.x = 0.34;
    group.add(legA);

    const legB = createWorldBox(0.09, 0.72, 0.09, legMat);
    legB.position.set(lx, 0.34, 0.22);
    legB.rotation.x = -0.34;
    group.add(legB);
  }

  return group;
}

/**
 * Plastic / metal patio lawn chair (Refs #5 & #7)
 */
export function createLawnChair({ seatColor = "#e6e8ea", frameColor = "#d0d4d9" } = {}) {
  const group = new THREE.Group();
  const seatMat = createPixelMaterial(seatColor);
  const frameMat = createPixelMaterial(frameColor);

  const seat = createWorldBox(0.52, 0.08, 0.48, seatMat);
  seat.position.set(0, 0.36, 0);
  group.add(seat);

  const back = createWorldBox(0.52, 0.46, 0.08, seatMat);
  back.position.set(0, 0.6, -0.21);
  back.rotation.x = -0.15;
  group.add(back);

  // Side arms / legs
  for (const sx of [-0.26, 0.26]) {
    const arm = createWorldBox(0.07, 0.48, 0.48, frameMat);
    arm.position.set(sx, 0.26, 0);
    group.add(arm);
  }

  return group;
}

/**
 * Industrial / storage barrel (Refs #2 & #3)
 */
export function createBarrel({ color = "#2c7a73" } = {}) {
  const group = new THREE.Group();
  const mat = createPixelMaterial(color);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.74, 10), mat);
  body.position.y = 0.37;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  return group;
}

/**
 * Stack of wooden crates / storage boxes (Refs #2, #4, #5, #7)
 */
export function createCrateStack({ colorA = "#9e6b43", colorB = "#7c5233" } = {}) {
  const group = new THREE.Group();
  const c1 = createWorldBox(0.52, 0.48, 0.52, createPixelMaterial(colorA));
  c1.position.set(0, 0.24, 0);
  group.add(c1);

  const c2 = createWorldBox(0.46, 0.42, 0.46, createPixelMaterial(colorB));
  c2.position.set(0.52, 0.21, 0.06);
  group.add(c2);

  const c3 = createWorldBox(0.44, 0.4, 0.44, createPixelMaterial(colorA));
  c3.position.set(0.18, 0.68, -0.02);
  c3.rotation.y = 0.14;
  group.add(c3);

  return group;
}

/**
 * Deck-mounted basketball hoop (Ref #3 Bayou Stilt Cabin)
 */
export function createBasketballHoop() {
  const group = new THREE.Group();
  const board = createWorldBox(0.84, 0.62, 0.07, createPixelMaterial("#eef0f2"));
  board.position.y = 0.31;
  group.add(board);

  const innerBox = createWorldBox(0.32, 0.24, 0.09, createPixelMaterial("#d94c34"));
  innerBox.position.set(0, 0.2, 0.01);
  group.add(innerBox);

  const rim = createWorldBox(0.32, 0.06, 0.3, createPixelMaterial("#e36129"));
  rim.position.set(0, 0.12, 0.18);
  group.add(rim);

  const net = createWorldBox(0.24, 0.24, 0.22, createPixelMaterial("#e6e8ea"));
  net.position.set(0, -0.02, 0.18);
  group.add(net);

  return group;
}

/**
 * Satellite dish (Refs #3 & #4)
 */
export function createSatelliteDish() {
  const group = new THREE.Group();
  const poleMat = createPixelMaterial("#383e46");
  const dishMat = createPixelMaterial("#d8dce0");

  const pole = createWorldBox(0.08, 0.45, 0.08, poleMat);
  pole.position.y = 0.22;
  group.add(pole);

  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.12, 0.14, 10), dishMat);
  dish.position.set(0, 0.52, 0.08);
  dish.rotation.x = 0.9;
  dish.castShadow = true;
  group.add(dish);

  return group;
}

/**
 * Backyard clothesline with hanging laundry (Ref #3)
 */
export function createClothesline() {
  const group = new THREE.Group();
  const woodMat = createPixelMaterial("#7e6148");
  const lineMat = createPixelMaterial("#2c3036");

  for (const sx of [-1.05, 1.05]) {
    const post = createWorldBox(0.1, 1.25, 0.1, woodMat);
    post.position.set(sx, 0.62, 0);
    group.add(post);
  }

  const wire = createWorldBox(2.15, 0.04, 0.04, lineMat);
  wire.position.set(0, 1.16, 0);
  group.add(wire);

  const cloths = [
    [-0.55, 0.42, 0.52, "#e8dfd0"],
    [0.0, 0.38, 0.44, "#c96e63"],
    [0.52, 0.46, 0.56, "#f0d484"],
  ];
  for (const [cx, cw, ch, col] of cloths) {
    const cloth = createWorldBox(cw, ch, 0.05, createPixelMaterial(col));
    cloth.position.set(cx, 1.14 - ch * 0.5, 0);
    group.add(cloth);
  }

  return group;
}

/**
 * Wooden picket fence run along local X axis (Refs #1 & #5)
 * Includes a 2-level LOD: detailed individual pickets close up (`userData.lodNear`)
 * and a single clean solid low-wall strip at medium/far range (`userData.lodFar`)
 * to prevent distant pixel static and cut draw calls by ~94%.
 */
export function createPicketFence(length = 3.2, color = "#cfc4ae") {
  const group = new THREE.Group();
  group.userData.picketFence = true;
  const mat = createPixelMaterial(color);

  const detail = new THREE.Group();
  const railTop = createWorldBox(length, 0.06, 0.05, mat);
  railTop.position.y = 0.58;
  railTop.castShadow = false;
  detail.add(railTop);

  const railBot = createWorldBox(length, 0.06, 0.05, mat);
  railBot.position.y = 0.22;
  railBot.castShadow = false;
  detail.add(railBot);

  const count = Math.max(4, Math.floor(length / 0.24));
  for (let i = 0; i <= count; i++) {
    const x = -length * 0.5 + (i / count) * length;
    const picket = createWorldBox(0.14, 0.78, 0.05, mat);
    picket.position.set(x, 0.39, 0.03);
    picket.castShadow = false;
    detail.add(picket);
  }
  group.add(detail);

  // Far LOD: single solid strip mesh (no high-frequency picket shimmer at distance)
  const lodStrip = createWorldBox(length, 0.68, 0.08, mat);
  lodStrip.position.set(0, 0.34, 0.02);
  lodStrip.castShadow = false;
  lodStrip.visible = false;
  group.add(lodStrip);

  group.userData.lodNear = detail;
  group.userData.lodFar = lodStrip;
  return group;
}

/**
 * Roadside trash can (Refs #5 & #7)
 */
export function createTrashCan(color = "#2e5c4e") {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.19, 0.66, 8),
    createPixelMaterial(color)
  );
  body.position.y = 0.33;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.08, 8),
    createPixelMaterial("#23292e")
  );
  lid.position.y = 0.68;
  lid.castShadow = true;
  group.add(lid);

  return group;
}

/**
 * Streetlight pole (Refs #1 & #7)
 */
export function createStreetlight(poleColor = "#2a3542") {
  const group = new THREE.Group();
  const poleMat = createPixelMaterial(poleColor);
  const lampMat = createPixelMaterial("#f5f2dc");

  const pole = createWorldBox(0.14, 3.6, 0.14, poleMat);
  pole.position.y = 1.8;
  group.add(pole);

  const arm = createWorldBox(1.1, 0.1, 0.1, poleMat);
  arm.position.set(0.5, 3.55, 0);
  group.add(arm);

  const head = createWorldBox(0.42, 0.12, 0.22, poleMat);
  head.position.set(1.05, 3.5, 0);
  group.add(head);

  const bulb = createWorldBox(0.32, 0.07, 0.16, lampMat);
  bulb.position.set(1.05, 3.43, 0);
  group.add(bulb);

  return group;
}
