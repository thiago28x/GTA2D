import { addPrecinct } from "./policePrecinct.js";
import * as THREE from "three";
import { createBrickTexture, createConcreteTexture, createSidingTexture, createPixelMaterial } from "../textures.js";
import { createWorldBox, createGroundPad, createLeanToRoof } from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRooftopSign,
  createRoofVent,
  createTrashCan,
  createPottedShrub,
} from "../props.js";

/**
 * Archetype: Civic & Emergency Station (Police Station, Hospital, Fire Station)
 * Local origin: ground center (0, 0, 0), front entrance facing +Z.
 */
export function buildCivicStation(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.civic || {};
  const variant = cfg.variant || "police"; // "police" | "hospital" | "fire"

  const w = cfg.width || (variant === "hospital" ? 10.6 : variant === "fire" ? 9.6 : 9.0);
  const d = cfg.depth || (variant === "hospital" ? 6.8 : 6.0);
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight || (variant === "hospital" ? 3.8 : variant === "fire" ? 6.3 : 6.1);
  const slabH = 0.18;

  const wallTexture = variant === "fire" ? createBrickTexture
    : variant === "police" ? createConcreteTexture : createSidingTexture;
  const wallTex = wallTexture(pal.wall, (recipe.seed || 900) + 13);
  textures.push(wallTex);

  const wallMat = createPixelMaterial(wallTex);
  const trimMat = createPixelMaterial(pal.roofTrim || "#223042");
  const roofMat = createPixelMaterial(pal.roof || "#3d4a5c");
  const foundationMat = createPixelMaterial(pal.foundation || "#8a8f96");
  const accentMat = createPixelMaterial(pal.awning || "#2b5ea8");
  const bayDoorMat = createPixelMaterial(pal.bayDoor || "#4b596b");

  // Concrete plinth
  const slab = createWorldBox(w + 0.36, slabH, d + 0.36, foundationMat);
  slab.position.y = slabH * 0.5;
  root.add(slab);

  // Main building mass
  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.y = slabH + wallH * 0.5;
  root.add(walls);

  // Accent horizontal stripe band around upper facade
  const stripe = createWorldBox(w + 0.08, 0.24, d + 0.08, accentMat);
  stripe.position.y = slabH + wallH - 0.38;
  root.add(stripe);

  // Parapet flat roof
  const parapet = createWorldBox(w + 0.34, 0.38, d + 0.34, trimMat);
  parapet.position.y = slabH + wallH + 0.19;
  root.add(parapet);

  const roofCap = createWorldBox(w + 0.06, 0.18, d + 0.06, roofMat);
  roofCap.position.y = slabH + wallH + 0.26;
  root.add(roofCap);

  const roofTopY = slabH + wallH + 0.36;

  // Rooftop HVAC + vents
  for (const hx of [-w * 0.28, w * 0.26]) {
    const hvac = createWorldBox(1.1, 0.56, 0.95, createPixelMaterial("#cfd6dc"));
    hvac.position.set(hx, roofTopY + 0.22, -d * 0.16);
    root.add(hvac);
  }
  const vent = createRoofVent();
  vent.position.set(0, roofTopY - 0.08, -d * 0.24);
  root.add(vent);

  if (variant === "police") {
    addPrecinct(root, recipe, textures, roofTopY);
  } else if (variant === "hospital") {
    // Center main entrance + side ambulance canopy
    const door = createFrontDoor({
      width: 1.5,
      height: 2.0,
      doorColor: pal.door || "#2b9c94",
      hasAwning: false,
    });
    door.position.set(-w * 0.16, slabH, d * 0.5);
    root.add(door);

    const canopy = createLeanToRoof({
      width: 4.4,
      depth: 2.1,
      slopeDrop: 0.18,
      thickness: 0.14,
      roofMaterial: createPixelMaterial("#eef2f5"),
      trimMaterial: accentMat,
    });
    canopy.position.set(-w * 0.16, slabH + 2.45, d * 0.5 + 1.08);
    root.add(canopy);

    // Red Cross emblem on front parapet
    const crossBg = createWorldBox(1.15, 1.15, 0.12, createPixelMaterial("#f7f9fb"));
    crossBg.position.set(w * 0.24, slabH + wallH - 0.85, d * 0.5 + 0.06);
    root.add(crossBg);
    const crossMat = createPixelMaterial("#d93838");
    const crossH = createWorldBox(0.78, 0.24, 0.15, crossMat);
    crossH.position.set(w * 0.24, slabH + wallH - 0.85, d * 0.5 + 0.08);
    root.add(crossH);
    const crossV = createWorldBox(0.24, 0.78, 0.15, crossMat);
    crossV.position.set(w * 0.24, slabH + wallH - 0.85, d * 0.5 + 0.08);
    root.add(crossV);

    // Front display windows
    for (const wx of [w * 0.14, w * 0.36]) {
      const win = createWindow({ width: 1.25, height: 1.1, hasAC: false });
      win.position.set(wx, slabH + 1.35, d * 0.5);
      root.add(win);
    }
  } else {
    // Fire Station: two large roll-up truck bays + side hose tower + fire hydrant
    const cream = createPixelMaterial("#ffe1ac");
    const belt = createWorldBox(w + 0.2, 0.19, d + 0.2, cream);
    belt.position.y = slabH + 3.2;
    root.add(belt);
    const upperY = slabH + 4.56;
    for (const x of [-0.39, -0.23, 0.23, 0.39]) {
      const win = createWindow({ width: 1.04, height: 1.5, frameColor: "#ffe1ac" });
      win.position.set(w * x, upperY, d / 2);
      root.add(win);
    }
    for (const side of [-1, 1]) {
      for (const z of [-0.3, 0, 0.3]) {
        const win = createWindow({ width: 1.06, height: 1.5, frameColor: "#ffe1ac" });
        win.position.set(side * w / 2, upperY, d * z);
        win.rotation.y = side * Math.PI / 2;
        root.add(win);
      }
    }
    const crest = fireCrest(trimMat, cream);
    crest.position.set(0, upperY + 0.15, d / 2 + 0.06);
    root.add(crest);

    const bayW = 2.75;
    const concrete = createConcreteTexture("#beb8ab", recipe.seed);
    textures.push(concrete);
    const apron = createGroundPad(w * 0.36 + bayW + 0.5, 0.12, 3.5, createPixelMaterial(concrete));
    apron.position.set(-w * 0.06, 0, d / 2 + 1.75);
    apron.userData.civicApron = 9;
    apron.userData.keepPad = true;
    root.add(apron);
    const bayH = 2.45;
    for (const bx of [-w * 0.24, w * 0.12]) {
      const frame = createWorldBox(bayW + 0.22, bayH + 0.14, 0.14, cream);
      frame.position.set(bx, slabH + bayH * 0.5, d * 0.5 + 0.02);
      root.add(frame);

      const shutter = createWorldBox(bayW, bayH, 0.1, bayDoorMat);
      shutter.position.set(bx, slabH + bayH * 0.5, d * 0.5 + 0.05);
      root.add(shutter);

      for (const offset of [-0.9, 0, 0.9]) {
        const pane = createWorldBox(0.74, 0.29, 0.06, trimMat);
        pane.position.set(bx + offset, slabH + 1.69, d / 2 + 0.1);
        root.add(pane);
      }
      for (let ry = 0.5; ry < bayH - 0.2; ry += 0.48) {
        const rib = createWorldBox(bayW - 0.1, 0.05, 0.12, trimMat);
        rib.position.set(bx, slabH + ry, d * 0.5 + 0.06);
        root.add(rib);
      }
    }

    // Crew side door
    const door = createFrontDoor({
      width: 0.96,
      height: 1.85,
      doorColor: pal.door || "#d93838",
      hasAwning: true,
      awningColor: pal.awning || "#c9332b",
    });
    door.position.set(w * 0.4, slabH, d * 0.5);
    root.add(door);

    // Hose / bell tower on +X rear corner
    const towerH = 2.1;
    const tower = createWorldBox(2.0, towerH, 2.0, wallMat);
    tower.position.set(w * 0.5 - 1.15, roofTopY + towerH * 0.5, -d * 0.5 + 1.15);
    root.add(tower);
    const towerCap = createWorldBox(2.2, 0.24, 2.2, trimMat);
    towerCap.position.set(w * 0.5 - 1.15, roofTopY + towerH + 0.12, -d * 0.5 + 1.15);
    root.add(towerCap);
    const siren = createWorldBox(0.45, 0.35, 0.45, createPixelMaterial("#e03c31"));
    siren.position.set(w * 0.5 - 1.15, roofTopY + towerH + 0.4, -d * 0.5 + 1.15);
    root.add(siren);

    // Fire hydrant prop out front-right
    const hydrantMat = createPixelMaterial("#d93838");
    const hydBody = createWorldBox(0.28, 0.58, 0.28, hydrantMat);
    hydBody.position.set(w * 0.46, 0.29, d * 0.5 + 0.78);
    root.add(hydBody);
    const hydCap = createWorldBox(0.36, 0.12, 0.36, createPixelMaterial("#d7dde3"));
    hydCap.position.set(w * 0.46, 0.62, d * 0.5 + 0.78);
    root.add(hydCap);
  }

  // Side windows on both sides
  for (const side of [-1, 1]) {
    for (const sz of [-d * 0.22, d * 0.18]) {
      const sw = createWindow({ width: 1.05, height: 0.92, hasAC: sz < 0 });
      sw.position.set(side * w * 0.5, slabH + 1.4, sz);
      sw.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      root.add(sw);
    }
  }

  if (variant === "hospital") {
    // Prominent rooftop sign
    const sign = createRooftopSign({
      text: cfg.signText || "HOSPITAL",
      width: Math.min(w * 0.65, 4.6),
      height: 1.15,
      bgColor: pal.signBg || "#ffffff",
      textColor: pal.signText || "#1d2d44",
      borderColor: pal.signBorder || "#1d2d44",
    });
    // Bring the name to the public-facing roof edge, away from equipment behind it.
    sign.group.position.set(0,roofTopY+.13,d*.5+.12);
    root.add(sign.group);
  }

  // Perimeter shrubs & trash can
  const shrub = createPottedShrub();
  shrub.position.set(-w * 0.5 - 0.38, 0, d * 0.44);
  root.add(shrub);

  const trash = createTrashCan();
  trash.position.set(w * 0.5 + 0.45, 0, d * 0.42);
  root.add(trash);

  return root;
}


// Layered cast-metal shield with crossed axes and a two-tone flame.
function fireCrest(iron, cream) {
  const group = new THREE.Group();
  group.name = "Fire brigade crest";
  const brass = createPixelMaterial("#ffb435");
  const red = createPixelMaterial("#ee391b");
  function relief(points, z, mat, scale = 1) {
    const shape = new THREE.Shape(points.map(([x,y]) => new THREE.Vector2(x * scale, y * scale)));
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
      depth: 0.09, bevelEnabled: false,
    }), mat);
    mesh.position.z = z;
    mesh.castShadow = true;
    group.add(mesh);
  }
  for (const side of [-1, 1]) {
    const haft = createWorldBox(0.14, 3.55, 0.1, brass);
    haft.rotation.z = -side * 0.83;
    group.add(haft);
    relief([[0.69,1.31],[1.14,1.55],[1.61,1.05],[1.69,0.61],[1.14,0.74]]
      .map(([x,y]) => [side*x,y]), 0.05, cream);
  }
  const shield = [[0,1.4],[1.2,1.04],[1.12,-0.4],[0.78,-0.97],[0,-1.45],[-0.78,-0.97],[-1.12,-0.4],[-1.2,1.04]];
  relief(shield, 0.15, brass);
  relief(shield, 0.24, iron, 0.89);
  relief([[-0.67,-0.42],[-0.56,0.36],[-0.33,0.08],[0.02,0.65],[-0.05,1.03],[0.42,0.56],[0.47,0.09],[0.7,0.33],[0.72,-0.35],[0.44,-0.8],[0,-1],[-0.44,-0.79]], 0.33, red);
  relief([[-0.35,-0.55],[-0.21,-0.12],[-0.08,-0.34],[0.16,0.26],[0.39,-0.48],[0.25,-0.77],[0,-0.92],[-0.25,-0.76]], 0.42, brass);
  return group;
}
