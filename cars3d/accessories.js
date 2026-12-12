import * as THREE from "three";
import { createCarWheel } from "./geometry.js";
import { createPixelMaterial, createTaxiSignTexture, createWheelTexture } from "./textures.js";

function addBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Adds 3D pixel-art accessories (lightbars, spoilers, open-top interiors,
 * roll cages, ice-cream cone, fire ladder, garbage compactor, flatbed, bus AC,
 * bullbars, side mirrors, etc.) to a vehicle's bodyGroup.
 * Local coordinates follow cars3d convention: +X forward, +Y up, +Z right.
 */
export function attachVehicleAccessories(bodyGroup, spec, textures) {
  const f = spec.features || {};
  const b = spec.bounds;
  const roofY = b.yMax + (spec.shaping?.roofCrown ?? 0.04) * 0.65;
  const halfW = spec.width * 0.5;

  const darkMat = createPixelMaterial("#1e2128");
  const chromeMat = createPixelMaterial("#d8dfe6");
  const steelMat = createPixelMaterial("#7d8794");
  const bodyMat = createPixelMaterial(spec.palette.body);

  // Subtle 3D side wing mirrors on closed cars & vans
  if (f.sideMirrors !== false && !f.openTop) {
    const mirrorX = f.mirrorX ?? b.xMax - spec.length * 0.32;
    const mirrorY = (spec.beltlineY ?? 0.66) + 0.04;
    const mirrorZ = halfW + 0.05;
    for (const side of [-1, 1]) {
      addBox(bodyGroup, 0.11, 0.08, 0.1, darkMat, mirrorX, mirrorY, side * mirrorZ);
    }
  }

  // 1. Rooftop TAXI sign
  if (f.taxiSign) {
    const signTex = createTaxiSignTexture();
    textures.push(signTex);
    const signCenterX = -0.14;
    addBox(bodyGroup, 0.24, 0.04, 0.54, darkMat, signCenterX, roofY + 0.01, 0);

    const signFaceMat = createPixelMaterial(signTex);
    const signWhiteMat = createPixelMaterial("#f4f4ee");
    const signSideMat = createPixelMaterial("#deded6");
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.48), [
      signFaceMat,
      signFaceMat,
      signWhiteMat,
      signWhiteMat,
      signSideMat,
      signSideMat,
    ]);
    signBox.position.set(signCenterX, roofY + 0.11, 0);
    signBox.castShadow = true;
    signBox.receiveShadow = true;
    bodyGroup.add(signBox);
  }

  // 2. Track GT Rear Wing / Spoiler
  if (f.rearWing) {
    const wingX = b.xMin + 0.24;
    const deckY = f.wingDeckY ?? 0.68;
    const wingW = spec.width * 0.96;
    const strutH = f.wingHeight ?? 0.28;
    for (const sz of [-wingW * 0.3, wingW * 0.3]) {
      addBox(bodyGroup, 0.14, strutH, 0.06, darkMat, wingX, deckY + strutH * 0.5, sz);
    }
    addBox(bodyGroup, 0.26, 0.05, wingW, darkMat, wingX - 0.02, deckY + strutH, 0, 0, 0, 0.12);
    // Endplates
    for (const sz of [-wingW * 0.5, wingW * 0.5]) {
      addBox(bodyGroup, 0.3, 0.14, 0.04, darkMat, wingX - 0.02, deckY + strutH - 0.01, sz);
    }
  }

  // 3. Emergency Lightbar (Police red/blue, Fire/Ambulance red/white, Utility amber)
  if (f.lightbar) {
    const lbX = f.lightbarX ?? 0.06;
    const lbY = (f.lightbarY ?? roofY) + 0.06;
    const lbW = spec.width * (f.lightbarWidthRatio ?? 0.62);
    const style = f.lightbar; // "police" | "fire" | "amber"

    // Mounting rail
    addBox(bodyGroup, 0.18, 0.04, lbW + 0.06, darkMat, lbX, lbY - 0.03, 0);

    if (style === "police") {
      const redMat = createPixelMaterial("#ef302c", { emissive: "#550c0b" });
      const blueMat = createPixelMaterial("#2274ff", { emissive: "#0b2255" });
      const whiteMat = createPixelMaterial("#f3f5f8");
      const segW = lbW * 0.38;
      addBox(bodyGroup, 0.2, 0.11, segW, blueMat, lbX, lbY + 0.04, -lbW * 0.31);
      addBox(bodyGroup, 0.18, 0.09, lbW * 0.24, whiteMat, lbX, lbY + 0.035, 0);
      addBox(bodyGroup, 0.2, 0.11, segW, redMat, lbX, lbY + 0.04, lbW * 0.31);
    } else if (style === "fire") {
      const redMat = createPixelMaterial("#ef302c", { emissive: "#550c0b" });
      const whiteMat = createPixelMaterial("#f5f7fa");
      const segW = lbW * 0.34;
      addBox(bodyGroup, 0.2, 0.11, segW, redMat, lbX, lbY + 0.04, -lbW * 0.33);
      addBox(bodyGroup, 0.18, 0.1, lbW * 0.3, whiteMat, lbX, lbY + 0.04, 0);
      addBox(bodyGroup, 0.2, 0.11, segW, redMat, lbX, lbY + 0.04, lbW * 0.33);
    } else if (style === "amber") {
      const amberMat = createPixelMaterial("#f59e0b", { emissive: "#4d2c02" });
      addBox(bodyGroup, 0.2, 0.11, lbW * 0.82, amberMat, lbX, lbY + 0.04, 0);
      addBox(bodyGroup, 0.21, 0.09, 0.12, darkMat, lbX, lbY + 0.04, 0);
    }
  }

  // 4. Front Push Bumper / Bullbar (Police, SWAT, Jeep)
  if (f.pushBumper) {
    const heavy = f.pushBumper === "heavy";
    const mat = heavy ? steelMat : darkMat;
    const bx = b.xMax + (heavy ? 0.11 : 0.06);
    const barW = spec.width * (heavy ? 0.78 : 0.56);
    const barH = heavy ? 0.42 : 0.28;
    const barY = spec.yBottom + (heavy ? 0.26 : 0.2);

    addBox(bodyGroup, heavy ? 0.14 : 0.08, 0.08, barW, mat, bx, barY + barH * 0.35, 0);
    addBox(bodyGroup, heavy ? 0.14 : 0.08, 0.08, barW, mat, bx, barY - barH * 0.25, 0);
    for (const sz of [-barW * 0.36, barW * 0.36]) {
      addBox(bodyGroup, heavy ? 0.18 : 0.1, barH, 0.08, mat, bx - 0.02, barY, sz);
    }
    if (heavy) {
      addBox(bodyGroup, 0.1, barH * 0.85, barW * 0.62, createPixelMaterial("#535b66"), bx - 0.01, barY, 0);
    }
  }

  // 5. SWAT Roof Turret Hatch Ring
  if (f.swatHatch) {
    const hatchGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.09, 10);
    const hatchOuter = new THREE.Mesh(hatchGeo, createPixelMaterial("#343a44"));
    hatchOuter.position.set(-0.08, roofY + 0.04, 0);
    hatchOuter.castShadow = true;
    bodyGroup.add(hatchOuter);

    const hatchInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.11, 10),
      createPixelMaterial("#181c22")
    );
    hatchInner.position.set(-0.08, roofY + 0.045, 0);
    bodyGroup.add(hatchInner);
  }

  // 6. Ice Cream Truck Rooftop Cone Sculpture!
  if (f.iceCreamCone) {
    const cx = 0.25;
    const cy = roofY + 0.03;
    // Waffle cone (inverted cone)
    const coneGeo = new THREE.ConeGeometry(0.18, 0.36, 7);
    coneGeo.rotateZ(Math.PI);
    const cone = new THREE.Mesh(coneGeo, createPixelMaterial("#c98a4b"));
    cone.position.set(cx, cy + 0.17, 0);
    cone.castShadow = true;
    bodyGroup.add(cone);

    // Pink ice cream scoop
    const scoop = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.22, 0),
      createPixelMaterial("#f4729e")
    );
    scoop.position.set(cx, cy + 0.42, 0);
    scoop.castShadow = true;
    bodyGroup.add(scoop);

    // Cherry on top
    const cherry = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.09, 0.09),
      createPixelMaterial("#e52b2b")
    );
    cherry.position.set(cx, cy + 0.64, 0);
    bodyGroup.add(cherry);
  }

  // 7. Open-Top Interiors (Red Convertible, Beach Buggy, Offroad Jeep)
  if (f.openTop) {
    const seatColor = spec.palette.seat || "#d9c2a0";
    const seatMat = createPixelMaterial(seatColor);
    const floorMat = createPixelMaterial("#22252d");
    const cabinW = spec.width * 0.78;
    const floorY = f.cabinFloorY ?? 0.52;
    const cabinX = f.cabinCenterX ?? -0.18;
    const cabinLen = f.cabinLen ?? 1.2;

    // Dark recessed cabin floor
    addBox(bodyGroup, cabinLen, 0.07, cabinW, floorMat, cabinX, floorY, 0);

    // Two front bucket seats
    const seatX = cabinX - 0.14;
    for (const sz of [-cabinW * 0.24, cabinW * 0.24]) {
      addBox(bodyGroup, 0.36, 0.12, cabinW * 0.36, seatMat, seatX, floorY + 0.09, sz);
      addBox(bodyGroup, 0.12, 0.38, cabinW * 0.36, seatMat, seatX - 0.14, floorY + 0.27, sz, 0, 0, 0.16);
    }

    // Optional rear bench seat (convertible / jeep)
    if (f.rearBench) {
      addBox(bodyGroup, 0.32, 0.12, cabinW * 0.82, seatMat, seatX - 0.56, floorY + 0.1, 0);
      addBox(bodyGroup, 0.11, 0.34, cabinW * 0.82, seatMat, seatX - 0.7, floorY + 0.26, 0, 0, 0, 0.12);
    }

    // Dashboard & steering wheel
    const dashX = cabinX + cabinLen * 0.36;
    addBox(bodyGroup, 0.22, 0.2, cabinW * 0.92, darkMat, dashX, floorY + 0.15, 0);
    const wheelRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.04, 8),
      darkMat
    );
    wheelRing.rotation.z = Math.PI * 0.35;
    wheelRing.position.set(dashX - 0.14, floorY + 0.26, -cabinW * 0.24);
    bodyGroup.add(wheelRing);

    // Raked 3D windshield frame + glass
    const wsX = f.windshieldX ?? dashX + 0.08;
    const wsH = f.windshieldH ?? 0.38;
    const wsTilt = f.windshieldTilt ?? 0.42;
    const wsW = spec.width * 0.88;
    const frameMat = f.windshieldBodyColor ? bodyMat : chromeMat;
    const glassMat = createPixelMaterial(spec.palette.glass || "#2b3f54", {
      transparent: true,
      opacity: 0.78,
    });

    const wsGroup = new THREE.Group();
    wsGroup.position.set(wsX, floorY + 0.18, 0);
    wsGroup.rotation.z = wsTilt;
    addBox(wsGroup, 0.05, wsH, wsW, glassMat, 0, wsH * 0.5, 0);
    addBox(wsGroup, 0.07, 0.05, wsW + 0.04, frameMat, 0, wsH, 0);
    addBox(wsGroup, 0.07, 0.05, wsW + 0.04, frameMat, 0, 0.02, 0);
    for (const sz of [-wsW * 0.5, wsW * 0.5]) {
      addBox(wsGroup, 0.07, wsH, 0.06, frameMat, 0, wsH * 0.5, sz);
    }
    bodyGroup.add(wsGroup);
  }

  // 8. Roll Cage (Beach Buggy silver / Offroad Jeep black)
  if (f.rollCage) {
    const cageMat = f.rollCage === "chrome" ? chromeMat : darkMat;
    const cageW = spec.width * 0.78;
    const topY = f.rollCageTopY ?? 1.24;
    const baseY = f.cabinFloorY ?? 0.62;
    const rearX = f.rollCageRearX ?? -0.82;
    const midX = f.rollCageMidX ?? -0.1;
    const frontX = f.rollCageFrontX ?? 0.36;
    const bar = 0.065;

    for (const sz of [-cageW * 0.5, cageW * 0.5]) {
      // Rear vertical posts
      addBox(bodyGroup, bar, topY - baseY, bar, cageMat, rearX, (topY + baseY) * 0.5, sz);
      // Mid B-pillar hoops
      if (f.rollCage === "full") {
        addBox(bodyGroup, bar, topY - baseY, bar, cageMat, midX, (topY + baseY) * 0.5, sz);
        // Top longitudinal rails connecting windshield to rear
        const railLen = frontX - rearX;
        addBox(bodyGroup, railLen, bar, bar, cageMat, (frontX + rearX) * 0.5, topY, sz);
      } else {
        // Sloped buggy roll hoop brace
        addBox(bodyGroup, 0.52, bar, bar, cageMat, rearX - 0.16, topY - 0.22, sz, 0, 0, 0.75);
      }
    }
    // Crossbars
    addBox(bodyGroup, bar, bar, cageW, cageMat, rearX, topY, 0);
    if (f.rollCage === "full") {
      addBox(bodyGroup, bar, bar, cageW, cageMat, midX, topY, 0);
    }
  }

  // 9. Beach Buggy Exposed Rear Engine & Twin Exhaust Pipes
  if (f.buggyEngine) {
    addBox(bodyGroup, 0.36, 0.28, 0.52, steelMat, b.xMin - 0.04, 0.44, 0);
    addBox(bodyGroup, 0.18, 0.16, 0.62, darkMat, b.xMin - 0.02, 0.52, 0);
    for (const sz of [-0.18, 0.18]) {
      addBox(bodyGroup, 0.26, 0.07, 0.07, chromeMat, b.xMin - 0.18, 0.56, sz, 0, 0, -0.35);
    }
  }

  // 10. Rear-Mounted Spare Tire (Offroad Jeep)
  if (f.spareTire) {
    const spareTex = createWheelTexture(spec.palette.rim);
    textures.push(spareTex);
    const spare = createCarWheel(0.26, 0.16, darkMat, createPixelMaterial(spareTex));
    spare.rotation.y = Math.PI * 0.5;
    spare.position.set(b.xMin - 0.1, 0.68, 0);
    bodyGroup.add(spare);
  }

  // 11. Pickup Open Recessed Bed Rails
  if (f.pickupBed) {
    const bedStart = f.bedRearX ?? b.xMin + 0.04;
    const bedEnd = f.bedFrontX ?? -0.15;
    const bedLen = Math.max(0.4, bedEnd - bedStart);
    const bedMidX = (bedStart + bedEnd) * 0.5;
    const bedFloorY = f.bedFloorY ?? 0.62;
    const railH = f.bedRailH ?? 0.22;
    const wallT = f.bedWallT ?? 0.11;
    const bedFloorMat = f.bedFloorColor ? createPixelMaterial(f.bedFloorColor) : darkMat;
    const bedInnerMat = f.bedInnerColor ? createPixelMaterial(f.bedInnerColor) : darkMat;

    // Truck bed liner floor
    addBox(bodyGroup, bedLen - 0.06, 0.04, spec.width - wallT * 2, bedFloorMat, bedMidX, bedFloorY + 0.01, 0);
    if (f.bedInnerColor) {
      // Front bed bulkhead inner shadow wall
      addBox(bodyGroup, 0.05, railH * 0.85, spec.width - wallT * 2, bedInnerMat, bedEnd - 0.03, bedFloorY + railH * 0.42, 0);
    }
    // Side walls & tailgate
    for (const sz of [-(halfW - wallT * 0.5), halfW - wallT * 0.5]) {
      addBox(bodyGroup, bedLen, railH, wallT, bodyMat, bedMidX, bedFloorY + railH * 0.5, sz);
    }
    addBox(bodyGroup, wallT, railH, spec.width, bodyMat, bedStart + wallT * 0.5, bedFloorY + railH * 0.5, 0);

    // Iconic sloped El Camino C-pillar sail panels / buttresses bridging roof to bed rails
    if (f.elCaminoSailPanels) {
      const sailShape = new THREE.Shape();
      sailShape.moveTo(-0.36, 0.99);
      sailShape.lineTo(-0.36, bedFloorY + railH - 0.02);
      sailShape.lineTo(-0.82, bedFloorY + railH - 0.02);
      sailShape.lineTo(-0.82, bedFloorY + railH + 0.01);
      sailShape.closePath();

      const sailGeo = new THREE.ExtrudeGeometry(sailShape, {
        depth: wallT,
        bevelEnabled: false,
      });
      sailGeo.translate(0, 0, -wallT * 0.5);

      for (const side of [-1, 1]) {
        const sail = new THREE.Mesh(sailGeo, bodyMat);
        sail.position.set(0, 0, side * (halfW - wallT * 0.5 - 0.02));
        sail.castShadow = true;
        sail.receiveShadow = true;
        bodyGroup.add(sail);
      }
    }
  }

  // 11b. Prominent 3D Chrome Front & Rear Bumpers
  if (f.chromeBumperBars) {
    const bumperH = 0.11;
    const bumperY = spec.yBottom + 0.11;
    const bumperW = spec.width + 0.06;
    addBox(bodyGroup, 0.11, bumperH, bumperW, chromeMat, b.xMax + 0.03, bumperY, 0);
    addBox(bodyGroup, 0.11, bumperH, bumperW, chromeMat, b.xMin - 0.03, bumperY, 0);
  }

  // 12. Flatbed / Tow Truck Rear Deck & Headache Rack
  if (f.towFlatbed) {
    const deckStart = b.xMin;
    const deckEnd = 0.12;
    const deckLen = deckEnd - deckStart;
    const deckMid = (deckStart + deckEnd) * 0.5;
    const deckMat = createPixelMaterial("#464d59");
    const railMat = createPixelMaterial("#2c313a");

    // Flatbed platform
    addBox(bodyGroup, deckLen, 0.14, spec.width + 0.06, deckMat, deckMid, 0.64, 0);
    // Side rub rails
    for (const sz of [-(halfW + 0.01), halfW + 0.01]) {
      addBox(bodyGroup, deckLen, 0.09, 0.07, railMat, deckMid, 0.72, sz);
    }
    // Rear beveled loading ramp lip
    addBox(bodyGroup, 0.22, 0.1, spec.width + 0.04, railMat, deckStart - 0.06, 0.59, 0, 0, 0, 0.35);
    // Headache rack & winch behind cab
    addBox(bodyGroup, 0.1, 0.68, spec.width * 0.92, railMat, deckEnd - 0.05, 1.04, 0);
    addBox(bodyGroup, 0.22, 0.16, 0.42, steelMat, deckEnd - 0.2, 0.78, 0);
  }

  // 13. Garbage Truck Compactor Body
  if (f.garbageCompactor) {
    const greenMat = createPixelMaterial("#2d7a47");
    const greenDarkMat = createPixelMaterial("#215c35");
    const greenLightMat = createPixelMaterial("#388f55");
    const compLen = 2.48;
    const compH = 1.48;
    const compW = spec.width + 0.12;
    const compX = -0.66;
    const compY = 0.56 + compH * 0.5;

    // Main rectangular green hopper box
    addBox(bodyGroup, compLen, compH, compW, greenMat, compX, compY, 0);
    // Roof rib ridges along top
    for (let rx = compX - 0.95; rx <= compX + 0.95; rx += 0.38) {
      addBox(bodyGroup, 0.12, 0.05, compW - 0.08, greenDarkMat, rx, compY + compH * 0.5 + 0.02, 0);
    }
    // White side lettering/stripe accents
    for (const sz of [-(compW * 0.5 + 0.01), compW * 0.5 + 0.01]) {
      addBox(bodyGroup, 0.95, 0.12, 0.02, createPixelMaterial("#eef2ea"), compX + 0.15, compY + 0.12, sz);
      addBox(bodyGroup, 0.72, 0.09, 0.02, createPixelMaterial("#d7e0d4"), compX + 0.15, compY - 0.06, sz);
    }
    // Sloped rear compactor tailgate
    addBox(bodyGroup, 0.66, 1.24, compW - 0.06, greenLightMat, compX - compLen * 0.5 - 0.22, compY - 0.08, 0, 0, 0, -0.32);
    // Rear red warning lights
    const redMat = createPixelMaterial("#e53935");
    for (const sz of [-compW * 0.38, compW * 0.38]) {
      addBox(bodyGroup, 0.12, 0.14, 0.14, redMat, compX - compLen * 0.5 - 0.12, compY + compH * 0.44, sz);
    }
  }

  // 14. Fire Truck Side Ladder, Water Monitor & Chrome Bumper
  if (f.fireApparatus) {
    // Side extension ladder mounted along both flanks
    const ladX = -0.78;
    const ladY = 1.26;
    const ladLen = 2.05;
    for (const side of [-1, 1]) {
      const lz = side * (halfW + 0.05);
      addBox(bodyGroup, ladLen, 0.05, 0.06, chromeMat, ladX, ladY + 0.11, lz);
      addBox(bodyGroup, ladLen, 0.05, 0.06, chromeMat, ladX, ladY - 0.11, lz);
      for (let rx = ladX - ladLen * 0.45; rx <= ladX + ladLen * 0.45; rx += 0.22) {
        addBox(bodyGroup, 0.04, 0.22, 0.05, chromeMat, rx, ladY, lz);
      }
    }
    // Rooftop silver deck hose & water cannon monitor
    addBox(bodyGroup, 1.85, 0.08, spec.width * 0.72, steelMat, -0.75, roofY + 0.02, 0);
    addBox(bodyGroup, 0.16, 0.26, 0.16, chromeMat, 0.38, roofY + 0.12, 0);
    addBox(bodyGroup, 0.36, 0.09, 0.09, chromeMat, 0.48, roofY + 0.24, 0, 0, 0, 0.2);
    // Prominent chrome front bumper extension
    addBox(bodyGroup, 0.18, 0.22, spec.width + 0.08, chromeMat, b.xMax + 0.08, spec.yBottom + 0.18, 0);
  }

  // 15. City Bus Roof AC Unit & Hatches
  if (f.busRoofUnits) {
    const acMat = createPixelMaterial("#d8dde4");
    const ventMat = createPixelMaterial("#232830");
    // Rear AC chiller pack
    addBox(bodyGroup, 1.15, 0.14, spec.width * 0.76, acMat, -1.55, roofY + 0.05, 0);
    addBox(bodyGroup, 0.92, 0.04, spec.width * 0.56, ventMat, -1.55, roofY + 0.13, 0);
    // Two rooftop escape hatches
    for (const hx of [-0.15, 1.15]) {
      addBox(bodyGroup, 0.46, 0.07, 0.54, acMat, hx, roofY + 0.03, 0);
      addBox(bodyGroup, 0.34, 0.04, 0.4, ventMat, hx, roofY + 0.07, 0);
    }
  }
}
