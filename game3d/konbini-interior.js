import * as THREE from "three";
import { GROCERY_LAYOUT, SHOP_COUNTER, STOCKROOM } from "../shared/interiors.js";
import { GROCERY_JUICE_MACHINE, GROCERY_PRODUCE_STAND } from "../shared/collection-venues.js";
import { groceryServiceFixtures } from "./grocery-interior.js";

const green = 0x00865b,
  orange = 0xff7926,
  red = 0xe43236,
  paper = 0xfff6df,
  ink = 0x203146;
const steel = 0xbacdd1,
  gold = 0xffc047,
  wood = 0xcd8751,
  nori = 0x163839,
  ice = 0xbaffff;
const flavors = [0xe53944, 0xffa52e, 0x76bd45, 0x2c92ce, 0xee8ba8, 0x774738];

// The shop floor uses the grocery collision plan. All inventory and small trim
// share its instanced detail batch. The partition owns its cutaway signage.
export function buildKonbini(group, rear, finish, box) {
  const part = finish.part.bind(finish);
  const solid = (...args) => group.add(box(...args));
  function sign(text, w, h, x, y, z, bg, fg = "#fff9e8", parent = group) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * 96);
    canvas.height = Math.round(h * 96);
    const c = canvas.getContext("2d"),
      W = canvas.width,
      H = canvas.height;
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    c.fillStyle = fg;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 " + Math.floor(Math.min(H * 0.77, W / (text.length + 0.4))) + "px sans-serif";
    c.fillText(text, W / 2, H * 0.54);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
    finish.maps.set("konbini/" + finish.maps.size, map);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  // Backlit fascia, rising sun and snow-capped Fuji above the register.
  const wall = STOCKROOM.partitionZ;
  const fascia = (...args) => rear.add(box(...args));
  fascia(5.02, 1.04, 0.19, ink, 0, 2.04, wall + 0.1);
  fascia(4.93, 0.96, 0.1, paper, 0, 2.04, wall + 0.2);
  sign("セブンイレブン", 3.18, 0.65, 0.65, 2.04, wall + 0.26, "#fff9e8", "#007654", rear);
  for (const [y, col] of [
    [2.45, orange],
    [2.38, green],
    [1.64, red],
  ])
    fascia(4.95, 0.063, 0.06, col, 0, y, wall + 0.25);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.23, 16), new THREE.MeshBasicMaterial({ color: red }));
  sun.position.set(-1.93, 2.09, wall + 0.265);
  rear.add(sun);
  for (let i = 0; i < 7; i++)
    fascia(1.24 - i * 0.16, 0.075, 0.045, i < 4 ? 0x226293 : 0xafe0ec, -1.66, 1.73 + i * 0.073, wall + 0.29);
  sign("関係者専用", 1.24, 0.25, STOCKROOM.doorX, 2.31, wall + 0.17, "#273346", "#ffdd6a", rear);
  sign("発注・検品", 1.32, 0.36, 2.18, 1.85, STOCKROOM.backZ + 0.16, "#f9ce46", "#362432");
  for (const side of [-1, 1]) {
    for (const [y, col] of [
      [2.44, orange],
      [2.34, green],
      [2.24, red],
    ])
      part(0.07, 0.082, 9, col, side * 5.97, y, 0);
    for (const z of [-1.48, 1.3, 3.48]) {
      part(0.18, 0.12, 1.65, steel, side * 5.92, 2.11, z);
      part(0.19, 0.065, 1.54, 0xfffcea, side * 5.9, 2.035, z);
    }
    const slogans = side < 0 ? ["焼きたてパン", "春の桜もち", "旬の果物"] : ["新発売", "宇治抹茶", "ひんやり氷"];
    slogans.forEach((text, i) => {
      const z = -1.48 + i * 2.48;
      sign(text, 1.63, 0.68, side * 5.94, 1.53, z, ["#bd2938", "#00745e", "#1b6295"][i]).rotation.y =
        (-side * Math.PI) / 2;
    });
  }

  const { z, depth, height: y, halfWidths } = SHOP_COUNTER;
  const width = halfWidths.grocery * 2;
  solid(width, y, depth, green, 0, y / 2, z);
  part(width + 0.08, 0.09, depth + 0.09, paper, 0, y - 0.045, z);
  for (let i = -14; i <= 14; i++) part(0.15, 0.49, 0.04, wood, i * 0.174, 0.36, z + depth / 2);
  for (const [h, col] of [
    [0.76, orange],
    [0.69, red],
    [0.09, ink],
  ])
    part(width, 0.06, 0.05, col, 0, h, z + depth / 2);
  sign("お会計", 1.12, 0.36, 0.88, 0.39, z + depth / 2 + 0.033, "#007353");
  // Queue markers are flush with the tile, clear of the exit ring.
  part(1.56, 0.01, 0.055, green, 0.48, 0.016, -1.43);
  sign("こちらにお並びください", 1.56, 0.32, 0.48, 0.02, -1.21, "#007459").rotation.x = -Math.PI / 2;
  for (const dx of [-0.13, 0.13]) {
    part(0.145, 0.012, 0.21, green, 0.48 + dx, 0.017, -0.79);
    part(0.13, 0.012, 0.088, green, 0.48 + dx, 0.017, -0.61);
  }
  // Touchscreen till, payment tray and a porcelain beckoning cat.
  part(0.5, 0.22, 0.4, ink, 0.63, y + 0.11, z);
  part(0.58, 0.34, 0.09, ink, 0.63, y + 0.36, z + 0.09);
  sign("いらっしゃいませ", 0.52, 0.26, 0.63, y + 0.36, z + 0.14, "#cbfff0", "#00634b");
  part(0.38, 0.05, 0.24, steel, 1.17, y + 0.025, z + 0.15);
  part(0.29, 0.025, 0.17, green, 1.17, y + 0.055, z + 0.15);
  part(0.26, 0.25, 0.21, paper, 0.04, y + 0.13, z);
  part(0.32, 0.22, 0.22, paper, 0.04, y + 0.35, z);
  for (const dx of [-0.1, 0.1]) {
    part(0.075, 0.085, 0.11, orange, 0.04 + dx, y + 0.49, z);
    part(0.035, 0.04, 0.02, ink, 0.04 + dx * 0.72, y + 0.37, z + 0.115);
  }
  part(0.09, 0.23, 0.09, paper, -0.155, y + 0.31, z);
  part(0.26, 0.04, 0.22, red, 0.04, y + 0.235, z);
  part(0.11, 0.12, 0.04, gold, 0.04, y + 0.145, z + 0.11);
  // Heated karaage case with two wire trays and a divided oden bath.
  const hot = -1.96;
  part(1.08, 0.85, 0.12, ink, hot, y + 0.425, z - 0.21);
  for (const dx of [-0.515, 0.515]) part(0.05, 0.85, 0.64, ink, hot + dx, y + 0.425, z + 0.06);
  part(1.08, 0.12, 0.66, ink, hot, y + 0.8, z + 0.06);
  part(1, 0.73, 0.08, 0x783329, hot, y + 0.43, z - 0.11);
  for (let row = 0; row < 2; row++) {
    const h = y + 0.11 + row * 0.32;
    part(1, 0.04, 0.46, steel, hot, h, z + 0.14);
    for (let i = -2; i <= 2; i++) {
      part(0.165, 0.113, 0.2, 0xe78b25, hot + i * 0.19, h + 0.075, z + 0.215);
      part(0.12, 0.055, 0.15, gold, hot + i * 0.19, h + 0.15, z + 0.215);
    }
  }
  group.add(finish.glass(box(1, 0.62, 0.03, 0xffcf79, hot, y + 0.39, z + 0.39)));
  sign("揚げたて", 1.05, 0.22, hot, y + 0.78, z + 0.409, "#d12522", "#ffed98");
  part(1.01, 0.18, 0.59, steel, -0.83, y + 0.09, z);
  part(0.95, 0.03, 0.53, 0xb55c25, -0.83, y + 0.18, z);
  for (let i = -1; i <= 1; i++) {
    for (const side of [-1, 1])
      part(
        0.21,
        0.065,
        0.19,
        i === 0 ? 0xffecb0 : side < 0 ? wood : paper,
        -0.83 + i * 0.31,
        y + 0.21,
        z + side * 0.13,
      );
    part(0.028, 0.07, 0.51, steel, -0.98 + i * 0.31, y + 0.21, z);
  }
  sign("おでん", 0.82, 0.17, -0.83, y + 0.09, z + 0.303, "#372d44");
  // Bean hoppers, illuminated coffee selector and twin dispensing heads.
  part(0.84, 0.77, 0.58, ink, 2.03, y + 0.39, z);
  for (const dx of [-0.19, 0.19]) {
    part(0.31, 0.16, 0.36, 0x653f32, 2.03 + dx, y + 0.85, z);
    part(0.14, 0.12, 0.12, steel, 2.03 + dx, y + 0.43, z + 0.3);
    part(0.18, 0.23, 0.18, paper, 2.03 + dx, y + 0.13, z + 0.28);
    part(0.19, 0.09, 0.19, green, 2.03 + dx, y + 0.12, z + 0.28);
  }
  part(0.86, 0.04, 0.22, steel, 2.03, y + 0.02, z + 0.29);
  sign("淹れたて珈琲", 0.8, 0.23, 2.03, y + 0.64, z + 0.3, "#543224", "#ffd491");

  // Chilled milk and tea, with glass doors and fluorescent shelf edges.
  for (const x of [-4.9, 4.9]) {
    solid(1.8, 2.18, 0.9, steel, x, 1.09, -3.4);
    part(1.7, 1.79, 0.052, ink, x, 1.03, -2.94);
    sign(x < 0 ? "牛乳・乳飲料" : "お茶・炭酸水", 1.74, 0.28, x, 2.04, -2.9, x < 0 ? "#1768a1" : "#08755d");
    for (let row = 0; row < 4; row++) {
      const h = 0.19 + row * 0.42;
      part(1.66, 0.036, 0.13, ice, x, h, -2.866);
      for (let i = 0; i < 8; i++) {
        const cx = x + (i - 3.5) * 0.203,
          col = flavors[(row + (i >> 1)) % 6];
        part(0.164, 0.27, 0.094, x < 0 ? paper : col, cx, h + 0.155, -2.853);
        part(x < 0 ? 0.135 : 0.085, 0.06, 0.078, col, cx, h + 0.32, -2.853);
        part(0.17, 0.1, 0.018, x < 0 ? col : paper, cx, h + 0.16, -2.797);
      }
    }
    group.add(finish.glass(box(1.7, 1.74, 0.03, 0x79efff, x, 1.03, -2.772)));
    part(0.04, 1.75, 0.04, ink, x, 1.03, -2.743);
    for (const s of [-1, 1]) part(0.036, 0.49, 0.05, steel, x + s * 0.088, 1.04, -2.72);
  }

  const { rackZ, rackDepth, bins } = GROCERY_LAYOUT;
  const aisles = [
    [-4.4, "菓子パン", wood, "#a34b26"],
    [-2.2, "おにぎり", green, "#007757"],
    [2.2, "お弁当", red, "#c32236"],
    [4.4, "カップ麺", gold, "#b33220"],
  ];
  aisles.forEach(([x, title, color, bg], aisle) => {
    const low = aisle === 1 || aisle === 2;
    const tiers = low ? 2 : 3,
      step = low ? 0.41 : 0.45;
    solid(1.08, 0.32, rackDepth, ink, x, 0.16, rackZ);
    for (const dx of [-0.5, 0.5])
      for (const end of [-1, 1]) {
        const height = 0.32 + (tiers - 1) * step;
        part(0.065, height, 0.067, steel, x + dx, height / 2, rackZ + end * (rackDepth / 2 - 0.04));
      }
    for (let tier = 0; tier < tiers; tier++) {
      const h = 0.32 + tier * step;
      part(1.09, 0.073, rackDepth, aisle === 1 ? steel : paper, x, h, rackZ);
      for (const side of [-1, 1]) {
        part(0.025, 0.066, rackDepth, color, x + side * 0.545, h, rackZ);
        for (let i = 0; i < 8; i++) {
          const cz = rackZ + ((i - 3.5) * rackDepth) / 8,
            cx = x + 0.262 * side;
          const flavor = flavors[(tier + (i >> 1) + (side > 0 ? 1 : 0)) % 6];
          part(0.028, 0.054, 0.17, paper, x + side * 0.55, h, cz);
          if (aisle === 0) {
            // Melonpan with a scored crust and pink-filled buns.
            part(0.41, 0.12, 0.37, wood, cx, h + 0.096, cz);
            part(0.345, 0.086, 0.315, i < 4 ? 0xffc761 : 0xffada8, cx, h + 0.19, cz);
            for (const dx of [-0.08, 0.08]) {
              part(0.027, 0.016, 0.31, paper, cx + dx, h + 0.236, cz);
              part(0.34, 0.016, 0.025, paper, cx, h + 0.236, cz + dx);
            }
          } else if (aisle === 1) {
            // Stepped rice triangles, nori wrap and filling sticker.
            for (let k = 0; k < 4; k++) part(0.39 - k * 0.085, 0.075, 0.22, paper, cx, h + 0.073 + k * 0.074, cz);
            part(0.16, 0.16, 0.232, nori, cx, h + 0.12, cz);
            part(0.091, 0.088, 0.015, flavor, cx, h + 0.228, cz + 0.114);
          } else if (aisle === 2) {
            // Lacquer bento with rice, umeboshi, salmon, tamago and greens.
            part(0.47, 0.092, 0.414, ink, cx, h + 0.084, cz);
            part(0.45, 0.02, 0.395, red, cx, h + 0.13, cz);
            part(0.195, 0.052, 0.34, paper, cx - 0.11, h + 0.166, cz);
            part(0.063, 0.028, 0.062, red, cx - 0.11, h + 0.2, cz);
            part(0.167, 0.062, 0.157, i % 3 ? 0xff8957 : wood, cx + 0.111, h + 0.17, cz - 0.09);
            part(0.077, 0.074, 0.142, gold, cx + 0.055, h + 0.18, cz + 0.095);
            part(0.09, 0.082, 0.145, 0x66b551, cx + 0.158, h + 0.18, cz + 0.095);
          } else {
            part(0.26, 0.15, 0.26, paper, cx, h + 0.11, cz);
            part(0.31, 0.145, 0.31, flavor, cx, h + 0.25, cz);
            part(0.345, 0.036, 0.345, paper, cx, h + 0.338, cz);
            part(0.27, 0.018, 0.27, flavor, cx, h + 0.36, cz);
            for (let j = -1; j <= 1; j++)
              part(0.18, 0.012, 0.028, paper, cx + j * 0.018, h + 0.371, cz + j * 0.062);
          }
        }
      }
    }
    const end = rackZ + rackDepth / 2,
      top = 0.32 + (tiers - 1) * step;
    part(1.09, top, 0.064, color, x, top / 2, end);
    part(0.97, 0.055, 0.08, paper, x, top - 0.1, end + 0.017);
    sign(
      ["メロンパン", "鮭・梅・昆布", "幕の内弁当", "醤油・味噌"][aisle],
      1.04,
      0.31,
      x,
      top - 0.305,
      end + 0.045,
      bg,
    );
    sign(
      ["焼きたて", "新潟県産米", "店内仕込み", "新発売"][aisle],
      0.94,
      0.184,
      x,
      top - 0.557,
      end + 0.045,
      "#ffedba",
      "#9c3028",
    );
    // Inclined shelf talkers remain readable in the top-down view.
    const header = box(1.07, 0.31, 0.045, color, x, top + 0.123, end - 0.032);
    header.rotation.x = -0.64;
    group.add(header);
    sign(title, 1.05, 0.288, x, top + 0.14, end - 0.009, bg).rotation.x = -0.64;
  });

  // Entrance displays of seasonal mochi and mandarin oranges.
  for (const x of bins) {
    solid(1.1, 0.53, 0.9, wood, x, 0.265, 3.3);
    part(1.12, 0.055, 0.91, ink, x, 0.54, 3.3);
    for (let i = -1; i <= 1; i++)
      for (const dz of [-0.19, 0.19]) {
        const cx = x + 0.344 * i,
          cz = 3.3 + dz;
        const col = x < 0 ? [0xffa9b9, paper, 0x99cf6f][i + 1] : orange;
        part(0.3, 0.05, 0.32, nori, cx, 0.59, cz);
        part(0.245, 0.14, 0.24, col, cx, 0.68, cz);
        part(0.17, 0.045, 0.162, col, cx, 0.77, cz);
        if (x > 0) part(0.085, 0.024, 0.075, green, cx, 0.804, cz);
      }
    sign(x < 0 ? "三色大福" : "みかん", 0.94, 0.31, x, 0.309, 3.76, x < 0 ? "#9c3654" : "#006948");
  }
  groceryServiceFixtures(group, finish, box);
  const juice = GROCERY_JUICE_MACHINE,
    fruit = GROCERY_PRODUCE_STAND;
  part(juice.w + 0.02, 0.07, juice.d + 0.02, green, juice.x, juice.h, juice.z);
  part(0.76, 0.51, 0.038, ink, juice.x, 0.69, juice.z + juice.d / 2);
  for (let i = -1; i <= 1; i++) {
    const cx = juice.x + i * 0.22;
    part(0.16, 0.29, 0.04, flavors[i + 1], cx, 0.66, juice.z + juice.d / 2 + 0.03);
    part(0.11, 0.07, 0.04, paper, cx, 0.84, juice.z + juice.d / 2 + 0.03);
  }
  sign("生ジュース", 0.76, 0.31, juice.x, 1.14, juice.z + juice.d / 2 + 0.01, "#e75021");
  sign("搾りたて", 0.75, 0.4, juice.x, juice.h + 0.039, juice.z, "#007459").rotation.x = -Math.PI / 2;
  sign("青果買取", 0.74, 0.28, fruit.x, 0.52, fruit.z + fruit.d / 2 + 0.01, "#005b42");
}
