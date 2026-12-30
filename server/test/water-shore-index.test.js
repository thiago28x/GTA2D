import assert from "node:assert/strict";
import { test } from "node:test";
import { buildShoreIndex } from "../../game3d/water-shore-index.js";
import { SATURATED_SHORE_DISTANCE } from "../../game3d/water-shore-bounds.js";

const limit = SATURATED_SHORE_DISTANCE ** 2;
const circle = (x, z, r, count) => Array.from({ length: count }, (_, i) => {
  const a = 2 * Math.PI * i / count;
  return [x + r * Math.cos(a), z + r * Math.sin(a)];
});
function pack(rings) {
  return Float32Array.from(rings.flatMap(ring => ring.flatMap(([x, z], i) => [
    ...ring[(i + ring.length - 1) % ring.length], x, z,
  ])));
}

function sample(edges, x, z, index) {
  let nearest = limit, inside = false;
  let begin = 0, count = edges.length / 4;
  if (index) {
    const i = Math.floor((x - index.origin[0]) / index.cellSize);
    const j = Math.floor((z - index.origin[1]) / index.cellSize);
    if (i >= 0 && j >= 0 && i < index.size[0] && j < index.size[1]) {
      const offset = (j * index.size[0] + i) * 4;
      [begin, count, inside] = index.data.subarray(offset, offset + 3);
    } else {
      index = null;
    }
  }
  for (let i = 0; i < count; i++) {
    const item = index ? index.data[begin + i] : i * 4 + 3;
    const a = (item >> 2) * 4;
    const ax = edges[a], az = edges[a + 1], bx = edges[a + 2], bz = edges[a + 3];
    const dx = bx - ax, dz = bz - az;
    if (item & 1) {
      const lenSq = dx * dx + dz * dz;
      const t = lenSq > 1e-8 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
      nearest = Math.min(nearest, (x - (ax + t * dx)) ** 2 + (z - (az + t * dz)) ** 2);
    }
    if ((item & 2) && (az > z) !== (bz > z) && x < ax + (z - az) * dx / dz) inside = !inside;
  }
  return [Boolean(inside), inside ? 0 : nearest];
}

test("Indexed shoreline matches the full ray parity and visible distance for holes, islands and cell seams", () => {
  const edges = pack([circle(-25, 12, 164, 220), circle(-39, 32, 57, 96),
    circle(244, -27, 42, 60), circle(5, 23, 6, 20),
    [[170, 0], [174, 0], [174, 0], [174, 4], [170, 4]]]);
  const index = buildShoreIndex(edges, edges.length / 4);
  assert.ok(index);
  assert.ok(index.data.byteLength <= 1024 * 1024);
  assert.ok(index.maxCandidates < edges.length / 4);

  const check = (x, z) => assert.deepEqual(sample(edges, x, z, index), sample(edges, x, z, null),
    `discrepancy at ${x}, ${z}`);
  for (let z = -304; z <= 324; z += 3.5) for (let x = -311; x <= 401; x += 3.5) check(x, z);
  for (let i = 0; i < edges.length; i += 4) {
    check(edges[i], edges[i + 1]);
    check(edges[i] - .00001, edges[i + 1] - .00001);
    check(edges[i] + .00001, edges[i + 1] + .00001);
  }
  for (let i = 0; i < index.size[0]; i++) for (let j = 0; j < index.size[1]; j++) {
    const x = index.origin[0] + i * index.cellSize, z = index.origin[1] + j * index.cellSize;
    check(x, z);
    check(x - .00001, z - .00001);
    check(x + .00001, z + .00001);
  }
});

test("Invalid, tiny and excess-area inputs retain the full scan", () => {
  const edges = pack([circle(0, 0, 2000, 60)]);
  assert.equal(buildShoreIndex(edges, edges.length / 4), null);
  const valid = pack([circle(0, 0, 200, 60)]);
  assert.equal(buildShoreIndex(valid, valid.length), null);
  assert.equal(buildShoreIndex(valid, 4), null);
  valid[15] = NaN;
  assert.equal(buildShoreIndex(valid, valid.length / 4), null);
});
