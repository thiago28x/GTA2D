import * as THREE from "three";
import {
  createCorrugatedTexture,
  createConcreteTexture,
  createWoodPlankTexture,
  createPixelMaterial,
} from "../textures.js";
import { createSignPanel } from "../world-sign.js";
import { createWorldBox, createGableRoof, createLeanToRoof } from "../geometry.js";
import { REDBAN_PERSONNEL_DOOR } from "../../shared/service-exterior-entries.js";
import { createWindow, createFrontDoor, createRoofVent, createBarrel, createTrashCan, createGlowMaterial } from "../props.js";

/**
 * Compact 5x7 pixel-art bitmap glyphs for 3D extruded rooftop block letters.
 */
const BLOCK_FONT_5X7 = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

/**
 * Builds bold 3D voxel-extruded rooftop block letters facing +X,
 * mounted on dark steel horizontal rails and roof struts.
 */
function create3DRooftopLetters(text = "REDBAN", {
  letterColor = "#de3b2a",
  sideColor = "#7a1b13",
  frameColor = "#242830",
  pixelSize = 0.145,
  depth = 0.18,
} = {}) {
  const group = new THREE.Group();
  const word = String(text || "REDBAN").toUpperCase().slice(0, 10);
  const frontMat = createGlowMaterial(letterColor, { emissive: "#ffd1a0", intensity: 1.35 });
  const backMat = createPixelMaterial(sideColor);
  const steelMat = createPixelMaterial(frameColor);

  const charCols = 5;
  const gapCols = 1.4;
  const totalCols = word.length * charCols + Math.max(0, word.length - 1) * gapCols;
  const totalZ = totalCols * pixelSize;
  const totalH = 7 * pixelSize;

  // Steel backing rails behind the letters (running along Z)
  for (const ry of [totalH * 0.22, totalH * 0.78]) {
    const rail = createWorldBox(0.08, 0.08, totalZ + 0.35, steelMat);
    rail.position.set(-depth * 0.5 - 0.04, ry, 0);
    group.add(rail);
  }

  // Vertical support struts down into the roof slope
  const strutCount = Math.max(3, Math.ceil(word.length * 0.7));
  for (let i = 0; i < strutCount; i++) {
    const t = strutCount === 1 ? 0.5 : i / (strutCount - 1);
    const sz = -totalZ * 0.44 + t * totalZ * 0.88;
    const strut = createWorldBox(0.09, totalH + 0.55, 0.09, steelMat);
    strut.position.set(-depth * 0.5 - 0.06, totalH * 0.5 - 0.25, sz);
    group.add(strut);
  }

  // Letters read left-to-right when viewed from +X (so left = +Z, right = -Z)
  let colOffset = 0;
  for (const ch of word) {
    const glyph = BLOCK_FONT_5X7[ch] || BLOCK_FONT_5X7[" "];
    for (let r = 0; r < 7; r++) {
      // Merge consecutive '1's in a row to keep draw calls low and edges crisp
      let c = 0;
      while (c < 5) {
        if (glyph[r][c] === "1") {
          let runEnd = c;
          while (runEnd + 1 < 5 && glyph[r][runEnd + 1] === "1") runEnd++;
          const runLen = runEnd - c + 1;
          const segZ = runLen * pixelSize + 0.01;
          const centerCol = colOffset + c + runLen * 0.5;
          const zPos = totalZ * 0.5 - centerCol * pixelSize;
          const yPos = (6 - r + 0.5) * pixelSize;

          // Dark extruded backing
          const backBox = createWorldBox(depth, pixelSize + 0.012, segZ, backMat);
          backBox.position.set(-0.02, yPos, zPos);
          group.add(backBox);

          // Bright red front face
          const frontBox = createWorldBox(0.05, pixelSize + 0.012, segZ, frontMat);
          frontBox.position.set(depth * 0.5, yPos, zPos);
          group.add(frontBox);

          c = runEnd + 1;
        } else {
          c++;
        }
      }
    }
    colOffset += charCols + gapCols;
  }

  return group;
}

/**
 * Builds a lofted V-hull BufferGeometry with a sharp tapered bow, chined sides,
 * gentle sheer rise toward the prow, and flat transom stern.
 * Bow points +X, stern at -X, keel at y=0.
 */
function buildLoftedHullGeometry(sections) {
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a, b, c, d) => {
    pushTri(a, b, c);
    pushTri(a, c, d);
  };

  // Profile per section: 5 points from port gunwale (-Z) around keel to starboard gunwale (+Z)
  const rings = sections.map((s) => [
    [s.x, s.yG, -s.halfW],   // 0: port gunwale
    [s.x, s.yC, -s.chineW],  // 1: port chine
    [s.x, s.yK, 0],          // 2: keel
    [s.x, s.yC, s.chineW],   // 3: starboard chine
    [s.x, s.yG, s.halfW],    // 4: starboard gunwale
  ]);

  // Hull sides & V-bottom quads between consecutive sections (outward normals)
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let j = 0; j < 4; j++) {
      pushQuad(r0[j], r1[j], r1[j + 1], r0[j + 1]);
    }
  }

  // Flat transom stern cap at rings[0] (facing -X)
  const stern = rings[0];
  const sternTopCenter = [sections[0].x, sections[0].yG, 0];
  pushTri(sternTopCenter, stern[1], stern[0]);
  pushTri(sternTopCenter, stern[2], stern[1]);
  pushTri(sternTopCenter, stern[3], stern[2]);
  pushTri(sternTopCenter, stern[4], stern[3]);

  // Bow stem cap at rings[last] (facing +X)
  const bow = rings[rings.length - 1];
  const bowTopCenter = [sections[sections.length - 1].x, sections[sections.length - 1].yG, 0];
  pushTri(bowTopCenter, bow[0], bow[1]);
  pushTri(bowTopCenter, bow[1], bow[2]);
  pushTri(bowTopCenter, bow[2], bow[3]);
  pushTri(bowTopCenter, bow[3], bow[4]);

  // Top deck surface (facing +Y)
  for (let i = 0; i < rings.length - 1; i++) {
    pushQuad(rings[i][0], rings[i][4], rings[i + 1][4], rings[i + 1][0]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek 2D-extruded tapered deck/cockpit shape matching the boat's planform.
 */
function buildTaperedDeckMesh(length, beam, height, inset, material) {
  const L = length - inset * 2;
  const B = Math.max(0.12, beam - inset * 2);
  const shape = new THREE.Shape();
  shape.moveTo(-L * 0.5, -B * 0.42);
  shape.lineTo(-L * 0.14, -B * 0.48);
  shape.lineTo(L * 0.16, -B * 0.44);
  shape.lineTo(L * 0.36, -B * 0.25);
  shape.lineTo(L * 0.5, 0);
  shape.lineTo(L * 0.36, B * 0.25);
  shape.lineTo(L * 0.16, B * 0.44);
  shape.lineTo(-L * 0.14, B * 0.48);
  shape.lineTo(-L * 0.5, B * 0.42);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  // Rotate so shape XY lies in XZ plane and extrusion goes +Y
  geo.rotateX(-Math.PI * 0.5);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Proper sleek coastal motorboat / skiff with lofted V-hull, pointed bow,
 * colored sheer stripe, cockpit, sloped windshield, and outboard motor.
 * Local origin: bottom-center, bow pointing +X.
 */
export function createBoatHull({
  length = 2.75,
  beam = 1.05,
  hullColor = "#f0f2f4",
  trimColor = "#356c8f",
  deckColor = "#d9c6a3",
  withCradle = false,
} = {}) {
  const group = new THREE.Group();
  const hullMat = createPixelMaterial(hullColor);
  const trimMat = createPixelMaterial(trimColor);
  const deckMat = createPixelMaterial(deckColor);
  const seatMat = createPixelMaterial("#ede8dc");
  const glassMat = createPixelMaterial("#2c4c63");
  const motorMat = createPixelMaterial("#262b33");

  const yOff = withCradle ? 0.3 : 0;

  if (withCradle) {
    const woodMat = createPixelMaterial("#6e472b");
    for (const cx of [-length * 0.26, length * 0.18]) {
      const stand = createWorldBox(0.14, 0.32, beam * 0.78, woodMat);
      stand.position.set(cx, 0.16, 0);
      group.add(stand);
    }
    const runner = createWorldBox(length * 0.58, 0.08, 0.12, woodMat);
    runner.position.set(-length * 0.04, 0.06, 0);
    group.add(runner);
  }

  // 5-station lofted V-hull with sharp pointed bow and sheer rise
  const sections = [
    { x: -length * 0.5,  halfW: beam * 0.44, chineW: beam * 0.34, yK: 0.0,  yC: 0.14, yG: 0.44 },
    { x: -length * 0.15, halfW: beam * 0.50, chineW: beam * 0.38, yK: 0.0,  yC: 0.13, yG: 0.46 },
    { x:  length * 0.16, halfW: beam * 0.46, chineW: beam * 0.31, yK: 0.02, yC: 0.16, yG: 0.50 },
    { x:  length * 0.36, halfW: beam * 0.26, chineW: beam * 0.14, yK: 0.10, yC: 0.24, yG: 0.55 },
    { x:  length * 0.50, halfW: 0.02,        chineW: 0.01,        yK: 0.26, yC: 0.36, yG: 0.59 },
  ];

  const hullMesh = new THREE.Mesh(buildLoftedHullGeometry(sections), hullMat);
  hullMesh.position.y = yOff;
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // Colored sheer / gunwale trim band wrapping the upper hull
  const stripeSections = sections.map((s) => ({
    x: s.x,
    halfW: s.halfW + 0.018,
    chineW: s.halfW + 0.014,
    yK: s.yG - 0.11,
    yC: s.yG - 0.11,
    yG: s.yG - 0.01,
  }));
  const stripeMesh = new THREE.Mesh(buildLoftedHullGeometry(stripeSections), trimMat);
  stripeMesh.position.y = yOff;
  stripeMesh.castShadow = true;
  group.add(stripeMesh);

  // Tapered cockpit deck pad
  const deckMesh = buildTaperedDeckMesh(length * 0.92, beam * 0.88, 0.05, 0.04, deckMat);
  deckMesh.position.set(-length * 0.02, yOff + 0.45, 0);
  group.add(deckMesh);

  // Sloped wrap-around windshield + helm console
  const consoleBox = createWorldBox(0.32, 0.22, beam * 0.5, seatMat);
  consoleBox.position.set(length * 0.04, yOff + 0.56, 0);
  group.add(consoleBox);

  const windshield = createWorldBox(0.18, 0.24, beam * 0.58, glassMat);
  windshield.position.set(length * 0.09, yOff + 0.68, 0);
  windshield.rotation.z = 0.42;
  group.add(windshield);

  // Aft bench seat
  const bench = createWorldBox(0.28, 0.16, beam * 0.62, seatMat);
  bench.position.set(-length * 0.32, yOff + 0.54, 0);
  group.add(bench);

  // Compact outboard motor on the stern transom (-X)
  const motorHead = createWorldBox(0.26, 0.24, 0.2, motorMat);
  motorHead.position.set(-length * 0.5 - 0.12, yOff + 0.46, 0);
  group.add(motorHead);

  const motorShaft = createWorldBox(0.1, 0.36, 0.08, motorMat);
  motorShaft.position.set(-length * 0.5 - 0.1, yOff + 0.22, 0);
  group.add(motorShaft);

  return group;
}

/**
 * Small orange marina forklift (like the one parked by the office in reference art/brian.png).
 */
function createForklift() {
  const group = new THREE.Group();
  const bodyMat = createPixelMaterial("#e35e2b");
  const darkMat = createPixelMaterial("#262b33");
  const wheelMat = createPixelMaterial("#1c1f24");

  // Chassis
  const body = createWorldBox(0.95, 0.52, 0.72, bodyMat);
  body.position.set(0, 0.42, 0);
  group.add(body);

  // Roll cage / overhead guard
  for (const [px, pz] of [[-0.36, -0.3], [-0.36, 0.3], [0.22, -0.3], [0.22, 0.3]]) {
    const post = createWorldBox(0.06, 0.72, 0.06, darkMat);
    post.position.set(px, 1.0, pz);
    group.add(post);
  }
  const roof = createWorldBox(0.72, 0.06, 0.68, darkMat);
  roof.position.set(-0.07, 1.36, 0);
  group.add(roof);

  // Front mast & forks (pointing +X)
  for (const fz of [-0.2, 0.2]) {
    const mast = createWorldBox(0.08, 1.45, 0.08, darkMat);
    mast.position.set(0.52, 0.78, fz);
    group.add(mast);

    const fork = createWorldBox(0.78, 0.05, 0.09, darkMat);
    fork.position.set(0.92, 0.16, fz);
    group.add(fork);
  }

  // Wheels
  for (const [wx, wz] of [[-0.32, -0.38], [-0.32, 0.38], [0.3, -0.38], [0.3, 0.38]]) {
    const wheel = createWorldBox(0.28, 0.28, 0.12, wheelMat);
    wheel.position.set(wx, 0.14, wz);
    group.add(wheel);
  }

  return group;
}

/**
 * Framed rectangular flat sign board (facing +X or +Z).
 */
function createFramedSign(text, width, height, {
  bgColor = "#f7f1e1",
  textColor = "#d93829",
  frameColor = "#3a2926",
} = {}) {
  const group = new THREE.Group();
  const frameMat = createPixelMaterial(frameColor);
  group.add(createWorldBox(width + .14, height + .14, .12, frameMat));
  const face = createSignPanel(text, width, height, { bgColor, textColor, depth: .018 });
  face.position.z = .07;
  group.add(face);

  return group;
}

/**
 * Archetype: Redban Marina & Dry-Stack Boatyard (exact copy of reference art/brian.png
 * with all "Brian's" signs replaced by "REDBAN").
 *
 * Orientation (for default isometric camera at +X, +Y, +Z):
 * - +X face (down-right): Wide warehouse front with open boat bay, giant 3D "REDBAN"
 *   rooftop sign, attached terracotta-roofed office, and boatyard apron.
 * - +Z face (down-left): Gable end wall with "REDBAN" gable sign & side roll-up door.
 * - -Z side (up-right): Attached 4-story dark-steel boat storage rack with stacked boats
 *   and framed "REDBAN" rack sign facing +X.
 */
export function buildRedbanMarina(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.marina || {};
  const signText = cfg.signText || "REDBAN";

  // Warehouse dimensions (ridge along Z so gable faces +Z and main bay faces +X)
  const w = cfg.width || 5.2;      // along X
  const d = cfg.depth || REDBAN_PERSONNEL_DOOR.depth;      // along Z
  const wallH = cfg.wallHeight || 3.1;
  const roofH = cfg.roofHeight || 1.55;
  const slabH = 0.16;

  // Center the whole compound (warehouse + attached -Z boat rack) nicely around origin
  const compound = new THREE.Group();
  compound.position.set(REDBAN_PERSONNEL_DOOR.compoundX, 0, REDBAN_PERSONNEL_DOOR.compoundZ);
  root.add(compound);

  // Procedural pixel textures
  const wallTex = createCorrugatedTexture(pal.wall || "#8eb7a6", recipe.seed + 11);
  const roofTex = createCorrugatedTexture(pal.roof || "#b8c2c6", recipe.seed + 22);
  const concreteTex = createConcreteTexture(pal.foundation || "#c2b9a7", recipe.seed + 33);
  const officeRoofTex = createCorrugatedTexture(pal.awning || "#c76b3e", recipe.seed + 44);
  textures.push(wallTex, roofTex, concreteTex, officeRoofTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const trimWhiteMat = createPixelMaterial(pal.railColor || "#eceae2");
  const trimRedMat = createPixelMaterial(pal.roofTrim || "#a84432");
  const darkInteriorMat = createPixelMaterial("#4a4259");
  const shutterMat = createPixelMaterial("#a4bdb2");
  const steelMat = createPixelMaterial("#2c313b");
  const concreteMat = createPixelMaterial(concreteTex);
  const officeRoofMat = createPixelMaterial(officeRoofTex);

  // 1. Concrete foundation plinth under warehouse
  const plinth = createWorldBox(w + 0.3, slabH, d + 0.3, concreteMat);
  plinth.position.set(0, slabH * 0.5, 0);
  compound.add(plinth);

  // 2. Main warehouse walls
  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.set(0, slabH + wallH * 0.5, 0);
  compound.add(walls);

  // Crisp white vertical corner columns & eave fascia bands
  for (const [cx, cz] of [
    [-w * 0.5, -d * 0.5],
    [w * 0.5, -d * 0.5],
    [-w * 0.5, d * 0.5],
    [w * 0.5, d * 0.5],
  ]) {
    const col = createWorldBox(0.22, wallH + 0.08, 0.22, trimWhiteMat);
    col.position.set(cx, slabH + wallH * 0.5, cz);
    compound.add(col);
  }

  // Terracotta-red upper trim accents on +X and +Z corners (as in reference)
  const frontTopBeam = createWorldBox(0.18, 0.24, d + 0.1, trimRedMat);
  frontTopBeam.position.set(w * 0.5 + 0.02, slabH + wallH - 0.12, 0);
  compound.add(frontTopBeam);

  // 3. Corrugated galvanized gable roof (ridge along Z)
  const mainRoof = createGableRoof({
    width: w,
    depth: d,
    ridgeHeight: roofH,
    overhangX: 0.36,
    overhangZ: 0.34,
    thickness: 0.16,
    roofMaterial: roofMat,
    trimMaterial: trimWhiteMat,
    gableWallMaterial: wallMat,
    ridgeAxis: "z",
  });
  mainRoof.position.set(0, slabH + wallH, 0);
  compound.add(mainRoof);

  // Subtle rusty weathered patches on the +X roof slope (matching brian.png's weathered metal roof)
  const rustMat = createPixelMaterial(pal.rustPatch || "#b5663a");
  const slopeAngle = Math.atan2(roofH, w * 0.5);
  // Project the weather plates onto the *actual* rendered sheet, rather
  // than a second approximation of the slope that intersects the sheet.
  mainRoof.updateMatrixWorld(true);
  const slopeSheet = mainRoof.children[1]; // +X sheet after the ridge-axis rotation
  const slopeNormal = new THREE.Vector3(0, 1, 0).transformDirection(slopeSheet.matrixWorld);
  const roofPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(slopeNormal,
    compound.worldToLocal(slopeSheet.localToWorld(new THREE.Vector3(0, 0.08, 0))));
  function roofYAt(x, z, clearance = 0) {
    return (clearance - roofPlane.constant - slopeNormal.x * Math.abs(x) - slopeNormal.z * z) / slopeNormal.y;
  }
  const rustPatches = [
    [1.15, -1.9, 0.85, 1.3],
    [1.65, 2.2, 0.75, 1.1],
    [0.75, 0.8, 0.6, 0.9],
  ];
  for (const [rx, rz, rw, rd] of rustPatches) {
    const patch = createWorldBox(rw, 0.02, rd, rustMat);
    patch.position.set(rx, roofYAt(rx, rz, 0.025), rz);
    patch.rotation.z = -slopeAngle;
    compound.add(patch);
  }

  // Keep roof vents out of the ridge sign and bolt them down on the two pitches.
  for (const [vx, vz] of [[1.38, -2.62], [-1.38, 2.63]]) {
    const vent = createRoofVent("#7c878f");
    vent.position.set(vx, roofYAt(vx, vz, 0.06), vz);
    compound.add(vent);
  }

  // 4. One, two-sided rooftop sign. The opaque ridge-mounted backing
  // occludes the reverse lettering instead of exposing a mirrored second
  // sign through the gaps. Both faces clear the ridge cap and roof vents.
  const roofLetters = create3DRooftopLetters(signText, {
    letterColor: "#ffad86",
    sideColor: "#7a1b13",
    frameColor: "#232730",
    pixelSize: 0.155,
    depth: 0.2,
  });
  const signBottom = slabH + wallH + roofH + 0.36;
  const signWidth = (signText.length * 5 + Math.max(0, signText.length - 1) * 1.4) * 0.155 + 0.4;
  const backboard = createWorldBox(0.32, 1.28, signWidth, createPixelMaterial("#3b2825"));
  backboard.position.set(0, signBottom + 0.545, 0);
  compound.add(backboard);
  roofLetters.name = "RedbanStreetSign";
  roofLetters.position.set(0.17, signBottom, 0);
  compound.add(roofLetters);

  const waterLetters = roofLetters.clone(true);
  waterLetters.name = "RedbanWaterSign";
  waterLetters.position.x = -0.17;
  waterLetters.rotation.y = Math.PI;
  compound.add(waterLetters);

  // 5. Front (+X) wide open boat bay
  const bayW = 3.55;
  const bayH = 2.48;
  const bayZ = 0.55;

  // Dark recessed interior opening
  const bayOpening = createWorldBox(0.18, bayH, bayW, darkInteriorMat);
  bayOpening.position.set(w * 0.5 - 0.04, slabH + bayH * 0.5, bayZ);
  compound.add(bayOpening);

  // Partially raised roll-up door at top of bay
  const bayHeader = createWorldBox(0.22, 0.34, bayW + 0.16, trimWhiteMat);
  bayHeader.position.set(w * 0.5 + 0.02, slabH + bayH + 0.14, bayZ);
  compound.add(bayHeader);
  const bayLight = createWorldBox(0.16, 0.08, 1.16, createGlowMaterial("#d9b38a", { emissive: "#ffd097", intensity: 1.35 }));
  bayLight.position.set(w * 0.5 + 0.12, slabH + bayH + 0.04, bayZ);
  compound.add(bayLight);

  // Flanking bay framing pillars
  for (const side of [-1, 1]) {
    const jamb = createWorldBox(0.2, bayH + 0.2, 0.18, trimWhiteMat);
    jamb.position.set(w * 0.5 + 0.02, slabH + bayH * 0.5, bayZ + side * (bayW * 0.5 + 0.09));
    compound.add(jamb);
  }

  // 6. Left Gable End (+Z face): "REDBAN" gable sign & side roll-up garage door
  const gableSign = createFramedSign(signText, 1.95, 0.52, {
    bgColor: "#faf4e4",
    textColor: "#d93829",
    borderColor: "#a83226",
    frameColor: "#eceae2",
    textures,
  });
  gableSign.position.set(0, slabH + wallH + 0.58, d * 0.5 + 0.08);
  compound.add(gableSign);

  // Side roll-up garage door on +Z wall
  const sideDoorW = 2.15;
  const sideDoorH = 2.2;
  const sideDoorFrame = createWorldBox(sideDoorW + 0.22, sideDoorH + 0.14, 0.14, trimWhiteMat);
  sideDoorFrame.position.set(0.3, slabH + sideDoorH * 0.5, d * 0.5 + 0.02);
  compound.add(sideDoorFrame);

  const sideDoor = createWorldBox(sideDoorW, sideDoorH, 0.1, shutterMat);
  sideDoor.position.set(0.3, slabH + sideDoorH * 0.5, d * 0.5 + 0.06);
  compound.add(sideDoor);

  for (let ry = 0.38; ry < sideDoorH - 0.15; ry += 0.36) {
    const rib = createWorldBox(sideDoorW - 0.08, 0.04, 0.13, trimWhiteMat);
    rib.position.set(0.3, slabH + ry, d * 0.5 + 0.07);
    compound.add(rib);
  }

  // Signed personnel entry beside the vehicle shutter. The private hangar
  // visit uses this ordinary pedestrian door rather than its loading bay.
  const pedestrianDoor=createFrontDoor({
    width:1.02,height:2.08,doorColor:"#526663",frameColor:"#eceae2",hasAwning:false,
  });
  pedestrianDoor.position.set(REDBAN_PERSONNEL_DOOR.x,slabH,d*.5);
  compound.add(pedestrianDoor);
  const entryLight=createWorldBox(.65,.13,.14,createGlowMaterial("#ded2b6",{emissive:"#ffd39b",intensity:.65}));
  entryLight.position.set(REDBAN_PERSONNEL_DOOR.x,slabH+2.32,d*.5+.12);
  compound.add(entryLight);
  const entrySign = createFramedSign("OFFICE",1.03,.30,{
    bgColor:"#eceae2",textColor:"#374c4d",borderColor:"#374c4d",frameColor:"#eceae2",textures,
  });
  entrySign.position.set(REDBAN_PERSONNEL_DOOR.x,slabH+2.62,d*.5+.065);
  compound.add(entrySign);

  // 7. Attached Small Terracotta-Roofed Office / Booth on front-right (+X, -Z) corner
  const offW = 1.95;
  const offD = 2.05;
  const offH = 2.05;
  const offX = w * 0.5 + offW * 0.5 - 0.12;
  const offZ = -d * 0.5 + offD * 0.5 + 0.35;

  const offWalls = createWorldBox(offW, offH, offD, wallMat);
  offWalls.position.set(offX, slabH + offH * 0.5, offZ);
  compound.add(offWalls);

  // Office white corner trim
  for (const [ox, oz] of [
    [offW * 0.5, -offD * 0.5],
    [offW * 0.5, offD * 0.5],
  ]) {
    const col = createWorldBox(0.14, offH + 0.04, 0.14, trimWhiteMat);
    col.position.set(offX + ox, slabH + offH * 0.5, offZ + oz);
    compound.add(col);
  }

  // Office sloped terracotta corrugated roof (sloping toward +X)
  const offRoof = createLeanToRoof({
    width: offD + 0.36,
    depth: offW + 0.36,
    slopeDrop: 0.38,
    thickness: 0.1,
    roofMaterial: officeRoofMat,
    trimMaterial: trimWhiteMat,
  });
  offRoof.rotation.y = Math.PI * 0.5;
  offRoof.position.set(offX, slabH + offH, offZ);
  compound.add(offRoof);

  // Office 4-pane window on +X front face
  const offWin = createWindow({
    width: 0.85,
    height: 0.78,
    frameColor: "#eceae2",
    mullionColor: "#eceae2",
    glassColor: "#2e546b",
  });
  offWin.rotation.y = Math.PI * 0.5;
  offWin.position.set(offX + offW * 0.5 + 0.01, slabH + 1.18, offZ);
  compound.add(offWin);

  // Office side window on +Z face
  const offSideWin = createWindow({
    width: 0.72,
    height: 0.72,
    frameColor: "#eceae2",
    mullionColor: "#eceae2",
    glassColor: "#2e546b",
  });
  offSideWin.position.set(offX + 0.15, slabH + 1.18, offZ + offD * 0.5 + 0.01);
  compound.add(offSideWin);

  // Small barrel & trash can beside the office
  const trash = createTrashCan("#2e6157");
  trash.position.set(offX - 0.65, slabH, offZ + offD * 0.5 + 0.38);
  compound.add(trash);

  // 8. Attached 4-Story Steel Boat Storage Rack (Dry Stack) on -Z side of warehouse
  const rackW = 4.6;   // along X
  const rackD = 4.5;   // along Z
  const rackH = 4.55;
  const rackCenterX = 0.2;
  const rackCenterZ = -d * 0.5 - rackD * 0.5 - 0.15;

  // Rack concrete pad
  const rackPad = createWorldBox(rackW + 0.3, slabH, rackD + 0.3, concreteMat);
  rackPad.position.set(rackCenterX, slabH * 0.5, rackCenterZ);
  compound.add(rackPad);

  // Vertical steel columns (3 along X, 3 along Z -> 2 bays)
  const colXs = [rackCenterX - rackW * 0.5, rackCenterX, rackCenterX + rackW * 0.5];
  const colZs = [rackCenterZ - rackD * 0.5, rackCenterZ, rackCenterZ + rackD * 0.5];
  for (const cx of colXs) {
    for (const cz of colZs) {
      const post = createWorldBox(0.18, rackH, 0.18, steelMat);
      post.position.set(cx, slabH + rackH * 0.5, cz);
      compound.add(post);
    }
  }

  // Horizontal steel beams for 4 rack tiers
  const tierHeights = [1.05, 2.15, 3.25, 4.35];
  for (const ty of tierHeights) {
    // Beams along Z
    for (const cx of colXs) {
      const zBeam = createWorldBox(0.14, 0.14, rackD + 0.12, steelMat);
      zBeam.position.set(cx, slabH + ty, rackCenterZ);
      compound.add(zBeam);
    }
    // Beams along X
    for (const cz of colZs) {
      const xBeam = createWorldBox(rackW + 0.12, 0.14, 0.14, steelMat);
      xBeam.position.set(rackCenterX, slabH + ty, cz);
      compound.add(xBeam);
    }
  }

  // Stacked boats resting inside the steel rack bays!
  const rackBoats = [
    // [tierIndex, bayZOffset, hullColor, trimColor]
    [0, -1.05, "#eef1f4", "#2e5c82"],
    [0, 1.05, "#e8edf0", "#c94b38"],
    [1, -1.05, "#2f3d4d", "#d9c6a3"],
    [1, 1.05, "#eef1f4", "#318264"],
    [2, -1.05, "#dce6eb", "#2c4c63"],
    [2, 1.05, "#f2eee4", "#3b6e8c"],
    [3, -1.05, "#eef1f4", "#485468"],
  ];
  for (const [tierIdx, bz, hullCol, trimCol] of rackBoats) {
    const boat = createBoatHull({
      length: 3.7,
      beam: 1.22,
      hullColor: hullCol,
      trimColor: trimCol,
    });
    boat.position.set(rackCenterX + 0.1, slabH + tierHeights[tierIdx] + 0.06, rackCenterZ + bz);
    compound.add(boat);
  }

  // Framed "REDBAN" sign mounted on the +X front face of the boat storage rack
  const rackSign = createFramedSign(signText, 3.6, 0.88, {
    bgColor: "#faf4e4",
    textColor: "#d93829",
    borderColor: "#a83226",
    frameColor: "#2c313b",
    textures,
  });
  rackSign.rotation.y = Math.PI * 0.5;
  rackSign.position.set(rackCenterX + rackW * 0.5 + 0.12, slabH + 2.75, rackCenterZ);
  compound.add(rackSign);

  // 9. Boatyard concrete apron & foreground props (forklift + boats on cradles)
  if (recipe.features?.yardBase !== false) {
    const yardW = 4.8;
    const yardD = d + rackD + 0.5;
    const yard = createWorldBox(yardW, 0.1, yardD, concreteMat);
    yard.position.set(w * 0.5 + yardW * 0.5 + 0.05, 0.05, -rackD * 0.5);
    compound.add(yard);

    // Orange forklift parked near the office & boat rack
    const forklift = createForklift();
    forklift.position.set(offX + 1.45, 0.1, offZ - 0.1);
    forklift.rotation.y = -Math.PI * 0.35;
    compound.add(forklift);

    // Boat on wooden blocks near front-left corner of warehouse
    const yardBoat1 = createBoatHull({
      length: 2.9,
      beam: 1.08,
      hullColor: "#b87344",
      trimColor: "#6e4226",
      deckColor: "#e6d8be",
      withCradle: true,
    });
    yardBoat1.position.set(w * 0.5 + 1.1, 0.1, d * 0.5 - 0.45);
    yardBoat1.rotation.y = Math.PI * 0.12;
    compound.add(yardBoat1);

    // White/blue skiff parked in the yard
    const yardBoat2 = createBoatHull({
      length: 3.1,
      beam: 1.12,
      hullColor: "#e6f0f2",
      trimColor: "#3a7ca5",
      withCradle: true,
    });
    yardBoat2.position.set(w * 0.5 + 2.8, 0.1, 1.4);
    yardBoat2.rotation.y = Math.PI * 0.48;
    compound.add(yardBoat2);

    // Marine barrel near the boat bay
    const barrel = createBarrel({ color: "#2c7a73" });
    barrel.position.set(w * 0.5 + 0.55, 0.1, bayZ + bayW * 0.5 + 0.55);
    compound.add(barrel);
  }

  return root;
}
