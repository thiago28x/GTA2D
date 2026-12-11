import * as THREE from "three";
import { createCarWheel, createExtrudedCarBody } from "./geometry.js";
import { createPixelMaterial, createWheelTexture } from "./textures.js";

/**
 * Hand-built special vehicles (roster #27-33): motorcycles, bicycle,
 * sand buggy, helicopter and seaplane.
 *
 * These don't fit the car generator (extruded side profile + 4 car wheels +
 * painted side/wrap textures), so each one is assembled from the same
 * primitives the rest of cars3d uses: pixel materials, extruded profile
 * silhouettes for tanks/fairings/fuselages, tube frames and torus wheels.
 * Same local convention as cars: +X forward, +Y up, +Z right, ground at y=0.
 * Same return shape as buildCarFromSpec: { group, bodyGroup, wheels, meta,
 * dispose }. Spinning parts (rotors, propeller) are exposed on
 * group.userData.rotors so the game can animate them later.
 */

export const SPECIAL_VEHICLE_CATALOG = [
  { id: "harleyCruiser", name: "Harley Cruiser", label: "27. Harley Cruiser", length: 2.3, width: 0.72, height: 1.08, color: "#7a1f2b" },
  { id: "sportBike", name: "Sport Bike", label: "28. Sport Bike", length: 2.15, width: 0.62, height: 1.05, color: "#d8232a" },
  { id: "dirtBike", name: "Dirt Bike", label: "29. Dirt Bike", length: 2.25, width: 0.66, height: 1.12, color: "#f06414" },
  { id: "sandBuggy", name: "Sand Buggy", label: "30. Sand Buggy", length: 2.45, width: 1.62, height: 1.18, color: "#f2b705" },
  { id: "bicycle", name: "Bicycle", label: "31. Bicycle", length: 1.85, width: 0.58, height: 1.05, color: "#1f8a8c" },
  { id: "helicopter", name: "Helicopter", label: "32. Helicopter", length: 3.5, width: 4.6, height: 1.62, color: "#e8e4da" },
  { id: "seaplane", name: "Seaplane", label: "33. Seaplane", length: 4.1, width: 4.7, height: 1.85, color: "#f0ece2" },
];

export const SPECIAL_VEHICLE_ORDER = SPECIAL_VEHICLE_CATALOG.map((v) => v.id);

// ---------------------------------------------------------------- helpers

function mat(color, extra) {
  return createPixelMaterial(color, extra);
}

function addMesh(parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function box(parent, w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), mat(color), x, y, z, rx, ry, rz);
}

/** Cylinder between two points — frame tubes, forks, struts, cage bars. */
function tube(parent, ax, ay, az, bx, by, bz, r, color, seg = 6) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat(color));
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Tapered tube between two points (tail boom, mufflers, floats struts). */
function taperedTube(parent, ax, ay, az, bx, by, bz, rA, rB, color, seg = 8) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const dir = b.clone().sub(a);
  const len = dir.length();
  // CylinderGeometry(radiusTop, radiusBottom): top is +Y end = b.
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, len, seg), mat(color));
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Cylinder with axis along Z (wheel hubs, air cleaners, chainrings). */
function cylZ(parent, r, depth, color, x, y, z, seg = 10) {
  const geo = new THREE.CylinderGeometry(r, r, depth, seg);
  geo.rotateX(Math.PI / 2);
  return addMesh(parent, geo, mat(color), x, y, z);
}

/** Cylinder with axis along X (headlights, mufflers, spinners). */
function cylX(parent, r, depth, color, x, y, z, seg = 10) {
  const geo = new THREE.CylinderGeometry(r, r, depth, seg);
  geo.rotateZ(Math.PI / 2);
  return addMesh(parent, geo, mat(color), x, y, z);
}

/**
 * Extruded side-profile silhouette (tank, fairing, fuselage...) reusing the
 * car body extruder with flat colors. Points are [x, y] pairs, CCW or CW.
 */
function profile(parent, points, width, color, { z = 0, taper = 0.1, crown = 0.02 } = {}) {
  const pts = points.map(([x, y]) => ({ x, y, tag: "roof" }));
  const ys = points.map((p) => p[1]);
  const mesh = createExtrudedCarBody(pts, width, mat(color), mat(color), {
    beltlineY: Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * 0.45,
    cabinTaper: taper,
    roofCrown: crown,
    hoodCrown: 0,
    noseTaper: 0.1,
    tailTaper: 0.1,
    noseRound: 0.02,
  });
  mesh.position.z = z;
  parent.add(mesh);
  return mesh;
}

/** Fender arc over a wheel: partial torus, flattened/widened across Z. */
function fender(parent, x, y, r, color, { arc = 1.7, start = 0.7, tubeR = 0.035, widthScale = 1.9 } = {}) {
  const geo = new THREE.TorusGeometry(r, tubeR, 6, 12, arc);
  const mesh = addMesh(parent, geo, mat(color), x, y, 0, 0, 0, start);
  mesh.scale.z = widthScale;
  return mesh;
}

/**
 * Two-wheeler wheel: torus tire + spoke diameters + hub, in a pivot group so
 * it matches the wheels[] contract ({ pivot, mesh, isFront, radius }).
 */
function bikeWheel(parent, x, y, radius, { tireTube = 0.055, tire = "#17191f", rim = "#cfd5dc", spokes = 3, spokeW = 0.028, knobs = 0, isFront = false } = {}) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  parent.add(pivot);

  const ringR = radius - tireTube;
  const tireMesh = addMesh(pivot, new THREE.TorusGeometry(ringR, tireTube, 7, 18), mat(tire));
  // Rim ring just inside the tire
  addMesh(pivot, new THREE.TorusGeometry(ringR - tireTube * 0.55, 0.016, 5, 18), mat(rim));
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI;
    box(pivot, ringR * 1.86, spokeW, 0.022, rim, 0, 0, 0, 0, 0, a);
  }
  cylZ(pivot, 0.05, 0.09, "#3a4048", 0, 0, 0, 8);
  if (knobs > 0) {
    for (let i = 0; i < knobs; i++) {
      const a = (i / knobs) * Math.PI * 2;
      box(pivot, 0.07, 0.05, tireTube * 1.7, tire, Math.cos(a) * radius, Math.sin(a) * radius, 0, 0, 0, a);
    }
  }
  return { pivot, mesh: tireMesh, isFront, radius };
}

const CHROME = "#d8dfe6";
const STEEL = "#7d8794";
const DARK = "#1e2128";
const GLASS = "#26394d";

// ------------------------------------------------------------------- bikes

function buildHarley(body, wheels) {
  const maroon = "#7a1f2b";
  const leather = "#2b211c";
  wheels.push(bikeWheel(body, -0.78, 0.3, 0.3, { tireTube: 0.078, rim: CHROME, spokes: 4, spokeW: 0.02 }));
  wheels.push(bikeWheel(body, 0.82, 0.3, 0.3, { tireTube: 0.07, rim: CHROME, spokes: 4, spokeW: 0.02, isFront: true }));

  // Frame
  tube(body, -0.78, 0.3, 0.05, -0.34, 0.7, 0.05, 0.032, DARK);
  tube(body, -0.78, 0.3, -0.05, -0.34, 0.7, -0.05, 0.032, DARK);
  tube(body, -0.34, 0.72, 0, 0.52, 0.8, 0, 0.04, DARK); // top tube
  tube(body, 0.52, 0.8, 0, 0.3, 0.34, 0, 0.04, DARK); // down tube
  tube(body, 0.3, 0.34, 0, -0.3, 0.36, 0, 0.036, DARK); // cradle
  tube(body, -0.34, 0.72, 0, -0.28, 0.38, 0, 0.036, DARK); // seat post

  // Raked chrome front fork + fenders
  for (const s of [-1, 1]) {
    tube(body, 0.56, 0.84, s * 0.075, 0.82, 0.3, s * 0.075, 0.03, CHROME);
    tube(body, 0.66, 0.62, s * 0.075, 0.82, 0.3, s * 0.075, 0.042, STEEL);
  }
  fender(body, 0.82, 0.3, 0.36, maroon, { arc: 1.5, start: 0.75 });
  fender(body, -0.78, 0.3, 0.37, maroon, { arc: 1.9, start: 0.55 });

  // Teardrop tank + stepped leather seat + sissy bar
  profile(body, [[0.5, 0.66], [0.36, 0.84], [0.02, 0.88], [-0.26, 0.76], [-0.14, 0.62], [0.28, 0.6]], 0.32, maroon, { taper: 0.22, crown: 0.035 });
  box(body, 0.16, 0.03, 0.05, CHROME, 0.12, 0.9, 0); // tank cap strip
  profile(body, [[-0.12, 0.74], [-0.52, 0.74], [-0.58, 0.66], [-0.18, 0.64]], 0.3, leather, { taper: 0.15 });
  profile(body, [[-0.52, 0.8], [-0.86, 0.8], [-0.9, 0.72], [-0.56, 0.72]], 0.28, leather, { taper: 0.15 });
  for (const s of [-1, 1]) tube(body, -0.88, 0.74, s * 0.1, -0.96, 1.02, s * 0.1, 0.022, CHROME);
  box(body, 0.07, 0.2, 0.24, leather, -0.95, 0.95, 0, 0, 0, 0.18);

  // V-twin engine, round air cleaner, gearbox
  box(body, 0.42, 0.3, 0.3, "#333842", 0.02, 0.36, 0);
  box(body, 0.16, 0.3, 0.2, STEEL, 0.18, 0.55, 0, 0, 0, -0.5);
  box(body, 0.16, 0.3, 0.2, STEEL, -0.08, 0.56, 0, 0, 0, 0.45);
  for (const s of [-1, 1]) cylZ(body, 0.11, 0.05, CHROME, 0.05, 0.48, s * 0.17, 12);
  box(body, 0.3, 0.2, 0.26, "#262b33", -0.34, 0.34, 0);

  // Chrome exhaust sweeping back low on the right, tapered muffler
  tube(body, 0.24, 0.48, 0.16, 0.1, 0.24, 0.18, 0.035, CHROME);
  tube(body, 0.1, 0.24, 0.18, -0.5, 0.22, 0.18, 0.035, CHROME);
  taperedTube(body, -0.45, 0.22, 0.18, -0.98, 0.26, 0.18, 0.045, 0.065, CHROME, 10);

  // Saddlebags, floorboards, kickstand
  for (const s of [-1, 1]) {
    box(body, 0.44, 0.3, 0.15, leather, -0.66, 0.52, s * 0.24);
    box(body, 0.46, 0.07, 0.16, "#3d2d24", -0.66, 0.68, s * 0.24);
    box(body, 0.3, 0.04, 0.16, DARK, 0.08, 0.24, s * 0.24);
  }
  tube(body, -0.15, 0.3, -0.14, -0.34, 0.02, -0.34, 0.024, STEEL);

  // Ape-ish bars, grips, mirrors, headlight, taillight
  for (const s of [-1, 1]) {
    tube(body, 0.54, 0.84, s * 0.05, 0.44, 1.04, s * 0.16, 0.026, CHROME);
    tube(body, 0.44, 1.04, s * 0.16, 0.4, 1.04, s * 0.34, 0.026, CHROME);
    tube(body, 0.4, 1.04, s * 0.3, 0.38, 1.04, s * 0.42, 0.034, DARK);
    tube(body, 0.43, 1.05, s * 0.24, 0.46, 1.16, s * 0.3, 0.014, CHROME);
    box(body, 0.05, 0.09, 0.13, CHROME, 0.46, 1.18, s * 0.31);
  }
  cylX(body, 0.095, 0.12, CHROME, 0.68, 0.8, 0, 12);
  cylX(body, 0.075, 0.03, "#ffe9a8", 0.75, 0.8, 0, 12);
  box(body, 0.05, 0.08, 0.12, "#e52b2b", -1.08, 0.52, 0);
}

function buildSportBike(body, wheels) {
  const red = "#d8232a";
  wheels.push(bikeWheel(body, -0.78, 0.29, 0.29, { tireTube: 0.068, rim: "#2b2f36", spokes: 3, spokeW: 0.055 }));
  wheels.push(bikeWheel(body, 0.8, 0.29, 0.29, { tireTube: 0.06, rim: "#2b2f36", spokes: 3, spokeW: 0.055, isFront: true }));

  // Full fairing silhouette + white slash + dark belly pan
  profile(body, [
    [1.04, 0.52], [0.94, 0.8], [0.62, 0.92], [0.2, 0.9], [-0.18, 0.82],
    [-0.52, 0.9], [-0.94, 0.94], [-0.9, 0.8], [-0.48, 0.64], [-0.05, 0.5],
    [0.5, 0.42], [0.9, 0.42],
  ], 0.34, red, { taper: 0.2, crown: 0.03 });
  profile(body, [[0.92, 0.58], [0.3, 0.72], [-0.3, 0.68], [0.2, 0.52], [0.8, 0.46]], 0.355, "#f2f0ea", { taper: 0.2, crown: 0.01 });
  profile(body, [[0.78, 0.44], [0.2, 0.4], [-0.35, 0.46], [-0.2, 0.58], [0.6, 0.56]], 0.32, "#22252d", { taper: 0.15 });
  // Tank hump, stepped seat, tail unit
  profile(body, [[0.42, 0.88], [0.1, 0.96], [-0.24, 0.9], [-0.1, 0.8], [0.3, 0.8]], 0.3, red, { taper: 0.25, crown: 0.04 });
  profile(body, [[-0.2, 0.92], [-0.58, 0.94], [-0.6, 0.86], [-0.24, 0.84]], 0.26, DARK, { taper: 0.2 });
  // Smoked windscreen
  profile(body, [[0.92, 0.82], [0.66, 1.04], [0.44, 0.97], [0.58, 0.8]], 0.26, GLASS, { taper: 0.3, crown: 0.02 });

  // Gold inverted fork, swingarm, engine
  for (const s of [-1, 1]) {
    tube(body, 0.64, 0.9, s * 0.07, 0.8, 0.29, s * 0.07, 0.034, "#c9962e");
    tube(body, -0.78, 0.29, s * 0.08, -0.08, 0.44, s * 0.08, 0.045, "#3a4048");
    box(body, 0.16, 0.05, 0.05, DARK, -0.05, 0.36, s * 0.2); // rearsets
  }
  fender(body, 0.8, 0.29, 0.35, red, { arc: 1.3, start: 0.9, tubeR: 0.03 });
  box(body, 0.44, 0.3, 0.3, "#2e333c", 0.05, 0.42, 0);

  // Clip-ons, mirrors, angular headlights, undertail exhaust
  for (const s of [-1, 1]) {
    tube(body, 0.58, 0.92, s * 0.06, 0.48, 0.9, s * 0.26, 0.024, DARK);
    tube(body, 0.8, 0.9, s * 0.14, 0.86, 1.02, s * 0.3, 0.016, DARK);
    box(body, 0.14, 0.07, 0.05, DARK, 0.87, 1.04, s * 0.32, 0, s * 0.4, 0);
    box(body, 0.06, 0.09, 0.13, "#eaf4ff", 1.0, 0.68, s * 0.1, 0, s * 0.35, -0.3);
  }
  taperedTube(body, -0.35, 0.5, 0.16, -0.92, 0.78, 0.14, 0.04, 0.06, "#b9c1ca", 10);
  box(body, 0.05, 0.06, 0.14, "#e52b2b", -0.95, 0.88, 0);
  tube(body, -0.1, 0.34, -0.12, -0.26, 0.02, -0.3, 0.02, STEEL);
}

function buildDirtBike(body, wheels) {
  const orange = "#f06414";
  wheels.push(bikeWheel(body, -0.78, 0.3, 0.3, { tireTube: 0.062, rim: "#9aa3ad", spokes: 4, spokeW: 0.018, knobs: 12 }));
  wheels.push(bikeWheel(body, 0.82, 0.32, 0.32, { tireTube: 0.055, rim: "#9aa3ad", spokes: 4, spokeW: 0.018, knobs: 12, isFront: true }));

  // Long-travel fork with orange guards, high front fender, number plate
  for (const s of [-1, 1]) {
    tube(body, 0.5, 0.98, s * 0.065, 0.82, 0.32, s * 0.065, 0.028, CHROME);
    tube(body, 0.68, 0.62, s * 0.065, 0.82, 0.32, s * 0.065, 0.04, orange);
    tube(body, -0.78, 0.3, s * 0.07, -0.05, 0.46, s * 0.07, 0.04, "#3a4048"); // swingarm
    tube(body, -0.55, 0.78, s * 0.06, -0.2, 0.48, s * 0.06, 0.026, "#c22e2e"); // rear shock
  }
  profile(body, [[1.12, 0.78], [0.92, 0.88], [0.58, 0.86], [0.66, 0.76], [0.98, 0.72]], 0.2, orange, { taper: 0.1 });
  box(body, 0.05, 0.3, 0.26, "#f2f0ea", 0.62, 0.92, 0, 0, 0, -0.42); // front plate
  box(body, 0.04, 0.12, 0.16, "#ffe9a8", 0.66, 0.9, 0, 0, 0, -0.42);

  // Radiator shrouds + tank, long flat seat, white side panels, rear fender
  profile(body, [[0.56, 0.72], [0.44, 0.96], [0.05, 1.0], [-0.2, 0.92], [0.05, 0.74], [0.38, 0.66]], 0.32, orange, { taper: 0.2, crown: 0.03 });
  profile(body, [[0.16, 1.0], [-0.78, 1.02], [-0.92, 0.96], [-0.2, 0.9]], 0.24, "#23262e", { taper: 0.2 });
  profile(body, [[-0.3, 0.88], [-0.78, 0.92], [-0.84, 0.68], [-0.42, 0.62]], 0.3, "#f2f0ea", { taper: 0.15 });
  profile(body, [[-0.72, 0.98], [-1.08, 1.06], [-1.1, 0.97], [-0.8, 0.9]], 0.2, orange, { taper: 0.1 });
  box(body, 0.05, 0.06, 0.12, "#e52b2b", -1.06, 1.0, 0);

  // Engine, skid plate, high exhaust, chain
  box(body, 0.42, 0.32, 0.28, "#4a5058", 0.02, 0.42, 0);
  cylZ(body, 0.13, 0.32, STEEL, 0.02, 0.42, 0, 10);
  box(body, 0.5, 0.05, 0.3, "#9aa3ad", 0.05, 0.24, 0, 0, 0, 0.08);
  tube(body, 0.22, 0.52, 0.13, 0.05, 0.36, 0.15, 0.032, "#b9c1ca");
  taperedTube(body, -0.15, 0.62, 0.16, -0.88, 0.86, 0.16, 0.045, 0.065, "#c8ced6", 10);
  tube(body, -0.02, 0.44, -0.1, -0.78, 0.34, -0.1, 0.018, DARK);
  tube(body, -0.02, 0.36, -0.1, -0.78, 0.27, -0.1, 0.018, DARK);
  for (const s of [-1, 1]) box(body, 0.16, 0.04, 0.08, DARK, -0.02, 0.34, s * 0.22); // pegs

  // Wide bar, crossbar pad, hand guards
  for (const s of [-1, 1]) {
    tube(body, 0.48, 1.0, s * 0.04, 0.42, 1.08, s * 0.3, 0.024, STEEL);
    tube(body, 0.42, 1.08, s * 0.28, 0.4, 1.08, s * 0.4, 0.032, DARK);
    box(body, 0.2, 0.13, 0.04, orange, 0.52, 1.06, s * 0.38, 0, s * 0.25, 0);
  }
  box(body, 0.09, 0.09, 0.22, DARK, 0.45, 1.06, 0);
}

function buildBicycle(body, wheels) {
  const teal = "#1f8a8c";
  const brown = "#7a4a2b";
  wheels.push(bikeWheel(body, -0.72, 0.34, 0.34, { tireTube: 0.024, rim: CHROME, spokes: 4, spokeW: 0.01 }));
  wheels.push(bikeWheel(body, 0.72, 0.34, 0.34, { tireTube: 0.024, rim: CHROME, spokes: 4, spokeW: 0.01, isFront: true }));

  // Diamond frame
  const bb = [-0.06, 0.37], seatTop = [-0.3, 0.88], head = [0.47, 0.84];
  tube(body, ...seatTop, 0, ...head, 0, 0.028, teal); // top tube
  tube(body, ...head, 0, ...bb, 0, 0.03, teal); // down tube
  tube(body, ...bb, 0, ...seatTop, 0, 0.028, teal); // seat tube
  for (const s of [-1, 1]) {
    tube(body, -0.72, 0.34, s * 0.035, ...seatTop, s * 0.02, 0.018, teal); // seat stays
    tube(body, -0.72, 0.34, s * 0.035, ...bb, s * 0.03, 0.018, teal); // chain stays
    tube(body, 0.5, 0.88, s * 0.03, 0.72, 0.34, s * 0.035, 0.02, teal); // fork
  }
  fender(body, 0.72, 0.34, 0.385, "#e8e0cc", { arc: 1.9, start: 0.55, tubeR: 0.022, widthScale: 2.2 });
  fender(body, -0.72, 0.34, 0.385, "#e8e0cc", { arc: 2.1, start: 0.45, tubeR: 0.022, widthScale: 2.2 });

  // Saddle, swept-back bars, grips, bell, lamp
  tube(body, ...seatTop, 0, -0.33, 0.96, 0, 0.02, STEEL);
  profile(body, [[-0.16, 0.99], [-0.44, 1.0], [-0.48, 0.94], [-0.22, 0.93]], 0.2, brown, { taper: 0.3 });
  tube(body, 0.5, 0.88, 0, 0.44, 1.0, 0, 0.022, STEEL);
  for (const s of [-1, 1]) {
    tube(body, 0.44, 1.0, 0, 0.4, 1.02, s * 0.24, 0.018, CHROME);
    tube(body, 0.4, 1.02, s * 0.24, 0.3, 1.02, s * 0.3, 0.018, CHROME);
    tube(body, 0.32, 1.02, s * 0.29, 0.24, 1.02, s * 0.31, 0.028, brown);
  }
  cylZ(body, 0.035, 0.04, "#e8b93c", 0.42, 1.05, 0.12, 8);
  cylX(body, 0.045, 0.07, CHROME, 0.58, 0.8, 0, 10);

  // Chainring, cranks, pedals, chain, chainguard
  cylZ(body, 0.11, 0.025, "#3a4048", bb[0], bb[1], 0.05, 14);
  box(body, 0.05, 0.3, 0.03, STEEL, bb[0], bb[1], 0.09, 0, 0, 0.7);
  box(body, 0.16, 0.035, 0.09, DARK, bb[0] + 0.11, bb[1] - 0.12, 0.13);
  box(body, 0.16, 0.035, 0.09, DARK, bb[0] - 0.11, bb[1] + 0.12, -0.13);
  tube(body, bb[0], bb[1] + 0.1, 0.05, -0.72, 0.39, 0.05, 0.012, DARK);
  tube(body, bb[0], bb[1] - 0.1, 0.05, -0.72, 0.3, 0.05, 0.012, DARK);
  profile(body, [[0.04, 0.48], [-0.62, 0.46], [-0.66, 0.38], [0.0, 0.36]], 0.03, teal, { z: 0.07, taper: 0 });

  // Front basket (wicker slats) + rear rack + kickstand
  const basket = new THREE.Group();
  basket.position.set(0.82, 0.74, 0);
  body.add(basket);
  box(basket, 0.3, 0.04, 0.42, brown, 0, -0.13, 0);
  box(basket, 0.04, 0.28, 0.46, "#96603a", 0.15, 0, 0, 0, 0, -0.12);
  box(basket, 0.04, 0.28, 0.42, "#96603a", -0.14, 0, 0, 0, 0, 0.12);
  for (const s of [-1, 1]) box(basket, 0.32, 0.28, 0.04, "#96603a", 0, 0, s * 0.22, s * 0.1, 0, 0);
  for (let i = -2; i <= 2; i++) box(basket, 0.02, 0.26, 0.035, brown, 0.17, 0, i * 0.09, 0, 0, -0.12);
  box(basket, 0.36, 0.04, 0.5, brown, 0, 0.15, 0);
  tube(body, 0.7, 0.62, 0.12, 0.72, 0.34, 0.04, 0.016, STEEL);
  tube(body, 0.7, 0.62, -0.12, 0.72, 0.34, -0.04, 0.016, STEEL);
  for (let i = 0; i < 4; i++) box(body, 0.04, 0.025, 0.3, CHROME, -0.86 + i * 0.14, 0.76, 0);
  for (const s of [-1, 1]) tube(body, -0.9, 0.75, s * 0.14, -0.72, 0.36, s * 0.04, 0.014, STEEL);
  tube(body, -0.2, 0.34, -0.06, -0.38, 0.02, -0.26, 0.018, STEEL);
}

// -------------------------------------------------------------- sand buggy

function buildSandBuggy(body, wheels, textures) {
  const yellow = "#f2b705";
  const orange = "#e8641b";
  const wheelTex = createWheelTexture("#e8e4da");
  textures.push(wheelTex);
  const tireMat = mat("#17191f");
  const capMat = mat(wheelTex);

  const mkWheel = (x, z, r, w, isFront, paddles) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    body.add(pivot);
    const mesh = createCarWheel(r, w, tireMat, capMat);
    pivot.add(mesh);
    if (paddles) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        box(pivot, 0.09, 0.07, w * 0.92, "#22252d", Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, a);
      }
    }
    wheels.push({ pivot, mesh, isFront, radius: r });
  };
  mkWheel(-0.85, 0.62, 0.38, 0.32, false, true); // big rear paddles
  mkWheel(-0.85, -0.62, 0.38, 0.32, false, true);
  mkWheel(0.9, 0.55, 0.26, 0.18, true, false); // skinny fronts
  mkWheel(0.9, -0.55, 0.26, 0.18, true, false);

  // Tube chassis: floor rails, nose hoop, roll cage, side bars
  for (const s of [-1, 1]) {
    const z = s * 0.42;
    tube(body, -0.95, 0.42, z, 1.0, 0.42, z, 0.036, yellow); // floor rail
    tube(body, 1.0, 0.42, z, 0.55, 0.78, z, 0.036, yellow); // nose slope
    tube(body, 0.55, 0.78, z, 0.18, 1.14, z, 0.038, yellow); // A pillar
    tube(body, 0.18, 1.14, z, -0.55, 1.16, z, 0.038, yellow); // roof rail
    tube(body, -0.55, 1.16, z, -0.72, 0.42, z, 0.038, yellow); // rear hoop leg
    tube(body, -0.55, 1.16, z, -1.02, 0.5, z, 0.032, yellow); // rear brace
    tube(body, 0.45, 0.72, z, -0.6, 0.72, z, 0.03, yellow); // side bar
    tube(body, 0.9, 0.26, s * 0.5, 0.55, 0.62, z, 0.03, "#c22e2e"); // front shock
    tube(body, -0.85, 0.38, s * 0.55, -0.62, 0.95, z, 0.034, "#c22e2e"); // rear shock
    tube(body, 0.9, 0.26, s * 0.48, 0.72, 0.42, z, 0.028, STEEL); // front arm
    tube(body, -0.85, 0.38, s * 0.52, -0.6, 0.44, z, 0.032, STEEL); // trailing arm
  }
  for (const [x, y] of [[1.0, 0.42], [0.55, 0.78], [0.18, 1.14], [-0.55, 1.16], [-0.95, 0.42]]) {
    tube(body, x, y, -0.42, x, y, 0.42, 0.034, yellow); // cross bars
  }

  // Nose panel + side pods + floor
  profile(body, [[1.06, 0.4], [0.98, 0.62], [0.58, 0.8], [0.34, 0.72], [0.6, 0.44]], 0.8, orange, { taper: 0.12, crown: 0.03 });
  box(body, 1.7, 0.06, 0.84, "#2b2f36", -0.05, 0.4, 0);
  for (const s of [-1, 1]) box(body, 0.85, 0.3, 0.1, orange, -0.25, 0.56, s * 0.44);

  // Bucket seats with harness, dash, steering wheel
  for (const s of [-1, 1]) {
    const z = s * 0.22;
    box(body, 0.44, 0.1, 0.4, DARK, -0.18, 0.5, z);
    box(body, 0.12, 0.58, 0.4, DARK, -0.42, 0.78, z, 0, 0, 0.22);
    box(body, 0.05, 0.5, 0.09, "#c22e2e", -0.35, 0.8, z - 0.09, 0, 0, 0.22);
    box(body, 0.05, 0.5, 0.09, "#c22e2e", -0.35, 0.8, z + 0.09, 0, 0, 0.22);
  }
  box(body, 0.14, 0.2, 0.8, "#2b2f36", 0.38, 0.78, 0);
  const wheel = addMesh(body, new THREE.TorusGeometry(0.15, 0.025, 6, 14), mat(DARK), 0.26, 0.84, -0.22, 0, 0.5, 0.5);
  tube(body, 0.38, 0.76, -0.22, 0.27, 0.83, -0.22, 0.025, STEEL);

  // Exposed rear engine, headers, tank, lights, whip antenna + flag
  box(body, 0.4, 0.34, 0.52, "#3a4048", -0.88, 0.62, 0);
  cylZ(body, 0.13, 0.56, CHROME, -0.88, 0.84, 0, 10);
  for (const s of [-1, 1]) {
    tube(body, -0.95, 0.55, s * 0.2, -1.14, 0.72, s * 0.24, 0.032, CHROME);
    cylX(body, 0.07, 0.08, CHROME, 1.02, 0.66, s * 0.26, 10);
    cylX(body, 0.055, 0.03, "#ffe9a8", 1.07, 0.66, s * 0.26, 10);
  }
  const tankGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.6, 10);
  tankGeo.rotateX(Math.PI / 2);
  addMesh(body, tankGeo, mat("#b9c1ca"), -0.62, 0.62, 0);
  tube(body, -0.98, 0.55, -0.4, -1.12, 2.05, -0.48, 0.012, DARK);
  box(body, 0.26, 0.16, 0.02, orange, -1.24, 1.98, -0.48, 0, 0.3, 0.1);
}

// -------------------------------------------------------------- helicopter

function buildHelicopter(body, rotors) {
  const white = "#e8e4da";
  const red = "#c22e2e";

  // Cabin shell + glass canopy + red cheatline
  profile(body, [
    [1.18, 0.62], [1.1, 0.98], [0.62, 1.24], [-0.3, 1.24], [-0.72, 1.0],
    [-0.78, 0.58], [-0.3, 0.4], [0.7, 0.4],
  ], 0.96, white, { taper: 0.16, crown: 0.05 });
  profile(body, [[1.14, 0.7], [1.04, 1.04], [0.58, 1.25], [-0.02, 1.22], [-0.02, 0.78], [0.68, 0.66]], 1.05, GLASS, { taper: 0.12, crown: 0.04 });
  profile(body, [[1.14, 0.62], [0.4, 0.66], [-0.74, 0.66], [-0.76, 0.54], [0.6, 0.5]], 0.99, red, { taper: 0.1, crown: 0 });
  for (const s of [-1, 1]) {
    box(body, 0.42, 0.34, 0.03, GLASS, -0.38, 0.95, s * 0.49); // cabin windows
    box(body, 0.5, 0.05, 0.03, "#b9b2a4", -0.35, 0.72, s * 0.49); // door sill
    cylX(body, 0.06, 0.22, "#3a4048", -0.55, 1.28, s * 0.3, 8); // exhausts
  }
  box(body, 0.85, 0.16, 0.62, "#d8d2c4", -0.05, 1.3, 0); // engine deck
  box(body, 0.3, 0.1, 0.4, DARK, 0.28, 1.36, 0); // intake

  // Tail boom, fin, stabilizer, guarded tail rotor
  taperedTube(body, -0.65, 0.88, 0, -2.2, 1.02, 0, 0.17, 0.07, white, 8);
  profile(body, [[-2.02, 0.98], [-2.3, 1.42], [-2.42, 1.4], [-2.38, 0.92]], 0.09, red, { taper: 0 });
  profile(body, [[-2.3, 0.95], [-2.42, 0.62], [-2.3, 0.6], [-2.18, 0.9]], 0.08, red, { taper: 0 });
  box(body, 0.34, 0.05, 1.0, white, -1.85, 1.04, 0);
  box(body, 0.34, 0.055, 0.18, red, -1.85, 1.04, 0.42);
  box(body, 0.34, 0.055, 0.18, red, -1.85, 1.04, -0.42);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-2.32, 1.14, 0.09);
  body.add(tailRotor);
  box(tailRotor, 0.09, 0.78, 0.03, DARK, 0, 0, 0, 0, 0, 0.5);
  box(tailRotor, 0.09, 0.78, 0.03, DARK, 0, 0, 0, 0, 0, 0.5 + Math.PI / 2);
  cylZ(tailRotor, 0.06, 0.08, STEEL, 0, 0, 0, 8);
  addMesh(body, new THREE.TorusGeometry(0.44, 0.028, 6, 18), mat(red), -2.32, 1.14, 0.09);
  rotors.push({ group: tailRotor, axis: "z", speed: 22 });

  // Main rotor: mast, hub, two long blades parked diagonal
  const mastGeo = new THREE.CylinderGeometry(0.055, 0.07, 0.3, 8);
  addMesh(body, mastGeo, mat(STEEL), 0.02, 1.48, 0);
  const rotor = new THREE.Group();
  rotor.position.set(0.02, 1.64, 0);
  rotor.rotation.y = 0.6;
  body.add(rotor);
  box(rotor, 4.6, 0.035, 0.24, "#2b2f36", 0, 0, 0);
  box(rotor, 0.4, 0.04, 0.25, red, 2.12, 0, 0);
  box(rotor, 0.4, 0.04, 0.25, red, -2.12, 0, 0);
  cylZ(rotor, 0.09, 0.16, STEEL, 0, 0, 0, 8).rotation.x = Math.PI / 2;
  rotors.push({ group: rotor, axis: "y", speed: 9 });

  // Skid landing gear + searchlight + pitot
  for (const s of [-1, 1]) {
    const z = s * 0.5;
    tube(body, -0.75, 0.07, z, 0.85, 0.07, z, 0.038, STEEL);
    tube(body, 0.85, 0.07, z, 1.12, 0.2, z, 0.038, STEEL);
    tube(body, 0.55, 0.08, z, 0.35, 0.42, s * 0.3, 0.03, STEEL);
    tube(body, -0.5, 0.08, z, -0.35, 0.42, s * 0.3, 0.03, STEEL);
  }
  cylX(body, 0.07, 0.1, DARK, 1.05, 0.44, 0.25, 10);
  tube(body, 1.18, 0.78, -0.2, 1.42, 0.82, -0.24, 0.014, STEEL);
}

// ---------------------------------------------------------------- seaplane

function buildSeaplane(body, rotors) {
  const white = "#f0ece2";
  const teal = "#17808a";

  // Fuselage + teal cheatline + cabin glass
  profile(body, [
    [1.88, 0.82], [1.78, 1.06], [1.2, 1.2], [0.78, 1.4], [-0.12, 1.4],
    [-0.8, 1.2], [-1.95, 1.14], [-2.02, 0.98], [-1.2, 0.8], [0.2, 0.64], [1.5, 0.62],
  ], 0.74, white, { taper: 0.18, crown: 0.05 });
  profile(body, [[1.84, 0.86], [0.6, 0.94], [-1.9, 1.02], [-1.94, 0.92], [0.4, 0.78], [1.7, 0.74]], 0.77, teal, { taper: 0.12, crown: 0 });
  profile(body, [[1.06, 1.16], [0.78, 1.38], [0.34, 1.38], [0.34, 1.14]], 0.78, GLASS, { taper: 0.2, crown: 0.03 });
  for (const s of [-1, 1]) {
    box(body, 0.34, 0.26, 0.03, GLASS, -0.02, 1.24, s * 0.38);
    box(body, 0.3, 0.24, 0.03, GLASS, -0.48, 1.22, s * 0.37);
    tube(body, 1.55, 0.72, s * 0.3, 1.32, 0.6, s * 0.34, 0.03, "#3a4048"); // exhaust
  }
  // Cowling + spinner + 3-blade prop
  profile(body, [[1.9, 0.8], [1.82, 1.08], [1.42, 1.16], [1.42, 0.66]], 0.68, teal, { taper: 0.2, crown: 0.04 });
  const prop = new THREE.Group();
  prop.position.set(1.98, 0.92, 0);
  body.add(prop);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Group();
    blade.rotation.x = (i / 3) * Math.PI * 2 + 0.4;
    prop.add(blade);
    box(blade, 0.04, 0.78, 0.15, "#2b2f36", 0, 0.42, 0);
    box(blade, 0.045, 0.16, 0.16, "#f2b705", 0, 0.74, 0);
  }
  const spinnerGeo = new THREE.ConeGeometry(0.11, 0.3, 10);
  spinnerGeo.rotateZ(-Math.PI / 2);
  addMesh(prop, spinnerGeo, mat(teal), 0.1, 0, 0);
  rotors.push({ group: prop, axis: "x", speed: 26 });

  // High wing with dihedral, teal tips, lift struts
  for (const s of [-1, 1]) {
    const wing = box(body, 0.82, 0.09, 2.35, white, 0.32, 1.52, s * 1.18, s * -0.055, 0, 0);
    box(body, 0.82, 0.095, 0.42, teal, 0.32, 1.585, s * 2.18, s * -0.055, 0, 0);
    box(body, 0.3, 0.02, 1.9, "#d8d2c4", 0.08, 1.575, s * 1.25, s * -0.055, 0, 0); // aileron
    tube(body, 0.62, 0.72, s * 0.3, 0.5, 1.46, s * 1.3, 0.028, STEEL);
    tube(body, 0.05, 0.72, s * 0.3, 0.18, 1.46, s * 1.3, 0.028, STEEL);
  }
  box(body, 0.86, 0.1, 0.8, white, 0.32, 1.5, 0); // center section

  // Tail: fin + rudder stripe + stabilizer
  profile(body, [[-1.62, 1.12], [-1.86, 1.72], [-2.08, 1.72], [-2.04, 1.05]], 0.1, teal, { taper: 0 });
  profile(body, [[-1.95, 1.68], [-2.08, 1.68], [-2.05, 1.1], [-1.96, 1.12]], 0.12, white, { taper: 0 });
  box(body, 0.5, 0.06, 1.75, white, -1.88, 1.1, 0);
  box(body, 0.5, 0.065, 0.3, teal, -1.88, 1.1, 0.74);
  box(body, 0.5, 0.065, 0.3, teal, -1.88, 1.1, -0.74);

  // Twin floats on cross-braced struts
  for (const s of [-1, 1]) {
    const z = s * 0.58;
    profile(body, [
      [1.62, 0.3], [1.5, 0.44], [0.9, 0.48], [-0.95, 0.46], [-1.18, 0.34],
      [-0.7, 0.2], [0.2, 0.14], [1.15, 0.18],
    ], 0.32, white, { z, taper: 0.15, crown: 0.02 });
    profile(body, [[1.56, 0.34], [0.4, 0.4], [-1.05, 0.38], [-0.9, 0.3], [0.8, 0.26]], 0.35, teal, { z, taper: 0.1, crown: 0 });
    tube(body, 0.95, 0.46, z, 0.72, 0.68, s * 0.26, 0.028, STEEL);
    tube(body, 0.35, 0.46, z, 0.72, 0.68, s * 0.26, 0.028, STEEL);
    tube(body, -0.55, 0.46, z, -0.3, 0.7, s * 0.24, 0.028, STEEL);
    tube(body, 0.05, 0.46, z, -0.3, 0.7, s * 0.24, 0.028, STEEL);
    if (s === 1) { // spreader bars between the floats (once, not per side)
      tube(body, 0.65, 0.5, z, 0.65, 0.5, -z, 0.024, STEEL);
      tube(body, -0.3, 0.5, z, -0.3, 0.5, -z, 0.024, STEEL);
    }
    box(body, 0.2, 0.16, 0.03, teal, -1.16, 0.24, z); // water rudder
  }
}

// ------------------------------------------------------------------- entry

const BUILDERS = {
  harleyCruiser: (body, ctx) => buildHarley(body, ctx.wheels),
  sportBike: (body, ctx) => buildSportBike(body, ctx.wheels),
  dirtBike: (body, ctx) => buildDirtBike(body, ctx.wheels),
  sandBuggy: (body, ctx) => buildSandBuggy(body, ctx.wheels, ctx.textures),
  bicycle: (body, ctx) => buildBicycle(body, ctx.wheels),
  helicopter: (body, ctx) => buildHelicopter(body, ctx.rotors),
  seaplane: (body, ctx) => buildSeaplane(body, ctx.rotors),
};

export function isSpecialVehicle(id) {
  return Object.prototype.hasOwnProperty.call(BUILDERS, id);
}

/** Same contract as buildCarFromSpec in builders.js. */
export function buildSpecialVehicle(id, options = {}) {
  const entry = SPECIAL_VEHICLE_CATALOG.find((v) => v.id === id) || SPECIAL_VEHICLE_CATALOG[0];
  const root = new THREE.Group();
  root.name = entry.name;

  const modelGroup = new THREE.Group();
  if (options.forwardAxis === "z") modelGroup.rotation.y = -Math.PI * 0.5;
  root.add(modelGroup);

  const bodyGroup = new THREE.Group();
  bodyGroup.name = "SprungBody";
  modelGroup.add(bodyGroup);

  const ctx = { wheels: [], rotors: [], textures: [] };
  BUILDERS[entry.id](bodyGroup, ctx);

  const meta = { ...entry, wheelBase: 0, trackWidth: entry.width };
  if (ctx.wheels.length >= 2) {
    const xs = ctx.wheels.map((w) => w.pivot.position.x);
    meta.wheelBase = Math.max(...xs) - Math.min(...xs);
  }
  root.userData.carMeta = meta;
  root.userData.bodyGroup = bodyGroup;
  root.userData.wheels = ctx.wheels;
  root.userData.rotors = ctx.rotors;

  return {
    group: root,
    bodyGroup,
    wheels: ctx.wheels,
    rotors: ctx.rotors,
    meta,
    dispose() {
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      ctx.textures.forEach((t) => t.dispose());
    },
  };
}
