import * as THREE from "three";
import { FISHERMANS_TROPHY_WALL as C } from "../../shared/fishermans-trophy-wall.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

export function buildFishermansTrophyWall(recipe, textures) {
  const root=new THREE.Group();
  root.userData.supportSize=[C.lotW,C.lotD];
  root.userData.fitFoundation=true;
  const mat=createPixelMaterial;
  const wood=["#8d7865","#b59c79","#a18669","#ac9171","#967f62"].map(c=>mat(c));
  const oxidized=["#576b64","#698179","#65786c","#6e8075"].map(c=>mat(c));
  const dark=mat("#433e34"), steel=mat("#555f58"), rust=mat("#713b2a"), ivory=mat("#e3d6aa"), teal=mat("#3f7166");
  const cream=mat("#ede2c0"), glass=mat("#294348"), amber=mat("#b8803c"), gold=mat("#b7a472");
  const slabTexture=createConcreteTexture("#a79a7f",recipe.seed || 92036);
  textures.push(slabTexture);
  function box(parent,w,h,d,x,y,z,m,name) {
    const mesh=createWorldBox(w,h,d,m);
    mesh.position.set(x,y,z);
    if(name) mesh.name=name;
    parent.add(mesh);
    return mesh;
  }
  function rod(parent,a,b,r,m,sides=6) {
    const start=new THREE.Vector3(...a), direction=new THREE.Vector3(...b).sub(start);
    const obj=new THREE.Mesh(new THREE.CylinderGeometry(r,r,direction.length(),sides),m);
    obj.position.copy(start.addScaledVector(direction,.5));
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
    obj.castShadow=true;obj.receiveShadow=true;parent.add(obj);
    return obj;
  }
  function plate(parent,pts,m,name) {
    const coords=[];
    for(let i=1;i<pts.length-1;i++)coords.push(...pts[0],...pts[i],...pts[i+1]);
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
    geo.computeVertexNormals();
    const obj=new THREE.Mesh(geo,m);
    obj.castShadow=true;obj.receiveShadow=true;
    if(name)obj.name=name;
    parent.add(obj);
    return obj;
  }
  const pad=createGroundPad(C.lotW,.07,C.lotD,mat(slabTexture),2.8);
  pad.userData.keepPad=true;pad.position.y=-.024;root.add(pad);
  const x=C.bodyX,z=C.bodyZ,front=z+C.bodyD/2;
  box(root,C.bodyW,3.16,C.bodyD,x,1.58,z,dark,"Bait shack shell");
  for(let i=0;i<13;i++){
    const y=.16+i*.236;
    box(root,C.bodyW,.218,.052,x,y,front+.022,wood[i%5]);
    box(root,C.bodyW,.218,.052,x,y,z-C.bodyD/2-.02,oxidized[i%4]);
  }
  for(const side of [-1,1]){
    for(let i=0;i<13;i++)box(root,.052,.218,C.bodyD,x+side*(C.bodyW/2+.01),.16+i*.236,z,wood[(i+2)%5]);
    box(root,.139,3.16,.19,x+side*(C.bodyW/2-.065),1.58,front+.078,teal);
    box(root,.139,3.16,.19,x+side*(C.bodyW/2-.065),1.58,z-C.bodyD/2-.078,teal);
  }
  // Low corrugated roof, each narrow panel has the same real tilt.
  const roofD=4.58, roofTilt=-.085;
  for(let i=0;i<30;i++){
    const rib=box(root,.28,.10,roofD,x+(i-14.5)*.285,3.27,z,oxidized[i%4]);
    rib.rotation.x=roofTilt;
    const seam=box(root,.035,.026,roofD,x+(i-14.5)*.285+.12,3.333,z,steel);
    seam.rotation.x=roofTilt;
  }
  box(root,8.61,.13,.12,x,3.527,front+.252,teal);
  for(const px of [-1.93,1.08])box(root,.108,.66,.115,px,3.73,front-.38,dark);
  const brand=createSignPanel("LAST CAST BAIT",5.31,.68,{bgColor:"#244d48",textColor:"#fff1c7",depth:.11});
  brand.position.set(-.43,3.89,front-.32);root.add(brand);

  // Oxidized board-and-batten mount. The broad brass plaque sits directly
  // below the fish and doesn't get lost in the smaller prop signage.
  const mountX=-1.22;
  box(root,5.75,1.61,.093,mountX,2.28,front+.12,teal,"Mounted trophy backboard");
  for(let i=0;i<6;i++)box(root,5.65,.016,.014,mountX,1.61+i*.263,front+.173,oxidized[i%4]);
  for(const mx of [-3.91,1.46])for(const y of [1.61,2.93])box(root,.065,.065,.032,mx,y,front+.191,gold);
  const plaque=createSignPanel("ESTIMATED WEIGHT",4.52,.402,{bgColor:"#61422a",textColor:"#fff2c5",depth:.08});
  plaque.position.set(mountX,1.55,front+.216);root.add(plaque);
  const weight=createSignPanel("1,200 LB*",1.93,.31,{bgColor:"#61422a",textColor:"#fff2c5",depth:.07});
  weight.position.set(mountX,1.20,front+.216);root.add(weight);

  // Oversized molded fish. Lofted and flat-shaded, with a tapered head,
  // concave tail fork and cast ribs that keep the silhouette clear at distance.
  const fish=new THREE.Group();
  fish.name="Oversized painted fiberglass tarpon";
  fish.position.set(-1.37,2.42,front+.29);
  root.add(fish);
  const rings=[
    [-2.50,-.045,.085,.07],[-2.29,-.01,.31,.18],[-1.91,.055,.46,.28],[-1.33,.08,.49,.33],
    [-.66,.08,.43,.32],[.08,.08,.35,.27],[.74,.10,.24,.19],[1.37,.13,.12,.115],[1.72,.145,.09,.075],
  ];
  const colors=["#b5c7a0","#c4cdb2","#8eb1a0","#5a8f8a","#3b6f70","#2e6b6d","#527e76","#9db7a1"].map(c=>new THREE.Color(c));
  const pos=[], tint=[];
  const point=(row,j)=>{
    const a=2*Math.PI*j/8;
    return [row[0],row[1]+Math.sin(a)*row[2],Math.cos(a)*row[3]+.19];
  };
  const tri=(a,b,c,col)=>{pos.push(...a,...b,...c);for(let k=0;k<3;k++)tint.push(col.r,col.g,col.b);};
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<8;j++){
    const a=point(rings[i],j), b=point(rings[i+1],j), c=point(rings[i+1],j+1), d=point(rings[i],j+1);
    const col=colors[[1,2,4,5,5,7,0,1][j]];
    tri(a,b,d,col);tri(b,c,d,col);
  }
  for(const i of [0,rings.length-1])for(let j=0;j<8;j++)
    tri([rings[i][0],rings[i][1],.19],point(rings[i],j),point(rings[i],j+1),colors[2]);
  const bodyGeo=new THREE.BufferGeometry();
  bodyGeo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  bodyGeo.setAttribute("color",new THREE.Float32BufferAttribute(tint,3));
  bodyGeo.computeVertexNormals();
  const body=new THREE.Mesh(bodyGeo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  body.castShadow=true;body.receiveShadow=true;fish.add(body);
  const fin=new THREE.MeshLambertMaterial({color:"#3a766e",side:THREE.DoubleSide});
  const finLite=new THREE.MeshLambertMaterial({color:"#77a194",side:THREE.DoubleSide});
  plate(fish,[[1.55,.05,.21],[1.69,.27,.24],[2.54,.69,.22],[2.18,.22,.29],[1.92,.14,.32],[2.28,-.19,.27],[2.51,-.53,.23],[1.73,-.03,.25]],fin,"Forked tail");
  plate(fish,[[-1.15,.47,.20],[-.55,.78,.19],[.05,.48,.26],[.57,.37,.22]],fin,"Dorsal fin");
  plate(fish,[[-1.25,.10,.458],[-.55,-.37,.441],[-.78,-.03,.532]],finLite,"Pectoral fin");
  plate(fish,[[.17,-.18,.26],[.59,-.34,.24],[.83,-.14,.25]],finLite,"Anal fin");
  for(const [a,b] of [
    [[1.70,.15,.29],[2.41,.55,.24]],[[1.70,.14,.29],[2.36,-.44,.25]],
    [[-1.12,.465,.236],[-.545,.73,.206]],[[-1.20,.075,.479],[-.58,-.31,.445]],
  ])rod(fish,a,b,.018,ivory);
  function eye(r,depth,x,y,z,m){
    const e=new THREE.Mesh(new THREE.CylinderGeometry(r,r,depth,12),m);
    e.rotation.x=Math.PI/2;e.position.set(x,y,z);fish.add(e);
  }
  eye(.114,.033,-1.96,.172,.44,amber);
  eye(.065,.023,-1.97,.176,.465,dark);
  eye(.020,.013,-1.99,.203,.479,ivory);
  rod(fish,[-2.48,-.065,.25],[-2.17,-.114,.358],.023,dark);
  rod(fish,[-2.17,-.114,.358],[-2.045,-.066,.444],.018,dark);
  rod(fish,[-1.66,.22,.457],[-1.55,-.08,.494],.021,teal);
  rod(fish,[-1.55,-.08,.494],[-1.62,-.24,.421],.020,teal);
  for(let j=0;j<10;j++){
    const px=-1.32+j*.27, pz=.52-j*.021, py=.13+j*.003;
    rod(fish,[px-.035,py,pz],[px+.063,py+.051,pz-.012],.014,cream,5);
  }

  // Walk-up bait counter, coolbox and cage stowed against the side.
  box(root,1.48,1.30,.12,2.51,1.55,front+.115,teal);
  box(root,1.29,1.067,.05,2.51,1.56,front+.19,glass);
  for(const px of [1.91,2.51,3.11])box(root,.044,1.04,.052,px,1.56,front+.218,ivory);
  box(root,1.65,.15,.40,2.51,.98,front+.225,wood[1]);
  const open=createSignPanel("LIVE BAIT",1.39,.31,{bgColor:"#653d2e",textColor:"#fff0cc",depth:.064});
  open.position.set(2.51,2.35,front+.16);root.add(open);
  for(const y of [.36,.15])box(root,.85,.11,.65,4.36,y,-1.41,wood[0]);
  for(const dx of [-.37,.37])for(const dz of [-.25,.25])box(root,.08,.76,.08,4.36+dx,.40,-1.41+dz,wood[2]);
  for(let i=-3;i<=3;i++)box(root,.029,.69,.03,4.36+i*.105,.43,-1.13,steel);
  const drum=new THREE.Mesh(new THREE.CylinderGeometry(.243,.254,.66,9),rust);
  drum.position.set(-4.56,.345,1.39);drum.castShadow=true;root.add(drum);
  for(const h of [.15,.50]){
    const band=new THREE.Mesh(new THREE.CylinderGeometry(.259,.259,.055,9),steel);
    band.position.set(-4.56,h,1.39);root.add(band);
  }
  return root;
}
