import * as THREE from "three";
import { canopyGrain, canopyUVs } from "./canopy-grain.js";
import { createPixelMaterial } from "../buildings3d/textures.js";

// Shared geometries/materials so dozens of clusters & hundreds of tufts render at 60fps
let shared = null;
function getShared() {
  if (shared) return shared;
  const crown = color => createPixelMaterial(color, {map:canopyGrain()});
  shared = {
    trunkMat: createPixelMaterial("#8f613b"),
    palmTrunkMat: createPixelMaterial("#a3754c"),
    leafGreen: crown("#5eb844"),
    leafLime: crown("#79cc49"),
    leafDark: crown("#429138"),
    leafRed: crown("#e65038"),
    leafRedDark: crown("#b83928"),
    leafDeep: crown("#43802a"),
    palmLeaf: createPixelMaterial("#6ec746"),
    palmLeafDark: createPixelMaterial("#4ca338"),
    tuftGreen: createPixelMaterial("#5aa636"),
    tuftDark: createPixelMaterial("#43802a"),
    tuftLight: createPixelMaterial("#8ad14d"),
    flowerCoral: createPixelMaterial("#f0705b"),
    flowerYellow: createPixelMaterial("#f5cb4c"),
    trunkGeo: new THREE.CylinderGeometry(0.18, 0.28, 2.0, 6),
    palmSegGeo: new THREE.CylinderGeometry(0.14, 0.19, 1.4, 6),
    canopyBigGeo: canopyUVs(new THREE.DodecahedronGeometry(1.45, 0)),
    canopyMidGeo: canopyUVs(new THREE.DodecahedronGeometry(1.05, 0)),
    canopySmallGeo: canopyUVs(new THREE.DodecahedronGeometry(0.75, 0)),
    frondGeo: new THREE.BoxGeometry(0.46, 0.12, 1.85),
    bushGeo: new THREE.DodecahedronGeometry(0.42, 0),
    hedgeGeo: new THREE.BoxGeometry(1.0, 0.56, 0.48),
    bladeGeo: new THREE.BoxGeometry(0.12, 0.34, 0.12),
    patchGeo: new THREE.BoxGeometry(0.72, 0.04, 0.56),
  };
  return shared;
}

/**
 * Cozy stylized 3D palm tree (vibrant coastal Florida vibe)
 */
export function createPalmTree(heightScale = 1.0, leanDir = 0) {
  const s = getShared();
  const group = new THREE.Group();

  const segs = 3;
  let curY = 0;
  let curX = 0;
  for (let i = 0; i < segs; i++) {
    const seg = new THREE.Mesh(s.palmSegGeo, s.palmTrunkMat);
    const segH = 1.35 * heightScale;
    seg.scale.y = heightScale;
    seg.position.set(curX, curY + segH * 0.5, 0);
    seg.rotation.z = -0.09 * (i + 1);
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);
    curY += segH * 0.94;
    curX += 0.14 * (i + 1) * heightScale;
  }

  // Crown of 6 arched palm fronds
  const crown = new THREE.Group();
  crown.position.set(curX, curY, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(s.frondGeo, i % 2 === 0 ? s.palmLeaf : s.palmLeafDark);
    frond.position.set(Math.sin(a) * 0.82, -0.05, Math.cos(a) * 0.82);
    frond.rotation.y = a;
    frond.rotation.x = 0.38;
    frond.castShadow = true;
    crown.add(frond);
  }
  group.add(crown);
  group.userData.fruitAnchor = { center: [curX, curY - 0.27 * heightScale, 0], radius: 0.33 * heightScale };
  group.rotation.y = leanDir;

  return group;
}

/**
 * Cozy stylized 3D leafy tropical tree (lime, rich green, or royal poinciana red)
 */
export function createLeafyTree(variant = "green", scale = 1.0) {
  const s = getShared();
  const group = new THREE.Group();

  const isPoinciana = variant === true || variant === "poinciana";
  const isLime = variant === "lime";

  const trunk = new THREE.Mesh(s.trunkGeo, s.trunkMat);
  trunk.position.y = 1.0;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  const mainMat = isPoinciana ? s.leafRed : isLime ? s.leafLime : s.leafGreen;
  const subMat = isPoinciana ? s.leafRedDark : s.leafDark;

  const c1 = new THREE.Mesh(s.canopyBigGeo, mainMat);
  c1.position.set(0, 2.55, 0);
  c1.castShadow = true;
  c1.receiveShadow = true;
  group.add(c1);

  const c2 = new THREE.Mesh(s.canopyMidGeo, subMat);
  c2.position.set(0.75, 2.2, 0.45);
  c2.castShadow = true;
  c2.receiveShadow = true;
  group.add(c2);

  const c3 = new THREE.Mesh(s.canopyMidGeo, mainMat);
  c3.position.set(-0.7, 2.25, -0.4);
  c3.castShadow = true;
  c3.receiveShadow = true;
  group.add(c3);

  const c4 = new THREE.Mesh(s.canopySmallGeo, isPoinciana ? s.leafRed : s.leafLime);
  c4.position.set(0.15, 3.25, -0.3);
  c4.castShadow = true;
  group.add(c4);
  // Place the stems on the undersides of the two low crown lobes.
  group.userData.fruitPoints = [[1.26,1.5,.45],[.68,1.48,1],[.8,1.48,-.1],
    [-1.24,1.53,-.4],[-.62,1.53,-.95],[-.78,1.53,.16]];

  group.scale.setScalar(scale);
  return group;
}

/**
 * Small rounded bush/shrub (optionally flowering) for lawn accents and property corners
 */
export function createGroundBush(scale = 1.0, flowering = false) {
  const s = getShared();
  const group = new THREE.Group();

  const b1 = new THREE.Mesh(s.bushGeo, s.tuftGreen);
  b1.position.y = 0.28;
  b1.castShadow = true;
  b1.receiveShadow = true;
  group.add(b1);

  const b2 = new THREE.Mesh(s.bushGeo, s.tuftDark);
  b2.scale.setScalar(0.72);
  b2.position.set(0.28, 0.22, 0.14);
  b2.castShadow = true;
  group.add(b2);

  if (flowering) {
    const f1 = new THREE.Mesh(s.bladeGeo, s.flowerCoral);
    f1.position.set(-0.1, 0.52, 0.08);
    group.add(f1);
    const f2 = new THREE.Mesh(s.bladeGeo, s.flowerYellow);
    f2.position.set(0.18, 0.44, -0.05);
    group.add(f2);
  }

  group.scale.setScalar(scale);
  return group;
}

/**
 * Natural tight cluster of 2-4 trees of varying heights and canopy sizes
 */
export function createTreeCluster(rng, style = "mixed") {
  const group = new THREE.Group();

  group.userData.treeCluster = true;
  if (style === "palm") {
    const count = 2 + (rng() > 0.45 ? 1 : 0);
    const angles = [0, 2.1, 4.2];
    for (let i = 0; i < count; i++) {
      const dist = i === 0 ? 0.35 : 1.05 + rng() * 0.65;
      const a = angles[i] + (rng() - 0.5) * 0.6;
      const palm = createPalmTree(0.78 + rng() * 0.52, rng() * Math.PI * 2);
      palm.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
      group.add(palm);
    }
    const bush = createGroundBush(0.85, false);
    bush.position.set((rng() - 0.5) * 0.9, 0, (rng() - 0.5) * 0.9);
    group.add(bush);
    return group;
  }

  // Leafy / mixed tropical cluster: one tall anchor + 1-2 smaller trees + base shrub
  const mainVar = style === "poinciana" ? "poinciana" : rng() > 0.5 ? "green" : "lime";
  const mainTree = createLeafyTree(mainVar, 1.05 + rng() * 0.32);
  mainTree.rotation.y = rng() * Math.PI * 2;
  group.add(mainTree);

  const subCount = 1 + (rng() > 0.4 ? 1 : 0);
  for (let i = 0; i < subCount; i++) {
    const a = (i * Math.PI * 1.15) + rng() * 0.9;
    const dist = 1.45 + rng() * 0.65;
    let subTree;
    if (style === "mixed" && rng() < 0.38) {
      subTree = createPalmTree(0.75 + rng() * 0.35, rng() * Math.PI * 2);
    } else {
      const subVar = rng() > 0.8 ? "poinciana" : rng() > 0.45 ? "lime" : "green";
      subTree = createLeafyTree(subVar, 0.65 + rng() * 0.32);
      subTree.rotation.y = rng() * Math.PI * 2;
    }
    subTree.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
    group.add(subTree);
  }

  // Low bush tucked into the cluster base
  const shrub = createGroundBush(0.85 + rng() * 0.4, rng() > 0.65);
  shrub.position.set((rng() - 0.5) * 1.6, 0, 1.1 + rng() * 0.5);
  group.add(shrub);

  return group;
}

/**
 * Small outlined grass/weed/bush tuft for breaking up flat open lawns
 */
export function createGrassTuftCluster(rng) {
  const s = getShared();
  const group = new THREE.Group();
  const r = rng();

  if (r < 0.25) {
    // Low rounded weed/shrub mound
    const bush = new THREE.Mesh(s.bushGeo, rng() > 0.5 ? s.tuftGreen : s.tuftDark);
    bush.scale.set(0.65 + rng() * 0.35, 0.48 + rng() * 0.25, 0.65 + rng() * 0.35);
    bush.position.y = 0.14;
    bush.castShadow = false;
    bush.receiveShadow = true;
    group.add(bush);
    return group;
  }

  // 2-4 crisp grass blades on a subtle darker lawn patch
  const patch = new THREE.Mesh(s.patchGeo, s.tuftDark);
  patch.scale.set(0.7 + rng() * 0.6, 1, 0.7 + rng() * 0.6);
  patch.position.y = 0.015;
  patch.receiveShadow = true;
  group.add(patch);

  const count = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < count; i++) {
    const blade = new THREE.Mesh(s.bladeGeo, i % 2 === 0 ? s.tuftLight : s.tuftGreen);
    blade.scale.set(0.9, 0.65 + rng() * 0.65, 0.9);
    blade.position.set((rng() - 0.5) * 0.45, 0.14, (rng() - 0.5) * 0.38);
    blade.rotation.z = (rng() - 0.5) * 0.45;
    blade.rotation.x = (rng() - 0.5) * 0.35;
    blade.castShadow = false;
    group.add(blade);
  }

  return group;
}

/**
 * Clipped green property hedge row along local X axis
 */
export function createHedgeRow(length = 3.0) {
  const s = getShared();
  const group = new THREE.Group();
  const segs = Math.max(2, Math.round(length / 0.95));
  const segLen = length / segs;

  for (let i = 0; i < segs; i++) {
    const x = -length * 0.5 + (i + 0.5) * segLen;
    const block = new THREE.Mesh(s.hedgeGeo, i % 2 === 0 ? s.tuftGreen : s.tuftDark);
    block.scale.set(segLen * 0.98, 0.92 + (i % 2) * 0.14, 1.0);
    block.position.set(x, 0.28, 0);
    block.castShadow = true;
    block.receiveShadow = true;
    group.add(block);
  }
  return group;
}

const sawgrassMat = createPixelMaterial("#ffffff", { vertexColors: true, side: THREE.DoubleSide });
const sawgrassLeaf = ["#465728", "#5d6c36", "#798346", "#8b8545", "#a29857"].map(hex => new THREE.Color(hex));

// One mesh, 60 triangles, no texture, no shadow pass. Folded blades spread
// visibly in plan view as well as at water level, unlike vertical reeds.
export function createMarshSawgrass(seed = 1) {
  let state = seed >>> 0;
  const rand = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const points = [], colors = [], indices = [];
  for (let i = 0; i < 15; i++) {
    const phase = i * 2.399963 + rand() * 0.7;
    const dx = Math.cos(phase), dz = Math.sin(phase);
    const root = rand() * 0.56;
    const bent = 0.46 + rand() * 0.94;
    const height = 0.46 + rand() * 0.90;
    const width = 0.04 + rand() * 0.085;
    const color = sawgrassLeaf[Math.floor(rand() * sawgrassLeaf.length)];
    const index = points.length / 3;
    const vertex = (forward, y, cross, shade) => {
      points.push(dx * forward - dz * cross, y, dz * forward + dx * cross);
      colors.push(color.r * shade, color.g * shade, color.b * shade);
    };
    vertex(root, 0.015, 0, 0.63);
    vertex(root + bent * 0.38, height * 0.70, -width, 0.87);
    vertex(root + bent * 0.30, height * 0.76, 0, 1.04);
    vertex(root + bent * 0.41, height * 0.68, width, 0.81);
    vertex(root + bent, height, width * 0.25, 1.13);
    indices.push(index, index + 1, index + 2, index, index + 2, index + 3,
      index + 1, index + 4, index + 2, index + 2, index + 4, index + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const plant = new THREE.Mesh(geo, sawgrassMat);
  plant.receiveShadow = true;
  return plant;
}

// Crown centres in local space. The first five carry the main scaffold limbs.
const oakForms = [
  // Low spreading table
  { trunk:2.08, depth:.76, crown:[
    [-1.55,2.91,.1],[1.54,2.99,.22],[.13,3.07,-1.24],[-.16,2.88,1.28],[0,3.64,0],
    [-1.04,3.35,-.82],[1.13,3.42,-.72],[.96,3.38,.88],
  ] },
  // Tall vaulted dome
  { trunk:2.62, depth:1.19, crown:[
    [-.99,3.49,.26],[1,3.52,-.24],[-.32,3.68,-1],[.34,3.73,1],[0,4.94,0],
    [-.69,4.48,-.35],[.72,4.51,.36],[.16,4.4,-.71],
  ] },
  // Two uneven leaders with a saddle between them
  { trunk:2.21, depth:1, crown:[
    [-1.32,3.5,-.24],[1.27,3.13,.28],[-.84,3.38,.84],[1.05,3.48,-.76],[-1.19,4.56,.13],
    [1.51,4.01,.1],[-.61,3.86,-.9],[.64,3.39,1.08],
  ] },
];

let harborPlants;
export function createHarborPlant(type, seed) {
  if(!harborPlants){
    const mat=colors=>colors.map(color=>createPixelMaterial(color));
    const crowns=colors=>colors.map(color=>createPixelMaterial(color,{map:canopyGrain()}));
    harborPlants={
      wood:mat(["#5e5547","#6c5c4a"]),
      oak:crowns(["#65784e","#829361","#4e654a","#778757"]),
      yellow:crowns(["#a89b58","#b2a467","#7e804a","#8c8550"]),
      birch:mat(["#a9a28a","#c1b398"]),
      hedge:mat(["#647344","#7e8851","#586541","#899453"]),
      weed:mat(["#9b9263","#7f8155","#a39773","#627047"]),
      limb:new THREE.CylinderGeometry(.085,.14,1,6),
    };
  }
  const s=getShared(), h=harborPlants, group=new THREE.Group();
  if (["oak","classicOak","poplar"].includes(type)) group.userData.treeTrunk = true;
  let state=seed>>>0;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const pick=arr=>arr[Math.floor(rand()*arr.length)];
  function piece(geometry, material, x,y,z, sx,sy,sz, cast=true) {
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);
    mesh.rotation.y=rand()*Math.PI*2;mesh.castShadow=cast;mesh.receiveShadow=true;
    group.add(mesh);return mesh;
  }
  if(type==="reed"){
    const count=7;
    for(let i=0;i<count;i++){
      const angle=i*2.39996, r=.13+.44*rand(), height=.62+rand()*.96;
      const x=Math.cos(angle)*r,z=Math.sin(angle)*r;
      const stem=piece(s.bladeGeo,pick(h.hedge),x,height*.50,z,.43,height/.34,.50,false);
      stem.rotation.z=(rand()-.5)*.32;
      if(i%2===0)piece(s.bushGeo,pick(h.weed),x+.035,height,z,.13,.33,.13,false);
    }
    // Keep the full reed silhouette below the player's waist on typical placements.
    for (const mesh of group.children) {
      mesh.position.y *= .4;
      mesh.scale.y *= .4;
    }
  } else if(type==="scrub" && seed%5===3){
    // Dry forks rising out of low ochre ground cover.
    for(let i=0;i<4;i++){
      const angle=i*2.4+rand()*.32, x=Math.cos(angle), z=Math.sin(angle);
      const height=.55+rand()*.45;
      const branch=piece(h.limb,pick(h.wood),x*.28,height/2,z*.28,.39,Math.hypot(.56,height),.39,false);
      branch.rotation.set(0,-angle,-Math.atan2(.56,height),"YXZ");
      piece(s.bushGeo,pick(h.weed),x*.55,height,z*.55,.83,.41,.61,false);
      if(i%2===0)piece(s.bushGeo,pick(h.hedge),x*.24,.22,z*.24,1.51,.74,1.26,false);
    }
  } else if(type==="scrub" && seed%5===4){
    // Uneven, windblown thickets with an upswept edge.
    for(let i=0;i<7;i++){
      const a=i*2.4, r=.22+rand()*.43, x=Math.cos(a)*r;
      const height=1.16+.72*x+rand()*.6;
      piece(s.bushGeo,pick(h.hedge),x,height*.31,Math.sin(a)*r,1.1,height,.86,false).rotation.z=-.32;
    }
  } else if(type==="scrub"){
    for(let i=0;i<6;i++){
      const a=i*2.4,r=.18+rand()*.45;
      piece(s.bushGeo,pick(h.hedge),Math.cos(a)*r,.17+rand()*.22,Math.sin(a)*r,.86+rand(),.64+rand()*.55,.76+rand(),false);
    }
    for(let i=0;i<4;i++)piece(s.bladeGeo,pick(h.weed),(rand()-.5)*1.6,.17,(rand()-.5)*1.48,.54,.70+rand(),.55,false);
  }else if(type==="tuft"){
    for(let i=0;i<7;i++)piece(s.bladeGeo,pick(h.weed),(rand()-.5)*.83,.118,(rand()-.5)*.72,.51,.60+rand()*.8,.52,false).rotation.z=(rand()-.5)*.65;
  } else if(type==="poplar" || type==="classicOak"){
    const poplar=type==="poplar", trunk=poplar?3.5:2.28, color=seed%7===0?h.yellow:h.oak;
    piece(s.trunkGeo,pick(poplar?h.birch:h.wood),0,trunk*.49,0,poplar?.56:.87,trunk/2,poplar?.56:.87);
    const crown=poplar?4.25:3.06;
    const boughs=poplar?6:8;
    for(let i=0;i<boughs;i++){
      const angle=i*2.39996+rand()*.4,r=(poplar?.21:.73)+rand()*(poplar?.33:.92);
      const cx=Math.cos(angle)*r,cz=Math.sin(angle)*r;
      const cy=crown+(i%3)*.44+(poplar?.19*i:0)+rand()*.23;
      if(!poplar&&i<5){
        const from=new THREE.Vector3(0,trunk*.78,0), to=new THREE.Vector3(cx*.95,cy-.27,cz*.95);
        const link=to.clone().sub(from), centre=from.clone().addScaledVector(link,.5);
        const beam=piece(h.limb,pick(h.wood),centre.x,centre.y,centre.z,.73,link.length(),.73);
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),link.normalize());
      }
      piece(i<4?s.canopyMidGeo:s.canopySmallGeo,pick(color),cx,cy,cz,
        poplar?.61+rand()*.31:.93+rand()*.49,poplar?1.03+rand()*.44:.70+rand()*.35,poplar?.65+rand()*.29:.87+rand()*.63);
    }
  } else{
    const {trunk,depth,crown}=oakForms[state%oakForms.length], color=seed%7===0?h.yellow:h.oak;
    piece(s.trunkGeo,pick(h.wood),0,trunk*.49,0,1.14,trunk/2,1.14);
    const up=new THREE.Vector3(0,1,0), link=new THREE.Vector3();
    for(let i=0;i<crown.length;i++){
      const [x,y,z]=crown[i], cx=x+rand()*.24-.12, cy=y+rand()*.22, cz=z+rand()*.24-.12;
      if(i<5){
        const base=trunk*(.69+i*.065);
        link.set(cx,cy-.27-base,cz);
        const beam=piece(h.limb,pick(h.wood),cx/2,base+link.y/2,cz/2,1.12,link.length(),1.12);
        beam.quaternion.setFromUnitVectors(up,link.normalize());
      }
      piece(i<4?s.canopyMidGeo:s.canopySmallGeo,pick(color),cx,cy,cz,
        1.08+rand()*.31,depth*(.88+rand()*.23),1.04+rand()*.35);
    }
  }
  return group;
}

const lowbankRoots = new THREE.CylinderGeometry(.047,.107,1,6);
export function createMangroveTree(seed=1) {
  const g=new THREE.Group(), s=getShared();
  let q=seed>>>0;
  const r=()=>((q=(Math.imul(q,1664525)+1013904223)>>>0)/4294967296);
  const up=new THREE.Vector3(0,1,0), shades=[s.leafGreen,s.leafDark,s.leafDark,s.leafDeep];
  function limb(a,b,width){
    const v=new THREE.Vector3(...a),w=new THREE.Vector3(...b),delta=w.clone().sub(v);
    const o=new THREE.Mesh(lowbankRoots,s.trunkMat);
    o.position.copy(v).addScaledVector(delta,.5);
    o.scale.set(width,delta.length(),width);
    o.quaternion.setFromUnitVectors(up,delta.normalize());
    o.castShadow=true;g.add(o);
  }
  g.userData.exposedRoots=true;
  g.userData.fruitPoints=[];
  const form=q%3, spreading=form===0, swept=form===2;
  const bough=[swept?.49:.13,(spreading?1.33:swept?1.62:1.94)+r()*.25,-.14];
  for(let i=0;i<6;i++){
    const a=i*2.39996+r()*.36,radius=(spreading?.67:.42)+r()*.45;
    const t=.42+r()*.33;
    limb([Math.cos(a)*radius,.018,Math.sin(a)*radius],
      [-.13+(bough[0]+.13)*t,.42+(bough[1]-.42)*t,.07+(bough[2]-.07)*t],1.07);
  }
  limb([-.13,.42,.07],bough,1.85);
  for(let i=0;i<6;i++){
    const a=i*2.39996, radius=(.47+r()*.72)*(spreading?1.24:swept?1:.72);
    const tx=bough[0]+Math.cos(a)*radius+(swept?.39:0), tz=Math.sin(a)*radius;
    const rise=spreading?.16*(i%3):swept?.71-.42*tx:.24*i;
    const ty=bough[1]+.57+rise+r()*.24;
    limb(bough,[tx,ty-.29,tz],.98);
    const leaves=new THREE.Mesh(i%2?s.canopySmallGeo:s.canopyMidGeo,shades[i%4]);
    leaves.position.set(tx,ty,tz);leaves.scale.set(.94+r()*.47,.61+r()*.29,.90+r()*.38);
    if(spreading) leaves.scale.setY(leaves.scale.y*.77);
    else if(!swept) leaves.scale.setY(leaves.scale.y*1.28);
    g.userData.fruitPoints.push([tx,ty-(i%2?.71:.99)*leaves.scale.y,tz]);
    leaves.rotation.y=a;leaves.castShadow=true;leaves.receiveShadow=true;g.add(leaves);
  }
  return g;
}
