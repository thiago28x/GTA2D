import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";

export const BARGE_3500 = Object.freeze({
  id: "barge3500", name: "Barge 3500", label: "Barge 3500",
  length: 5.0, width: 2.16, height: 2.13, color: "#307e89",
});

const REAR = -1.48;
const FRONT = 1.49;
const TYRE_RADIUS = 0.415;
const TRACK_HALF = 0.885;

// +X is forward. The extra-wide mirror heads are visual only; width measures
// the wheel/fender envelope, not breakaway trim.
export function buildBarge3500(body, ctx, carWheels) {
  const paint = ctx.color ?? BARGE_3500.color;
  const bright = shadeHex(paint, .15);
  const darkPaint = shadeHex(paint, -.22);
  const rubber = "#232831", graphite = "#343e46", steel = "#a2adb2";
  const glass = "#253a4c", glassLight = "#415c72", amber = "#ffb348";
  const tint = new Map();
  function batch(color, geometry) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    let out = tint.get(color);
    if (!out) tint.set(color, out = { pos: [], norm: [] });
    out.pos.push(...g.attributes.position.array);
    out.norm.push(...g.attributes.normal.array);
    if (g !== geometry) g.dispose();
    geometry.dispose();
  }
  function block(color, size, p) {
    const g = new THREE.BoxGeometry(...size);
    g.translate(...p);
    batch(color, g);
  }
  function bar(color, a, b, radius, sides = 6) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const delta = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(radius, radius, delta.length(), sides);
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    g.applyQuaternion(rotation);
    from.add(to).multiplyScalar(.5);
    g.translate(from.x, from.y, from.z);
    batch(color, g);
  }
  function quad(color, ...verts) {
    const g = new THREE.BufferGeometry();
    const positions = [verts[0], verts[1], verts[2], verts[0], verts[2], verts[3]].flat();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    batch(color, g);
  }
  function shell(color, points, width) {
    const s = new THREE.Shape();
    s.moveTo(...points[0]);
    for (const pt of points.slice(1)) s.lineTo(...pt);
    s.closePath();
    const mesh = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false });
    mesh.translate(0, 0, -width / 2);
    batch(color, mesh);
  }
  function fender(color, x, side, r, halfWidth, thickness) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = .13 + i / n * (Math.PI - .26), b = .13 + (i + 1) / n * (Math.PI - .26);
      const pt = (angle, radius, z) => [x + Math.cos(angle) * radius, TYRE_RADIUS + Math.sin(angle) * radius, side * z];
      const front = pt(a, r, halfWidth), rear = pt(b, r, halfWidth);
      const frontOuter = pt(a, r + thickness, halfWidth), rearOuter = pt(b, r + thickness, halfWidth);
      const rim = [front, frontOuter, rearOuter, rear];
      const rib = [frontOuter, pt(a, r + thickness, halfWidth - .17), pt(b, r + thickness, halfWidth - .17), rearOuter];
      if (side < 0) { rim.reverse(); rib.reverse(); }
      quad(color, ...rim);
      quad(color, ...rib);
    }
  }

  // Visible chassis rails, axles and orange lift struts.
  for (const side of [-1, 1]) {
    block(rubber, [4.25, .16, .13], [.01, .62, side * .47]);
    block(graphite, [1.62, .10, .29], [-.02, .59, side * .96]);
    block(steel, [1.58, .024, .13], [-.02, .649, side * 1.02]);
    for (const x of [REAR, FRONT]) {
      bar(amber, [x + .20, .45, side * .66], [x + .37, .77, side * .52], .055);
      bar(graphite, [x, .43, side * .57], [x + (x > 0 ? -.53 : .53), .64, side * .47], .04);
    }
  }
  for (const x of [REAR, FRONT]) bar(graphite, [x, .42, -.8], [x, .42, .8], .067);
  block(rubber, [.68, .30, .42], [.38, .57, 0]);

  // One rocker-to-beltline profile, carved for true wheel-well openings.
  const lower = [[-2.30, .74]];
  for (const axle of [REAR, FRONT]) {
    lower.push([axle - .51, .74], [axle - .41, .79], [axle - .28, .884],
      [axle, .937], [axle + .28, .884], [axle + .41, .79], [axle + .51, .74]);
  }
  shell(paint, [...lower, [2.29, .75], [2.34, 1.18], [2.20, 1.30], [.76, 1.35],
    [.56, 1.27], [-.67, 1.23], [-2.25, 1.23], [-2.34, 1.16]], 1.77);
  shell(bright, [[.88, 1.34], [1.26, 1.43], [1.93, 1.42], [2.19, 1.33], [1.74, 1.30]], .87);
  for (const z of [-.30, -.20, .20, .30]) block(graphite, [.35, .014, .037], [1.52, 1.429, z]);

  // Double cab with tapered roof, separate panes and painted pillars.
  const lo = [[.81, 1.28, -.885], [.81, 1.28, .885], [-.79, 1.23, .885], [-.79, 1.23, -.885]];
  const hi = [[.40, 2.00, -.74], [.40, 2.00, .74], [-.71, 2.00, .74], [-.71, 2.00, -.74]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(paint, lo[i], hi[i], hi[j], lo[j]);
  }
  shell(bright, [[.43, 1.999], [.32, 2.062], [-.62, 2.07], [-.74, 2.001]], 1.50);
  const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  function window(side, u0, u1, v0 = .17, v1 = .90) {
    const other = (side + 1) % 4;
    const axis = side % 2 === 0 ? 0 : 2;
    const sign = side < 2 ? 1 : -1;
    const point = (u, v, offset = .01) => {
      const p = lerp(lerp(lo[side], lo[other], u), lerp(hi[side], hi[other], u), v);
      p[axis] += sign * offset;
      return p;
    };
    quad(glass, point(u0, v0), point(u0, v1), point(u1, v1), point(u1, v0));
    quad(glassLight, point(u0 + .015, v1 - .13, .013), point(u0 + .015, v1 - .015, .013),
      point(u1 - .015, v1 - .015, .013), point(u1 - .015, v1 - .25, .013));
  }
  window(0, .07, .93);
  window(2, .14, .86, .23, .83);
  for (const s of [1, 3]) {
    window(s, .05, .44, .205, .88);
    window(s, .50, .94, .205, .88);
  }
  for (const s of [-1, 1]) {
    for (const x of [-.62, .02, .64]) block(darkPaint, [.018, .448, .015], [x, 1.016, s * .887]);
    for (const x of [-.47, .14]) {
      block(graphite, [.16, .054, .023], [x, 1.201, s * .90]);
      block(steel, [.119, .016, .013], [x, 1.213, s * .918]);
    }
    block(darkPaint, [1.45, .057, .025], [-.03, .846, s * .893]);
    for (const x of [REAR, FRONT]) fender(rubber, x, s, .511, 1.057, .104);
    block(rubber, [.27, .09, .57], [.58, 1.48, s * 1.125]);
    block(graphite, [.21, .36, .18], [.56, 1.56, s * 1.425]);
    block(glassLight, [.015, .269, .137], [.452, 1.585, s * 1.425]);
    block(amber, [.019, .067, .12], [.672, 1.456, s * 1.425]);
    block(amber, [.05, .08, .017], [1.96, 1.102, s * .895]);
  }

  // Deep, ribbed cargo bed and steel step bumper.
  block(graphite, [1.46, .036, 1.30], [-1.544, 1.249, 0]);
  for (const z of [-.52, -.35, -.17, 0, .17, .35, .52])
    block(rubber, [1.40, .028, .022], [-1.55, 1.275, z]);
  for (const s of [-1, 1]) {
    block(paint, [1.51, .25, .18], [-1.54, 1.365, s * .797]);
    block(bright, [1.49, .035, .19], [-1.54, 1.507, s * .797]);
    block("#db343b", [.052, .29, .20], [-2.335, 1.19, s * .755]);
    block("#f6b2a0", [.018, .052, .12], [-2.37, 1.172, s * .755]);
  }
  block(darkPaint, [.12, .28, 1.40], [-2.30, 1.37, 0]);
  block(steel, [.037, .041, .39], [-2.375, 1.405, 0]);
  block(graphite, [.18, .13, 1.82], [-2.35, .89, 0]);
  block(rubber, [.20, .10, .21], [-2.43, .79, 0]);
  block("#ddd7be", [.015, .108, .245], [-2.449, .993, 0]);

  // Oversized grille, broad high bumper, squared LED headlights, cab markers.
  block(rubber, [.055, .342, 1.06], [2.338, 1.094, 0]);
  for (const z of [-.405, -.27, -.135, 0, .135, .27, .405])
    block(graphite, [.018, .305, .034], [2.372, 1.094, z]);
  block(steel, [.041, .032, 1.071], [2.374, 1.281, 0]);
  block(graphite, [.155, .21, 1.96], [2.31, .822, 0]);
  block(steel, [.09, .085, 1.88], [2.405, .85, 0]);
  block(rubber, [.08, .09, .70], [2.407, .823, 0]);
  for (const s of [-1, 1]) {
    block(rubber, [.099, .196, .363], [2.30, 1.16, s * .713]);
    block("#d9f2f4", [.035, .135, .285], [2.36, 1.174, s * .711]);
    block("#a0c4d2", [.018, .036, .236], [2.384, 1.165, s * .711]);
    block(amber, [.035, .052, .114], [2.364, 1.064, s * .790]);
    block("#e28538", [.056, .105, .115], [2.44, .792, s * .60]);
  }
  for (const z of [-.49, -.25, 0, .25, .49]) {
    block(graphite, [.114, .055, .10], [.30, 2.067, z]);
    block(amber, [.072, .034, .068], [.327, 2.103, z]);
  }

  // Merge fixed details by finish; wheel pivots remain independently animated.
  for (const [hex, { pos, norm }] of tint) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
    const mesh = new THREE.Mesh(g, createPixelMaterial(hex));
    mesh.castShadow = mesh.receiveShadow = true;
    body.add(mesh);
  }
  carWheels(body, ctx.wheels, ctx.textures, {
    frontX: FRONT, rearX: REAR, z: TRACK_HALF, r: TYRE_RADIUS, width: .30, rearWidth: .35, rim: "#a6b4ba",
  });
}
