import { addWaterContacts } from "../water-contact.js";
import { FERRIS_DECK, PIER_DECK_Y } from "../../shared/island-math.js";
import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createPixelMaterial, shadeHex } from "../textures.js";
import { createGlowMaterial, createNeonMaterial, createBulbMaterial, addNeonStrip, addBulbRow } from "../props.js";

/**
 * Iconic coastal landmarks:
 * - ferrisPier: Bayside observation wheel on a fishing pier -- wheel
 *   with cabins, pier deck on pilings, string lights, lamp posts,
 *   bait shack, fishing rods/buckets/crates/benches.
 * - lighthouse: Catalan Key style striped tower + keeper cottage.
 * - arena: Sahara Arena oval bowl with sign band and plaza.
 * - oceanView: Ocean View Hotel deco block, central tower, pool.
 */

const M = (c) => createPixelMaterial(c);
function cyl(r1, r2, h, mat, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.castShadow = true;
  return m;
}
function beam(a, b, r, mat) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true;
  return m;
}
function signTexture(word, bg, fg, w = 1024, h = 160) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg;
  ctx.font = `bold ${Math.floor(h * 0.62)}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(word, w / 2, h / 2 + 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}
function palm(height = 3.2, lean = 0.12) {
  const g = new THREE.Group();
  const trunk = M("#8a6a4a");
  for (let i = 0; i < 5; i++) {
    const t = cyl(0.09, 0.12, height / 5, trunk, 6);
    t.position.set(Math.sin(lean) * (i + 0.5) * (height / 5), (i + 0.5) * (height / 5), 0);
    t.rotation.z = -lean;
    g.add(t);
  }
  const topX = Math.sin(lean) * height;
  for (let i = 0; i < 8; i++) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.7, 4), M("#2e9e4f"));
    const a = (i / 8) * Math.PI * 2;
    frond.position.set(topX + Math.cos(a) * 0.72, height + 0.28, Math.sin(a) * 0.72);
    frond.rotation.z = Math.cos(a) * 1.25;
    frond.rotation.x = -Math.sin(a) * 1.25;
    frond.castShadow = true;
    g.add(frond);
  }
  return g;
}

function buildFerrisPier(recipe, textures) {
  const root = new THREE.Group();
  const thickness = .24;
  const deckY = PIER_DECK_Y - thickness / 2;
  // pier deck on pilings (no water slab: the map's own water shows through)
  const deckMat = M("#9a6a42");
  const deck = createWorldBox(FERRIS_DECK.width, thickness, FERRIS_DECK.length, deckMat);
  deck.position.set(0, deckY, 0);
  root.add(deck);
  const deckEdge = createWorldBox(19.2, 0.3, 0.24, M("#7d5230"));
  deckEdge.position.set(0, deckY, 2.85);
  root.add(deckEdge);
  const supports = [];
  for (let x = -9; x <= 9; x += 2.25) {
    for (const z of [-2.5, 2.5]) {
      const pile = cyl(0.17, 0.2, deckY + 2.1, M("#6a4a2e"), 7);
      pile.position.set(x, (deckY - 1.9) / 2, z);
      root.add(pile);
      supports.push({ x, z, width: .38, depth: .38, top: deckY + .1, bottom: -2 });
    }
  }
  addWaterContacts(root, supports);
  // railing along both edges
  for (const z of [-2.7, 2.7]) {
    const rail = createWorldBox(19, 0.08, 0.08, M("#e8e4da"));
    rail.position.set(0, deckY + 0.95, z);
    root.add(rail);
    for (let x = -9.3; x <= 9.3; x += 1.55) {
      const post = createWorldBox(0.07, 0.95, 0.07, M("#e8e4da"));
      post.position.set(x, deckY + 0.48, z);
      root.add(post);
    }
  }

  // observation wheel
  const wheelR = 5.6;
  const hubY = deckY + wheelR + 1.1;
  const wheelX = -4.6;
  const steel = M("#e8ecf0");
  const steelDark = M("#9aa39b");
  for (const side of [-1, 1]) {
    root.add(beam(
      new THREE.Vector3(wheelX + side * 3.4, deckY, 0),
      new THREE.Vector3(wheelX, hubY, 0), 0.17, steelDark
    ));
    root.add(beam(
      new THREE.Vector3(wheelX + side * 3.4, deckY, -1.4),
      new THREE.Vector3(wheelX, hubY, -0.55), 0.13, steelDark
    ));
    root.add(beam(
      new THREE.Vector3(wheelX + side * 3.4, deckY, 1.4),
      new THREE.Vector3(wheelX, hubY, 0.55), 0.13, steelDark
    ));
  }
  const hub = cyl(0.42, 0.42, 1.5, M("#c22e3e"), 12);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(wheelX, hubY, 0);
  root.add(hub);
  const cabinColors = ["#e03428", "#f2c230", "#2ec8c0", "#f27bb5", "#3a7bd5", "#f28c28"];
  for (const zOff of [-0.55, 0.55]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.09, 8, 48), steel);
    ring.position.set(wheelX, hubY, zOff);
    ring.castShadow = true;
    root.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(wheelR * 0.62, 0.06, 8, 40), steel);
    ring2.position.set(wheelX, hubY, zOff);
    root.add(ring2);
  }
  const cabins = 14;
  for (let i = 0; i < cabins; i++) {
    const a = (i / cabins) * Math.PI * 2 + 0.22;
    const cx = wheelX + Math.cos(a) * wheelR;
    const cy = hubY + Math.sin(a) * wheelR;
    for (const zOff of [-0.55, 0.55]) {
      root.add(beam(
        new THREE.Vector3(wheelX, hubY, zOff),
        new THREE.Vector3(cx, cy, zOff), 0.045, steel
      ));
    }
    const hanger = createWorldBox(0.07, 0.55, 0.07, steelDark);
    hanger.position.set(cx, cy - 0.28, 0);
    root.add(hanger);
    const cabin = createWorldBox(0.95, 0.85, 1.25, M(cabinColors[i % cabinColors.length]));
    cabin.position.set(cx, cy - 1.0, 0);
    root.add(cabin);
    const cabinGlass = createWorldBox(0.99, 0.38, 1.29, M("#22384a"));
    cabinGlass.position.set(cx, cy - 0.86, 0);
    root.add(cabinGlass);
    const cabinRoof = createWorldBox(1.05, 0.12, 1.35, M("#f4f2ea"));
    cabinRoof.position.set(cx, cy - 0.52, 0);
    root.add(cabinRoof);
  }
  // ticket booth
  const booth = createWorldBox(1.5, 1.7, 1.3, M("#f4f1e6"));
  booth.position.set(wheelX + 4.6, deckY + 0.85, -1.5);
  root.add(booth);
  const boothRoof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.7, 4), M("#c22e3e"));
  boothRoof.rotation.y = Math.PI / 4;
  boothRoof.position.set(wheelX + 4.6, deckY + 2.05, -1.5);
  boothRoof.castShadow = true;
  root.add(boothRoof);
  const boothGlass = createWorldBox(1.1, 0.7, 0.08, M("#22384a"));
  boothGlass.position.set(wheelX + 4.6, deckY + 1.15, -0.82);
  root.add(boothGlass);

  // pier lights: lamp posts + string lights between them
  const lampXs = [-8.6, -1.2, 2.8, 5.3, 9.8];
  const lampTops = [];
  for (const x of lampXs) {
    for (const z of [2.45]) {
      const pole = cyl(0.06, 0.08, 2.5, M("#2c4a52"), 7);
      pole.position.set(x, deckY + 1.25, z);
      root.add(pole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), createBulbMaterial("#ffe9a8"));
      lamp.position.set(x, deckY + 2.62, z);
      root.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.24, 8), M("#2c4a52"));
      cap.position.set(x, deckY + 2.86, z);
      root.add(cap);
      lampTops.push(new THREE.Vector3(x, deckY + 2.55, z));
    }
  }
  const bulbColors = ["#ffd34d", "#ff7ba9", "#4dd8ff", "#8aff80"];
  const bulbMats = bulbColors.map((c) => createGlowMaterial(c, { intensity: 1.4 }));
  for (let i = 0; i < lampTops.length - 1; i++) {
    const a = lampTops[i], b = lampTops[i + 1];
    if(i===lampTops.length-2)continue; // Leave the bait-shack fascia clear of the string lights.
    const pts = [];
    for (let t = 0; t <= 1.001; t += 0.08) {
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * 0.55;
      pts.push(p);
    }
    for (let j = 0; j < pts.length - 1; j++) {
      root.add(beam(pts[j], pts[j + 1], 0.018, M("#2c3138")));
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 7, 6),
        bulbMats[(i + j) % bulbMats.length]
      );
      bulb.position.copy(pts[j + 1]).y -= 0.1;
      root.add(bulb);
    }
  }

  // fishing stuff: bait shack, rods, buckets, crates, cooler, benches
  const shack = createWorldBox(2.6, 1.9, 2.0, M("#6fb3a8"));
  shack.position.set(7.6, deckY + 0.95, -1.45);
  root.add(shack);
  const shackRoof = createWorldBox(2.95, 0.16, 2.35, M("#8a5f3a"));
  shackRoof.position.set(7.6, deckY + 1.98, -1.45);
  shackRoof.rotation.z = 0.06;
  root.add(shackRoof);
  const baitTex = signTexture("BAIT & TACKLE", "#f7edd0", "#c22e3e", 1024, 170);
  const baitGlowTex = signTexture("BAIT & TACKLE", "#000000", "#ff3355", 1024, 170);
  textures.push(baitTex, baitGlowTex);
  const baitFace = createGlowMaterial("#ffffff", {
    map: baitTex, emissiveMap: baitGlowTex, emissive: "#ffffff", intensity: 1.5, flicker: true,
  });
  const baitSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.42, 0.08),
    [M("#f7edd0"), M("#f7edd0"), M("#f7edd0"), M("#f7edd0"), baitFace, M("#f7edd0")]
  );
  baitSign.position.set(7.6, deckY + 2.55, -0.20);
  root.add(baitSign);
  for(const x of [6.78,8.42]) {
    const bracket=createWorldBox(.08,.52,.18,M("#8a5f3a"));
    bracket.position.set(x,deckY+2.17,-.31);
    root.add(bracket);
  }
  const shackWin = createWorldBox(1.5, 0.75, 0.08, createGlowMaterial("#22384a", { emissive: "#ffb45e", intensity: 0.65 }));
  shackWin.position.set(7.6, deckY + 1.0, -0.42);
  root.add(shackWin);

  const rodSpots = [[1.6, 2.35], [4.4, 2.35], [8.3, 2.35], [-8.2, -2.35]];
  for (const [x, z] of rodSpots) {
    const dir = z > 0 ? 1 : -1;
    root.add(beam(
      new THREE.Vector3(x, deckY + 0.55, z),
      new THREE.Vector3(x + 0.35, deckY + 2.1, z + dir * 1.15), 0.028, M("#3a4048")
    ));
    root.add(beam(
      new THREE.Vector3(x + 0.35, deckY + 2.1, z + dir * 1.15),
      new THREE.Vector3(x + 0.4, deckY - 0.35, z + dir * 1.7), 0.01, M("#e8ecf0")
    ));
    const bucket = cyl(0.24, 0.19, 0.42, M("#e03428"), 10);
    bucket.position.set(x - 0.55, deckY + 0.21, z - dir * 0.35);
    root.add(bucket);
    const cooler = createWorldBox(0.62, 0.42, 0.42, M("#f2f0e8"));
    cooler.position.set(x + 0.75, deckY + 0.21, z - dir * 0.4);
    root.add(cooler);
    const coolerLid = createWorldBox(0.66, 0.1, 0.46, M("#2c6ea8"));
    coolerLid.position.set(x + 0.75, deckY + 0.47, z - dir * 0.4);
    root.add(coolerLid);
  }
  for (const [x, z] of [[5.9, -2.1], [6.45, -2.1], [6.18, -2.1]]) {
    const crate = createWorldBox(0.52, 0.4, 0.52, M("#b07a45"));
    crate.position.set(x, deckY + 0.2 + (x > 6.1 && x < 6.3 ? 0.42 : 0), z);
    root.add(crate);
  }
  for (const x of [-0.4, 3.4, 5.6]) {
    const benchSeat = createWorldBox(1.5, 0.09, 0.45, M("#8a5f3a"));
    benchSeat.position.set(x, deckY + 0.48, 1.75);
    root.add(benchSeat);
    const benchBack = createWorldBox(1.5, 0.42, 0.08, M("#8a5f3a"));
    benchBack.position.set(x, deckY + 0.78, 1.52);
    root.add(benchBack);
    for (const dx of [-0.6, 0.6]) {
      const leg = createWorldBox(0.09, 0.48, 0.4, M("#5d646c"));
      leg.position.set(x + dx, deckY + 0.24, 1.75);
      root.add(leg);
    }
  }
  // life ring on a post + seagull posts in the water
  const ringPost = cyl(0.06, 0.07, 1.6, M("#e8e4da"), 7);
  ringPost.position.set(0.9, deckY + 0.8, 2.45);
  root.add(ringPost);
  const lifeRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.11, 8, 18), M("#f4f2ea"));
  lifeRing.position.set(0.9, deckY + 1.25, 2.45);
  root.add(lifeRing);
  for (const [x, z] of [[-7.5, 6.5], [3.5, 7.5], [8.8, 5.8]]) {
    const post = cyl(0.13, 0.16, 1.5, M("#6a4a2e"), 7);
    post.position.set(x, 0.45, z);
    root.add(post);
    const gullBody = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), M("#f4f6f8"));
    gullBody.scale.set(1.35, 0.85, 0.9);
    gullBody.position.set(x, 1.32, z);
    root.add(gullBody);
    const gullHead = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), M("#f4f6f8"));
    gullHead.position.set(x + 0.24, 1.5, z);
    root.add(gullHead);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 6), M("#f28c28"));
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(x + 0.42, 1.48, z);
    root.add(beak);
  }
  return root;
}

function buildLighthouse(recipe, textures) {
  const root = new THREE.Group();
  const H = 11.5;
  // rocky point (no sand/water ground slabs: the map's own beach and
  // water tiling shows through)
  for (let i = 0; i < 9; i++) {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55 + (i % 3) * 0.3, 0),
      M(i % 2 ? "#8a8f96" : "#747a82")
    );
    const a = (i / 9) * Math.PI * 2;
    rock.position.set(Math.cos(a) * 3.1, 0.25, Math.sin(a) * 3.1 + 0.8);
    rock.rotation.set(i, i * 2.1, i * 0.7);
    rock.castShadow = true;
    root.add(rock);
  }
  // striped tapered tower
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const y1 = (i / bands) * H;
    const rBottom = 1.75 - (i / bands) * 0.62;
    const rTop = 1.75 - ((i + 1) / bands) * 0.62;
    const band = cyl(rTop, rBottom, H / bands + 0.02, M(i % 2 ? "#f4f1e6" : "#c22e3e"), 18);
    band.position.y = y1 + H / bands / 2;
    root.add(band);
  }
  for (let i = 0; i < 4; i++) {
    const y = 2.4 + i * 2.6;
    const r = 1.75 - (y / H) * 0.62;
    const win = createWorldBox(0.42, 0.66, 0.12, M("#22384a"));
    win.position.set(0, y, r - 0.02);
    root.add(win);
    const winFrame = createWorldBox(0.54, 0.1, 0.13, M("#f4f1e6"));
    winFrame.position.set(0, y + 0.38, r - 0.02);
    root.add(winFrame);
  }
  const door = createWorldBox(0.78, 1.55, 0.14, M("#2c4a52"));
  door.position.set(0, 0.78, 1.72);
  root.add(door);
  // gallery + lamp room
  const gallery = cyl(1.62, 1.35, 0.32, M("#2c3138"), 18);
  gallery.position.y = H + 0.16;
  root.add(gallery);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const post = createWorldBox(0.05, 0.62, 0.05, M("#2c3138"));
    post.position.set(Math.cos(a) * 1.52, H + 0.62, Math.sin(a) * 1.52);
    root.add(post);
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.035, 6, 36), M("#2c3138"));
  rail.rotation.x = Math.PI / 2;
  rail.position.y = H + 0.92;
  root.add(rail);
  const lampGlass = cyl(0.92, 0.92, 1.25, M("#ffe9a8"), 12);
  lampGlass.position.y = H + 0.95;
  root.add(lampGlass);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mullion = createWorldBox(0.09, 1.25, 0.09, M("#2c3138"));
    mullion.position.set(Math.cos(a) * 0.92, H + 0.95, Math.sin(a) * 0.92);
    root.add(mullion);
  }
  const lampCore = cyl(0.4, 0.5, 0.85, M("#fff6d8"), 10);
  lampCore.position.y = H + 0.95;
  root.add(lampCore);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.15, 14), M("#c22e3e"));
  roof.position.y = H + 2.15;
  roof.castShadow = true;
  root.add(roof);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), M("#2c3138"));
  finial.position.y = H + 2.85;
  root.add(finial);

  // keeper cottage
  const cottage = createWorldBox(3.6, 1.9, 2.8, M("#f4f1e6"));
  cottage.position.set(4.6, 0.95, -1.6);
  root.add(cottage);
  const cottageRoof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.25, 4), M("#c22e3e"));
  cottageRoof.rotation.y = Math.PI / 4;
  cottageRoof.scale.set(1.15, 1, 0.92);
  cottageRoof.position.set(4.6, 2.52, -1.6);
  cottageRoof.castShadow = true;
  root.add(cottageRoof);
  for (const dx of [-1.05, 1.05]) {
    const win = createWorldBox(0.66, 0.8, 0.1, M("#22384a"));
    win.position.set(4.6 + dx, 1.15, -0.16);
    root.add(win);
  }
  const cDoor = createWorldBox(0.72, 1.45, 0.1, M("#2c6ea8"));
  cDoor.position.set(4.6, 0.73, -0.16);
  root.add(cDoor);
  const p1 = palm(3.4, 0.14);
  p1.position.set(-4.3, 0, 2.2);
  root.add(p1);
  const p2 = palm(2.9, -0.12);
  p2.position.set(6.9, 0, 1.8);
  root.add(p2);
  return root;
}

function buildArena(recipe, textures) {
  const root = new THREE.Group();
  root.userData.supportSize = [19, 13];
  const plaza = createGroundPad(24, 0.14, 17, M("#cfc8b8"));
  plaza.position.y = -0.07;
  root.add(plaza);
  // oval bowl: stacked elliptical tiers
  const tiers = [
    [9.6, 6.4, 1.7, "#e8e4da"],
    [9.25, 6.05, 1.6, "#d8dce0"],
    [8.9, 5.7, 1.6, "#e8e4da"],
    [8.55, 5.35, 1.5, "#c9ced1"],
  ];
  let y = 0;
  for (const [rx, rz, h, color] of tiers) {
    const tier = cyl(1, 1.04, h, M(color), 36);
    tier.scale.set(rx, 1, rz);
    tier.position.y = y + h / 2;
    root.add(tier);
    y += h;
  }
  // glass band around the middle
  const glassBand = cyl(1.005, 1.005, 1.05, M("#2c5a6e"), 36);
  glassBand.scale.set(9.28, 1, 6.08);
  glassBand.position.y = 2.55;
  root.add(glassBand);
  // roof disc + crown ring
  const roof = cyl(1, 1, 0.5, M("#f4f2ea"), 36);
  roof.scale.set(8.7, 1, 5.5);
  roof.position.y = y + 0.25;
  root.add(roof);
  const crown = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 8, 48), M("#2ec8c0"));
  crown.rotation.x = Math.PI / 2;
  crown.scale.set(8.7, 5.5, 1);
  crown.position.y = y + 0.55;
  root.add(crown);
  const roofCore = cyl(1, 1, 0.85, M("#d8dce0"), 24);
  roofCore.scale.set(3.6, 1, 2.3);
  roofCore.position.y = y + 0.85;
  root.add(roofCore);
  // SAHARA sign band on the front
  const signTex = signTexture("SAHARA ARENA", "#123a4a", "#4dd8ff", 1400, 190);
  const signGlowTex = signTexture("SAHARA ARENA", "#000000", "#4dd8ff", 1400, 190);
  textures.push(signTex, signGlowTex);
  const signFace = createGlowMaterial("#ffffff", {
    map: signTex, emissiveMap: signGlowTex, emissive: "#ffffff", intensity: 1.6,
  });
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 1.05, 0.22),
    [M("#123a4a"), M("#123a4a"), M("#123a4a"), M("#123a4a"), signFace, M("#123a4a")]
  );
  sign.position.set(0, 4.65, 6.08);
  root.add(sign);
  // entrance: glass front, canopy, stairs, ticket windows
  const entrance = createWorldBox(6.4, 2.5, 0.5, M("#22384a"));
  entrance.position.set(0, 1.25, 6.15);
  root.add(entrance);
  for (let i = 0; i < 7; i++) {
    const mullion = createWorldBox(0.1, 2.5, 0.54, M("#e8ecf0"));
    mullion.position.set(-3 + i, 1.25, 6.15);
    root.add(mullion);
  }
  const canopy = createWorldBox(7.6, 0.2, 1.7, M("#2ec8c0"));
  canopy.position.set(0, 2.75, 6.7);
  root.add(canopy);
  for (let i = 0; i < 3; i++) {
    const step = createWorldBox(7.2 - i * 0.5, 0.22, 0.85, M("#b8bcc0"));
    step.position.set(0, 0.11 + i * 0.2, 7.6 - i * 0.42);
    root.add(step);
  }
  // banners + palms + flag poles on the plaza
  const bannerColors = ["#e03428", "#2ec8c0", "#f2c230"];
  [-5.9, -4.3, 4.3, 5.9].forEach((x, i) => {
    const pole = cyl(0.05, 0.06, 4.6, M("#9aa39b"), 7);
    pole.position.set(x, 2.3, 7.4);
    root.add(pole);
    const banner = createWorldBox(0.72, 1.9, 0.05, M(bannerColors[i % 3]));
    banner.position.set(x + 0.4, 3.5, 7.4);
    root.add(banner);
  });
  for (const x of [-10.6, -8.9, 8.9, 10.6]) {
    const p = palm(3.5, x < 0 ? 0.13 : -0.13);
    p.position.set(x, 0, 5.2);
    root.add(p);
  }
  for (const x of [-3.4, 3.4]) {
    const hedge = createWorldBox(3.4, 0.55, 0.6, M("#2e7d46"));
    hedge.position.set(x, 0.28, 7.9);
    root.add(hedge);
  }
  return root;
}

function buildOceanView(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const w = 8.6, d = 4.8, floors = 4, floorH = 1.5, h = floors * floorH;
  root.userData.supportSize = [w, d];
  // Sand pad: deep front strip (pool/palms), thin 0.8 back strip.
  const sand = createGroundPad(w + 6, 0.12, d + 5.1, M("#eed9a4"));
  sand.position.set(0, -0.06, 1.75);
  root.add(sand);
  // facade texture: cream stucco, pink bands, eyebrow windows
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 0, 512, 512);
  const cols = 6;
  const fh = 512 / floors;
  // Emissive twin for the night interior-lights system (30% lit windows,
  // warm vs white, lobby mostly warm -- same recipe as houses/hotels).
  const ec = document.createElement("canvas");
  ec.width = 512; ec.height = 512;
  const ectx = ec.getContext("2d");
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, 512, 512);
  const litWindow = (x, y, w, h, lobby = false) => {
    if (Math.random() >= (lobby ? 0.7 : 0.3)) return;
    ectx.fillStyle = lobby || Math.random() < 0.5 ? "#f0b868" : "#dce8ff";
    ectx.fillRect(x, y, w, h);
  };
  for (let f = 0; f < floors; f++) {
    const yTop = f * fh;
    ctx.fillStyle = pal.roofTrim;
    ctx.fillRect(0, yTop + fh - 8, 512, 8);
    for (let col = 0; col < cols; col++) {
      const cx = col * (512 / cols);
      if (f === floors - 1) {
        ctx.fillStyle = "#2c5a6e";
        ctx.fillRect(cx + 12, yTop + fh * 0.22, 512 / cols - 24, fh * 0.7);
        litWindow(cx + 12, yTop + fh * 0.22, 512 / cols - 24, fh * 0.7, true);
      } else {
        ctx.fillStyle = pal.roofTrim;
        ctx.fillRect(cx + 14, yTop + fh * 0.16, 512 / cols - 28, 9);
        ctx.fillStyle = "#2c5a6e";
        ctx.fillRect(cx + 22, yTop + fh * 0.32, 512 / cols - 44, fh * 0.5);
        litWindow(cx + 22, yTop + fh * 0.32, 512 / cols - 44, fh * 0.5);
        ctx.fillStyle = shadeHex("#2c5a6e", 0.18);
        ctx.fillRect(cx + 22, yTop + fh * 0.32, 512 / cols - 44, 7);
      }
    }
  }
  const frontTex = new THREE.CanvasTexture(c);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.magFilter = THREE.NearestFilter;
  const frontEmissive = new THREE.CanvasTexture(ec);
  frontEmissive.colorSpace = THREE.SRGBColorSpace;
  frontEmissive.magFilter = THREE.NearestFilter;
  textures.push(frontTex, frontEmissive);
  const frontMat = createPixelMaterial(frontTex, {
    emissive: 0xffffff,
    emissiveMap: frontEmissive,
    emissiveIntensity: 0,
  });
  frontMat.userData.nightWindowGlow = true;
  const sideMat = M(shadeHex(pal.wall, -0.04));
  const roofMat = M(shadeHex(pal.wall, -0.08));
  const main = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [sideMat, sideMat, roofMat, roofMat, frontMat, frontMat]
  );
  main.position.y = h / 2;
  main.castShadow = true;
  root.add(main);
  // Facade detail so the block is not a flat box: plinth, floor ledges,
  // pilasters between window columns, eyebrow ledges, neon cornice.
  const neonMat = createNeonMaterial("#ff2e88");
  const bulbMat = createBulbMaterial("#ffd9a0");
  const trimMat = M(pal.roofTrim);
  const detailWallMat = M(shadeHex(pal.wall, -0.045));
  const detailBox = (bw, bh, bd, mat, x, y, z) => {
    const m = createWorldBox(bw, bh, bd, mat);
    m.position.set(x, y, z);
    root.add(m);
  };
  detailBox(w + 0.26, 0.34, d + 0.26, trimMat, 0, 0.17, 0);
  detailBox(w + 0.3, 0.18, d + 0.3, trimMat, 0, h + 0.04, 0);
  addNeonStrip(root, neonMat, w + 0.34, 0.055, 0.055, 0, h + 0.15, d / 2 + 0.16);
  addNeonStrip(root, neonMat, w + 0.34, 0.055, 0.055, 0, h + 0.15, -d / 2 - 0.16);
  addNeonStrip(root, neonMat, 0.055, 0.055, d + 0.34, w / 2 + 0.16, h + 0.15, 0);
  addNeonStrip(root, neonMat, 0.055, 0.055, d + 0.34, -w / 2 - 0.16, h + 0.15, 0);
  for (let f = 1; f < floors; f++) {
    const y = f * floorH;
    detailBox(w + 0.14, 0.07, 0.1, trimMat, 0, y, d / 2 + 0.03);
    detailBox(w + 0.14, 0.07, 0.1, trimMat, 0, y, -d / 2 - 0.03);
    detailBox(0.1, 0.07, d + 0.14, trimMat, w / 2 + 0.03, y, 0);
    detailBox(0.1, 0.07, d + 0.14, trimMat, -w / 2 - 0.03, y, 0);
  }
  const colW = w / cols;
  for (let i = 0; i <= cols; i++) {
    const x = -w / 2 + i * colW;
    detailBox(0.15, h, 0.09, detailWallMat, x, h / 2, d / 2 + 0.025);
    detailBox(0.15, h, 0.09, detailWallMat, x, h / 2, -d / 2 - 0.025);
  }
  for (let f = 1; f < floors; f++) {
    for (let col = 0; col < cols; col++) {
      detailBox(colW * 0.66, 0.06, 0.2, trimMat, -w / 2 + (col + 0.5) * colW, f * floorH + floorH * 0.74, d / 2 + 0.08);
    }
  }
  // central stepped tower (the Ocean View silhouette)
  const towerW = 2.3;
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(towerW, h + 2.1, d * 0.72),
    [sideMat, sideMat, roofMat, roofMat, frontMat, frontMat]
  );
  tower.position.set(0, (h + 2.1) / 2, 0.35);
  tower.castShadow = true;
  root.add(tower);
  const towerCap = createWorldBox(towerW + 0.35, 0.4, d * 0.72 + 0.35, M(pal.roofTrim));
  towerCap.position.set(0, h + 2.3, 0.35);
  root.add(towerCap);
  const towerTop = createWorldBox(1.2, 0.75, 1.2, M(pal.wall));
  towerTop.position.set(0, h + 2.85, 0.35);
  root.add(towerTop);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.9, 4), M(pal.roofTrim));
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, h + 3.65, 0.35);
  spire.castShadow = true;
  root.add(spire);
  // parapet steps on the wings
  for (const side of [-1, 1]) {
    const step = createWorldBox(2.6, 0.42, d * 0.7, M(pal.wall));
    step.position.set(side * (w / 2 - 1.5), h + 0.21, -0.3);
    root.add(step);
    // Project the trim 4 cm beyond both walls so it cannot depth-fight the facade.
    const pylon = createWorldBox(0.58, h + 0.6, 0.58, M(pal.wall));
    pylon.position.set(side * (w / 2 - 0.25), (h + 0.6) / 2, d / 2 - 0.25);
    root.add(pylon);
    const pylonCap = createWorldBox(0.64, 0.22, 0.64, M(pal.roofTrim));
    pylonCap.position.set(side * (w / 2 - 0.25), h + 0.71, d / 2 - 0.25);
    root.add(pylonCap);
  }
  // Neon sign (emissive twin) + entrance canopy with bulbs
  const signTex = signTexture("OCEAN VIEW", pal.signBg, pal.signText, 1300, 180);
  const signGlowTex = signTexture("OCEAN VIEW", "#000000", "#ff2e88", 1300, 180);
  textures.push(signTex, signGlowTex);
  const signFace = createGlowMaterial("#ffffff", {
    map: signTex, emissiveMap: signGlowTex, emissive: "#ffffff", intensity: 1.6,
  });
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, 0.64, 0.18),
    [M(pal.signBg), M(pal.signBg), M(pal.signBg), M(pal.signBg), signFace, M(pal.signBg)]
  );
  sign.position.set(0, h + 1.15, 0.35 + d * 0.36 + 0.12);
  root.add(sign);
  addNeonStrip(root, neonMat, towerW + 0.42, 0.055, 0.055, 0, h + 2.52, 0.35 + d * 0.36 + 0.2);
  const canopy = createWorldBox(2.6, 0.16, 1.25, M(pal.roofTrim));
  canopy.position.set(0, floorH * 1.02, d / 2 + 0.62);
  root.add(canopy);
  addNeonStrip(root, neonMat, 2.66, 0.06, 0.06, 0, floorH * 1.02 + 0.04, d / 2 + 1.27);
  addBulbRow(root, bulbMat, [-1.15, floorH * 1.02 - 0.16, d / 2 + 1.18], [1.15, floorH * 1.02 - 0.16, d / 2 + 1.18], 9, { r: 0.05 });
  for (const dx of [-1.15, 1.15]) {
    const col = cyl(0.07, 0.07, floorH, M("#e8e4da"), 7);
    col.position.set(dx, floorH / 2, d / 2 + 1.1);
    root.add(col);
  }
  // pool + palms in front
  const poolDeckBox = createWorldBox(5.4, 0.16, 2.7, M("#e8e0cc"));
  poolDeckBox.position.set(-1.2, 0.08, d / 2 + 2.5);
  root.add(poolDeckBox);
  const poolWater = createWorldBox(4.6, 0.18, 2.0, createGlowMaterial("#25c2d8", { emissive: "#18b8d8", intensity: 0.55 }));
  poolWater.position.set(-1.2, 0.1, d / 2 + 2.5);
  root.add(poolWater);
  for (let i = 0; i < 3; i++) {
    const chair = createWorldBox(0.42, 0.09, 0.95, M("#f2f0e8"));
    chair.position.set(-3.2 + i * 1.1, 0.22, d / 2 + 3.95);
    root.add(chair);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.28, 8), M(i % 2 ? "#f27bb5" : "#2ec8c0"));
    umb.position.set(-2.85 + i * 1.1, 1.05, d / 2 + 3.95);
    umb.castShadow = true;
    root.add(umb);
    const pole = createWorldBox(0.045, 0.9, 0.045, M("#e8e4da"));
    pole.position.set(-2.85 + i * 1.1, 0.6, d / 2 + 3.95);
    root.add(pole);
  }
  const hedge = createWorldBox(w + 1.2, 0.55, 0.5, M("#2e7d46"));
  hedge.position.set(0, 0.28, d / 2 + 1.55);
  root.add(hedge);
  for (const x of [-w / 2 - 0.8, -2.9, 3.1, w / 2 + 0.8]) {
    const p = palm(3.3, x < 0 ? 0.13 : -0.11);
    p.position.set(x, 0, d / 2 + 2.1);
    root.add(p);
    addBulbRow(root, bulbMat, [x, 0.16, d / 2 + 1.82], [x, 0.16, d / 2 + 1.82], 1, { r: 0.07 });
  }
  return root;
}

export function buildLandmark(recipe, textures) {
  const variant = recipe.landmark?.variant || "ferrisPier";
  if (variant === "lighthouse") return buildLighthouse(recipe, textures);
  if (variant === "arena") return buildArena(recipe, textures);
  if (variant === "oceanView") return buildOceanView(recipe, textures);
  return buildFerrisPier(recipe, textures);
}
