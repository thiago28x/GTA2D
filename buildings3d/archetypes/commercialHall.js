import { dressSevenEleven } from "./sevenEleven.js";
import { buildBobMechanic } from "./bobMechanic.js";
import { BOB_PERSONNEL_DOOR } from "../../shared/service-exterior-entries.js";
import * as THREE from "three";
import { addViceKeyWallDetail, viceKeyDockSupplies } from "../vice-key-building-looks.js";
import {
  createSidingTexture,
  createCorrugatedTexture,
  createShingleTexture,
  createWoodPlankTexture,
  createPixelMaterial,
} from "../textures.js";
import { createWorldBox, createWorldPolygonPrism, createGableRoof, createLeanToRoof } from "../geometry.js";
import { buildShopParking } from "../shop-exterior.js";
import { hasEnterableSign, GROCERY_SIGN_NAMES, DINER_SIGN_NAMES, BARBER_SIGN_NAMES, SURF_SIGN_NAMES } from "../../shared/interiors.js";
import { createVariationRng } from "../variations.js";
import { createBoatHull } from "./redbanMarina.js";
import {
  createWindow,
  createFrontDoor,
  createRooftopSign,
  createRoofVent,
  createCrateStack,
  createBarrel,
  createTrashCan,
  createGlowMaterial,
  createNeonMaterial,
  createBulbMaterial,
  addNeonStrip,
  addBulbRow,
} from "../props.js";

// Neon color per shop sign; diners/shops glow after dusk.
const SHOP_NEON = {
  DINER: "#ff2e88", SURF: "#22d3ee", GROCERY: "#2ee66b", BARBER: "#ff3355",
  HARDWARE: "#ff9e2e", MARINA: "#2dd4bf", BAIT: "#2dd4bf", MARKET: "#ffd34d",
};

// Street-facing sections, ordered left to right. A short, level service deck
// behind the profile carries the editor's removable vents and compressors.
function shopSection(theme, seed, height) {
  const variant = (seed >>> 0) % 3;
  const hand = seed & 1 ? 1 : -1;
  switch (theme) {
    case "diner": {
      // Streamliner: a shallow barrel vault with a long horizontal crown.
      const crown = [.34, .52, .18][variant];
      const shoulder = crown + (1 - crown) * .7;
      const rise = height * (.87 + variant * .09);
      return [[-1,.14],[-.96,rise*.48],[-shoulder,rise*.82],[-crown,rise],
        [crown,rise],[shoulder,rise*.82],[.96,rise*.48],[1,.14]];
    }
    case "grocery": {
      // Produce halls have adjoining pitched bays with a taller central nave.
      const bays = variant === 0 ? 2 : 3;
      const points = [[-1,.16]];
      for (let i=0; i<bays; i++) {
        const high = bays===3 ? i===1 : i===(seed&1);
        points.push([(2*i+1)/bays-1, height*(high ? 1.14 : variant===2 ? .62 : .81)],
          [2*(i+1)/bays-1,.16]);
      }
      return points;
    }
    case "barber": {
      // Stepped Deco crown, with the tower offset on narrow corner salons.
      const x = variant === 0 ? 0 : hand * (.13 + variant * .1);
      return [[-1,.13],[x-.55,.13],[x-.55,.53],[x-.32,.53],[x-.32,1.11],
        [x+.32,1.11],[x+.32,.53],[x+.55,.53],[x+.55,.13],[1,.13]];
    }
    case "surf": {
      // Swept wave face, curling back under the high lip.
      const crest = height*(1.07+variant*.16);
      const wave = [[-1,.47],[-.68,.16],[-.36,.12],[.02,.33],[.39,crest*.61],
        [.58,crest*.91],[.84,crest],[1,crest*.94],[.82,crest*.76],[.78,.52],[1,.28]];
      return hand>0 ? wave : wave.reverse().map(([x,y])=>[-x,y]);
    }
    case "hardware": {
      const teeth = variant === 1 ? 4 : 3;
      const points = [[-1,.16]];
      for (let i=1; i<=teeth; i++) {
        const x = i*2/teeth-1;
        points.push([x-.12,height],[x,.16]);
      }
      return points;
    }
    case "auto sales":
      return [[-1,1.48],[-.55,.72],[.12,.17],[.52,.27],[1,1.05]];
    default:
      return null;
  }
}

function buildShopCrown(root, section, w, d, y, roof, trim, accent, wall, glass, theme) {
  const rear = -d/2 + 1.46, front = d/2;
  const profile = section.map(([x,h])=>[x*w/2,h]);
  // Rotate a world-scale textured prism so the extrusion runs along Z.
  function sweep(points, start, end, material) {
    const mesh = createWorldPolygonPrism(points.map(([x,h])=>[x,-h]),end-start,material);
    mesh.rotation.x = Math.PI/2;
    mesh.position.set(0,y,start);
    root.add(mesh);
  }
  // Miter the bends so vertical steps and the returning lip stay watertight.
  const normals = profile.slice(1).map(([x,h],i)=>{
    const dx=x-profile[i][0], dy=h-profile[i][1], length=Math.hypot(dx,dy);
    return [-dy/length,dx/length];
  });
  const miters = profile.map((_,i)=>{
    const a=normals[i-1] ?? normals[0], b=normals[i] ?? a;
    const scale=1/(1+a[0]*b[0]+a[1]*b[1]);
    return [(a[0]+b[0])*scale,(a[1]+b[1])*scale];
  });
  const offsetCurve = amount => profile.map(([x,h],i)=>
    [x+miters[i][0]*amount,h+miters[i][1]*amount]);
  function ribbon(offset, thickness, start, end, material) {
    const top = offsetCurve(offset+thickness);
    const bottom = offsetCurve(offset).reverse();
    sweep([...top,...bottom],start,end,material);
  }
  sweep([[-w/2,-.02], ...profile, [w/2,-.02]],rear,front,wall);
  ribbon(0,.14,rear-.1,front+.26,roof);
  ribbon(-.08,.26,front+.26,front+.34,trim);
  ribbon(.015,.07,front+.34,front+.37,accent);

  function piece(x,cy,z,width,height,depth,mat) {
    const mesh = createWorldBox(width,height,depth,mat);
    mesh.position.set(x,cy,z);
    root.add(mesh);
    return mesh;
  }
  if (theme==="diner") {
    for(const z of [rear+.44, (rear+front)/2, front-.52]) {
      ribbon(.14,.055,z,z+.1,trim);
    }
    // Chrome belts wrap the side elevations above the diner windows.
    for (const side of [-1,1]) {
      for (const h of [.51,.72]) piece(side*w/2,y-h,0,.11,.08,d+.09,accent);
      piece(side*(w/2-.09),1.17,front,.28,2.06,.24,trim);
    }
  } else if (theme==="barber") {
    const center = (profile[4][0]+profile[5][0])/2;
    for (let i=-1; i<=1; i++) {
      const height=.99-Math.abs(i)*.34;
      piece(center+i*.31,y+1.16+height/2,front-.31,.16,height,.47,accent);
    }
    for (const side of [-1,1]) {
      piece(side*(w/2-.11),y/2,front,.31,y,.28,trim);
      piece(side*(w/2-.11),y/2,front+.15,.095,y-.3,.044,accent);
    }
  } else if (theme==="auto sales") {
    // The showroom's high ribbon windows follow the underside of the wings.
    for (let i=-4;i<=4;i++) piece(i*w/9,y-.72,front,w/9-.064,.56,.14,glass);
    for (const side of [-1,1]) {
      for (let i=-2;i<=2;i++) piece(side*w/2,y-.72,i*d/5,.16,.56,d/5-.062,glass);
      piece(side*(w/2-.2),1.69,front,.26,3.12,.33,trim).rotation.z=-side*.13;
    }
  } else if (theme==="hardware") {
    for (let i=1;i<profile.length;i+=2) {
      const x=profile[i][0]-.25;
      piece(x,y+.56,front,.83,.64,.11,glass);
      for(const h of [.4,.57,.74]) piece(x,y+h,front+.085,.86,.073,.13,trim);
    }
  } else if (theme==="surf") {
    for (const side of [-1,1]) {
      for (let i=0;i<3;i++) {
        piece(side*w/2,y-.52-i*.13,0,.14,.069,d+.06,i===1?trim:accent);
      }
    }
  }
}

function shopMarquee(theme,w,d,paint,trim,neon,bulbs) {
  const group = new THREE.Group();
  const edge = w/2+.18;
  const curved = theme==="diner";
  const cut = curved ? .77 : theme==="surf" ? 1.36 : theme==="auto sales" ? .92 : .23;
  const span = edge-cut;
  // Diner corners wrap around to the side windows. The surf shop has a
  // swept-back port wing and a shorter starboard wing.
  const outline = curved
    ? [[-edge,-d*.46],[-w/2+.03,-d*.46],[-w/2+.03,-.75],
       [w/2-.03,-.75],[w/2-.03,-d*.46],[edge,-d*.46],[edge,-.06],[edge-.1,.32],[span+.38,.61],
       [span,.71],[-span,.71],[-span-.38,.61],[-edge+.1,.32],[-edge,-.06]]
    : [[-edge,-.77],[edge,-.77],[edge,theme==="surf"?.38:.18],[span,.71],[-span,.71],[-edge,theme==="surf"?-.58:.18]];
  const fascia = createWorldPolygonPrism(outline,.17,trim);
  const top = createWorldPolygonPrism(outline,.074,paint);
  top.position.y=.17;
  group.add(fascia,top);
  if(theme==="grocery") {
    const count=Math.round(span/.58);
    const pitch=span*2/count;
    for(let i=0;i<count;i++) {
      const stripe=createWorldBox(pitch*.48,.028,1.46,trim);
      stripe.position.set(-span+(i+.5)*pitch,.25,-.03);
      group.add(stripe);
    }
  }
  addNeonStrip(group,neon,span*2,.064,.05,0,.097,.73);
  addBulbRow(group,bulbs,[-span,.003,.63],[span,.003,.63],Math.round(span/.22),{r:.05});
  return group;
}

/**
 * Archetype: Larger Commercial Store / Warehouse / Waterfront Boat-Shed
 * - variant "boatShed": Wide coastal marina / boat-shed with large bay doors,
 *   side office wing, bold rooftop sign, wooden boat-rack / pier crates & barrels.
 * - variant "commercial": Wide storefront / diner / surf shop / market along Main Ave
 *   with front canopy awning, storefront windows, rooftop AC units, and signage.
 */
export function buildCommercialHall(recipe, textures) {
  const root = new THREE.Group();
  const pal = recipe.palette;
  const cfg = recipe.commercial || {};
  if (cfg.variant === "bobMechanic") return buildBobMechanic(recipe);
  const isBoatShed = cfg.variant === "boatShed";
  const isSevenEleven = cfg.variant === "sevenEleven";

  const w = cfg.width || (isBoatShed ? 8.6 : 8.2);
  const d = cfg.depth || (isBoatShed ? 6.2 : 5.6);
  root.userData.supportSize = [w, d];
  const wallH = cfg.wallHeight || (isBoatShed ? 3.2 : 2.95);
  const roofRise = recipe.shopMassing?.roof ?? 0;
  const roofH = (cfg.roofHeight || (isBoatShed ? 1.75 : 1.35)) + roofRise;
  const parapetH = 0.38 + roofRise;
  const slabH = 0.16;
  const theme = cfg.theme ?? cfg.signText?.toLowerCase();
  const section = cfg.variant === "commercial" && shopSection(theme,recipe.seed,roofH);
  const deckY = slabH + wallH + parapetH;

  if (isSevenEleven) {
    const wallMat = createPixelMaterial(pal.wall || "#e8edf0");
    const roofMat = createPixelMaterial(pal.roof || "#8f98a2");
    const slabMat = createPixelMaterial(pal.foundation || "#b8bdc2");

    // Base plinth + main convenience store shell
    const slab = createWorldBox(w + 0.3, slabH, d + 0.3, slabMat);
    slab.position.y = slabH * 0.5;
    root.userData.fitFoundation = true;
    slab.userData.footing = "slab";
    root.add(slab);

    const body = createWorldBox(w, wallH, d, wallMat);
    body.position.y = slabH + wallH * 0.5;
    root.add(body);

    const roofCap = createWorldBox(w + 0.16, 0.22, d + 0.16, roofMat);
    roofCap.position.y = slabH + wallH + 0.11;
    root.add(roofCap);

    dressSevenEleven(root, textures, pal, w, d, wallH, slabH);

    if (cfg.parking) {
      const lotDepth = cfg.parking.depth || 10.4;
      const lotW = cfg.parking.lotWidth || Math.max(w + 4, (cfg.parking.stalls || 6) * 2.6 + 1.6);
      const shopGroup = new THREE.Group();
      shopGroup.position.z = -lotDepth / 2;
      for (const child of [...root.children]) shopGroup.add(child);
      root.add(shopGroup);
      const parking = buildShopParking({
        lotW,
        lotDepth,
        stalls: cfg.parking.stalls || 6,
        doubleRow: cfg.parking.doubleRow || false,
        theme: "grocery",
        seed: recipe.seed || 1,
        textures,
      });
      parking.position.z = d / 2 - lotDepth / 2;
      root.add(parking);
      root.userData.supportSize = [w, d, 0, -lotDepth / 2];
    }

    return root;
  }

  const wallTex = isBoatShed
    ? createCorrugatedTexture(pal.wall, recipe.seed + 11)
    : createSidingTexture(pal.wall, recipe.seed + 11);
  const roofTex =
    recipe.roofStyle === "shingles" && !isBoatShed
      ? createShingleTexture(pal.roof, recipe.seed + 22)
      : createCorrugatedTexture(pal.roof, recipe.seed + 22);
  textures.push(wallTex, roofTex);

  const wallMat = createPixelMaterial(wallTex);
  const roofMat = createPixelMaterial(roofTex);
  const trimMat = createPixelMaterial(pal.roofTrim || "#2c3240");
  const foundationMat = createPixelMaterial(pal.foundation || "#8a857e");
  const bayDoorMat = createPixelMaterial(pal.bayDoor || "#485468");
  const signPools = {
    grocery: { base: "GROCERY", names: GROCERY_SIGN_NAMES, neon: "#2ee66b", salt: 313 },
    diner: { base: "DINER", names: DINER_SIGN_NAMES, neon: "#ff2e88", salt: 419 },
    barber: { base: "BARBER", names: BARBER_SIGN_NAMES, neon: "#ff3355", salt: 521 },
    surf: { base: "SURF", names: SURF_SIGN_NAMES, neon: "#22d3ee", salt: 617 },
  };
  let signWord = cfg.signText || (isBoatShed ? "MARINA" : "MARKET");
  const pool = signPools[cfg.theme];
  if (pool && signWord === pool.base && (recipe.seed || 1) > 1) {
    const nameRng = createVariationRng((recipe.seed || 1) + pool.salt);
    signWord = pool.names[Math.floor(nameRng() * pool.names.length)];
  }
  const neonColor = cfg.neon || SHOP_NEON[signWord] || pool?.neon || "#ffd34d";
  const neonMat = createNeonMaterial(neonColor);
  const bulbMat = createBulbMaterial("#ffd9a0");

  // Main concrete plinth
  const slab = createWorldBox(w + 0.24, slabH, d + 0.24, foundationMat);
  slab.position.y = slabH * 0.5;
  root.userData.fitFoundation = true;
  slab.userData.footing = "slab";
  root.add(slab);

  // Main hall volume
  const walls = createWorldBox(w, wallH, d, wallMat);
  walls.position.y = slabH + wallH * 0.5;
  root.add(walls);

  if (isBoatShed) {
    // Wide pitched corrugated gable roof
    const mainRoof = createGableRoof({
      width: w,
      depth: d,
      ridgeHeight: roofH,
      overhangX: 0.36,
      overhangZ: 0.42,
      thickness: 0.16,
      roofMaterial: roofMat,
      trimMaterial: trimMat,
      gableWallMaterial: wallMat,
      ridgeAxis: "x",
    });
    mainRoof.position.y = slabH + wallH;
    root.add(mainRoof);

    // Large boat-bay roll-up door on front (+Z) face (and rear water-side -Z face!)
    const bayW = w * 0.46;
    const bayH = wallH * 0.78;
    for (const faceDir of [1, -1]) {
      const frame = createWorldBox(bayW + 0.24, bayH + 0.14, 0.14, trimMat);
      frame.position.set(-w * 0.12, slabH + bayH * 0.5, faceDir * (d * 0.5 + 0.02));
      root.add(frame);

      const shutter = createWorldBox(bayW, bayH, 0.1, bayDoorMat);
      shutter.position.set(-w * 0.12, slabH + bayH * 0.5, faceDir * (d * 0.5 + 0.05));
      root.add(shutter);

      // Horizontal shutter ribs
      for (let ry = 0.45; ry < bayH - 0.2; ry += 0.45) {
        const rib = createWorldBox(bayW - 0.1, 0.05, 0.13, trimMat);
        rib.position.set(-w * 0.12, slabH + ry, faceDir * (d * 0.5 + 0.06));
        root.add(rib);
      }
      // Neon strip + bulb row over the bay door.
      addNeonStrip(root, neonMat, bayW + 0.3, 0.06, 0.06, -w * 0.12, slabH + bayH + 0.16, faceDir * (d * 0.5 + 0.1));
      addBulbRow(
        root, bulbMat,
        [-w * 0.12 - bayW / 2, slabH + bayH + 0.02, faceDir * (d * 0.5 + 0.12)],
        [-w * 0.12 + bayW / 2, slabH + bayH + 0.02, faceDir * (d * 0.5 + 0.12)],
        Math.round(bayW / 0.42), { r: 0.05 }
      );
    }

    // The Net Loft's dedicated pedestrian entrance opens Bob's service room.
    // Keep the loading shutters and the office on the working side of the
    // building; the entrance is in the clear aisle at the opposite end.
    if(cfg.serviceEntrance===true){
      const door=createFrontDoor({width:.90,height:2.02,doorColor:"#637674",frameColor:"#e9d8b8",hasAwning:false});
      door.position.set(w*BOB_PERSONNEL_DOOR.lateralFraction,slabH,d*.5);
      root.add(door);
      const light=createWorldBox(.56,.12,.14,bulbMat);
      light.position.set(w*BOB_PERSONNEL_DOOR.lateralFraction,slabH+2.27,d*.5+.1);
      root.add(light);
    }

    // Small attached side office / bait counter on +X front corner
    const officeW = 2.4;
    const officeD = 2.6;
    const officeH = 2.25;
    const offWalls = createWorldBox(officeW, officeH, officeD, wallMat);
    offWalls.position.set(w * 0.5 + officeW * 0.5 - 0.2, slabH + officeH * 0.5, d * 0.5 - officeD * 0.45);
    root.add(offWalls);

    const offRoof = createLeanToRoof({
      width: officeW + 0.4,
      depth: officeD + 0.4,
      slopeDrop: 0.32,
      thickness: 0.1,
      roofMaterial: createPixelMaterial(pal.awning || "#c95b42"),
      trimMaterial: trimMat,
    });
    offRoof.position.set(w * 0.5 + officeW * 0.5 - 0.2, slabH + officeH, d * 0.5 - officeD * 0.45);
    root.add(offRoof);

    const officeDoor = createFrontDoor({
      doorColor: pal.door || "#e06d26",
      hasAwning: false,
    });
    officeDoor.position.set(w * 0.5 + officeW * 0.42 - 0.2, slabH, d * 0.5 + officeD * 0.05);
    root.add(officeDoor);

    // Side boat storage rack frame on -X side
    const rackWoodTex = createWoodPlankTexture("#7d5233", recipe.seed + 44);
    textures.push(rackWoodTex);
    const rackMat = createPixelMaterial(rackWoodTex);
    for (const rz of [-d * 0.25, d * 0.22]) {
      const post = createWorldBox(0.16, 2.5, 0.16, trimMat);
      post.position.set(-w * 0.5 - 1.15, 1.25, rz);
      root.add(post);
      const beam = createWorldBox(1.3, 0.14, 0.14, rackMat);
      beam.position.set(-w * 0.5 - 0.62, 1.85, rz);
      root.add(beam);
    }

    // Stacked crates, marine barrels & stylized moored skiff beside rack
    const crates = viceKeyDockSupplies(recipe.exteriorLook);
    crates.position.set(w * 0.34, 0, d * 0.5 + 0.55);
    if (recipe.exteriorLook) crates.userData.buildingProp = "viceKeyFrontage";
    root.add(crates);

    const barrel = createBarrel({ color: recipe.exteriorLook?.accent ?? "#2c7a73" });
    barrel.position.set(-w * 0.5 - 0.65, 0, d * 0.35);
    root.add(barrel);

    // Proper lofted V-hull boat on blocks outside the boat-shed
    const mooredBoat = createBoatHull({
      length: 3.1,
      beam: 1.25,
      hullColor: "#eef0f2",
      trimColor: pal.awning || "#d9503b",
      withCradle: true,
    });
    mooredBoat.rotation.y = Math.PI * 0.5;
    mooredBoat.position.set(-w * 0.5 - 0.68, 0.05, -0.1);
    root.add(mooredBoat);
  } else {
    // Wide commercial store / diner / market
    const awningMat = createPixelMaterial(pal.awning || "#e06d26");
    if (section || cfg.flatRoof) {
      // Parapet commercial roof with rooftop HVAC units
      const parapet = createWorldBox(w + 0.36, parapetH, d + 0.36, trimMat);
      parapet.position.y = slabH + wallH + parapetH * 0.5;
      root.add(parapet);

      if (section) {
        buildShopCrown(root, section, w, d, deckY, roofMat, trimMat, awningMat, wallMat, bayDoorMat, theme);
        // A continuous shelf supports the two feet of variable-width signs.
        const shelf = createWorldBox(w+.32,.15,.74,trimMat);
        shelf.position.set(0,deckY-.09,d*.5+.41);
        root.add(shelf);
      } else {
        const roofCap = createWorldBox(w + 0.08, 0.18, d + 0.08, roofMat);
        roofCap.position.y = deckY - 0.12;
        root.add(roofCap);
      }

      if (cfg.flatRoof) for (const hx of [-w * 0.24, w * 0.22]) {
        const hvac = createWorldBox(1.15, 0.62, 1.05, createPixelMaterial("#cfd6dc"));
        hvac.position.set(hx, deckY + 0.24, section ? -d*.5+.68 : -d * 0.12);
        hvac.userData.buildingProp = hx < 0 ? "hvac:0" : "hvac:1";
        root.add(hvac);
      }
    } else {
      const mainRoof = createGableRoof({
        width: w,
        depth: d,
        ridgeHeight: roofH,
        overhangX: 0.36,
        overhangZ: 0.36,
        thickness: 0.15,
        roofMaterial: roofMat,
        trimMaterial: trimMat,
        gableWallMaterial: wallMat,
        ridgeAxis: "x",
      });
      mainRoof.position.y = slabH + wallH;
      root.add(mainRoof);
    }

    // Wide front storefront awning canopy
    const awningTrim = createPixelMaterial(pal.awningTrim || pal.roofTrim || "#2c3240");
    const awning = section ? shopMarquee(theme,w,d,awningMat,awningTrim,neonMat,bulbMat) : createLeanToRoof({
      width: w + 0.4,
      depth: 1.35,
      slopeDrop: 0.36,
      thickness: 0.1,
      roofMaterial: awningMat,
      trimMaterial: awningTrim,
    });
    awning.position.set(0, slabH + wallH * 0.68, d * 0.5 + 0.72);
    if (section) awning.position.y = Math.max(awning.position.y,slabH+2.12);
    awning.userData.buildingProp = "awning";
    root.add(awning);
    // Neon strip + warm bulb row along the awning front edge, and a
    // neon header line over the storefront windows/door.
    if (!section) {
      const awnEdgeY = slabH + wallH * 0.68 - 0.2;
      addNeonStrip(root, neonMat, w + 0.44, 0.06, 0.06, 0, awnEdgeY + 0.06, d * 0.5 + 1.42);
      addBulbRow(
        root, bulbMat,
        [-w / 2 - 0.05, awnEdgeY - 0.1, d * 0.5 + 1.4],
        [w / 2 + 0.05, awnEdgeY - 0.1, d * 0.5 + 1.4],
        Math.round(w / 0.44), { r: 0.05 }
      );
    }
    addNeonStrip(root, neonMat, w * 0.82, 0.055, 0.055, w * 0.05, slabH + 2.02, d * 0.5 + 0.07);

    // Storefront double door & large display windows
    const door = createFrontDoor({
      width: 1.25,
      height: 1.9,
      doorColor: pal.door || "#e06d26",
      hasAwning: false,
    });
    door.position.set(-(recipe.shopMassing?.originalWidth ?? w) * 0.22, slabH, d * 0.5);
    root.add(door);

    for (const wx of [w * 0.08, w * 0.32]) {
      const win = createWindow({ width: 1.32, height: 1.08, hasAC: false });
      win.position.set(wx, slabH + 1.32, d * 0.5);
      root.add(win);
    }

    // Above sidewalk height; stays behind produce racks on grocery facades.
    addViceKeyWallDetail(root, recipe.exteriorLook, w * .32, slabH + .57, d * .5, 1);

    // Side windows
    for (const sz of [-d * 0.2, d * 0.2]) {
      const sw = createWindow({ width: 1.05, height: 0.92, hasAC: sz < 0 });
      sw.position.set(w * 0.5, slabH + 1.35, sz);
      sw.rotation.y = Math.PI / 2;
      root.add(sw);
    }

    // Dumpster / crates & trash can at side corner
    const dumpster = createWorldBox(1.35, 0.95, 0.95, createPixelMaterial("#2c6655"));
    dumpster.position.set(-w * 0.5 - 0.78, 0.48, -d * 0.25);
    dumpster.userData.buildingProp = "dumpster";
    root.add(dumpster);

    const trash = createTrashCan();
    trash.position.set(w * 0.5 + 0.45, 0, d * 0.42);
    trash.userData.buildingProp = "trash";
    root.add(trash);

    if (cfg.theme === "barber") {
      // Classic red/white/blue barber pole beside the front entrance
      const poleX = -w * 0.38;
      const poleZ = d * 0.5 + 0.16;
      const poleCapTop = createWorldBox(0.24, 0.12, 0.24, createPixelMaterial("#cfd6dc"));
      poleCapTop.position.set(poleX, slabH + 1.85, poleZ);
      root.add(poleCapTop);
      const poleCapBot = createWorldBox(0.24, 0.12, 0.24, createPixelMaterial("#cfd6dc"));
      poleCapBot.position.set(poleX, slabH + 0.85, poleZ);
      root.add(poleCapBot);
      const stripeColors = ["#d93838", "#f7f9fb", "#2c67c7", "#f7f9fb"];
      for (let i = 0; i < 6; i++) {
        const seg = createWorldBox(0.18, 0.15, 0.18, createGlowMaterial(stripeColors[i % stripeColors.length], { intensity: 0.9 }));
        seg.position.set(poleX, slabH + 0.98 + i * 0.15, poleZ);
        root.add(seg);
      }
    } else if (cfg.theme === "grocery") {
      // Produce crate bins out front under the awning
      const binColors = ["#d9503b", "#6aa83f", "#e8a838"];
      for (let i = 0; i < 3; i++) {
        const crate = createCrateStack();
        crate.scale.set(0.65, 0.65, 0.65);
        crate.position.set(w * 0.04 + i * 1.1, slabH, d * 0.5 + 0.58);
        crate.userData.buildingProp = "crate:" + i;
        root.add(crate);
        const fruitTop = createWorldBox(0.45, 0.12, 0.45, createPixelMaterial(binColors[i]));
        fruitTop.position.set(w * 0.04 + i * 1.1, slabH + 0.52, d * 0.5 + 0.58);
        fruitTop.userData.buildingProp = "crate:" + i;
        root.add(fruitTop);
      }
    }
  }

  // Prominent rooftop/gable signs are reserved for enterable venues so
  // repeated decorative shops don't spam duplicate labels on the same block.
  const showSign = Boolean(cfg.forceSign) || hasEnterableSign(signWord);
  const isHarborLabel = isBoatShed && ["NET & LINE", "FISH PACKING", "ICE STORAGE"].includes(signWord);
  // Dark-backed boards keep the letter silhouettes at gameplay scale;
  // a bright board and bright neon blend into a white stripe in the pixel pass.
  const labelBackground = isHarborLabel ? "#211f26" : pal.signBg || "#f2c144";
  const labelInk = isHarborLabel ? "#ffefcb" : pal.signText || "#241d29";
  const labelGlow = isHarborLabel ? (signWord === "NET & LINE" ? "#ffd28b" : "#bff9ee") : neonColor;
  const roofPeakY = section ? deckY : !isBoatShed && cfg.flatRoof ? deckY - 0.02 : slabH + wallH + roofH;
  if (showSign && !isHarborLabel) {
    // Keep all venue, lighting and panel-size rules tied to the original sign.
    const text = recipe.shopSignText ?? signWord;
    root.userData.shopSign = { text, defaultText: signWord };
    const sign = createRooftopSign({
      text,
      width: Math.min(w * 0.81, Math.max(4.4, signWord.length * 0.54)),
      height: 1.12,
      bgColor: labelBackground,
      textColor: labelInk,
      borderColor: pal.signBorder || "#241d29",
      neonColor: labelGlow,
      neonFlicker: signWord === "DINER",
    });
    // Flat-roof signs read from the street without the parapet masking their lower edge.
    const flatSign = !isBoatShed && cfg.flatRoof;
    if (section) sign.group.position.set(0,deckY,d*.5+.57);
    else sign.group.position.set(0, roofPeakY + (flatSign ? 0.08 : 0.02),
      flatSign ? d * 0.5 + 0.12 : d * (isBoatShed ? 0.24 : 0.28));
    root.add(sign.group);
  }

  // Decorative waterfront sheds only show a gable board when enterable or explicitly forced.
  if (showSign && isHarborLabel) {
    const gableSign = createRooftopSign({
      text: signWord,
      width: Math.min(d * .89, 5.4), height: 1.02, mounted: true,
      bgColor: labelBackground, textColor: labelInk, borderColor: pal.roofTrim,
      neonColor: labelGlow,
    });
    gableSign.group.position.set(-w * .5 - .17, slabH + wallH - 1.11, 0);
    gableSign.group.rotation.y = -Math.PI / 2;
    root.add(gableSign.group);
  }

  // Roof vents (lightly varied position/count by seed)
  const propRng = createVariationRng((recipe.seed || 1) + 773);
  if ((recipe.seed || 1) <= 1 || propRng() < 0.82) {
    const vent = createRoofVent();
    const ventSide = (recipe.seed || 1) <= 1 || propRng() < 0.5 ? 1 : -1;
    if (section) vent.position.set(ventSide*w*.39,deckY-.04,-d*.5+.65);
    else vent.position.set(ventSide * w * 0.28, roofPeakY - 0.15, -d * 0.22);
    vent.userData.buildingProp = "vent";
    root.add(vent);
  }

  // Opt-in integrated parking + exterior dressing (presets only; procedural
  // halls keep the bare footprint). Shop shifts to the back of the parcel,
  // lot fills the front. Footprint/body math mirrors shared/island-layout.js.
  if (cfg.parking && !isBoatShed) {
    const lotDepth = cfg.parking.depth || 9.4;
    const lotW = cfg.parking.lotWidth || Math.max(w + 3, (cfg.parking.stalls || 5) * 2.6 + 1.6);
    const shopGroup = new THREE.Group();
    shopGroup.position.z = -lotDepth / 2;
    for (const child of [...root.children]) shopGroup.add(child);
    root.add(shopGroup);
    const parking = buildShopParking({
      lotW,
      lotDepth,
      stalls: cfg.parking.stalls || 5,
      doubleRow: cfg.parking.doubleRow || false,
      theme: cfg.theme || signWord.toLowerCase(),
      seed: recipe.seed || 1,
      textures,
    });
    parking.position.z = d / 2 - lotDepth / 2;
    root.add(parking);
    root.userData.supportSize = [w, d, 0, -lotDepth / 2];
  }

  return root;
}
