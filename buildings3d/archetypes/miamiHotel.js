import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createPixelMaterial, shadeHex } from "../textures.js";
import { createSignPanel } from "../world-sign.js";
import { createGlowMaterial, createNeonMaterial, createBulbMaterial, addNeonStrip, addBulbRow } from "../props.js";

import { buildColonyPolish } from "./hotelColonyPolish.js";
import { buildBoulevardPolish } from "./hotelBoulevardPolish.js";
import { buildBeaconPolish } from "./hotelBeaconPolish.js";
import { buildFontainePolish } from "./hotelFontainePolish.js";
import { buildCollinsPolish } from "./hotelCollinsPolish.js";

const AUTHORED_HOTELS = new Map([
  ["colony", buildColonyPolish],
  ["boulevard", buildBoulevardPolish],
  ["beacon", buildBeaconPolish],
  ["fontaine", buildFontainePolish],
  ["collins", buildCollinsPolish],
]);

/**
 * Miami shoreline hotels, from Ocean Drive / Collins Ave references:
 * - deco: 3-storey Art Deco (Colony/Boulevard/Beacon style) -- pastel
 *   stucco, eyebrow ledges over windows, stepped parapet, central
 *   vertical neon sign fin, cafe awnings at street level.
 * - curve: Fontainebleau-style curved white slab with horizontal
 *   window bands, glass spine, porte-cochere and pool deck.
 * - tower: Collins Ave white balcony tower with crown fins + podium.
 */

function facadeTexture({ wall, trim, glass, cols, floors, ground = true, bands = false, base = wall, sill = trim, service = false, windowFrames = false, seed = 1 }) {
  const W = 512, H = 512;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  let state = seed | 0;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  // Matching emissive map for the night interior-lights system: black
  // everywhere except randomly lit windows (same 30% / warm-vs-white
  // recipe as house WindowGlass panes; lobby glass mostly warm-lit).
  const ec = document.createElement("canvas");
  ec.width = W; ec.height = H;
  const ectx = ec.getContext("2d");
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, W, H);
  const litWindow = (x, y, w, h, lobby = false) => {
    if (random() >= (lobby ? 0.7 : 0.3)) return;
    ectx.fillStyle = lobby || random() < 0.5 ? "#f0b868" : "#dce8ff";
    ectx.fillRect(x, y, w, h);
  };
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);
  // subtle stucco noise
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = random() < 0.5 ? shadeHex(wall, -0.024) : shadeHex(wall, 0.024);
    ctx.fillRect(random() * W, random() * H, 4, 4);
  }
  const floorH = H / floors;
  for (let f = 0; f < floors; f++) {
    const yTop = f * floorH;
    const isGround = ground && f === floors - 1;
    if (isGround) {
      ctx.fillStyle = base;
      ctx.fillRect(0, yTop, W, floorH);
    }
    ctx.fillStyle = sill;
    ctx.fillRect(0, yTop + floorH - 5, W, 5);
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
      if (service && isGround && col % 3 !== 1) continue;
      if (isGround) {
        // storefront / lobby glass
        ctx.fillStyle = glass;
        ctx.fillRect(cx + colW * 0.14, yTop + floorH * 0.2, colW * 0.72, floorH * 0.72);
        litWindow(cx + colW * 0.14, yTop + floorH * 0.2, colW * 0.72, floorH * 0.72, true);
        ctx.fillStyle = shadeHex(glass, 0.165);
        ctx.fillRect(cx + colW * 0.14, yTop + floorH * 0.2, colW * 0.72, 8);
        ctx.fillStyle = trim;
        ctx.fillRect(cx + colW * 0.47, yTop + floorH * 0.2, 5, floorH * 0.72);
      } else if (windowFrames) {
        // Beacon's acute side angle used to make the softly shaded windows
        // read like smudges. Use hard-edged casings and distinct paired panes.
        const left = Math.round(cx + colW * .20);
        const right = Math.round(cx + colW * .80);
        const top = Math.round(yTop + floorH * .23);
        const bottom = Math.round(yTop + floorH * .79);
        const mid = Math.round((left + right) / 2);
        const paneTop = top + 7, paneHeight = bottom - paneTop - 6;
        const frameWidth = right - left;
        ctx.fillStyle = "#34415a";
        ctx.fillRect(left, top, frameWidth, bottom - top);
        ctx.fillStyle = "#a9adbf";
        ctx.fillRect(left - 3, bottom, frameWidth + 6, 7);
        ctx.fillStyle = "#5c6f89";
        ctx.fillRect(left - 3, top - 7, frameWidth + 6, 7);
        ctx.fillStyle = "#a0a6bc";
        ctx.fillRect(mid - 3, paneTop, 6, paneHeight);
        const panes = [[left + 6, mid - 3], [mid + 3, right - 6]];
        const lit = random() < .3;
        const glow = lit && random() < .5 ? "#f0b868" : "#dce8ff";
        for (const [i, [x0, x1]] of panes.entries()) {
          ctx.fillStyle = i ? glass : shadeHex(glass, .07);
          ctx.fillRect(x0, paneTop, x1 - x0, paneHeight);
          ctx.fillStyle = "#7798ac";
          ctx.fillRect(x0, paneTop, 4, paneHeight);
          if (lit) {
            ectx.fillStyle = glow;
            ectx.fillRect(x0, paneTop, x1 - x0, paneHeight);
          }
        }
      } else {
        ctx.fillStyle = shadeHex(wall, -.08);
        ctx.fillRect(cx + colW * .18, yTop + floorH * .22, colW * .64, floorH * .64);
        // window with Miami "eyebrow" ledge above it
        ctx.fillStyle = trim;
        ctx.fillRect(cx + colW * 0.16, yTop + floorH * 0.16, colW * 0.68, 9);
        ctx.fillStyle = glass;
        ctx.fillRect(cx + colW * 0.24, yTop + floorH * 0.3, colW * 0.52, floorH * 0.52);
        litWindow(cx + colW * 0.24, yTop + floorH * 0.3, colW * 0.52, floorH * 0.52);
        ctx.fillStyle = shadeHex(glass, 0.180);
        ctx.fillRect(cx + colW * 0.24, yTop + floorH * 0.3, colW * 0.52, 7);
        ctx.fillStyle = shadeHex(glass, .075);
        if ((col + f) % 3 !== 1) ctx.fillRect(cx + colW * .26, yTop + floorH * .38, colW * .15, floorH * .41);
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
  if (windowFrames) {
    // Keep mipmaps for distant views; don't blend adjacent frame/glass texels.
    tex.minFilter = emissiveMap.minFilter = THREE.NearestMipmapLinearFilter;
  }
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

function poolDeck(w, d, umbrellaColors) {
  const g = new THREE.Group();
  const deck = createWorldBox(w, 0.14, d, createPixelMaterial("#e8e0cc"));
  deck.position.y = 0.07;
  g.add(deck);
  const water = createWorldBox(w - 0.9, 0.16, d - 0.9, createPixelMaterial("#25c2d8"));
  water.position.y = 0.1;
  g.add(water);
  // Underwater pool light after dusk.
  const waterTop = createWorldBox(
    w - 1.3, 0.17, d - 1.3,
    createGlowMaterial("#5fe0ee", { emissive: "#18b8d8", intensity: 0.55 })
  );
  waterTop.position.y = 0.1;
  g.add(waterTop);
  for (let i = 0; i < 4; i++) {
    const chair = createWorldBox(0.42, 0.09, 0.95, createPixelMaterial("#f2f0e8"));
    chair.position.set(-w / 2 + 0.55 + i * ((w - 1.1) / 3), 0.2, d / 2 - 0.42);
    g.add(chair);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.26, 8), createPixelMaterial(umbrellaColors[i % 2]));
    umb.position.set(chair.position.x + 0.3, 0.95, d / 2 - 0.42);
    umb.castShadow = true;
    g.add(umb);
    const pole = createWorldBox(0.045, 0.85, 0.045, createPixelMaterial("#e8e4da"));
    pole.position.set(chair.position.x + 0.3, 0.55, d / 2 - 0.42);
    g.add(pole);
  }
  return g;
}

// Closed faceted ribbon, with facade UVs spanning the *whole* wing instead
// of repeating a full window grid on every curve segment. Keep short faces
// at the two ends; don't stack intersecting boxes at the joints.
function curveRibbon(width, depth, y0, y1, sweep, face, edge, top) {
  const positions = [], uv = [], indices = [];
  const geo = new THREE.BufferGeometry();
  function quad(a, b, c, d, u0 = 0, u1 = 1) {
    const start = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const count = 8;
  const point = (i, y, side) => {
    const t = i / count * 2 - 1;
    return [t * width / 2, y, -sweep * t * t + side * depth / 2];
  };
  function group(material, build) {
    const start = indices.length;
    build();
    geo.addGroup(start, indices.length - start, material);
  }
  group(0, () => {
    for (let i = 0; i < count; i++) {
      quad(point(i,y0,1),point(i+1,y0,1),point(i+1,y1,1),point(i,y1,1), i/count,(i+1)/count);
      quad(point(i+1,y0,-1),point(i,y0,-1),point(i,y1,-1),point(i+1,y1,-1),1-(i+1)/count,1-i/count);
    }
  });
  group(1, () => {
    quad(point(0,y0,-1),point(0,y0,1),point(0,y1,1),point(0,y1,-1));
    quad(point(count,y0,1),point(count,y0,-1),point(count,y1,-1),point(count,y1,1));
  });
  group(2, () => {
    for (let i = 0; i < count; i++) {
      quad(point(i,y1,1),point(i+1,y1,1),point(i+1,y1,-1),point(i,y1,-1));
      quad(point(i,y0,-1),point(i+1,y0,-1),point(i+1,y0,1),point(i,y0,1));
    }
  });
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, [face, edge, top]);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const HOTEL_DESIGN = {
  colony:    { base: "#326e75", roof: "#587779", pad: "#cbbcaa", stone: "#e9cfab", brass: "#cd9c6f" },
  boulevard: { base: "#754049", roof: "#88726a", pad: "#cbaa97", stone: "#f0cfaa", brass: "#d3a264" },
  beacon:    { base: "#344b68", roof: "#7c7284", pad: "#c5adb0", stone: "#e9cacc", brass: "#e4a16f" },
  fontaine:  { base: "#356a73", roof: "#818a82", pad: "#cbbda5", stone: "#efddbf", brass: "#c78455" },
  collins:   { base: "#414e68", roof: "#81858a", pad: "#c4b3aa", stone: "#e7cab1", brass: "#c4855b" },
};

export function buildMiamiHotel(recipe, textures) {
  const authored = AUTHORED_HOTELS.get(recipe.hotel?.design);
  if (authored) return authored(recipe, textures);
  // Keep rendering older/custom procedural recipes that lack a design key.
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.hotel || {};
  const variant = cfg.variant || "deco";
  const streetFront = cfg.frontage === "street";
  const style = cfg.design || (variant === "curve" ? "fontaine" : variant === "tower" ? "collins" : "colony");
  const design = HOTEL_DESIGN[style] || HOTEL_DESIGN.colony;
  const w = cfg.width || 7, d = cfg.depth || 4.6;
  const floors = cfg.floors || 3, floorH = cfg.floorH || 1.55, h = floors * floorH;
  root.userData.supportSize = [w, d];

  const pixel = createPixelMaterial;
  const trim = pixel(pal.roofTrim), shell = pixel(pal.wall), roof = pixel(design.roof);
  const plinth = pixel(design.base), brass = pixel(design.brass), glassColor = cfg.glass || "#2d5266";
  const dark = pixel(pal.signBg), pave = pixel(design.pad), stone = pixel(design.stone);
  const glassMat = pixel(glassColor);
  const lighting = cfg.neon || "#ff9eb1";
  const neon = createNeonMaterial(lighting), bulb = createBulbMaterial("#ffe3ad");

  function box(name, width, height, depth, mat, x, y, z) {
    const o = createWorldBox(width, height, depth, mat);
    o.position.set(x,y,z);
    o.name = name;
    root.add(o);
    return o;
  }
  function sign(copy, width, height, x, y, z, { rear = false, ink = pal.signText } = {}) {
    const panel = createSignPanel(copy, width, height, { bgColor: pal.signBg, textColor: ink, depth: .07 });
    panel.position.set(x,y,z);
    if (rear) panel.rotation.y = Math.PI;
    root.add(panel);
  }
  function facade(params) {
    const t = facadeTexture({ wall: pal.wall, trim: pal.roofTrim, glass: glassColor,
      floors, base: design.base, sill: design.stone, seed: recipe.seed || 701, ...params });
    textures.push(t.map,t.emissiveMap);
    return facadeMaterial(t);
  }
  const frontCols = Math.max(3, Math.round(w / 1.35)), sideCols = Math.max(2, Math.round(d / 1.35));
  const frontMat = facade({ cols: frontCols, bands: variant === "curve", ground: variant !== "tower" });
  const sideMat = facade({ cols: sideCols, ground: variant !== "tower", service: true,
    windowFrames: style === "beacon", wall: "#" + new THREE.Color(shadeHex(pal.wall, -.04)).getHexString(), seed: (recipe.seed || 701) + 23 });

  function body(name, width, height, depth, y) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(width,height,depth),
      [sideMat,sideMat,roof,roof,frontMat,frontMat]);
    o.name = name;
    o.position.y = y;
    o.castShadow = o.receiveShadow = true;
    root.add(o);
  }

  const pad = createGroundPad(w + 5.5, .12, d + 4.65, pave);
  pad.position.set(0,-.06,1.53);
  root.add(pad);
  const walk = createGroundPad(w + 5.5,.16,1.1,stone);
  walk.position.set(0,-.02,d/2+2.2);
  root.add(walk);

  function entry({ width, y, front, overhang = 1.1, posts = true }) {
    box("Recessed-looking lobby surround", width*.76, y*.91,.12,dark,0,y*.48,front+.06);
    box("Lobby doors", width*.66, y*.81,.035,glassMat,0,y*.46,front+.129);
    box("Bronze door stile",.065,y*.81,.035,brass,0,y*.46,front+.154);
    box("Canopy slab",width,.17,overhang,trim,0,y,front+overhang*.48);
    box("Canopy underside",width*.94,.045,overhang*.91,plinth,0,y-.10,front+overhang*.48);
    addNeonStrip(root,neon,width*.96,.045,.045,0,y-.03,front+overhang+.002);
    addBulbRow(root,bulb,[-width*.34,y-.143,front+overhang*.81],[width*.34,y-.143,front+overhang*.81],5,{r:.043});
    if (posts) for (const side of [-1,1]) {
      box("Canopy post",.115,y-.09,.115,plinth,side*width*.445,(y-.09)*.5,front+overhang*.76);
    }
    box("Lobby threshold",width*.79,.035,overhang*.81,stone,0,.027,front+overhang*.38);
  }

  if (variant === "curve") {
    const span = w*.96, depth = d*.62, sweep = w*.068, front = depth/2;
    root.add(curveRibbon(span,depth,0,h,sweep,frontMat,sideMat,roof));
    // Ship-like cream decks and dark ribbon windows continue cleanly around the arc.
    for (let f = 1; f < floors; f++) {
      root.add(curveRibbon(span+.22,depth+.34,f*floorH-.08,f*floorH+.065,sweep,trim,trim,trim));
    }
    root.add(curveRibbon(span+.33,depth+.40,h-.12,h+.19,sweep,shell,trim,roof));
    root.add(curveRibbon(span*.55,depth*.72,h+.19,h+.48,sweep*.4,trim,trim,roof));
    box("Elevator lantern",.86,h+1.43,depth*.89,plinth,0,(h+1.43)/2,-.18);
    box("Elevator roof cap",1.04,.19,depth*.92,shell,0,h+1.52,-.18);
    box("Elevator glazing",.38,h-1.1,.10,glassMat,0,(h+2.1)/2,front+.08);
    addNeonStrip(root,neon,.054,h-.6,.06,.31,(h+1.8)/2,front+.15);
    entry({width:3.5,y:1.73,front,overhang:1.92});
    sign("FONTAINE",3.4,.43,0,2.12,front+.21);
    const pool = poolDeck(5.6, 2.6, ["#edd6ac", "#72a99d"]);
    pool.position.set(-w*.42,0,front+1.5);
    root.add(pool);
  } else if (variant === "tower") {
    const baseY = floorH*1.15, top = baseY+h;
    box("Terrazzo podium",w+1.6,baseY,d+1.2,plinth,0,baseY/2,0);
    box("Podium lintel",w+1.64,.12,d+1.24,brass,0,baseY-.10,0);
    const portal = (d+1.2)/2;
    for (const sx of [-1,1]) box("Podium lounge window",w*.25,.81,.045,glassMat,sx*w*.355,.75,portal+.033);
    body("Collins balcony shaft",w,h,d,baseY+h/2);
    for (let f = 0; f < floors; f++) {
      const shift = f % 2 ? .21 : -.21;
      const y = baseY + f*floorH + .12;
      for (const sx of [-1,1]) {
        const bx = sx*w*.247 + shift, bw = w*.423;
        box("Paired projecting loggia",bw,.105,.52,trim,bx,y,d/2+.24);
        box("Dark solid balcony cheek",bw,.24,.062,plinth,bx,y+.15,d/2+.49);
        box("Warm rail cap",bw,.035,.067,brass,bx,y+.29,d/2+.49);
      }
    }
    box("Vertical stair core",.54,h-.16,.18,plinth,0,baseY+h/2,d/2+.10);
    box("Top terrace lip",w+.22,.22,d+.2,trim,0,top+.03,0);
    box("Set-back rooftop lounge",w*.68,.80,d*.64,plinth,-w*.1,top+.45,-d*.06);
    box("Rooftop lounge glazing",w*.55,.39,.05,glassMat,-w*.1,top+.46,d*.26+.03);
    box("Cantilever roof",w*.76,.12,d*.69,trim,-w*.1,top+.89,-d*.06);
    addNeonStrip(root,neon,w*.72,.052,.052,-w*.1,top+.84,d*.29);
    entry({width:3.12,y:1.17,front:portal,overhang:1.04,posts:false});
    sign("COLLINS",2.65,.34,0,1.52,portal+.20);
    sign("SUN DECK",1.68,.26,-w*.10,top+.5,d*.26+.067);
    const pool=poolDeck(5.2, 2.5, ["#d79961", "#687389"]);
    pool.position.set(w*.18,0,d/2+2.6);
    root.add(pool);
  } else {
    const front = d/2, beacon = style==="beacon", boulevard = style==="boulevard";
    body("Stucco hotel block",w,h,d,h/2);
    box("Tile plinth",w+.10,.19,d+.1,plinth,0,.095,0);
    box("Sun visor cornice",w+.37,.18,d+.28,trim,0,h-.04,0);
    box("Recessed parapet",w*.94,.27,d*.92,shell,0,h+.15,0);
    // The same construction vocabulary, three different silhouettes.
    if (boulevard) {
      box("Low stepped theater crown",w*.78,.29,d*.49,plinth,0,h+.36,-d*.15);
      box("Long crown cap",w*.83,.085,d*.52,brass,0,h+.53,-d*.15);
      box("Central stepped crest",w*.42,.30,d*.32,trim,0,h+.58,-d*.09);
      addNeonStrip(root,neon,w*.77,.046,.046,0,h+.275,front+.133);
    } else {
      const sx = beacon ? w*.31 : 0;
      const width = beacon ? w*.35 : w*.44;
      box("Stepped sign crown",width,.67,d*.55,plinth,sx,h+.42,-d*.11);
      box("Crown visor",width+.26,.13,d*.58,trim,sx,h+.79,-d*.1);
      box("Upper crown step",width*.62,.24,d*.36,shell,sx,h+.93,-d*.13);
      if (beacon) {
        box("Amber beacon glass",.40,.28,.40,bulb,sx,h+1.17,-d*.13);
        box("Beacon metal hood",.54,.13,.54,dark,sx,h+1.37,-d*.13);
      } else {
        box("Roof fin",.16,.43,d*.22,brass,-width*.34,h+.92,-d*.10);
        box("Roof fin",.16,.43,d*.22,brass,width*.34,h+.92,-d*.10);
      }
    }
    const bay = w/frontCols;
    for (let f=1; f<floors; f++) for (let col=0; col<frontCols; col++) {
      const x=-w/2+(col+.5)*bay;
      box("Projecting window eyebrow",bay*(boulevard?.81:.66),.082,boulevard?.29:.20,
        trim,x,f*floorH+floorH*.79,front+.071);
    }
    for (const sx of [-1,1]) {
      box("Front corner tile pilaster",.25,h-.32,.15,plinth,sx*(w/2-.15),h*.50,front+.024);
      if (!streetFront) {
        box("Low planter wall",.86,.32,.52,trim,sx*w*.32,.16,front+1.37);
        box("Dark foliage inside planter",.73,.23,.4,pixel("#416c50"),sx*w*.32,.36,front+1.37);
      }
    }
    const width = boulevard ? w*.56 : beacon ? 2.14 : 2.8;
    entry({width,y:floorH*.95,front,posts:!streetFront});
    if (boulevard) {
      sign("BOULEVARD",w*.66,.60,0,2.05,front+.147);
      sign("LATE CHECKOUT",w*.40,.28,0,h+.40,-d*.15+d*.25+.06);
      for(const sx of [-1,1]) box("Cafe blade awning",w*.19,.18,.67,plinth,sx*w*.36,1.19,front+.31);
    } else {
      const word = cfg.sign || "HOTEL";
      const x = beacon ? w*.31 : 0;
      const signH = beacon ? 3.50 : 2.82, bottom = beacon ? 2.35 : 1.86;
      const signTex = verticalSignTexture(word,pal.signBg,pal.signText);
      const glow = verticalSignTexture(word,"#000000",lighting);
      textures.push(signTex,glow);
      const face = createGlowMaterial("#ffffff", {map:signTex,emissiveMap:glow,emissive:"#ffffff",intensity:.95,flicker:beacon});
      const fin = new THREE.Mesh(new THREE.BoxGeometry(.79,signH,.30),[dark,dark,dark,dark,face,dark]);
      fin.name = "Vertical neon hotel blade";
      fin.position.set(x,bottom+signH/2,front+.24);
      fin.castShadow = true;
      root.add(fin);
      for (const sx of [-1,1]) addNeonStrip(root,neon,.047,signH,.046,x+sx*.424,bottom+signH/2,front+.399);
      if (beacon) sign("BEACON LOUNGE",2.0,.30,0,1.83,front+.174);
      else {
        sign(streetFront ? "BAY HOTEL" : "VACATION DESK",1.75,.30,w*.31,1.03,front+.047);
        box("Two-tone lobby tile",1.55,.11,.025,brass,-w*.31,.42,front+.06);
        sign("ROOMS",1.12,.26,0,1.31,-front-.045,{rear:true});
      }
    }
  }

  // Keep resort planting out of the main sightline and never restore palms or
  // bushes to Colony's street footprint.
  if (!streetFront) for (const side of [-1,1]) {
    const x = side*(w/2+.88);
    const p=palm(side<0?3.25:2.72,side<0?-.16:.15);
    p.position.set(x,0,d/2+1.86);
    p.rotation.y=side*1.3;
    root.add(p);
  }
  return root;
}
