import * as THREE from "three";
import { roadFinishSettings } from "./paint-finish.js";
import { ASTRO_NAH, buildAstroNah } from "./archetypes/astro-nah.js";
import { createCarWheel, createExtrudedCarBody } from "./geometry.js";
import { createPixelMaterial, createWheelTexture, shadeHex } from "./textures.js";
import { BARGE_3500, buildBarge3500 } from "./archetypes/barge-3500.js";
import { VIRTUE_SIGNAL, buildVirtueSignal } from "./archetypes/virtue-signal.js";
import { MOONLIGHT } from "../shared/moonlight.js";
import { HOLIDAY_CAR_MODELS, isHolidayCar } from "../shared/holiday-car-models.js";
import { buildHolidayRoadCar } from "./holiday-road-model.js";
import { buildMoonlightRoadBody } from "./show-models/coachwork.js";
import { SCREAMIN_CHICKEN, buildScreaminChicken } from "./archetypes/screamin-chicken.js";
import { TOWN_BARGE, buildTownBarge } from "./archetypes/town-barge.js";
import { HOA_ENFORCER, buildHoaEnforcer } from "./archetypes/hoa-enforcer.js";
import { LIMOUSINE, buildLimousine } from "./archetypes/limousine.js";
import { addClassicBeetleCoachwork } from "./classic-beetle.js";
import { addPityCruiserCoachwork, PITY_CRUISER_WHEELS } from "./archetypes/pity-cruiser.js";

import { buildWakeComplaint } from "./archetypes/wake-complaint.js";
import { buildMotorYacht } from "./archetypes/motor-yachts.js";
import { YACHTS } from "../shared/yachts.js";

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
  { id: "harleyCruiser", name: "Hardly-Davidson Cruiser", label: "27. Hardly-Davidson Cruiser", length: 2.3, width: 0.72, height: 1.08, color: "#7a1f2b" },
  { id: "sportBike", name: "Kawasucky Ninja", label: "28. Kawasucky Ninja", length: 2.15, width: 0.62, height: 1.05, color: "#d8232a" },
  { id: "dirtBike", name: "Handa CRF450 Dirt Bike", label: "29. Handa CRF450 Dirt Bike", length: 2.25, width: 0.66, height: 1.12, color: "#f06414" },
  { id: "sandBuggy", name: "Polar-Ice RZR Buggy", label: "30. Polar-Ice RZR Buggy", length: 2.45, width: 1.62, height: 1.18, color: "#f2b705" },
  { id: "bicycle", name: "Schwin Bicycle", label: "31. Schwin Bicycle", length: 1.85, width: 0.58, height: 1.05, color: "#1f8a8c" },
  { id: "helicopter", name: "Belle 206 Chopper", label: "32. Belle 206 Chopper", length: 3.5, width: 4.6, height: 1.62, color: "#e8e4da" },
  { id: "seaplane", name: "Sessna Caravan Seaplane", label: "33. Sessna Caravan Seaplane", length: 4.1, width: 4.7, height: 1.85, color: "#f0ece2" },
  { id: "jetSki", name: "Sea-Don't Jet Ski", label: "34. Sea-Don't Jet Ski", length: 2.1, width: 0.85, height: 0.95, color: "#18a8c8" },
  { id: "speedboat", name: "Done-Zi Speedboat", label: "35. Done-Zi Speedboat", length: 3.9, width: 1.75, height: 1.25, color: "#e8e4da" },
  { id: "sailboat", name: "Benny's Sailboat", label: "36. Benny's Sailboat", length: 4.3, width: 1.7, height: 4.4, color: "#f2efe6" },
  { id: "quadBike", name: "Yo-Mama Grizzly ATV", label: "37. Yo-Mama Grizzly ATV", length: 1.85, width: 1.15, height: 1.05, color: "#4d7a3a" },
  { id: "golfCart", name: "Club Sandwich Cart", label: "38. Club Sandwich Cart", length: 2.0, width: 1.15, height: 1.45, color: "#f0ece2" },
  { id: "scooter", name: "Wespa Scooter", label: "39. Wespa Scooter", length: 1.7, width: 0.6, height: 1.1, color: "#7fc8b8" },
  { id: "lifeguardTruck", name: "Lifeguard Truck", label: "40. Lifeguard Truck", length: 3.6, width: 1.62, height: 1.55, color: "#d8232a" },
  { id: "semiTruck", name: "Peter-Bilt-It 379 Semi", label: "41. Peter-Bilt-It 379 Semi", length: 7.4, width: 1.85, height: 2.05, color: "#28518f" },
  { id: "dumpTruck", name: "Smack Granite Dump Truck", label: "42. Smack Granite Dump Truck", length: 4.4, width: 1.8, height: 1.95, color: "#e8a018" },
  { id: "cementMixer", name: "Cement Mix-Up Truck", label: "43. Cement Mix-Up Truck", length: 4.5, width: 1.8, height: 2.05, color: "#e8e4da" },
  { id: "excavator", name: "Caterpiller 320 Excavator", label: "44. Caterpiller 320 Excavator", length: 4.2, width: 1.9, height: 2.1, color: "#e8a018" },
  { id: "forklift", name: "Toyoda Forklift", label: "45. Toyoda Forklift", length: 2.5, width: 1.15, height: 1.9, color: "#f2b705" },
  { id: "tractor", name: "John Dear Tractor", label: "46. John Dear Tractor", length: 3.0, width: 1.7, height: 1.95, color: "#3d8a3a" },
  { id: "foodTruckBurger", name: "Burger Bay Food Truck", label: "47. Burger Bay Food Truck", length: 4.1, width: 1.8, height: 2.0, color: "#e8641b" },
  { id: "foodTruckTaco", name: "Taco Tide Food Truck", label: "48. Taco Tide Food Truck", length: 4.1, width: 1.8, height: 2.0, color: "#18a888" },
  { id: "foodTruckSushi", name: "Sushi Surf Food Truck", label: "49. Sushi Surf Food Truck", length: 4.1, width: 1.8, height: 2.0, color: "#2b3a5e" },
  { id: "rvCamper", name: "Winnie-Bagel RV", label: "50. Winnie-Bagel RV", length: 4.6, width: 1.85, height: 2.05, color: "#f0ece2" },
  { id: "monsterTruck", name: "Grave Bigger Monster Truck", label: "51. Grave Bigger Monster Truck", length: 3.9, width: 2.7, height: 2.2, color: "#6a2a9e" },
  LIMOUSINE,
  { id: "lowrider", name: "Chevre Impaled '64 Lowrider", label: "53. Chevre Impaled '64 Lowrider", length: 3.8, width: 1.6, height: 0.95, color: "#8e1f6e" },
  { id: "hotRod", name: "Deuce Hot Rod", label: "54. Deuce Hot Rod", length: 3.4, width: 1.6, height: 1.25, color: "#c22222" },
  { id: "classicBeetle", name: "Folkswagen Bug", label: "55. Folkswagen Bug", length: 3.0, width: 1.5, height: 1.25, color: "#58b8c8" },
  { id: "goKart", name: "Phony Kart Go-Kart", label: "56. Phony Kart Go-Kart", length: 1.7, width: 1.05, height: 0.75, color: "#28518f" },
  { id: "bmxBike", name: "BM-Ex Bike", label: "57. BM-Ex Bike", length: 1.5, width: 0.55, height: 0.95, color: "#e8641b" },
  { id: "tank", name: "M1 A-Brahms Tank", label: "58. M1 A-Brahms Tank", length: 4.6, width: 2.3, height: 1.7, color: "#5a6644" },
  { id: "repoTruck", name: "Chevre Repo Wrecker", label: "59. Chevre Repo Wrecker", length: 3.95, width: 1.64, height: 1.58, color: "#1e2128" },
  BARGE_3500,
  { id: "pityCruiser", name: "Pity Cruiser", label: "Pity Cruiser", length: 3.70, width: 1.78, height: 1.60, color: "#772a89" },
  ASTRO_NAH,
  VIRTUE_SIGNAL,
  MOONLIGHT,
  SCREAMIN_CHICKEN,
  TOWN_BARGE,
  HOA_ENFORCER,
  { id: "wakeComplaint", name: "Wake Complaint", label: "60. Wake Complaint", length: 2.21, width: 0.87, height: 0.99, color: "#f62988" },
  { id: "skyhawk", name: "Sessna Skyhog", label: "61. Sessna Skyhog", length: 3.7, width: 4.4, height: 1.55, color: "#f2f0e8" },
  { id: "superCub", name: "Peeper Super Cub", label: "62. Peeper Super Cub", length: 3.3, width: 4.2, height: 1.6, color: "#f2b705" },
  { id: "pitts", name: "Pits Special", label: "63. Pits Special", length: 3.0, width: 3.4, height: 1.6, color: "#c22222" },
  { id: "cropDuster", name: "Krop Duster", label: "64. Krop Duster", length: 3.9, width: 4.6, height: 1.7, color: "#f2c018" },
  { id: "goose", name: "Grumpman Goose", label: "65. Grumpman Goose", length: 4.3, width: 5.0, height: 1.85, color: "#f0ece2" },
  { id: "mustang", name: "Pea-51 Mustank", label: "66. Pea-51 Mustank", length: 4.0, width: 4.3, height: 1.55, color: "#c9ced6" },
  { id: "bonanza", name: "Beachcraft Banana", label: "67. Beachcraft Banana", length: 3.7, width: 4.2, height: 1.45, color: "#f0e6d2" },
  ...Object.values(YACHTS).map(spec => ({ ...spec, label: spec.name })),
  ...Object.values(HOLIDAY_CAR_MODELS),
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

/** Retractable kickstand pivoted at its upper frame mount (ax, ay, az). */
function kickstand(parent, ctx, ax, ay, az, bx, by, bz, r, color) {
  const pivot = new THREE.Group();
  pivot.name = "KickstandPivot";
  pivot.position.set(ax, ay, az);
  pivot.rotation.order = "ZYX";
  tube(pivot, 0, 0, 0, bx - ax, by - ay, bz - az, r, color);
  parent.add(pivot);
  if (ctx) ctx.kickstand = pivot;
  return pivot;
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

// Stamp low-poly glass onto an existing cab profile rather than nesting a
// second extruded cabin inside the body. Cache per stock cab shape.
const fittedCabGlass = new Map();
function addFittedCabGlass(parent, id, shell, panes) {
  if (!fittedCabGlass.has(id)) {
    const target = new THREE.Mesh(shell.geometry, shell.material);
    const ray = new THREE.Raycaster();
    const pos = [], colors = [], indices = [];
    const dark = new THREE.Color("#253749"), bright = new THREE.Color("#5d7c92");
    const shade = new THREE.Color();
    for (const { axis, side, lower, upper } of panes) {
      const columns = 5, rows = 3, samples = [];
      for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
        const u = col / (columns-1), v = row / (rows-1);
        const offset = THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(lower[0], lower[1], u),
          THREE.MathUtils.lerp(upper[0], upper[1], u), v);
        const y = THREE.MathUtils.lerp(lower[2], upper[2], v);
        const forward = axis === "x";
        ray.ray.origin.set(forward ? 4*side : offset, y, forward ? offset : 4*side);
        ray.ray.direction.set(forward ? -side : 0, 0, forward ? 0 : -side);
        const hit = ray.intersectObject(target, false)[0];
        samples.push(hit ? pos.length/3 : -1);
        if (!hit) continue;
        hit.point[axis] += side * 0.012;
        pos.push(hit.point.x, hit.point.y, hit.point.z);
        shade.copy(dark).lerp(bright, v * (0.25 + 0.6*(1-u)));
        colors.push(shade.r, shade.g, shade.b);
      }
      for (let r = 1; r < rows; r++) for (let c = 1; c < columns; c++) {
        const i = r*columns+c;
        const a=samples[i-columns-1], b=samples[i-columns], d=samples[i-1], e=samples[i];
        if (Math.min(a,b,d,e) >= 0) indices.push(a,b,e,a,e,d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    fittedCabGlass.set(id, geometry);
  }
  const glass = addMesh(parent, fittedCabGlass.get(id).clone(), mat("#ffffff", { vertexColors: true, side: THREE.DoubleSide }));
  glass.name = "FittedCabGlass";
  glass.castShadow = false;
  return glass;
}

// Tire knobs stay inside the existing rolling radius and spin with the tire.
function addTreadBlocks(wheel, count, radius, radial, tangent, width) {
  const center = Math.sqrt(radius*radius-tangent*tangent/4) - radial/2;
  for (let i = 0; i < count; i++) {
    const a = i/count*Math.PI*2;
    box(wheel, radial, tangent, width, "#22252d", Math.cos(a)*center, Math.sin(a)*center, 0, 0, 0, a);
  }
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

  const spinGroup = new THREE.Group();
  pivot.add(spinGroup);

  const ringR = radius - tireTube;
  addMesh(spinGroup, new THREE.TorusGeometry(ringR, tireTube, 7, 18), mat(tire));
  // Rim ring just inside the tire
  addMesh(spinGroup, new THREE.TorusGeometry(ringR - tireTube * 0.55, 0.016, 5, 18), mat(rim));
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI;
    box(spinGroup, ringR * 1.86, spokeW, 0.022, rim, 0, 0, 0, 0, 0, a);
  }
  cylZ(spinGroup, 0.05, 0.09, "#3a4048", 0, 0, 0, 8);
  if (knobs > 0) {
    for (let i = 0; i < knobs; i++) {
      const a = (i / knobs) * Math.PI * 2;
      box(spinGroup, 0.07, 0.05, tireTube * 1.7, tire, Math.cos(a) * radius, Math.sin(a) * radius, 0, 0, 0, a);
    }
  }
  return { pivot, mesh: spinGroup, isFront, radius };
}

const CHROME = "#d8dfe6";
const STEEL = "#7d8794";
const DARK = "#1e2128";
const GLASS = "#26394d";


/** Four car-style wheels (createCarWheel) at the given axles. */
function carWheels(body, wheels, textures, { frontX, rearX, z, r = 0.26, width = 0.2, rim = "#cfd5dc", rearR, rearWidth, stampedSteel = false } = {}) {
  const tex = createWheelTexture(rim, stampedSteel);
  textures.push(tex);
  const tireMat = mat("#17191f");
  const capMat = mat(tex);
  for (const [x, isFront, rr, ww] of [
    [rearX, false, rearR ?? r, rearWidth ?? width],
    [frontX, frontX !== rearX, r, width],
  ]) {
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, rr, s * z);
      body.add(pivot);
      const mesh = createCarWheel(rr, ww, tireMat, capMat);
      pivot.add(mesh);
      wheels.push({ pivot, mesh, isFront, radius: rr });
    }
  }
}

/** Painted pixel sign panel (food-truck brands) as a canvas texture. */
function signTexture(draw) {
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 80;
  const ctx = canvas.getContext("2d");
  draw(ctx, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ------------------------------------------------------------------- bikes

function buildHarley(body, wheels, ctx) {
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
  kickstand(body, ctx, -0.15, 0.3, -0.14, -0.34, 0.02, -0.34, 0.024, STEEL);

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

// Material colors are baked per vertex. Batch only rigid meshes inside
// each existing group, so moving parts still animate normally.
function batchRigidParts(parent, name) {
  const bins=new Map();
  const pos=new THREE.Vector3(), n=new THREE.Vector3();
  const tint=new THREE.Color(), normalFrame=new THREE.Matrix3();
  const recycled=new Set();
  for (const mesh of [...parent.children]) {
    if (!mesh.isMesh || !mesh.visible || Array.isArray(mesh.material) || mesh.material.map) continue;
    const material=mesh.material;
    const key=[mesh.castShadow,mesh.receiveShadow,material.side].join();
    if (!bins.has(key)) bins.set(key,{p:[],n:[],c:[],cast:mesh.castShadow,receive:mesh.receiveShadow,side:material.side});
    const bin=bins.get(key), geom=mesh.geometry;
    const verts=geom.attributes.position, normals=geom.attributes.normal, colors=geom.attributes.color;
    const indices=geom.index;
    const count=indices ? indices.count : verts.count;
    mesh.updateMatrix(); normalFrame.getNormalMatrix(mesh.matrix);
    for(let i=0;i<count;i++){
      const id=indices ? indices.getX(i) : i;
      pos.fromBufferAttribute(verts,id).applyMatrix4(mesh.matrix);
      n.fromBufferAttribute(normals,id).applyNormalMatrix(normalFrame);
      tint.copy(material.color);
      if(material.vertexColors && colors) {
        tint.r*=colors.getX(id);tint.g*=colors.getY(id);tint.b*=colors.getZ(id);
      }
      bin.p.push(pos.x,pos.y,pos.z);bin.n.push(n.x,n.y,n.z);bin.c.push(tint.r,tint.g,tint.b);
    }
    mesh.removeFromParent();geom.dispose();recycled.add(material);
  }
  for (const {p,n,c,cast,receive,side} of bins.values()) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
    geo.setAttribute("normal",new THREE.Float32BufferAttribute(n,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(c,3));
    const mesh=addMesh(parent,geo,mat("#ffffff",{side,vertexColors:true}));
    mesh.name=name;mesh.castShadow=cast;mesh.receiveShadow=receive;
  }
  for(const material of recycled) material.dispose();
}

function buildSportBike(body, wheels, ctx) {
  const red = "#d8232a";
  const redHighlight = "#e84549";
  const redShadow = "#9e1722";
  const carbon = "#222731";
  const steel = "#a9b2bc";

  // Forward is +X. Closed contoured panels rather than one full-length slab.
  // Rows are [x, crownY, crownWidth, shoulderY, shoulderWidth,
  //             cheekY, cheekWidth, bellyY, bellyWidth].
  function shell(name, rows, finishes) {
    const rings = rows.map(([x, top, topW, shoulder, shoulderW, cheek, cheekW, bottom, bottomW]) => {
      const yz = [[top-.012,topW],[shoulder,shoulderW],[cheek,cheekW],[bottom,bottomW]];
      return [[x,top,0], ...yz.map(([y,z])=>[x,y,z]),
        [x,bottom,0], ...[...yz].reverse().map(([y,z])=>[x,y,-z])];
    });
    return aircraftSkin(body, name, rings, (i,k)=>finishes(i,Math.min(k,9-k)));
  }

  function panel(parent, name, color, outline, wanted) {
    const pos = [], normal = new THREE.Vector3(...wanted);
    for (let i=1; i<outline.length-1; i++) {
      const a=outline[0];
      let b=outline[i], c=outline[i+1];
      const va=new THREE.Vector3(...a);
      const n=new THREE.Vector3(...b).sub(va).cross(new THREE.Vector3(...c).sub(va));
      if (n.dot(normal)<0) [b,c]=[c,b];
      pos.push(...a,...b,...c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    geo.computeVertexNormals();
    const mesh=addMesh(parent,geo,mat(color));
    mesh.name=name;
    return mesh;
  }

  // Same wheel/steer pivots, ground radius and tire profile. The rims, brake
  // rotors and pinstripe now share the rotating part rather than the body.
  for (const [x, tireTube, front, rotor] of [[-.78,.082,false,.111],[.80,.066,true,.154]]) {
    const wheel=bikeWheel(body,x,.30,.30,{tireTube,rim:"#3a414a",spokes:0,isFront:front});
    wheels.push(wheel);
    const mesh=wheel.mesh;
    for(let i=0;i<5;i++){
      const a=i*Math.PI*2/5+.28;
      const spoke=box(mesh,.146,.022,.028,"#484f59",Math.cos(a)*.109,Math.sin(a)*.109,0,0,0,a+.20);
      spoke.name="Cast wheel spoke";
    }
    for (const s of [-1,1]) {
      const stripe=addMesh(mesh,new THREE.TorusGeometry(front ? .218 : .204,.007,4,18),mat(red),0,0,s*(front ? .067 : .084));
      stripe.castShadow=false;
      if(front || s<0){
        const disc=addMesh(mesh,new THREE.RingGeometry(rotor*.64,rotor,18),mat(steel,{side:THREE.DoubleSide}),0,0,s*.083);
        disc.name="Spinning brake rotor";
        disc.castShadow=false;
        cylZ(mesh,rotor*.6,.021,"#434b56",0,0,s*.071,10);
        for(let i=0;i<6;i++){
          const a=i*Math.PI/3+.09;
          cylZ(mesh,.009,.005,"#626e77",Math.cos(a)*rotor*.84,Math.sin(a)*rotor*.84,s*.085,5);
        }
      }
    }
  }

  const nose = shell("Tapered upper cowl and fairing", [
    [1.113,.758,.031,.723,.100,.684,.092,.638,.039],
    [1.053,.832,.112,.764,.174,.696,.161,.627,.082],
    [.941,.867,.140,.794,.215,.711,.192,.623,.092],
    [.742,.873,.142,.783,.220,.690,.207,.585,.120],
    [.532,.846,.147,.745,.224,.636,.193,.503,.139],
    [.347,.838,.141,.757,.222,.603,.189,.419,.132],
    [.101,.802,.119,.711,.191,.557,.164,.374,.124],
    [-.181,.726,.090,.654,.154,.503,.130,.386,.104],
  ], (i,k)=>i>=5 && k>=3 ? carbon : k===0 ? redHighlight : k>=4 ? redShadow : red);

  // Clip each lamp decal into the triangles that form the nose, then shift
  // one thin layer forward. Flat wedges over a rounded cowl either float
  // at the corners or disappear into the paint from a different angle.
  function noseInset(name,color,outline,s,gap) {
    const coords=nose.geometry.attributes.position, index=nose.geometry.index;
    const edge=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
    function clip(points,a,b) {
      const clipped=[];
      for (let i=0;i<points.length;i++) {
        const p=points[i],q=points[(i+1)%points.length];
        const dp=edge(a,b,p),dq=edge(a,b,q);
        if(dp>=0) clipped.push(p);
        if((dp<0 && dq>0)||(dp>0 && dq<0)) {
          const u=dp/(dp-dq);
          clipped.push([p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u]);
        }
      }
      return clipped;
    }
    for(let i=0;i<index.count;i+=3) {
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      const [a,b,c]=ids.map(j=>[coords.getY(j),coords.getZ(j)]);
      const area=edge(a,b,c);
      if(area<=1e-6) continue;
      const clipped=clip(clip(clip(outline.map(([y,z])=>[y,s*z]),a,b),b,c),c,a);
      if(clipped.length<3) continue;
      const x=ids.map(j=>coords.getX(j));
      const surface=clipped.map(p=>{
        const u=edge(b,c,p)/area,v=edge(c,a,p)/area;
        return [x[0]*u+x[1]*v+x[2]*(1-u-v)+gap,...p];
      });
      panel(body,name,color,surface,[1,0,0]).castShadow=false;
    }
  }

  shell("Tucked carbon belly pan", [
    [.538,.685,.079,.604,.123,.490,.133,.424,.103],
    [.385,.660,.096,.575,.146,.458,.153,.356,.124],
    [.063,.630,.110,.535,.151,.390,.155,.321,.119],
    [-.257,.588,.111,.512,.142,.401,.141,.347,.109],
    [-.405,.532,.082,.493,.102,.421,.10,.392,.080],
  ], (_,k)=>k===0 ? "#424955" : k>=3 ? "#171b22" : carbon);

  shell("Fuel tank with tapered knee pockets", [
    [.574,.848,.060,.823,.079,.792,.082,.772,.070],
    [.432,.928,.094,.889,.156,.831,.168,.798,.110],
    [.215,.984,.118,.927,.177,.857,.185,.804,.114],
    [.019,.972,.122,.909,.166,.841,.160,.800,.102],
    [-.170,.913,.085,.872,.129,.826,.105,.805,.083],
    [-.288,.861,.057,.844,.091,.822,.081,.809,.064],
  ], (_,k)=>k===0 ? redHighlight : k>=3 ? redShadow : red);
  addMesh(body,new THREE.CylinderGeometry(.044,.044,.015,9),mat(steel),.188,.987,0);

  shell("Sculpted rider saddle", [
    [-.156,.889,.049,.870,.080,.849,.087,.841,.061],
    [-.243,.906,.057,.880,.104,.855,.107,.842,.080],
    [-.414,.910,.061,.881,.109,.851,.110,.841,.080],
    [-.580,.935,.049,.906,.087,.872,.099,.855,.062],
  ], (_,k)=>k===0 ? "#414552" : "#252a33");

  shell("Short pointed subframe and tail", [
    [-.380,.850,.073,.825,.103,.782,.091,.731,.064],
    [-.573,.916,.084,.890,.125,.828,.106,.774,.068],
    [-.718,.953,.085,.923,.108,.875,.095,.812,.063],
    [-.897,.966,.061,.936,.087,.903,.070,.854,.043],
    [-1.005,.940,.043,.928,.062,.904,.049,.883,.033],
  ], (_,k)=>k===0 ? redHighlight : k>=3 ? redShadow : red);

  shell("Raked smoke windscreen", [
    [.995,.837,.078,.827,.131,.810,.126,.790,.087],
    [.880,.954,.081,.920,.131,.874,.134,.837,.092],
    [.749,1.051,.076,1.027,.111,.977,.126,.885,.094],
    [.625,1.068,.058,1.050,.091,1.008,.113,.907,.077],
  ], (i,k)=>k===0 ? "#48677b" : i===0 && k===1 ? "#334d60" : "#25384a");

  // Rake the visible fork into the upper triple clamp; floating calipers and
  // face hardware do not alter the steering or ground contact.
  for (const s of [-1,1]) {
    taperedTube(body,.646,.905,s*.084,.735,.549,s*.088,.038,.033,"#c29646",8);
    taperedTube(body,.733,.557,s*.088,.801,.315,s*.093,.026,.026,steel,8);
    box(body,.096,.091,.057,"#5c503d",.688,.338,s*.096,0,0,-.20);
    box(body,.058,.067,.041,"#9f8761",.701,.352,s*.123,0,0,-.16);
    tube(body,.763,.514,s*.093,.692,.391,s*.103,.009,carbon,5);
    tube(body,.589,.839,s*.137,-.092,.541,s*.152,.035,"#475461",6);
    tube(body,-.764,.302,s*.100,-.123,.452,s*.105,.039,"#383e49",6);
    tube(body,-.599,.806,s*.079,-.111,.531,s*.104,.024,"#515b65",6);
    cylZ(body,.054,.047,steel,-.159,.456,s*.123,8);
    cylZ(body,.086,.057,"#505a65",-.049,.442,s*.150,10);
    cylZ(body,.047,.015,"#646f79",-.049,.444,s*.184,9);
    box(body,.106,.032,.060,"#a1a9ae",-.216,.448,s*.216,0,0,.08);
    box(body,.105,.027,.042,carbon,-.222,.458,s*.216);

    tube(body,.596,.931,s*.066,.366,.996,s*.203,.020,carbon,7);
    tube(body,.366,.996,s*.203,.198,1.016,s*.233,.015,carbon,7);
    tube(body,.219,1.013,s*.221,.153,1.025,s*.293,.024,"#171b21",7);
    tube(body,.236,1.009,s*.213,.214,1.017,s*.295,.009,steel,5);
    tube(body,.835,.913,s*.122,.816,1.015,s*.277,.012,carbon,5);
    box(body,.115,.051,.047,carbon,.801,1.036,s*.284,0,s*.37,.14);

    // Side vents and livery hug the faceted nose rather than bolted-on wings.
    panel(body,"Recessed radiator inlet",carbon,
      [[.653,.704,s*.216],[.468,.721,s*.224],[.271,.668,s*.218],[.318,.589,s*.188],[.565,.626,s*.206]],[0,0,s]).castShadow=false;
    panel(body,"Radiator inner facet","#414b58",
      [[.606,.689,s*.220],[.478,.703,s*.228],[.396,.688,s*.224],[.482,.676,s*.220]],[0,0,s]).castShadow=false;
    panel(body,"Fairing slash","#eee9df",
      [[.605,.601,s*.203],[.307,.553,s*.194],[.196,.488,s*.171],[.381,.521,s*.187],[.569,.566,s*.201]],[0,0,s]).castShadow=false;
    panel(body,"Lime fairing pinstripe","#80b64c",
      [[.565,.563,s*.201],[.381,.518,s*.187],[.201,.483,s*.174],[.237,.473,s*.172],[.387,.502,s*.184]],[0,0,s]).castShadow=false;

    noseInset("Cutback headlamp bezel","#303846",[[.736,.029],[.797,.193],[.763,.220],[.686,.164],[.663,.035]],s,.007);
    noseInset("Inset headlamp lens","#d6e4eb",[[.728,.042],[.782,.189],[.755,.207],[.699,.157],[.679,.045]],s,.010);
    noseInset("Headlamp eyebrow","#f4f0e5",[[.728,.043],[.785,.189],[.756,.209],[.765,.187],[.720,.045]],s,.014);
    box(body,.036,.023,.06,"#efae55",.901,.696,s*.198,0,s*.31,-.15);
  }

  // Real gap above the tire, wrapped solid fender, not a second torus.
  for (let i=0;i<8;i++){
    const at = (j,s) => {
      const a=.50+j*.205;
      const w=.054+.043*Math.sin(j/8*Math.PI);
      return [.80+Math.cos(a)*.329,.30+Math.sin(a)*.329,s*w];
    };
    panel(body,"Front fender",i>1&&i<6?redHighlight:red,[at(i,-1),at(i,1),at(i+1,1),at(i+1,-1)],[Math.cos(.50+i*.205),1,0]);
  }
  fender(body,-.78,.30,.322,carbon,{arc:1.06,start:.91,tubeR:.014,widthScale:4.4});
  box(body,.235,.179,.24,"#353e48",-.048,.43,0);
  for(let i=0;i<3;i++) box(body,.213,.017,.266,"#596270",-.050,.378+i*.048,0);
  tube(body,-.058,.416,-.105,-.762,.355,-.105,.013,"#343e49",6);
  tube(body,-.060,.350,-.105,-.766,.237,-.105,.013,"#343e49",6);
  tube(body,.253,.394,.132,-.077,.311,.165,.026,"#8d7e66",7);
  taperedTube(body,-.080,.339,.194,-.534,.477,.202,.034,.059,steel,9);
  taperedTube(body,-.534,.477,.202,-.615,.503,.202,.059,.042,carbon,8);

  // Lens finishes are also lit by the existing two-wheel night rig.
  box(body,.028,.049,.113,"#ee5656",-1.010,.918,0,0,0,.12);
  box(body,.022,.094,.155,"#353d47",-.975,.788,0,0,0,.28);
  box(body,.013,.071,.133,"#e4e3d7",-.989,.786,0,0,0,.28);
  for(const s of [-1,1]) box(body,.026,.022,.045,"#d2994c",-.976,.805,s*.095);
  kickstand(body,ctx,-.1,.34,-.12,-.26,.02,-.3,.02,STEEL);

  batchRigidParts(body,"Ninja bodywork");
  for(const wheel of wheels) batchRigidParts(wheel.mesh,"Ninja rotating wheel");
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

function buildBicycle(body, wheels, ctx) {
  const teal = ctx?.color || "#1f8a8c";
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
  kickstand(body, ctx, -0.2, 0.34, -0.06, -0.38, 0.02, -0.26, 0.018, STEEL);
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
    if (paddles) addTreadBlocks(mesh, 9, r, 0.09, 0.07, w * 0.92);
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
  const ivory = "#f5edda", red = "#d93430", gold = "#ffb744", ink = "#203444";
  const alloy = "#ced5cc", rubber = "#222731";

  // Nose to tail. Keep the glass, belt line and swept paint bands on the
  // same shell so the canopy never cuts through the roof or the door skins.
  // x, half beam, crown, window sill, red stripe top/bottom, keel
  const stations = [
    [1.20,.085,.78,.722,.69,.65,.59],
    [1.13,.265,.88,.715,.67,.61,.51],
    [ .93,.422,1.10,.71,.65,.565,.43],
    [ .65,.49,1.285,.735,.65,.55,.385],
    [ .54,.50,1.30,.75,.655,.55,.375],
    [ .04,.50,1.31,.78,.68,.57,.375],
    [-.04,.50,1.31,.79,.69,.58,.375],
    [-.49,.48,1.26,.84,.74,.625,.415],
    [-.63,.43,1.205,.87,.78,.675,.47],
    [-.84,.295,1.13,.935,.865,.78,.615],
    [-1.05,.153,1.085,.974,.93,.872,.775],
    [-1.73,.104,1.09,1.025,.99,.95,.88],
    [-2.32,.066,1.095,1.056,1.037,1.008,.96],
  ];
  const rings = stations.map(([x,w,top,sill,hi,lo,base]) => {
    const half = [[w*.60,top-(top-sill)*.08],[w*.91,top-(top-sill)*.23],
      [w,sill],[w,hi],[w*.975,lo],[w*.96,lo-(lo-base)*.18],
      [w*.925,lo-(lo-base)*.38],[w*.68,base+(lo-base)*.08]];
    return [[x,top,0], ...half.map(([z,y]) => [x,y,z]), [x,base,0],
      ...half.reverse().map(([z,y]) => [x,y,-z])];
  });
  const canopy = ["#497b90","#345972","#1d384e"];
  const paint = [ivory,ivory,ivory,ivory,red,gold,ink,ivory,"#bcb7a9"];
  aircraftSkin(body, "Belle cabin and tail boom", rings, (i,k) => {
    const panel = Math.min(k,17-k);
    if (i === 1 || i === 2) return canopy[panel] ?? paint[panel];
    if (i === 4 || i === 6) {
      if (panel === 1) return "#42677c";
      if (panel === 2) return i === 4 ? "#203e54" : "#192e42";
    }
    return paint[panel];
  });

  // Follow actual pane edges, including the two bends in the windshield.
  function frame(a,b,r,color) {
    tube(body,...a,...b,r,color,5);
  }
  for (let i=1; i<=2; i++) frame(rings[i][0],rings[i+1][0],.016,ivory);
  for (const s of [-1,1]) {
    const edge = (i,k) => rings[i][s > 0 ? k : 18-k];
    for (let i=1; i<=2; i++) frame(edge(i,3),edge(i+1,3),.012,ink);
    // Wipers rest across the lower facets of the split windscreen.
    frame([1.129,.874,s*.135],[1.026,.997,s*.078],.009,rubber);
    frame([1.069,.953,s*.047],[.97,1.048,s*.193],.011,rubber);
    for (const i of [4,6]) {
      frame(edge(i,3),edge(i+1,3),.012,ink);
      for (const j of [i,i+1]) {
        frame(edge(j,2),edge(j,3),.011,ink);
        frame(edge(j,3),edge(j,4),.007,"#746e65");
        frame(edge(j,4),edge(j,7),.007,"#746e65");
      }
      box(body,.096,.022,.028,ink,stations[i+1][0]+.086,stations[i+1][3]-.043,s*(i === 4 ? .50 : .484),0,i === 4 ? 0 : -s*.044);
    }
    // Canted turbine stacks with dark openings and heat shields.
    taperedTube(body,-.45,1.31,s*.205,-.76,1.355,s*.23,.094,.074,STEEL);
    tube(body,-.75,1.354,s*.23,-.769,1.357,s*.231,.057,rubber,8);
  }
  aircraftSkin(body,"Turbine cowling",[
    [.38,1.29,.165,.085,.06],[.255,1.31,.29,.125,.09],
    [-.385,1.31,.315,.14,.13],[-.655,1.24,.24,.115,.116],
    [-.86,1.115,.135,.068,.059],
  ].map(row => aircraftOval(row,10)), (i,k) => i === 0 ? ink : ivory);
  for (const s of [-1,1]) {
    box(body,.265,.085,.022,ink,-.165,1.329,s*.296);
    for (let i=0;i<4;i++) box(body,.019,.086,.026,alloy,-.26+i*.062,1.329,s*.302,0,0,-.24);
    heroAirfoil(body,"Tailplane",[[0,-1.49,-1.83,1.01,.04],[.40,-1.56,-1.84,1.025,.026],
      [.52,-1.64,-1.84,1.045,.021]],s,i => i ? red : ivory);
    cylZ(body,.032,.04,s > 0 ? "#ff4735" : "#48dca4",-1.74,1.045,s*.52,6);
  }
  heroAirfoil(body,"Swept fin",[[.62,-2.32,-2.45,0,.025],[.99,-2.035,-2.38,0,.065],
    [1.32,-2.20,-2.43,0,.046],[1.38,-2.23,-2.44,0,.038],[1.49,-2.29,-2.45,0,.025]],
    1,i => [red,ivory,gold,red][i],true);
  box(body,.077,.044,.051,"#ff4735",-2.37,1.5,0);
  cylZ(body,.067,.23,STEEL,-2.32,1.14,.056,8);
  const tailRotor = new THREE.Group();
  tailRotor.position.set(-2.32,1.14,.142);
  body.add(tailRotor);
  for (let i=0;i<4;i++) {
    const angle = .5+i*Math.PI/2;
    const blade = (radius,length,color) => box(tailRotor,.058,length,.021,color,
      -Math.sin(angle)*radius,Math.cos(angle)*radius,0,0,0,angle);
    blade(.17,.295,rubber);
    blade(.336,.037,ivory);
    blade(.377,.045,red);
  }
  cylZ(tailRotor,.055,.093,alloy,0,0,0,8);
  addMesh(body,new THREE.TorusGeometry(.435,.024,5,24),mat(red),-2.32,1.14,.142);
  tube(body,-2.36,.725,0,-2.32,.705,.142,.017,ink);
  tube(body,-2.36,1.44,0,-2.32,1.575,.142,.017,ink);
  rotors.push({ group: tailRotor, axis: "z", speed: 22 });

  // Swashplate, pitch links and articulated blade grips.
  tube(body,.02,1.395,0,.02,1.65,0,.043,STEEL,8);
  tube(body,.02,1.47,0,.02,1.515,0,.119,ink,8);
  tube(body,.02,1.515,0,.02,1.54,0,.107,alloy,8);
  const rotor = new THREE.Group();
  rotor.position.set(.02,1.64,0);
  rotor.rotation.y = .6;
  body.add(rotor);
  tube(rotor,0,-.047,0,0,.066,0,.088,alloy,8);
  tube(rotor,0,.065,0,0,.083,0,.065,red,8);
  for (const s of [-1,1]) {
    tube(rotor,s*.08,-.12,0,s*.155,0,0,.014,alloy);
    box(rotor,.29,.052,.083,STEEL,s*.16,0,0);
    box(rotor,.105,.06,.127,ink,s*.255,0,0);
    box(rotor,1.69,.029,.166,rubber,s*1.145,0,0);
    box(rotor,.065,.029,.166,ivory,s*2.0225,0,0);
    box(rotor,.245,.029,.166,red,s*2.1775,0,0);
  }
  rotors.push({ group: rotor, axis: "y", speed: 9 });

  for (const s of [-1,1]) {
    const z = s*.5;
    tube(body,-.75,.07,z,.85,.07,z,.037,ink);
    tube(body,.835,.068,z,1.04,.134,z,.036,ink);
    tube(body,1.025,.127,z,1.13,.224,z,.034,ink);
    for (const x of [-.5,.55]) {
      tube(body,x,.075,z,x*.68,.465,s*.287,.033,alloy);
      tube(body,x-.067,.07,z,x+.067,.07,z,.046,STEEL);
      tube(body,x*.84,.27,s*.375,x*.84,.27,s*.542,.015,STEEL);
    }
    box(body,.935,.037,.089,ink,.02,.27,s*.54);
    box(body,.75,.012,.056,alloy,.02,.29,s*.54);
  }
  cylX(body,.079,.16,ink,1.02,.49,0);
  cylX(body,.061,.013,"#ffe7a1",1.105,.49,0);
  tube(body,1.12,.69,-.21,1.39,.74,-.24,.012,STEEL);

  // Bake the rigid pieces separately so both animated pivots stay live.
  batchRigidParts(body,"Belle 206 airframe");
  batchRigidParts(rotor,"Main rotor");
  batchRigidParts(tailRotor,"Tail rotor");
}

// ---------------------------------------------------------------- seaplane

function buildSeaplane(body, { rotors, color, finish }) {
  const white = color || "#f0ece2";
  const teal = color ? shadeHex(color, -0.18) : "#17808a";
  const control = "#d8d2c4";

  // Keep the Caravan's profile breaks. Windows and stripe share the skin
  // so neither can poke through the sloping roof, cowling or tail.
  // x, half width, crown, sill, stripe top, stripe bottom, belly
  const stations = [
    [1.90,.245,.97,.924,.88,.835,.80],
    [1.82,.325,1.115,1.02,.87,.76,.74],
    [1.42,.36,1.20,1.09,.89,.75,.62],
    [1.20,.37,1.25,1.13,.90,.755,.625],
    [1.08,.37,1.30,1.135,.91,.76,.627],
    [ .78,.37,1.45,1.135,.93,.77,.63],
    [ .34,.37,1.45,1.12,.95,.785,.638],
    [ .15,.37,1.45,1.11,.955,.795,.646],
    [-.19,.37,1.43,1.11,.965,.815,.685],
    [-.33,.37,1.39,1.10,.97,.825,.70],
    [-.63,.365,1.30,1.09,.98,.845,.735],
    [-.80,.36,1.25,1.08,.985,.855,.755],
    [-1.20,.35,1.23,1.075,1,.88,.80],
    [-1.95,.33,1.19,1.065,1.02,.976,.965],
    [-2.02,.31,1.045,1.03,1.015,.995,.98],
  ];
  const rings = stations.map(([x,w,top,sill,hi,lo,base]) => {
    const half = [[w*.64,top-(top-sill)*.06],[w*.855,top-(top-sill)*.22],
      [w*.965,sill],[w,hi],[w*.99,lo],[w*.87,base+(lo-base)*.18]];
    return [[x,top,0], ...half.map(([z,y]) => [x,y,z]), [x,base,0],
      ...half.reverse().map(([z,y]) => [x,y,-z])];
  });
  aircraftSkin(body,"Caravan fuselage",rings,(i,k) => {
    const panel = Math.min(k,13-k);
    if (i < 2 || panel === 4) return teal;
    if (i === 4 && panel < 2) return panel ? "#315166" : "#42667b";
    if (panel === 2 && (i === 4 || i === 5 || i === 7 || i === 9)) return GLASS;
    return white;
  });
  tube(body,...rings[4][0],...rings[5][0],.014,white);
  for (const s of [-1,1]) {
    const edge = (i,k) => rings[i][s > 0 ? k : 14-k];
    tube(body,...edge(4,2),...edge(5,2),.013,white);
    tube(body,1.55,.74,s*.295,1.32,.60,s*.34,.03,"#3a4048");
  }

  // One closed blade per station around the existing X-axis pivot.
  cylX(body,.105,.09,STEEL,1.932,.92,0);
  const prop = new THREE.Group();
  prop.position.set(1.98,.92,0);
  body.add(prop);
  for (let i=0; i<3; i++) {
    const angle = i * Math.PI * 2/3 + .4;
    const c = Math.cos(angle), s = Math.sin(angle);
    const blade = [[.03,.038],[.24,.075],[.66,.075],[.79,.068],[.82,.044]].map(([r,w]) =>
      [[.022,0],[.012,w],[-.012,w],[-.022,0],[-.012,-w],[.012,-w]]
        .map(([x,z]) => [x,r*c-z*s,r*s+z*c]));
    aircraftSkin(prop,"Propeller blade",blade,j => j >= 2 ? "#f2b705" : "#2b2f36");
  }
  const spinnerGeo = new THREE.ConeGeometry(.11,.3,10);
  spinnerGeo.rotateZ(-Math.PI/2);
  addMesh(prop,spinnerGeo,mat(teal),.1,0,0);
  rotors.push({ group: prop, axis: "x", speed: 26 });

  // Continuous high wing with the original dihedral, flush ailerons and
  // a short bevel along the leading edge and squared tips.
  const spans = [-2.39,-2.34,-1.97,-.4,.4,1.97,2.34,2.39];
  const wing = spans.map(z => {
    const y = 1.487 + Math.max(0,Math.abs(z)-.4)*.052;
    const bevel = Math.abs(z) === 2.39 ? .035 : 0;
    return [[.73-bevel,0],[.676-bevel,.045],[.23,.045],[.216,.045],
      [-.09+bevel,.028],[-.09+bevel,-.025],[.23,-.045],[.676-bevel,-.045]]
      .map(([x,h]) => [x,y+h,z]);
  });
  aircraftSkin(body,"Caravan high wing",wing,(i,k) => {
    if (i < 2 || i > 4) return teal;
    if (i !== 3 && k === 2) return teal;
    if (i !== 3 && k === 3) return control;
    return white;
  },true);
  for (const s of [-1,1]) {
    tube(body,.62,.72,s*.30,.50,1.52,s*1.3,.028,STEEL);
    tube(body,.05,.72,s*.30,.18,1.52,s*1.3,.028,STEEL);
  }

  // Rudder and stabilizer tips share edges with their fixed panels.
  heroAirfoil(body,"Caravan fin",[[1.05,-1.65,-2.04,0,.055],
    [1.68,-1.845,-2.08,0,.052],[1.72,-1.86,-2.08,0,.05]],1,
    (i,k) => i === 0 && (k === 2 || k === 3) ? white : teal,true);
  heroAirfoil(body,"Caravan stabilizer",[-.89,-.59,.59,.89].map(z =>
    [z,-1.63,-2.13,1.10,.035]),1,i => i === 1 ? white : teal);

  // Match the old float deck, keel and spread. The stripe follows the
  // chines all the way around the bows without a second overlapping hull.
  const floats = [
    [1.62,.09,.322,.313,.30,.289],[1.50,.15,.46,.345,.315,.27],
    [1.15,.16,.485,.365,.28,.18],[.90,.16,.50,.38,.26,.17],
    [.20,.16,.49,.40,.275,.14],[-.70,.16,.482,.385,.295,.20],
    [-.95,.155,.48,.38,.31,.278],[-1.18,.105,.36,.35,.339,.328],
  ];
  for (const s of [-1,1]) {
    const z = s*.58;
    const hull = floats.map(([x,w,top,hi,lo,base]) => [
      [x,top,z-w*.78],[x,top,z+w*.78],[x,hi,z+w],[x,lo,z+w],
      [x,base+.25*(lo-base),z+w*.73],[x,base,z],[x,base+.25*(lo-base),z-w*.73],
      [x,lo,z-w],[x,hi,z-w],
    ]);
    aircraftSkin(body,"Caravan pontoon",hull,(_,k) => k === 2 || k === 7 ? teal : white);
    tube(body,.95,.46,z,.72,.68,s*.26,.028,STEEL);
    tube(body,.35,.46,z,.72,.68,s*.26,.028,STEEL);
    tube(body,-.55,.46,z,-.30,.74,s*.24,.028,STEEL);
    tube(body,.05,.46,z,-.30,.74,s*.24,.028,STEEL);
    box(body,.2,.185,.03,teal,-1.16,.2525,z);
  }
  for (const x of [.65,-.3]) tube(body,x,.49,.58,x,.49,-.58,.024,STEEL);
  batchRigidParts(body,"Caravan airframe");
  batchRigidParts(prop,"Caravan propeller");

  // Non-stock finishes use a separate paint material. Keep the glass,
  // stripes and hardware on the vertex-colored material even for white paint.
  if (color && finish && finish !== "stock") {
    separatePaint(body.children.find(child => child.isMesh), color);
  }
}

function separatePaint(shell, color) {
  const geo = shell.geometry, colors = geo.attributes.color;
  const paint = [], trim = [], tint = new THREE.Color();
  const base = new THREE.Color(color).getHex();
  for (let i=0; i<colors.count; i+=3) {
    const indices = tint.fromBufferAttribute(colors,i).getHex() === base ? paint : trim;
    indices.push(i,i+1,i+2);
  }
  if (!paint.length) return;
  geo.setIndex(trim.concat(paint));
  geo.addGroup(0,trim.length,0);
  geo.addGroup(trim.length,paint.length,1);
  shell.material = [shell.material,mat(color,{side:shell.material.side})];
}

// ------------------------------------------------------------ small planes
// Landplanes + one amphibian, same chibi scale as the seaplane
// (length ~3-4.3, span ~3.4-5.0). Propellers join ctx.rotors (axis "x").

function planeProp(body, rotors, x, y, z, { r = 0.6, blades = 2, tip = "#f2b705", spinner = null } = {}) {
  const prop = new THREE.Group();
  prop.position.set(x, y, z);
  body.add(prop);
  for (let i = 0; i < blades; i++) {
    const blade = new THREE.Group();
    blade.rotation.x = (i / blades) * Math.PI * 2 + 0.5;
    prop.add(blade);
    box(blade, 0.035, r, 0.13, "#2b2f36", 0, r * 0.52, 0);
    if (tip) box(blade, 0.04, r * 0.22, 0.135, tip, 0, r * 0.92, 0);
  }
  if (spinner) {
    const geo = new THREE.ConeGeometry(0.11, 0.32, 10);
    geo.rotateZ(-Math.PI / 2);
    addMesh(prop, geo, mat(spinner), 0.1, 0, 0);
  } else {
    cylX(prop, 0.07, 0.12, STEEL, 0.02, 0, 0, 8);
  }
  rotors.push({ group: prop, axis: "x", speed: 30 });
  return prop;
}

function planeWing(body, { x, y, span, chord, color, tip = null, dihedral = 0.05, thick = 0.08 }) {
  for (const s of [-1, 1]) {
    box(body, chord, thick, span / 2, color, x, y + Math.abs(dihedral) * span * 0.22, s * span / 4, s * -dihedral, 0, 0);
    if (tip) {
      box(body, chord * 0.98, thick * 1.05, 0.44, tip,
        x, y + Math.abs(dihedral) * span * 0.44, s * (span / 2 - 0.22), s * -dihedral, 0, 0);
    }
    // aileron hint along the trailing edge
    box(body, chord * 0.3, thick * 0.5, span * 0.34, color,
      x - chord * 0.38, y + Math.abs(dihedral) * span * 0.3, s * span * 0.31, s * -dihedral, 0, 0);
  }
}

function planeTail(body, { x, y, finH, finColor, rudder = null, stabSpan, stabColor, finChord = 0.58 }) {
  profile(body, [
    [x + finChord * 0.55, y - 0.04], [x + finChord * 0.05, y + finH],
    [x - finChord * 0.5, y + finH * 0.94], [x - finChord * 0.52, y - 0.06],
  ], 0.09, finColor, { taper: 0 });
  if (rudder) {
    profile(body, [
      [x - finChord * 0.18, y + finH * 0.9], [x - finChord * 0.5, y + finH * 0.92],
      [x - finChord * 0.52, y], [x - finChord * 0.2, y],
    ], 0.11, rudder, { taper: 0 });
  }
  box(body, 0.44, 0.055, stabSpan, stabColor, x - 0.06, y + 0.03, 0);
  for (const s of [-1, 1]) box(body, 0.44, 0.06, 0.26, finColor, x - 0.06, y + 0.03, s * (stabSpan / 2 - 0.13));
}

function planeWheel(body, ctx, x, z, r, width = 0.15) {
  const tex = createWheelTexture("#565e68", true);
  ctx.textures.push(tex);
  const pivot = new THREE.Group();
  pivot.position.set(x, r, z);
  body.add(pivot);
  const mesh = createCarWheel(r, width, mat("#17191f"), mat(tex));
  pivot.add(mesh);
  ctx.wheels.push({ pivot, mesh, isFront: false, radius: r });
  return pivot;
}

/** Gear leg: strut from fuselage down to a wheel, optional wheel pant. */
function gearLeg(body, ctx, { x, z, r, topX, topY, topZ, pant = null, width = 0.15 }) {
  tube(body, topX, topY, topZ, x, r + 0.04, z, 0.032, STEEL);
  planeWheel(body, ctx, x, z, r, width);
  if (pant) {
    profile(body, [
      [x + r * 1.3, r + 0.02], [x + r * 0.65, r * 1.72], [x - r * 0.85, r * 1.66],
      [x - r * 1.5, r + 0.05], [x - r * 0.4, r * 0.6],
    ], width + 0.05, pant, { z, taper: 0.12 });
  }
}

// Polish details shared by the small planes.
function navLights(body, x, y, halfSpan) {
  box(body, 0.09, 0.06, 0.07, "#d8232a", x, y, -halfSpan); // port red
  box(body, 0.09, 0.06, 0.07, "#2ea84e", x, y, halfSpan); // starboard green
}
function antennaWire(body, mastX, mastY, finX, finY) {
  tube(body, mastX, mastY, 0, mastX - 0.03, mastY + 0.16, 0, 0.011, DARK);
  tube(body, mastX - 0.03, mastY + 0.16, 0, finX, finY, 0, 0.0045, DARK);
}
function doorOutline(body, x, y, w, h, z, color = "#4a5058") {
  box(body, w, 0.014, 0.01, color, x, y + h / 2, z);
  box(body, w, 0.014, 0.01, color, x, y - h / 2, z);
  box(body, 0.014, h, 0.01, color, x - w / 2, y, z);
  box(body, 0.014, h, 0.01, color, x + w / 2, y, z);
  box(body, 0.1, 0.022, 0.02, color, x - w / 2 + 0.1, y + 0.02, z); // handle
}

function buildSkyhawk(body, ctx) {
  const white = "#f2f0e8";
  const blue = "#28518f";
  profile(body, [
    [1.72, 0.78], [1.66, 1.05], [1.15, 1.16], [0.72, 1.34], [-0.25, 1.34],
    [-1.1, 1.18], [-1.88, 1.08], [-1.92, 0.92], [-1.0, 0.72], [0.4, 0.56], [1.45, 0.58],
  ], 0.72, white, { taper: 0.18, crown: 0.05 });
  profile(body, [[1.68, 0.82], [0.4, 0.9], [-1.86, 1.0], [-1.88, 0.9], [0.2, 0.76], [1.5, 0.72]], 0.75, blue, { taper: 0.12, crown: 0 });
  profile(body, [[1.02, 1.14], [0.7, 1.33], [0.05, 1.33], [0.05, 1.1]], 0.76, GLASS, { taper: 0.2, crown: 0.03 });
  for (const s of [-1, 1]) {
    box(body, 0.4, 0.28, 0.03, GLASS, -0.32, 1.18, s * 0.37);
    box(body, 0.3, 0.24, 0.03, GLASS, -0.78, 1.14, s * 0.35);
  }
  profile(body, [[1.74, 0.76], [1.68, 1.06], [1.3, 1.14], [1.3, 0.62]], 0.66, blue, { taper: 0.2, crown: 0.04 });
  planeProp(body, ctx.rotors, 1.86, 0.92, 0, { r: 0.58, spinner: blue });
  planeWing(body, { x: 0.28, y: 1.42, span: 4.4, chord: 0.78, color: white, tip: blue });
  box(body, 0.82, 0.09, 0.78, white, 0.28, 1.44, 0);
  for (const s of [-1, 1]) {
    tube(body, 0.55, 0.66, s * 0.3, 0.42, 1.4, s * 1.35, 0.026, STEEL);
    tube(body, -0.05, 0.66, s * 0.3, 0.1, 1.4, s * 1.35, 0.026, STEEL);
  }
  planeTail(body, { x: -1.78, y: 1.02, finH: 0.58, finColor: blue, rudder: white, stabSpan: 1.55, stabColor: white });
  gearLeg(body, ctx, { x: 1.28, z: 0, r: 0.17, topX: 1.32, topY: 0.62, topZ: 0, pant: blue });
  for (const s of [-1, 1]) {
    gearLeg(body, ctx, { x: 0.02, z: s * 0.54, r: 0.21, topX: 0.1, topY: 0.62, topZ: s * 0.3, pant: blue });
    doorOutline(body, 0.32, 1.0, 0.78, 0.72, s * 0.375);
    box(body, 0.2, 0.035, 0.12, STEEL, -0.18, 0.6, s * 0.4); // cabin step
  }
  navLights(body, 0.28, 1.52, 2.18);
  box(body, 0.05, 0.09, 0.3, "#ffe9a8", 0.68, 1.46, -0.85); // landing light
  tube(body, 0.55, 1.38, -1.5, 0.72, 1.3, -1.5, 0.014, STEEL); // pitot
  tube(body, 1.45, 0.66, 0.24, 1.3, 0.5, 0.3, 0.032, "#3a4048"); // exhaust
  antennaWire(body, -0.35, 1.36, -1.82, 1.58);
  box(body, 0.22, 0.06, 0.1, white, -1.82, 1.34, 0); // fin stripe
}

function buildSuperCub(body, ctx) {
  const yellow = "#f2b705";
  const black = "#1e2128";
  // Taildragger stance: nose high, tail low.
  profile(body, [
    [1.62, 0.92], [1.56, 1.22], [1.05, 1.34], [0.6, 1.52], [-0.3, 1.44],
    [-1.15, 1.05], [-1.72, 0.82], [-1.74, 0.66], [-0.9, 0.62], [0.5, 0.66], [1.4, 0.74],
  ], 0.66, yellow, { taper: 0.18, crown: 0.05 });
  profile(body, [[1.58, 0.98], [0.3, 1.06], [-1.66, 0.8], [-1.68, 0.7], [0.2, 0.88], [1.42, 0.86]], 0.69, black, { taper: 0.12, crown: 0 });
  profile(body, [[0.95, 1.3], [0.58, 1.5], [-0.15, 1.44], [-0.15, 1.18]], 0.7, GLASS, { taper: 0.2, crown: 0.03 });
  for (const s of [-1, 1]) box(body, 0.36, 0.3, 0.03, GLASS, -0.42, 1.28, s * 0.34);
  profile(body, [[1.64, 0.9], [1.58, 1.24], [1.24, 1.3], [1.24, 0.76]], 0.6, yellow, { taper: 0.2, crown: 0.04 });
  box(body, 0.3, 0.1, 0.4, black, 1.45, 1.3, 0); // anti-glare / cowl top
  planeProp(body, ctx.rotors, 1.76, 1.06, 0, { r: 0.56 });
  planeWing(body, { x: 0.3, y: 1.56, span: 4.2, chord: 0.8, color: yellow, tip: black });
  box(body, 0.84, 0.09, 0.7, yellow, 0.3, 1.58, 0);
  for (const s of [-1, 1]) {
    tube(body, 0.6, 0.72, s * 0.28, 0.48, 1.52, s * 1.3, 0.026, black);
    tube(body, -0.02, 0.72, s * 0.28, 0.12, 1.52, s * 1.3, 0.026, black);
    // splayed bush gear with big tundra tires
    tube(body, 0.72, 0.7, s * 0.26, 0.52, 0.34, s * 0.56, 0.034, yellow);
    tube(body, 0.18, 0.68, s * 0.26, 0.52, 0.34, s * 0.56, 0.034, yellow);
    planeWheel(body, ctx, 0.52, s * 0.58, 0.3, 0.26);
  }
  planeTail(body, { x: -1.6, y: 0.78, finH: 0.52, finColor: yellow, rudder: black, stabSpan: 1.45, stabColor: yellow });
  tube(body, -1.58, 0.66, 0, -1.62, 0.12, 0, 0.026, STEEL);
  planeWheel(body, ctx, -1.62, 0, 0.1, 0.09);
  // lightning bolt cheatline, jury struts, door split, tail brace wires
  for (const s of [-1, 1]) {
    box(body, 0.8, 0.08, 0.02, black, 0.62, 0.96, s * 0.345, 0, 0, 0.16);
    box(body, 0.65, 0.08, 0.02, black, -0.05, 0.9, s * 0.345, 0, 0, -0.1);
    tube(body, 0.48, 1.52, s * 1.3, 0.4, 1.18, s * 0.82, 0.014, black);
    tube(body, 0.12, 1.52, s * 1.3, 0.18, 1.18, s * 0.82, 0.014, black);
    box(body, 0.03, 0.52, 0.02, black, 0.08, 1.3, s * 0.345); // door split
    tube(body, -1.62, 1.24, 0, -1.68, 0.84, s * 0.66, 0.01, black);
    box(body, 0.3, 0.16, 0.2, black, 0.45, 0.52, s * 0.48, 0, 0, 0.5); // bungee cover
  }
  navLights(body, 0.3, 1.66, 2.08);
  antennaWire(body, -0.5, 1.42, -1.64, 1.28);
}

function buildPitts(body, ctx) {
  const red = "#c22222";
  const white = "#f6f2ea";
  profile(body, [
    [1.45, 0.72], [1.4, 1.02], [0.9, 1.12], [0.45, 1.2], [-0.35, 1.14],
    [-1.25, 0.98], [-1.58, 0.9], [-1.6, 0.74], [-0.8, 0.6], [0.5, 0.52], [1.28, 0.56],
  ], 0.62, red, { taper: 0.2, crown: 0.06 });
  profile(body, [[1.42, 0.78], [0.2, 0.86], [-1.54, 0.92], [-1.56, 0.82], [0.1, 0.72], [1.3, 0.68]], 0.65, white, { taper: 0.12, crown: 0 });
  // bubble canopy
  profile(body, [[0.52, 1.12], [0.28, 1.38], [-0.42, 1.36], [-0.62, 1.1]], 0.52, GLASS, { taper: 0.3, crown: 0.08 });
  profile(body, [[1.48, 0.7], [1.42, 1.04], [1.05, 1.1], [1.05, 0.58]], 0.58, red, { taper: 0.2, crown: 0.04 });
  planeProp(body, ctx.rotors, 1.6, 0.88, 0, { r: 0.6, spinner: white });
  // staggered biplane wings, white tips + red sunburst stripes
  planeWing(body, { x: 0.48, y: 1.5, span: 3.4, chord: 0.62, color: red, tip: white, dihedral: 0.02 });
  planeWing(body, { x: 0.24, y: 0.8, span: 3.2, chord: 0.62, color: red, tip: white, dihedral: 0.06 });
  box(body, 0.66, 0.08, 0.62, red, 0.48, 1.52, 0);
  for (const s of [-1, 1]) {
    for (const z of [0.55, 1.25]) {
      tube(body, 0.62, 0.86, s * z, 0.78, 1.46, s * z, 0.022, white);
      tube(body, 0.02, 0.86, s * z, 0.2, 1.46, s * z, 0.022, white);
      tube(body, 0.62, 0.86, s * z, 0.2, 1.46, s * z, 0.012, DARK); // flying wire
    }
    tube(body, 0.3, 1.18, s * 0.2, 0.55, 1.48, s * 0.3, 0.024, red); // cabane
    gearLeg(body, ctx, { x: 0.55, z: s * 0.5, r: 0.22, topX: 0.45, topY: 0.62, topZ: s * 0.26, pant: red });
  }
  planeTail(body, { x: -1.48, y: 0.86, finH: 0.5, finColor: red, rudder: white, stabSpan: 1.3, stabColor: red });
  tube(body, -1.5, 0.72, 0, -1.54, 0.1, 0, 0.024, STEEL);
  planeWheel(body, ctx, -1.54, 0, 0.09, 0.08);
  // sunburst stripes on the upper wing, checker rudder, canopy frame
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      box(body, 0.6, 0.02, 0.14, white, 0.48, 1.56, s * (0.55 + i * 0.42), 0, s * (0.35 - i * 0.12), 0);
    }
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
      if ((r + c) % 2) box(body, 0.11, 0.13, 0.02, red, -1.62 + c * 0.12, 1.02 + r * 0.14, s * 0.06);
    }
    tube(body, 1.25, 0.62, s * 0.24, 1.05, 0.48, s * 0.3, 0.03, "#3a4048"); // exhaust
    box(body, 0.5, 0.07, 0.02, white, 0.55, 0.34, s * 0.6, 0, 0, 0.06); // pant stripe
  }
  box(body, 0.06, 0.05, 0.5, red, 0.3, 1.4, 0); // canopy frame
  navLights(body, 0.48, 1.56, 1.68);
}

function buildCropDuster(body, ctx) {
  const yellow = "#f2c018";
  const blue = "#1d4e89";
  profile(body, [
    [1.85, 0.8], [1.78, 1.12], [1.2, 1.24], [0.55, 1.3], [0.1, 1.62],
    [-0.55, 1.58], [-1.3, 1.2], [-1.95, 1.08], [-1.98, 0.9], [-1.0, 0.72], [0.6, 0.58], [1.6, 0.6],
  ], 0.7, yellow, { taper: 0.16, crown: 0.05 });
  profile(body, [[1.8, 0.84], [0.4, 0.92], [-1.92, 1.02], [-1.94, 0.9], [0.3, 0.78], [1.62, 0.74]], 0.73, blue, { taper: 0.12, crown: 0 });
  // hopper ahead of the high cockpit
  profile(body, [[0.95, 1.2], [0.62, 1.46], [0.18, 1.44], [0.18, 1.2]], 0.6, blue, { taper: 0.15, crown: 0.03 });
  profile(body, [[0.14, 1.34], [-0.05, 1.6], [-0.52, 1.56], [-0.6, 1.3]], 0.58, GLASS, { taper: 0.22, crown: 0.04 });
  profile(body, [[1.88, 0.78], [1.8, 1.14], [1.42, 1.22], [1.42, 0.64]], 0.64, yellow, { taper: 0.2, crown: 0.04 });
  for (const s of [-1, 1]) {
    tube(body, 1.55, 0.72, s * 0.3, 1.3, 0.58, s * 0.36, 0.035, "#3a4048"); // turboprop exhaust
    box(body, 0.34, 0.26, 0.03, GLASS, -0.78, 1.32, s * 0.34);
  }
  planeProp(body, ctx.rotors, 2.0, 0.96, 0, { r: 0.66, blades: 3, spinner: blue });
  planeWing(body, { x: 0.15, y: 0.74, span: 4.6, chord: 0.85, color: yellow, tip: blue, dihedral: 0.04 });
  // spray boom behind the trailing edge with nozzle ticks
  tube(body, -0.62, 0.6, -2.0, -0.62, 0.6, 2.0, 0.024, STEEL);
  for (let i = 0; i < 11; i++) {
    box(body, 0.05, 0.12, 0.04, blue, -0.62, 0.52, -1.9 + i * 0.38);
  }
  for (const s of [-1, 1]) {
    tube(body, -0.3, 0.72, s * 0.3, -0.62, 0.62, s * 1.2, 0.02, STEEL);
    gearLeg(body, ctx, { x: 0.62, z: s * 0.62, r: 0.28, topX: 0.5, topY: 0.66, topZ: s * 0.3, width: 0.2 });
  }
  planeTail(body, { x: -1.84, y: 1.0, finH: 0.66, finColor: blue, rudder: yellow, stabSpan: 1.6, stabColor: yellow });
  tube(body, -1.86, 0.88, 0, -1.9, 0.12, 0, 0.026, STEEL);
  planeWheel(body, ctx, -1.9, 0, 0.11, 0.09);
  // hopper lid, pump windmill, beacon, GPS dome, wing walks
  box(body, 0.5, 0.06, 0.44, yellow, 0.42, 1.47, 0);
  cylZ(body, 0.09, 0.08, blue, 0.42, 1.52, 0, 10).rotation.x = Math.PI / 2;
  const pump = new THREE.Group();
  pump.position.set(-0.15, 0.42, 0);
  body.add(pump);
  for (let i = 0; i < 4; i++) box(pump, 0.03, 0.3, 0.09, STEEL, 0, 0, 0, (i / 4) * Math.PI * 2, 0, 0);
  ctx.rotors.push({ group: pump, axis: "x", speed: 18 });
  tube(body, -0.15, 0.58, 0, -0.15, 0.46, 0, 0.025, STEEL);
  box(body, 0.09, 0.09, 0.09, "#d8232a", -1.88, 1.7, 0); // beacon
  addMesh(body, new THREE.SphereGeometry(0.09, 10, 8), mat("#f6f2ea"), -0.85, 1.42, 0);
  for (const s of [-1, 1]) {
    box(body, 0.6, 0.02, 0.5, DARK, 0.12, 0.8, s * 0.62); // wing walk
    doorOutline(body, -0.35, 1.26, 0.48, 0.54, s * 0.355);
  }
  navLights(body, 0.15, 0.86, 2.28);
}

/**
 * Closed faceted skins for hand-shaped vehicles. Each station describes the
 * actual cross section; paint bands share that skin, rather than sitting on
 * oversized blocks that change the silhouette or obscure the glass.
 */
function aircraftSkin(parent, name, rings, paint, reverse = false) {
  const vertices = [], rgb = [], indices = [];
  const shadeCache = new Map();
  const emit = (points, color) => {
    if (!shadeCache.has(color)) shadeCache.set(color, new THREE.Color(color));
    const c = shadeCache.get(color);
    const base = vertices.length / 3;
    for (const p of points) {
      vertices.push(...p);
      rgb.push(c.r, c.g, c.b);
    }
    for (let j = 1; j < points.length - 1; j++) {
      if (reverse) indices.push(base, base + j + 1, base + j);
      else indices.push(base, base + j, base + j + 1);
    }
  };
  const end = rings.length - 1, size = rings[0].length;
  for (let i = 0; i < end; i++) for (let k = 0; k < size; k++) {
    const n = (k + 1) % size;
    emit([rings[i][k], rings[i + 1][k], rings[i + 1][n], rings[i][n]], paint(i, k));
  }
  emit(rings[0], paint(0, 0));
  emit([...rings[end]].reverse(), paint(end - 1, 0));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = addMesh(parent, geo, mat("#ffffff", { vertexColors: true }));
  mesh.name = name;
  return mesh;
}

// Edge profile travels from leading edge, over the upper airfoil, then back
// under the tip. A single continuous mesh per wing carries the full livery.
function heroAirfoil(parent, name, stations, side, paint, vertical = false) {
  const rings = stations.map(([span, lead, trail, center, half]) => {
    const chord = lead - trail;
    return [[1,0],[0.77,1],[0.38,0.73],[0,0],[0.42,-0.52],[0.82,-0.7]].map(([u,v]) =>
      vertical ? [trail + u * chord, span, center + half * v] :
        [trail + u * chord, center + half * v, side * span]);
  });
  return aircraftSkin(parent, name, rings, paint, !vertical && side > 0);
}

function aircraftOval([x, mid, width, top, bottom], steps = 12) {
  return Array.from({length: steps}, (_, k) => {
    const angle = (k / steps) * Math.PI * 2;
    const y = Math.cos(angle);
    return [x, mid + y * (y > 0 ? top : bottom), width * Math.sin(angle)];
  });
}

// Project windows and painted lettering onto the existing side panel. The
// side coordinates are independent of viewing angle and never float.
function aircraftSideDecal(parent, shell, side, texture, [left, right, bottom, top]) {
  const caster = new THREE.Raycaster();
  caster.ray.direction.set(0, 0, -side);
  const pos = [], uv = [], index = [];
  const columns = 10, rows = 5;
  for (let row = 0; row <= rows; row++) for (let col = 0; col <= columns; col++) {
    const u = col / columns, v = row / rows;
    const x = THREE.MathUtils.lerp(left, right, u), y = THREE.MathUtils.lerp(bottom, top, v);
    caster.ray.origin.set(x, y, 4 * side);
    const hit = caster.intersectObject(shell, false)[0];
    if (!hit) return;
    pos.push(x, y, hit.point.z + side * 0.004);
    uv.push(side > 0 ? u : 1 - u, v);
    if (row && col) {
      const a = row * (columns + 1) + col;
      index.push(a, a - 1, a - columns - 2, a, a - columns - 2, a - columns - 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(side > 0 ? index : index.reverse());
  geo.computeVertexNormals();
  const graphic = addMesh(parent, geo, mat(texture, { alphaTest: 0.45, side: THREE.DoubleSide }));
  graphic.castShadow = false;
}

function buildGoose(body, ctx) {
  const cream = ctx.color || "#f0ece2";
  const ink = "#14374a", teal = "#276773", orange = "#d97a39";
  const sides = [
    // x, half beam, crown, stripe crest, chine, keel. The jump between
    // x=0.13 and x=0.08 models the actual bottom step of the flying boat.
    [2.06,0.055,0.93,0.82,0.76,0.73], [1.91,0.24,1.04,0.89,0.72,0.58],
    [1.54,0.385,1.14,0.94,0.65,0.46], [1.02,0.455,1.215,1.0,0.63,0.4],
    [0.73,0.47,1.49,1.04,0.63,0.39], [0.34,0.47,1.53,1.05,0.63,0.39],
    [0.13,0.465,1.525,1.05,0.63,0.39], [0.08,0.46,1.52,1.05,0.64,0.52],
    [-0.51,0.44,1.48,1.08,0.73,0.6], [-0.98,0.34,1.395,1.095,0.8,0.72],
    [-1.53,0.22,1.28,1.10,0.91,0.86], [-2.10,0.07,1.15,1.08,1.0,0.96],
  ];
  const rings = sides.map(([x,w,roof,stripe,chine,keel]) => {
    const half = [[w*0.57,roof-0.025],[w*0.94,stripe+(roof-stripe)*0.37],
      [w,stripe],[w*0.998,stripe-0.04],[w*0.9,chine]];
    return [[x,roof,0], ...half.map(([z,y])=>[x,y,z]),
      [x,keel,0], ...[...half].reverse().map(([z,y])=>[x,y,-z])];
  });
  const shell = aircraftSkin(body, "Stepped flying-boat hull", rings, (i,k) => {
    const panel = Math.min(k, 11-k);
    if (i === 3 && panel === 0) return "#436a7b"; // sloping windscreen
    if (i === 3 && panel === 1) return "#284858";
    if (i === 4 && panel === 1) return "#2b5163"; // pilot side windows
    return [cream, cream, cream, orange, ink, teal][panel];
  });
  tube(body, 1.02,1.22,0, 0.73,1.50,0, 0.016, cream);
  const titles = signTexture((c,w,h) => {
    c.fillStyle = "#f6e9cd";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 22px sans-serif";
    c.fillText("MANGROVE", w/2, h*0.41);
    c.fillStyle = "#edb981";
    c.font = "bold 13px sans-serif";
    c.fillText("AIR CHARTER", w/2, h*0.72);
  });
  ctx.textures.push(titles);
  const wing = [
    [0,0.82,-0.29,1.545,0.075], [1.62,0.80,-0.27,1.575,0.065],
    [2.08,0.72,-0.20,1.597,0.058], [2.36,0.60,-0.12,1.609,0.047],
    [2.48,0.51,0.02,1.61,0.027], [2.5,0.43,0.15,1.61,0.012],
  ];
  const stabilizer = [[0,-1.53,-2.12,1.18,0.045],[0.65,-1.6,-2.13,1.195,0.033],
    [0.83,-1.69,-2.10,1.205,0.028],[0.9,-1.78,-2.03,1.205,0.014]];
  for (const s of [-1, 1]) {
    aircraftSideDecal(body, shell, s, titles, [-0.98,-0.19,0.843,1.007]);
    for (const [x,z,y,r] of [[0.03,0.448,1.249,0.10],[-0.35,0.435,1.249,0.10],[-0.71,0.387,1.232,0.087]]) {
      const bezel = cylZ(body, r, 0.028, "#abc2bf", x, y, s * z, 12);
      const pane = cylZ(body, r * 0.78, 0.020, "#284858", x, y, s * (z+0.016), 12);
      // Aft windows follow the tapered cabin, not a parallel slab.
      if (x < -0.5) { bezel.rotation.y = -s * 0.20; pane.rotation.y = -s * 0.20; }
    }
    heroAirfoil(body, "Tapered high wing", wing, s, (i,k) => i >= 2 ? teal : k >= 3 ? "#cad7cc" : cream);
    heroAirfoil(body, "Rounded tailplane", stabilizer, s, (i,k) => i > 0 ? teal : k < 3 ? cream : "#b4c5c4");
    const z = s * 1.08;
    // Concentric cowl and faired nacelle, recessed behind the rotating prop.
    taperedTube(body, 0.86,1.57,z, 0.18,1.585,z, 0.274,0.172, cream, 12);
    taperedTube(body, 0.18,1.585,z, -0.39,1.61,z, 0.172,0.048, cream, 12);
    taperedTube(body, 1.12,1.57,z, 0.86,1.57,z, 0.261,0.279, orange, 12);
    taperedTube(body, 1.17,1.57,z, 1.12,1.57,z, 0.217,0.261, orange, 12);
    cylX(body, 0.211, 0.027, "#2e3941", 1.15,1.57,z, 12);
    planeProp(body, ctx.rotors, 1.24,1.57,z, { r:0.56, blades:3, spinner:ink });
    tube(body, 0.66,1.33,z, 0.48,1.26,z+s*0.10, 0.038,DARK,8);
    const floatZ = s * 2.07;
    const floatRings = [[0.99,0.80,0.03,0.05,0.04],[0.77,0.805,0.136,0.10,0.09],
      [0.25,0.79,0.16,0.10,0.12],[-0.18,0.785,0.122,0.075,0.08],[-0.62,0.785,0.039,0.034,0.034]]
      .map(station => aircraftOval(station, 8).map(([x,y,z]) => [x,y,z+floatZ]));
    aircraftSkin(body, "Outrigger float", floatRings, (_,k) => k < 2 || k > 5 ? cream : teal);
    tube(body,0.66,0.89,floatZ, 0.64,1.58,s*2.01, 0.033,ink);
    tube(body,-0.11,0.85,floatZ, -0.06,1.58,s*2.01, 0.03,ink);
    tube(body,0.58,0.90,floatZ, -0.06,1.57,s*2.01, 0.014,STEEL);
    gearLeg(body, ctx, { x:0.55,z:s*0.56,r:0.2,topX:0.6,topY:0.62,topZ:s*0.38 });
    box(body, 0.08,0.043,0.072, s<0 ? "#dc333a" : "#54bd77", 0.48,1.607,s*2.48);
  }
  heroAirfoil(body, "Swept flying-boat fin", [
    [1.07,-1.17,-2.16,0,0.074], [1.39,-1.54,-2.18,0,0.065],
    [1.76,-1.75,-2.17,0,0.045], [1.84,-1.87,-2.10,0,0.024],
  ], 1, (i,k) => i===2 ? orange : k===2 || k===3 ? teal : cream, true);
  box(body,0.20,0.045,0.07,STEEL, 1.74,1.085,0);
  const tailGear = new THREE.Group();
  body.add(tailGear);
  body.userData.retractableTailGear = tailGear;
  tube(tailGear, -1.95,0.95,0, -1.98,0.76,0, 0.026,STEEL);
  planeWheel(tailGear, ctx, -1.98, 0, 0.11, 0.09).position.y = 0.68;
}

function buildMustang(body, ctx) {
  const silver = ctx.color || "#c9ced6";
  const red = "#a92b29", ivory = "#f4ead4", charcoal = "#37404a";
  const metal = "#a6aeb9";
  const shape = [
    [1.92,0.91,0.175,0.163,0.178], [1.76,0.91,0.247,0.229,0.253],
    [1.62,0.9,0.286,0.254,0.292], [1.49,0.9,0.303,0.271,0.31],
    [0.92,0.91,0.323,0.294,0.323], [0.42,0.92,0.329,0.31,0.337],
    [-0.16,0.94,0.316,0.303,0.342], [-0.73,0.925,0.237,0.238,0.285],
    [-1.26,0.932,0.147,0.151,0.195], [-1.68,0.925,0.094,0.121,0.118],
    [-2.01,0.915,0.043,0.064,0.073],
  ];
  const shell = aircraftSkin(body, "Tapered aluminum monocoque", shape.map(q => aircraftOval(q)), (i,k) => {
    if (i === 0) return red;
    if (i === 1 || i === 2) return (i+k) % 2 === 0 ? red : ivory;
    if (i < 5 && (k === 0 || k === 11)) return "#4d533e"; // anti-glare panel
    return k >= 4 && k <= 7 ? metal : silver;
  });
  const canopy = [
    [0.48,1.19,0.155,0.027,0.012], [0.26,1.227,0.198,0.178,0.042],
    [0.06,1.24,0.229,0.252,0.065], [-0.26,1.219,0.222,0.257,0.057],
    [-0.58,1.182,0.176,0.178,0.052], [-0.81,1.137,0.101,0.052,0.027],
  ];
  aircraftSkin(body, "Bubble canopy and fitted sill", canopy.map(q => aircraftOval(q)), (i,k) => {
    if (k >= 4 && k <= 7) return silver;
    if (i === 0) return "#2b495f"; // separate forward windshield
    return ["#6993ad","#52748c","#395269","#24394d","#233449","#334b60"][Math.min(k,11-k)];
  });
  for (const s of [-1, 1]) {
    const frame = [[0.26,1.402,0],[0.26,1.378,s*0.10],[0.26,1.317,s*0.172],[0.26,1.232,s*0.20]];
    for (let i=0;i<frame.length-1;i++) tube(body,...frame[i],...frame[i+1],0.011,silver);
    for (let i=0;i<6;i++) {
      const x=1.405-i*0.115;
      tube(body,x+0.03,1.014,s*0.278,x-0.072,0.979,s*(0.307+i*0.0023),0.025,DARK,7);
    }
  }
  planeProp(body, ctx.rotors, 2.00,0.91,0, { r:0.72,blades:4,spinner:red });
  const wing = [
    [0,0.82,-0.98,0.737,0.079], [0.45,0.82,-0.80,0.748,0.073],
    [1.10,0.71,-0.58,0.785,0.058], [1.26,0.67,-0.532,0.796,0.054],
    [1.46,0.62,-0.474,0.808,0.048], [1.58,0.60,-0.437,0.815,0.043],
    [1.90,0.52,-0.333,0.835,0.032], [2.08,0.43,-0.253,0.847,0.025],
    [2.15,0.26,-0.143,0.852,0.014],
  ];
  const stabilizer = [[0,-1.25,-1.99,0.984,0.040],[0.57,-1.43,-2.03,0.995,0.027],
    [0.73,-1.52,-1.98,0.999,0.022],[0.81,-1.62,-1.88,1.0,0.010]];
  const graphic = signTexture((c,w,h) => {
    c.fillStyle = "#5a2728";
    c.fillRect(w*0.25,h*0.04,w*0.5,h*0.92);
    c.fillStyle = ivory;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "italic bold 63px sans-serif";
    c.fillText("51",w/2,h*0.53);
  });
  ctx.textures.push(graphic);
  for (const s of [-1, 1]) {
    heroAirfoil(body, "Tapered laminar wing", wing, s, (i,k) => {
      if (i >= 6) return red;
      if (i === 2 || i === 4) return ivory;
      if (i === 3) return charcoal;
      return k >= 3 ? metal : silver;
    });
    heroAirfoil(body, "Tapered elevator", stabilizer, s, (i,k) => i > 1 ? red : k<3 ? silver : metal);
    aircraftSideDecal(body, shell, s, graphic, [-1.11,-0.60,0.867,1.068]);
    gearLeg(body, ctx, { x:0.72,z:s*0.64,r:0.26,topX:0.55,topY:0.68,topZ:s*0.42,width:0.17 });
    const door = [[0.823,0.68],[0.823,0.35],[0.593,0.31],[0.536,0.68]];
    const doorMesh = profile(body, door, 0.035, metal, { z:s*0.52,taper:0,crown:0 });
    doorMesh.rotation.x = s * -0.12;
    box(body,0.065,0.039,0.052,s<0 ? "#e04342" : "#54bd77",0.27,0.856,s*2.14);
  }
  // Underbelly intake is a shaped fairing and a dark recessed mouth.
  const scoop = [[0.04,0.515,0.14,0.11,0.07],[-0.15,0.505,0.206,0.142,0.146],
    [-0.52,0.513,0.208,0.152,0.152],[-0.81,0.595,0.161,0.146,0.119],
    [-1.18,0.706,0.078,0.092,0.071]];
  aircraftSkin(body, "Chin radiator fairing", scoop.map(q => aircraftOval(q)), () => metal);
  aircraftSkin(body, "Recessed radiator mouth",
    [[0.047,0.495,0.111,0.037,0.045],[0.036,0.495,0.124,0.044,0.067]].map(q => aircraftOval(q)),
    () => "#27313b");
  heroAirfoil(body, "Swept red racer tail", [
    [0.97,-0.98,-2.06,0,0.055],[1.18,-1.45,-2.10,0,0.051],
    [1.47,-1.61,-2.10,0,0.041],[1.54,-1.75,-2.03,0,0.021],
  ], 1, (i,k) => i===2 || k===2 || k===3 ? red : silver, true);
  const tailGear = new THREE.Group();
  body.add(tailGear);
  body.userData.retractableTailGear = tailGear;
  tube(tailGear,-1.82,0.8,0,-1.86,0.62,0,0.026,STEEL);
  planeWheel(tailGear,ctx,-1.86,0,0.11,0.09).position.y = 0.54;
}

function buildBonanza(body, ctx) {
  const cream = "#f0e6d2";
  const maroon = "#7a2436";
  profile(body, [
    [1.78, 0.72], [1.7, 1.02], [1.15, 1.14], [0.65, 1.3], [-0.3, 1.3],
    [-1.2, 1.12], [-1.9, 1.02], [-1.94, 0.86], [-1.0, 0.66], [0.5, 0.52], [1.5, 0.54],
  ], 0.7, cream, { taper: 0.18, crown: 0.05 });
  profile(body, [[1.74, 0.76], [0.4, 0.84], [-1.88, 0.96], [-1.9, 0.86], [0.2, 0.7], [1.55, 0.66]], 0.73, maroon, { taper: 0.12, crown: 0 });
  profile(body, [[1.05, 1.12], [0.66, 1.29], [-0.1, 1.29], [-0.1, 1.06]], 0.74, GLASS, { taper: 0.2, crown: 0.03 });
  for (const s of [-1, 1]) box(body, 0.38, 0.26, 0.03, GLASS, -0.42, 1.14, s * 0.36);
  profile(body, [[1.8, 0.7], [1.72, 1.04], [1.34, 1.12], [1.34, 0.58]], 0.64, maroon, { taper: 0.2, crown: 0.04 });
  planeProp(body, ctx.rotors, 1.92, 0.88, 0, { r: 0.58, blades: 3, spinner: maroon });
  planeWing(body, { x: 0.22, y: 0.66, span: 4.2, chord: 0.82, color: cream, tip: maroon, dihedral: 0.05 });
  // signature V-tail: two angled surfaces, no fin/stabilizer
  for (const s of [-1, 1]) {
    const vGroup = new THREE.Group();
    vGroup.position.set(-1.82, 0.98, 0);
    vGroup.rotation.x = s * -0.68;
    body.add(vGroup);
    box(vGroup, 0.52, 0.06, 1.0, cream, 0, 0, s * 0.5);
    box(vGroup, 0.52, 0.065, 0.28, maroon, 0, 0, s * 0.86);
  }
  gearLeg(body, ctx, { x: 1.3, z: 0, r: 0.16, topX: 1.34, topY: 0.58, topZ: 0 });
  for (const s of [-1, 1]) {
    gearLeg(body, ctx, { x: 0.05, z: s * 0.56, r: 0.2, topX: 0.12, topY: 0.6, topZ: s * 0.32 });
    doorOutline(body, 0.28, 0.98, 0.8, 0.7, s * 0.365);
    box(body, 0.55, 0.02, 0.45, DARK, 0.18, 0.72, s * 0.6); // wing walk
    box(body, 0.03, 0.26, 0.02, cream, 0.62, 1.18, s * 0.37); // window divider
  }
  tube(body, 1.42, 0.6, 0.22, 1.28, 0.46, 0.28, 0.03, "#3a4048"); // exhaust
  box(body, 0.2, 0.04, 0.09, STEEL, -0.3, 0.56, 0.42); // step
  box(body, 0.07, 0.07, 0.07, "#f6f2ea", -1.96, 0.94, 0); // tail light
  navLights(body, 0.22, 0.78, 2.08);
  antennaWire(body, -0.45, 1.3, -1.72, 1.06);
}

// ------------------------------------------------------- water + small

// Stations run stern to bow. The rub rail, boot stripe and chine share
// vertices along the same contour so the stripes turn up with the bow.
function marineHull(body, stations, paint, stripe, deck, rail) {
  const rings = stations.map(([x,w,y,k]) => {
    const h = y-k, lip = Math.min(.064,h*.20);
    const side = [[y,w*.90],[y-lip*.55,w],[y-lip,w],[y-h*.25,w*.98],
      [y-h*.48,w*.93],[y-h*.51,w*.92],[k+h*.29,w*.73],[k+h*.065,w*.24]];
    return [...side.map(([v,z])=>[x,v,z]), ...side.reverse().map(([v,z])=>[x,v,-z])];
  });
  const palette = [paint,rail,paint,stripe,deck,paint,shadeHex(paint,-.18),DARK];
  aircraftSkin(body, "Chined hull", rings, (_,i)=>i===15 ? deck : palette[Math.min(i,14-i)], true);
}

// Octagonal sections give upholstery, cowls and cabin roofs a rolled edge.
function marinePod(body, rows, top, side, piping = side, zOffset = 0) {
  const rings = rows.map(([x,w,b,t]) => {
    const bevel = Math.min((t-b)*.3,w*.26);
    return [[t,-w+bevel],[t,w-bevel],[t-bevel,w],[b+bevel,w],[b,w-bevel],
      [b,-w+bevel],[b+bevel,-w],[t-bevel,-w]].map(([y,z])=>[x,y,z+zOffset]);
  });
  aircraftSkin(body,"Deck fitting",rings,(_,i)=>i===0 ? top : i===1 || i===7 ? piping : side,true);
}

function buildJetSki(body, ctx) {
  const cyan = ctx?.color || "#18a8c8";
  const hatch = { "#18a8c8": "#0f7d99", "#e8452c": "#b02e1c", "#f2b705": "#c78f04" }[cyan] || shadeHex(cyan, -0.16);
  marineHull(body, [
    [-1.02,.29,.505,.255],[-.87,.375,.53,.19],[-.38,.417,.545,.16],
    [.19,.425,.565,.16],[.56,.379,.607,.19],[.82,.29,.625,.26],
    [.985,.153,.604,.355],[1.05,.043,.572,.416],
  ],cyan,"#f2efe6",cyan,DARK);
  marinePod(body,[[-.9,.136,.51,.68],[-.78,.198,.52,.79],[-.31,.213,.53,.805],
    [-.18,.19,.54,.75],[.12,.17,.55,.725],[.36,.124,.55,.755]],"#303944",DARK,hatch);
  marinePod(body,[[.24,.15,.55,.65],[.43,.26,.55,.744],[.63,.238,.57,.715],
    [.9,.124,.59,.638]],hatch,cyan,"#f2efe6");
  for (const s of [-1,1]) {
    box(body,.98,.035,.131,DARK,-.253,.551,s*.286,0,0,.034);
    for(let i=0;i<6;i++) box(body,.022,.012,.108,"#495660",-.66+i*.144,.558+i*.005,s*.286);
    tube(body,-.97,.539,s*.105,-.84,.648,s*.144,.018,CHROME);
    for(let i=0;i<3;i++) box(body,.027,.016,.105,DARK,.55+i*.055,.73-i*.009,s*.103,0,s*.26,-.16);
  }
  tube(body,-.97,.539,-.105,-.97,.539,.105,.018,CHROME);
  cylX(body,.084,.08,CHROME,-1.026,.38,0);
  cylX(body,.065,.012,DARK,-1.068,.38,0);
  // Steering column + bars + nose storage hatch
  tube(body, 0.55, 0.62, 0, 0.42, 0.94, 0, 0.045, "#22303a");
  box(body, 0.2, 0.14, 0.3, cyan, 0.48, 0.82, 0, 0, 0, 0.35);
  for (const s of [-1, 1]) {
    tube(body, 0.42, 0.94, 0, 0.36, 0.96, s * 0.3, 0.026, DARK);
    tube(body, 0.36, 0.96, s * 0.26, 0.34, 0.96, s * 0.38, 0.036, DARK);
  }
  box(body,.024,.078,.151,DARK,.367,.858,0,0,0,.35);
  box(body,.016,.045,.11,"#8ce3e4",.352,.858,0,0,0,.35);
}

function buildSpeedboat(body, ctx) {
  const white = ctx?.color || "#e8e4da";
  const teal = ctx?.color ? shadeHex(ctx.color, -0.2) : "#17808a";
  const seat = ctx?.color ? "#e8e0cc" : "#b84b38";
  marineHull(body,[
    [-1.8,.674,.856,.33],[-1.58,.798,.896,.21],[-.72,.863,.9,.16],
    [.39,.875,.91,.172],[.86,.795,.926,.21],[1.31,.61,.948,.29],
    [1.68,.36,.96,.425],[1.89,.138,.94,.56],[1.95,.023,.916,.64],
  ],white,teal,"#ddd6c6",CHROME);
  box(body,1.94,.035,1.27,"#39434b",-.59,.905,0,0,0,.008);
  for (const s of [-1,1]) {
    for(const [x,w] of [[-.06,.221],[-1.22,.279]]) {
      const z=s*(x< -1 ? .28 : .33);
      marinePod(body,[[x-.22,w*.88,.914,1.006],[x,w,.92,1.027],[x+.19,w*.88,.93,1.004]],seat,seat,"#fff2d5",z);
      marinePod(body,[[x-.32,w*.76,1.25,1.31],[x-.25,w,.93,1.34],[x-.16,w,.93,1.21]],seat,seat,"#fff2d5",z);
    }
    // Side bolsters, running lights and a low grab rail following the flare.
    box(body,2.01,.097,.111,white,-.58,.94,s*.679,0,0,.008);
    tube(body,.61,.91,s*.63,1.02,1.055,s*.56,.018,CHROME);
    tube(body,1.02,1.055,s*.56,1.56,.944,s*.366,.018,CHROME);
    box(body,.12,.055,.066,s<0?"#ce4135":"#36af75",.78,.956,s*.642);
    tube(body,.86,.934,s*.155,1.73,.966,s*.045,.019,teal);
  }
  marinePod(body,[[.32,.61,.904,1.047],[.51,.624,.9,1.083],[.66,.583,.91,.96]],DARK,white);
  addMesh(body,new THREE.TorusGeometry(.119,.017,5,12),mat(DARK),.236,1.075,-.32,0,Math.PI/2,-.28);
  tube(body,.236,1.075,-.32,.39,1.01,-.32,.032,CHROME);
  tube(body,.236,1.075,-.44,.236,1.075,-.2,.012,CHROME);
  // Wraparound screen with a raked center pane and swept side returns.
  const glass = new THREE.BufferGeometry();
  const points=[];
  for(const [x,z,h] of [[-.34,-.68,.986],[.48,-.636,1.231],[.69,0,1.29],
                        [.48,.636,1.231],[-.34,.68,.986]]) {
    const top=[x-(h-.98)*.62,h,z*.96];
    if(points.length) tube(body,...points.slice(-3),...top,.016,CHROME);
    points.push(x,.916,z,...top);
  }
  glass.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  glass.setIndex([0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7,6,7,8,8,7,9]);
  glass.computeVertexNormals();
  addMesh(body,glass,mat(GLASS,{side:THREE.DoubleSide}));
  marinePod(body,[[-2.124,.127,.75,1.036],[-2.04,.205,.627,1.147],
    [-1.85,.205,.642,1.157],[-1.766,.159,.717,1.08]],teal,DARK,"#495865");
  for(const s of [-1,1]) {
    box(body,.186,.046,.014,teal,-1.943,.908,s*.206);
    for(let i=0;i<3;i++) box(body,.133,.013,.018,"#53616a",-1.948,.98+i*.027,s*.205);
  }
  box(body,.12,.55,.108,DARK,-2,.39,0);
  cylX(body,.083,.29,DARK,-2.043,.21,0);
}

function buildSailboat(body, ctx) {
  const white = "#f2efe6", hull = ctx?.color || white;
  const navy = ctx?.color ? shadeHex(ctx.color,-.2) : "#28518f";
  const wood = "#a66940";
  marineHull(body,[
    [-2.05,.443,.964,.454],[-1.76,.64,.973,.302],[-1.12,.789,.986,.236],
    [-.34,.85,.99,.22],[.52,.812,1,.24],[1.16,.654,1.024,.32],
    [1.68,.396,1.063,.46],[2.01,.139,1.101,.624],[2.12,.023,1.116,.78],
  ],hull,navy,white,wood);
  marinePod(body,[[-.958,.39,.983,1.074],[-.739,.505,.975,1.282],
    [.42,.505,.984,1.305],[.72,.406,.992,1.19],[.893,.293,1,1.051]],white,"#ded9c9",white);
  for(const s of [-1,1]) {
    for(const x of [-.55,-.142,.27]) {
      cylZ(body,.083,.025,CHROME,x,1.144,s*.507,10);
      cylZ(body,.062,.013,GLASS,x,1.144,s*.522,10);
    }
    for(let j=0;j<3;j++) box(body,.803,.042,.087,wood,-1.42,1.01,s*(.198+j*.096),0,0,.016);
    cylZ(body,.04,.118,CHROME,-1.117,1.03,s*.562);
    tube(body,.95,1,s*.542,1.19,1.204,s*.508,.014,CHROME);
    tube(body,1.19,1.204,s*.508,2.024,1.28,s*.067,.014,CHROME);
    tube(body,2.024,1.28,s*.067,2.024,1.09,s*.067,.014,CHROME);
  }
  box(body,.412,.044,.51,wood,-.362,1.299,0,0,0,.02);
  box(body,.338,.021,.43,GLASS,-.362,1.325,0,0,0,.02);
  tube(body,-2.075,.687,0,-2.075,1.045,0,.031,CHROME);
  tube(body,-2.075,1.045,0,-1.45,1.12,0,.028,wood);
  box(body,.12,.5,.052,navy,-2.071,.535,0);

  // Mast, boom, mainsail + jib, rigging
  tube(body, 0.35, 1.0, 0, 0.35, 4.35, 0, 0.035, "#9aa3ad");
  tube(body, 0.35, 1.42, 0, -1.55, 1.5, 0, 0.03, "#9aa3ad");
  // Loft both sails between their attachment points. Narrow contrasting
  // panels and corner patches follow the same camber as the canvas.
  function sail(foot, clew, head, draft, cloth) {
    const positions=[], colors=[], indices=[];
    const levels=[0,.036,.24,.285,.317,.418,.64,.81,.97,1];
    const chords=[0,.055,.26,.46,.71,.945,1];
    const point=(t,u)=>{
      const x=foot[0]+(clew[0]-foot[0])*u;
      const y=foot[1]+(clew[1]-foot[1])*u;
      return [x+(head[0]-x)*t,y+(head[1]-y)*t,
        draft*4*u*(1-u)*(1-t)*(1+.65*t)];
    };
    for(let i=1;i<levels.length;i++) for(let j=1;j<chords.length;j++) {
      const a=levels[i-1], b=levels[i], u=chords[j-1], v=chords[j];
      const edge=j===1 || j===chords.length-1;
      const color=new THREE.Color(i===3 || i===5 ? navy : i===4 ? "#db7050" :
        edge || i===1 || b===1 ? "#d8d1bc" : cloth);
      const base=positions.length/3;
      const corners=[point(a,u),point(a,v),point(b,v)];
      indices.push(base,base+1,base+2);
      if(b<1) {
        corners.push(point(b,u));
        indices.push(base,base+2,base+3);
      }
      for(const p of corners) { positions.push(...p); colors.push(color.r,color.g,color.b); }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    addMesh(body,geo,mat("#ffffff",{vertexColors:true,side:THREE.DoubleSide}));
  }
  sail([.32,1.45],[-1.5,1.534],[.32,4.245],.348,"#fff9e9");
  sail([1.943,1.13],[.49,1.51],[.425,4.09],.237,"#edf2ee");
  tube(body,.35,4.24,0,1.943,1.106,0,.011,DARK);
  tube(body,.35,4.35,0,-1.99,.96,0,.011,DARK);
  for(const s of [-1,1]) {
    tube(body,.35,3.6,0,.3,.99,s*.68,.01,DARK);
    tube(body,.49,1.51,0,-.37,1,s*.645,.009,wood);
  }
  const pennant=new THREE.BufferGeometry();
  pennant.setAttribute("position",new THREE.Float32BufferAttribute([
    .35,4.397,0,.35,4.262,0,-.062,4.285,.119],3));
  pennant.computeVertexNormals();
  addMesh(body,pennant,mat("#d8232a",{side:THREE.DoubleSide}));
}

function buildQuad(body, ctx) {
  const green = "#4d7a3a";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 0.62, rearX: -0.62, z: 0.48, r: 0.3, width: 0.27, rim: "#3a4048" });
  profile(body, [[0.88, 0.5], [0.78, 0.78], [0.3, 0.86], [-0.55, 0.84], [-0.88, 0.72], [-0.88, 0.48], [0.2, 0.4]], 0.74, green, { taper: 0.18, crown: 0.04 });
  // Wide fenders over each wheel
  for (const fx of [0.62, -0.62]) for (const s of [-1, 1]) {
    box(body, 0.78, 0.12, 0.34, green, fx, 0.72, s * 0.48);
    box(body, 0.7, 0.3, 0.08, "#3d632e", fx, 0.55, s * 0.62);
  }
  profile(body, [[0.28, 0.92], [-0.62, 0.94], [-0.78, 0.86], [-0.1, 0.82]], 0.46, DARK, { taper: 0.2 });
  // Front + rear racks, bull bar, lights, bars
  for (const rx of [0.72, -0.78]) {
    for (let i = 0; i < 4; i++) box(body, 0.04, 0.03, 0.72, "#2b2f36", rx - 0.18 + i * 0.12, 0.92, 0);
    for (const s of [-1, 1]) box(body, 0.44, 0.03, 0.04, "#2b2f36", rx, 0.92, s * 0.36);
  }
  for (const s of [-1, 1]) {
    tube(body, 0.92, 0.42, s * 0.3, 0.98, 0.72, s * 0.3, 0.028, "#2b2f36");
    cylX(body, 0.07, 0.07, "#ffe9a8", 0.86, 0.72, s * 0.2, 10);
    tube(body, 0.42, 0.88, s * 0.05, 0.34, 1.06, s * 0.28, 0.024, DARK);
    tube(body, 0.34, 1.06, s * 0.24, 0.32, 1.06, s * 0.4, 0.034, DARK);
    box(body, 0.34, 0.05, 0.24, "#2b2f36", 0.02, 0.38, s * 0.44); // footboards
  }
  tube(body, 0.98, 0.72, -0.3, 0.98, 0.72, 0.3, 0.028, "#2b2f36");
  taperedTube(body, -0.5, 0.55, 0.24, -0.95, 0.66, 0.24, 0.04, 0.055, "#b9c1ca", 10);
}

function buildGolfCart(body, ctx) {
  const white = "#f0ece2";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 0.68, rearX: -0.68, z: 0.5, r: 0.2, width: 0.16, rim: "#e8e4da" });
  profile(body, [[0.98, 0.34], [0.92, 0.62], [0.4, 0.68], [-0.85, 0.66], [-0.98, 0.5], [-0.9, 0.3], [0.4, 0.26]], 1.08, white, { taper: 0.1, crown: 0.02 });
  box(body, 1.0, 0.08, 1.0, "#d8d2c4", -0.05, 0.42, 0); // floor
  // Bench seat + backrest
  box(body, 0.48, 0.13, 0.98, "#e8e0cc", -0.28, 0.72, 0);
  box(body, 0.12, 0.44, 0.98, "#e8e0cc", -0.55, 0.98, 0, 0, 0, 0.1);
  // Canopy on four posts + windshield
  for (const px of [0.62, -0.72]) for (const s of [-1, 1]) tube(body, px, 0.62, s * 0.5, px, 1.42, s * 0.5, 0.026, "#9aa3ad");
  box(body, 1.5, 0.07, 1.08, white, -0.05, 1.46, 0);
  box(body, 1.5, 0.04, 1.02, "#d8d2c4", -0.05, 1.41, 0);
  profile(body, [[0.66, 0.78], [0.6, 1.38], [0.52, 1.38], [0.54, 0.78]], 1.0, GLASS, { taper: 0.05, crown: 0 });
  // Dash, wheel, lights
  box(body, 0.2, 0.18, 1.0, "#3a4048", 0.52, 0.78, 0);
  addMesh(body, new THREE.TorusGeometry(0.13, 0.022, 6, 14), mat(DARK), 0.4, 0.92, -0.28, 0, 0.5, 0.6);
  for (const s of [-1, 1]) cylX(body, 0.06, 0.06, "#ffe9a8", 0.97, 0.52, s * 0.34, 10);
  // Golf bag + clubs at the rear
  const bagGeo = new THREE.CylinderGeometry(0.16, 0.14, 0.72, 9);
  addMesh(body, bagGeo, mat("#28518f"), -0.88, 0.82, 0.22, 0, 0, 0.18);
  box(body, 0.3, 0.16, 0.3, "#d8d2c4", -0.95, 1.16, 0.22, 0, 0, 0.18);
  for (let i = 0; i < 4; i++) {
    const cz = 0.12 + i * 0.07;
    tube(body, -0.95, 1.18, cz, -1.02, 1.48, cz, 0.012, STEEL);
    box(body, 0.07, 0.05, 0.05, "#3a4048", -1.03, 1.5, cz);
  }
}

function buildScooter(body, ctx) {
  const mint = "#7fc8b8";
  const brown = "#7a4a2b";
  ctx.wheels.push(bikeWheel(body, -0.62, 0.21, 0.21, { tireTube: 0.05, rim: "#e8e4da", spokes: 3, spokeW: 0.04 }));
  ctx.wheels.push(bikeWheel(body, 0.68, 0.21, 0.21, { tireTube: 0.05, rim: "#e8e4da", spokes: 3, spokeW: 0.04, isFront: true }));
  // Bulbous rear body + leg shield + floorboard (classic Vespa silhouette)
  profile(body, [[0.05, 0.62], [-0.35, 0.72], [-0.82, 0.66], [-0.9, 0.4], [-0.55, 0.26], [-0.05, 0.3]], 0.44, mint, { taper: 0.25, crown: 0.05 });
  profile(body, [[0.78, 0.3], [0.72, 0.78], [0.52, 0.98], [0.36, 0.92], [0.44, 0.42], [0.6, 0.26]], 0.4, mint, { taper: 0.2, crown: 0.04 });
  box(body, 0.55, 0.06, 0.4, "#2b2f36", 0.18, 0.3, 0);
  fender(body, 0.68, 0.21, 0.27, mint, { arc: 1.6, start: 0.7, tubeR: 0.04, widthScale: 2.4 });
  profile(body, [[-0.02, 0.80], [-0.55, 0.84], [-0.70, 0.76], [-0.08, 0.68]], 0.38, brown, { taper: 0.25 });
  // Headset, round headlight, bars, mirrors
  tube(body, 0.52, 0.9, 0, 0.44, 1.08, 0, 0.04, mint);
  cylX(body, 0.085, 0.1, CHROME, 0.56, 1.06, 0, 12);
  cylX(body, 0.065, 0.03, "#ffe9a8", 0.62, 1.06, 0, 12);
  for (const s of [-1, 1]) {
    tube(body, 0.44, 1.08, 0, 0.38, 1.1, s * 0.28, 0.022, CHROME);
    tube(body, 0.38, 1.1, s * 0.24, 0.36, 1.1, s * 0.36, 0.03, brown);
    tube(body, 0.4, 1.1, s * 0.2, 0.44, 1.24, s * 0.28, 0.012, CHROME);
    cylZ(body, 0.055, 0.03, CHROME, 0.44, 1.26, s * 0.29, 10);
    box(body, 0.3, 0.05, 0.04, CHROME, -0.45, 0.52, s * 0.24); // side trim
  }
  // Rear rack + top box, exhaust, taillight
  box(body, 0.34, 0.04, 0.4, CHROME, -0.82, 0.78, 0);
  box(body, 0.36, 0.3, 0.42, mint, -0.84, 0.96, 0);
  box(body, 0.38, 0.06, 0.44, "#5da894", -0.84, 1.12, 0);
  taperedTube(body, -0.3, 0.3, 0.18, -0.82, 0.36, 0.18, 0.035, 0.055, CHROME, 10);
  box(body, 0.05, 0.09, 0.14, "#e52b2b", -0.92, 0.58, 0);
}

function buildGoKart(body, ctx) {
  const blue = "#28518f";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 0.58, rearX: -0.58, z: 0.46, r: 0.17, width: 0.16, rim: "#e8b93c", rearR: 0.2, rearWidth: 0.24 });
  // Tube frame + floor pan + nose cone + side pods
  for (const s of [-1, 1]) {
    tube(body, -0.7, 0.22, s * 0.34, 0.72, 0.22, s * 0.3, 0.028, blue);
    tube(body, 0.72, 0.22, s * 0.3, 0.5, 0.4, s * 0.26, 0.028, blue);
    tube(body, -0.7, 0.22, s * 0.34, -0.62, 0.48, s * 0.3, 0.028, blue);
    box(body, 0.62, 0.2, 0.16, blue, 0.02, 0.3, s * 0.42);
  }
  box(body, 1.15, 0.05, 0.62, "#2b2f36", 0.02, 0.2, 0);
  profile(body, [[0.88, 0.24], [0.78, 0.42], [0.42, 0.44], [0.4, 0.26]], 0.56, blue, { taper: 0.2, crown: 0.03 });
  box(body, 0.04, 0.24, 0.3, "#f2efe6", 0.82, 0.5, 0, 0, 0, -0.25); // number plate
  // Bucket seat, engine, rear axle, steering
  box(body, 0.44, 0.09, 0.46, DARK, -0.3, 0.32, 0);
  box(body, 0.12, 0.56, 0.48, DARK, -0.56, 0.56, 0, 0, 0, 0.3);
  box(body, 0.34, 0.3, 0.36, "#3a4048", -0.78, 0.42, 0.18);
  cylZ(body, 0.09, 0.3, STEEL, -0.78, 0.6, 0.18, 9);
  tube(body, -0.58, 0.2, -0.55, -0.58, 0.2, 0.55, 0.03, STEEL);
  tube(body, 0.42, 0.34, 0, 0.22, 0.58, 0, 0.026, STEEL);
  addMesh(body, new THREE.TorusGeometry(0.15, 0.024, 6, 14), mat(DARK), 0.2, 0.6, 0, 0, 0.5, 0.55);
  for (const s of [-1, 1]) box(body, 0.14, 0.04, 0.09, DARK, 0.52, 0.3, s * 0.16);
  taperedTube(body, -0.85, 0.5, 0.3, -1.05, 0.62, 0.34, 0.032, 0.045, "#b9c1ca", 9);
}

function buildBmx(body, ctx) {
  const orange = ctx?.color || "#e8641b";
  ctx.wheels.push(bikeWheel(body, -0.58, 0.27, 0.27, { tireTube: 0.042, rim: "#2b2f36", spokes: 4, spokeW: 0.014 }));
  ctx.wheels.push(bikeWheel(body, 0.6, 0.27, 0.27, { tireTube: 0.042, rim: "#2b2f36", spokes: 4, spokeW: 0.014, isFront: true }));
  // Sloped BMX frame
  tube(body, -0.24, 0.72, 0, 0.4, 0.78, 0, 0.03, orange); // top tube
  tube(body, 0.42, 0.74, 0, -0.02, 0.36, 0, 0.032, orange); // down tube
  tube(body, -0.02, 0.36, 0, -0.26, 0.74, 0, 0.03, orange); // seat tube
  for (const s of [-1, 1]) {
    tube(body, -0.58, 0.27, s * 0.04, -0.25, 0.7, s * 0.02, 0.018, orange);
    tube(body, -0.58, 0.27, s * 0.04, -0.02, 0.36, s * 0.03, 0.018, orange);
    tube(body, 0.44, 0.8, s * 0.03, 0.6, 0.27, s * 0.04, 0.022, "#2b2f36"); // fork
    // Axle pegs front + rear
    cylZ(body, 0.035, 0.2, STEEL, 0.6, 0.27, s * 0.16, 8);
    cylZ(body, 0.035, 0.2, STEEL, -0.58, 0.27, s * 0.16, 8);
  }
  // Low seat, tall bars with crossbar, cranks
  tube(body, -0.26, 0.72, 0, -0.3, 0.8, 0, 0.02, STEEL);
  profile(body, [[-0.16, 0.84], [-0.42, 0.85], [-0.45, 0.79], [-0.2, 0.78]], 0.18, DARK, { taper: 0.3 });
  tube(body, 0.44, 0.8, 0, 0.4, 0.94, 0, 0.024, "#2b2f36");
  for (const s of [-1, 1]) {
    tube(body, 0.4, 0.94, 0, 0.36, 1.02, s * 0.26, 0.02, "#2b2f36");
    tube(body, 0.36, 1.02, s * 0.22, 0.34, 1.02, s * 0.34, 0.03, DARK);
  }
  tube(body, 0.38, 0.98, -0.2, 0.38, 0.98, 0.2, 0.016, "#2b2f36");
  box(body, 0.07, 0.07, 0.18, orange, 0.38, 0.98, 0);
  cylZ(body, 0.09, 0.03, "#3a4048", -0.02, 0.36, 0.05, 12);
  box(body, 0.04, 0.28, 0.03, STEEL, -0.02, 0.36, 0.09, 0, 0, 0.6);
  box(body, 0.15, 0.035, 0.09, DARK, 0.06, 0.24, 0.13);
  box(body, 0.15, 0.035, 0.09, DARK, -0.1, 0.48, -0.13);
  tube(body, -0.02, 0.44, 0.05, -0.58, 0.31, 0.05, 0.012, DARK);
  tube(body, -0.02, 0.28, 0.05, -0.58, 0.24, 0.05, 0.012, DARK);
}

// ------------------------------------------------------------- trucks/work

function buildLifeguardTruck(body, ctx) {
  const red = "#d8232a", white = "#f2efe6", dark = "#30363e";
  carWheels(body, ctx.wheels, ctx.textures, {
    frontX: 1.15, rearX: -1.15, z: 0.68, r: 0.31, width: 0.24,
    rim: "#c3c9cc", stampedSteel: true,
  });

  // Square-body coastal utility pickup, with real openings above the tires.
  // The side livery is painted into the existing body surface, not an
  // overlapping second shell (which used to break up at the wheel wells).
  const outline = [
    [1.81, .42], [1.79, .75], [1.65, .81], [1.05, .86], [.62, 1.28],
    [-.28, 1.30], [-.42, .88], [-1.69, .88], [-1.78, .81], [-1.78, .40],
    [-1.52, .34], [-1.48, .46], [-1.39, .59], [-1.26, .66], [-1.04, .66],
    [-.91, .59], [-.82, .46], [-.78, .34],
    [.78, .34], [.82, .46], [.91, .59], [1.04, .66], [1.26, .66],
    [1.39, .59], [1.48, .46], [1.52, .34],
  ];
  // The texture shares the shell's normalized side UVs. Symmetric rescue
  // crosses and block stripes look correct from either side without decals.
  const livery = signTexture((c, w, h) => {
    const px = v => (v + 1.78) / 3.59 * w;
    const py = v => (1.30 - v) / .96 * h;
    c.fillStyle = red; c.fillRect(0, 0, w, h);
    c.fillStyle = white; c.fillRect(0, py(.76), w, py(.64) - py(.76));
    c.fillStyle = "#b51b23"; c.fillRect(0, py(.62), w, 2);
    c.fillStyle = white;
    c.fillRect(px(-.20), py(.84), px(.50)-px(-.20), py(.45)-py(.84));
    c.fillStyle = red;
    c.fillRect(px(.02), py(.71), px(.28)-px(.02), py(.61)-py(.71));
    c.fillRect(px(.10), py(.79), px(.20)-px(.10), py(.53)-py(.79));
    c.fillStyle = "#9d1d25";
    c.fillRect(px(-.40), py(.85), 1, py(.37)-py(.85));
    c.fillRect(px(.90), py(.85), 1, py(.39)-py(.85));
    c.fillRect(px(-1.69), py(.86), 1, py(.41)-py(.86));
  });
  ctx.textures.push(livery);
  const shell = createExtrudedCarBody(outline.map(([x,y])=>({x,y,tag:"roof"})),
    1.58, mat(livery), mat(red), {
      beltlineY: .79, cabinTaper: .14, roofCrown: .03, hoodCrown: 0,
      noseTaper: .10, tailTaper: .10, noseRound: .02,
    });
  body.add(shell);
  addFittedCabGlass(body, "lifeguardTruck", shell, [
    { axis:"x", side:1, lower:[-.64,.64,.921], upper:[-.58,.58,1.229] },
    { axis:"x", side:-1, lower:[-.597,.597,.963], upper:[-.575,.575,1.243] },
    ...[-1,1].map(side=>({ axis:"z", side, lower:[-.193,.904,.932], upper:[-.193,.604,1.237] })),
  ]);

  // A recognizable pickup grille, paired headlamps and impact bumpers.
  box(body, .07, .22, .91, dark, 1.79, .63, 0);
  box(body, .075, .045, .88, "#a3acb0", 1.795, .68, 0);
  box(body, .075, .035, .88, "#a3acb0", 1.795, .59, 0);
  box(body, .13, .13, 1.57, dark, 1.81, .39, 0);
  box(body, .10, .045, 1.35, "#a0a8ab", 1.82, .46, 0);
  box(body, .04, .075, .22, white, 1.895, .39, 0);
  box(body, .13, .12, 1.55, dark, -1.79, .39, 0);
  box(body, .07, .25, 1.40, "#c82128", -1.74, .92, 0); // tailgate
  box(body, .040, .065, .24, dark, -1.785, .96, 0);
  box(body, 1.24, .07, 1.32, "#353b43", -1.05, .9, 0); // ribbed bed liner
  for (const s of [-1, 1]) {
    box(body, 1.27, .20, .09, red, -1.05, .98, s*.74);
    box(body, 1.26, .035, .095, dark, -1.05, 1.095, s*.74);
    box(body, .08, .13, .22, "#fff0bf", 1.79, .69, s*.62);
    box(body, .085, .055, .22, "#e8a02d", 1.79, .56, s*.62);
    box(body, .065, .19, .13, "#9d1620", -1.78, .68, s*.67);
    box(body, .068, .045, .13, "#f2efe6", -1.78, .62, s*.67);
    // Mirror housing, door handle, running board and wheel-arch accents.
    box(body, .10, .10, .075, dark, .72, 1.00, s*.76);
    box(body, .075, .14, .12, dark, .74, 1.035, s*.83);
    box(body, .105, .028, .024, dark, -.12, .85, s*.787);
    box(body, 1.16, .055, .085, dark, .03, .35, s*.76);
  }
  // Low-profile emergency lightbar with a pale separator.
  box(body, .22, .075, .98, dark, .14, 1.37, 0);
  for(const s of [-1,1]) box(body, .20, .105, .42, "#ef302c", .14, 1.435, s*.255);
  box(body, .20, .065, .10, "#e5e5dc", .14, 1.415, 0);
  for (const px of [-0.62, -1.55]) {
    for (const s of [-1, 1]) tube(body, px, .92, s*.62, px, 1.34, s*.62, .026, STEEL);
    tube(body, px, 1.327, -.62, px, 1.327, .62, .026, STEEL);
  }
  profile(body, [[-.35,1.40],[-1.75,1.42],[-1.95,1.36],[-.55,1.32]], .52, "#f2b705", {taper:.3,crown:.02});
  for (const px of [-.62,-1.55]) box(body,.075,.025,.58,dark,px,1.445,0);
  const canGeo = new THREE.CylinderGeometry(.09,.09,.42,9);
  canGeo.rotateZ(Math.PI/2);
  addMesh(body,canGeo,mat(red),-1.05,1.02,.30);
}

function buildRepoTruck(body, ctx) {
  const black = "#20242c";
  const matteDark = "#171a21";
  const red = "#d82828";
  const gold = "#f4b824";
  const amber = "#ff9818";
  const boomYellow = "#e8b418";
  const winchOrange = "#e8641b";

  // 4 chunky pickup wheels with silver alloy rims + red center caps
  carWheels(body, ctx.wheels, ctx.textures, {
    frontX: 1.24,
    rearX: -1.16,
    z: 0.72,
    r: 0.32,
    width: 0.25,
    rim: "#d2d8e0",
  });
  for (const w of ctx.wheels) {
    const side = Math.sign(w.pivot.position.z) || 1;
    cylZ(w.mesh, 0.065, 0.04, red, 0, 0, side * 0.12, 8);
  }

  // Main square-body pickup silhouette (long flat hood, raked cab, utility bed)
  const shell = profile(
    body,
    [
      [1.92, 0.4],
      [1.9, 0.8],
      [1.04, 0.86],
      [0.62, 1.32],
      [-0.24, 1.33],
      [-0.32, 0.9],
      [-1.9, 0.9],
      [-1.92, 0.4],
      [0.6, 0.32],
    ],
    1.58,
    black,
    { taper: 0.1, crown: 0.025 }
  );

  // The windshield and side glass use the original tinted cab insert.
  profile(
    body,
    [
      [0.98, 0.88],
      [0.6, 1.28],
      [-0.2, 1.29],
      [-0.26, 0.92],
    ],
    1.62,
    GLASS,
    { taper: 0.12, crown: 0.02 }
  );

  addFittedCabGlass(body, "repoTruckRear", shell, [
    { axis:"x", side:-1, lower:[-.60,.60,.98], upper:[-.57,.57,1.26] },
  ]);

  // Front grille, horizontal bars, bowtie emblem, stacked headlights, chrome bumper
  box(body, 0.08, 0.32, 1.06, matteDark, 1.92, 0.6, 0);
  for (const gy of [0.52, 0.6, 0.68]) {
    box(body, 0.09, 0.025, 1.02, STEEL, 1.93, gy, 0);
  }
  box(body, 0.1, 0.075, 0.16, gold, 1.94, 0.6, 0); // grille emblem
  box(body, 0.15, 0.15, 1.64, CHROME, 1.96, 0.37, 0); // front chrome bumper
  box(body, 0.16, 0.09, 0.24, "#9e2024", 1.97, 0.37, 0); // red front plate
  // Rear chrome bumper + wheel-lift stinger bar
  box(body, 0.14, 0.14, 1.62, CHROME, -1.94, 0.38, 0);
  box(body, 0.36, 0.08, 0.22, STEEL, -2.02, 0.32, 0);
  box(body, 0.12, 0.07, 0.86, matteDark, -2.16, 0.31, 0); // cross T-bar

  // Hood red/amber accent pinstripes
  for (const s of [-1, 1]) {
    box(body, 0.72, 0.02, 0.03, red, 1.46, 0.84, s * 0.56);
    box(body, 0.72, 0.018, 0.018, gold, 1.46, 0.842, s * 0.53);
  }

  // 5 amber cab clearance lights across the front roof edge
  for (const lz of [-0.46, -0.23, 0, 0.23, 0.46]) {
    box(body, 0.08, 0.055, 0.08, amber, 0.58, 1.355, lz);
  }

  // Door livery canvas texture ("Ricky's TOWING")
  const doorTex = signTexture((c, w, h) => {
    c.fillStyle = black;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#f4f2eb";
    c.font = "italic bold 32px Georgia, serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("Ricky's", w / 2, h * 0.38);
    c.fillStyle = gold;
    c.font = "bold 16px monospace";
    c.fillText("TOWING", w / 2, h * 0.72);
  });
  ctx.textures.push(doorTex);
  const doorMat = mat(doorTex);

  for (const s of [-1, 1]) {
    // Stacked rectangular headlights + amber turn signals + fender corner marker
    box(body, 0.08, 0.12, 0.22, "#fff2c6", 1.93, 0.68, s * 0.65);
    box(body, 0.08, 0.07, 0.22, amber, 1.93, 0.56, s * 0.65);
    box(body, 0.09, 0.05, 0.04, amber, 1.72, 0.66, s * 0.8);

    // Rear taillights
    box(body, 0.07, 0.2, 0.12, red, -1.92, 0.64, s * 0.68);
    box(body, 0.07, 0.06, 0.12, amber, -1.92, 0.5, s * 0.68);

    // Full-length red + gold body side stripe
    box(body, 3.66, 0.065, 0.025, red, -0.02, 0.72, s * 0.798);
    box(body, 3.66, 0.025, 0.028, gold, -0.02, 0.678, s * 0.8);

    // Door livery sign panel
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.36), doorMat);
    panel.position.set(0.18, 0.5, s * 0.805);
    panel.rotation.y = s > 0 ? 0 : Math.PI;
    body.add(panel);

    // Silver rocker trim strip between wheels
    box(body, 1.32, 0.055, 0.03, CHROME, 0.04, 0.33, s * 0.798);

    // Utility bed side tool-box compartments + silver latches
    box(body, 0.44, 0.26, 0.03, matteDark, -0.58, 0.52, s * 0.8);
    box(body, 0.08, 0.04, 0.04, CHROME, -0.58, 0.58, s * 0.81);
    box(body, 0.34, 0.22, 0.03, matteDark, -1.66, 0.54, s * 0.8);
    box(body, 0.07, 0.04, 0.04, CHROME, -1.66, 0.59, s * 0.81);

    // Side mirrors
    tube(body, 0.68, 0.94, s * 0.78, 0.68, 0.98, s * 0.9, 0.016, matteDark);
    box(body, 0.06, 0.14, 0.11, matteDark, 0.66, 1.0, s * 0.92);

    // Metallic silver bed top rails
    box(body, 1.54, 0.07, 0.1, CHROME, -1.12, 0.935, s * 0.74);
  }

  // Open tow bed floor
  box(body, 1.54, 0.08, 1.36, matteDark, -1.12, 0.82, 0);

  // Headache rack / lightbar gantry behind cab
  for (const s of [-1, 1]) {
    box(body, 0.1, 0.66, 0.1, matteDark, -0.36, 1.22, s * 0.7);
    // Diagonal rear braces from gantry down to bed rails
    tube(body, -0.36, 1.38, s * 0.68, -0.82, 0.96, s * 0.68, 0.032, STEEL);
  }
  box(body, 0.1, 0.1, 1.48, matteDark, -0.36, 1.5, 0);
  // Vertical window-guard bars in the gantry
  for (const gz of [-0.46, -0.23, 0, 0.23, 0.46]) {
    box(body, 0.04, 0.52, 0.035, STEEL, -0.36, 1.2, gz);
  }
  // Top amber emergency lightbar
  box(body, 0.16, 0.1, 1.38, matteDark, -0.36, 1.58, 0);
  box(body, 0.17, 0.11, 0.46, amber, -0.36, 1.6, -0.44);
  box(body, 0.17, 0.11, 0.46, amber, -0.36, 1.6, 0.44);
  box(body, 0.18, 0.06, 0.36, "#ffd260", -0.36, 1.6, -0.44);
  box(body, 0.18, 0.06, 0.36, "#ffd260", -0.36, 1.6, 0.44);

  // Tow boom, hydraulic ram & orange winch drum inside the bed
  cylZ(body, 0.16, 0.42, winchOrange, -0.62, 1.0, 0, 10); // winch drum
  box(body, 0.26, 0.24, 0.56, STEEL, -0.62, 0.96, 0); // winch mount housing
  // Angled A-frame boom arms
  for (const s of [-1, 1]) {
    tube(body, -0.58, 0.92, s * 0.36, -1.68, 1.18, s * 0.14, 0.045, CHROME);
    tube(body, -1.68, 1.18, s * 0.14, -1.78, 0.88, s * 0.32, 0.038, STEEL);
  }
  // Central yellow hydraulic lift cylinder
  tube(body, -0.78, 0.9, 0, -1.46, 1.16, 0, 0.055, boomYellow, 8);
  // Boom tip pulley + hook
  cylZ(body, 0.09, 0.22, matteDark, -1.72, 1.18, 0, 8);
  tube(body, -1.72, 1.14, 0, -1.82, 0.74, 0, 0.018, STEEL);
  box(body, 0.08, 0.1, 0.06, boomYellow, -1.82, 0.7, 0);
}

function buildSemiTruck(body, ctx) {
  const blue = "#28518f";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 2.95, rearX: 1.55, z: 0.72, r: 0.34, width: 0.24, rim: "#cfd5dc" });
  carWheels(body, ctx.wheels, ctx.textures, { frontX: -2.55, rearX: -3.25, z: 0.72, r: 0.34, width: 0.26, rim: "#cfd5dc" });
  // Cab + sleeper
  profile(body, [[3.55, 0.5], [3.52, 1.15], [3.1, 1.3], [2.78, 1.95], [1.35, 1.98], [1.25, 0.55], [2.2, 0.42]], 1.72, blue, { taper: 0.1, crown: 0.03 });
  profile(body, [[3.28, 1.28], [2.82, 1.92], [2.15, 1.94], [2.1, 1.3]], 1.76, GLASS, { taper: 0.12, crown: 0.02 });
  box(body, 0.16, 0.62, 1.3, CHROME, 3.56, 0.82, 0); // grille
  box(body, 0.18, 0.24, 1.78, CHROME, 3.56, 0.36, 0); // bumper
  for (const s of [-1, 1]) {
    cylX(body, 0.09, 0.08, "#ffe9a8", 3.58, 0.98, s * 0.62, 10);
    box(body, 0.5, 0.34, 0.03, GLASS, 1.72, 1.62, s * 0.87); // sleeper window
    // Chrome exhaust stacks + fuel tanks + mirrors
    const stackGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.55, 8);
    addMesh(body, stackGeo, mat(CHROME), 1.18, 1.35, s * 0.82);
    cylX(body, 0.21, 0.85, CHROME, 2.15, 0.48, s * 0.72, 12);
    tube(body, 2.95, 1.7, s * 0.86, 3.05, 1.78, s * 1.0, 0.02, DARK);
    box(body, 0.06, 0.3, 0.14, DARK, 3.06, 1.66, s * 1.02);
    box(body, 0.7, 0.5, 0.06, "#1d3a66", 1.55, 0.62, s * 0.88); // mudflap panel
  }
  box(body, 0.5, 0.08, 1.5, "#f2b705", 2.45, 2.04, 0); // roof marker bar
  // Trailer: long white box, stripe, rear doors, landing gear
  box(body, 4.9, 1.62, 1.8, "#f0ece2", -1.35, 1.42, 0);
  box(body, 4.92, 0.3, 1.84, blue, -1.35, 1.05, 0);
  box(body, 4.92, 0.1, 1.84, "#d8d2c4", -1.35, 2.26, 0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) box(body, 0.05, 1.5, 0.03, "#d8d2c4", -3.4 + i * 0.85, 1.45, s * 0.92);
    tube(body, 0.75, 0.62, s * 0.65, 0.75, 0.06, s * 0.65, 0.04, STEEL); // landing gear
    box(body, 0.3, 0.06, 0.2, STEEL, 0.75, 0.05, s * 0.65);
  }
  box(body, 0.06, 1.5, 0.05, "#9aa3ad", -3.82, 1.42, 0);
  for (const s of [-1, 1]) box(body, 0.06, 0.16, 0.3, "#e52b2b", -3.83, 0.72, s * 0.62);
}

function buildDumpTruck(body, ctx) {
  const orange = "#e8a018";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 1.55, rearX: -1.05, z: 0.74, r: 0.36, width: 0.28, rim: "#3a4048" });
  carWheels(body, ctx.wheels, ctx.textures, { frontX: -1.75, rearX: -1.75, z: 0.74, r: 0.36, width: 0.28, rim: "#3a4048" });
  // Cab
  profile(body, [[2.2, 0.5], [2.16, 1.05], [1.72, 1.18], [1.45, 1.72], [0.72, 1.74], [0.66, 0.55], [1.4, 0.44]], 1.7, orange, { taper: 0.1, crown: 0.03 });
  profile(body, [[1.86, 1.16], [1.5, 1.68], [0.86, 1.7], [0.82, 1.18]], 1.74, GLASS, { taper: 0.12 });
  box(body, 0.14, 0.5, 1.25, "#2b2f36", 2.2, 0.78, 0);
  box(body, 0.16, 0.22, 1.76, STEEL, 2.2, 0.36, 0);
  for (const s of [-1, 1]) cylX(body, 0.09, 0.08, "#ffe9a8", 2.22, 0.95, s * 0.6, 10);
  // Dump bed with ribs + cab shield + gravel load
  profile(body, [[0.55, 1.95], [-2.15, 1.95], [-2.25, 0.95], [0.35, 0.9]], 1.78, "#c87f10", { taper: 0.04, crown: 0 });
  box(body, 0.75, 0.1, 1.78, "#c87f10", 0.72, 1.92, 0, 0, 0, -0.1); // cab shield
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) box(body, 0.09, 0.95, 0.05, "#a86a0c", -1.95 + i * 0.48, 1.44, s * 0.91);
    box(body, 2.75, 0.12, 0.05, "#a86a0c", -0.82, 1.9, s * 0.91);
  }
  profile(body, [[0.3, 1.95], [-0.5, 2.18], [-1.5, 2.12], [-2.05, 1.95]], 1.55, "#8a8078", { taper: 0.25, crown: 0.06 });
  tube(body, 0.1, 0.72, 0, -0.35, 1.25, 0, 0.07, STEEL); // hydraulic ram
  box(body, 2.9, 0.18, 1.3, "#2b2f36", -0.7, 0.72, 0); // chassis
}

function buildCementMixer(body, ctx) {
  const white = "#e8e4da";
  const teal = "#17808a";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 1.65, rearX: -0.95, z: 0.74, r: 0.36, width: 0.28, rim: "#3a4048" });
  carWheels(body, ctx.wheels, ctx.textures, { frontX: -1.65, rearX: -1.65, z: 0.74, r: 0.36, width: 0.28, rim: "#3a4048" });
  profile(body, [[2.28, 0.5], [2.24, 1.08], [1.82, 1.2], [1.55, 1.74], [0.85, 1.76], [0.8, 0.55], [1.5, 0.44]], 1.7, teal, { taper: 0.1, crown: 0.03 });
  profile(body, [[1.96, 1.18], [1.6, 1.7], [0.98, 1.72], [0.94, 1.2]], 1.74, GLASS, { taper: 0.12 });
  box(body, 0.14, 0.48, 1.25, "#2b2f36", 2.28, 0.8, 0);
  for (const s of [-1, 1]) cylX(body, 0.09, 0.08, "#ffe9a8", 2.3, 0.98, s * 0.6, 10);
  box(body, 3.1, 0.18, 1.25, "#2b2f36", -0.55, 0.74, 0);
  // Rotating drum: tapered sections nose-up, spiral rings, rear cone + chute
  taperedTube(body, 0.72, 1.32, 0, 0.05, 1.42, 0, 0.34, 0.72, white, 14);
  taperedTube(body, 0.05, 1.42, 0, -1.25, 1.56, 0, 0.72, 0.72, white, 14);
  taperedTube(body, -1.25, 1.56, 0, -1.95, 1.66, 0, 0.72, 0.3, teal, 14);
  for (let i = 0; i < 4; i++) {
    const ring = addMesh(body, new THREE.TorusGeometry(0.74, 0.035, 6, 18), mat(teal), -0.15 - i * 0.34, 1.45 + i * 0.035, 0, 0, Math.PI / 2, 0.1);
    ring.rotation.x = 0.35;
  }
  const hopperGeo = new THREE.ConeGeometry(0.34, 0.42, 10);
  hopperGeo.rotateZ(Math.PI / 2.4);
  addMesh(body, hopperGeo, mat("#3a4048"), -2.12, 1.78, 0);
  box(body, 0.85, 0.08, 0.3, STEEL, -2.25, 1.25, 0, 0, 0, 0.55); // discharge chute
  tube(body, -1.7, 0.85, 0.55, -1.95, 1.5, 0.3, 0.04, STEEL);
  tube(body, -1.7, 0.85, -0.55, -1.95, 1.5, -0.3, 0.04, STEEL);
  cylX(body, 0.16, 0.9, "#b9c1ca", 0.35, 0.62, 0.68, 10); // water tank
}

function buildExcavator(body) {
  const yellow = "#e8a018";
  // Tracks with road wheels
  for (const s of [-1, 1]) {
    profile(body, [[1.05, 0.52], [1.18, 0.28], [1.05, 0.06], [-1.05, 0.06], [-1.18, 0.28], [-1.05, 0.52]], 0.42, "#2b2f36", { z: s * 0.62, taper: 0.05, crown: 0 });
    for (let i = 0; i < 5; i++) cylZ(body, 0.13, 0.46, "#4a5058", -0.8 + i * 0.4, 0.28, s * 0.62, 10);
    for (let i = 0; i < 7; i++) box(body, 0.16, 0.07, 0.46, "#3a4048", -0.95 + i * 0.32, 0.04, s * 0.62);
  }
  box(body, 1.5, 0.22, 1.25, "#3a4048", 0, 0.62, 0);
  // Slewing upper body + cab + counterweight
  profile(body, [[0.75, 0.72], [0.7, 1.5], [-0.95, 1.52], [-1.2, 1.15], [-1.15, 0.72]], 1.35, yellow, { taper: 0.08, crown: 0.02 });
  profile(body, [[0.72, 1.05], [0.62, 1.78], [0.05, 1.8], [-0.02, 1.05]], 0.72, GLASS, { z: -0.28, taper: 0.12 });
  box(body, 0.85, 0.1, 0.85, yellow, 0.32, 1.86, -0.28);
  box(body, 0.7, 0.5, 0.04, "#c87f10", -0.55, 1.15, 0.69);
  for (let i = 0; i < 4; i++) box(body, 0.6, 0.06, 0.045, "#8a5a10", -0.55, 0.98 + i * 0.12, 0.7);
  const stackGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8);
  addMesh(body, stackGeo, mat(DARK), -0.85, 1.72, 0.4);
  // Boom + stick + bucket, hydraulic rams
  box(body, 1.85, 0.34, 0.3, yellow, 1.35, 1.72, 0.18, 0, 0, 0.52);
  box(body, 1.55, 0.26, 0.24, yellow, 2.42, 1.62, 0.18, 0, 0, -0.72);
  tube(body, 0.55, 1.15, 0.18, 1.5, 1.95, 0.18, 0.055, CHROME);
  tube(body, 1.72, 2.12, 0.18, 2.3, 1.95, 0.18, 0.045, CHROME);
  profile(body, [[2.95, 1.15], [3.3, 0.78], [3.22, 0.42], [2.78, 0.55], [2.72, 0.95]], 0.72, "#4a5058", { z: 0.18, taper: 0.1 });
  for (let i = 0; i < 4; i++) box(body, 0.2, 0.12, 0.1, STEEL, 3.24, 0.4, -0.08 + i * 0.18, 0, 0, -0.5);
}

function buildForklift(body, ctx) {
  const yellow = "#f2b705";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 0.55, rearX: -0.72, z: 0.46, r: 0.27, width: 0.22, rim: "#3a4048", rearR: 0.21, rearWidth: 0.18 });
  profile(body, [[0.72, 0.34], [0.66, 0.78], [0.1, 0.86], [-0.75, 0.88], [-1.0, 0.66], [-0.95, 0.3], [0.2, 0.24]], 0.92, yellow, { taper: 0.12, crown: 0.04 });
  box(body, 0.5, 0.34, 0.8, "#d89a06", -0.82, 0.62, 0); // counterweight
  // Overhead guard cage
  for (const px of [0.42, -0.62]) for (const s of [-1, 1]) tube(body, px, 0.8, s * 0.44, px, 1.82, s * 0.44, 0.035, "#2b2f36");
  for (let i = 0; i < 5; i++) box(body, 0.06, 0.05, 0.92, "#2b2f36", -0.62 + i * 0.26, 1.84, 0);
  for (const s of [-1, 1]) box(body, 1.12, 0.05, 0.06, "#2b2f36", -0.1, 1.84, s * 0.44);
  // Seat, wheel, propane tank
  box(body, 0.42, 0.11, 0.46, DARK, -0.3, 0.92, 0);
  box(body, 0.11, 0.44, 0.46, DARK, -0.52, 1.14, 0, 0, 0, 0.12);
  addMesh(body, new THREE.TorusGeometry(0.13, 0.022, 6, 14), mat(DARK), 0.22, 1.12, 0, 0, 0.5, 0.6);
  cylX(body, 0.14, 0.55, "#b9c1ca", -0.72, 1.02, 0, 10);
  // Mast rails + carriage + forks
  for (const s of [-1, 1]) {
    box(body, 0.1, 1.95, 0.12, "#2b2f36", 0.82, 1.05, s * 0.42);
    box(body, 0.07, 1.7, 0.08, STEEL, 0.88, 0.98, s * 0.3);
    box(body, 0.95, 0.05, 0.14, STEEL, 1.38, 0.09, s * 0.3); // fork blade
    box(body, 0.06, 0.5, 0.14, STEEL, 0.94, 0.32, s * 0.3); // fork heel
    tube(body, 0.45, 0.85, s * 0.4, 0.8, 1.45, s * 0.42, 0.032, CHROME); // tilt ram
  }
  box(body, 0.08, 0.12, 0.96, "#2b2f36", 0.82, 2.0, 0);
  box(body, 0.06, 0.55, 0.85, "#3a4048", 0.9, 0.45, 0); // carriage
  box(body, 0.12, 0.12, 0.2, "#ef302c", -0.15, 1.92, 0); // beacon
}

function buildTractor(body, ctx) {
  const green = "#3d8a3a";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 1.05, rearX: -0.85, z: 0.66, r: 0.29, width: 0.2, rim: "#e8b93c", rearR: 0.5, rearWidth: 0.34 });
  // Hood + grille + exhaust stack
  profile(body, [[1.55, 0.62], [1.5, 1.18], [0.55, 1.26], [0.15, 1.2], [0.15, 0.62]], 0.86, green, { taper: 0.14, crown: 0.04 });
  box(body, 0.12, 0.55, 0.68, "#2b2f36", 1.54, 0.92, 0);
  for (const s of [-1, 1]) cylX(body, 0.08, 0.08, "#ffe9a8", 1.56, 1.14, s * 0.3, 10);
  const stackGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8);
  addMesh(body, stackGeo, mat(DARK), 0.42, 1.62, 0.28);
  box(body, 0.16, 0.06, 0.16, DARK, 0.42, 2.06, 0.28);
  // Cab with glass + roof, steps, rear fenders
  profile(body, [[0.18, 0.85], [0.1, 1.92], [-0.95, 1.94], [-1.05, 0.85]], 1.15, GLASS, { taper: 0.1, crown: 0.02 });
  box(body, 1.3, 0.1, 1.3, green, -0.45, 1.99, 0);
  for (const px of [0.12, -1.0]) for (const s of [-1, 1]) box(body, 0.09, 1.1, 0.09, green, px, 1.4, s * 0.56);
  box(body, 1.15, 0.35, 1.15, green, -0.45, 0.72, 0);
  for (const s of [-1, 1]) {
    fender(body, -0.85, 0.5, 0.58, green, { arc: 1.7, start: 0.7, tubeR: 0.06, widthScale: 3.2 }).position.z = s * 0.66;
    box(body, 0.4, 0.05, 0.3, "#2b2f36", 0.05, 0.42, s * 0.72);
    box(body, 0.4, 0.05, 0.3, "#2b2f36", 0.05, 0.68, s * 0.66);
  }
  tube(body, -1.15, 0.55, 0, -1.55, 0.42, 0, 0.04, STEEL); // hitch
  box(body, 0.3, 0.3, 0.7, "#2b2f36", 1.62, 0.5, 0); // front weight
}

const FOOD_BRANDS = {
  burger: { name: "BURGER BAY", sub: "SMASH BURGERS", body: "#e8641b", accent: "#f2b705", dark: "#7a2d10" },
  taco: { name: "TACO TIDE", sub: "BAJA TACOS", body: "#18a888", accent: "#f06414", dark: "#0c5a48" },
  sushi: { name: "SUSHI SURF", sub: "FRESH ROLLS", body: "#2b3a5e", accent: "#e85a7a", dark: "#182238" },
};

function foodSignTexture(brand, kind) {
  return signTexture((ctx, w, h) => {
    ctx.fillStyle = "#f7f2e4";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = brand.body;
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);
    ctx.fillStyle = brand.dark;
    ctx.font = "bold 25px monospace";
    ctx.textAlign = "center";
    ctx.fillText(brand.name, w / 2 + 14, 40);
    ctx.font = "bold 13px monospace";
    ctx.fillStyle = brand.body;
    ctx.fillText(brand.sub, w / 2 + 14, 60);
    // Little food icon on the left
    if (kind === "burger") {
      ctx.fillStyle = "#e8a84b"; ctx.fillRect(8, 24, 34, 9);
      ctx.fillStyle = "#5a9c54"; ctx.fillRect(6, 34, 38, 5);
      ctx.fillStyle = "#7a3a1e"; ctx.fillRect(8, 40, 34, 8);
      ctx.fillStyle = "#e8a84b"; ctx.fillRect(8, 49, 34, 7);
    } else if (kind === "taco") {
      ctx.fillStyle = "#f2c14e";
      ctx.beginPath(); ctx.arc(25, 48, 19, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "#5a9c54"; ctx.fillRect(8, 26, 34, 6);
      ctx.fillStyle = "#d8232a"; ctx.fillRect(13, 21, 7, 7); ctx.fillRect(28, 20, 7, 7);
    } else {
      ctx.fillStyle = "#e85a7a";
      ctx.beginPath(); ctx.ellipse(25, 40, 19, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(42, 40); ctx.lineTo(54, 30); ctx.lineTo(54, 50); ctx.fill();
      ctx.fillStyle = "#182238"; ctx.fillRect(13, 36, 5, 5);
    }
  });
}

function buildFoodTruck(body, ctx, kind) {
  const brand = FOOD_BRANDS[kind];
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 1.45, rearX: -1.25, z: 0.74, r: 0.33, width: 0.24, rim: "#3a4048" });
  // Cab
  profile(body, [[2.05, 0.45], [2.0, 0.95], [1.62, 1.08], [1.38, 1.55], [0.85, 1.57], [0.82, 0.5], [1.45, 0.4]], 1.66, brand.body, { taper: 0.1, crown: 0.03 });
  profile(body, [[1.78, 1.06], [1.44, 1.5], [0.96, 1.52], [0.92, 1.08]], 1.7, GLASS, { taper: 0.12 });
  box(body, 0.14, 0.42, 1.2, "#2b2f36", 2.05, 0.72, 0);
  for (const s of [-1, 1]) cylX(body, 0.08, 0.08, "#ffe9a8", 2.07, 0.88, s * 0.58, 10);
  // Kitchen box
  box(body, 2.85, 1.62, 1.8, "#f7f2e4", -0.62, 1.28, 0);
  box(body, 2.87, 0.34, 1.84, brand.body, -0.62, 0.62, 0);
  box(body, 2.87, 0.1, 1.84, brand.accent, -0.62, 2.12, 0);
  // Brand sign panels both sides
  const tex = foodSignTexture(brand, kind);
  ctx.textures.push(tex);
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.98), createPixelMaterial(tex));
    panel.position.set(-1.38, 1.58, s * 0.915);
    if (s < 0) panel.rotation.y = Math.PI;
    panel.castShadow = true;
    body.add(panel);
  }
  // Serving hatch + striped awning + counter on the +Z side
  box(body, 1.35, 0.72, 0.06, "#22303a", -0.02, 1.28, 0.92);
  box(body, 1.45, 0.08, 0.34, STEEL, -0.02, 0.9, 1.05);
  for (let i = 0; i < 7; i++) {
    box(body, 0.22, 0.045, 0.62, i % 2 ? "#f7f2e4" : brand.accent, -0.68 + i * 0.22, 1.78, 1.18, 0.42, 0, 0);
  }
  for (const s of [-1, 1]) tube(body, -0.02 + s * 0.66, 1.68, 0.92, -0.02 + s * 0.66, 1.86, 1.42, 0.018, STEEL);
  // Menu board, roof vent + AC, rear door
  box(body, 0.34, 0.66, 0.05, "#22303a", 0.66, 1.3, 0.92);
  for (let i = 0; i < 4; i++) box(body, 0.24, 0.05, 0.055, "#f7f2e4", 0.66, 1.48 - i * 0.13, 0.93);
  box(body, 0.8, 0.16, 0.9, "#d8d2c4", -0.9, 2.22, 0);
  const ventGeo = new THREE.CylinderGeometry(0.13, 0.16, 0.3, 9);
  addMesh(body, ventGeo, mat(STEEL), 0.1, 2.28, -0.4);
  box(body, 0.06, 1.3, 0.85, "#e8e0cc", -2.06, 1.25, 0);
  box(body, 0.07, 0.4, 0.5, GLASS, -2.07, 1.62, 0);
}

function buildRvCamper(body, ctx) {
  const white = "#f0ece2";
  const teal = "#17808a";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 1.6, rearX: -1.45, z: 0.76, r: 0.34, width: 0.26, rim: "#cfd5dc" });
  // Integrated cab + living box silhouette
  const shell = profile(body, [[2.3, 0.5], [2.22, 1.05], [1.85, 1.35], [1.7, 1.95], [-2.15, 1.98], [-2.28, 0.55], [0.8, 0.42]], 1.82, white, { taper: 0.07, crown: 0.02 });
  // The rear picture window sits beside the existing external ladder.
  addFittedCabGlass(body, "rvCamperRear", shell, [
    { axis:"x", side:-1, lower:[-.72,.20,1.34], upper:[-.70,.18,1.82] },
  ]);
  profile(body, [[2.24, 1.02], [1.88, 1.32], [1.74, 1.9], [1.15, 1.9], [1.15, 1.05]], 1.86, GLASS, { taper: 0.08 });
  profile(body, [[2.26, 0.78], [0.8, 0.9], [-2.24, 0.9], [-2.26, 0.68], [1.2, 0.6]], 1.86, teal, { taper: 0.05, crown: 0 });
  box(body, 0.14, 0.4, 1.3, "#2b2f36", 2.3, 0.68, 0);
  for (const s of [-1, 1]) {
    cylX(body, 0.09, 0.08, "#ffe9a8", 2.32, 0.86, s * 0.62, 10);
    // Window row + door on +Z
    for (const wx of [0.55, -0.25, -1.55]) box(body, 0.58, 0.44, 0.04, GLASS, wx, 1.48, s * 0.92);
    box(body, 0.44, 0.36, 0.04, GLASS, -2.0, 1.5, s * 0.92);
  }
  box(body, 0.62, 1.35, 0.05, "#e8e0cc", -0.95, 1.18, 0.92);
  box(body, 0.44, 0.44, 0.06, GLASS, -0.95, 1.58, 0.93);
  box(body, 0.5, 0.07, 0.3, STEEL, -0.95, 0.46, 1.0); // entry step
  // Rolled awning, roof AC + solar, rear ladder + spare
  cylX(body, 0.09, 2.2, teal, -0.4, 1.86, 0.96, 10);
  box(body, 0.85, 0.16, 0.95, "#d8d2c4", -0.5, 2.06, 0);
  box(body, 1.1, 0.05, 0.8, "#22365e", 0.85, 2.02, 0, 0, 0, 0.06);
  for (const s of [-1, 1]) tube(body, -2.32, 0.55, 0.45 + s * 0.18, -2.32, 1.95, 0.45 + s * 0.18, 0.024, STEEL);
  for (let i = 0; i < 5; i++) box(body, 0.05, 0.04, 0.36, STEEL, -2.32, 0.7 + i * 0.3, 0.45);
  const spareTex = createWheelTexture("#cfd5dc");
  ctx.textures.push(spareTex);
  const spare = createCarWheel(0.3, 0.16, mat("#17191f"), mat(spareTex));
  spare.rotation.y = Math.PI / 2;
  spare.position.set(-2.36, 0.95, -0.4);
  body.add(spare);
}

// ------------------------------------------------------------------- fun

function buildMonsterTruck(body, ctx) {
  const purple = "#6a2a9e";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 1.25, rearX: -1.25, z: 0.98, r: 0.72, width: 0.55, rim: "#e8b93c" });
  // Chunky tread blocks on the giant tires
  for (const w of ctx.wheels) addTreadBlocks(w.mesh, 10, w.radius, 0.22, 0.14, 0.58);
  // Lifted pickup body high above the axles
  const shell = profile(body, [[1.95, 1.35], [1.9, 1.78], [1.15, 1.86], [0.78, 2.2], [-0.15, 2.22], [-0.3, 1.88], [-1.85, 1.88], [-1.92, 1.35], [0.6, 1.28]], 1.62, purple, { taper: 0.14, crown: 0.03 });
  addFittedCabGlass(body, "monsterTruckRear", shell, [
    { axis:"x", side:-1, lower:[-.64,.64,1.94], upper:[-.61,.61,2.16] },
  ]);
  profile(body, [[1.25, 1.88], [0.82, 2.17], [-0.1, 2.19], [-0.2, 1.9]], 1.66, GLASS, { taper: 0.16 });
  profile(body, [[1.92, 1.5], [0.6, 1.62], [-1.9, 1.62], [-1.9, 1.42], [0.9, 1.36]], 1.66, "#f06414", { taper: 0.08, crown: 0 });
  box(body, 1.45, 0.08, 1.36, "#2b2f36", -1.1, 1.9, 0); // bed
  box(body, 0.16, 0.4, 1.3, "#2b2f36", 1.94, 1.58, 0);
  for (const s of [-1, 1]) cylX(body, 0.09, 0.08, "#ffe9a8", 1.96, 1.72, s * 0.55, 10);
  // Exposed tube chassis + long shocks + driveshafts
  for (const s of [-1, 1]) {
    tube(body, -1.5, 1.3, s * 0.55, 1.5, 1.3, s * 0.55, 0.045, "#2b2f36");
    tube(body, 1.25, 0.72, s * 0.8, 0.75, 1.45, s * 0.5, 0.05, "#c22e2e");
    tube(body, -1.25, 0.72, s * 0.8, -0.75, 1.45, s * 0.5, 0.05, "#c22e2e");
    tube(body, 1.25, 0.72, s * 0.7, 0.1, 1.05, s * 0.3, 0.04, STEEL);
    tube(body, -1.25, 0.72, s * 0.7, -0.1, 1.05, s * 0.3, 0.04, STEEL);
    // Roll cage in the bed + exhaust stacks
    tube(body, -0.45, 1.9, s * 0.6, -0.45, 2.35, s * 0.6, 0.035, "#2b2f36");
    tube(body, -1.7, 1.9, s * 0.6, -0.45, 2.35, s * 0.6, 0.035, "#2b2f36");
    const stackGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8);
    addMesh(body, stackGeo, mat(CHROME), -0.38, 2.1, s * 0.72);
  }
  tube(body, -0.45, 2.35, -0.6, -0.45, 2.35, 0.6, 0.035, "#2b2f36");
  box(body, 0.7, 0.45, 0.8, "#3a4048", 0, 1.05, 0); // transfer case / engine block
}

function buildLowrider(body, ctx) {
  const magenta = "#8e1f6e";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 1.28, rearX: -1.28, z: 0.68, r: 0.25, width: 0.18, rim: "#e8b93c" });
  // Whitewall rings on the small gold wheels
  for (const w of ctx.wheels) {
    for (const s of [-1, 1]) {
      const ring = addMesh(w.pivot, new THREE.TorusGeometry(0.17, 0.035, 6, 16), mat("#f2efe6"), 0, 0, s * 0.1);
    }
  }
  profile(body, [[1.92, 0.30], [1.92, 0.60], [1.65, 0.68], [0.95, 0.70], [-1.25, 0.70], [-1.87, 0.66], [-1.92, 0.32], [-1.65, 0.25], [1.65, 0.25]], 1.58, magenta, { taper: 0.04, crown: 0.015 });
  // The hardtop is a separate low, long cabin, with glass fitted to its skin.
  const cabin = profile(body, [[1.02, 0.68], [0.58, 1.03], [-0.50, 1.03], [-1.02, 0.68]], 1.48, magenta, { taper: 0.14, crown: 0.025 });
  addFittedCabGlass(body, "lowriderCabV2", cabin, [
    { axis:"x", side:1, lower:[-.55,.55,.72], upper:[-.48,.48,.98] },
    { axis:"x", side:-1, lower:[-.55,.55,.72], upper:[-.48,.48,.98] },
    ...[-1, 1].flatMap(side => [
      { axis:"z", side, lower:[.08,.92,.72], upper:[.08,.55,.98] },
      { axis:"z", side, lower:[-.91,-.02,.72], upper:[-.47,-.02,.98] },
    ]),
  ]);
  profile(body, [[0.62, 1.02], [0.55, 1.07], [-0.49, 1.07], [-0.56, 1.02]], 1.32, "#2b1420", { taper: 0.08, crown: 0.015 });
  for (const s of [-1, 1]) {
    box(body, 3.6, 0.05, 0.03, "#e8b93c", 0, 0.58, s * 0.81); // gold pinstripe
    box(body, 3.6, 0.035, 0.03, CHROME, 0, 0.42, s * 0.81);
    for (const z of [0.43, 0.62]) {
      cylX(body, 0.085, 0.06, CHROME, 1.94, 0.53, s * z, 10);
      cylX(body, 0.064, 0.07, "#ffe9c4", 1.98, 0.53, s * z, 10);
    }
    for (const z of [0.32, 0.49, 0.66]) cylX(body, 0.055, 0.05, "#d9232f", -1.95, 0.53, s * z, 10);
    box(body, 0.13, 0.025, 0.025, CHROME, -0.12, 0.69, s * 0.79);
    // Chrome side exhaust pipes
    tube(body, 0.9, 0.3, s * 0.82, -1.5, 0.3, s * 0.82, 0.035, CHROME);
  }
  box(body, 0.06, 0.17, 0.68, "#242b30", 1.94, 0.52, 0);
  for (const y of [0.47, 0.51, 0.55, 0.59]) box(body, 0.07, 0.012, 0.68, CHROME, 1.98, y, 0);
  box(body, 0.13, 0.09, 1.64, CHROME, 1.94, 0.32, 0);
  box(body, 0.16, 0.15, 1.64, CHROME, -1.94, 0.3, 0);
  // Continental spare on the rear
  const spareTex = createWheelTexture("#e8b93c");
  ctx.textures.push(spareTex);
  const spare = createCarWheel(0.26, 0.14, mat("#17191f"), mat(spareTex));
  spare.rotation.y = Math.PI / 2;
  spare.position.set(-2.05, 0.58, 0);
  body.add(spare);
}

function buildHotRod(body, ctx) {
  const red = "#c22222";
  carWheels(body, ctx.wheels, ctx.textures, { frontX: 1.3, rearX: -0.95, z: 0.66, r: 0.26, width: 0.18, rim: CHROME, rearR: 0.4, rearWidth: 0.34 });
  // Tall 30s coupe cabin + short deck
  const shell = profile(body, [[0.55, 0.42], [0.48, 1.05], [0.28, 1.42], [-0.62, 1.44], [-1.05, 1.05], [-1.35, 0.72], [-1.38, 0.42]], 1.28, red, { taper: 0.16, crown: 0.05 });
  addFittedCabGlass(body, "hotRod", shell, [
    { axis:"x", side:1, lower:[-.482,.482,1.097], upper:[-.461,.461,1.374] },
    { axis:"x", side:-1, lower:[-.41,.41,1.165], upper:[-.38,.38,1.345] },
  ]);
  profile(body, [[0.42, 1.08], [0.24, 1.38], [-0.2, 1.39], [-0.2, 1.08]], 1.32, GLASS, { taper: 0.14 });
  profile(body, [[-0.32, 1.08], [-0.32, 1.39], [-0.58, 1.4], [-0.88, 1.08]], 1.32, GLASS, { taper: 0.14 });
  box(body, 0.95, 0.07, 1.1, "#7a1515", -0.18, 1.47, 0); // chopped roof
  // Exposed blown V8 up front
  box(body, 0.72, 0.42, 0.62, "#3a4048", 1.0, 0.62, 0);
  box(body, 0.5, 0.24, 0.44, CHROME, 1.02, 0.94, 0); // blower
  box(body, 0.62, 0.14, 0.56, "#2b2f36", 1.02, 1.12, 0); // scoop
  box(body, 0.5, 0.06, 0.4, "#16181e", 1.1, 1.2, 0);
  profile(body, [[1.62, 0.42], [1.58, 1.02], [1.38, 1.08], [1.34, 0.42]], 0.72, red, { taper: 0.15 }); // grille shell
  box(body, 0.08, 0.52, 0.52, "#2b2f36", 1.62, 0.72, 0);
  for (const s of [-1, 1]) {
    // Zoomie header pipes sweeping back
    for (let i = 0; i < 3; i++) {
      tube(body, 1.18 - i * 0.14, 0.68, s * 0.34, 0.55 - i * 0.1, 0.42, s * 0.62, 0.032, CHROME);
    }
    tube(body, 1.45, 0.86, s * 0.304, 1.47, 1.00, s * 0.52, 0.027, STEEL);
    cylX(body, 0.09, 0.1, CHROME, 1.48, 1.02, s * 0.52, 12);
    cylX(body, 0.07, 0.03, "#ffe9a8", 1.54, 1.02, s * 0.52, 12);
    fender(body, -0.95, 0.4, 0.48, red, { arc: 1.5, start: 0.8, tubeR: 0.055, widthScale: 3.4 }).position.z = s * 0.66;
    box(body, 0.85, 0.06, 0.24, "#2b2f36", 0.05, 0.38, s * 0.72); // running board
    // Flame lick on the cowl
    profile(body, [[0.52, 0.62], [0.1, 0.78], [-0.25, 0.66], [0.05, 0.56]], 0.03, "#f06414", { z: s * 0.66, taper: 0, crown: 0 });
  }
  tube(body, 1.3, 0.26, -0.66, 1.3, 0.26, 0.66, 0.035, CHROME); // dropped front axle
  box(body, 0.5, 0.34, 0.9, "#2b2f36", -1.3, 0.55, 0); // fuel tank
}

function buildClassicBeetle(body, ctx) {
  carWheels(body, ctx.wheels, ctx.textures, { frontX: .97, rearX: -.97, z: .62, r: .25, width: .17, rim: "#d2d6d6", stampedSteel: true });
  addClassicBeetleCoachwork(body, ctx.color || "#58b8c8", ctx.textures);
}

function buildPityCruiser(body, ctx) {
  carWheels(body, ctx.wheels, ctx.textures, PITY_CRUISER_WHEELS);
  addPityCruiserCoachwork(body, ctx.color || "#772a89", ctx.textures);
}

function buildTank(body, ctx) {
  const olive = "#5a6644";
  const darkOlive = "#434e33";
  // Tracks with road wheels + return rollers
  for (const s of [-1, 1]) {
    profile(body, [[1.95, 0.72], [2.12, 0.38], [1.95, 0.08], [-1.95, 0.08], [-2.12, 0.38], [-1.95, 0.72]], 0.5, "#2e3328", { z: s * 0.82, taper: 0.04, crown: 0 });
    for (let i = 0; i < 6; i++) cylZ(body, 0.21, 0.54, darkOlive, -1.55 + i * 0.62, 0.34, s * 0.82, 12);
    for (let i = 0; i < 9; i++) box(body, 0.24, 0.08, 0.54, "#3a4034", -1.85 + i * 0.46, 0.05, s * 0.82);
    box(body, 3.9, 0.14, 0.56, olive, 0, 0.8, s * 0.82); // track skirt
  }
  // Hull with sloped glacis
  profile(body, [[2.05, 0.62], [1.72, 1.12], [0.9, 1.2], [-1.85, 1.2], [-2.05, 0.95], [-2.0, 0.6]], 1.55, olive, { taper: 0.08, crown: 0.02 });
  for (const s of [-1, 1]) {
    box(body, 0.7, 0.3, 0.08, darkOlive, -1.35, 1.02, s * 0.8); // stowage boxes
    box(body, 0.5, 0.24, 0.08, darkOlive, 0.9, 1.0, s * 0.8);
    cylX(body, 0.07, 0.09, "#ffe9a8", 1.98, 0.92, s * 0.55, 10);
    box(body, 0.2, 0.12, 0.3, darkOlive, -2.02, 0.82, s * 0.5);
  }
  // Turret + cannon + muzzle brake, in its own pivoting subgroup so the
  // game can traverse it independently of the hull. Pivot at turret center;
  // child x coords are shifted by -pivotX. ctx.turret exposes the group.
  const turret = new THREE.Group();
  turret.name = "TankTurret";
  turret.position.set(-0.1, 0, 0);
  body.add(turret);
  ctx.turret = turret;
  profile(turret, [[0.95, 1.18], [0.72, 1.62], [-0.65, 1.66], [-0.95, 1.42], [-0.85, 1.18]], 1.15, olive, { taper: 0.14, crown: 0.03 });
  box(turret, 0.55, 0.34, 0.6, darkOlive, -0.98, 1.42, 0); // turret bustle
  taperedTube(turret, 0.85, 1.44, 0, 3.4, 1.52, 0, 0.14, 0.085, darkOlive, 10);
  cylX(turret, 0.13, 0.34, darkOlive, 0.92, 1.44, 0, 10); // mantlet
  cylX(turret, 0.13, 0.34, darkOlive, 3.22, 1.51, 0, 10); // muzzle brake
  const hatchGeo = new THREE.CylinderGeometry(0.26, 0.28, 0.09, 12);
  addMesh(turret, hatchGeo, mat(darkOlive), -0.05, 1.7, -0.28);
  addMesh(turret, hatchGeo, mat(darkOlive), -0.1, 1.7, 0.32);
  box(turret, 0.34, 0.16, 0.3, darkOlive, 0.52, 1.7, 0.3); // sight housing
  // Roof machine gun + antennas
  box(turret, 0.42, 0.12, 0.14, "#2b2f36", 0.05, 1.86, -0.28);
  tube(turret, 0.22, 1.88, -0.28, 0.72, 1.92, -0.28, 0.028, "#2b2f36");
  tube(turret, -0.85, 1.6, 0.45, -1.15, 2.85, 0.55, 0.012, "#2b2f36");
  tube(turret, -0.85, 1.6, -0.45, -1.05, 2.55, -0.52, 0.012, "#2b2f36");
}

// ------------------------------------------------------------------- entry

const BUILDERS = {
  slipHappens: (body,ctx) => buildMotorYacht(body,ctx,"slipHappens"),
  pierPressure: (body,ctx) => buildMotorYacht(body,ctx,"pierPressure"),
  harleyCruiser: (body, ctx) => buildHarley(body, ctx.wheels, ctx),
  sportBike: (body, ctx) => buildSportBike(body, ctx.wheels, ctx),
  dirtBike: (body, ctx) => buildDirtBike(body, ctx.wheels),
  sandBuggy: (body, ctx) => buildSandBuggy(body, ctx.wheels, ctx.textures),
  bicycle: (body, ctx) => buildBicycle(body, ctx.wheels, ctx),
  helicopter: (body, ctx) => buildHelicopter(body, ctx.rotors),
  seaplane: buildSeaplane,
  jetSki: buildJetSki,
  speedboat: buildSpeedboat,
  sailboat: buildSailboat,
  quadBike: buildQuad,
  golfCart: buildGolfCart,
  scooter: buildScooter,
  goKart: buildGoKart,
  bmxBike: buildBmx,
  lifeguardTruck: buildLifeguardTruck,
  semiTruck: buildSemiTruck,
  dumpTruck: buildDumpTruck,
  cementMixer: buildCementMixer,
  excavator: (body) => buildExcavator(body),
  forklift: buildForklift,
  tractor: buildTractor,
  foodTruckBurger: (body, ctx) => buildFoodTruck(body, ctx, "burger"),
  foodTruckTaco: (body, ctx) => buildFoodTruck(body, ctx, "taco"),
  foodTruckSushi: (body, ctx) => buildFoodTruck(body, ctx, "sushi"),
  rvCamper: buildRvCamper,
  monsterTruck: buildMonsterTruck,
  limousine: (body, ctx) => buildLimousine(body, ctx, carWheels),
  lowrider: buildLowrider,
  hotRod: buildHotRod,
  classicBeetle: buildClassicBeetle,
  tank: (body, ctx) => buildTank(body, ctx),
  repoTruck: buildRepoTruck,
  barge3500: (body, ctx) => buildBarge3500(body, ctx, carWheels),
  pityCruiser: buildPityCruiser,
  astroNah: (body, ctx) => buildAstroNah(body, ctx, carWheels),
  virtueSignal: (body, ctx) => buildVirtueSignal(body, ctx, carWheels),
  moonlight: (body, ctx) => buildMoonlightRoadBody(body, ctx, carWheels),
  screaminChicken: (body, ctx) => buildScreaminChicken(body, ctx, carWheels),
  townBarge: (body, ctx) => buildTownBarge(body, ctx, carWheels),
  hoaEnforcer: (body, ctx) => buildHoaEnforcer(body, ctx, carWheels),
  wakeComplaint: buildWakeComplaint,
  skyhawk: buildSkyhawk,
  superCub: buildSuperCub,
  pitts: buildPitts,
  cropDuster: buildCropDuster,
  goose: buildGoose,
  mustang: buildMustang,
  bonanza: buildBonanza,
};

export function isSpecialVehicle(id) {
  return isHolidayCar(id) || Object.prototype.hasOwnProperty.call(BUILDERS, id);
}

/** Same contract as buildCarFromSpec in builders.js. */
export function buildSpecialVehicle(id, options = {}) {
  if (isHolidayCar(id)) return buildHolidayRoadCar(id, options);
  const entry = SPECIAL_VEHICLE_CATALOG.find((v) => v.id === id) || SPECIAL_VEHICLE_CATALOG[0];
  const root = new THREE.Group();
  root.name = entry.name;

  const modelGroup = new THREE.Group();
  if (options.forwardAxis === "z") modelGroup.rotation.y = -Math.PI * 0.5;
  root.add(modelGroup);

  const bodyGroup = new THREE.Group();
  bodyGroup.name = "SprungBody";
  modelGroup.add(bodyGroup);

  const ctx = { wheels: [], rotors: [], textures: [], kickstand: null, turret: null, color: typeof options.color === "string" ? options.color : null, wing: options.wing, finish: options.finish, lights: null };
  BUILDERS[entry.id](bodyGroup, ctx);
  const marine = ["jetSki","wakeComplaint","speedboat","sailboat"].includes(entry.id);
  if (marine) {
    batchRigidParts(bodyGroup,entry.name);
    if (ctx.color && ctx.finish && ctx.finish !== "stock") {
      for (const mesh of bodyGroup.children) {
        if (mesh.material.vertexColors) separatePaint(mesh,ctx.color);
      }
    }
  }
  if (ctx.color && ctx.finish && ctx.finish !== "stock" && entry.id !== "moonlight") {
    // Recoat matching color patches on authored cars, leaving glass, lights,
    // tires, and neutral trim alone. Meshes that already use a physical finish
    // keep their own painted shell (e.g. the Moonlight).
    const baseColor = new THREE.Color(ctx.color), coated = new Map();
    bodyGroup.traverse(mesh => {
      if (!mesh.isMesh) return;
      const swap = mat => {
        if ((marine || entry.id === "seaplane") && mat.vertexColors) return mat;
        if (!mat?.color || mat.transparent || mat.map || mat.isMeshPhysicalMaterial
            || mat.color.getHex() !== baseColor.getHex()) return mat;
        if (!coated.has(mat)) coated.set(mat, new THREE.MeshPhysicalMaterial({
          color: mat.color, side: mat.side, ...roadFinishSettings(ctx.finish),
        }));
        return coated.get(mat);
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    for (const mat of coated.keys()) if (!mat.userData?.shared) mat.dispose();
  }

  const meta = { ...entry, wheelBase: 0, trackWidth: entry.width };
  if (ctx.wheels.length >= 2) {
    const xs = ctx.wheels.map((w) => w.pivot.position.x);
    meta.wheelBase = Math.max(...xs) - Math.min(...xs);
  }
  root.userData.carMeta = meta;
  root.userData.bodyGroup = bodyGroup;
  root.userData.wheels = ctx.wheels;
  root.userData.rotors = ctx.rotors;
  root.userData.kickstand = ctx.kickstand;
  root.userData.turret = ctx.turret;

  return {
    group: root,
    bodyGroup,
    wheels: ctx.wheels,
    rotors: ctx.rotors,
    kickstand: ctx.kickstand,
    turret: ctx.turret,
    ...(ctx.lights ? { lights: ctx.lights } : {}),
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
