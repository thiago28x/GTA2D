import { addWaterContacts, waterContactGeometry } from "../buildings3d/water-contact.js";
import * as THREE from "three";
import { createGlowMaterial } from "../buildings3d/props.js";
import { createSeagrapeBaitCrates } from "../buildings3d/street-props.js";
import { createPixelMaterial } from "../buildings3d/textures.js";
import { getPierDefs, hasTerrainGrade, landHeight, PIER_DECK_Y as DECK_Y } from "../shared/island-math.js";
const PILING_TOP = .09;
const PILING_BOTTOM = -6;
const PLANKS = ["#a77955", "#966d50", "#b2835b", "#8d694a", "#a88362", "#9b7557"];
const GLASS_HEIGHT = .58;
const meshCache = new Map();
let timberMat, lanternMat;

function lampAnchors(length, width) {
  const anchors = [[width * .435, -length * .35], [-width * .435, length * .33]];
  if (length > 12) anchors.splice(1, 0, [width * .435, 0]);
  return anchors;
}

/** Relocate two shared real-light slots instead of creating lights for every pier. */
export function getPierLampSpots(map) {
  if (!map) return [];
  return getPierDefs(map).flatMap((p) => {
    const c = Math.cos(p.rotY), s = Math.sin(p.rotY);
    const entry = map.objects?.find?.(obj => obj.id === p.id);
    const scale = Number(entry?.scale) > 0 ? Number(entry.scale) : 1;
    const lift = Number(entry?.pos?.[1]) || 0;
    const terrainY = entry && hasTerrainGrade(map)
      ? landHeight(p.x, p.zCenter, map) : 0;
    const y = terrainY + lift + GLASS_HEIGHT * scale;
    return lampAnchors(p.length / scale, p.width / scale).map(([x, z], i) => ({
      id: `pier-light:${p.id}:${i}`, x: p.x + (x * c + z * s) * scale, y,
      z: p.zCenter + (-x * s + z * c) * scale, color: "#ffce8d", range: 4.3, intensity: 5.6,
    }));
  });
}

// Merge deck, structure and hardware by material; individually shaped
// boards don't add individual draw calls or per-pier material instances.
function makeBoxes(boxes) {
  const vertices = [], normals = [], colors = [];
  const color = new THREE.Color();
  for (const [w, h, d, x, y, z, tint] of boxes) {
    const box = new THREE.BoxGeometry(w, h, d);
    const pos = box.getAttribute("position"), normal = box.getAttribute("normal");
    color.set(tint);
    for (const idx of box.index.array) {
      vertices.push(pos.getX(idx) + x, pos.getY(idx) + y, pos.getZ(idx) + z);
      normals.push(normal.getX(idx), normal.getY(idx), normal.getZ(idx));
      colors.push(color.r, color.g, color.b);
    }
    box.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

function getGeometry(length, width) {
  const key = `${length}:${width}`;
  if (meshCache.has(key)) return meshCache.get(key);
  const frame = "#5b4433", wood = "#795b44", cap = "#403e37", algae = "#4d5643";
  // Fit the planks between the edge beams so each deck surface has one face.
  const beamWidth = .105;
  const innerWidth = width - 2 * beamWidth;
  const boxes = [[innerWidth, .12, length, 0, DECK_Y - .128, 0, wood]];
  const glass = [];
  const supports = [];
  const boardCount = Math.ceil(length / .42);
  const pitch = length / boardCount;
  for (let i = 0; i < boardCount; i++) {
    const z = (i + .5) * pitch - length * .5;
    boxes.push([innerWidth, .068, pitch - .018, 0, DECK_Y - .034, z, PLANKS[(i * 13 + (i >> 2)) % PLANKS.length]]);
  }
  for (const side of [-1, 1]) {
    boxes.push([beamWidth, .24, length, side * (width - beamWidth) / 2, DECK_Y - .12, 0, wood]);
    const pairs = Math.max(3, Math.ceil(length / 3.4));
    for (let i = 0; i < pairs; i++) {
      const z = -length * .5 + .61 + (length - 1.22) * i / (pairs - 1);
      const x = side * (width * .5 - .14);
      supports.push({ x, z, width: .245, depth: .23, top: PILING_TOP, bottom: PILING_BOTTOM });
      boxes.push([.245, PILING_TOP - PILING_BOTTOM, .23, x, (PILING_TOP + PILING_BOTTOM) / 2, z, frame]);
      boxes.push([.256, .20, .241, x, -.61, z, algae]);
      boxes.push([.26, .056, .25, x, .118, z, wood]);
      if (side === 1) boxes.push([width - .09, .18, .25, 0, -.294, z, frame]);
    }
    for (const end of [-.28, .405]) {
      const x = side * (width * .5 - .17), z = length * end;
      boxes.push([.12, .07, .26, x, DECK_Y + .031, z, cap]);
      boxes.push([.09, .048, .1, x, DECK_Y + .084, z, "#938777"]);
    }
  }
  for (const [x, z] of lampAnchors(length, width)) {
    boxes.push([.19, .56, .18, x, .21, z, frame]);
    boxes.push([.16, .14, .15, x, .565, z, cap]);
    boxes.push([.225, .045, .205, x, .653, z, cap]);
    glass.push([.166, .058, .154, x, GLASS_HEIGHT, z, "#fff1d7"]);
  }

  const ripples = waterContactGeometry(supports);
  const geometry = { timber: makeBoxes(boxes), glass: makeBoxes(glass), ripples };
  if (meshCache.size < 48) meshCache.set(key, geometry);
  return geometry;
}

/** Wooden pier: local -Z is shoreward; keep the middle and fishing ends open. */
export function createPierObject(length = 11.5, width = 2.6) {
  timberMat ??= createPixelMaterial("#ffffff", { vertexColors: true });
  lanternMat ??= createGlowMaterial("#aa8052", { emissive: "#ffc181", intensity: .82 });
  const geometry = getGeometry(length, width);
  const pier = new THREE.Group();
  pier.userData.isPier = true;
  pier.userData.pierLength = length;
  pier.userData.pierWidth = width;

  const timber = new THREE.Mesh(geometry.timber, timberMat);
  timber.castShadow = timber.receiveShadow = true;
  pier.add(timber, new THREE.Mesh(geometry.glass, lanternMat));
  addWaterContacts(pier, geometry.ripples);
  const bait = createSeagrapeBaitCrates();
  bait.rotation.y = Math.PI * .5;
  bait.scale.setScalar(Math.min(.65, width * .24));
  bait.position.set(-width * .337, DECK_Y, -length * .025);
  pier.add(bait);
  return pier;
}
