import * as THREE from "three";

const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const rushColors = ["#56642c", "#75813b", "#867b36", "#545a2e", "#a19457"].map(hex => new THREE.Color(hex));
const padColors = ["#617b32", "#829143", "#4e6d3e", "#899651", "#556d36"].map(hex => new THREE.Color(hex));
const bloom = new THREE.Color("#e1c997");
const rust = new THREE.Color("#756135");
const padVein = new THREE.Color("#a8a563");

function seeded(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function builder() {
  return {
    positions: [], colors: [], indices: [],
    point(x, y, z, color, shade = 1) {
      const index = this.positions.length / 3;
      this.positions.push(x, y, z);
      this.colors.push(color.r * shade, color.g * shade, color.b * shade);
      return index;
    },
    tri(a, b, c) { this.indices.push(a, b, c); },
    mesh() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
      geometry.setIndex(this.indices);
      geometry.computeVertexNormals();
      return new THREE.Mesh(geometry, material);
    },
  };
}

// Water-origin sculpt: taller, closely growing shoots at the tide line.
// Folded blades turn, overlap the bank silhouette and give an organic edge
// without additional terrain or shadow geometry. Local X follows the bank.
export function createEmergentRushes(seed = 1) {
  const rand = seeded(seed), geo = builder(), count = 11 + Math.floor(rand() * 6);
  const flowering = seed % 4 === 1;
  for (let i = 0; i < count; i++) {
    const x = (rand() - .5) * 1.65, z = (rand() - .5) * .61;
    const angle = rand() * Math.PI * 2;
    const dx = Math.sin(angle), dz = Math.cos(angle);
    const height = (.64 + rand() * 1.09) * (flowering ? 1 - .45 * Math.abs(x) : 1);
    const spread = .11 + rand() * .56;
    const width = .037 + rand() * .048;
    const color = rushColors[Math.floor(rand() * rushColors.length)];
    const point = (forward, cross, y, shade) =>
      geo.point(x + dx * forward + dz * cross, y, z + dz * forward - dx * cross, color, shade);
    const a = point(0, 0, .01, .62);
    const b = point(spread * .28, -width, height * .64, .91);
    const c = point(spread * .18, 0, height * .72, 1.08);
    const d = point(spread * .32, width, height * .64, .80);
    const t = point(spread, width * .25, height, 1.11);
    geo.tri(a,b,c); geo.tri(a,c,d); geo.tri(b,t,c); geo.tri(c,t,d);
    if (i % 5 === 0) {
      const sx = x + dx * spread, sz = z + dz * spread;
      if (flowering) {
        // Fan of pale florets meeting at the blade tip, in the same batch.
        for (let j = 0; j < 5; j++) {
          const a = j * Math.PI * .4, px = Math.cos(a), pz = Math.sin(a);
          const y = height + .14 + .04 * (j % 2);
          geo.tri(t, geo.point(sx + .12*px, y, sz + .12*pz, bloom),
            geo.point(sx - .05*pz, height + .1, sz + .05*px, bloom, .79));
        }
        continue;
      }
      const l = geo.point(sx - .039, height * .88, sz, rust);
      const r = geo.point(sx + .039, height * .89, sz, rust, .88);
      const cap = geo.point(sx + .016, height + .13, sz + .018, rust, 1.16);
      geo.tri(l,r,cap);
    }
  }
  return geo.mesh();
}

// A handful of folded, notched leaves with broken-up silhouettes, not a
// recurring circular water decal. All vertices clear the existing ocean plane.
export function createMarshDriftPads(seed = 1) {
  const rand = seeded(seed), geo = builder(), count = 7 + Math.floor(rand() * 7);
  for (let i = 0; i < count; i++) {
    const phase = i * 2.399963 + rand() * 1.1;
    const drift = .13 + .85 * Math.sqrt(rand());
    const x = Math.cos(phase) * drift, z = Math.sin(phase) * drift * .63;
    const size = .098 + rand() * .23;
    const y = .018 + rand() * .021;
    const color = padColors[Math.floor(rand() * padColors.length)];
    const turn = rand() * Math.PI * 2, sweep = Math.PI * (1.62 + rand() * .19);
    const center = geo.point(x, y + .008, z, color, .87);
    let prev;
    for (let k = 0; k <= 6; k++) {
      const angle = turn + sweep * k / 6;
      const radius = size * (.78 + .21 * rand());
      const vertex = geo.point(x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius * .85, color, .9 + rand() * .24);
      if (k) geo.tri(center, vertex, prev);
      prev = vertex;
    }
    if (i % 4 === 0) {
      geo.tri(geo.point(x - .018, y + .014, z, padVein, .89),
        geo.point(x + .018, y + .014, z, padVein),
        geo.point(x + Math.cos(turn + Math.PI) * size * .68, y + .013,
          z + Math.sin(turn + Math.PI) * size * .60, padVein, .82));
    }
  }
  return geo.mesh();
}

// Gameplay only: combine static placements into short, independently
// frustum- and distance-cullable cells. In the editor each clump stays an
// ordinary movable, selectable object. No new textures, draws per leaf or
// shadow pass, transparent blend, water layers, physics, or animation ticks.
export function batchMarshWaterPlants(plants, cellSize = 12) {
  const batches = new Map(), point = new THREE.Vector3();
  for (const plant of plants) {
    const ix = Math.floor(plant.position.x / cellSize), iz = Math.floor(plant.position.z / cellSize);
    const key = ix + ":" + iz;
    if (!batches.has(key)) batches.set(key, {
      x: (ix + .5) * cellSize, z: (iz + .5) * cellSize, geometry: builder(),
    });
    const { x, z, geometry } = batches.get(key);
    const { position, color } = plant.geometry.attributes;
    const n = geometry.positions.length / 3;
    plant.updateMatrix();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(plant.matrix);
      geometry.positions.push(point.x - x, point.y, point.z - z);
      geometry.colors.push(color.getX(i), color.getY(i), color.getZ(i));
    }
    for (const index of plant.geometry.index.array) geometry.indices.push(n + index);
    plant.geometry.dispose();
  }
  return [...batches.values()].map(({ x, z, geometry }) => {
    const plant = geometry.mesh();
    plant.position.set(x, 0, z);
    plant.name = "Marsh water vegetation batch";
    return { obj: plant, x, z, tier: "prop" };
  });
}
