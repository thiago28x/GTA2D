import * as THREE from "three";
import { HUMAN_TOAST as cfg } from "../../shared/human-toast.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** Compact Miami storefront with geometry-only neon logos that read without bloom. */
export function buildHumanToast(recipe, textures) {
  const root=new THREE.Group();
  root.name="The Human Toast";
  const {lotW,lotD,bodyW,bodyD,bodyZ,planters}=cfg;
  const front=bodyZ+bodyD/2;
  root.userData.supportSize=[bodyW,bodyD,0,bodyZ];
  root.userData.fitFoundation=true;
  const seed=recipe.seed || 6119;
  const maps=[
    createConcreteTexture("#776195",seed),
    createConcreteTexture("#a88db1",seed+1),
    createConcreteTexture("#c39acb",seed+2),
  ];
  textures.push(...maps);
  const [wall,deck,rose]=maps.map(map=>createPixelMaterial(map));
  const pixel=color=>createPixelMaterial(color);
  const dark=pixel("#302042"), plum=pixel("#583063"), gutter=pixel("#614c77");
  const lavender=pixel("#d2b3df"), blush=pixel("#ed9ac6"), cobalt=pixel("#456887");
  const glass=pixel("#3f5475"), mirror=pixel("#6f83a0"), ink=pixel("#382747");
  const green=pixel("#388875"), greenLight=pixel("#6abd9a"), sand=pixel("#505042");
  const apricot=pixel("#eead73"), dusk=pixel("#795263"), champagne=pixel("#dad4bf");
  const glow=(color)=>new THREE.MeshBasicMaterial({color,toneMapped:false});
  const pink=glow("#ff73bd"), hotPink=glow("#ffbae8"), yellow=glow("#ffcf68");
  const orangeGlow=glow("#ff9c59"), teal=glow("#73edf1"), sunGold=glow("#ffbd60");
  const cocoa=glow("#58365c"), peach=glow("#ffc78f");
  const darkNeon=glow("#492b57");
  const up=new THREE.Vector3(0,1,0);
  function add(geometry,mat,x,y,z,name) {
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.position.set(x,y,z);
    if(name) mesh.name=name;
    mesh.castShadow=!mat.isMeshBasicMaterial;
    mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  function box(w,h,d,x,y,z,mat,name) {
    const mesh=createWorldBox(w,h,d,mat);
    mesh.position.set(x,y,z);
    if(name) mesh.name=name;
    root.add(mesh);
    return mesh;
  }
  function sign(label,w,h,x,y,z,bg,fg="#fff1dc") {
    const mesh=createSignPanel(label,w,h,{bgColor:bg,textColor:fg,depth:.07});
    mesh.position.set(x,y,z); root.add(mesh);
    return mesh;
  }
  function neonLine(points,z,mat,thickness=.034) {
    for(let i=1;i<points.length;i++) {
      const [x1,y1]=points[i-1], [x2,y2]=points[i];
      const dir=new THREE.Vector3(x2-x1,y2-y1,0);
      const len=dir.length();
      const beam=add(new THREE.CylinderGeometry(thickness,thickness,len+.022,5),mat,(x1+x2)/2,(y1+y2)/2,z);
      beam.quaternion.setFromUnitVectors(up,dir.normalize());
    }
  }
  function disk(radius,depth,x,y,z,material,n=14) {
    const m=add(new THREE.CylinderGeometry(radius,radius,depth,n),material,x,y,z);
    m.rotation.x=Math.PI/2;
    return m;
  }

  const pad=createGroundPad(lotW,.072,lotD,deck,2.0);
  pad.position.y=-.02; pad.name="Flush Human Toast plaza";
  pad.userData.keepPad=true; root.add(pad);
  // Broad low slab, stepped Deco fascia and pink roof eyebrow.
  box(bodyW,3.24,bodyD,0,1.62,bodyZ,wall,"Solid salon");
  box(bodyW+.16,.33,bodyD+.14,0,3.24,bodyZ,plum);
  box(bodyW+.27,.10,bodyD+.23,0,3.43,bodyZ,lavender);
  box(bodyW+.08,.17,.09,0,.15,front+.023,plum);
  box(bodyW+.24,.15,.67,0,2.48,front+.245,blush,"Cantilevered pink marquee eyebrow");
  box(bodyW+.10,.07,.68,0,2.369,front+.247,plum);
  box(8.99,.034,.04,0,2.342,front+.558,hotPink);
  for(const x of [-5.55,5.55]) {
    box(.23,2.32,.16,x,1.19,front+.065,rose);
    box(.15,2.04,.04,x,1.16,front+.171,lavender);
  }

  // Display bays keep the entrance centered and unobstructed.
  for(const x of [-3.04,3.04]) {
    box(3.46,1.79,.14,x,1.29,front+.065,dark);
    box(3.27,1.61,.048,x,1.285,front+.155,glass);
    box(.05,1.60,.058,x,1.287,front+.186,cobalt);
    box(3.27,.052,.061,x,1.17,front+.190,cobalt);
    for(const offset of [-.72,.81]) {
      box(.064,.61,.014,x+offset,1.78,front+.198,mirror).rotation.z=-.45;
      box(.045,.32,.013,x+offset+.15,1.86,front+.201,mirror).rotation.z=-.45;
    }
    box(3.71,.10,.22,x,.42,front+.17,lavender);
  }
  box(1.88,2.08,.17,0,1.08,front+.071,ink);
  for(const x of [-.423,.423]) {
    box(.754,1.81,.068,x,1.102,front+.174,glass);
    box(.055,.47,.048,x*.48,1.22,front+.237,champagne);
    box(.683,.056,.039,x,.29,front+.213,lavender);
  }
  box(1.86,.10,.19,0,.068,front+.165,plum);
  sign("TAN LOUNGE",1.78,.25,0,2.199,front+.195,"#42284f","#ffe6c9");
  sign("OPEN LATE",1.13,.23,3.04,1.66,front+.211,"#3c2850","#fff0b3");
  for(const [x,z] of planters) {
    box(1.13,.29,.69,x,.146,z,rose,"Concrete planter");
    box(.98,.038,.56,x,.31,z,sand);
    for(let i=0;i<3;i++) {
      const px=x+(i-1)*.28;
      const base=.32;
      for(let k=-1;k<=1;k++) {
        const leaf=add(new THREE.ConeGeometry(.097,.48+ .08*i,4),k===0?greenLight:green,px+k*.08,base+.18,z+.04*(i%2));
        leaf.rotation.z=-k*.58;
      }
    }
  }
  box(2.45,.02,4.56,0,.032,3.045,rose);
  for(let i=0;i<6;i++) box(.025,.006,4.54,-1.08+i*.43,.045,3.045,blush);
  for(const x of [-4.83,-2.18,2.18,4.83]) box(.047,.008,3.9,x,.033,5.02,champagne);

  // Original dark silhouettes unify the two raised neon emblems and the wordmark.
  box(9.4,.92,.45,0,3.02,front+.24,dark,"Purple sign fascia");
  sign("THE HUMAN TOAST",6.97,.78,0,3.016,front+.509,"#352442","#ffe4b6");
  box(7.22,.046,.054,0,3.433,front+.531,teal);
  box(7.22,.044,.054,0,2.602,front+.531,pink);
  box(.16,.34,.31,-4.71,3.46,front+.20,plum);
  box(.16,.36,.31,4.74,3.46,front+.20,plum);

  // Rounded toaster outline with separate little pink feet, handle, toast, and heat rays.
  const tx=-4.29, ty=3.87, zz=front+.63;
  const T=pts=>pts.map(([x,y])=>[tx+x,ty+y]);
  box(1.73,.79,.15,tx,ty,zz-.10,darkNeon,"Neon toaster cabinet");
  const outline=T([[-.82,-.37],[-.91,-.25],[-.91,.18],[-.76,.34],[.66,.34],[.86,.22],[.9,-.25],[.79,-.37],[-.82,-.37]]);
  neonLine(outline,zz,pink,.043);
  neonLine(T([[-.68,.21],[.63,.21]]),zz,hotPink,.023);
  neonLine(T([[.71,-.03],[.94,-.03],[1.04,.02]]),zz,teal,.043);
  neonLine(T([[-.51,-.37],[-.51,-.49],[-.75,-.49]]),zz,teal,.035);
  neonLine(T([[.63,-.37],[.63,-.49],[.42,-.49]]),zz,teal,.035);
  for(const [dx,dy] of [[-.37,.58],[.29,.51]]) {
    box(.55,.40,.087,tx+dx,ty+dy,zz-.054,cocoa,"Raised toast slice");
    neonLine(T([[dx-.27,dy-.24],[dx-.27,dy+.097],[dx-.17,dy+.21],[dx+.14,dy+.21],[dx+.27,dy+.14],[dx+.27,dy-.22]]),zz,yellow,.034);
    neonLine(T([[dx-.16,dy+.017],[dx+.15,dy+.017]]),zz,orangeGlow,.022);
  }
  neonLine(T([[-.69,.86],[-.75,1.0],[-.68,1.12]]),zz,pink,.029);
  neonLine(T([[-.01,.90],[.04,1.019],[.00,1.17]]),zz,pink,.029);

  // The golden sun's goggles, nose and grin are physical foreground shapes.
  const cx=4.42, cy=3.96;
  disk(.73,.17,cx,cy,zz-.076,cocoa,16);
  disk(.64,.067,cx,cy,zz+.026,sunGold,16);
  for(let i=0;i<10;i++) {
    const a=(i+.5)*Math.PI/5;
    neonLine([[cx+.73*Math.cos(a),cy+.73*Math.sin(a)],[cx+.98*Math.cos(a),cy+.98*Math.sin(a)]],zz+.017,yellow,.044);
  }
  for(const x of [cx-.275,cx+.275]) {
    const lens=box(.39,.245,.064,x,cy+.07,zz+.09,dusk,"Tanning goggles");
    lens.rotation.z=x<cx?-.075:.075;
    const rim=box(.442,.29,.032,x,cy+.069,zz+.058,cocoa);
    rim.rotation.z=lens.rotation.z;
    neonLine([[x-.11,cy+.14],[x+.055,cy+.14]],zz+.128,teal,.028);
  }
  neonLine([[cx-.086,cy+.097],[cx+.086,cy+.097]],zz+.104,cocoa,.038);
  neonLine([[cx-.25,cy-.21],[cx-.12,cy-.305],[cx+.11,cy-.34],[cx+.26,cy-.21]],zz+.11,cocoa,.040);
  disk(.069,.019,cx-.38,cy-.135,zz+.069,peach,6);
  disk(.069,.019,cx+.38,cy-.135,zz+.069,peach,6);

  // Service wall texture and rooftop vent banks keep the side view from going flat.
  for(const s of [-1,1]) {
    box(.085,1.02,2.64,s*bodyW/2,1.67,bodyZ-.42,plum);
    for(const z of [bodyZ-1.22,bodyZ-.43,bodyZ+.36]) {
      box(.088,.80,.68,s*(bodyW/2+.042),1.67,z,glass);
    }
  }
  for(const x of [-3.31,3.34]) {
    box(1.32,.30,1.02,x,3.70,bodyZ-.79,gutter);
    for(let i=-2;i<=2;i++) box(.079,.023,.64,x+i*.201,3.861,bodyZ-.79,ink);
  }
  return root;
}
