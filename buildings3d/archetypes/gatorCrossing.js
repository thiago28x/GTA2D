import * as THREE from "three";
import { GATOR_CROSSING } from "../../shared/gator-crossing.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const matte = color => new THREE.MeshLambertMaterial({ color, flatShading: true });

/** One little trail tells the story; this is street scenery, not a new shop. */
export function buildGatorCrossing() {
  const { width, depth, shopW, shopD, shopX, shopZ, signX, signZ } = GATOR_CROSSING;
  const root = new THREE.Group();
  root.userData.supportSize = [width, depth, 0, 0];
  root.userData.fitFoundation = true;
  const pad = createGroundPad(width,.075,depth,matte("#a6ab9d"),.8);
  pad.name = "Flat roadside vignette";
  pad.position.y = -.023;
  pad.userData.keepPad = true;
  root.add(pad);
  const gray = matte("#bfc0ad"), curb = matte("#adafa0"), joint = matte("#a7a79a"),
    cream = matte("#dfd8b8"), coral = matte("#d78867"), sea = matte("#41948b"),
    teal = matte("#356b67"), inky = matte("#203c3c"), glass = matte("#2f575a"),
    flash = matte("#80b3a8"), silver = matte("#c4c9b8"), rubber = matte("#373e39"),
    mud = matte("#72654b"), darkMud = matte("#665941"), post = matte("#687272"),
    grime = matte("#a28d6e"), warning = new THREE.MeshBasicMaterial({color:"#f4bf39",toneMapped:false}),
    border = matte("#252b23");
  const add = (g,m,x,y,z,name) => {
    const o = new THREE.Mesh(g,m);
    o.position.set(x,y,z);
    o.name = name || "";
    o.castShadow = o.receiveShadow = true;
    root.add(o);
    return o;
  };
  const box = (w,h,d,x,y,z,m,n) => {
    const o = createWorldBox(w,h,d,m);
    o.position.set(x,y,z); o.name = n || "";
    root.add(o);
    return o;
  };
  const disk = (r,h,x,y,z,m,n) => {
    const o = add(new THREE.CylinderGeometry(r,r,h,10),m,x,y,z,n);
    o.rotation.x = Math.PI / 2;
    return o;
  };
  const sign = (word,w,h,x,y,z,bg,ink,name) => {
    const panel = createSignPanel(word,w,h,{bgColor:bg,textColor:ink,depth:.052});
    panel.position.set(x,y,z);
    panel.name = name || word;
    root.add(panel);
  };
  // Level pavement with slab joints and one colored street-edge strip.
  box(width-.22,.019,4.93,0,.029,1.44,gray,"Walkable concrete sidewalk").castShadow=false;
  for (const x of [-3.42,-1.71,0,1.71,3.42])
    box(.036,.002,4.92,x,.041,1.44,joint).castShadow=false;
  for (const z of [.10,2.31])
    box(width-.23,.002,.039,0,.042,z,joint).castShadow=false;
  box(width-.65,.018,.22,0,.03,3.82,curb).castShadow=false;

  const f = shopZ + shopD / 2, door = shopX + .48;
  box(shopW,2.87,shopD,shopX,1.445,shopZ,cream,"Bubble Bay laundromat shell");
  box(shopW+.24,.22,shopD+.29,shopX,2.96,shopZ,teal,"Weathered flat roof coping");
  box(shopW-.08,.19,.11,shopX,.14,f+.043,teal);
  box(shopW-.13,.50,.055,shopX,2.55,f+.05,sea);
  box(shopW-.16,.057,.065,shopX,2.27,f+.071,coral);
  for (const x of [shopX-shopW/2+.12,shopX+shopW/2-.12])
    box(.19,2.25,.095,x,1.21,f+.056,teal);
  sign("BUBBLE BAY",3.41,.39,shopX+.18,2.70,f+.105,"#204744","#f8ecd2","Main laundromat sign");
  sign("LAUNDROMAT",2.72,.28,shopX+.19,2.34,f+.105,"#397973","#fff0cd");
  for(const [x,y,r] of [[shopX-2.18,2.65,.19],[shopX-1.91,2.77,.105],[shopX-2.41,2.77,.087]])
    disk(r,.055,x,y,f+.133,silver,"Soap bubble badge");
  box(1.28,1.99,.055,door,1.032,f+.092,inky,"Laundry door frame");
  box(1.09,1.76,.031,door,1.064,f+.126,sea);
  box(.91,1.29,.026,door,1.273,f+.149,glass,"Laundry entrance door");
  box(.91,.023,.012,door,1.39,f+.168,flash);
  box(.028,.17,.049,door+.39,.90,f+.189,silver);
  sign("OPEN",.45,.15,door,.88,f+.179,"#264e48","#fbdd96");
  box(1.36,.024,.22,door,.043,f+.22,silver,"Flush laundry threshold");

  const awning = box(3.37,.078,.66,shopX+.17,2.194,f+.32,sea);
  awning.rotation.x = .088;
  for(let i=0;i<9;i++) {
    const stripe = box(.18,.009,.61,shopX-1.29+i*.365,2.231,f+.32,i%2?coral:cream);
    stripe.rotation.x=.088;
  }
  box(3.36,.15,.05,shopX+.17,2.119,f+.65,teal);

  // Faux laundromat display: front-load drum shapes visible in the window.
  for (const [x,w] of [[shopX-1.32,1.93],[shopX+1.94,1.44]]) {
    box(w,1.43,.067,x,1.24,f+.058,inky,"Laundromat shop window");
    box(w-.12,1.30,.022,x,1.24,f+.103,glass);
    box(w,.037,.04,x,.56,f+.123,teal);
    box(.045,1.28,.029,x,1.24,f+.131,teal);
    for (const [j,dx] of [-.35,.35].entries()) {
      box(.52,.60,.035,x+dx,.927,f+.129,j?silver:cream,"Window washer display");
      disk(.173,.025,x+dx,.956,f+.154,rubber);
      disk(.132,.018,x+dx,.956,f+.170,flash);
      box(.075,.036,.02,x+dx+.16,1.161,f+.158,coral);
    }
  }
  // Small rooftop vent and pale blue utility conduit break up the plain box.
  box(.56,.18,.63,shopX+1.8,3.16,shopZ,post);
  box(.76,.07,.79,shopX+1.8,3.278,shopZ,silver);
  box(.066,1.94,.067,shopX-2.72,1.34,f+.13,post);
  box(.09,.33,.19,shopX-2.72,.45,f+.18,post);

  // Yellow warning diamond including an original cut-out gator silhouette.
  box(.33,.12,.33,signX,.10,signZ,curb,"Solid sign footing");
  box(.093,2.11,.077,signX,1.12,signZ,post,"Sign pole");
  const darkPlate = box(1.16,1.16,.072,signX,2.19,signZ+.05,border,"Gator crossing road sign");
  const face = box(1.07,1.07,.034,signX,2.19,signZ+.10,warning);
  darkPlate.rotation.z=face.rotation.z=Math.PI/4;
  const shape = new THREE.Shape();
  const gator=[[-.54,.05],[-.42,.14],[-.21,.10],[-.12,.18],[.14,.16],[.21,.25],[.30,.12],[.57,.08],
    [.61,.025],[.42,-.023],[.57,-.055],[.56,-.105],[.31,-.13],[.19,-.095],[.15,-.20],[.054,-.19],
    [.055,-.095],[-.17,-.072],[-.20,-.155],[-.31,-.16],[-.26,-.073],[-.41,.025],[-.54,.014]];
  gator.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  add(new THREE.ShapeGeometry(shape),new THREE.MeshBasicMaterial({color:"#282820",toneMapped:false}),signX,2.19,signZ+.129,"Original gator silhouette").castShadow=false;
  box(.048,.042,.013,signX+.31,2.289,signZ+.149,warning);
  sign("GATOR XING",1.50,.35,signX,1.235,signZ+.073,"#edbb38","#202922","GATOR XING supplemental sign");
  box(.027,.026,.02,signX,2.773,signZ+.129,post);
  box(.027,.026,.02,signX,1.608,signZ+.129,post);

  // Individual tapered, low-profile toes preserve the small gator footprint
  // silhouette. Uneven alternating stride curves from grass verge to door.
  const toe = new THREE.Shape();
  const outline=[[-.025,-.035],[.025,-.035],[.036,.016],[.021,.085],[0,.117],[-.019,.091],[-.033,.027]];
  outline.forEach(([x,y],i)=>i?toe.lineTo(x,y):toe.moveTo(x,y));toe.closePath();
  const toeGeo = new THREE.ShapeGeometry(toe);
  const soleGeo=new THREE.CircleGeometry(1,8);
  const track=[[-4.62,2.99],[-4.02,2.74],[-3.4,2.51],[-2.75,2.19],[-2.09,1.85],[-1.45,1.38],[-.85,.94],
    [-.25,.48],[.24,.05],[.70,-.35],[1.02,-.68],[door,-.98]];
  const flat=(g,m,x,z,w,d,a,n,y=.049)=>{
    const o = add(g,m,x,y,z,n);
    o.castShadow=false;
    o.rotation.set(-Math.PI/2,0,a);
    o.scale.set(w,d,1);
    return o;
  };
  for(let i=0;i<track.length;i++) {
    const [x,z]=track[i];
    const [nx,nz]=track[Math.min(i+1,track.length-1)];
    const [px,pz]=track[Math.max(0,i-1)];
    const angle=Math.atan2(nx-px,-(nz-pz)), s=i%2===0?-.18:.18;
    const c=Math.cos(angle), d=Math.sin(angle);
    const at=(x1,y1)=>[x+x1*c+y1*d,z+x1*d-y1*c];
    const [sx,sz]=at(s,0);
    const ink=i%4===0?darkMud:mud;
    flat(soleGeo,ink,sx,sz,.105,.120,-angle,"Gator footprint");
    for(let j=0;j<4;j++) {
      const dx=-.115+j*.076;const [fx,fz]=at(s+dx,.080-Math.abs(dx)*.22);
      flat(toeGeo,ink,fx,fz,1,1,-angle-(j-1.5)*.235,"Tapered toe",.050);
    }
  }
  // A little muddy tail-drag mark on the curb sells the odd animal stride.
  flat(soleGeo,grime,-4.77,3.32,.057,.16,.74,"Mud by the kerb");
  return root;
}
