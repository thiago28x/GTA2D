import * as THREE from "three";
import { createMailbox } from "../props.js";

// The entry and joinery are real profile geometry, batched into one opaque mesh.
export function detail(root, { layout, p, yard }) {
  const positions = [], normals = [], colors = [], indices = [];
  const tints = new Map();
  function face(points, hex) {
    const [a, b, c] = points;
    const u = b.map((v, i) => v - a[i]), v = c.map((n, i) => n - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...n);
    if (length < 1e-8) return;
    if (!tints.has(hex)) tints.set(hex, new THREE.Color(hex).toArray());
    const offset = positions.length / 3, color = tints.get(hex);
    for (const point of points) {
      positions.push(...point);
      normals.push(n[0] / length, n[1] / length, n[2] / length);
      colors.push(...color);
    }
    for (let i = 1; i + 1 < points.length; i++) indices.push(offset, offset + i, offset + i + 1);
  }
  const rect = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2],
    [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
  const section = (plan, y) => plan.map(([x, z]) => [x, y, z]);
  function stacked(rings, tones) {
    face(rings[0], tones[0]);
    face([...rings.at(-1)].reverse(), tones.at(-1));
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < rings[i].length; j++) {
        const k = (j + 1) % rings[i].length;
        face([rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k]], tones[Math.min(i, tones.length - 1)]);
      }
    }
  }
  function solid(plan, low, high, color) {
    stacked([section(plan, low), section(plan, high)], [color]);
  }
  function box(x, y, z, w, h, d, color) {
    solid(rect(x, z, w, d), y - h / 2, y + h / 2, color);
  }
  function panel(points, front, thickness, color) {
    const a = points.map(([x, y]) => [x, y, front]);
    const b = points.map(([x, y]) => [x, y, front - thickness]);
    face(a, color);
    face([...b].reverse(), color);
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      face([a[i], b[i], b[j], a[j]], color);
    }
  }
  const main = layout.parts[0], wing = layout.parts[1], garage = layout.parts[2];
  const front = main.z + main.d / 2, back = main.z - main.d / 2;
  const left = main.x - main.w / 2;
  const frame = "#65462f", glass = "#84c2b7", brightGlass = "#a5d9cc", shadedGlass = "#648f87";
  const concrete = "#bcc0c4", concreteDark = "#9c9da4";

  function arch(cx, base, width, spring, rise) {
    const r = width / 2;
    return [[cx - r, base], [cx + r, base],
      ...Array.from({ length: 9 }, (_, i) => [cx + Math.cos(i * Math.PI / 8) * r, spring + Math.sin(i * Math.PI / 8) * rise])];
  }
  // True arched trim and inset coral door, between the two projecting bays.
  panel(arch(main.x, .24, 1.55, 1.68, .72), front + .081, .086, frame);
  panel(arch(main.x, .275, 1.30, 1.65, .595), front + .092, .021, p.door);
  box(main.x + .40, 1.03, front + .116, .095, .085, .066, "#d5ac68");
  for (const side of [-1, 1]) box(main.x + side * .074, 1.66, front + .108, .046, .165, .030, "#916a4c");
  box(main.x, 1.59, front + .108, .115, .046, .030, "#916a4c");
  box(main.x, .075, front + .29, 1.71, .15, .69, concreteDark);
  box(main.x, .17, front + .20, 1.59, .13, .50, concrete);
  box(main.x, .24, front + .265, .83, .022, .31, "#46624d");

  // Individual slab sections follow a curved walk into the side of the driveway.
  // The few broad panels keep it readable in the map's pixel renderer.
  const walk = [
    [main.x, front + .48], [main.x, 3.53], [main.x + .19, 4.03],
    [main.x + .68, 4.42], [main.x + 1.30, 4.57], [2.62, 4.57],
  ];
  const walkSides = walk.map(([x, z], i) => {
    const a = walk[Math.max(0, i - 1)], b = walk[Math.min(walk.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], s = .47 / Math.hypot(dx, dz);
    return [[x - dz * s, z + dx * s], [x + dz * s, z - dx * s]];
  });
  for (let i = 1; i < walkSides.length; i++) {
    const [a, b] = walkSides[i - 1], [c, d] = walkSides[i];
    solid([a, b, d, c], .001, .027, concrete);
  }

  function bay(cx) {
    const footprint = (scale, reach) => [[cx - .91 * scale, front - .031], [cx + .91 * scale, front - .031],
      [cx + .63 * scale, front + reach], [cx - .63 * scale, front + reach]];
    const plan = footprint(1, .48);
    solid(footprint(1, .49), .34, .63, p.wing);
    solid(footprint(1.065, .54), .60, .70, frame);
    solid(plan, .70, 1.91, frame);
    // Glass faces follow the two raked cheeks and the flat front.
    for (let edge = 1; edge < 4; edge++) {
      const a = plan[edge], b = plan[(edge + 1) % plan.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      const at = (t, y) => [a[0] + dx * t + .013 * dz / len, y, a[1] + dz * t - .013 * dx / len];
      const count = edge === 2 ? 3 : 1;
      for (let col = 0; col < count; col++) for (let row = 0; row < 3; row++) {
        const a = col / count + .046, b = (col + 1) / count - .046;
        const y = .77 + row * .364;
        face([at(a, y), at(a, y + .30), at(b, y + .30), at(b, y)],
          edge === 3 ? shadedGlass : row === 2 ? brightGlass : glass);
      }
    }
    const eave = footprint(1.115, .615);
    solid(eave, 1.88, 1.99, p.trim);
    stacked([section(eave, 1.99), section(footprint(.38, .205), 2.40),
      section(footprint(.14, .044), 2.48)], [p.roof, "#805026"]);
  }
  bay(main.x - 2.20);
  bay(main.x + 2.20);

  function window(x, y, z, w, h, angle = 0) {
    const sn = Math.sin(angle), cs = Math.cos(angle);
    const pane = (left, bottom, right, top, outset, color) => {
      const at = (u, v) => [x + u * cs + outset * sn, y + v, z - u * sn + outset * cs];
      face([at(left, bottom), at(right, bottom), at(right, top), at(left, top)], color);
    };
    pane(-w / 2 - .064, -h / 2 - .061, w / 2 + .064, h / 2 + .061, .024, frame);
    pane(-w / 2, -h / 2, -.031, h / 2, .03, glass);
    pane(.031, -h / 2, w / 2, h / 2, .03, brightGlass);
    pane(-w * .35, h * .22, -w * .22, h * .31, .035, "#bde1ce");
    pane(-w / 2 - .104, -h / 2 - .11, w / 2 + .104, -h / 2 - .034, .042, p.trim);
  }
  for (const x of [main.x - 1.91, main.x + 1.93]) window(x, 3.65, front, 1.61, .86);
  for (const y of [1.35, 3.54]) window(left, y, -.79, 1.08, .77, -Math.PI / 2);
  for (const x of [main.x - 2.51, main.x + 2.13]) window(x, 3.51, back, 1.38, .80, Math.PI);
  window(main.x - 2.25, 1.55, back, 1.54, .94, Math.PI);
  window(wing.x + .96, 3.06, wing.z + wing.d / 2, .91, .48);
  window(wing.x + wing.w / 2, 2.94, wing.z - .65, 1.40, .68, Math.PI / 2);
  window(wing.x - .56, 2.94, wing.z - wing.d / 2, 1.17, .77, Math.PI);
  const garageFront = garage.z + garage.d / 2;
  window(garage.x, 2.91, garageFront - .005, .40, .38);

  // Side chimney tapers with a shoulder, projecting past the eave; the cap is
  // modelled as four coping stones around a dark open stack.
  const cx = layout.projections[0].x, cz = layout.projections[0].z;
  stacked([
    section(rect(cx, cz, .67, 1.06), .13), section(rect(cx, cz, .67, 1.06), 2.70),
    section(rect(cx + .09, cz, .49, .72), 3.21), section(rect(cx + .09, cz, .49, .72), 6.08),
  ], ["#c6876e", "#df9d7b", "#d0977c"]);
  box(cx + .09, 6.055, cz, .595, .145, .828, "#b87b60");
  for (const side of [-1, 1]) {
    box(cx + .09 + side * .237, 6.17, cz, .112, .14, .80, "#edb08a");
    box(cx + .09, 6.17, cz + side * .344, .37, .14, .112, "#edb08a");
  }
  box(cx + .09, 6.118, cz, .37, .025, .58, "#5d4538");
  for (const [y, z, w] of [[1.20, -.22, .33], [1.34, -.15, .23], [3.91, .16, .24], [4.05, .08, .32]]) {
    const wall = y < 2.70 ? cx - .329 : cx + .09 - .24;
    box(wall, y, cz + z, .025, .109, w, "#ab7055");
  }

  const antennaX = main.x - 2.23, antennaZ = main.z + .38;
  box(antennaX, 6.71, antennaZ, .057, .84, .057, "#66696a");
  box(antennaX, 7.09, antennaZ, 1.06, .047, .051, "#6c7779");
  for (const x of [-.49, -.22, .12, .42]) box(antennaX + x, 7.087, antennaZ, .045, .043, .47, "#838988");

  function shrub(x, z, s, color, light) {
    const ring = (y, r, angle) => Array.from({ length: 7 }, (_, i) => {
      const a = i * Math.PI * 2 / 7 + angle;
      return [x + Math.cos(a) * r * s, y * s, z + Math.sin(a) * r * s];
    });
    stacked([ring(.035, .43, .22), ring(.26, .57, .28), ring(.56, .31, .34), ring(.67, .08, .33)], [color, color, light]);
  }
  for (const [x, z, s] of [[-5.24, 3.02, .68], [-4.84, 3.37, .80], [-3.25, 3.12, .75],
    [-.93, 3.15, .78], [-.58, 3.02, .62], [1.05, 3.04, .58]]) {
    shrub(x, z, s, "#4d713b", "#6a8f49");
  }
  const mailbox = createMailbox();
  mailbox.rotation.y = -.19;
  mailbox.position.set(1.93, 0, 6.75);
  yard.add(mailbox);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const accents = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  accents.name = "Evergreen house — arched entry, bay windows, chimney and garden";
  accents.castShadow = accents.receiveShadow = true;
  root.add(accents);
}
