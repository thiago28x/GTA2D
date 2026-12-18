import { parrot, anchorBadge } from "../bar-emblems.js";
import * as THREE from "three";
import {
  createSidingTexture,
  createThatchTexture,
  createCorrugatedTexture,
  createPatchedCorrugatedTexture,
  createWoodPlankTexture,
  createDrivewayTexture,
  createConcreteTexture,
  createPixelMaterial,
} from "../textures.js";
import { createWorldBox, createGroundPad, createHipRoof, createGableRoof, createLeanToRoof } from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRooftopSign,
  createStreetlight,
  createRoofVent,
  createTrashCan,
  createPottedShrub,
  createPicnicTable,
  createBarrel,
  createCrateStack,
  createNeonMaterial,
  createBulbMaterial,
  addNeonStrip,
  addBulbRow,
} from "../props.js";
import { createPalm, createLeafyTree } from "../shop-exterior.js";

// Three Key Lento dive bars, from real Florida Keys references:
//  - tikiBar: open-air thatched hut, counter + stools, totem poles, sand patio
//  - neonBar: stucco dive, scalloped neon awning, big rooftop neon sign
//  - fishBar: weathered wood-plank fish shack, porch, buoys, fish on a pole
// All sit at the back of a parcel with a small front lot (drivable, collider
// is the building only — see shared/island-layout.js).

function box(parent, w, h, d, mat, x, y, z, ry = 0) {
  const m = createWorldBox(w, h, d, mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  parent.add(m);
  return m;
}

function cyl(parent, rTop, rBot, h, mat, x, y, z, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function frameSign(group, width, height, mat) {
  for (const s of [-1, 1]) {
    box(group, width + .14, .085, .18, mat, 0, .18 + height * (.5 + s*.5), 0);
    box(group, .085, height, .18, mat, s * (width/2 + .025), .18 + height/2, 0);
  }
}

function lifeRing(parent, x, y, z) {
  const red = createPixelMaterial("#ed4938");
  const ivory = createPixelMaterial("#ffe5b2");
  for (let i = 0; i < 8; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(.38, .11, 6, 5, Math.PI/4), i % 2 ? ivory : red);
    arc.rotation.z = (i - .5) * Math.PI/4;
    arc.position.set(x, y, z);
    parent.add(arc);
  }
}

/** Parcel: lot pad + stall lines + sidewalk + palms + string lights. */
function buildParcel(root, cfg, { lotColor, sand = false, withCurb = true }) {
  const lotW = cfg.lotWidth;
  const lotD = cfg.lotDepth;
  const lotMat = createPixelMaterial(createDrivewayTexture(lotColor, cfg.seed || 7));
  const lot = createGroundPad(lotW, 0.1, lotD, lotMat, 2.4);
  lot.position.y = 0.05;
  lot.userData.parking = true;
  root.add(lot);
  if (withCurb) {
    const curb = createGroundPad(lotW + 0.5, 0.07, lotD + 0.5, createPixelMaterial(createConcreteTexture("#c9bfa8", 3)), 2.4);
    curb.position.y = 0.035;
    curb.userData.parking = true;
    root.add(curb);
  }

  // Nose-in stalls along the street edge (front), entry gap in the middle.
  const stalls = cfg.stalls || 5;
  const lineMat = createPixelMaterial("#f2ead2");
  const stallW = 2.6;
  const totalW = stalls * stallW;
  for (let i = 0; i <= stalls; i++) {
    const x = -totalW / 2 + i * stallW;
    const line = createGroundPad(0.14, 0.02, 4.4, lineMat, 1);
    line.position.set(x, 0.11, lotD / 2 - 2.4);
    line.userData.parking = true;
    root.add(line);
  }
  if (!sand) {
    for (let i = 0; i < stalls; i++) {
      const x = -totalW / 2 + stallW * (i + 0.5);
      box(root, 1.7, 0.16, 0.22, createPixelMaterial("#b8b0a0"), x, 0.18, lotD / 2 - 4.45);
    }
  }
  // String lights across the patio on two poles.
  const poleMat = createPixelMaterial("#5e4630");
  for (const sx of [-lotW / 2 + 0.9, lotW / 2 - 0.9]) {
    cyl(root, 0.07, 0.09, 3.4, poleMat, sx, 1.7, lotD / 2 - 4.55);
  }
  const wire = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) =>
    new THREE.Vector3((lotW - 1.8) * (i/8 - .5), 3.35 - Math.sin(i*Math.PI/8)*.55, lotD/2 - 4.55)));
  root.add(new THREE.Mesh(new THREE.TubeGeometry(wire, 16, .024, 4), poleMat));
  addBulbRow(root, createBulbMaterial("#ffcf72"),
    [-lotW / 2 + 0.9, 3.35, lotD / 2 - 4.55], [lotW / 2 - 0.9, 3.35, lotD / 2 - 4.55],
    17, { r: 0.105, sag: 0.55 });
  // Palms at the street corners (crown radius ~1.7: back corners clipped
  // every roof), streetlight + trash just inside them.
  for (const sx of [-lotW / 2 + 0.85, lotW / 2 - 0.85]) {
    const palm = createPalm(1.05, sx < 0 ? 0.14 : -0.14);
    palm.position.set(sx, 0, lotD / 2 - 0.85);
    root.add(palm);
  }
  const lamp = createStreetlight();
  lamp.position.set(lotW / 2 - 2.7, 0, lotD / 2 - 0.8);
  root.add(lamp);
  const trash = createTrashCan("#2e5c4e");
  trash.position.set(-lotW / 2 + 2.7, 0, lotD / 2 - 0.8);
  root.add(trash);
}

function finish(root, cfg, shopZ) {
  root.userData.fitFoundation = true;
  root.userData.supportSize = [cfg.width, cfg.depth, 0, shopZ];
  root.traverse((m) => { if (m.userData.groundPad) m.userData.parking = true; });
  return root;
}

function shopZFor(cfg) {
  return -cfg.lotDepth / 2 + 0.3 + cfg.depth / 2;
}

/** Salty Parrot — open-air tiki hut. */
export function buildTikiBar(recipe) {
  const cfg = { seed: recipe.seed, ...recipe.bar };
  const root = new THREE.Group();
  buildParcel(root, cfg, { lotColor: "#e3d3a8", sand: true, withCurb: false });
  const w = cfg.width, d = cfg.depth, shopZ = shopZFor(cfg);
  const hut = new THREE.Group();
  hut.position.z = shopZ;
  root.add(hut);

  const woodMat = createPixelMaterial(createWoodPlankTexture("#8a6a44", 11));
  const darkWood = createPixelMaterial("#5e4630");
  const bambooMat = createPixelMaterial(createWoodPlankTexture("#c2a05e", 12));
  // Octagonal hut: 8 posts on a circle, arc counter, cone thatch roof.
  const R = 4.9;
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.9, R + 1.0, 0.24, 8), woodMat);
  deck.rotation.y = Math.PI / 8;
  deck.position.y = 0.16;
  deck.receiveShadow = true;
  hut.add(deck);
  const postAt = (i, r = R) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return [Math.sin(a) * r, Math.cos(a) * r, a];
  };
  for (let i = 0; i < 8; i++) {
    const [px, pz] = postAt(i);
    cyl(hut, 0.14, 0.16, 3.2, darkWood, px, 1.85, pz);
  }
  // Bamboo wall panels around the back half, leaving the three counter bays open.
  for (let i = 1; i < 6; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
    const panel = box(hut, 3.55, 2.45, 0.16, bambooMat, Math.sin(a) * (R - 0.12), 1.5, Math.cos(a) * (R - 0.12));
    panel.rotation.y = a;
  }
  // Cone thatch roof with a cap finial.
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(R + 1.55, 2.7, 8),
    createPixelMaterial(createThatchTexture("#c18a48", cfg.seed)),
  );
  roof.rotation.y = Math.PI / 8;
  roof.position.y = 3.35 + 1.35;
  roof.castShadow = true;
  roof.receiveShadow = true;
  hut.add(roof);
  // A dark fringe under the straw.
  const fringe = cyl(hut, R + 1.49, R + 1.55, .2, darkWood, 0, 3.27, 0, 8);
  fringe.rotation.y = Math.PI / 8;
  cyl(hut, 0.1, 0.16, 0.7, darkWood, 0, 6.25, 0);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), createPixelMaterial("#c22e3e"));
  finial.position.y = 6.7;
  hut.add(finial);
  // Sign board hung on the front eave.
  const sign = createRooftopSign({
    text: cfg.signText, width: 6.2, height: 1.05,
    bgColor: "#1f6a4a", textColor: "#ffd94a", borderColor: "#0f3d2a", neonColor: "#7ee65a",
  });
  sign.group.position.set(0, 3.3, R + 1.05);
  sign.group.rotation.x = -0.18;
  frameSign(sign.group, 6.2, 1.05, createPixelMaterial("#eeac42"));
  const bird = parrot();
  bird.position.set(-2.65, 2.08, .14);
  sign.group.add(bird);
  hut.add(sign.group);
  // Arc counter across the front three segments + stools around it.
  for (let i = -1; i <= 1; i++) {
    const a = i * (Math.PI / 4);
    const seg = box(hut, 3.3, 1.05, 0.7, bambooMat, Math.sin(a) * (R - 1.05), 0.8, Math.cos(a) * (R - 1.05));
    seg.rotation.y = a;
    const top = box(hut, 3.45, 0.1, 0.95, darkWood, Math.sin(a) * (R - 1.05), 1.37, Math.cos(a) * (R - 1.05));
    top.rotation.y = a;
  }
  const stoolMat = createPixelMaterial("#d7533d");
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 3 + i * (Math.PI / 9);
    const sx = Math.sin(a) * (R - 0.15), sz = Math.cos(a) * (R - 0.15);
    cyl(hut, 0.3, 0.3, 0.1, stoolMat, sx, 0.92, sz, 12);
    cyl(hut, 0.06, 0.06, 0.85, darkWood, sx, 0.48, sz);
  }
  addBulbRow(hut, createBulbMaterial("#ffd9a0"),
    [-R + 0.6, 3.2, R - 0.4], [R - 0.6, 3.2, R - 0.4], 13, { r: 0.06, sag: 0.35 });
  // Bottle shelves on the back panels.
  const bottleColors = ["#2e8a5a", "#c22e3e", "#f2c144", "#4688d9", "#e86a9a", "#7ee65a"];
  for (const sy of [1.7, 2.25]) {
    for (let i = 2; i < 5; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
      const shelf = box(hut, 3.2, 0.07, 0.34, darkWood, Math.sin(a) * (R - 0.55), sy, Math.cos(a) * (R - 0.55));
      shelf.rotation.y = a;
      for (let j = 0; j < 6; j++) {
        const off = -1.3 + j * 0.52;
        const bx = Math.sin(a) * (R - 0.55) + Math.cos(a) * off;
        const bz = Math.cos(a) * (R - 0.55) - Math.sin(a) * off;
        cyl(hut, 0.07, 0.08, 0.42, createPixelMaterial(bottleColors[(j + i) % bottleColors.length]), bx, sy + 0.25, bz, 8);
      }
    }
  }
  // Totem poles flanking the patio entrance.
  const totemColors = ["#c22e3e", "#f2c144", "#1f6a4a", "#22262e", "#e86a2a"];
  for (const sx of [-3.4, 3.4]) {
    const tz = shopZ + d / 2 + 3.1;
    for (let i = 0; i < 5; i++) {
      cyl(root, 0.3 - i * 0.02, 0.32 - i * 0.02, 0.62, createPixelMaterial(totemColors[i]), sx, 0.31 + i * 0.62, tz, 10);
    }
    for (const side of [-1, 1]) {
      box(root, .14, .12, .1, createBulbMaterial("#ffcb56"), sx + side*.12, 2.83, tz + .22);
    }
    box(root, .38, .12, .12, darkWood, sx, 2.53, tz + .22);
    cyl(root, .33, .33, .085, createPixelMaterial("#ffe59d"), sx, 1.22, tz);
    box(root, 0.5, 0.14, 0.3, createPixelMaterial("#c22e3e"), sx, 3.25, tz);
  }
  // Tiki torches + picnic tables on the sand.
  for (const sx of [-cfg.lotWidth / 2 + 1.6, cfg.lotWidth / 2 - 1.6]) {
    cyl(root, 0.05, 0.07, 1.7, darkWood, sx, 0.85, shopZ + d / 2 + 1.4);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.5, 8), createNeonMaterial("#ff9a2a"));
    flame.position.set(sx, 1.95, shopZ + d / 2 + 1.4);
    root.add(flame);
  }
  for (const sx of [-4.6, 4.6]) {
    const table = createPicnicTable();
    table.position.set(sx, 0.1, shopZ + d / 2 + 3.4);
    table.rotation.y = sx < 0 ? 0.2 : -0.2;
    root.add(table);
  }
  const barrels = createBarrel({ color: "#7a4a2a" });
  barrels.position.set(-w / 2 - 1.1, 0, shopZ - 1);
  root.add(barrels);
  return finish(root, cfg, shopZ);
}

/** Rusty Anchor — neon dive bar. */
export function buildNeonBar(recipe) {
  const cfg = { seed: recipe.seed, ...recipe.bar };
  const pal = recipe.palette;
  const root = new THREE.Group();
  buildParcel(root, cfg, { lotColor: "#4a4d52" });
  const w = cfg.width, d = cfg.depth, h = cfg.wallHeight, shopZ = shopZFor(cfg);
  const shop = new THREE.Group();
  shop.position.z = shopZ;
  root.add(shop);
  const frontZ = d / 2;

  const wallMat = createPixelMaterial(createSidingTexture(pal.wall, 31));
  const trimMat = createPixelMaterial(pal.roofTrim);
  // L footprint: main block + wing jutting toward the street on the right.
  box(shop, w, h, d, wallMat, 0, h / 2 + 0.1, 0);
  box(shop, w + 0.3, 0.5, d + 0.3, trimMat, 0, h + 0.3, 0); // parapet cap
  box(shop, w + 0.16, 0.55, d + 0.16, createPixelMaterial(pal.awning), 0, h - 0.28, 0); // stripe band
  const wingW = 3.7, wingD = 4.6, wingX = w / 2 - wingW / 2, wingZ = frontZ + wingD / 2 - 1.1;
  box(shop, wingW, h - 0.45, wingD, wallMat, wingX, (h - 0.45) / 2 + 0.1, wingZ);
  box(shop, wingW + 0.3, 0.45, wingD + 0.3, trimMat, wingX, h - 0.12, wingZ);
  box(shop, wingW + 0.16, 0.5, wingD + 0.16, createPixelMaterial(pal.awning), wingX, h - 0.72, wingZ);
  // Wing storefront: wraparound corner windows + neon strip on its roof edge.
  for (const [wx, wz, ry] of [[wingX, wingZ + wingD / 2 + 0.05, 0], [wingX + wingW / 2 + 0.05, wingZ + 0.9, Math.PI / 2]]) {
    const win = createWindow({ width: 2.2, height: 1.5, frameColor: "#f2ead2", glassColor: "#1a2432" });
    win.position.set(wx, 1.38, wz);
    win.rotation.y = ry;
    shop.add(win);
  }
  addNeonStrip(shop, createNeonMaterial("#ff4a9a"), wingW + 0.2, 0.07, 0.07, wingX, h - 0.42, wingZ + wingD / 2 + 0.18);
  addNeonStrip(shop, createNeonMaterial("#2ac8ff"), 0.07, 0.07, wingD + 0.2, wingX + wingW / 2 + 0.18, h - 0.42, wingZ);
  const slab = createGroundPad(w + 0.6, 0.14, d + 0.6, createPixelMaterial(createConcreteTexture("#c9bfa8", 5)), 2);
  slab.position.y = 0.07;
  slab.userData.footing = "slab";
  shop.add(slab);

  // A recessed roof surface, raised coping and exhausts behind the marquee.
  const roofMat = createPixelMaterial(createConcreteTexture(pal.roof, 34));
  box(shop, w - .24, .055, d - .24, roofMat, 0, h + .57, 0);
  box(shop, wingW - .22, .055, wingD - .22, roofMat, wingX, h + .13, wingZ);
  for (const x of [-3.7, -3.05]) {
    const vent = createRoofVent("#8e989a");
    vent.position.set(x, h + .59, -1.82);
    shop.add(vent);
  }
  const coral = createNeonMaterial("#ff527c");
  const aqua = createNeonMaterial("#46e4ee");
  for (const side of [-1, 1]) {
    addNeonStrip(shop, aqua, .09, .1, d + .27, side*(w/2 + .16), h + .32, 0);
  }
  addNeonStrip(shop, coral, w + .32, .1, .09, 0, h + .32, frontZ + .16);
  const badge = anchorBadge();
  badge.position.set(wingX, 1.43, wingZ + wingD/2 + .21);
  shop.add(badge);

  // Big rooftop neon sign.
  const sign = createRooftopSign({
    text: cfg.signText, width: 8.6, height: 1.5,
    bgColor: "#1d2430", textColor: "#ffb02a", borderColor: "#0f141c", neonColor: "#ff8a1e",
  });
  frameSign(sign.group, 8.6, 1.5, coral);
  sign.group.position.set(0, h + 0.62, frontZ - 0.7);
  shop.add(sign.group);
  // Scalloped awning with pink + blue neon outline.
  const awnMat = createPixelMaterial(pal.awning);
  const awning = createLeanToRoof({
    width: w - 4.6, depth: 1.7, slopeDrop: 0.55,
    roofMaterial: awnMat, trimMaterial: trimMat,
  });
  awning.position.set(-1.7, 2.57, frontZ + 0.82);
  shop.add(awning);
  const lightStripe = createPixelMaterial("#68bcb2");
  const stripeWidth = (w - 4.6) / 12;
  for (let i = 0; i < 12; i++) {
    const x = -1.7 + (i - 5.5) * stripeWidth;
    if (i % 2) {
      const stripe = box(shop, stripeWidth, .025, Math.hypot(1.7, .55), lightStripe,
        x, 2.963, frontZ + .82);
      stripe.rotation.x = Math.atan2(.55, 1.7);
    }
    const scallop = new THREE.Mesh(
      new THREE.CylinderGeometry(stripeWidth/2, stripeWidth/2, .095, 10),
      i % 2 ? lightStripe : awnMat,
    );
    scallop.rotation.x = Math.PI / 2;
    scallop.position.set(x, 2.54, frontZ + 1.66);
    shop.add(scallop);
  }
  addNeonStrip(shop, coral, w - 4.5, .09, .09, -1.7, 2.62, frontZ + 1.73);
  addNeonStrip(shop, aqua, w - 4.5, .07, .08, -1.7, 2.49, frontZ + 1.73);

  // Door center, dark windows with neon BAR signs.
  const door = createFrontDoor({ width: 1.3, height: 2.15, doorColor: pal.door, frameColor: "#f2ead2" });
  door.position.set(-1.6, 0.1, frontZ + 0.04);
  shop.add(door);
  for (const sx of [-3.6, 0.4]) {
    const win = createWindow({ width: 2.5, height: 1.5, frameColor: "#f2ead2", glassColor: "#1a2432" });
    win.position.set(sx, 1.38, frontZ + 0.05);
    shop.add(win);
    const neon = createRooftopSign({
      text: sx < 0 ? "OPEN" : "BAR", width: 1.4, height: .54, mounted: true,
      bgColor: "#10161f", textColor: "#2ac8ff", borderColor: "#10161f", neonColor: "#2ac8ff",
    });
    neon.group.position.set(sx, 1.18, frontZ + 0.16);
    shop.add(neon.group);
  }
  for (const sx of [-w / 2 - 0.04, w / 2 + 0.04]) {
    const win = createWindow({ width: 1.3, height: 1.1, frameColor: "#f2ead2", glassColor: "#1a2432" });
    win.position.set(sx, 1.8, 0);
    win.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
    shop.add(win);
  }
  // Rusty anchor prop beside the door.
  const anchorMat = createPixelMaterial("#7a4a30");
  const anchor = new THREE.Group();
  cyl(anchor, 0.09, 0.09, 2.1, anchorMat, 0, 1.05, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 16), anchorMat);
  ring.position.y = 2.35;
  anchor.add(ring);
  box(anchor, 1.15, 0.14, 0.14, anchorMat, 0, 1.82, 0);
  box(anchor, 1.5, 0.14, 0.14, anchorMat, 0, 0.32, 0);
  for (const sx of [-0.72, 0.72]) {
    const fluke = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 8), anchorMat);
    fluke.position.set(sx, 0.55, 0);
    fluke.rotation.z = sx < 0 ? 0.7 : -0.7;
    anchor.add(fluke);
  }
  anchor.position.set(-5.05, 0.1, frontZ + 1.96);
  anchor.scale.setScalar(.88);
  const brass = createPixelMaterial("#d7914b");
  for (const y of [1.35, 1.52]) cyl(anchor, .12, .12, .09, brass, 0, y, 0);
  anchor.rotation.x = -0.12;
  shop.add(anchor);
  // Barrels + crates + shrubs.
  for (const [bx, bz] of [[w / 2 - 0.8, frontZ + 0.9], [w / 2 - 1.6, frontZ + 0.9]]) {
    const b = createBarrel({ color: "#5e6b4a" });
    b.position.set(bx, 0.1, bz);
    shop.add(b);
  }
  const crates = createCrateStack();
  crates.position.set(-w / 2 - 0.9, 0.1, 0.6);
  shop.add(crates);
  for (const sx of [-2.7, -0.5]) {
    const shrub = createPottedShrub();
    shrub.position.set(sx, 0.1, frontZ + 0.75);
    shop.add(shrub);
  }
  return finish(root, cfg, shopZ);
}

/** Snapper Jack — weathered fish-shack bar. */
export function buildFishBar(recipe) {
  const cfg = { seed: recipe.seed, ...recipe.bar };
  const pal = recipe.palette;
  const root = new THREE.Group();
  buildParcel(root, cfg, { lotColor: "#b8a888", sand: true });
  const w = cfg.width, d = cfg.depth, h = cfg.wallHeight, shopZ = shopZFor(cfg);
  const shop = new THREE.Group();
  shop.position.z = shopZ;
  root.add(shop);
  const frontZ = d / 2;

  const wallMat = createPixelMaterial(createWoodPlankTexture(pal.wall, 41));
  const trimMat = createPixelMaterial(pal.roofTrim);
  box(shop, w, h, d, wallMat, 0, h / 2 + 0.1, 0);
  const slab = createGroundPad(w + 0.6, 0.14, d + 0.6, createPixelMaterial(createConcreteTexture("#c9bfa8", 6)), 2);
  slab.position.y = 0.07;
  slab.userData.footing = "slab";
  shop.add(slab);
  // T footprint: perpendicular side wing on the left with its own gable.
  const wingW = 4.4, wingD = 5.2, wingX = -w / 2 - wingW / 2 + 1.6, wingZ = -0.4;
  box(shop, wingW, h - 0.35, wingD, wallMat, wingX, (h - 0.35) / 2 + 0.1, wingZ);
  const wingRoof = createGableRoof({
    width: wingD, depth: wingW, ridgeHeight: 1.25, overhangX: .4, overhangZ: .4,
    roofMaterial: createPixelMaterial(createCorrugatedTexture(pal.roof, 45)),
    trimMaterial: trimMat, gableWallMaterial: wallMat,
  });
  wingRoof.rotation.y = Math.PI / 2;
  wingRoof.position.set(wingX, h - 0.25, wingZ);
  shop.add(wingRoof);
  const wingWin = createWindow({ width: 1.5, height: 1.2, frameColor: "#f2ead2", glassColor: "#22384a" });
  wingWin.position.set(wingX, 1.6, wingZ + wingD / 2 + 0.05);
  shop.add(wingWin);
  // Angled bay window jutting from the front-right corner (chamfered plan).
  const bay = box(shop, 2.3, h - 0.7, 1.5, wallMat, w / 2 - 0.55, (h - 0.7) / 2 + 0.1, frontZ + 0.45);
  bay.rotation.y = -0.6;
  const bayRoof = box(shop, 2.6, 0.16, 1.8, trimMat, w / 2 - 0.55, h - 0.52, frontZ + 0.45);
  bayRoof.rotation.y = -0.6;
  const bayWin = createWindow({ width: 1.7, height: 1.25, frameColor: "#f2ead2", glassColor: "#22384a" });
  bayWin.position.set(w / 2 - 0.1, 1.6, frontZ + 1.05);
  bayWin.rotation.y = -0.6;
  shop.add(bayWin);
  // Corrugated gable roof, rusty patches.
  const roof = createGableRoof({
    width: w, depth: d, ridgeHeight: 1.5, overhangX: .45, overhangZ: .45,
    roofMaterial: createPixelMaterial(createPatchedCorrugatedTexture(pal.roof, "#805044", 42)),
    trimMaterial: trimMat, gableWallMaterial: wallMat,
  });
  roof.position.y = h + 0.1;
  shop.add(roof);
  // Front porch: lean-to roof on posts + deck.
  const deck = createGroundPad(w + 0.8, 0.2, 2.3, createPixelMaterial(createWoodPlankTexture("#8a6a44", 43)), 1.6);
  deck.position.set(0, 0.14, frontZ + 1.1);
  shop.add(deck);
  const porchMetal = createPatchedCorrugatedTexture("#608885", "#915a46", 44);
  porchMetal.repeat.set(.51, .75);
  const porchRoof = createLeanToRoof({
    width: w + 0.7, depth: 2.5, slopeDrop: 0.6,
    roofMaterial: createPixelMaterial(porchMetal),
    trimMaterial: trimMat,
  });
  porchRoof.position.set(0, h - 0.25, frontZ + 1.2);
  shop.add(porchRoof);
  const paint = createPixelMaterial("#f9dfae");
  const red = createPixelMaterial("#c34036");
  box(shop, w + .65, .18, .2, paint, 0, h - .33, frontZ + 2.27);
  for (const px of [-w/2 + .3, -w/6, w/6, w/2 - .3]) {
    const postHeight = h - .57;
    cyl(shop, .09, .11, postHeight, trimMat, px, .24 + postHeight/2, frontZ + 2.25);
    for (const y of [.43, 2.62]) cyl(shop, .132, .132, .22, paint, px, y, frontZ + 2.25);
  }
  for (const side of [-1,1]) {
    const x = side * (w/2 - .3 + w/6) / 2;
    for (const y of [.46, 1.06]) box(shop, w/3 - .3, .1, .12, paint, x, y, frontZ + 2.25);
    lifeRing(shop, x, .88, frontZ + 2.39);
  }
  // Painted sign on the gable + hanging buoys under the porch.
  const sign = createRooftopSign({
    text: cfg.signText, width: 6.8, height: 1.1,
    bgColor: "#f2ead2", textColor: "#a83a2a", borderColor: "#6b4a2f", neonColor: "#ff6a4a",
  });
  frameSign(sign.group, 6.8, 1.1, red);
  sign.group.position.set(0, h + .43, frontZ + .32);
  shop.add(sign.group);
  const buoyColors = ["#e85d52", "#f2c144", "#2ec8c0", "#f2ead2", "#4688d9", "#e86a9a"];
  for (let i = 0; i < 9; i++) {
    const x = -w / 2 + 0.9 + i * ((w - 1.8) / 8);
    const buoy = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), createPixelMaterial(buoyColors[i % buoyColors.length]));
    buoy.scale.y = 1.25;
    buoy.position.set(x, h - 1.05, frontZ + 2.3);
    buoy.castShadow = true;
    shop.add(buoy);
    cyl(shop, .215, .215, .09, paint, x, h - 1.05, frontZ + 2.3);
    cyl(shop, .025, .025, .47, trimMat, x, h - .61, frontZ + 2.3, 6);
  }
  // Door + windows, fishing net on the side wall.
  const door = createFrontDoor({ width: 1.25, height: 2.1, doorColor: pal.door, frameColor: "#f2ead2" });
  door.position.set(-1.9, 0.2, frontZ + 0.04);
  shop.add(door);
  for (const sx of [1.4, 3.9]) {
    const win = createWindow({ width: 1.6, height: 1.25, frameColor: "#f2ead2", glassColor: "#22384a" });
    win.position.set(sx, 1.7, frontZ + 0.05);
    shop.add(win);
  }
  const netMat = createPixelMaterial("#c9bfa8");
  for (let i = 0; i < 7; i++) {
    box(shop, 0.03, 2.0, 0.03, netMat, w / 2 + 0.14, 1.5, -1.5 + i * 0.5);
    box(shop, 0.03, 0.03, 3.0, netMat, w / 2 + 0.14, 0.6 + i * 0.3, 0);
  }
  // Giant snapper on a pole at the lot corner (roadside attraction).
  const poleX = -cfg.lotWidth / 2 + 1.95, poleZ = cfg.lotDepth / 2 - 4.85;
  cyl(root, 0.11, 0.14, 4.6, createPixelMaterial("#6b4a2f"), poleX, 2.3, poleZ);
  const fish = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), createPixelMaterial("#d95b4a"));
  body.scale.set(1.7, 0.85, 0.42);
  body.castShadow = true;
  fish.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), createPixelMaterial("#f2d8c8"));
  belly.scale.set(1.6, 0.7, 0.44);
  belly.position.y = -0.22;
  fish.add(belly);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.95, 4), createPixelMaterial("#b83a2a"));
  tail.rotation.z = -Math.PI / 2;
  tail.scale.z = 0.25;
  tail.position.x = -1.57;
  fish.add(tail);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.7, 4), createPixelMaterial("#b83a2a"));
  fin.scale.z = 0.25;
  fin.position.set(-0.1, 0.85, 0);
  fish.add(fin);
  for (const sz of [-0.34, 0.34]) {
    const side = Math.sign(sz);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(.17, 10, 8), paint);
    iris.position.set(.97, .2, side*.24);
    fish.add(iris);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 8), createPixelMaterial("#14181f"));
    eye.position.set(1.01, .2, side*.365);
    const flipper = box(fish, .62, .2, .09, red, -.22, -.05, sz);
    flipper.rotation.z = .34;
    box(fish, .33, .055, .1, trimMat, 1.22, -.09, side*.16);
    for (const x of [-.62, -.29, .04]) box(fish, .17, .085, .07, paint, x, .32, sz*.87);
    fish.add(eye);
  }
  fish.position.set(poleX, 5.1, poleZ);
  fish.rotation.y = 0.5;
  root.add(fish);
  // Picnic tables, crates, barrels, tree.
  for (const sx of [3.9, -3.9]) {
    const table = createPicnicTable();
    table.position.set(sx, 0.1, shopZ + d / 2 + 4.1);
    table.rotation.y = sx < 0 ? -0.15 : 0.15;
    root.add(table);
  }
  const crates = createCrateStack();
  crates.position.set(w / 2 + 0.9, 0.1, shopZ + 1.2);
  root.add(crates);
  const barrel = createBarrel({ color: "#4688d9" });
  barrel.position.set(-w / 2 - 0.9, 0.1, shopZ + 0.8);
  root.add(barrel);
  const tree = createLeafyTree(1.1);
  tree.position.set(cfg.lotWidth / 2 - 1.15, 0, shopZ + d / 2 + 4.3);
  root.add(tree);
  return finish(root, cfg, shopZ);
}
