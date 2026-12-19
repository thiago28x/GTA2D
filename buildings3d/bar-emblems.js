import * as THREE from "three";
import { createPixelMaterial } from "./textures.js";

// Small cutouts painted on the pixel grid, with transparent negative space.
function makeEmblem(rows, palette, width) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(...rows.map(row => row.length));
  canvas.height = rows.length;
  const ctx = canvas.getContext("2d");
  rows.forEach((row, y) => [...row].forEach((key, x) => {
    if (key === ".") return;
    ctx.fillStyle = palette[key];
    ctx.fillRect(x, y, 1, 1);
  }));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = map.magFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  const mat = createPixelMaterial(map, {
    side: THREE.DoubleSide, alphaTest: .5, emissiveMap: map,
    emissive: "#fff1da", emissiveIntensity: .48,
  });
  // Both the normal and shadow passes need a cutout even when the
  // renderer overrides the material and ignores the texture alpha.
  const geometry = new THREE.PlaneGeometry(width, width * canvas.height / canvas.width,
    canvas.width, canvas.height);
  const indices = [];
  rows.forEach((row, y) => [...row].forEach((key, x) => {
    if (key === ".") return;
    const a = y * (canvas.width + 1) + x;
    const b = a + canvas.width + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }));
  geometry.setIndex(indices);
  return new THREE.Mesh(geometry, mat);
}

export function parrot() {
  return makeEmblem([
    ".......#####....",
    ".....##rrrrr#...",
    "....#rrrwwwrr#..",
    "....#rrww#ww###.",
    "....#rrwwww#yyy#",
    "....#srrww#yyyo#",
    "...#rrsrrr##oo#.",
    "..#gggrrrrs###..",
    "..#ggggrrrs#....",
    ".#tggggrrrs#....",
    ".#btttgrrs#.....",
    "#bbttbyss#......",
    "#bbb#s###.......",
    ".#b#s#oyo#......",
    ".##s######......",
    ".#s#............",
    ".##.............",
  ], { "#":"#281b36", r:"#ff5044", s:"#be2447", w:"#fff6c9", y:"#ffcf32",
    o:"#f28a27", g:"#43cc7d", t:"#009c9b", b:"#2259ae" }, 2.25);
}

export function anchorBadge() {
  return makeEmblem([
    ".....ppp.....",
    "....p...p....",
    "....p...p....",
    ".....ppp.....",
    "......c......",
    "...ccccccc...",
    "......c......",
    "......c......",
    ".c....c....c.",
    "ccc...c...ccc",
    ".cc...c...cc.",
    "..cc..c..cc..",
    "...ccccccc...",
    ".....ccc.....",
    "......c......",
  ], { c:"#5cf4ff", p:"#ff5889" }, 1.3);
}
