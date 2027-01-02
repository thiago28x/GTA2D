import * as THREE from "three";
import { NPC_WORLD_SCALE } from "./builders.js";

// Studio-only Pool Party Diva variant. Model landmarks use the turnaround's
// sheet units, then scale back to the normal NPC rig units. +Z is forward.
const UNIT = 2.0505 / 634;
const FLOOR = 704;
export const DIVA3_PRESET = {
  id: "diva3",
  name: "Diva3",
  body: "glam",
  bustShape: "contoured",
  skin: "#d39668",
  topStyle: "bikiniTop",
  topColor: "#f85c89",
  patternColor: "#f0d279",
  bottomStyle: "sarong",
  bottomColor: "#55c7bc",
  shoesStyle: "wedges",
  shoesColor: "#d9b67b",
  hair: "bun",
  hairColor: "#4a2c37",
  glasses: "none",
  earrings: true,
  makeup: "glam",
  lipColor: "#ea5880",
  handbagColor: "#57b9af",
};

function tint(base, other, amount) {
  return new THREE.Color(base).lerp(new THREE.Color(other), amount).getStyle();
}

export function buildDiva3(config = DIVA3_PRESET, options = {}) {
  config = { ...DIVA3_PRESET, ...config };
  const { skin, hairColor: hair, topColor: pink, bottomColor: aqua,
    patternColor: gold, shoesColor: sandal, lipColor: lip, handbagColor: bag } = config;
  const scale = Number.isFinite(options.scale) ? options.scale : NPC_WORLD_SCALE;
  const group = new THREE.Group();
  group.name = "NPC_diva3";
  group.scale.setScalar(scale);
  const anchors = new WeakMap([[group, [0,FLOOR,0]]]);
  const materials = [];
  const textures = [];

  function point(parent, x, y, z) {
    const [a,b,c] = anchors.get(parent);
    return [(x-a)*UNIT,(b-y)*UNIT,(z-c)*UNIT];
  }
  function pivot(parent, name, x, y, z = 0) {
    const joint = new THREE.Group();
    joint.name = name;
    joint.position.set(...point(parent,x,y,z));
    anchors.set(joint,[x,y,z]);
    parent.add(joint);
    return joint;
  }
  function solid(color) {
    const mat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: .20 });
    materials.push(mat);
    return mat;
  }
  function paint(w,h,draw) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const p = (color,x=0,y=0,rectW=w,rectH=h) => {
      ctx.fillStyle = color;
      ctx.fillRect(x,y,rectW,rectH);
    };
    draw(p,ctx);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    textures.push(map);
    const mat = new THREE.MeshLambertMaterial({ map, emissive: "#fff5ee", emissiveMap: map, emissiveIntensity: .20 });
    materials.push(mat);
    return mat;
  }
  function add(parent, name, geo, mat, part) {
    const mesh = new THREE.Mesh(geo,mat);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.part = part;
    parent.add(mesh);
    return mesh;
  }
  function box(parent, name, x0, x1, y0, y1, z0, z1, mat, part) {
    const geo = new THREE.BoxGeometry((x1-x0)*UNIT,(y1-y0)*UNIT,(z1-z0)*UNIT);
    const mesh = add(parent,name,geo,mat,part);
    mesh.position.set(...point(parent,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2));
    return mesh;
  }
  // Four-sided section with individually UV-aligned planes. A row can have
  // different left/right hems without tessellating the texture decorations.
  function loft(parent, name, rows, mats, part, steppedHem = false) {
    const positions=[], uv=[], indices=[];
    const geo = new THREE.BufferGeometry();
    const rings = rows.map(([y,x0,x1,z0,z1,dy0=0,dy1=0]) => [
      [x0,y+dy0,z1],[x1,y+dy1,z1],[x1,y+dy1,z0],[x0,y+dy0,z0],
    ]);
    const ys = rings.flatMap(r => r.map(p=>p[1]));
    const y0=Math.min(...ys), h=Math.max(...ys)-y0;
    function quad(a,b,c,d,u0=0,u1=1) {
      const index=positions.length/3;
      for (const [p,u] of [[a,u0],[b,u0],[c,u1],[d,u1]]) {
        positions.push(...point(parent,...p));
        uv.push(u,1-(p[1]-y0)/h);
      }
      indices.push(index,index+1,index+2,index,index+2,index+3);
    }
    for(let i=0;i<4;i++){
      const start=indices.length;
      const next=(i+1)%4;
      for(let j=1;j<rings.length;j++){
        const a=rings[j-1], b=rings[j];
        if (steppedHem && j===rings.length-1 && (i===0 || i===2)) {
          // Four big silhouette steps, not triangles for every painted pixel.
          const at=(p,q,k)=>p.map((v,c)=>THREE.MathUtils.lerp(v,q[c],k));
          for(let k=0;k<4;k++){
            const u0=k/4,u1=(k+1)/4;
            const lo=at(b[i],b[next],u0), hi=at(b[i],b[next],u1);
            lo[1]=hi[1]=THREE.MathUtils.lerp(b[i][1],b[next][1],k/3);
            quad(at(a[i],a[next],u0),lo,hi,at(a[i],a[next],u1),u0,u1);
          }
        } else {
          quad(a[i],b[i],b[next],a[next]);
        }
      }
      geo.addGroup(start,indices.length-start,i);
    }
    const t=rings[0], b=rings.at(-1), start=indices.length;
    quad(t[3],t[0],t[1],t[2]);
    if (!steppedHem) quad(b[0],b[3],b[2],b[1]);
    geo.addGroup(start,indices.length-start,4);
    geo.setIndex(indices);
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    return add(parent,name,geo,mats,part);
  }
  const skinShade=tint(skin,"#713d29",.38);
  const skinLight=tint(skin,"#f5c49a",.25);
  const skinSolid=solid(skin), skinShadow=solid(skinShade);
  const pinkSolid=solid(pink);
  const goldSolid=solid(gold), goldShadow=solid(tint(gold,"#825025",.38));
  const tealSolid=solid(aqua), tealHem=solid(tint(aqua,"#124f59",.41));
  const hairDark=tint(hair,"#1b1421",.48);
  const hairHigh=tint(hair,"#9b6670",.26);

  const shadedSkin=paint(12,32,p=>{
    p(skin); p(skinLight,1,0,3,22); p(skinShade,10,0,2,32);
    p(tint(skin,"#855031",.21),0,17,12,2);
    p(tint(skin,"#855031",.14),0,29,12,3);
  });
  const allSkin=[shadedSkin,shadedSkin,shadedSkin,shadedSkin,skinSolid];

  // Face features live in the existing front quad. No nose, blush or lip mesh.
  const face=paint(40,40,p=>{
    p(skin); p(skinLight,2,2,36,5); p(skinShade,0,0,1,40); p(skinShade,39,0,1,40);
    p(tint(skin,"#603a26",.31),0,38,40,2);
    const brow=tint(hair,"#211511",.40);
    p(brow,2,8,9,2); p(brow,10,9,5,2); p(brow,26,9,5,2); p(brow,30,8,8,2);
    const ink="#2c1d28", iris="#4f3945", shine="#fff5e9";
    p(ink,2,14,12,2); p(ink,26,14,12,2);
    p(ink,3,13,9,1); p(ink,28,13,8,1);
    p("#dfcfd0",3,16,2,6); p(shine,12,17,2,5);
    p(shine,26,17,2,5); p("#dfcfd0",35,16,2,5);
    p(iris,5,16,7,7); p(iris,28,16,7,7);
    p(shine,7,16,2,3); p(shine,30,16,2,3);
    p("#563b4b",6,22,5,1); p("#563b4b",29,22,5,1);
    p(tint(skin,"#8e5973",.42),3,25,2,2); p(tint(skin,"#8e5973",.45),7,26,2,2);
    p(tint(skin,"#8e5973",.42),33,25,2,2); p(tint(skin,"#8e5973",.45),37,25,2,2);
    p(tint(skin,"#93617b",.43),5,29,2,2); p(tint(skin,"#93617b",.43),34,29,2,2);
    p(tint(lip,"#963c54",.28),15,30,10,2); p(lip,17,32,6,2); p("#ff9fb0",18,30,3,1);
  });
  const faceSide = paint(28,32,p=>{
    p(skin); p(skinLight,21,0,7,22); p(skinShade,0,30,28,2);
    p("#43303a",25,6,3,2); p("#3c2831",26,12,2,2); p("#fff5e9",27,14,1,3);
  });
  const hairTex=paint(32,24,p=>{
    p(hair); p(hairDark,0,0,32,2); p(hairDark,0,22,32,2); p(hairDark,0,0,2,24);
    p(hairHigh,3,4,26,2); p(hairHigh,2,6,4,4); p(hairHigh,6,6,8,2);
    p(tint(hair,"#ae7784",.12),26,7,3,8); p(hairDark,28,18,4,4);
  });
  const hairSide=paint(32,24,p=>{
    p(tint(hair,"#463c6b",.62)); p(tint(hair,"#211e3c",.56),0,21,32,3);
    p(hairHigh,0,0,32,3); p(hair,4,3,28,3); p(hair,20,6,12,3); p(hair,26,9,6,2);
    p(tint(hair,"#78638b",.42),2,5,6,2); p(tint(hair,"#78638b",.39),6,7,6,2);
    p(tint(hair,"#78638b",.34),12,9,4,2);
  });
  const hairCore=solid(hair), hairEdge=solid(hairDark);
  const bodyPivot=pivot(group,"BodyPivot",0,425,0);
  const headPivot=pivot(bodyPivot,"HeadPivot",0,235,0);
  box(headPivot,"Flat pixel face",-50,50,134,235,-45,48,
    [faceSide,faceSide,skinSolid,skinShadow,face,skinSolid],"skin");
  box(headPivot,"Hair crown",-59,59,110,135,-61,52,[hairTex,hairTex,hairTex,hairEdge,hairTex,hairTex],"hair");
  box(headPivot,"Top hair step",-54,54,100,113,-54,48,[hairTex,hairTex,hairTex,hairEdge,hairTex,hairTex],"hair");
  loft(headPivot,"Nape and side part",[
    [125,-58,58,-67,15],[175,-56,56,-66,15],[212,-52,52,-57,-27],[220,-43,43,-51,-29],
  ],[hairEdge,hairSide,hairTex,hairSide,hairCore],"hair");
  // Narrow temples and a stepped bun keep the original silhouette readable.
  for(const s of [-1,1]){
    box(headPivot,"Temple hair",s===1?49:-56,s===1?56:-49,129,182,12,46,hairCore,"hair");
    box(headPivot,"Ear",s===1?51:-68,s===1?68:-51,168,215,-17,8,skinSolid,"skin");
  }
  box(headPivot,"Bun band",-28,28,79,105,-82,-32,[hairTex,hairTex,hairTex,hairEdge,hairTex,hairTex],"hair");
  box(headPivot,"Square bun",-21,21,71,113,-75,-38,[hairTex,hairTex,hairTex,hairEdge,hairTex,hairTex],"hair");
  // Rectangular hoops are true openings, not solid blocks or face decoration.
  for(const s of [-1,1]){
    const [x0,x1]=s===1?[59,68]:[-68,-59];
    box(headPivot,"Hoop front",x0,x1,198,232,10,16,goldSolid,"accessory");
    box(headPivot,"Hoop rear",x0,x1,198,232,-18,-12,goldShadow,"accessory");
    box(headPivot,"Hoop top",x0,x1,194,201,-14,12,goldSolid,"accessory");
    box(headPivot,"Hoop bottom",x0,x1,226,234,-14,12,goldSolid,"accessory");
  }

  const waist=paint(28,24,p=>{
    p(skin); p(skinLight,0,16,28,8); p(tint(skin,"#7d4f57",.37),0,0,28,4);
    p(tint(skin,"#766080",.56),0,3,28,2); p(tint(skin,"#766080",.47),6,5,18,3);
    p(tint(skin,"#766080",.42),10,8,9,2); p(tint(skin,"#766080",.38),13,10,4,2);
    p(skinShade,13,16,2,2);
  });
  const collar=solid(tint(skin,"#806480",.40));
  box(bodyPivot,"Neck",-20,20,229,273,-22,22,[skinSolid,skinSolid,skinSolid,skinShadow,collar,skinSolid],"skin");
  loft(bodyPivot,"Collarbones",[[254,-48,48,-27,23],[280,-57,57,-36,31]],allSkin,"skin");
  loft(bodyPivot,"Waist",[[341,-45,45,-35,29],[379,-36,36,-30,31],[403,-47,47,-29,40]],
    [waist,shadedSkin,shadedSkin,shadedSkin,skinSolid],"skin");
  const topFront=paint(32,26,p=>{
    p(tint(pink,"#ff9fbc",.15));
    p(tint(pink,"#ffc0d2",.35),2,0,28,3);
    p(tint(pink,"#ffa9c2",.27),2,3,27,12);
    p(tint(pink,"#923452",.58),0,16,32,10);
    p(tint(pink,"#a6385c",.35),2,16,26,4);
    p(tint(pink,"#5d223b",.29),3,24,24,2);
  });
  const topBack=paint(32,24,p=>{
    p(pink); p(tint(pink,"#ffaecd",.38),0,0,32,3); p(tint(pink,"#99314d",.43),0,15,32,9);
    p(tint(pink,"#b62e51",.32),4,17,24,3);
  });
  loft(bodyPivot,"Crop top",[[279,-53,54,-37,29],[308,-52,52,-40,50],[344,-45,44,-35,34]],
    [topFront,topFront,topBack,topFront,pinkSolid],"top");
  loft(bodyPivot,"Gold hem",[[343,-46,45,-36,35],[350,-45,44,-35,34]],
    [goldSolid,goldShadow,goldSolid,goldShadow,goldSolid],"top");
  for(const x of [-38,38]){
    box(bodyPivot,"Pink strap",x-7,x+7,252,283,-37,31,pinkSolid,"top");
  }

  const ember=tint(aqua,"#1d6b68",.49), mint=tint(aqua,"#c7fff1",.48);
  function wrapPaint(face) {
    return paint(36,36,p=>{
      for(let y=0;y<36;y++)for(let i=0;i<36;i++){
        // Pattern follows the wrap around its two sides instead of restarting
        // the front design on every panel. Only the knot side has sharp pleats.
        const x=face==="back"?35-i:face==="left"?0:face==="right"?32:i;
        const fold=y + (face==="left" || face==="right" ? Math.round(1.8*Math.sin(i/35*Math.PI)) : 0);
        const ray=(fold-1)/Math.max(7,30-x);
        let color=aqua;
        if (ray<.17 || (ray>.82 && ray<1.06)) color=mint;
        if ((ray>.20 && ray<.34) || (ray>.55 && ray<.77)) color=gold;
        if ((ray>.35 && ray<.43) || (ray>1.03 && ray<1.20)) color=ember;
        if (((i*11+y*7)%29)<3) color=tint(color,((i+y)&1)?"#f5fff5":"#144c57",.12);
        p(color,i,y,1,1);
      }
      p(ember,0,0,36,1); p(mint,1,1,32,1);
    });
  }
  const wrap=wrapPaint("front"), wrapBack=wrapPaint("back");
  const wrapLeft=wrapPaint("left"), wrapRight=wrapPaint("right");
  const underskirt=paint(12,20,p=>{
    p(gold); p(tint(gold,"#84663c",.33),7,0,5,20); p(tint(gold,"#fff0a7",.28),2,2,3,15);
    p(tint(gold,"#83623f",.35),0,17,12,3);
  });
  loft(bodyPivot,"Wrapped lining",[[405,-49,42,-26,33],[477,-57,48,-41,37],[514,-25,47,-38,38]],
    [underskirt,wrapRight,underskirt,wrapLeft,tealHem],"bottom");
  loft(bodyPivot,"Diagonal waist wrap",[
    [395,-52,45,-30,39],[440,-64,57,-46,42],[512,-69,55,-44,44,21,-29],
  ],[wrap,wrapRight,wrapBack,wrapLeft,tealHem],"bottom",true);
  box(bodyPivot,"Hip knot",29,48,396,420,41,50,[tealSolid,tealSolid,tealHem,tealHem,tealSolid,tealSolid],"bottom");
  loft(bodyPivot,"Long knot tail",[[412,34,47,40,49],[482,34,50,40,50],[526,36,48,40,49]],
    [wrapRight,tealHem,tealSolid,tealHem,tealHem],"bottom");
  loft(bodyPivot,"Short knot tail",[[410,48,54,39,46],[477,64,77,30,43]],
    [tealSolid,wrapRight,tealSolid,tealHem,tealHem],"bottom");

  const bagPanel=(clasp=false)=>paint(24,28,p=>{
    p(bag); p(tint(bag,"#185b57",.40),0,0,24,4); p(tint(bag,"#1a615b",.30),0,25,24,3);
    p(tint(bag,"#c7fff0",.25),3,6,16,18); p(bag,2,6,3,13); p(bag,18,5,4,20);
    if (clasp) {
      p(tint(gold,"#725735",.40),4,7,5,6);
      p(gold,4,7,4,4);
      p(tint(gold,"#ffefb3",.45),4,7,4,1);
    }
  });
  const bagFace=bagPanel(true), bagSide=bagPanel();
  const bagTrim=solid(tint(bag,"#19595c",.46));
  function sideRows(s, rows){
    return s===1?rows:rows.map(([y,a,b,z0,z1])=>[y,-b,-a,z0,z1]);
  }
  const shoulder=paint(12,32,p=>{
    p(skin); p(skinLight,1,0,3,22); p(skinShade,10,0,2,32);
    p(tint(skin,"#81677d",.60),0,0,10,5);
    p(tint(skin,"#81677d",.48),0,5,7,2);
    p(tint(skin,"#855031",.21),0,29,12,3);
  });
  function arm(s){
    const side=s===1?"Left":"Right";
    const a=pivot(bodyPivot,side+"ArmPivot",69*s,268,-16);
    a.rotation.order="YXZ";
    loft(a,"Upper arm",sideRows(s,[[261,51,81,-40,2],[357,73,97,-27,5]]),
      s===1?[shoulder,shadedSkin,shadedSkin,shadedSkin,skinSolid]:allSkin,"skin");
    const e=pivot(a,"Elbow",85*s,352,-12);
    loft(e,"Forearm",sideRows(s,[[350,72,98,-27,5],[443,92,115,-8,22]]),allSkin,"skin");
    const handFace=paint(12,12,p=>{
      p(skin); p(skinLight,0,0,3,12); p(skinShade,7,6,3,5); p(skin,8,7,2,3);
    });
    const grip=pivot(e,side+"PalmGrip",106*s,450,12);
    loft(grip,"Palm",sideRows(s,[[434,90,113,-10,22],[453,92,119,-7,24],[468,98,117,-6,23,0,0]]),
      [handFace,shadedSkin,shadedSkin,shadedSkin,skinSolid],"skin");
    const mount=pivot(grip,side+"HandMount",106*s,450,12);
    mount.rotation.x=Math.PI/2;
    if (s===1) {
      // The crossbar passes into the fingers. Both posts and the body use the
      // same joint as the palm so no pose can detach the handle.
      loft(grip,"Teal handbag",[[504,91,151,16,62],[575,85,155,13,70]],
        [bagFace,bagSide,bagSide,bagSide,bagTrim],"accessory");
      const handle=paint(8,8,p=>{p(tint(bag,"#19595c",.42));p(bag,2,0,4,8);});
      box(grip,"Bag grip",101,136,444,454,9,20,handle,"accessory");
      box(grip,"Bag handle inner leg",99,111,450,509,11,23,handle,"accessory");
      box(grip,"Bag handle outer leg",126,137,450,509,11,23,handle,"accessory");
    }
    return [a,e,mount];
  }

  const sole=solid(tint(sandal,"#715134",.40));
  const shoeTop=solid(sandal), shoeLight=solid(tint(sandal,"#fff2bf",.27));
  const shoePaint=paint(20,14,p=>{
    p(sandal); p(tint(sandal,"#f5e2ab",.46),1,2,17,4);
    p(tint(sandal,"#825a37",.28),0,6,20,2); p(tint(sandal,"#e7bd88",.58),2,8,16,3);
    p(tint(sandal,"#705032",.38),0,11,20,3); p(tint(sandal,"#d58d65",.39),7,1,8,2);
  });
  function leg(s){
    const side=s===1?"Left":"Right";
    const a=pivot(bodyPivot,side+"LegPivot",33*s,479,-1);
    loft(a,"Thigh",sideRows(s,[[476,4,56,-22,35],[578,9,52,-25,31]]),allSkin,"skin");
    const k=pivot(a,"Knee",31*s,565,1);
    loft(k,"Calf",sideRows(s,[[563,8,52,-23,33],[598,10,51,-30,26],[670,15,44,-28,12]]),allSkin,"skin");
    const f=pivot(k,"Ankle",s*31,670,0);
    loft(f,"Foot",sideRows(s,[[668,14,44,-29,12],[679,12,52,-31,35],[691,11,55,-31,48]]),
      allSkin,"skin");
    const [min,max]=s===1?[11,55]:[-55,-11];
    box(f,"Sandal sole",min,max,695,704,-34,49,sole,"shoes");
    loft(f,"Wedge sandal",sideRows(s,[[675,12,55,-34,-10],[689,11,55,-34,49],[696,11,55,-34,49]]),
      [shoePaint,shoePaint,shoePaint,shoePaint,shoeTop],"shoes");
    box(f,"Sandals toe strap",min+1,max-1,680,691,34,46,shoeLight,"shoes");
    box(f,"Sandals ankle strap",min+3,max-7,665,674,-29,14,shoeTop,"shoes");
    return [a,k,f];
  }
  const [leftArmPivot,leftElbow,leftHandMount]=arm(1);
  const [rightArmPivot,rightElbow,rightHandMount]=arm(-1);
  const [leftLegPivot,leftKnee,leftAnkle]=leg(1);
  const [rightLegPivot,rightKnee,rightAnkle]=leg(-1);
  const parts={ bodyPivot,headPivot,leftArmPivot,rightArmPivot,leftElbow,rightElbow,
    leftHandMount,rightHandMount,leftLegPivot,rightLegPivot,leftKnee,rightKnee,leftAnkle,rightAnkle };
  const bodyHome=bodyPivot.position.y;
  const referenceBounds=new THREE.Box3(), referenceOrigin=new THREE.Vector3();

  function setPose(state="idle", phase=0) {
    for (const part of [bodyPivot,headPivot,leftArmPivot,rightArmPivot,leftElbow,rightElbow,
      leftLegPivot,rightLegPivot,leftKnee,rightKnee,leftAnkle,rightAnkle]) part.rotation.set(0,0,0);
    bodyPivot.position.set(0,bodyHome,0);
    if (state==="reference") {
      // Non-default Studio pose: weight on the front leg and the rear toe down.
      // Keep the authored turnaround and all animation defaults neutral.
      bodyPivot.rotation.set(.018,-.038,-.039);
      headPivot.rotation.set(.026,.078,.018);
      leftArmPivot.rotation.set(.075,-.075,-.11);
      leftElbow.rotation.set(-.13,.015,.060);
      rightArmPivot.rotation.set(.034,.035,-.025);
      rightElbow.rotation.set(.074,0,.075);
      leftLegPivot.rotation.set(-.15,.045,-.21);
      rightLegPivot.rotation.set(.12,-.045,.34);
      leftKnee.rotation.x=.064;
      rightKnee.rotation.x=.31;
      leftAnkle.rotation.set(.07,-.08,.22);
      rightAnkle.rotation.set(.20,.07,-.24);
      group.updateMatrixWorld(true);
      const bottom = referenceBounds.setFromObject(group,true).min.y;
      bodyPivot.position.y += (group.getWorldPosition(referenceOrigin).y - bottom) / scale;
    } else if (state==="idle") {
      const breath=Math.sin(phase*.77);
      headPivot.rotation.y=.04*breath;
      rightArmPivot.rotation.z=.017*breath;
      leftArmPivot.rotation.z=-.015*breath;
    } else if(state==="downed") {
      bodyPivot.rotation.x=-Math.PI/2;
      bodyPivot.position.y=.18;
    } else if(state==="wave") {
      rightArmPivot.rotation.set(-2.2,0,-.30);
      rightElbow.rotation.z=.18*Math.sin(phase*4);
    } else if(state==="walk"||state==="run"||state==="panic") {
      const run=state!=="walk", t=phase*(run?1.7:1);
      const s=Math.sin(t), stride=(run?.69:.40)*s;
      leftLegPivot.rotation.x=stride; rightLegPivot.rotation.x=-stride;
      leftKnee.rotation.x=Math.max(0,-s)*(run?.43:.22);
      rightKnee.rotation.x=Math.max(0,s)*(run?.43:.22);
      leftArmPivot.rotation.x=-stride*.65; rightArmPivot.rotation.x=stride*.81;
      bodyPivot.rotation.x=run?.12:0; bodyPivot.rotation.y=.035*s;
      bodyPivot.position.y+=Math.abs(Math.cos(t))*(run?.04:.017);
    }
  }
  return { group,parts,config,setPose,setWalkPhase: phase=>setPose("walk",phase),
    meta:{id:config.id,name:config.name,body:config.body,height:633*UNIT*scale},
    dispose(){
      group.traverse(o=>{ if(o.isMesh) o.geometry.dispose(); });
      for(const mat of materials) mat.dispose();
      for(const texture of textures) texture.dispose();
    },
  };
}
