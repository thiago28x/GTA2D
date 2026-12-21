import { luxuryEstateSpec } from "../../shared/luxury-estates.js";
import { buildLuxuryEstate } from "./luxuryEstate.js";
import * as THREE from "three";
import { createGroundPad, createWorldBox, createHipRoof, createGableRoof } from "../geometry.js";
import { createPixelMaterial, shadeHex } from "../textures.js";

/**
 * Five gated mansions, medium -> mega. Every one: perimeter wall with
 * iron gate + pillars, big front garden (lawn, driveway, fountain,
 * hedges, palms, topiary), pool with deck, and (large ones) a tennis
 * court. Styles: mediterranean, colonial, spanish, modern glass, mega.
 */
const M = (c) => createPixelMaterial(c);
function darken(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}
function pedimentPrism(w, h, d, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  return m;
}
function cyl(r1, r2, h, mat, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.castShadow = true;
  return m;
}
function palm(height = 3.4, lean = 0.12) {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const t = cyl(0.09, 0.13, height / 5, M("#8a6a4a"), 6);
    t.position.set(Math.sin(lean) * (i + 0.5) * (height / 5), (i + 0.5) * (height / 5), 0);
    t.rotation.z = -lean;
    g.add(t);
  }
  const topX = Math.sin(lean) * height;
  for (let i = 0; i < 8; i++) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.17, 1.85, 4), M("#2e9e4f"));
    const a = (i / 8) * Math.PI * 2;
    frond.position.set(topX + Math.cos(a) * 0.78, height + 0.3, Math.sin(a) * 0.78);
    frond.rotation.z = Math.cos(a) * 1.25;
    frond.rotation.x = -Math.sin(a) * 1.25;
    frond.castShadow = true;
    g.add(frond);
  }
  return g;
}
function topiary(h = 1.5) {
  const g = new THREE.Group();
  const pot = cyl(0.3, 0.24, 0.42, M("#b5663a"), 8);
  pot.position.y = 0.21;
  g.add(pot);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.52, 9, 7), M("#2e7d46"));
  ball.position.y = h;
  ball.castShadow = true;
  g.add(ball);
  const trunk = cyl(0.05, 0.06, h - 0.4, M("#6a4a2e"), 6);
  trunk.position.y = (h + 0.4) / 2;
  g.add(trunk);
  return g;
}
function facadeTex(wall, trim, glass, cols, floors, arch = false) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 700; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? shadeHex(wall, -0.025) : shadeHex(wall, 0.025);
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 5, 5);
  }
  const fh = 512 / floors, cw = 512 / cols;
  for (let f = 0; f < floors; f++) {
    const yTop = f * fh;
    ctx.fillStyle = trim;
    ctx.fillRect(0, yTop + fh - 7, 512, 7);
    for (let col = 0; col < cols; col++) {
      const cx = col * cw;
      const wx = cx + cw * 0.27, ww = cw * 0.46;
      const wy = yTop + fh * 0.24, wh = fh * 0.56;
      ctx.fillStyle = trim;
      ctx.fillRect(wx - 6, wy - 8, ww + 12, wh + 14);
      ctx.fillStyle = glass;
      if (arch) {
        ctx.beginPath();
        ctx.moveTo(wx, wy + wh);
        ctx.lineTo(wx, wy + ww / 2);
        ctx.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0);
        ctx.lineTo(wx + ww, wy + wh);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(wx, wy, ww, wh);
      }
      ctx.fillStyle = shadeHex(glass, 0.2);
      ctx.fillRect(wx, wy, ww, 8);
      ctx.fillStyle = trim;
      ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
      ctx.fillRect(wx, wy + wh / 2 - 3, ww, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}
function houseBox(w, h, d, wall, trim, glass, cols, floors, arch, textures) {
  const front = facadeTex(wall, trim, glass, cols, floors, arch);
  const side = facadeTex(darken(wall, -0.03), trim, glass, Math.max(2, cols - 2), floors, arch);
  textures.push(front, side);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    [M(side), M(side), M(darken(wall, -0.07)), M(wall), M(front), M(front)]
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
function pool(w, d, kidney = false) {
  const g = new THREE.Group();
  const deck = createWorldBox(w + 1.5, 0.16, d + 1.5, M("#e8e0cc"));
  deck.position.y = 0.08;
  g.add(deck);
  if (kidney) {
    for (const [x, r] of [[-w * 0.24, d * 0.52], [w * 0.26, d * 0.42]]) {
      const water = cyl(r, r, 0.18, M("#25c2d8"), 20);
      water.position.set(x, 0.1, 0);
      g.add(water);
    }
    const bridge = createWorldBox(w * 0.55, 0.17, d * 0.62, M("#25c2d8"));
    bridge.position.y = 0.1;
    g.add(bridge);
  } else {
    const water = createWorldBox(w, 0.18, d, M("#25c2d8"));
    water.position.y = 0.1;
    g.add(water);
    const shallow = createWorldBox(w * 0.32, 0.19, d - 0.5, M("#5fe0ee"));
    shallow.position.set(-w * 0.3, 0.1, 0);
    g.add(shallow);
  }
  for (let i = 0; i < 4; i++) {
    const chair = createWorldBox(0.44, 0.1, 1.0, M("#f2f0e8"));
    chair.position.set(-w / 2 + 0.6 + i * ((w - 1.2) / 3), 0.24, d / 2 + 0.45);
    chair.userData.buildingProp = "chair:" + i;
    g.add(chair);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.3, 8), M(i % 2 ? "#f2c230" : "#2ec8c0"));
    umb.position.set(chair.position.x + 0.32, 1.1, d / 2 + 0.45);
    umb.castShadow = true;
    umb.userData.buildingProp = "umbrella:" + i;
    g.add(umb);
    const pole = createWorldBox(0.045, 0.95, 0.045, M("#e8e4da"));
    pole.userData.buildingProp = "umbrella:" + i;
    pole.position.set(chair.position.x + 0.32, 0.62, d / 2 + 0.45);
    g.add(pole);
  }
  // diving board
  const boardBase = createWorldBox(0.5, 0.75, 0.5, M("#d8dce0"));
  boardBase.position.set(w / 2 - 0.2, 0.38, 0);
  g.add(boardBase);
  const board = createWorldBox(1.35, 0.09, 0.42, M("#f4f2ea"));
  board.position.set(w / 2 - 0.75, 0.82, 0);
  g.add(board);
  return g;
}
function tennisCourt(w = 7.6, d = 4.4, surface = "#2e8a5a") {
  const g = new THREE.Group();
  const slab = createWorldBox(w + 1.1, 0.14, d + 1.1, M("#3a7d4f"));
  slab.position.y = 0.07;
  g.add(slab);
  const court = createWorldBox(w, 0.16, d, M(surface));
  court.position.y = 0.08;
  g.add(court);
  const line = (lw, ld, x, z) => {
    const l = createWorldBox(lw, 0.175, ld, M("#f4f6f8"));
    l.position.set(x, 0.085, z);
    g.add(l);
  };
  line(w - 0.5, 0.09, 0, -d / 2 + 0.35);
  line(w - 0.5, 0.09, 0, d / 2 - 0.35);
  line(0.09, d - 0.6, -w / 2 + 0.35, 0);
  line(0.09, d - 0.6, w / 2 - 0.35, 0);
  line(0.09, d - 1.5, -w * 0.22, 0);
  line(0.09, d - 1.5, w * 0.22, 0);
  line(w * 0.44, 0.09, 0, 0);
  // net
  const net = createWorldBox(0.05, 0.62, d - 0.3, M("#22384a"));
  net.position.y = 0.45;
  g.add(net);
  const netTop = createWorldBox(0.08, 0.09, d - 0.3, M("#f4f6f8"));
  netTop.position.y = 0.78;
  g.add(netTop);
  for (const side of [-1, 1]) {
    const post = cyl(0.06, 0.06, 0.95, M("#2c3138"), 7);
    post.position.set(0, 0.48, side * (d / 2 - 0.1));
    g.add(post);
  }
  // umpire chair + ball basket
  const umpSeat = createWorldBox(0.55, 0.1, 0.55, M("#f2c230"));
  umpSeat.position.set(0.75, 1.55, -d / 2 - 0.15);
  g.add(umpSeat);
  for (const dx of [-0.22, 0.22]) {
    const leg = createWorldBox(0.07, 1.55, 0.07, M("#5d646c"));
    leg.position.set(0.75 + dx, 0.78, -d / 2 - 0.15);
    g.add(leg);
  }
  const basket = cyl(0.26, 0.2, 0.4, M("#2c3138"), 9);
  basket.position.set(-w / 2 + 0.7, 0.2, d / 2 - 0.6);
  g.add(basket);
  for (let i = 0; i < 3; i++) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), M("#c8e64d"));
    ball.position.set(-w / 2 + 0.6 + i * 0.14, 0.44, d / 2 - 0.6);
    g.add(ball);
  }
  return g;
}
function fountain(r = 1.25) {
  const g = new THREE.Group();
  const basin = cyl(r, r * 0.92, 0.5, M("#d8d2c2"), 18);
  basin.position.y = 0.25;
  g.add(basin);
  const water = cyl(r - 0.18, r - 0.18, 0.52, M("#3fc8de"), 18);
  water.position.y = 0.27;
  g.add(water);
  const stem = cyl(0.16, 0.26, 1.05, M("#d8d2c2"), 10);
  stem.position.y = 0.75;
  g.add(stem);
  const bowl = cyl(0.62, 0.3, 0.3, M("#d8d2c2"), 14);
  bowl.position.y = 1.35;
  g.add(bowl);
  const spray = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 10), M("#aeeaf4"));
  spray.position.y = 1.85;
  g.add(spray);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), M("#d8d2c2"));
  finial.position.y = 2.32;
  g.add(finial);
  return g;
}
function grounds(root, lotW, lotD, wallColor, gateColor = "#2c3138") {
  // lawn
  const lawn = createGroundPad(lotW, 0.12, lotD, M("#5db84a"));
  lawn.userData.lawn = true;
  lawn.position.y = -0.06;
  root.add(lawn);
  // perimeter wall (front split for the gate)
  const wallH = 1.05;
  const wallMat = M(wallColor);
  const capMat = M(darken(wallColor, -0.06));
  const seg = (w, x, z, ry = 0) => {
    const s = createWorldBox(w, wallH, 0.32, wallMat);
    s.position.set(x, wallH / 2, z);
    s.rotation.y = ry;
    root.add(s);
    const cap = createWorldBox(w, 0.14, 0.44, capMat);
    cap.position.set(x, wallH + 0.07, z);
    cap.rotation.y = ry;
    root.add(cap);
  };
  const gateHalf = 1.9;
  const frontSegW = lotW / 2 - gateHalf;
  seg(frontSegW, -(gateHalf + frontSegW / 2), lotD / 2);
  seg(frontSegW, gateHalf + frontSegW / 2, lotD / 2);
  seg(lotW, 0, -lotD / 2);
  seg(lotD, -lotW / 2, 0, Math.PI / 2);
  seg(lotD, lotW / 2, 0, Math.PI / 2);
  // hedge inside the front wall
  for (const side of [-1, 1]) {
    const hedge = createWorldBox(frontSegW - 0.6, 0.8, 0.55, M("#2e7d46"));
    hedge.position.set(side * (gateHalf + frontSegW / 2), 0.4, lotD / 2 - 0.75);
    root.add(hedge);
  }
  // gate pillars with lanterns + iron gates
  for (const side of [-1, 1]) {
    const pillar = createWorldBox(0.62, 1.95, 0.62, wallMat);
    pillar.position.set(side * gateHalf, 0.98, lotD / 2);
    root.add(pillar);
    const pCap = createWorldBox(0.8, 0.18, 0.8, capMat);
    pCap.position.set(side * gateHalf, 2.04, lotD / 2);
    root.add(pCap);
    const lantern = createWorldBox(0.3, 0.42, 0.3, M("#ffe9a8"));
    lantern.position.set(side * gateHalf, 2.36, lotD / 2);
    root.add(lantern);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 4), M(gateColor));
    lanternCap.rotation.y = Math.PI / 4;
    lanternCap.position.set(side * gateHalf, 2.7, lotD / 2);
    root.add(lanternCap);
    // gate leaf: frame + vertical bars, slightly ajar
    const leaf = new THREE.Group();
    const leafW = gateHalf - 0.35;
    const topBar = createWorldBox(leafW, 0.09, 0.07, M(gateColor));
    topBar.position.set(-side * leafW / 2, 1.52, 0);
    leaf.add(topBar);
    const botBar = createWorldBox(leafW, 0.09, 0.07, M(gateColor));
    botBar.position.set(-side * leafW / 2, 0.32, 0);
    leaf.add(botBar);
    for (let i = 0; i < 7; i++) {
      const bar = createWorldBox(0.055, 1.42, 0.055, M(gateColor));
      bar.position.set(-side * (0.18 + i * (leafW - 0.3) / 6), 0.92, 0);
      leaf.add(bar);
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 5), M(gateColor));
      spike.position.set(bar.position.x, 1.72, 0);
      leaf.add(spike);
    }
    const medallion = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 16), M("#c9a84c"));
    medallion.position.set(-side * leafW / 2, 0.95, 0.02);
    leaf.add(medallion);
    leaf.position.set(side * (gateHalf - 0.32), 0, lotD / 2);
    leaf.rotation.y = side * -0.38;
    root.add(leaf);
  }
  return { gateHalf };
}

const STYLES = {
  mediterranean: { lotW: 30, lotD: 27, wall: "#f2e2c4", trim: "#ffffff", roof: "#c25a3a", glass: "#2c5a6e", arch: true },
  colonial: { lotW: 32, lotD: 28, wall: "#f6f2e8", trim: "#ffffff", roof: "#4a5560", glass: "#2c4a63", arch: false },
  spanish: { lotW: 34, lotD: 29, wall: "#f4e8d2", trim: "#8a5a3a", roof: "#b5502e", glass: "#2c5a6e", arch: true },
  modern: { lotW: 36, lotD: 30, wall: "#f2f2f0", trim: "#2c3138", roof: "#2c3138", glass: "#1e3a4a", arch: false },
  mega: { lotW: 40, lotD: 33, wall: "#f6f2ea", trim: "#c9a84c", roof: "#3a4048", glass: "#2c5a6e", arch: true },
};

export function buildMansion(recipe, textures) {
  if (luxuryEstateSpec(recipe)) return buildLuxuryEstate(recipe, textures);
  const root = new THREE.Group();
  const variant = recipe.mansion?.variant || "mediterranean";
  const st = STYLES[variant] || STYLES.mediterranean;
  const { lotW, lotD } = st;
  grounds(root, lotW, lotD, darken(st.wall, -0.04));

  const houseZ = -lotD / 2 + 6.2;
  root.userData.supportSize = [12, 8, 0, houseZ];
  const drive = createGroundPad(3.4, 0.14, lotD / 2 - houseZ + 1.5, M("#cfc8b8"));
  drive.position.set(0, 0.01, (lotD / 2 + houseZ) / 2 + 0.6);
  root.add(drive);
  const fount = fountain(variant === "mega" ? 1.7 : 1.25);
  fount.position.set(0, 0, houseZ + 5.6);
  fount.userData.buildingProp = "fountain";
  root.add(fount);
  // flower beds flanking the drive
  for (const side of [-1, 1]) {
    const bed = createWorldBox(2.6, 0.3, 5.5, M("#2e7d46"));
    bed.position.set(side * 3.4, 0.15, houseZ + 5.4);
    root.add(bed);
    for (let i = 0; i < 14; i++) {
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 6, 5),
        M(["#e0345e", "#f2c230", "#f27bb5", "#ffffff"][i % 4])
      );
      flower.position.set(
        side * 3.4 + (Math.random() - 0.5) * 2.1,
        0.38,
        houseZ + 3.1 + Math.random() * 4.6
      );
      root.add(flower);
    }
    const top = topiary(1.6);
    top.position.set(side * 2.6, 0, lotD / 2 - 1.7);
    root.add(top);
    const p = palm(3.8, side * 0.12);
    p.position.set(side * (lotW / 2 - 2.2), 0, lotD / 2 - 2.4);
    root.add(p);
  }

  if (variant === "mediterranean") {
    const main = houseBox(9.5, 4.4, 5.6, st.wall, st.trim, st.glass, 5, 2, true, textures);
    main.position.set(-1.2, 2.2, houseZ);
    root.add(main);
    const roof = createHipRoof({ width: 9.5, depth: 5.6, ridgeHeight: 1.7, overhang: 0.55, roofMaterial: M(st.roof), trimMaterial: M(st.trim) });
    roof.position.set(-1.2, 4.4, houseZ);
    root.add(roof);
    const wing = houseBox(4.2, 3.1, 4.6, st.wall, st.trim, st.glass, 2, 1, true, textures);
    wing.position.set(5.2, 1.55, houseZ + 0.4);
    root.add(wing);
    const wingRoof = createHipRoof({ width: 4.2, depth: 4.6, ridgeHeight: 1.25, overhang: 0.45, roofMaterial: M(st.roof), trimMaterial: M(st.trim) });
    wingRoof.position.set(5.2, 3.1, houseZ + 0.4);
    root.add(wingRoof);
    // arched portico
    for (const dx of [-1.5, 1.5]) {
      const col = cyl(0.17, 0.19, 2.7, M(st.trim), 9);
      col.position.set(-1.2 + dx, 1.35, houseZ + 3.6);
      root.add(col);
    }
    const portico = createWorldBox(4.1, 0.24, 1.7, M(st.roof));
    portico.position.set(-1.2, 2.85, houseZ + 3.3);
    root.add(portico);
    const p = pool(6.4, 3.1, true);
    p.position.set(-8.8, 0, houseZ + 8.2);
    root.add(p);
    const court = tennisCourt(7.2, 4.1);
    court.position.set(9.2, 0, houseZ + 8.4);
    court.rotation.y = Math.PI / 2;
    root.add(court);
  } else if (variant === "colonial") {
    const main = houseBox(10.5, 5.0, 5.8, st.wall, st.trim, st.glass, 6, 2, false, textures);
    main.position.set(0, 2.5, houseZ);
    root.add(main);
    const roof = createGableRoof({ width: 10.5, depth: 5.8, ridgeHeight: 2.1, overhangX: 0.5, overhangZ: 0.5, thickness: 0.16, roofMaterial: M(st.roof), trimMaterial: M(st.trim), gableWallMaterial: M(st.wall), ridgeAxis: "x" });
    roof.position.set(0, 5.0, houseZ);
    root.add(roof);
    // columned portico + pediment + balcony
    for (let i = 0; i < 6; i++) {
      const col = cyl(0.16, 0.19, 4.5, M("#ffffff"), 10);
      col.position.set(-3.4 + i * 1.36, 2.25, houseZ + 4.15);
      root.add(col);
    }
    const entab = createWorldBox(8.4, 0.42, 1.9, M("#ffffff"));
    entab.position.set(0, 4.72, houseZ + 3.6);
    root.add(entab);
    const pediment = pedimentPrism(8.4, 1.25, 1.9, M("#ffffff"));
    pediment.position.set(0, 4.93, houseZ + 3.6);
    pediment.castShadow = true;
    root.add(pediment);
    const balcony = createWorldBox(8.4, 0.16, 1.7, M("#e8e4da"));
    balcony.position.set(0, 2.62, houseZ + 3.65);
    root.add(balcony);
    for (let i = 0; i < 16; i++) {
      const bal = createWorldBox(0.07, 0.62, 0.07, M("#ffffff"));
      bal.position.set(-4 + i * 0.53, 2.98, houseZ + 4.42);
      root.add(bal);
    }
    const balRail = createWorldBox(8.4, 0.09, 0.09, M("#ffffff"));
    balRail.position.set(0, 3.32, houseZ + 4.42);
    root.add(balRail);
    for (const side of [-1, 1]) {
      const wing = houseBox(3.6, 3.2, 4.8, st.wall, st.trim, st.glass, 2, 2, false, textures);
      wing.position.set(side * 6.9, 1.6, houseZ + 0.3);
      root.add(wing);
      const wingRoof = createHipRoof({ width: 3.6, depth: 4.8, ridgeHeight: 1.2, overhang: 0.4, roofMaterial: M(st.roof), trimMaterial: M(st.trim) });
      wingRoof.position.set(side * 6.9, 3.2, houseZ + 0.3);
      root.add(wingRoof);
    }
    const p = pool(7.2, 3.4);
    p.position.set(-9.6, 0, houseZ + 8.8);
    root.add(p);
    const court = tennisCourt(7.6, 4.4, "#2c6ea8");
    court.position.set(10.0, 0, houseZ + 9.0);
    court.rotation.y = Math.PI / 2;
    root.add(court);
  } else if (variant === "spanish") {
    const main = houseBox(11, 4.6, 5.8, st.wall, st.trim, st.glass, 6, 2, true, textures);
    main.position.set(-1.6, 2.3, houseZ);
    root.add(main);
    const roof = createHipRoof({ width: 11, depth: 5.8, ridgeHeight: 1.8, overhang: 0.6, roofMaterial: M(st.roof), trimMaterial: M(st.trim) });
    roof.position.set(-1.6, 4.6, houseZ);
    root.add(roof);
    // corner turret with cone roof
    const turret = cyl(1.55, 1.7, 6.4, M(st.wall), 14);
    turret.position.set(5.6, 3.2, houseZ + 1.6);
    root.add(turret);
    for (let i = 0; i < 3; i++) {
      const win = createWorldBox(0.5, 0.85, 0.12, M(st.glass));
      win.position.set(5.6, 1.7 + i * 1.9, houseZ + 1.6 + 1.58);
      root.add(win);
    }
    const turretRoof = new THREE.Mesh(new THREE.ConeGeometry(2.05, 1.9, 14), M(st.roof));
    turretRoof.position.set(5.6, 7.35, houseZ + 1.6);
    turretRoof.castShadow = true;
    root.add(turretRoof);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), M("#c9a84c"));
    finial.position.set(5.6, 8.45, houseZ + 1.6);
    root.add(finial);
    // arcade loggia
    for (let i = 0; i < 5; i++) {
      const col = cyl(0.15, 0.17, 2.6, M(st.wall), 9);
      col.position.set(-5.6 + i * 2.0, 1.3, houseZ + 3.9);
      root.add(col);
    }
    const arcadeRoof = createWorldBox(9.4, 0.22, 1.8, M(st.roof));
    arcadeRoof.position.set(-1.6, 2.78, houseZ + 3.55);
    root.add(arcadeRoof);
    const p = pool(7.6, 3.6, true);
    p.position.set(-10.2, 0, houseZ + 9.2);
    root.add(p);
    const court = tennisCourt(8.0, 4.6);
    court.position.set(10.6, 0, houseZ + 9.4);
    court.rotation.y = Math.PI / 2;
    root.add(court);
    const gazebo = cyl(1.5, 1.5, 0.16, M("#e8e0cc"), 10);
    gazebo.position.set(9.6, 0.08, houseZ + 2.2);
    root.add(gazebo);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = cyl(0.07, 0.07, 2.1, M("#ffffff"), 7);
      col.position.set(9.6 + Math.cos(a) * 1.3, 1.05, houseZ + 2.2 + Math.sin(a) * 1.3);
      root.add(col);
    }
    const gazeboRoof = new THREE.Mesh(new THREE.ConeGeometry(1.95, 1.05, 10), M(st.roof));
    gazeboRoof.position.set(9.6, 2.65, houseZ + 2.2);
    gazeboRoof.castShadow = true;
    root.add(gazeboRoof);
  } else if (variant === "modern") {
    // stacked glass boxes, flat roofs, cantilever
    const lower = houseBox(12.5, 2.9, 6.2, st.wall, st.trim, st.glass, 7, 1, false, textures);
    lower.position.set(-0.8, 1.45, houseZ);
    root.add(lower);
    const upper = houseBox(9.0, 2.8, 5.4, "#2c3138", "#454d59", "#3a6a8a", 6, 1, false, textures);
    upper.position.set(0.6, 4.3, houseZ - 0.3);
    root.add(upper);
    const slab = createWorldBox(13.4, 0.32, 7.0, M("#ffffff"));
    slab.position.set(-0.8, 3.05, houseZ);
    root.add(slab);
    const roofSlab = createWorldBox(9.9, 0.3, 6.2, M("#ffffff"));
    roofSlab.position.set(0.6, 5.85, houseZ - 0.3);
    root.add(roofSlab);
    const woodPanel = createWorldBox(3.4, 2.9, 0.18, M("#a87043"));
    woodPanel.position.set(-5.4, 1.45, houseZ + 3.18);
    root.add(woodPanel);
    // infinity pool + sun deck + outdoor kitchen bar
    const p = pool(9.5, 3.8);
    p.position.set(-10.4, 0, houseZ + 9.0);
    root.add(p);
    const bar = createWorldBox(3.2, 1.05, 0.9, M("#2c3138"));
    bar.position.set(5.8, 0.53, houseZ + 5.2);
    root.add(bar);
    const barTop = createWorldBox(3.45, 0.12, 1.1, M("#e8e4da"));
    barTop.position.set(5.8, 1.12, houseZ + 5.2);
    root.add(barTop);
    for (let i = 0; i < 4; i++) {
      const stool = cyl(0.26, 0.26, 0.12, M("#f2c230"), 9);
      stool.position.set(4.7 + i * 0.75, 0.78, houseZ + 7.15);
      root.add(stool);
      const stoolLeg = cyl(0.05, 0.05, 0.72, M("#5d646c"), 6);
      stoolLeg.position.set(4.7 + i * 0.75, 0.36, houseZ + 7.15);
      root.add(stoolLeg);
    }
    const court = tennisCourt(8.4, 4.8, "#2c6ea8");
    court.position.set(12.4, 0, houseZ + 10.2);
    court.rotation.y = Math.PI / 2;
    root.add(court);
    // sculpture: chrome sphere on plinth
    const plinth = createWorldBox(0.9, 0.7, 0.9, M("#d8dce0"));
    plinth.position.set(-9.8, 0.35, houseZ + 5.2);
    root.add(plinth);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 11), M("#c9d4dc"));
    orb.position.set(-9.8, 1.45, houseZ + 5.2);
    orb.castShadow = true;
    root.add(orb);
  } else {
    // MEGA: palace front, twin wings, dome, motor court
    const main = houseBox(13, 6.4, 6.6, st.wall, st.trim, st.glass, 7, 3, true, textures);
    main.position.set(0, 3.2, houseZ);
    root.add(main);
    const roof = createHipRoof({ width: 13, depth: 6.6, ridgeHeight: 2.2, overhang: 0.65, roofMaterial: M(st.roof), trimMaterial: M(st.trim) });
    roof.position.set(0, 6.4, houseZ);
    root.add(roof);
    const domeBase = cyl(1.9, 2.1, 1.1, M(st.wall), 16);
    domeBase.position.set(0, 8.35, houseZ);
    root.add(domeBase);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.95, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), M("#2e8a94"));
    dome.position.set(0, 8.9, houseZ);
    dome.castShadow = true;
    root.add(dome);
    const domeFinial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), M("#c9a84c"));
    domeFinial.position.set(0, 11.05, houseZ);
    root.add(domeFinial);
    for (const side of [-1, 1]) {
      const wing = houseBox(6.4, 4.4, 5.6, st.wall, st.trim, st.glass, 3, 2, true, textures);
      wing.position.set(side * 9.4, 2.2, houseZ + 0.6);
      root.add(wing);
      const wingRoof = createHipRoof({ width: 6.4, depth: 5.6, ridgeHeight: 1.7, overhang: 0.55, roofMaterial: M(st.roof), trimMaterial: M(st.trim) });
      wingRoof.position.set(side * 9.4, 4.4, houseZ + 0.6);
      root.add(wingRoof);
      const turret = cyl(1.35, 1.5, 7.2, M(st.wall), 14);
      turret.position.set(side * 13.1, 3.6, houseZ + 2.6);
      root.add(turret);
      const turretRoof = new THREE.Mesh(new THREE.ConeGeometry(1.85, 1.9, 14), M("#2e8a94"));
      turretRoof.position.set(side * 13.1, 8.15, houseZ + 2.6);
      turretRoof.castShadow = true;
      root.add(turretRoof);
    }
    // grand portico with stairs
    for (let i = 0; i < 6; i++) {
      const col = cyl(0.21, 0.24, 5.6, M("#ffffff"), 10);
      col.position.set(-4.2 + i * 1.68, 2.8, houseZ + 4.9);
      root.add(col);
    }
    const entab = createWorldBox(10.4, 0.5, 2.2, M("#ffffff"));
    entab.position.set(0, 5.85, houseZ + 4.2);
    root.add(entab);
    const pediment = pedimentPrism(10.4, 1.5, 2.2, M("#ffffff"));
    pediment.position.set(0, 6.1, houseZ + 4.2);
    pediment.castShadow = true;
    root.add(pediment);
    for (let i = 0; i < 4; i++) {
      const step = createWorldBox(6.4 - i * 0.7, 0.24, 0.9, M("#d8d2c2"));
      step.position.set(0, 0.12 + i * 0.22, houseZ + 6.3 - i * 0.45);
      root.add(step);
    }
    // motor court circle around the fountain
    const courtCircle = cyl(4.6, 4.6, 0.13, M("#cfc8b8"), 28);
    courtCircle.position.set(0, 0.02, houseZ + 9.2);
    root.add(courtCircle);
    const p = pool(10.5, 4.2, true);
    p.position.set(-12.6, 0, houseZ + 11.4);
    root.add(p);
    const court = tennisCourt(8.8, 5.0);
    court.position.set(13.6, 0, houseZ + 11.6);
    court.rotation.y = Math.PI / 2;
    root.add(court);
    // guest house
    const guest = houseBox(4.6, 2.9, 3.8, st.wall, st.trim, st.glass, 3, 1, true, textures);
    guest.position.set(-13.2, 1.45, houseZ + 1.2);
    root.add(guest);
    const guestRoof = createHipRoof({ width: 4.6, depth: 3.8, ridgeHeight: 1.3, overhang: 0.45, roofMaterial: M(st.roof), trimMaterial: M(st.trim) });
    guestRoof.position.set(-13.2, 2.9, houseZ + 1.2);
    root.add(guestRoof);
  }
  return root;
}
