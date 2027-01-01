import { TRAVIS_MOTORHOME_ENTRY } from "../../shared/travis-interior-layout.js";
import * as THREE from "three";
import { createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";
import { createWorldBox } from "../geometry.js";
import { createGlowMaterial } from "../props.js";

function palette(spec) {
  return Object.fromEntries(Object.entries(spec).map(([key, color]) => [key, createPixelMaterial(color)]));
}

function box(group, mat, size, at) {
  const mesh = createWorldBox(...size, mat);
  mesh.position.set(...at);
  group.add(mesh);
  return mesh;
}

function round(group, mat, r, length, at, axis = "y", sides = 10, top = r) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, r, length, sides), mat);
  mesh.position.set(...at);
  if (axis === "x") mesh.rotation.z = Math.PI / 2;
  if (axis === "z") mesh.rotation.x = Math.PI / 2;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function panel(group, mat, points, doubleSide = false) {
  const positions = [];
  for (let i = 1; i < points.length - 1; i++) {
    positions.push(...points[0], ...points[i], ...points[i + 1]);
    if (doubleSide) positions.push(...points[0], ...points[i + 1], ...points[i]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function light(color) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false });
}

function sign(group, text, width, height, x, y, z, textColor, bgColor) {
  const face = createSignPanel(text, width, height, { textColor, bgColor, depth: .014 });
  face.position.set(x, y, z);
  group.add(face);
}

function motorhomeShell(group, m) {
  // Chamfered Class A body loft: low squared ends, curved roof shoulders,
  // and a raked windshield over a flat-front 1970s grille.
  const sections = [
    [-5.10, .84, 3.54, 1.78], [-4.88, .74, 3.91, 1.96],
    [-4.30, .71, 4.05, 2], [4.30, .71, 4.05, 2],
    [4.77, .77, 3.75, 1.96], [5.10, .82, 2.82, 1.82],
  ];
  const rings = sections.map(([x, low, high, z]) => [
    [x, low, -z + .18], [x, low + .20, -z], [x, high - .28, -z], [x, high, -z + .30],
    [x, high, z - .30], [x, high - .28, z], [x, low + .20, z], [x, low, z - .18],
  ]);
  const faces = [m.skirt, m.cream, m.cream, m.roof, m.cream, m.cream, m.skirt, m.cladding];
  // One mesh per finish rather than a draw call per panel.
  const buckets = new Map();
  function quad(mat, a, b, c, d) {
    const verts = buckets.get(mat) ?? [];
    verts.push(...a, ...b, ...c, ...a, ...c, ...d);
    buckets.set(mat, verts);
  }
  for (let i = 1; i < rings.length; i++) {
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8;
      quad(faces[j], rings[i - 1][j], rings[i - 1][k], rings[i][k], rings[i][j]);
    }
  }
  for (const [index, reverse] of [[0, true], [rings.length - 1, false]]) {
    const r = reverse ? rings[index].slice().reverse() : rings[index];
    const p = buckets.get(m.cream);
    for (let i = 1; i < 7; i++) p.push(...r[0], ...r[i], ...r[i + 1]);
  }
  for (const [mat, verts] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const surface = new THREE.Mesh(geo, mat);
    surface.castShadow = surface.receiveShadow = true;
    group.add(surface);
  }
}

export function buildTravisMotorhome() {
  const g = new THREE.Group();
  const m = palette({
    roof: "#d0c8ad", cream: "#dbc69c", skirt: "#8a6749", cladding: "#483a36",
    sienna: "#a84928", mustard: "#ce8a3e", pale: "#f1deab", glass: "#263b44",
    reflection: "#749098", rubber: "#29272b", hub: "#958f7c", steel: "#626973",
    rust: "#88503a", darkRust: "#613e31", wood: "#796448", fadedGreen: "#63836d",
    yard: "#736955", ruby: "#a84036", linen: "#b9a781",
  });
  // Shell winding is explicit; two-sided cladding is useful for thin panels.
  for (const name of ["cream", "roof", "skirt", "cladding"]) m[name].side = THREE.DoubleSide;
  motorhomeShell(g, m);
  g.userData.supportSize = [10.2, 4];

  for (const s of [-1, 1]) {
    const z = s * 2.008;
    // Low two-tone coach stripe and polished trim keep this distinct from
    // the park's normal trailers even in the game's low-res night palette.
    box(g, m.sienna, [8.78, .46, .033], [.04, 1.35, z]);
    box(g, m.mustard, [8.78, .20, .039], [.04, 1.64, z]);
    box(g, m.pale, [9.2, .06, .05], [.02, 1.88, z]);
    box(g, m.steel, [8.9, .075, .06], [0, 3.76, z * .966]);

    const windows = s > 0 ? [[-3.12, 1.53], [-1.26, 1.51], [3.36, 1.46]]
      : [[-3.15, 1.62], [-1.22, 1.63], [.74, 1.43], [3.35, 1.46]];
    for (const [x, w] of windows) {
      box(g, m.rubber, [w, .94, .059], [x, 2.78, z]);
      box(g, m.glass, [w - .13, .81, .066], [x, 2.78, z + s * .018]);
      box(g, m.reflection, [w * .49, .095, .071], [x - w * .16, 3.02, z + s * .022]);
      box(g, m.steel, [.052, .83, .072], [x, 2.78, z + s * .024]);
      if (x < 0) box(g, m.linen, [.24, .71, .077], [x + w * .35, 2.76, z + s * .026]);
    }

    for (const x of [-3.05, 3.12]) {
      const wz = s * 1.87;
      round(g, m.rubber, .65, .37, [x, .66, wz], "z", 14);
      round(g, m.hub, .325, .075, [x, .66, s * 2.069], "z", 10);
      round(g, m.steel, .135, .082, [x, .66, s * 2.11], "z", 9);
      // Black folded top lip hints at a wheel well without cutting the body
      // into dozens of tiny polygons.
      for (let a = 0; a < 5; a++) {
        const t = (a + .5) * Math.PI / 5;
        const lip = box(g, m.rubber, [.38, .105, .07], [x + Math.cos(t) * .69, .65 + Math.sin(t) * .69, z + s * .04]);
        lip.rotation.z = t - Math.PI / 2;
      }
    }

    for (const [i, x] of [-4.08, -2.44, -.85, 1.76, 4.09].entries()) {
      const y = .88 + ((i * 7) % 3) * .09;
      const rz = z + s * .045;
      box(g, m.rust, [.31 + .05 * (i % 3), .14, .012], [x, y, rz]);
      box(g, m.darkRust, [.13, .095, .016], [x + .11, y - .062, rz]);
    }
  }

  // Front at +X; windshield panes lie in the sloped end cap.
  for (const s of [-1, 1]) {
    const zs = [s * .075, s * 1.52];
    const glass = [[5.081, 2.97, zs[0]], [5.081, 2.97, zs[1]],
      [4.849, 3.69, zs[1] * .91], [4.849, 3.69, zs[0]]];
    // Expand the gasket along the rake and seat it behind the glass.
    panel(g, m.rubber, glass.map(([x, y, z]) => {
      const dy = y < 3.3 ? -.045 : .045;
      return [x - .01 - dy * .322, y + dy, z * 1.05];
    }), true);
    panel(g, m.glass, glass, true);
    panel(g, m.reflection, [
      [5.052, 3.091, zs[0]], [5.052, 3.091, s * .48],
      [4.896, 3.575, s * .80], [4.896, 3.575, s * .53],
    ], true);
    panel(g, m.rubber, [
      [5.082, 3.03, s * .25], [5.033, 3.18, s * 1.30],
      [5.019, 3.225, s * 1.30], [5.068, 3.075, s * .25],
    ], true);
    box(g, m.steel, [.15, .52, .70], [5.13, 1.49, s * 1.18]);
    box(g, light("#f3d9a6"), [.14, .26, .48], [5.225, 1.57, s * 1.20]);
    box(g, m.mustard, [.13, .13, .45], [5.222, 1.31, s * 1.20]);
    box(g, m.steel, [.16, .11, .44], [4.35, 2.69, s * 2.01]);
    box(g, m.rubber, [.29, .30, .16], [4.35, 2.80, s * 2.26]);
    box(g, m.ruby, [.08, .27, .43], [-5.148, 1.28, s * 1.23]);
  }
  box(g, m.steel, [.28, .22, 3.54], [5.16, .93, 0]);
  box(g, m.steel, [.23, .21, 3.32], [-5.15, .92, 0]);
  box(g, m.rubber, [.10, .52, 1.58], [5.15, 1.57, 0]);
  for (let i = 0; i < 5; i++) box(g, m.hub, [.13, .028, 1.45], [5.206, 1.37 + .087 * i, 0]);
  round(g, m.rubber, .48, .23, [-5.24, 1.80, .70], "x", 12);
  round(g, m.hub, .23, .045, [-5.38, 1.80, .70], "x", 10);
  for (const z of [-1.61, -1.14]) box(g, m.steel, [.15, 2.90, .064], [-5.19, 2.54, z]);
  for (let i = 0; i < 6; i++) box(g, m.hub, [.15, .062, .53], [-5.207, 1.4 + i * .42, -1.38]);

  // Parked-as-a-home cues stay on the positive-Z yard side, leaving the
  // road-facing negative-Z body clear for the scripted Corsa impact.
  box(g, m.rubber, [1.03, 2.37, .051], [TRAVIS_MOTORHOME_ENTRY.x, 2.04, TRAVIS_MOTORHOME_ENTRY.z - .033]);
  box(g, m.linen, [.92, 2.28, .055], [TRAVIS_MOTORHOME_ENTRY.x, 2.04, TRAVIS_MOTORHOME_ENTRY.z]);
  box(g, m.glass, [.53, .61, .050], [TRAVIS_MOTORHOME_ENTRY.x, 2.72, TRAVIS_MOTORHOME_ENTRY.z + .04]);
  box(g, m.steel, [.13, .062, .09], [1.64, 1.91, 2.087]);
  for (const [i, z] of [2.20, 2.49, 2.76].entries()) {
    box(g, m.steel, [.99, .072, .34], [TRAVIS_MOTORHOME_ENTRY.x, .77 - i * .25, z]);
  }
  box(g, m.hub, [3.54, .11, .13], [1.08, 3.47, 2.03]);
  panel(g, m.fadedGreen, [[-.68, 3.43, 2.12], [2.84, 3.43, 2.12],
    [2.84, 3.20, 3.30], [1.10, 3.10, 3.16], [-.68, 3.13, 3.30]], true);
  for (const x of [-.63, 2.78]) box(g, m.steel, [.069, 3.15, .069], [x, 1.575, 3.29]);
  box(g, m.wood, [.67, .46, .57], [-2.53, .23, 2.66]);
  for (let i = 0; i < 3; i++) box(g, m.yard, [.60, .058, .027], [-2.53, .11 + i * .129, 2.957]);
  box(g, m.ruby, [.34, .39, .21], [-1.81, .195, 2.62]);
  box(g, m.rubber, [.17, .09, .12], [-1.84, .43, 2.62]);
  box(g, m.linen, [.44, .31, .43], [.11, .155, 2.77]);
  box(g, m.fadedGreen, [.48, .057, .47], [.11, .33, 2.77]);
  box(g, m.roof, [1.61, .28, 1.22], [-1.30, 4.19, 0]);
  box(g, m.steel, [1.30, .07, .97], [-1.30, 4.34, 0]);
  for (let i = 0; i < 5; i++) box(g, m.rubber, [1.12, .026, .043], [-1.30, 4.385, -.35 + i * .16]);
  box(g, m.cladding, [.89, .08, .76], [2.23, 4.08, 0]);
  box(g, m.roof, [.77, .17, .64], [2.23, 4.18, 0]);
  box(g, m.reflection, [.58, .025, .45], [2.23, 4.27, 0]);
  round(g, m.steel, .038, .50, [-3.66, 4.27, .52], "y", 6);
  box(g, m.steel, [.77, .042, .044], [-3.66, 4.54, .52]);
  return g;
}

export function buildPayNSpray(recipe) {
  const g = new THREE.Group();
  g.userData.supportSize = [10.4, 12];
  const m = palette({
    concrete: "#9d98a1", apron: "#777782", cream: "#eddfc8", blue: "#33788a",
    mint: "#6ab5a9", frame: "#343042", dark: "#292333", pink: "#cf426b",
    darkerPink: "#8c2b4c", ochre: "#d29154", shutter: "#55778b", seam: "#334957",
    roof: "#4e5c6f", stand: "#383144", purple: "#7e4c81",
  });
  const cyan = light("#8dffdf"), pink = light("#ff739f"), cream = light("#fff0b9");

  // Open from street (+Z) to rear (-Z), with an unobstructed service lane.
  box(g, m.concrete, [10.4, .11, 12.0], [0, .045, 0]);
  for (const z of [-6.82, 6.82]) box(g, m.apron, [6.55, .07, 1.72], [0, .035, z]);
  box(g, m.apron, [5.05, .026, 11.84], [0, .109, 0]);
  for (const x of [-2.30, 2.30]) box(g, m.ochre, [.105, .023, 10.96], [x, .122, 0]);
  for (const x of [-1.42, 1.42]) {
    box(g, m.stand, [.28, .025, 4.22], [x, .123, -.14]);
    for (let i = 0; i < 7; i++) box(g, m.shutter, [.265, .023, .053], [x, .137, -1.92 + i * .58]);
  }
  for (const s of [-1, 1]) {
    const x = s * 4.08;
    box(g, m.cream, [2.24, 4.18, 12], [x, 2.16, 0]);
    box(g, m.blue, [2.29, .72, 12.05], [x, .45, 0]);
    box(g, m.pink, [2.31, .15, 12.07], [x, 1.03, 0]);
    box(g, m.frame, [.14, 3.22, .18], [s * 3.04, 1.75, 5.55]);
    box(g, m.mint, [.08, 3.24, .18], [s * 3.00, 1.76, 5.65]);
    box(g, cyan, [.074, 2.34, .081], [s * 3.008, 1.72, 5.77]);
    box(g, m.blue, [.15, 3.24, .20], [s * 3.02, 1.75, -5.84]);
    for (const z of [-3.4, .05, 3.30]) {
      box(g, m.frame, [.075, .26, 1.10], [s * 2.94, 2.83, z]);
      box(g, cream, [.052, .17, .93], [s * 2.885, 2.83, z]);
    }
    for (let j = 0; j < 4; j++) {
      const z = -4.27 + j * 2.79;
      box(g, m.dark, [.10, .63, 1.39], [s * 5.23, 3.23, z]);
      box(g, m.mint, [.12, .53, 1.23], [s * 5.25, 3.23, z]);
    }
    box(g, m.darkerPink, [1.31, .43, .14], [s * 4.12, 2.52, 6.10]);
    box(g, pink, [1.13, .17, .075], [s * 4.12, 2.52, 6.197]);
  }
  box(g, m.roof, [10.60, .31, 11.96], [0, 4.35, -.11]);
  box(g, m.blue, [10.50, .31, .26], [0, 4.23, -5.97]);
  box(g, m.mint, [10.62, .22, 12.09], [0, 4.56, -.06]);
  for (const x of [-2.95, 2.95]) box(g, m.roof, [1.56, .29, 2.12], [x, 4.78, -2.44]);
  box(g, m.frame, [5.97, .20, .35], [0, 3.45, -5.83]);
  box(g, m.cream, [10.40, 3.25, .45], [0, 5.008, 5.92]);
  box(g, m.frame, [6.20, .17, .64], [0, 3.45, 5.79]);
  box(g, m.roof, [6.13, 3.25, .16], [0, 5.008, 5.35]);
  box(g, m.pink, [10.70, .16, .64], [0, 6.62, 5.88]);
  box(g, m.blue, [10.50, .30, .18], [0, 3.82, 6.23]);
  box(g, m.dark, [8.58, 1.68, .24], [0, 5.29, 6.21]);
  sign(g, "PAY 'N SPRAY", 8.42, 1.52, 0, 5.29, 6.345, "#fff7d6", "#b83a63");
  sign(g, "NO QUESTIONS", 4.12, .58, 0, 4.16, 6.285, "#effee9", "#286475");
  for (const x of [-4.58, 4.58]) {
    box(g, cyan, [.13, .68, .05], [x, 5.43, 6.28]);
    box(g, cyan, [.43, .13, .05], [x, 5.47, 6.29]).rotation.z = -.77;
    box(g, cyan, [.43, .13, .05], [x, 5.47, 6.29]).rotation.z = .77;
  }

  const bayWorkLight = createGlowMaterial("#cdbba3", { emissive: "#ffd6a5", intensity: 1.3 });
  for (const x of [-1.85, 1.85]) {
    box(g, m.frame, [.83, .11, .32], [x, 3.43, 6.18]);
    box(g, bayWorkLight, [.71, .05, .22], [x, 3.35, 6.22]);
  }

  const door = new THREE.Group();
  door.name = "sprayRollupDoor";
  door.renderOrder = 1; // Keep the moving door subtree out of city geometry batching.
  door.position.z = 5.56;
  door.userData.openOffsetY = 3.35;
  g.add(door);
  box(door, m.shutter, [5.93, 3.23, .117], [0, 1.735, 0]);
  for (let row = 0; row < 12; row++) box(door, m.seam, [5.91, .029, .033], [0, .32 + row * .257, .070]);
  box(door, m.frame, [5.97, .13, .16], [0, .18, 0]);
  box(door, m.mint, [.64, .10, .12], [0, .46, .092]);
  return g;
}
