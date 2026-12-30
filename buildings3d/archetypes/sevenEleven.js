import * as THREE from "three";
import { createWorldBox } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createGlowMaterial } from "../props.js";
import { PIXEL_FONT_5X7 } from "../sign-glyphs.js";

// Keep small print and stock on backlit panels, with physical frames and shelves
// for depth. Using the same art for emission preserves the labels after dark.
function panel(textures, width, height, intensity, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function word(text, x, y, scale, color) {
    for (const ch of text) {
      PIXEL_FONT_5X7[ch]?.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] === "1") rect(x + i * scale, y + j * scale, scale, scale, color);
        }
      });
      x += 6 * scale;
    }
  }
  paint(rect, word, ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  textures.push(map);
  const mat = createGlowMaterial("#ffffff", { map, emissiveMap: map, intensity });
  mat.userData.nightGlow.dayBase = 0.24;
  return mat;
}

const drinks = [
  ["茶", "#65bb48", "#195047"],
  ["桃", "#ff95ac", "#af2556"],
  ["水", "#93eafa", "#2063bc"],
  ["柚", "#ffc72c", "#e75c17"],
  ["珈", "#673935", "#ffc576"],
  ["梅", "#cb2547", "#ffded8"],
  ["乳", "#fff4db", "#3473c8"],
  ["泡", "#157bc8", "#85fffd"],
];

function drinkDisplay(textures, cold) {
  return panel(textures, 192, 216, 1.32, (rect, word, ctx) => {
    const accent = cold ? "#006cb7" : "#d53035";
    rect(0, 0, 192, 216, "#d7f6ff");
    rect(0, 0, 192, 24, accent);
    word(cold ? "RAMUNE" : "KISSA", 8, 5, 2, "#fffdf6");
    ctx.font = "bold 14px sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(cold ? "つめたい" : "あたたかい", 114, 17);
    const shelves = cold
      ? [
          [2, 7, 6, 1, 3, 7, 2, 0],
          [5, 1, 1, 6, 7, 7, 0, 3],
          [2, 2, 3, 0, 0, 1, 6, 7],
        ]
      : [
          [4, 4, 6, 0, 3, 3, 5, 4],
          [0, 0, 3, 1, 6, 4, 4, 5],
          [4, 6, 6, 0, 5, 3, 0, 4],
        ];
    shelves.forEach((row, j) => {
      const y = 24 + j * 64;
      rect(0, y, 192, 4, "#ffffff");
      rect(0, y + 39, 192, 7, "#a9c6d7");
      rect(0, y + 46, 192, 18, "#27405a");
      row.forEach((id, i) => {
        const [label, body, ink] = drinks[id];
        const x = i * 24 + 3;
        const bottle = [0, 1, 2, 7].includes(id);
        const top = y + (bottle ? 13 : 16);
        if (bottle) {
          rect(x + 5, y + 5, 8, 5, ink);
          rect(x + 3, y + 10, 12, 4, body);
        } else rect(x + 1, top - 2, 16, 2, "#829db3");
        rect(x, top, 18, y + 43 - top, body);
        rect(x, top + 3, 18, 4, ink);
        rect(x + 2, y + 38, 14, 3, ink);
        ctx.fillStyle = ink;
        ctx.fillText(label, x + 2, y + 36);
        rect(x + 1, top, 2, y + 42 - top, "#ffffff77");
        rect(x + 15, top, 3, y + 43 - top, "#14244145");
        word(id % 2 ? "120" : "150", x, y + 47, 1, "#ffffff");
        rect(x + 1, y + 56, 16, 5, cold ? "#34eaff" : "#ff7446");
        rect(x + 4, y + 56, 10, 2, "#fffde9");
      });
    });
  });
}

function shopWindows(textures) {
  return panel(textures, 384, 108, 0.72, (rect, word) => {
    rect(0, 0, 384, 108, "#405363");
    for (let i = 0; i < 8; i++) {
      rect(48 * i + 3, 4, 42, 3, "#fffbe4");
      rect(48 * i + 8, 11, 32, 2, "#b1cad0");
      rect(48 * i + 12, 17, 24, 1, "#829fa6");
    }
    rect(0, 21, 384, 10, "#e5944d");
    rect(0, 31, 384, 2, "#fff5b5");
    rect(0, 82, 384, 26, "#92b6bb");
    for (let i = 0; i < 6; i++) {
      const x = 3 + i * 66;
      rect(x, 35, 48, 53, "#243d49");
      for (let j = 0; j < 4; j++) {
        const y = 46 + j * 12;
        rect(x + 2, y, 44, 2, "#ffe5ad");
        for (let k = 0; k < 11; k++) {
          const h = 5 + ((i + j + k) % 4);
          rect(x + 3 + 4 * k, y - h, 3, h, drinks[(i + j * 3 + (k >> 1)) % 8][1]);
        }
      }
    }
    // A clear aisle through the sliding doors, with tile lines in perspective.
    rect(139, 33, 106, 49, "#495e6b");
    rect(164, 38, 56, 28, "#254554");
    for (let i = 0; i < 42; i++) {
      const half = 22 + i;
      rect(192 - half, 66 + i, half * 2, 1, i === 5 || i === 16 || i === 33 ? "#88a1a4" : "#c6d7ce");
      for (const side of [-1, 1]) rect(192 + side * (half >> 1), 66 + i, 1, 1, "#91acad");
    }
    for (const x of [142, 223]) {
      rect(x, 40, 19, 35, "#233745");
      for (let j = 0; j < 3; j++) {
        rect(x + 1, 49 + j * 10, 17, 2, "#ffdf97");
        rect(x + 3, 43 + j * 10, 6, 6, drinks[j + 1][1]);
        rect(x + 10, 44 + j * 10, 5, 5, drinks[j + 3][1]);
      }
    }
    rect(0, 0, 384, 108, "#22758255");
    for (let i = 0; i < 108; i++) {
      for (const x of [48, 158, 278, 362]) {
        rect(x - (i >> 1), i, 13, 1, "#cfffff23");
        rect(x + 17 - (i >> 1), i, 3, 1, "#cfffff23");
      }
    }
    rect(149, 15, 32, 14, "#053745");
    word("OPEN", 153, 18, 1, "#6affbc");
    rect(203, 15, 32, 14, "#053745");
    word("24H", 210, 18, 1, "#ffdc76");
  });
}

export function dressSevenEleven(root, textures, pal, w, d, wallH, base) {
  const f = d / 2,
    top = base + wallH;
  const steel = createPixelMaterial(pal.door),
    trim = createPixelMaterial(pal.roofTrim);
  const dark = createPixelMaterial("#213245"),
    ivory = createPixelMaterial("#edece2");
  const green = createGlowMaterial(pal.awning, { intensity: 0.68 });
  const lamp = createGlowMaterial("#fffae7", { intensity: 1.35 });
  const orange = createGlowMaterial("#ff8027", { intensity: 0.85 });
  const red = createGlowMaterial("#d92735", { intensity: 0.78 });
  function box(width, height, depth, x, y, z, material) {
    const mesh = createWorldBox(width, height, depth, material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }
  function face(width, height, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }

  // Wrap the canopy stripes around both ends and tuck lights into the soffit.
  const cy = top - 0.1;
  box(w + 0.6, 0.96, 1.45, 0, cy, f + 0.645, trim);
  for (const [offset, h, mat] of [
    [0.32, 0.18, green],
    [0.1, 0.24, lamp],
    [-0.12, 0.2, orange],
    [-0.32, 0.2, red],
  ]) {
    box(w + 0.64, h, 1.47, 0, cy + offset, f + 0.66, mat);
  }
  box(w + 0.68, 0.075, 1.51, 0, cy + 0.46, f + 0.655, steel);
  for (const x of [-0.36, -0.18, 0.18, 0.36]) box(0.045, 0.94, 0.07, w * x, cy, f + 1.395, ivory);
  for (const x of [-0.32, 0, 0.32]) box(w * 0.25, 0.05, 0.16, w * x, cy - 0.49, f + 0.92, lamp);

  box(3.04, 1.33, 0.36, 0, cy + 0.25, f + 1.32, dark);
  box(2.94, 1.23, 0.09, 0, cy + 0.25, f + 1.51, green);
  face(
    2.82,
    1.11,
    0,
    cy + 0.25,
    f + 1.56,
    panel(textures, 152, 56, 1, (rect, word) => {
      rect(0, 0, 152, 56, pal.signBg);
      word("7", 6, 7, 6, "#e33224");
      rect(6, 7, 30, 6, "#ff8818");
      word("ELEVEN", 39, 18, 3, pal.signText);
    }),
  );

  const wh = wallH * 0.72,
    wy = base + wh / 2,
    span = w * 0.92;
  box(span, wh, 0.08, 0, wy, f + 0.035, dark);
  face(span, wh, 0, wy, f + 0.08, shopWindows(textures));
  for (const x of [-0.46, -0.31, -0.16, 0, 0.16, 0.31, 0.46]) box(0.072, wh, 0.1, w * x, wy, f + 0.11, steel);
  for (const y of [base + 0.07, base + wh]) box(span + 0.1, 0.14, 0.16, 0, y, f + 0.09, steel);
  for (const side of [-1, 1]) {
    box(span / 2 - 0.08, 0.1, 0.025, (side * span) / 4, base + 1.13, f + 0.105, green);
    box(span / 2 - 0.08, 0.035, 0.025, (side * span) / 4, base + 1.05, f + 0.105, orange);
    box(0.045, 0.52, 0.095, side * 0.12, base + 1.13, f + 0.16, ivory);
    for (const y of [0.91, 1.35]) box(0.045, 0.045, 0.08, side * 0.12, base + y, f + 0.115, steel);
    box(0.52, 0.36, 0.09, side * w * 0.42, base + wh + 0.18, f + 0.06, trim);
    for (let j = 0; j < 3; j++)
      box(0.44, 0.03, 0.08, side * w * 0.42, base + wh + 0.09 + j * 0.09, f + 0.12, steel);
  }

  // Recessed product bays, illuminated shelf edges, payment units and pickup flaps.
  for (const cold of [false, true]) {
    const x = w * 0.33 + (cold ? 0.505 : -0.505),
      z = f + 0.79;
    const enamel = createGlowMaterial(cold ? "#147dcc" : "#e53732", { intensity: 0.48 });
    const led = createGlowMaterial(cold ? "#80faff" : "#ffbd64");
    box(0.87, 0.14, 0.54, x, base + 0.05, f + 0.47, dark);
    box(0.96, 1.77, 0.61, x, base + 0.995, f + 0.48, enamel);
    box(0.91, 1.04, 0.04, x, base + 1.32, z, dark);
    face(0.84, 0.945, x, base + 1.32, z + 0.025, drinkDisplay(textures, cold));
    for (const side of [-1, 1]) box(0.022, 0.96, 0.045, x + side * 0.43, base + 1.32, z + 0.04, lamp);
    for (let j = 0; j < 3; j++) box(0.85, 0.012, 0.038, x, base + 0.845 + j * 0.28, z + 0.04, led);
    box(0.97, 0.055, 0.66, x, base + 1.89, f + 0.49, ivory);
    box(0.26, 0.35, 0.065, x + 0.29, base + 0.59, z + 0.015, dark);
    box(0.18, 0.065, 0.02, x + 0.29, base + 0.69, z + 0.055, led);
    box(0.14, 0.028, 0.035, x + 0.29, base + 0.6, z + 0.055, steel);
    box(0.075, 0.075, 0.04, x + 0.24, base + 0.5, z + 0.055, orange);
    box(0.055, 0.075, 0.035, x + 0.35, base + 0.5, z + 0.055, trim);
    box(0.58, 0.23, 0.06, x - 0.105, base + 0.32, z + 0.015, dark);
    box(0.5, 0.118, 0.045, x - 0.105, base + 0.35, z + 0.048, trim);
    box(0.52, 0.022, 0.04, x - 0.105, base + 0.417, z + 0.06, led);
    for (let j = 0; j < 3; j++) box(0.17, 0.018, 0.02, x + 0.33, base + 0.21 + j * 0.045, z, trim);
    const ad = panel(textures, 64, 32, 1.05, (rect, word) => {
      rect(0, 0, 64, 32, cold ? "#07418f" : "#8f2327");
      rect(0, 0, 64, 2, "#fff5d0");
      rect(0, 30, 64, 2, "#fff5d0");
      word(cold ? "SODA" : "HOT", cold ? 9 : 15, 9, 2, cold ? "#86ffff" : "#ffdf80");
    });
    face(0.5, 0.25, x - 0.145, base + 0.615, z + 0.006, ad);
  }

  // Additive spill on the existing sidewalk. Black diffuse keeps it off by day.
  const wash = panel(textures, 256, 32, 0.54, (rect, word, ctx) => {
    rect(0, 0, 256, 32, "#000000");
    ctx.globalCompositeOperation = "lighter";
    for (const [x, y, r, color] of [
      [48, 5, 37, "#ffbd79"],
      [128, 2, 50, "#ffedd0"],
      [193, 15, 21, "#ff6650"],
      [218, 15, 21, "#62cfff"],
    ]) {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, "#000000");
      rect(0, 0, 256, 32, gradient);
    }
  });
  wash.color.setHex(0);
  wash.userData.nightGlow.dayBase = 0;
  wash.transparent = true;
  wash.depthWrite = false;
  wash.blending = THREE.AdditiveBlending;
  face(w, 0.98, 0, 0.144, f + 0.65, wash).rotation.x = -Math.PI / 2;

  // Paired crates of citrus and apples on a slatted market stand.
  const rackX = -w * 0.34;
  const wood = createPixelMaterial("#cb7940"),
    fruit = [createPixelMaterial("#ffad24"), createPixelMaterial("#dc463a")];
  for (const side of [-1, 1]) box(0.075, 1.16, 0.48, rackX + side * 0.71, base + 0.56, f + 0.45, trim);
  for (let j = 0; j < 3; j++) {
    const y = base + 0.18 + j * 0.36;
    box(1.42, 0.08, 0.56, rackX, y, f + 0.47, dark);
    box(1.42, 0.13, 0.065, rackX, y + 0.1, f + 0.74, wood);
    for (let k = 0; k < 8; k++) {
      const apple = new THREE.Mesh(new THREE.IcosahedronGeometry(0.105, 0), fruit[(j + (k >> 2)) % 2]);
      apple.position.set(rackX + (k - 3.5) * 0.17, y + 0.16 + (k % 2) * 0.03, f + 0.56);
      root.add(apple);
    }
    for (const side of [-1, 1]) box(0.2, 0.085, 0.03, rackX + side * 0.34, y + 0.1, f + 0.79, ivory);
  }
  box(1.54, 0.34, 0.13, rackX, base + 1.3, f + 0.28, green);
  face(
    1.45,
    0.285,
    rackX,
    base + 1.3,
    f + 0.35,
    panel(textures, 80, 15, 0.8, (rect, word) => {
      rect(0, 0, 80, 15, "#075442");
      word("FRESH FRUIT", 8, 4, 1, "#fff3a2");
    }),
  );

  // Roof details visible from the driving camera.
  const roof = top + 0.22;
  for (const side of [-1, 1]) {
    box(0.13, 0.16, d + 0.15, (side * w) / 2, roof + 0.065, 0, steel);
    box(w, 0.16, 0.13, 0, roof + 0.065, (side * d) / 2, steel);
    box(0.1, 0.38, d, (side * w) / 2, base + 0.19, 0, trim);
    for (const z of [-0.45, 0, 0.45]) box(0.1, wallH, 0.12, (side * w) / 2, base + wallH / 2, d * z, steel);
    // Service louvers and a recessed utility panel on the side elevations.
    const sx = (side * w) / 2;
    box(0.08, 0.84, 1.32, sx, top - 1.1, -d * 0.23, trim);
    for (let j = 0; j < 6; j++) box(0.12, 0.065, 1.23, sx, top - 1.42 + j * 0.125, -d * 0.23, steel);
    box(0.11, 1.2, 0.78, sx, base + 1.1, d * 0.24, steel);
    box(0.12, 0.1, 0.54, sx, base + 1.52, d * 0.24, dark);
    box(0.09, 1.6, 0.08, sx + side * 0.025, top - 0.8, d * 0.24, trim);
    const x = side * w * 0.28,
      z = -d * 0.16;
    box(1.4, 0.12, 1.22, x, roof + 0.06, z, trim);
    box(1.3, 0.52, 1.12, x, roof + 0.36, z, steel);
    for (let i = 0; i < 4; i++) box(1.08, 0.052, 0.035, x, roof + 0.21 + i * 0.095, z + 0.56, dark);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.055, 16), dark);
    fan.position.set(x, roof + 0.645, z);
    root.add(fan);
    for (let i = 0; i < 4; i++) box(0.86, 0.03, 0.075, x, roof + 0.68, z, trim).rotation.y = (i * Math.PI) / 4;
    box(0.19, 0.07, 0.19, x, roof + 0.72, z, steel);
    box(0.12, 0.11, 1.2, x, roof + 0.06, z - 1.13, ivory);
  }
  box(w * 0.56 + 0.12, 0.11, 0.14, 0, roof + 0.06, -d * 0.16 - 1.73, ivory);
}
