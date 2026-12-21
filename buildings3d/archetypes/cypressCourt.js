import * as THREE from "three";
import {createPixelMaterial} from "../textures.js";

// Three sides of a Florida screen porch in a single, untextured, non-shadow-
// casting veil. The furniture behind it remains legible at gameplay scale;
// no high-frequency wire texture to alias or sparkle as the camera moves.
function porchMesh(host,halfW,halfD,bottom,top) {
  const v=[];
  function quad(a,b,c,d) {v.push(...a,...b,...c,...a,...c,...d);}
  const l=-halfW,r=halfW,b=-halfD,f=halfD;
  quad([l,bottom,f],[r,bottom,f],[r,top,f],[l,top,f]);
  quad([r,bottom,f],[r,bottom,b],[r,top,b],[r,top,f]);
  quad([l,bottom,b],[l,bottom,f],[l,top,f],[l,top,b]);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(v,3));
  geo.computeVertexNormals();
  const material=createPixelMaterial("#506560",{transparent:true,opacity:.22,
    depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
  const mesh=new THREE.Mesh(geo,material);
  mesh.name="Insect screen · three open sightlines";
  host.add(mesh);
}

// Cast-metal gable vent. Opaque front is a single planar fan, not a dark
// rectangle hovering below the roof. Small radial ribs have an actual reveal.
function halfRoundVent(host,w,h,x,y,z,ink,metal,opaque) {
  const arc=new THREE.Shape();
  arc.moveTo(-w/2,0);
  for(let i=1;i<=12;i++){
    const a=Math.PI*(1-i/12);
    arc.lineTo(Math.cos(a)*w/2,Math.sin(a)*h);
  }
  arc.closePath();
  const outer=new THREE.Mesh(new THREE.ShapeGeometry(arc),metal);
  outer.position.set(x,y,z); host.add(outer);
  const inner=new THREE.Mesh(outer.geometry,ink);
  inner.scale.set(.86,.80,1); inner.position.set(x,y+.026,z+.008); host.add(inner);
  opaque.push(outer,inner);
}

// The screen stays a single separate draw. Bake only opaque decorative paint;
// preserve the source faces, vertex normals, linear-space colors and shadow
// flags. The shared textured walls, roofs and ground pads are never included.
function packPaint(root,meshes) {
  root.updateMatrixWorld(true);
  const inverse=root.matrixWorld.clone().invert(),transform=new THREE.Matrix4(),
    normalTransform=new THREE.Matrix3(),v=new THREE.Vector3(),buckets=new Map(),old=new Set();
  for(const mesh of meshes){
    const material=mesh.material;
    if(!material.isMeshLambertMaterial || material.map || material.transparent) continue;
    const key=(mesh.castShadow?1:0)|(mesh.receiveShadow?2:0);
    let b=buckets.get(key);
    if(!b){b={pos:[],norm:[],col:[],index:[]};buckets.set(key,b);}
    const geom=mesh.geometry,{position,normal}=geom.attributes,base=b.pos.length/3;
    transform.multiplyMatrices(inverse,mesh.matrixWorld);normalTransform.getNormalMatrix(transform);
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(transform).toArray(b.pos,b.pos.length);
      v.fromBufferAttribute(normal,i).applyNormalMatrix(normalTransform).toArray(b.norm,b.norm.length);
      material.color.toArray(b.col,b.col.length);
    }
    const index=geom.index;
    for(let i=0,n=index?index.count:position.count;i<n;i++) b.index.push(base+(index?index.getX(i):i));
    mesh.removeFromParent();old.add(geom);
  }
  const paint=createPixelMaterial("#ffffff",{vertexColors:true});
  for(const [key,b] of buckets){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(b.pos,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(b.norm,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(b.col,3));
    g.setIndex(b.index);g.computeBoundingSphere();
    const mesh=new THREE.Mesh(g,paint);
    mesh.name="Screen court · painted details";mesh.castShadow=!!(key&1);mesh.receiveShadow=!!(key&2);
    root.add(mesh);
  }
  for(const geo of old) geo.dispose();
}

export function detail(root,{layout,p,groups,yard,box,ground,mat,trim,slabMat}) {
  const [main,screen,garage]=groups;
  const part=layout.parts[1],w=part.w,d=part.d;
  const hw=w/2-.055,hd=d/2-.055,f=hd,ink=mat("#36514e");
  const cedar=mat("#be885f"), shade=mat("#51706b"), ivory=trim;
  const enamel=mat(p.door),clay=mat("#e69c70"),glass=mat("#618e93");
  const screenTop=part.h+.14, chairFeet=mat("#526563");
  const opaque=[];
  function b(host,a,h,c,x,y,z,m){const mesh=box(host,a,h,c,x,y,z,m);opaque.push(mesh);return mesh;}
  // Unitized aluminum screen bays with a painted kick rail and solid corners.
  // In particular the deep side walls are NOT dark painted boxes.
  porchMesh(screen,hw,hd,.43,screenTop-.085);
  for(const x of [-hw,-hw/3,hw/3,hw])
    b(screen,.11,screenTop-.14,.115,x,(screenTop+.14)/2,f,ivory);
  b(screen,w,.23,.12,0,.265,f,enamel);
  b(screen,w,.085,.13,0,.58,f,ivory);
  b(screen,w,.14,.14,0,screenTop-.07,f,ivory);
  for(const side of [-1,1]){
    b(screen,.12,.23,d,side*hw,.265,0,enamel);
    b(screen,.13,.085,d,side*hw,.58,0,ivory);
    b(screen,.14,.14,d,side*hw,screenTop-.07,0,ivory);
    for(const z of [-hd,-hd/3,hd/3])
      b(screen,.11,screenTop-.14,.115,side*hw,(screenTop+.14)/2,z,ivory);
  }

  // One recognizable gesture from the street: a sunrise fan above the screens.
  const front=d/2+.021,ventY=screenTop+.115;
  halfRoundVent(screen,2.04,.67,0,ventY,front,ink,ivory,opaque);
  for(const angle of [.48,.94,Math.PI/2,Math.PI-.94,Math.PI-.48]){
    const dx=.855*Math.cos(angle),dy=.51*Math.sin(angle);
    const bar=b(screen,.061,Math.hypot(dx,dy),.035,dx/2,ventY+.03+dy/2,front+.024,ivory);
    bar.rotation.z=-Math.atan2(dx,dy);
  }
  b(screen,2.15,.09,.12,0,ventY-.008,front+.012,ivory);

  // A porch glider with striped cushions and a bright old picnic cooler.
  // Seat silhouettes and the unoccupied floor behind the net matter more
  // than tiny patio accessories that vanish at the game's pixel scale.
  b(screen,2.01,.13,.67,-.70,.52,-.23,ivory);
  b(screen,1.89,.18,.62,-.70,.62,-.19,clay);
  const back=b(screen,1.95,.66,.12,-.70,.91,-.47,clay);
  back.rotation.x=-.12;
  for(const x of [-1.30,-.70,-.1]){
    const stripe=b(screen,.14,.6,.055,x,.94,-.396,ivory); stripe.rotation.x=-.12;
  }
  for(const x of [-1.66,.26]){
    for(const z of [-.43,.1]) b(screen,.073,.47,.073,x,.38,z,chairFeet);
    b(screen,.12,.10,.72,x,.79,-.15,cedar);
    b(screen,.071,.24,.07,x,.66,.09,chairFeet);
  }
  b(screen,.72,.38,.48,1.17,.36,.24,enamel);
  b(screen,.79,.09,.53,1.17,.60,.24,ivory);
  // Large rear slider makes the porch habitable and joins it to the house.
  b(screen,2.83,1.88,.082,-.34,1.10,-hd+.032,ivory);
  b(screen,2.61,1.65,.065,-.34,1.10,-hd+.09,glass);
  b(screen,.088,1.7,.08,-.46,1.10,-hd+.129,ivory);

  // Real kitchen, bedroom and utility openings on the less-photographed sides.
  function window(host,x,z,width,height,y,angle) {
    const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=angle;host.add(g);
    b(g,width+.14,height+.14,.10,0,0,0,ivory);
    b(g,width,height,.047,0,0,.069,glass);
    b(g,.075,height,.05,-width*.11,0,.099,ivory);
    b(g,width+.28,.095,.21,0,-height/2-.075,.04,cedar);
  }
  const mainW=layout.parts[0].w,mainD=layout.parts[0].d;
  window(main,3.90,mainD/2+.01,1.05,1.18,1.44,0);
  window(main,mainW/2+.012,-.48,1.86,1.1,1.46,Math.PI/2);
  window(main,-1.7,-mainD/2-.012,2.5,1.12,1.53,Math.PI);
  window(main,2.25,-mainD/2-.012,1.53,.90,1.66,Math.PI);
  window(garage,-layout.parts[2].w/2-.012,-.63,1.21,.62,1.73,-Math.PI/2);
  // Sheltered garden court and the low open-ended bench by the front walk.
  // It's next to the approach, never a barrier across it.
  const tile=mat("#b6826b");
  ground(yard,2.11,.042,2.62,4.74,.042,2.70,tile).userData.keepPad=true;
  ground(yard,1.14,.044,2.26,5.19,.043,5.10,slabMat).userData.keepPad=true;
  for(const x of [5.90,6.88]) b(root,.21,.37,.52,x,.24,2.02,slabMat);
  b(root,1.44,.11,.6,6.39,.48,2.02,cedar);
  // A homeowner-built corner planter: low enough to see the glider, with a
  // short return toward the walk rather than a hedge across the whole façade.
  const leaf=mat("#628b62"),leafLight=mat("#8d9d64");
  b(root,1.85,.23,.58,2.39,.155,4.42,cedar);
  b(root,.43,.23,1.24,3.18,.155,3.78,cedar);
  const clump=new THREE.IcosahedronGeometry(1,0);
  function shrub(x,y,z,sx,sy,sz,tone){
    const mesh=new THREE.Mesh(clump,tone);mesh.castShadow=mesh.receiveShadow=true;
    mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);root.add(mesh);opaque.push(mesh);
  }
  for(const [i,x] of [1.69,2.12,2.55,2.98].entries()){
    shrub(x,.37+i*.022,4.41,.35,.24,.31,i%2?leafLight:leaf);
  }
  shrub(3.17,.42,3.73,.28,.30,.43,leaf);
  shrub(3.15,.35,3.36,.26,.21,.30,leafLight);
  // The downpipe takes roof runoff straight into the homeowner's rain barrel.
  b(root,.072,2.18,.078,6.61,1.78,-.05,ink);
  b(root,.072,.084,.43,6.61,.735,.13,ink);
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.29,.23,.65,8),shade);
  barrel.position.set(6.53,.34,.41);root.add(barrel);
  const lid=new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.062,8),ink);
  lid.position.set(6.53,.69,.41);root.add(lid);
  opaque.push(barrel,lid);
  packPaint(root,opaque);
}
