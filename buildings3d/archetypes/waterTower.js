import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createPixelMaterial, shadeHex } from "../textures.js";

/**
 * Big municipal water tower landmark: 4 splayed steel legs with
 * X-bracing, central riser pipe, huge cylindrical tank with cone
 * roof, catwalk railing, ladder, and painted town name on the tank.
 */
export function buildWaterTower(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.tower || {};
  const legH = cfg.legHeight || 9.5;
  const tankR = cfg.tankRadius || 3.1;
  const tankH = cfg.tankHeight || 3.6;
  const word = cfg.sign || "KEY LENTO";

  const steel = createPixelMaterial("#7d8794");
  const steelDark = createPixelMaterial("#5d646c");
  const tankMat = createPixelMaterial(pal.wall);
  const trimMat = createPixelMaterial(pal.roofTrim);

  root.userData.supportSize = [tankR * 2, tankR * 2];
  // gravel pad + small pump shed + fence posts
  const pad = createGroundPad(tankR * 3.4, 0.14, tankR * 3.4, createPixelMaterial("#cfc8b8"));
  pad.position.y = -0.07;
  root.add(pad);
  const shed = createWorldBox(1.7, 1.25, 1.3, createPixelMaterial(shadeHex(pal.wall, -0.05)));
  shed.position.set(tankR * 1.15, 0.63, tankR * 0.9);
  root.add(shed);
  const shedRoof = createWorldBox(1.9, 0.14, 1.5, trimMat);
  shedRoof.position.set(tankR * 1.15, 1.32, tankR * 0.9);
  root.add(shedRoof);

  // 4 splayed legs
  const baseSpread = tankR * 0.92;
  const topSpread = tankR * 0.62;
  const legPos = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const bx = sx * baseSpread, bz = sz * baseSpread;
      const tx = sx * topSpread, tz = sz * topSpread;
      const len = Math.hypot(legH, bx - tx, bz - tz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, len, 8), steel);
      leg.position.set((bx + tx) / 2, legH / 2, (bz + tz) / 2);
      leg.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(tx - bx, legH, tz - bz).normalize()
      );
      leg.castShadow = true;
      root.add(leg);
      const foot = createWorldBox(0.85, 0.4, 0.85, createPixelMaterial("#a8a294"));
      foot.position.set(bx, 0.2, bz);
      root.add(foot);
      legPos.push([bx, bz, tx, tz]);
    }
  }
  // X-bracing + horizontal girts between legs, 3 levels
  const spreadAt = (y) => baseSpread + (topSpread - baseSpread) * (y / legH);
  const brace = (x1, y1, z1, x2, y2, z2, r = 0.055) => {
    const a = new THREE.Vector3(x1, y1, z1);
    const b = new THREE.Vector3(x2, y2, z2);
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), steelDark);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    m.castShadow = true;
    root.add(m);
  };
  const levels = [0.4, legH * 0.36, legH * 0.68, legH - 0.3];
  for (let i = 0; i < levels.length - 1; i++) {
    const y1 = levels[i], y2 = levels[i + 1];
    const s1 = spreadAt(y1), s2 = spreadAt(y2);
    for (const face of [0, 1, 2, 3]) {
      const rot = (face * Math.PI) / 2;
      const p = (s, side) => {
        const x = side * s, z = s;
        return [x * Math.cos(rot) + z * Math.sin(rot), -x * Math.sin(rot) + z * Math.cos(rot)];
      };
      const [ax, az] = p(s1, -1), [bx2, bz2] = p(s1, 1);
      const [cx, cz] = p(s2, -1), [dx, dz] = p(s2, 1);
      brace(ax, y1, az, dx, y2, dz);
      brace(bx2, y1, bz2, cx, y2, cz);
      brace(ax, y1, az, bx2, y1, bz2, 0.07);
    }
  }

  // central riser pipe
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, legH + 0.6, 10), steelDark);
  riser.position.y = (legH + 0.6) / 2;
  riser.castShadow = true;
  root.add(riser);

  // tank: cone bottom, cylinder body with painted name, cone roof
  const tankY = legH;
  const coneBottom = new THREE.Mesh(new THREE.CylinderGeometry(tankR, 0.5, 1.15, 20), tankMat);
  coneBottom.position.y = tankY + 0.57;
  coneBottom.castShadow = true;
  root.add(coneBottom);

  const c = document.createElement("canvas");
  c.width = 1024; c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = pal.wall;
  ctx.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? shadeHex(pal.wall, -0.03) : shadeHex(pal.wall, 0.03);
    ctx.fillRect(Math.random() * 1024, Math.random() * 256, 5, 5);
  }
  ctx.fillStyle = pal.roofTrim;
  ctx.fillRect(0, 18, 1024, 16);
  ctx.fillRect(0, 222, 1024, 16);
  // panel seams
  ctx.fillStyle = shadeHex(pal.wall, -0.09);
  for (let x = 0; x < 1024; x += 64) ctx.fillRect(x, 0, 3, 256);
  // town name twice around the tank
  ctx.fillStyle = pal.signText;
  ctx.font = "bold 64px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(word, 256, 132);
  ctx.fillText(word, 768, 132);
  const tankTex = new THREE.CanvasTexture(c);
  tankTex.colorSpace = THREE.SRGBColorSpace;
  tankTex.magFilter = THREE.NearestFilter;
  tankTex.wrapS = THREE.RepeatWrapping;
  textures.push(tankTex);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(tankR, tankR, tankH, 24, 1, true),
    createPixelMaterial(tankTex)
  );
  body.position.y = tankY + 1.15 + tankH / 2;
  body.rotation.y = Math.PI * 0.78;
  body.castShadow = true;
  root.add(body);
  const bodyTop = new THREE.Mesh(new THREE.CylinderGeometry(tankR, tankR, 0.16, 24), tankMat);
  bodyTop.position.y = tankY + 1.15 + tankH;
  root.add(bodyTop);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(tankR + 0.28, 1.35, 24), trimMat);
  roof.position.y = tankY + 1.15 + tankH + 0.72;
  roof.castShadow = true;
  root.add(roof);
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.55, 8), steelDark);
  vent.position.y = tankY + 1.15 + tankH + 1.55;
  root.add(vent);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), createPixelMaterial("#e03428"));
  beacon.position.y = tankY + 1.15 + tankH + 1.95;
  root.add(beacon);

  // catwalk ring + railing at tank base
  const catwalk = new THREE.Mesh(new THREE.CylinderGeometry(tankR + 0.55, tankR + 0.55, 0.12, 24), steelDark);
  catwalk.position.y = tankY + 1.12;
  catwalk.castShadow = true;
  root.add(catwalk);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const post = createWorldBox(0.05, 0.72, 0.05, steel);
    post.position.set(Math.cos(a) * (tankR + 0.5), tankY + 1.52, Math.sin(a) * (tankR + 0.5));
    root.add(post);
  }
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(tankR + 0.5, 0.035, 6, 40), steel);
  railRing.rotation.x = Math.PI / 2;
  railRing.position.y = tankY + 1.88;
  root.add(railRing);

  // ladder up one leg face to the catwalk
  const ladderX = 0;
  const ladderZ = baseSpread + 0.35;
  for (const side of [-1, 1]) {
    const rail = createWorldBox(0.06, legH + 1.1, 0.06, steelDark);
    rail.position.set(ladderX + side * 0.26, (legH + 1.1) / 2, ladderZ - (legH / 2) * ((baseSpread - topSpread) / legH));
    rail.rotation.x = Math.atan2(baseSpread - topSpread, legH);
    root.add(rail);
  }
  for (let i = 0; i < Math.floor(legH / 0.42); i++) {
    const y = 0.5 + i * 0.42;
    const rung = createWorldBox(0.52, 0.05, 0.05, steel);
    rung.position.set(ladderX, y, ladderZ - y * ((baseSpread - topSpread) / legH));
    root.add(rung);
  }

  return root;
}
