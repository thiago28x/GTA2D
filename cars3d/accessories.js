import * as THREE from "three";
import { createCarWheel, flatWheelArch, frontCornerPoint } from "./geometry.js";
import { createPixelMaterial, createTaxiSignTexture, createWheelTexture } from "./textures.js";
import { addCherryPoppersTruck } from "./cherry-poppers-truck.js";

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
 * Plain, flat truck doors allow true pane outlines rather than baking
 * the long diagonal framing into the low-resolution side atlas.
 */
function addCyberSideGlazing(group, spec, halfW) {
  const frame = spec.sideWindows[0].map(([x, y]) => new THREE.Vector2(x, y));
  const center = frame.reduce((sum, p) => sum.add(p), new THREE.Vector2())
    .multiplyScalar(1 / frame.length);
  const pane = frame.map(p => new THREE.Vector2(
    center.x + (p.x - center.x) * 0.962,
    center.y + (p.y - center.y) * 0.884
  ));
  const vertices = [], colors = [];
  function appendFace(points, tint, depth) {
    const polygon = points.map(p => new THREE.Vector2(p.x ?? p[0], p.y ?? p[1]));
    const faces = THREE.ShapeUtils.triangulateShape(polygon, []);
    const shade = new THREE.Color(tint);
    for (const side of [-1, 1]) {
      for (const [a, b, c] of faces) {
        for (const i of side > 0 ? [a, b, c] : [a, c, b]) {
          const { x, y } = polygon[i];
          vertices.push(x, y, side * (halfW + depth));
          colors.push(shade.r, shade.g, shade.b);
        }
      }
    }
  }
  appendFace(frame, "#181d25", 0.002);
  appendFace(pane, spec.palette.glass, 0.0035);
  appendFace([[-0.064, 0.911], [-0.011, 0.910], [-0.011, 1.246], [-0.064, 1.234]],
    "#181d25", 0.005);
  appendFace([[-0.23, 1.059], [-0.115, 1.059], [-0.115, 1.08], [-0.23, 1.08]],
    spec.palette.glassHighlight, 0.005);
  appendFace([[0.07, 1.059], [0.185, 1.059], [0.185, 1.08], [0.07, 1.08]],
    spec.palette.glassHighlight, 0.005);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const glazing = new THREE.Mesh(geo, createPixelMaterial("#ffffff", { vertexColors: true }));
  glazing.name = "CybertrukkSideGlazing";
  glazing.receiveShadow = true;
  group.add(glazing);
}

/** One unbroken lens follows the center face and both return facets. */
function addCyberNoseLight(group, spec, halfW) {
  const vertices = [], indices = [];
  const corner = spec.shaping.frontCorner;
  for (const z of [-0.99, -0.75, 0.75, 0.99]) {
    for (const y of [0.682, 0.707]) {
      const [x, fitY, fitZ] = frontCornerPoint(corner.endX, y, z * halfW, halfW, corner);
      vertices.push(x + 0.004, fitY, fitZ);
    }
  }
  for (let i = 0; i < 6; i += 2) indices.push(i, i + 1, i + 3, i, i + 3, i + 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const lens = new THREE.Mesh(geo, createPixelMaterial("#f3f8ff", { emissive: "#c1d7e8" }));
  lens.name = "CybertrukkWrapLight";
  group.add(lens);
}

/** The fender lips follow the real cutouts, with a folded bevel back to the steel skin. */
function addCyberFenders(group, spec, halfW) {
  const indices = [];
  const vertices = [];
  for (const side of [-1, 1]) {
    for (const wheel of spec.wheels) {
      const opening = flatWheelArch(wheel, spec.yBottom);
      const outer = flatWheelArch({ ...wheel, archR: wheel.archR + 0.085 }, spec.yBottom);
      const inner = opening.map(([x, y]) => [x, y, side * (halfW + 0.045)]);
      const fold = outer.map(([x, y], i) => [
        x + (opening[i][0] - x) * 0.27, y + (opening[i][1] - y) * 0.27,
        side * (halfW + 0.061),
      ]);
      const outside = outer.map(([x, y]) => [x, y, side * (halfW - 0.003)]);
      for (const [rowA, rowB] of [[inner, fold], [fold, outside]]) {
        for (let i = 1; i < rowA.length; i++) {
          const start = vertices.length / 3;
          vertices.push(...rowA[i - 1], ...rowA[i], ...rowB[i], ...rowB[i - 1]);
          indices.push(...(side > 0
            ? [start, start + 1, start + 2, start, start + 2, start + 3]
            : [start, start + 2, start + 1, start, start + 3, start + 2]));
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const fenders = new THREE.Mesh(geo, createPixelMaterial(spec.palette.bumper));
  fenders.name = "FacetedWheelFlares";
  fenders.castShadow = true;
  fenders.receiveShadow = true;
  group.add(fenders);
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
      const lensY = lbY + 0.04;
      const blueZ = -lbW * 0.31;
      const redZ = lbW * 0.31;
      const blueMesh = addBox(bodyGroup, 0.2, 0.11, segW, blueMat, lbX, lensY, blueZ);
      addBox(bodyGroup, 0.18, 0.09, lbW * 0.24, whiteMat, lbX, lbY + 0.035, 0);
      const redMesh = addBox(bodyGroup, 0.2, 0.11, segW, redMat, lbX, lensY, redZ);
      bodyGroup.userData.policeLightbar = {
        blueMesh,
        redMesh,
        blueMat,
        redMat,
        x: lbX,
        y: lensY,
        blueZ,
        redZ,
        width: lbW,
        segW,
      };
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

  // 6. Cherry Poppers roof sculpture, lettering and utility trim.
  if (f.iceCreamCone) addCherryPoppersTruck(bodyGroup, spec, textures);

  // 7. Open-Top Interiors (Mustbang Convertible, Meyers Minx Buggy, Jeepers Dangler)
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

    // Two front bucket seats (seatBackH/seatBackY lower them for bench-seat sedans)
    const seatX = cabinX - 0.14;
    const backH = f.seatBackH ?? 0.38;
    const backY = f.seatBackY ?? 0.27;
    for (const sz of [-cabinW * 0.24, cabinW * 0.24]) {
      addBox(bodyGroup, 0.36, 0.12, cabinW * 0.36, seatMat, seatX, floorY + 0.09, sz);
      addBox(bodyGroup, 0.12, backH, cabinW * 0.36, seatMat, seatX - 0.14, floorY + backY, sz, 0, 0, 0.16);
    }

    // Optional rear bench seat (convertible / jeep)
    if (f.rearBench) {
      addBox(bodyGroup, 0.32, 0.12, cabinW * 0.82, seatMat, seatX - 0.56, floorY + 0.1, 0);
      addBox(bodyGroup, 0.11, f.rearSeatBackH ?? f.seatBackH ?? 0.34, cabinW * 0.82, seatMat,
        seatX - 0.7, floorY + (f.rearSeatBackY ?? backY - 0.01), 0, 0, 0, 0.12);
    }

    // Dashboard & steering wheel
    const dashX = cabinX + cabinLen * 0.36;
    addBox(bodyGroup, 0.22, 0.2, cabinW * 0.96, darkMat, dashX, floorY + 0.15, 0);
    // Steering column + wheel
    const colMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.16, 6),
      darkMat
    );
    colMesh.rotation.z = Math.PI * 0.35;
    colMesh.position.set(dashX - 0.08, floorY + 0.22, -cabinW * 0.24);
    bodyGroup.add(colMesh);
    const wheelRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.04, 8),
      darkMat
    );
    wheelRing.rotation.z = Math.PI * 0.35;
    wheelRing.position.set(dashX - 0.14, floorY + 0.26, -cabinW * 0.24);
    bodyGroup.add(wheelRing);

    // Convertible recessed cockpit walls, center console & folded boot cover
    if (f.convertibleInterior) {
      const deckY = f.cabinDeckY ?? (floorY + 0.09);
      const wallH = 0.13;
      const wallLen = cabinLen + 0.12;
      const innerMat = createPixelMaterial(spec.palette.interior || "#342b24");
      const bootMat = createPixelMaterial(spec.palette.trim || "#262830");

      // Body-colored outer door rails + interior-colored inner door panels
      for (const side of [-1, 1]) {
        const outerZ = side * (spec.width * 0.5 - 0.055);
        const innerZ = side * (spec.width * 0.5 - 0.105);
        addBox(bodyGroup, wallLen, wallH, 0.08, bodyMat, cabinX + 0.04, deckY + wallH * 0.45, outerZ);
        addBox(bodyGroup, wallLen - 0.08, wallH - 0.01, 0.04, innerMat, cabinX + 0.02, deckY + wallH * 0.42, innerZ);
      }

      // Folded soft-top boot cover behind the rear bench
      const bootX = cabinX - cabinLen * 0.5 - 0.05;
      addBox(bodyGroup, 0.18, wallH + 0.01, spec.width * 0.90, bootMat, bootX, deckY + wallH * 0.48, 0);

      // Center console + chrome gear shifter between front seats
      addBox(bodyGroup, 0.52, 0.14, 0.16, darkMat, seatX + 0.16, floorY + 0.13, 0);
      addBox(bodyGroup, 0.03, 0.11, 0.03, chromeMat, seatX + 0.26, floorY + 0.24, 0, 0, 0, -0.18);
      addBox(bodyGroup, 0.05, 0.05, 0.05, darkMat, seatX + 0.28, floorY + 0.30, 0);
    }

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
    wsGroup.position.set(wsX, f.windshieldBaseY ?? (floorY + 0.18), 0);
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

  // 11c. Chrome supercharger blower bursting through the hood (Flame Sabre)
  if (f.superchargerBlower) {
    const blowerX = 1.02;
    const hoodY = 0.6;
    const polishedMat = createPixelMaterial("#aeb9c6");
    const beltMat = createPixelMaterial("#14161b");
    const redMat = createPixelMaterial("#c22a1c");

    // Dark cut-out in the hood the blower pokes through
    addBox(bodyGroup, 0.58, 0.03, 0.48, beltMat, blowerX, hoodY + 0.005, 0);
    // Intake manifold + ribbed blower case
    addBox(bodyGroup, 0.4, 0.1, 0.34, steelMat, blowerX, hoodY + 0.06, 0);
    addBox(bodyGroup, 0.42, 0.16, 0.32, polishedMat, blowerX, hoodY + 0.18, 0);
    for (const ribY of [hoodY + 0.135, hoodY + 0.245]) {
      addBox(bodyGroup, 0.44, 0.03, 0.34, steelMat, blowerX, ribY, 0);
    }
    // Front drive snout, belt and pulleys dropping to the crank
    addBox(bodyGroup, 0.12, 0.15, 0.22, steelMat, blowerX + 0.27, hoodY + 0.18, 0);
    addBox(bodyGroup, 0.05, 0.36, 0.11, beltMat, blowerX + 0.34, hoodY - 0.02, 0);
    for (const [pulleyY, pulleyR] of [[hoodY + 0.18, 0.095], [hoodY - 0.2, 0.075]]) {
      const pulley = new THREE.Mesh(
        new THREE.CylinderGeometry(pulleyR, pulleyR, 0.06, 10),
        polishedMat
      );
      pulley.rotation.z = Math.PI * 0.5;
      pulley.position.set(blowerX + 0.34, pulleyY, 0);
      pulley.castShadow = true;
      bodyGroup.add(pulley);
    }
    // Bug-catcher scoop hat with dark front opening + butterfly dividers
    addBox(bodyGroup, 0.46, 0.05, 0.4, steelMat, blowerX, hoodY + 0.285, 0);
    addBox(bodyGroup, 0.48, 0.1, 0.42, polishedMat, blowerX + 0.02, hoodY + 0.355, 0);
    addBox(bodyGroup, 0.04, 0.07, 0.33, beltMat, blowerX + 0.27, hoodY + 0.355, 0);
    for (const dz of [-0.13, 0, 0.13]) {
      addBox(bodyGroup, 0.045, 0.07, 0.025, polishedMat, blowerX + 0.27, hoodY + 0.355, dz);
    }
    // Red fuel lines down both sides of the case
    for (const side of [-1, 1]) {
      addBox(bodyGroup, 0.34, 0.03, 0.03, redMat, blowerX - 0.02, hoodY + 0.12, side * 0.2);
    }
  }

  // 11d. Whip antenna with ball tip on the front fender (Homer's Pink Sedan)
  if (f.fenderAntenna) {
    const antX = b.xMax - 0.42;
    const antZ = -(halfW - 0.07);
    const baseY = 0.58;
    addBox(bodyGroup, 0.07, 0.05, 0.07, chromeMat, antX, baseY, antZ);
    const whip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.014, 0.66, 5),
      darkMat
    );
    whip.position.set(antX - 0.03, baseY + 0.35, antZ);
    whip.rotation.z = 0.09;
    whip.castShadow = true;
    bodyGroup.add(whip);
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.037, 8, 6),
      createPixelMaterial("#f4f7fa")
    );
    tip.position.set(antX - 0.06, baseY + 0.69, antZ);
    tip.castShadow = true;
    bodyGroup.add(tip);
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

  // 16. Famous-car signature gear (#62-82, features.famousGear)
  if (f.famousGear) {
    const M = (c, extra) => createPixelMaterial(c, extra);
    const cyl = (rT, rB, h, mat, x, y, z, seg = 10, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg), mat);
      mesh.position.set(x, y, z);
      if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      bodyGroup.add(mesh);
      return mesh;
    };
    const ball = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      bodyGroup.add(mesh);
      return mesh;
    };
    const cone = (r, h, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), mat);
      mesh.position.set(x, y, z);
      if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
      mesh.castShadow = true;
      bodyGroup.add(mesh);
      return mesh;
    };
    const redMat = M("#d92b20");
    const glowCyan = M("#2ee6e0", { emissive: "#0b5550" });
    const glowRed = M("#ff2a20", { emissive: "#660b08" });

    switch (f.famousGear) {
      case "delorean": {
        // Twin rear vent stacks + Mr Fusion + glowing side cables
        for (const sz of [-0.34, 0.34]) {
          addBox(bodyGroup, 0.52, 0.3, 0.34, darkMat, -1.42, 0.92, sz, 0, 0, 0.28);
          addBox(bodyGroup, 0.4, 0.06, 0.28, steelMat, -1.5, 1.06, sz, 0, 0, 0.28);
          addBox(bodyGroup, 2.5, 0.035, 0.035, glowCyan, -0.1, 0.52, sz > 0 ? halfW + 0.02 : -halfW - 0.02);
        }
        cyl(0.11, 0.14, 0.3, M("#f2f0e8"), -0.95, 1.0, 0, 9);
        addBox(bodyGroup, 0.16, 0.1, 0.16, glowCyan, -0.95, 1.18, 0);
        addBox(bodyGroup, 0.3, 0.22, 0.5, darkMat, -0.62, 0.92, 0);
        break;
      }
      case "ecto": {
        // Roof rack with tanks, dome light, antenna; red tail fins
        addBox(bodyGroup, 1.7, 0.07, 1.15, steelMat, -0.55, roofY + 0.06, 0);
        cyl(0.17, 0.17, 1.1, M("#7ec8e8"), -0.95, roofY + 0.26, -0.28, 10, 0, 0, Math.PI / 2);
        cyl(0.14, 0.14, 0.85, M("#f2c230"), -0.85, roofY + 0.24, 0.3, 10, 0, 0, Math.PI / 2);
        addBox(bodyGroup, 0.5, 0.22, 0.6, darkMat, -0.1, roofY + 0.2, 0);
        ball(0.13, M("#2274ff", { emissive: "#0b2255" }), 0.42, roofY + 0.16, 0, 1, 0.75, 1);
        cyl(0.012, 0.012, 0.85, darkMat, -1.35, roofY + 0.45, 0.45, 5, 0, 0, 0.12);
        for (const sz of [-halfW + 0.06, halfW - 0.06]) {
          addBox(bodyGroup, 0.72, 0.34, 0.07, redMat, -1.58, 0.82, sz, 0, 0, -0.18);
        }
        break;
      }
      case "batmobile": {
        // Twin bubble canopies, rear turbine + flame, bat fins
        const bubbleMat = M("#5ea8c8", { transparent: true, opacity: 0.72 });
        for (const sz of [-0.36, 0.36]) {
          ball(0.34, bubbleMat, -0.12, 0.72, sz, 1.25, 0.85, 0.95);
          addBox(bodyGroup, 0.66, 0.42, 0.07, darkMat, -1.62, 0.78, sz * 1.9, 0, 0, -0.22);
          addBox(bodyGroup, 0.5, 0.03, 0.03, redMat, 1.55, 0.5, sz * 2.05);
        }
        cyl(0.17, 0.2, 0.42, steelMat, -1.95, 0.58, 0, 12, 0, 0, Math.PI / 2);
        cone(0.13, 0.55, M("#f06414", { emissive: "#5a2405" }), -2.42, 0.58, 0, 0, 0, Math.PI / 2);
        cone(0.07, 0.38, M("#f8c832", { emissive: "#5a4405" }), -2.38, 0.58, 0, 0, 0, Math.PI / 2);
        break;
      }
      case "kitt": {
        // Red scanner bar in the nose + rear lip spoiler
        addBox(bodyGroup, 0.06, 0.07, 0.72, darkMat, b.xMax + 0.01, 0.5, 0);
        addBox(bodyGroup, 0.04, 0.045, 0.34, glowRed, b.xMax + 0.04, 0.5, 0.1);
        addBox(bodyGroup, 0.3, 0.05, spec.width * 0.92, darkMat, b.xMin + 0.16, 0.78, 0, 0, 0, 0.18);
        break;
      }
      case "ateam": {
        // Roof spoiler, sun visor, front guard
        addBox(bodyGroup, 0.42, 0.07, spec.width * 0.94, darkMat, b.xMin + 0.24, roofY + 0.16, 0, 0, 0, 0.14);
        for (const sz of [-0.55, 0.55]) {
          addBox(bodyGroup, 0.08, 0.18, 0.08, darkMat, b.xMin + 0.3, roofY + 0.05, sz);
        }
        const roofFront = spec.profilePoints.find(point => point.tag === "roof").x;
        // Seat the rear edge on the roof; only the lip projects across the windshield.
        addBox(bodyGroup, 0.3, 0.055, spec.width * 0.9, darkMat, roofFront + 0.065, roofY - 0.023, 0, 0, 0, -0.26);
        addBox(bodyGroup, 0.09, 0.09, spec.width * 0.8, steelMat, b.xMax + 0.09, 0.62, 0);
        addBox(bodyGroup, 0.09, 0.09, spec.width * 0.8, steelMat, b.xMax + 0.09, 0.36, 0);
        for (const sz of [-0.45, 0.45]) {
          addBox(bodyGroup, 0.09, 0.42, 0.09, steelMat, b.xMax + 0.09, 0.49, sz);
        }
        break;
      }
      case "mach5": {
        for (const sz of [-halfW + 0.08, halfW - 0.08]) {
          addBox(bodyGroup, 0.62, 0.3, 0.06, M("#f4f6f8"), -1.56, 0.72, sz, 0, 0, -0.15);
          addBox(bodyGroup, 0.34, 0.16, 0.05, redMat, 1.62, 0.52, sz, 0, 0, 0.2);
        }
        for (const sz of [-0.3, 0.3]) {
          cyl(0.07, 0.09, 0.3, steelMat, -1.92, 0.42, sz, 9, 0, 0, Math.PI / 2);
        }
        break;
      }
      case "flintstone": {
        // Fabric canopy on wooden posts + log axles
        const woodMat = M("#6d452c");
        for (const sx of [-0.95, 0.75]) {
          for (const sz of [-0.62, 0.62]) {
            cyl(0.045, 0.05, 0.85, woodMat, sx, 1.05, sz, 7);
          }
        }
        addBox(bodyGroup, 2.05, 0.07, 1.5, M("#e8dcc0"), -0.1, 1.5, 0, 0, 0, 0.03);
        addBox(bodyGroup, 2.05, 0.16, 0.05, M("#d8c8a8"), -0.1, 1.4, 0.74);
        addBox(bodyGroup, 2.05, 0.16, 0.05, M("#d8c8a8"), -0.1, 1.4, -0.74);
        for (const sx of [-0.98, 0.98]) {
          cyl(0.09, 0.09, 1.7, woodMat, sx, 0.34, 0, 8, Math.PI / 2);
        }
        break;
      }
      case "hippie": {
        // Surfboard on the roof
        const board = ball(0.5, M("#f2c230"), -0.25, roofY + 0.14, 0, 2.1, 0.14, 0.52);
        board.rotation.y = 0.05;
        addBox(bodyGroup, 1.7, 0.03, 0.16, M("#e0345a"), -0.25, roofY + 0.2, 0);
        for (const sx of [-0.85, 0.35]) {
          addBox(bodyGroup, 0.08, 0.1, 0.9, steelMat, sx, roofY + 0.04, 0);
        }
        break;
      }
      case "conch": {
        // Smokestack, bell, cowcatcher + two trailing tour cars
        cyl(0.09, 0.13, 0.5, darkMat, 1.28, 1.2, 0, 10);
        cyl(0.17, 0.1, 0.16, darkMat, 1.28, 1.5, 0, 10);
        ball(0.1, M("#f2c230"), 0.82, 1.22, 0, 1, 1.15, 1);
        addBox(bodyGroup, 0.42, 0.4, 1.15, M("#f2c230"), 1.82, 0.34, 0, 0, 0, -0.55);
        const carColors = ["#2aa8a0", "#f06414"];
        carColors.forEach((color, i) => {
          const cx = -2.35 - i * 1.95;
          addBox(bodyGroup, 1.7, 0.16, 1.3, M(color), cx, 0.52, 0);
          addBox(bodyGroup, 1.78, 0.08, 1.42, M("#f6e8c8"), cx, 1.42, 0);
          for (const px of [-0.78, 0.78]) {
            for (const pz of [-0.6, 0.6]) {
              cyl(0.04, 0.04, 0.85, steelMat, cx + px, 1.0, pz, 6);
            }
          }
          for (const bx of [-0.45, 0.15]) {
            addBox(bodyGroup, 0.34, 0.09, 1.12, M("#8a5a34"), cx + bx, 0.78, 0);
            addBox(bodyGroup, 0.08, 0.34, 1.12, M("#8a5a34"), cx + bx - 0.18, 0.94, 0);
          }
          for (const wx of [-0.58, 0.58]) {
            for (const wz of [-0.62, 0.62]) {
              cyl(0.22, 0.22, 0.1, darkMat, cx + wx, 0.22, wz, 12, Math.PI / 2);
            }
          }
          addBox(bodyGroup, 0.5, 0.07, 0.12, steelMat, cx + 1.05, 0.44, 0);
        });
        break;
      }
      case "cyber": {
        addCyberSideGlazing(bodyGroup, spec, halfW);
        addCyberFenders(bodyGroup, spec, halfW);
        addCyberNoseLight(bodyGroup, spec, halfW);
        // The tail plane slopes slightly inward, so tuck the lens into that face.
        const rearBar = addBox(bodyGroup, 0.018, 0.024, spec.width * 0.958, glowRed,
          b.xMin + 0.011, 0.896, 0);
        // Avoid tiny aliasing shadows from the inset luminous strips.
        rearBar.castShadow = false;
        rearBar.receiveShadow = false;
        for (const side of [-1, 1]) {
          addBox(bodyGroup, 1.46, 0.105, 0.052, darkMat, 0, 0.335, side * halfW);
        }
        break;
      }
      case "countach": {
        // Fender flares + roof intake
        for (const wx of [-1.12, 1.12]) {
          for (const sz of [-halfW - 0.02, halfW + 0.02]) {
            addBox(bodyGroup, 0.72, 0.34, 0.09, darkMat, wx, 0.42, sz);
          }
        }
        addBox(bodyGroup, 0.4, 0.12, 0.5, darkMat, -0.15, roofY + 0.03, 0);
        break;
      }
      case "cobra": {
        // Chrome side pipes, roll hoop, hood scoop
        for (const sz of [-halfW - 0.03, halfW + 0.03]) {
          cyl(0.055, 0.055, 1.35, chromeMat, -0.15, 0.34, sz, 9, 0, 0, Math.PI / 2);
        }
        const hoop = new THREE.Mesh(
          new THREE.TorusGeometry(0.3, 0.04, 8, 16, Math.PI),
          chromeMat
        );
        hoop.position.set(-0.62, 0.62, -0.34);
        hoop.rotation.y = Math.PI / 2;
        hoop.castShadow = true;
        bodyGroup.add(hoop);
        addBox(bodyGroup, 0.42, 0.12, 0.4, bodyMat, 0.95, 0.62, 0);
        addBox(bodyGroup, 0.3, 0.07, 0.3, darkMat, 1.02, 0.66, 0);
        break;
      }
      case "corsa98": {
        // Fitted lenses, bumpers and arch moldings use the common body atlas.
        // Only the little roof aerial needs a separate mesh.
        cyl(0.009, 0.012, 0.27, darkMat, -0.70, 1.28, 0, 5, 0, 0, 0.32);
        break;
      }
      case "kombiT1": {
        // White bumpers, big round headlights + indicators, VW nose disc,
        // safari windshield frame, twin roof racks with suitcases
        addBox(bodyGroup, 0.22, 0.26, halfW * 2 - 0.02, M("#f2f2ee"), 1.68, 0.34, 0);
        addBox(bodyGroup, 0.22, 0.26, halfW * 2 - 0.02, M("#f2f2ee"), -1.8, 0.36, 0);
        for (const sz of [-halfW + 0.22, halfW - 0.22]) {
          cyl(0.16, 0.16, 0.1, M("#f4eed2"), 1.7, 0.68, sz, 14, 0, 0, Math.PI / 2);
          cyl(0.18, 0.18, 0.06, steelMat, 1.68, 0.68, sz, 14, 0, 0, Math.PI / 2);
          ball(0.07, M("#f08a1c"), 1.7, 0.92, sz, 0.6, 1, 1);
        }
        cyl(0.24, 0.24, 0.07, steelMat, 1.7, 0.95, 0, 18, 0, 0, Math.PI / 2);
        cyl(0.17, 0.17, 0.09, M("#22b8d8"), 1.71, 0.95, 0, 18, 0, 0, Math.PI / 2);
        addBox(bodyGroup, 0.06, 0.52, 0.07, darkMat, 1.62, 1.18, 0, 0, 0, -0.32);
        for (const rx of [0.75, -1.05]) {
          for (const sz of [-halfW + 0.14, halfW - 0.14]) {
            cyl(0.03, 0.03, 1.15, steelMat, rx, 1.68, sz, 6, 0, 0, Math.PI / 2);
            for (const dx of [-0.5, 0.5]) {
              cyl(0.025, 0.025, 0.2, steelMat, rx + dx, 1.58, sz, 6);
            }
          }
          for (let i = 0; i < 5; i++) {
            cyl(0.025, 0.025, halfW * 2 - 0.28, steelMat, rx - 0.5 + i * 0.25, 1.68, 0, 6, Math.PI / 2);
          }
          addBox(bodyGroup, 0.85, 0.26, 0.62, M("#a87043"), rx, 1.84, 0);
          addBox(bodyGroup, 0.87, 0.07, 0.64, M("#7a4a28"), rx, 1.84, 0);
        }
        break;
      }
      case "golSpoiler": {
        // Black rear spoiler on two feet + grey bumpers
        addBox(bodyGroup, 0.3, 0.06, halfW * 2 - 0.3, darkMat, -1.64, 0.96, 0, 0, 0, 0.08);
        for (const sz of [-halfW + 0.22, halfW - 0.22]) {
          addBox(bodyGroup, 0.22, 0.14, 0.07, darkMat, -1.6, 0.87, sz, 0, 0, 0.2);
        }
        addBox(bodyGroup, 0.2, 0.26, halfW * 2 - 0.06, M("#5a626e"), 1.68, 0.36, 0);
        addBox(bodyGroup, 0.2, 0.26, halfW * 2 - 0.06, M("#5a626e"), -1.7, 0.38, 0);
        break;
      }
      case "blackBumpers": {
        addBox(bodyGroup, 0.2, 0.3, halfW * 2 - 0.06, darkMat, 1.62, 0.34, 0);
        addBox(bodyGroup, 0.2, 0.3, halfW * 2 - 0.06, darkMat, -1.64, 0.36, 0);
        break;
      }
      case "unoLadder": {
        // Roof ladder (firma Uno) + roof rails
        for (const sz of [-0.34, 0.34]) {
          addBox(bodyGroup, 1.9, 0.05, 0.06, M("#c9a84c"), -0.15, roofY + 0.14, sz);
          addBox(bodyGroup, 1.7, 0.04, 0.05, darkMat, -0.15, roofY + 0.05, sz * 1.55);
        }
        for (let i = 0; i < 7; i++) {
          addBox(bodyGroup, 0.06, 0.05, 0.72, M("#c9a84c"), -1.0 + i * 0.29, roofY + 0.14, 0);
        }
        break;
      }
      case "saveiroBed": {
        // Open cargo bed walls + tailgate + spare wheel in the bed
        for (const sz of [-halfW + 0.05, halfW - 0.05]) {
          addBox(bodyGroup, 1.42, 0.34, 0.09, bodyMat, -1.12, 0.86, sz);
        }
        addBox(bodyGroup, 0.09, 0.34, halfW * 2 - 0.1, bodyMat, -1.8, 0.86, 0);
        addBox(bodyGroup, 1.42, 0.06, halfW * 2 - 0.16, darkMat, -1.12, 0.72, 0);
        cyl(0.27, 0.27, 0.16, darkMat, -1.45, 0.86, -0.32, 14, Math.PI / 2);
        cyl(0.13, 0.13, 0.18, steelMat, -1.45, 0.86, -0.32, 10, Math.PI / 2);
        addBox(bodyGroup, 0.55, 0.34, 0.55, M("#b07a45"), -0.78, 0.92, 0.3);
        for (const sz of [-halfW + 0.12, halfW - 0.12]) {
          cyl(0.045, 0.045, 0.62, darkMat, -0.52, 1.0, sz, 7);
        }
        cyl(0.045, 0.045, halfW * 2 - 0.24, darkMat, -0.52, 1.31, 0, 7, Math.PI / 2);
        break;
      }
      case "bean": {
        // Black hood (Mr Bean's Mini) as a panel over the nose
        addBox(bodyGroup, 0.78, 0.06, halfW * 2 - 0.14, M("#14161c"), 1.02, 0.74, 0, 0, 0, -0.1);
        // Armchair strapped to the roof
        const chairMat = M("#c98d54");
        addBox(bodyGroup, 0.62, 0.14, 0.62, chairMat, -0.15, roofY + 0.12, 0);
        addBox(bodyGroup, 0.14, 0.68, 0.62, chairMat, -0.46, roofY + 0.45, 0, 0, 0, 0.1);
        for (const sz of [-0.36, 0.36]) {
          addBox(bodyGroup, 0.62, 0.3, 0.12, chairMat, -0.15, roofY + 0.32, sz);
        }
        cyl(0.025, 0.025, 0.95, M("#8a6a48"), 0.35, roofY + 0.3, 0.3, 6, 0, 0, 0.9);
        break;
      }
      default:
        break;
    }
  }
}
