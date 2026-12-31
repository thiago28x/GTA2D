import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";
import { SEATED_VEHICLE_CONFIGS } from "../../shared/rider-config.js";

const ALUMINUM = "#a5aba4";
const EDGE = "#c2c5b6";
const FRAME = "#656d67";
const INK = "#292e2e";
const SEAT = "#424e4d";
const SEAT_EDGE = "#596761";
const CUSHION = "#5b665b";

const UP = new THREE.Vector3(0, 1, 0);

// Batch the static rig by part rather than issuing a draw per rail or rivet.
// All surfaces are opaque, faceted and colored directly in the mesh.
function part() {
  const positions = [], normals = [], colors = [];
  const palette = new Map();
  function color(hex) {
    if (!palette.has(hex)) palette.set(hex, new THREE.Color(hex));
    return palette.get(hex);
  }
  function vertex(p, n, c) {
    positions.push(p.x, p.y, p.z);
    normals.push(n.x, n.y, n.z);
    colors.push(c.r, c.g, c.b);
  }
  function triangle(a, b, c, hex) {
    const p = new THREE.Vector3(...a);
    const q = new THREE.Vector3(...b);
    const r = new THREE.Vector3(...c);
    const n = q.clone().sub(p).cross(r.clone().sub(p)).normalize();
    const rgb = color(hex);
    vertex(p, n, rgb); vertex(q, n, rgb); vertex(r, n, rgb);
  }
  function face(points, hex) {
    for (let i = 1; i < points.length - 1; i++) triangle(points[0], points[i], points[i + 1], hex);
  }
  function primitive(geo, hex, x, y, z, rotation = null) {
    const rgb = color(hex);
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    const offset = new THREE.Vector3(x, y, z);
    const coords = geo.attributes.position, ns = geo.attributes.normal;
    const ix = geo.index;
    const count = ix ? ix.count : coords.count;
    for (let k = 0; k < count; k++) {
      const j = ix ? ix.getX(k) : k;
      p.fromBufferAttribute(coords, j);
      n.fromBufferAttribute(ns, j);
      if (rotation) { p.applyQuaternion(rotation); n.applyQuaternion(rotation); }
      vertex(p.add(offset), n, rgb);
    }
    geo.dispose();
  }
  function box(hex, w, h, d, x, y, z, pitch = 0) {
    const rotation = pitch
      ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch) : null;
    primitive(new THREE.BoxGeometry(w, h, d), hex, x, y, z, rotation);
  }
  function rod(hex, a, b, radius, sides = 5, open = false) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const length = direction.length();
    if (length < 1e-5) return;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, direction.divideScalar(length));
    const { x, y, z } = start.add(end).multiplyScalar(0.5);
    primitive(new THREE.CylinderGeometry(radius, radius, length, sides, 1, open), hex, x, y, z, q);
  }
  function add(body, name, shadows = true) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, createPixelMaterial("#ffffff", { vertexColors: true }));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = shadows;
    body.add(mesh);
  }
  return { face, box, rod, primitive, add };
}

// Progressively narrower stations sweep upward at the bow. The .24 local
// waterline used by game3d/car.js remains between the chine and the gunwale.
const HULL_SECTIONS = [
  [-1.72, 0.66, 0.02, 0.43],
  [-1.62, 0.77, 0.00, 0.44],
  [-0.72, 0.83, 0.00, 0.46],
  [ 0.49, 0.82, 0.00, 0.47],
  [ 1.02, 0.75, 0.04, 0.49],
  [ 1.53, 0.57, 0.13, 0.51],
  [ 1.79, 0.29, 0.28, 0.52],
  [ 1.80, 0.20, 0.34, 0.52],
];

function perimeter(width, elevation, inset = 0) {
  const right = HULL_SECTIONS.map(([x, w, keel, rim]) => [
    x + (0.05 - x) * inset, elevation(keel, rim), w * width,
  ]);
  return [...right, ...[...right].reverse().map(([x, y, z]) => [x, y, -z])];
}

function join(mesh, lower, upper, paint) {
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length;
    mesh.face([lower[i], lower[j], upper[j], upper[i]], typeof paint === "function" ? paint(i) : paint);
  }
}

function hull(body, paint) {
  const shell = part();
  const keel = perimeter(0.78, y => y);
  const chine = perimeter(0.91, (y, top) => y + (top - y) * 0.25);
  const hullTop = perimeter(0.999, (_, rim) => rim - 0.049);
  const lowerTrim = perimeter(1.004, (_, rim) => rim - 0.043);
  const trim = perimeter(1.001, (_, rim) => rim - 0.014);
  const rim = perimeter(0.989, (_, rim) => rim);
  const inside = perimeter(0.923, (_, rim) => rim - 0.006, 0.017);
  const floor = perimeter(0.882, (y, rim) => Math.max(0.286, y + 0.064, rim - 0.115), 0.022);

  // Follow each rise in the floor across the beam instead of triangulating
  // the non-planar perimeter back to one corner of the transom.
  function span(rows, color, underside = false) {
    for (let i=1; i<HULL_SECTIONS.length; i++) {
      const panel = [rows[i-1],rows[i],rows.at(-1-i),rows.at(-i)];
      shell.face(underside ? panel.reverse() : panel, color);
    }
  }
  span(keel, "#3b4540", true);
  join(shell, keel, chine, "#535d53");
  const strake = t => chine.map((point,i)=>point.map((v,j)=>v+(hullTop[i][j]-v)*t));
  const lower = strake(.66), upper = strake(.85);
  const panelColor = i => i === 7 || i === 15 ? shadeHex(paint, -0.10) : paint;
  join(shell, chine, lower, panelColor);
  join(shell, lower, upper, i => i===4 || i===10 ? "#dba354" : "#374742");
  join(shell, upper, hullTop, panelColor);
  join(shell, hullTop, lowerTrim, "#4c5a50");
  join(shell, lowerTrim, trim, EDGE);
  join(shell, trim, rim, ALUMINUM);
  join(shell, rim, inside, "#b4b9a6");
  join(shell, inside, floor, "#69766a");
  span(floor, "#61706a");
  for (const s of [-1,1]) {
    shell.rod(FRAME,[.39,.46,s*.775],[.45,.555,s*.775],.017);
    shell.rod(ALUMINUM,[.45,.555,s*.775],[.81,.565,s*.736],.017);
    shell.rod(FRAME,[.81,.565,s*.736],[.87,.472,s*.726],.017);
  }

  // The flat bow wears an inset traction pad rather than a car hood or glass.
  shell.face([[0.98,0.396,0.59],[1.47,0.428,0.45],[1.68,0.463,0.22],
    [1.68,0.463,-0.22],[1.47,0.428,-0.45],[0.98,0.396,-0.59]], "#5e6861");
  for (const z of [-0.23, 0, 0.23]) {
    shell.rod("#737e73", [1.01,0.408,z], [1.55,0.453,z], 0.012);
  }
  shell.rod(FRAME, [1.46,0.441,0], [1.46,0.515,0], 0.029);
  shell.rod(ALUMINUM, [1.37,0.514,0], [1.56,0.514,0], 0.027);
  shell.add(body, "Airboat flat-bottom hull");
}

function cushion(mesh, x, y, w, depth, hex = SEAT) {
  // Beveled ends catch light without the silhouette of squared car seats.
  const shape = (yy, bevel) => [
    [x - depth/2 + bevel, yy, w/2 - bevel], [x + depth/2 - bevel, yy, w/2 - bevel],
    [x + depth/2 - bevel, yy, -w/2 + bevel], [x - depth/2 + bevel, yy, -w/2 + bevel],
  ];
  const low = shape(y, 0.012), middle = shape(y + 0.054, 0);
  const top = shape(y + 0.076, 0.019);
  join(mesh, low, middle, shadeHex(hex, -0.12));
  join(mesh, middle, top, SEAT_EDGE);
  mesh.face(top, hex);
}

function deckRig(body) {
  const deck = part();
  const seat = SEATED_VEHICLE_CONFIGS.airboat.seatLocal;
  for (const [x, y, width] of [[0.86, 0.43, 1.22], [0.16, 0.48, 1.34]]) {
    for (const z of [-0.46, 0.46]) {
      deck.rod(FRAME, [x-0.15,0.315,z], [x-0.15,y,z], 0.024);
      deck.rod(FRAME, [x+0.15,0.315,z], [x+0.15,y,z], 0.024);
      deck.rod(ALUMINUM, [x-0.16,y,z], [x-0.27,y+0.27,z], 0.019);
    }
    deck.rod(ALUMINUM, [x,y,-width/2], [x,y,width/2], 0.021);
    cushion(deck, x, y, width, 0.36, CUSHION);
    deck.box(SEAT, 0.071, 0.218, width - 0.075, x-0.206, y+0.193, 0, 0.30);
    deck.rod(SEAT_EDGE,[x-0.229,y+0.30,-width*0.45],[x-0.229,y+0.30,width*0.45],0.013);
  }

  // Operator sits on a tubular riser behind the two low guest benches.
  const y = seat.y - 0.064;
  for (const z of [-0.24, 0.24]) {
    deck.rod(ALUMINUM, [seat.x-0.27,0.321,z], [seat.x-0.18,y,z], 0.025);
    deck.rod(ALUMINUM, [seat.x+0.37,0.321,z], [seat.x+0.18,y,z], 0.025);
    deck.rod(FRAME, [seat.x-0.25,0.35,z], [seat.x+0.18,y-0.06,z], 0.018);
    deck.rod(FRAME, [seat.x+0.35,0.35,z], [seat.x-0.15,y-0.05,z], 0.018);
    deck.rod(FRAME, [seat.x-0.20,y,z], [seat.x-0.32,y+0.38,z], 0.024);
    deck.rod(ALUMINUM, [seat.x+0.43,0.56,z], [seat.x+0.43,seat.y+0.19,z], 0.014);
    deck.rod(INK, [seat.x+0.43,seat.y+0.17,z], [seat.x+0.43,seat.y+0.245,z], 0.024);
  }
  cushion(deck, seat.x + 0.02, y, 0.53, 0.47);
  deck.box(CUSHION, 0.084, 0.35, 0.50, seat.x-0.23, y+0.233, 0, 0.35);
  deck.rod(INK, [seat.x+0.50,seat.y-0.153,-0.26],[seat.x+0.50,seat.y-0.153,0.26],0.030);

  for (const side of [-1, 1]) {
    const z = side * 0.60;
    deck.rod(FRAME, [0.56,0.353,z], [0.57,0.59,z], 0.017);
    deck.rod(FRAME, [1.15,0.396,z*0.83], [1.15,0.60,z*0.83], 0.017);
    deck.rod(ALUMINUM, [0.57,0.59,z], [1.15,0.60,z*0.83], 0.021);
  }
  deck.add(body, "Passenger benches and raised operator rig");
}

function propulsion(body) {
  const engine = part();
  engine.box(INK, 0.48, 0.28, 0.59, -1.19, 0.59, 0);
  engine.box("#586360", 0.38, 0.18, 0.52, -1.16, 0.776, 0);
  engine.box("#77817c", 0.21, 0.103, 0.28, -1.18, 0.916, 0);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      engine.box(j % 2 === 0 ? FRAME : "#4d5956", 0.055, 0.12, 0.159,
        -1.38 + j * 0.093, 0.78 + j * 0.009, s * 0.275);
    }
    engine.rod("#695e50", [-1.1,0.72,s*0.31],[-1.32,0.53,s*0.47],0.036,7);
    engine.rod(FRAME, [-1.63,0.42,s*0.48],[-1.42,0.73,s*0.37],0.023);
    engine.rod(ALUMINUM, [-1.49,0.45,s*0.19],[-1.44,1.20,s*0.17],0.023);
  }
  engine.rod("#92504a", [-1.08,0.58,-0.34],[-1.04,0.83,-0.37],0.019);
  engine.rod(ALUMINUM, [-1.62,1.19,0], [-1.49,1.19,0], 0.095,10);
  engine.rod(INK, [-1.65,1.19,0], [-1.62,1.19,0], 0.057,10);
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.38;
    const plate = (x, rad, sideways) => [
      x, 1.19 + Math.cos(angle)*rad - Math.sin(angle)*sideways,
      Math.sin(angle)*rad + Math.cos(angle)*sideways,
    ];
    const outline = x => [plate(x,0.066,0.026),plate(x,0.48,0.105),plate(x,0.66,0.05),
      plate(x,0.665,-0.014),plate(x,0.39,-0.068),plate(x,0.066,-0.025)];
    const fore = outline(-1.607), aft = outline(-1.633);
    engine.face([...fore].reverse(), "#3d4444");
    engine.face(aft, INK);
    join(engine, fore, aft, "#666d62");
  }

  for (const z of [-0.37, 0.37]) {
    endRudder(engine, z);
  }
  engine.add(body, "Exposed airboat motor and rudders");
}

function endRudder(engine, z) {
  const face = [
    [-1.77,0.52,z],[-2.01,0.58,z],[-2.05,0.88,z],
    [-2.03,1.19,z],[-1.78,1.26,z],[-1.75,1.19,z],
  ];
  const other = face.map(([x,y,z]) => [x,y,z+0.026]);
  join(engine, other, face, "#616b64");
  engine.face(face, "#485850");
  engine.face([...other].reverse(), "#68786e");
  engine.rod(ALUMINUM, [-1.74,0.47,z+0.013],[-1.77,1.31,z+0.013],0.017);
  engine.rod(FRAME, [-1.56,0.52,z+0.013],[-1.73,0.54,z+0.013],0.018);
}

function fanGuard(body) {
  const wire = part();
  const rings = [
    // Axial crown falls away at the stern; a flat deck rail closes the guard.
    [-1.97, 0.58, 0.67],
    [-1.84, 0.68, 0.77],
    [-1.62, 0.745,0.80],
    [-1.39, 0.725,0.775],
    [-1.20, 0.625,0.70],
  ];
  function vertex([x, w, h], angle) {
    return [x, Math.max(0.475, 1.20 + Math.cos(angle) * h), Math.sin(angle) * w];
  }
  const full = 2 * Math.PI;
  const ribAt = i => full * i / 24;
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    const points = Array.from({length: 24}, (_, k) => new THREE.Vector3(...vertex(ring, ribAt(k))));
    const curve = new THREE.CatmullRomCurve3(points, true);
    const gauge = i === 0 || i === 2 || i === 4 ? 0.0165 : 0.009;
    wire.primitive(new THREE.TubeGeometry(curve, 28, gauge, 4, true), i % 2 ? FRAME : ALUMINUM, 0,0,0);
  }
  for (let k = 0; k < 24; k += 2) {
    const a = ribAt(k);
    for (let j = 0; j < rings.length - 1; j++) {
      wire.rod(k % 4 === 0 ? EDGE : FRAME, vertex(rings[j], a), vertex(rings[j+1], a), k % 4 === 0 ? 0.0105 : 0.0075, 4, true);
    }
  }
  // Thin grid bars across the front face read as wire, not a solid fan wall.
  const [x, w, h] = rings[4];
  for (const z of [-0.42,-0.21,0,0.21,0.42]) {
    const high = 1.20 + Math.sqrt(1 - (z/w)**2) * h;
    wire.rod(ALUMINUM, [x,0.475,z], [x,high,z], 0.008, 4, true);
  }
  for (const y of [0.68,0.88,1.10,1.32,1.54,1.73]) {
    const width = Math.sqrt(1 - ((y-1.20)/h)**2) * w;
    wire.rod(ALUMINUM, [x,y,-width], [x,y,width], 0.0085, 4, true);
  }
  for (const s of [-1, 1]) {
    wire.rod(FRAME,[-1.70,0.421,s*0.63],[-1.66,1.20,s*0.739],0.025);
    wire.rod(FRAME,[-1.10,0.421,s*0.58],[-1.20,1.19,s*0.625],0.019);
  }
  wire.add(body, "Rounded ribbed fan guard", false);
}

export function buildEvergladesAirboat(body, paint = "#657364") {
  hull(body, paint);
  deckRig(body);
  propulsion(body);
  fanGuard(body);
}
