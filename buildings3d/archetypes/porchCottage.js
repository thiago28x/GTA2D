import * as THREE from "three";
import {
  createSidingTexture,
  createShingleTexture,
  createCorrugatedTexture,
  createWoodPlankTexture,
  createBrickTexture,
  createGrassTexture,
  createHedgeTexture,
  createDrivewayTexture,
  pickDrivewayColor,
  createPixelMaterial,
} from "../textures.js";
import { createGroundPad, createWorldBox, createGableRoof, createLeanToRoof, createRailing } from "../geometry.js";
import {
  createWindow,
  createFrontDoor,
  createRoofVent,
  createSatelliteDish,
  createCrateStack,
  createPicketFence,
  createStreetlight,
  createMailbox,
  createLawnChair,
  createTrashCan,
  createBarrel,
  createPottedShrub,
  createClothesline,
} from "../props.js";
import { createLeafyTree, createHedge } from "../shop-exterior.js";
import { createParkBench, createPlanterBox } from "../street-props.js";
import { createVariationRng } from "../variations.js";
import { addViceKeyWallDetail } from "../vice-key-building-looks.js";

/**
 * Archetype: Porch Cottage & Brick-Chimney Farmhouse (References #1 & #4)
 * - variant "recessedPorch": Ref #1 Front-Porch Cottage (blue siding, grey gable roof,
 *   recessed wooden porch, pink window awning, AC unit, picket fence, utility pole)
 * - variant "farmhouse": Ref #4 Brick-Chimney Farmhouse (salmon siding, dark green corrugated
 *   gable roof, silver lean-to porch with white railings, tall brick side chimney, satellite dish)
 */
export function buildPorchCottage(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const f = recipe.features;
  const cfg = recipe.cottage;
  const isFarmhouse = cfg.variant === "farmhouse";

  const wallTex = createSidingTexture(pal.wall, recipe.seed + 11);
  const roofTex =
    recipe.roofStyle === "corrugated"
      ? createCorrugatedTexture(pal.roof, recipe.seed + 22)
      : createShingleTexture(pal.roof, recipe.seed + 22);
  const porchFloorTex = createWoodPlankTexture(pal.porchWood || "#a5693c", recipe.seed + 33);
  textures.push(wallTex, roofTex, porchFloorTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const roofTrimMat = createPixelMaterial(pal.roofTrim);
  const porchFloorMat = createPixelMaterial(porchFloorTex);
  const railMat = createPixelMaterial(pal.railColor || "#7d4c2c");
  const foundationMat = createPixelMaterial(pal.foundation || "#585250");

  const w = cfg.width;
  const d = cfg.depth;
  root.userData.fitFoundation = true;
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight;
  const roofH = cfg.roofHeight;
  const slabH = 0.16;

  // Main house body
  const slab = createWorldBox(w + 0.1, slabH, d + 0.1, foundationMat);
  slab.position.y = slabH * 0.5;
  slab.userData.footing = "slab";
  root.add(slab);

  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.y = slabH + wallH * 0.5;
  root.add(walls);

  // Keep the authored roof and prop anchors on detailed and custom homes.
  const varyRoof = !recipe.details && !recipe.exteriorLook && !recipe.npcProperty &&
    (recipe.label === "Cottage" || recipe.label === "Farmhouse");
  const sidePorch = varyRoof && !isFarmhouse && recipe.seed % 5 === 0;
  const frontGable = sidePorch || varyRoof && !isFarmhouse && recipe.seed % 2 !== 0;
  const mainRoof = createGableRoof({
    width: sidePorch ? w*.54 : w,
    depth: d + (isFarmhouse ? 0 : cfg.porchDepth),
    ridgeHeight: roofH,
    overhangX: 0.34,
    overhangZ: 0.32,
    thickness: 0.14,
    roofMaterial: roofMat,
    trimMaterial: roofTrimMat,
    gableWallMaterial: wallMat,
    ridgeAxis: frontGable ? "z" : "x",
  });
  mainRoof.position.set(sidePorch ? w*.23 : 0, slabH + wallH, isFarmhouse ? 0 : cfg.porchDepth * 0.5);
  root.add(mainRoof);

  if (varyRoof) {
    const eave = slabH + wallH;
    const front = d / 2 + (isFarmhouse ? 0 : cfg.porchDepth);
    const trim = (x,y,z,width,height,depth,mat=roofTrimMat) => {
      const part = createWorldBox(width,height,depth,mat);
      part.position.set(x,eave+y,z);
      root.add(part);
      return part;
    };
    if (sidePorch) {
      // The sitting room fills the right side of the deck. A lower shed roof
      // runs from the gable shoulder to the open entry on the left.
      trim(w*.23,-wallH/2,front-cfg.porchDepth/2,w*.54,wallH,cfg.porchDepth,wallMat);
      const wing = createLeanToRoof({
        width:d+cfg.porchDepth+.62,depth:w*.46+.86,slopeDrop:.47,thickness:.11,
        roofMaterial:roofMat,trimMaterial:roofTrimMat,
        fillMaterial:wallMat,fillWidth:d+cfg.porchDepth,
      });
      wing.rotation.y=-Math.PI/2;
      wing.position.set(-w*.27+.11,eave-.04,mainRoof.position.z);
      root.add(wing);
      trim(-w*.27,.08,front,w*.46,.17,.17);
      trim(w*.23,.04,front,w*.54,.13,.13);
      for(let i=0;i<4;i++) trim(w*.23,.43+i*.15,front+.04,.82-i*.1,.075,.1,railMat);
    } else if (frontGable) {
      // King-post truss spanning the veranda, with an inset louvered vent.
      trim(0,.04,front,w,.14,.16);
      for (const side of [-1,1]) {
        trim(side*1.25,.38,front+.04,.12,1.21,.11).rotation.z=side*.94;
      }
      trim(0,.64,front,.9,.62,.12,foundationMat);
      for (const y of [.4,.55,.7,.85]) trim(0,y,front+.09,1,.065,.12);
      trim(0,1.2,front,.13,.55,.14);
    } else if (!isFarmhouse) {
      // A cross gable follows the two porch posts flanking the entry.
      const x=-w*.255;
      const canopy=createGableRoof({
        width:w*.41,depth:2.12,ridgeHeight:1.04,ridgeAxis:"z",
        overhangX:.09,overhangZ:.15,thickness:.10,
        roofMaterial:roofMat,trimMaterial:roofTrimMat,gableWallMaterial:wallMat,
      });
      canopy.position.set(x,eave,front-.82);
      root.add(canopy);
      trim(x,.02,front+.25,w*.43,.15,.15);
      trim(x,.47,front+.27,.46,.46,.09,foundationMat).rotation.z=Math.PI/4;
      trim(x,.47,front+.33,.31,.31,.055,railMat).rotation.z=Math.PI/4;
    } else {
      // One broad hayloft or twin narrow dormers, below the dish and ridge.
      const paired=recipe.seed%2===0;
      const span=paired ? 1.18 : 2.66;
      for (const x of paired ? [-w*.215,w*.215] : [0]) {
        trim(x,.63,1.1,span,1.12,1.5,wallMat);
        trim(x,.86,1.87,span-.19,.54,.08,foundationMat);
        trim(x,.58,1.91,span+.06,.09,.18);
        for (let i=paired?0:-1;i<=(paired?0:1);i++) trim(x+i*.61,.86,1.93,.06,.53,.08);
        const dormer=createGableRoof({
          width:span,depth:1.5,ridgeHeight:paired?.33:.42,ridgeAxis:"z",
          overhangX:.13,overhangZ:.1,thickness:.08,
          roofMaterial:roofMat,trimMaterial:roofTrimMat,gableWallMaterial:wallMat,
        });
        dormer.position.set(x,eave+1.19,1.1);
        root.add(dormer);
      }
    }
  }

  // =========================================================
  // PORCH (+Z front face)
  // =========================================================
  const pDepth = cfg.porchDepth;
  const porchZ = d * 0.5 + pDepth * 0.5;

  // Wooden porch deck
  const deck = createWorldBox(w, 0.18, pDepth, porchFloorMat, 1.5);
  deck.position.set(0, 0.09, porchZ);
  deck.userData.footing = "slab";
  root.add(deck);

  // Porch posts along +Z front edge
  const postY = isFarmhouse ? wallH - 0.36 : wallH;
  const postXs = sidePorch ? [-w*.46,-w*.055] : [-w * 0.46, -w * 0.05, w * 0.46];
  for (const px of postXs) {
    const post = createWorldBox(0.15, postY, 0.15, railMat);
    post.position.set(px, 0.18 + postY * 0.5, d * 0.5 + pDepth - 0.1);
    root.add(post);
  }

  if (!sidePorch) {
    // Porch railing on right half of porch (leaving left opening for front step)
    const rightRailLen = w * 0.5;
    const frontRail = createRailing({
      length: rightRailLen,
      height: 0.72,
      material: railMat,
      slatted: !isFarmhouse,
    });
    frontRail.position.set(w * 0.21, 0.18, d * 0.5 + pDepth - 0.1);
    root.add(frontRail);
  }

  const sideRailR = createRailing({
    length: pDepth - 0.12,
    height: 0.72,
    material: railMat,
    slatted: !isFarmhouse,
  });
  sideRailR.rotation.y = Math.PI / 2;
  sideRailR.position.set((sidePorch ? -1 : 1) * w * 0.46, 0.18, porchZ);
  root.add(sideRailR);

  // Front concrete step mat
  const stepMat = createWorldBox(1.15, 0.1, 0.52, createPixelMaterial("#dcd3be"));
  stepMat.position.set(-w * 0.26, 0.05, d * 0.5 + pDepth + 0.26);
  stepMat.userData.footing = "slab";
  root.add(stepMat);

  // Lean-to silver corrugated porch roof for Farmhouse (Ref #4)
  if (isFarmhouse) {
    const porchRoofTex = createCorrugatedTexture(pal.porchRoof || "#c4c8c9", recipe.seed + 44);
    textures.push(porchRoofTex);
    const porchRoof = createLeanToRoof({
      width: w + 0.45,
      depth: pDepth + 0.38,
      slopeDrop: 0.42,
      thickness: 0.1,
      roofMaterial: createPixelMaterial(porchRoofTex),
      trimMaterial: createPixelMaterial(pal.railColor || "#e4e6e8"),
    });
    porchRoof.position.set(0, slabH + wallH - 0.42, porchZ + 0.14);
    root.add(porchRoof);
  }

  // Front door + porch window on +Z wall
  const door = createFrontDoor({
    doorColor: pal.door,
    hasAwning: false,
  });
  door.position.set(-w * 0.24, slabH, d * 0.5);
  root.add(door);

  const porchWin = createWindow({ hasAC: false });
  porchWin.position.set(w * 0.22, slabH + 1.15, d * 0.5 + (sidePorch ? pDepth : 0));
  root.add(porchWin);
  addViceKeyWallDetail(root, recipe.exteriorLook, w * .22, slabH + .43, d * .5);

  // =========================================================
  // SIDE WALLS (+X right gable & -X left gable)
  // =========================================================
  if (isFarmhouse) {
    // Two windows flanking the tall external brick chimney on +X wall (Ref #4)
    const winA = createWindow({ width: 0.76, height: 0.84, hasAC: false });
    winA.position.set(w * 0.5, slabH + 1.15, d * 0.28);
    winA.rotation.y = Math.PI / 2;
    root.add(winA);

    const winB = createWindow({ width: 0.72, height: 0.8, hasAC: false });
    winB.position.set(w * 0.5, slabH + 1.15, -d * 0.28);
    winB.rotation.y = Math.PI / 2;
    root.add(winB);

    if (f.chimney) {
      const brickTex = createBrickTexture(pal.chimney || "#a84b39", recipe.seed + 55);
      textures.push(brickTex);
      const brickMat = createPixelMaterial(brickTex);

      // Wide chimney base rising from ground up past roof
      const chimBase = createWorldBox(0.72, wallH + 0.4, 1.05, brickMat);
      chimBase.position.set(w * 0.5 + 0.28, (wallH + 0.4) * 0.5, 0.05);
      chimBase.userData.buildingProp = "chimney";
      root.add(chimBase);

      const chimShaft = createWorldBox(0.56, roofH + 1.25, 0.68, brickMat);
      chimShaft.position.set(w * 0.5 + 0.2, wallH + (roofH + 1.25) * 0.5, 0.05);
      chimShaft.userData.buildingProp = "chimney";
      root.add(chimShaft);

      const chimCap = createWorldBox(0.66, 0.14, 0.78, createPixelMaterial("#dcd8cc"));
      chimCap.position.set(w * 0.5 + 0.2, wallH + roofH + 1.28, 0.05);
      chimCap.userData.buildingProp = "chimney";
      root.add(chimCap);
    }

    // Stacked firewood/crates along front-right corner (Ref #4)
    const crates = createCrateStack({ colorA: "#7c4c2c", colorB: "#5c351e" });
    crates.position.set(w * 0.5 + 0.45, 0, d * 0.5 + pDepth * 0.35);
    crates.userData.groundY = crates.position.y;
    crates.userData.buildingProp = "crates";
    root.add(crates);
  } else {
    // Ref #1: Centered 4-pane window with AC unit on +X gable wall
    const gableWin = createWindow({ hasAC: f.acUnit });
    gableWin.position.set(w * 0.5, slabH + 1.15, 0.15);
    gableWin.rotation.y = Math.PI / 2;
    root.add(gableWin);

    // Left wall (-X) window + bright pink fabric awning (Ref #1 signature detail!)
    const leftWin = createWindow({ hasAC: false });
    leftWin.position.set(-w * 0.5, slabH + 1.15, 0.1);
    leftWin.rotation.y = -Math.PI / 2;
    root.add(leftWin);

    if (f.doorAwning) {
      const awning = createLeanToRoof({
        width: 1.55,
        depth: 0.85,
        slopeDrop: 0.38,
        thickness: 0.08,
        roofMaterial: createPixelMaterial(pal.awning || "#e5567b"),
        trimMaterial: createPixelMaterial("#a83454"),
      });
      awning.rotation.y = -Math.PI / 2;
      awning.position.set(-w * 0.5 - 0.42, slabH + 1.65, 0.1);
      awning.userData.buildingProp = "awning";
      root.add(awning);
    }
  }

  // Roof details
  if (f.roofVent) {
    const vent = createRoofVent();
    vent.position.set(w * 0.28, slabH + wallH + roofH * 0.55, 0.55);
    if (varyRoof) {
      vent.position.z = isFarmhouse ? -d*.225 : mainRoof.position.z-d*.27;
      const run = sidePorch ? .05/.27 : frontGable ? .56 : Math.abs(vent.position.z-mainRoof.position.z)/(d*.5+mainRoof.position.z);
      vent.position.y=slabH+wallH+roofH*(1-run);
    }
    vent.userData.buildingProp = "vent";
    root.add(vent);
  }
  if (f.tvAntenna || isFarmhouse) {
    const dish = createSatelliteDish();
    dish.position.set(-w * 0.15, slabH + wallH + roofH + 0.04, -0.15);
    if (varyRoof) dish.position.set(frontGable ? mainRoof.position.x : -w*.15,slabH+wallH+roofH+.12,mainRoof.position.z);
    dish.userData.buildingProp = "dish";
    root.add(dish);
  }

  // Yard base (grass slab, driveway, fence, trees) is separate from the
  // lived-in yard props: detailed placements get the props without the base.
  if (f.yardBase || recipe.details?.yardProps) {
    const yardGroup = new THREE.Group();
    // Every copy rolls its own props: presence and colors vary by seed.
    const rng = createVariationRng((recipe.seed || 1) * 7919 + 13);
    const pick = (arr) => arr[Math.floor(rng() * arr.length)];
    const chance = (p) => rng() < p;
    const propColors = ["#e0345a", "#1fa8b8", "#e0a81c", "#2e6b3e", "#6d3b8a", "#e4572e", "#2b4c7e", "#ef7aa8"];
    const woodTones = ["#9a6538", "#7c4c2c", "#b07a45", "#6d452c", "#8a5a34"];

    if (f.yardBase) {
      const grassTex = createGrassTexture("#6aa83f", recipe.seed + 77);
      const driveTex = createDrivewayTexture(pickDrivewayColor(recipe.seed), recipe.seed + 88);
      textures.push(grassTex, driveTex);

      const grass = createGroundPad(15, 0.24, 14, createPixelMaterial(grassTex), 3.0);
      grass.userData.lawn = true;
      grass.position.set(0, -0.12, 0.4);
      grass.castShadow = false;
      yardGroup.add(grass);

      // Side driveway strip
      const drive = createGroundPad(3.4, 0.04, 11, createPixelMaterial(driveTex), 2.0);
      drive.position.set(-w * 0.5 - 2.3, 0.015, 0.5);
      drive.castShadow = false;
      drive.userData.isDriveway = true;
      yardGroup.add(drive);
    }

    if (f.yardBase && !isFarmhouse) {
      // Wooden picket fence with clean entrance gap & utility pole/streetlight (Ref #1)
      const fenceL = createPicketFence(1.7);
      fenceL.position.set(-w * 0.48, 0, d * 0.5 + pDepth + 1.85);
      yardGroup.add(fenceL);

      const fenceR = createPicketFence(2.3);
      fenceR.position.set(w * 0.25, 0, d * 0.5 + pDepth + 1.85);
      yardGroup.add(fenceR);

      const pole = createStreetlight("#6d452c");
      pole.position.set(-w * 0.5 - 0.65, 0, d * 0.5 + pDepth + 0.5);
      pole.rotation.y = Math.PI;
      yardGroup.add(pole);
    }

    // --- Yard dressing: foliage, beds, path and lived-in props. Mirrored
    // by seed parity so rows of the same preset don't read as clones. ---
    const frontZ = d * 0.5 + pDepth;
    const flowerColors = ["#f0705b", "#f5cb4c", "#f064a8", "#ffffff", "#e65038"];
    const soilMat = createPixelMaterial("#5d4226");
    const bushTexLight = createHedgeTexture("#5eb844", recipe.seed + 91);
    const bushTexDark = createHedgeTexture("#429138", recipe.seed + 92);
    textures.push(bushTexLight, bushTexDark);
    const bushMatLight = createPixelMaterial(bushTexLight);
    const bushMatDark = createPixelMaterial(bushTexDark);

    // Foundation flower beds along porch front and +X side wall.
    const bed = (bx, bz, len, rotY) => {
      const g = new THREE.Group();
      const soil = createWorldBox(len, 0.16, 0.55, soilMat);
      soil.position.y = 0.08;
      g.add(soil);
      const n = Math.max(3, Math.round(len / 0.42));
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + (i + 0.5) * (len / n);
        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.24, 0),
          i % 2 ? bushMatLight : bushMatDark
        );
        bush.position.set(x, 0.3, (i % 3 - 1) * 0.1);
        bush.castShadow = true;
        g.add(bush);
        const flower = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 7, 6),
          createPixelMaterial(pick(flowerColors))
        );
        flower.position.set(x + 0.12, 0.48, 0.14);
        g.add(flower);
      }
      g.position.set(bx, 0, bz);
      g.rotation.y = rotY;
      yardGroup.add(g);
    };
    if (f.yardBase) {
      bed(w * 0.18, frontZ + 0.42, w * 0.72, 0);
      bed(w * 0.5 + 0.42, -0.2, d * 0.72, Math.PI / 2);
    } else {
      // Compact lot without yardBase: hug the porch/wall edges so beds stay inside the lot apron.
      bed(w * 0.22, frontZ + 0.28, w * 0.52, 0);
      bed(w * 0.5 + 0.36, -0.15, d * 0.65, Math.PI / 2);
    }

    // Stepping-stone path from porch step to the fence gap.
    for (let i = 0; f.yardBase && i < 4; i++) {
      const stone = createGroundPad(0.72, 0.05, 0.5, createPixelMaterial("#cfc6b4"));
      stone.position.set(-w * 0.26 + (i % 2 ? 0.09 : -0.09), 0.025, frontZ + 0.85 + i * 0.62);
      stone.castShadow = false;
      stone.userData.keepPad = true;
      yardGroup.add(stone);
    }

    // Trees: front yard opposite the driveway (driveway strip on -X stays
    // clear), smaller one at the back corner. Seed jitters within the zone.
    const jitter = ((recipe.seed * 37) % 10) / 10 - 0.5;
    if (f.yardBase) {
    const tree = createLeafyTree(1.05);
    tree.position.set(w * 0.5 + 2.7 + jitter * 0.7, 0, frontZ + 1.55 + jitter * 0.4);
    tree.userData.buildingProp = "tree";
    yardGroup.add(tree);
    const backTree = createLeafyTree(0.85);
    backTree.position.set(w * 0.5 + 2.5 - jitter * 0.6, 0, -d * 0.5 - 2.0);
    backTree.userData.buildingProp = "backTree";
    yardGroup.add(backTree);

    // Hedge along the front edge, right segment only (left is driveway).
    const hedge = createHedge(2.4 + Math.abs(jitter));
    hedge.position.set(w * 0.5 + 2.9, 0, frontZ + 2.65);
    hedge.userData.buildingProp = "hedge";
    yardGroup.add(hedge);
    }

    // Mailbox on the grass strip at the driveway mouth; bench + lawn chairs
    // spread across the front yard, clear of path, beds and hedge.
    const mailbox = createMailbox(pick(["#567064", "#2b4c7e", "#7e2a3c", "#3a3f44", "#17877b"]));
    mailbox.position.set(-w * 0.5 - 0.42, 0, frontZ + 2.7);
    mailbox.userData.buildingProp = "mailbox";
    yardGroup.add(mailbox);
    if (chance(0.75)) {
      const bench = createParkBench(pick(woodTones));
      if (f.yardBase) {
        bench.position.set(w * 0.5 + 0.95, 0, frontZ + 1.25);
        bench.rotation.y = jitter * 0.3;
      } else {
        // Keep the bench square to the house and clear of the front flower bed.
        bench.position.set(w * 0.5 + 0.85, 0, frontZ + 0.92);
        bench.rotation.y = 0;
      }
      bench.userData.buildingProp = "bench";
      yardGroup.add(bench);
    }
    const chairCount = chance(0.85) ? (chance(0.7) ? 2 : 1) : 0;
    for (let i = 0; i < chairCount; i++) {
      const chair = createLawnChair({ seatColor: pick(propColors) });
      if (f.yardBase) {
        chair.position.set(0.55 + i * 0.9, 0, frontZ + 1.3);
        chair.rotation.y = -0.18 + i * 0.3 + jitter * 0.2;
      } else {
        chair.position.set(0.55 + i * 0.9, 0, frontZ + 1.05);
        chair.rotation.y = -0.14 + i * 0.28;
      }
      chair.userData.buildingProp = "chair:" + i;
      yardGroup.add(chair);
    }

    // Side-yard clutter: bins, barrel, planter by the porch steps.
    const bin = createTrashCan(pick(["#2e5c4e", "#4a5a48", "#3a3f44", "#2b4c7e", "#6d452c"]));
    bin.position.set(w * 0.5 + (f.yardBase ? 0.72 : 0.45), 0, -d * 0.5 - (f.yardBase ? 0.45 : 0.35));
    bin.userData.buildingProp = "bin";
    yardGroup.add(bin);
    const barrel = createBarrel({ color: pick(["#2c7a73", "#7a4a2c", "#b03030", "#2b4c7e", "#c98f10"]) });
    if (f.yardBase) {
      barrel.position.set(w * 0.5 + 1.45, 0, -d * 0.5 - 0.45);
    } else {
      barrel.position.set(w * 0.5 - 0.25, 0, -d * 0.5 - 0.45);
    }
    barrel.userData.buildingProp = "barrel";
    yardGroup.add(barrel);
    if (chance(0.8)) {
      const planter = createPlanterBox();
      planter.position.set(f.yardBase ? -w * 0.26 + 1.55 : -w * 0.26 + 1.45, 0, frontZ + (f.yardBase ? 0.42 : 0.28));
      planter.userData.buildingProp = "planter";
      yardGroup.add(planter);
    }
    if (chance(0.8)) {
      const shrub = createPottedShrub();
      shrub.position.set(-w * 0.46, 0.18, frontZ - 0.35);
      shrub.userData.buildingProp = "shrub";
      yardGroup.add(shrub);
    }

    if (isFarmhouse) {
      // Vegetable garden patch + clothesline + wood pile by the chimney.
      const garden = new THREE.Group();
      const soil = createWorldBox(2.7, 0.14, 1.9, soilMat);
      soil.position.y = 0.07;
      garden.add(soil);
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 5; i++) {
          const crop = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.2, 0),
            createPixelMaterial(row === 1 ? "#79cc49" : "#4ca338")
          );
          crop.position.set(-1.05 + i * 0.52, 0.26, -0.6 + row * 0.6);
          crop.castShadow = true;
          garden.add(crop);
        }
      }
      garden.position.set(w * 0.5 + 2.35, 0, 0.15);
      garden.userData.buildingProp = "garden";
      yardGroup.add(garden);

      const line = createClothesline();
      line.position.set(-0.9, 0, -d * 0.5 - 1.7);
      line.rotation.y = 0.15;
      line.userData.buildingProp = "line";
      yardGroup.add(line);

      const logMat = createPixelMaterial("#7c4c2c");
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < 4 - layer; i++) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.95, 8), logMat);
          log.rotation.x = Math.PI / 2;
          log.position.set(w * 0.5 + 0.95, 0.14 + layer * 0.24, 1.15 + i * 0.28 + layer * 0.14);
          log.castShadow = true;
          log.userData.buildingProp = "log";
          yardGroup.add(log);
        }
      }
    } else {
      // Crate stack at the side wall. (The bike spot is a real parking
      // spot on the recipe, so a rideable bike spawns there instead.)
      if (chance(0.8)) {
        const crates = createCrateStack({ colorA: pick(woodTones), colorB: pick(woodTones) });
        crates.position.set(w * 0.5 + 0.68, 0, d * 0.5 - 0.4);
        crates.userData.buildingProp = "crates";
        yardGroup.add(crates);
      }
    }

    yardGroup.userData.groundY = yardGroup.position.y;
    root.add(yardGroup);
  }

  return root;
}
