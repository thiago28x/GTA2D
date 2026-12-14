import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createPixelMaterial, shadeHex } from "../textures.js";

/**
 * Miami shoreline hotels, from Ocean Drive / Collins Ave references:
 * - deco: 3-storey Art Deco (Colony/Boulevard/Beacon style) -- pastel
 *   stucco, eyebrow ledges over windows, stepped parapet, central
 *   vertical neon sign fin, cafe awnings at street level.
 * - curve: Fontainebleau-style curved white slab with horizontal
 *   window bands, glass spine, porte-cochere and pool deck.
 * - tower: Collins Ave white balcony tower with crown fins + podium.
 */

function facadeTexture({ wall, trim, glass, cols, floors, ground = true, bands = false }) {
  const W = 512, H = 512;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  // Matching emissive map for the night interior-lights system: black
  // everywhere except randomly lit windows (same 30% / warm-vs-white
  // recipe as house WindowGlass panes; lobby glass mostly warm-lit).
  const ec = document.createElement("canvas");
  ec.width = W; ec.height = H;
  const ectx = ec.getContext("2d");
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, W, H);
  const litWindow = (x, y, w, h, lobby = false) => {
    if (Math.random() >= (lobby ? 0.7 : 0.3)) return;
    ectx.fillStyle = lobby || Math.random() < 0.5 ? "#f0b868" : "#dce8ff";
    ectx.fillRect(x, y, w, h);
  };
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);
  // subtle stucco noise
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? shadeHex(wall, -0.024) : shadeHex(wall, 0.024);
    ctx.fillRect(Math.random() * W, Math.random() * H, 4, 4);
  }
  const floorH = H / floors;
  for (let f = 0; f < floors; f++) {
    const yTop = f * floorH;
    const isGround = ground && f === floors - 1;
    // trim band between floors
    ctx.fillStyle = trim;
    ctx.fillRect(0, yTop + floorH - 7, W, 7);
    if (bands) {
      // continuous window band (Fontainebleau)
      ctx.fillStyle = glass;
      ctx.fillRect(14, yTop + floorH * 0.3, W - 28, floorH * 0.44);
      for (let x = 14; x < W - 28; x += 26) {
        litWindow(x + 4, yTop + floorH * 0.3, 22, floorH * 0.44, isGround);
      }
      ctx.fillStyle = shadeHex(glass, 0.149);
      for (let x = 14; x < W - 28; x += 26) ctx.fillRect(x, yTop + floorH * 0.3, 4, floorH * 0.44);
      continue;
    }
    const colW = W / cols;
    for (let col = 0; col < cols; col++) {
      const cx = col * colW;
      if (isGround) {
        // storefront / lobby glass
        ctx.fillStyle = glass;
        ctx.fillRect(cx + colW * 0.14, yTop + floorH * 0.2, colW * 0.72, floorH * 0.72);
        litWindow(cx + colW * 0.14, yTop + floorH * 0.2, colW * 0.72, floorH * 0.72, true);
        ctx.fillStyle = shadeHex(glass, 0.165);
        ctx.fillRect(cx + colW * 0.14, yTop + floorH * 0.2, colW * 0.72, 8);
        ctx.fillStyle = trim;
        ctx.fillRect(cx + colW * 0.47, yTop + floorH * 0.2, 5, floorH * 0.72);
      } else {
        // window with Miami "eyebrow" ledge above it
        ctx.fillStyle = trim;
        ctx.fillRect(cx + colW * 0.16, yTop + floorH * 0.16, colW * 0.68, 9);
        ctx.fillStyle = glass;
        ctx.fillRect(cx + colW * 0.24, yTop + floorH * 0.3, colW * 0.52, floorH * 0.52);
        litWindow(cx + colW * 0.24, yTop + floorH * 0.3, colW * 0.52, floorH * 0.52);
        ctx.fillStyle = shadeHex(glass, 0.180);
        ctx.fillRect(cx + colW * 0.24, yTop + floorH * 0.3, colW * 0.52, 7);
        ctx.fillStyle = shadeHex(wall, -0.055);
        ctx.fillRect(cx + colW * 0.48, yTop + floorH * 0.3, 5, floorH * 0.52);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.magFilter = THREE.NearestFilter;
  return { map: tex, emissiveMap };
}

// Facade material wired into the night interior-lights system
// (game3d/night-lights.js drives emissiveIntensity by dusk factor for
// materials flagged nightWindowGlow, same as house WindowGlass panes).
function facadeMaterial({ map, emissiveMap }) {
  const mat = createPixelMaterial(map, {
    emissive: 0xffffff,
    emissiveMap,
    emissiveIntensity: 0,
  });
  mat.userData.nightWindowGlow = true;
  return mat;
}

function verticalSignTexture(word, bg, fg) {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128 * word.length;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 7;
  ctx.strokeRect(6, 6, c.width - 12, c.height - 12);
  ctx.fillStyle = fg;
  ctx.font = "bold 82px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  [...word].forEach((ch, i) => ctx.fillText(ch, 64, 64 + i * 128));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

function palm(height = 3.4, lean = 0.12) {
  const g = new THREE.Group();
  const trunkMat = createPixelMaterial("#8a6a4a");
  const seg = 5;
  for (let i = 0; i < seg; i++) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, height / seg, 6), trunkMat);
    t.position.set(Math.sin(lean) * (i + 0.5) * (height / seg), (i + 0.5) * (height / seg), 0);
    t.rotation.z = -lean;
    t.castShadow = true;
    g.add(t);
  }
  const topX = Math.sin(lean) * height;
  const frondMat = createPixelMaterial("#2e9e4f");
  for (let i = 0; i < 8; i++) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.7, 4), frondMat);
    const a = (i / 8) * Math.PI * 2;
    frond.position.set(topX + Math.cos(a) * 0.72, height + 0.28, Math.sin(a) * 0.72);
    frond.rotation.z = Math.cos(a) * 1.25;
    frond.rotation.x = -Math.sin(a) * 1.25;
    frond.scale.y = 1;
    frond.castShadow = true;
    g.add(frond);
  }
  for (const dx of [-0.16, 0.16]) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), createPixelMaterial("#6a4a2a"));
    nut.position.set(topX + dx, height - 0.05, 0.1);
    g.add(nut);
  }
  return g;
}

function poolDeck(w, d) {
  const g = new THREE.Group();
  const deck = createWorldBox(w, 0.14, d, createPixelMaterial("#e8e0cc"));
  deck.position.y = 0.07;
  g.add(deck);
  const water = createWorldBox(w - 0.9, 0.16, d - 0.9, createPixelMaterial("#25c2d8"));
  water.position.y = 0.1;
  g.add(water);
  const waterTop = createWorldBox(w - 1.3, 0.17, d - 1.3, createPixelMaterial("#5fe0ee"));
  waterTop.position.y = 0.1;
  g.add(waterTop);
  for (let i = 0; i < 4; i++) {
    const chair = createWorldBox(0.42, 0.09, 0.95, createPixelMaterial("#f2f0e8"));
    chair.position.set(-w / 2 + 0.55 + i * ((w - 1.1) / 3), 0.2, d / 2 - 0.42);
    g.add(chair);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.26, 8), createPixelMaterial(i % 2 ? "#f2c230" : "#2ec8c0"));
    umb.position.set(chair.position.x + 0.3, 0.95, d / 2 - 0.42);
    umb.castShadow = true;
    g.add(umb);
    const pole = createWorldBox(0.045, 0.85, 0.045, createPixelMaterial("#e8e4da"));
    pole.position.set(chair.position.x + 0.3, 0.55, d / 2 - 0.42);
    g.add(pole);
  }
  return g;
}

export function buildMiamiHotel(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.hotel || {};
  const variant = cfg.variant || "deco";
  const w = cfg.width || 7;
  const d = cfg.depth || 4.6;
  root.userData.supportSize = [w, d];
  const floors = cfg.floors || 3;
  const floorH = cfg.floorH || 1.55;
  const h = floors * floorH;
  const trim = pal.roofTrim;
  const glass = cfg.glass || "#2c5a6e";

  // Ground: sand pad, sidewalk strip in front, hedge.
  // Front strip stays deep (pool/hedge/palms live there); back strip is
  // thin (0.8) since nothing sits behind the building.
  const pad = createGroundPad(w + 5.5, 0.12, d + 4.65, createPixelMaterial("#e9dcae"));
  pad.position.set(0, -0.06, 1.53);
  root.add(pad);
  const walk = createGroundPad(w + 5.5, 0.16, 1.1, createPixelMaterial("#cfc8b8"));
  walk.position.set(0, -0.02, d / 2 + 2.2);
  root.add(walk);
  const hedge = createWorldBox(w + 1.5, 0.55, 0.5, createPixelMaterial("#2e7d46"));
  hedge.position.set(0, 0.28, d / 2 + 1.45);
  root.add(hedge);

  const frontTex = facadeTexture({
    wall: pal.wall, trim, glass,
    cols: Math.max(3, Math.round(w / 1.35)), floors,
    bands: variant !== "deco",
  });
  const sideTex = facadeTexture({
    wall: shadeHex(pal.wall, -0.027), trim, glass,
    cols: Math.max(2, Math.round(d / 1.35)), floors,
    bands: variant !== "deco",
  });
  textures.push(frontTex.map, frontTex.emissiveMap, sideTex.map, sideTex.emissiveMap);
  const frontMat = facadeMaterial(frontTex);
  const sideMat = facadeMaterial(sideTex);
  const roofMat = createPixelMaterial(shadeHex(pal.wall, -0.063));
  const trimMat = createPixelMaterial(trim);

  const boxWithFaces = (bw, bh, bd) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, bd),
      [sideMat, sideMat, roofMat, roofMat, frontMat, frontMat]
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  if (variant === "curve") {
    // Fontainebleau arc: segments swept along a shallow curve
    const segs = 9;
    const radius = w * 1.55;
    const arc = 0.62;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1) - 0.5;
      const a = t * arc;
      const segW = (radius * arc) / segs + 0.06;
      const seg = boxWithFaces(segW, h, d * 0.62);
      seg.position.set(Math.sin(a) * radius, h / 2, (Math.cos(a) - 1) * radius);
      seg.rotation.y = a;
      root.add(seg);
      const cap = createWorldBox(segW + 0.1, 0.22, d * 0.62 + 0.14, trimMat);
      cap.position.set(seg.position.x, h + 0.11, seg.position.z);
      cap.rotation.y = a;
      root.add(cap);
    }
    // central glass spine tower
    const spine = createWorldBox(0.85, h + 1.5, d * 0.7, createPixelMaterial(glass));
    spine.position.set(0, (h + 1.5) / 2, -0.15);
    root.add(spine);
    const spineCap = createWorldBox(1.05, 0.3, d * 0.74, trimMat);
    spineCap.position.set(0, h + 1.62, -0.15);
    root.add(spineCap);
    // porte-cochere
    const canopy = createWorldBox(3.4, 0.18, 1.9, createPixelMaterial("#f4f2ea"));
    canopy.position.set(0, 1.75, d * 0.31 + 1.05);
    root.add(canopy);
    for (const cx of [-1.5, 1.5]) {
      const col = createWorldBox(0.16, 1.75, 0.16, createPixelMaterial("#e8e4da"));
      col.position.set(cx, 0.88, d * 0.31 + 1.8);
      root.add(col);
    }
    const pool = poolDeck(5.6, 2.6);
    pool.position.set(-w * 0.42, 0, d * 0.31 + 1.5);
    root.add(pool);
  } else if (variant === "tower") {
    // podium + tall balcony slab + crown fins
    const podium = boxWithFaces(w + 1.6, floorH * 1.15, d + 1.2);
    podium.position.y = floorH * 0.575;
    root.add(podium);
    const slab = boxWithFaces(w, h, d);
    slab.position.y = floorH * 1.15 + h / 2;
    root.add(slab);
    // balcony slabs on the front
    const balcMat = createPixelMaterial(shadeHex(pal.wall, -0.039));
    const cols = Math.max(3, Math.round(w / 1.35));
    for (let f = 0; f < floors; f++) {
      for (let col = 0; col < cols; col++) {
        const balc = createWorldBox(w / cols - 0.24, 0.09, 0.42, balcMat);
        balc.position.set(
          -w / 2 + (col + 0.5) * (w / cols),
          floorH * 1.15 + f * floorH + floorH * 0.24,
          d / 2 + 0.21
        );
        root.add(balc);
      }
    }
    const crownY = floorH * 1.15 + h;
    const crown = createWorldBox(w * 0.7, 0.5, d * 0.7, trimMat);
    crown.position.y = crownY + 0.25;
    root.add(crown);
    for (let i = 0; i < 6; i++) {
      const fin = createWorldBox(0.14, 0.95, d * 0.5, trimMat);
      fin.position.set(-w * 0.3 + i * (w * 0.12), crownY + 0.95, 0);
      root.add(fin);
    }
    const pool = poolDeck(5.2, 2.5);
    pool.position.set(w * 0.18, 0, d / 2 + 2.6);
    root.add(pool);
  } else {
    // Art Deco block
    const main = boxWithFaces(w, h, d);
    main.position.y = h / 2;
    root.add(main);
    // stepped parapet
    const steps = [1.0, 0.72, 0.46];
    steps.forEach((s, i) => {
      const step = createWorldBox(w * s, 0.34, d * (0.55 + i * 0.1), createPixelMaterial(shadeHex(pal.wall, (i * 4 - 4) / 255)));
      step.position.set(0, h + 0.17 + i * 0.32, -d * 0.12);
      root.add(step);
    });
    // corner pylons
    for (const side of [-1, 1]) {
      // Project the trim 4 cm beyond both walls so it cannot depth-fight the facade.
      const pylon = createWorldBox(0.58, h + 0.55, 0.58, createPixelMaterial(pal.wall));
      pylon.position.set(side * (w / 2 - 0.25), (h + 0.55) / 2, d / 2 - 0.25);
      root.add(pylon);
      const pylonCap = createWorldBox(0.62, 0.2, 0.62, trimMat);
      pylonCap.position.set(side * (w / 2 - 0.25), h + 0.65, d / 2 - 0.25);
      root.add(pylonCap);
    }
    // central sign fin with vertical neon letters
    const word = cfg.sign || "HOTEL";
    const signTex = verticalSignTexture(word, pal.signBg, pal.signText);
    textures.push(signTex);
    const signH = Math.min(h + 1.6, word.length * 0.6);
    const finSide = createPixelMaterial(pal.signBg);
    const finFace = createPixelMaterial(signTex);
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, signH, 0.34),
      [finSide, finSide, finSide, finSide, finFace, finFace]
    );
    fin.position.set(0, signH / 2 + 1.35, d / 2 + 0.18);
    fin.castShadow = true;
    root.add(fin);
    // cafe awnings over the ground floor
    const awnMat = createPixelMaterial(pal.awning);
    const cols = Math.max(3, Math.round(w / 1.35));
    for (let col = 0; col < cols; col++) {
      if (Math.abs(col - (cols - 1) / 2) < 0.6) continue; // keep entrance clear
      const awn = createWorldBox(w / cols - 0.3, 0.08, 0.85, awnMat);
      awn.position.set(-w / 2 + (col + 0.5) * (w / cols), floorH * 0.92, d / 2 + 0.42);
      awn.rotation.x = 0.42;
      root.add(awn);
    }
    // entrance canopy + flag
    const canopy = createWorldBox(1.7, 0.14, 1.0, trimMat);
    canopy.position.set(0, floorH * 0.98, d / 2 + 0.5);
    root.add(canopy);
    const pole = createWorldBox(0.05, 1.7, 0.05, createPixelMaterial("#9aa39b"));
    pole.position.set(w * 0.3, h + 1.35, -d * 0.12);
    root.add(pole);
    const flag = createWorldBox(0.85, 0.48, 0.04, createPixelMaterial("#2c4a8a"));
    flag.position.set(w * 0.3 + 0.45, h + 1.95, -d * 0.12);
    root.add(flag);
    const flagStripe = createWorldBox(0.85, 0.14, 0.05, createPixelMaterial("#d94c34"));
    flagStripe.position.set(w * 0.3 + 0.45, h + 1.85, -d * 0.12);
    root.add(flagStripe);
  }

  // Palms along the front (the shoreline row)
  const palmXs = variant === "curve" ? [-w * 0.62, w * 0.55, w * 0.78] : [-w / 2 - 0.9, -w * 0.44, w * 0.44, w / 2 + 0.9];
  palmXs.forEach((x, i) => {
    const p = palm(3.1 + (i % 3) * 0.45, i % 2 ? 0.14 : -0.1);
    p.position.set(x, 0, d / 2 + 1.9);
    p.rotation.y = i * 1.3;
    root.add(p);
  });

  return root;
}
