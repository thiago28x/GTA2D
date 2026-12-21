import * as THREE from "three";
import { FISHING_CAMP_PROPS } from "../shared/fishing-camp-props.js";

const UP = new THREE.Vector3(0,1,0);
const wood = ["#926e4e","#806448","#ad8560","#997759"];
const cedar = "#a88964", dark = "#55483b", timber = "#574937", teak = "#775943";
const green = "#4b736e", faded = "#6c9385", iron = "#494e4b", tan = "#c4a877";
const amber = new THREE.MeshLambertMaterial({color:"#ffc870",emissive:"#ff9f42",emissiveIntensity:.55});
const painted = new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});

// Bake small details into a single colored mesh instead of one draw per board or rope.
function pieces() {
  const xyz = [], rgb = [], v = new THREE.Vector3(), tint = new THREE.Color();
  function add(g,color,x=0,y=0,z=0,rot=null) {
    const data = g.index ? g.toNonIndexed() : g;
    const p = data.attributes.position;
    tint.set(color);
    for (let i=0;i<p.count;i++) {
      v.fromBufferAttribute(p,i);
      if (rot) v.applyQuaternion(rot);
      xyz.push(v.x+x,v.y+y,v.z+z);
      rgb.push(tint.r,tint.g,tint.b);
    }
    data.dispose();
    if (g !== data) g.dispose();
  }
  const box = (w,h,d,co,x=0,y=0,z=0) => add(new THREE.BoxGeometry(w,h,d),co,x,y,z);
  const pole = (a,b,w,co,round=false) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const d = end.clone().sub(start), len=d.length();
    const rot = new THREE.Quaternion().setFromUnitVectors(UP,d.divideScalar(len));
    const center=start.add(end).multiplyScalar(.5);
    const g=round?new THREE.CylinderGeometry(w/2,w/2,len,6):new THREE.BoxGeometry(w,len,w);
    add(g,co,center.x,center.y,center.z,rot);
  };
  const cyl = (r,h,co,x,y,z,segments=8) => add(new THREE.CylinderGeometry(r,r,h,segments),co,x,y,z);
  function finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();
    const m=new THREE.Mesh(g,painted);
    m.castShadow=m.receiveShadow=true;
    const root=new THREE.Group();root.add(m);
    return root;
  }
  return {add,box,pole,cyl,finish};
}

function shack() {
  const p=pieces(), {box,pole}=p;
  for(const x of [-1.37,1.37]) for(const z of [-1.29,.62,1.45]) box(.18,.42,.18,timber,x,.21,z);
  box(3.38,.16,3.07,dark,0,.34,.10);
  for(let i=0;i<13;i++) box(.251,.065,3.07,wood[i%4],(i-6)*.258,.449,.10);
  const front=.85, back=-1.51, w=3.30, wallH=1.94, bottom=.48;
  box(w,wallH,2.34,timber,0,bottom+wallH/2,-.33);
  // Four overlapping rows of weathered siding, cut around the door and shutters.
  for (let i=0;i<8;i++) {
    const y=bottom+.126+i*.242, co=wood[i%wood.length];
    for (const side of [-1,1]) box(.05,.232,2.38,wood[(i+(side<0?0:1))%4],side*1.649,y,-.33);
    box(w,.232,.051,co,0,y,back);
    box(w,.232,.051,wood[(i+2)%4],0,y,front);
  }
  for(const x of [-1.609,1.609]) for(const z of [back,front]) box(.104,1.98,.10,timber,x,1.465,z);
  // Faded sea-green plank door, skewed diagonal brace and worn brass latch.
  box(.90,1.71,.079,dark,-.69,1.335,.894);
  for(let i=0;i<5;i++) box(.153,1.59,.035,i%3===1?faded:green,-1.002+i*.156,1.32,.948);
  box(.85,.092,.046,green,-.69,2.174,.963);
  for(const y of [.67,1.97]) box(.76,.087,.039,faded,-.69,y,.986);
  pole([-1.03,.70,1.001],[-.37,1.943,1.001],.067,"#43655f");
  box(.06,.045,.054,"#bb9b56",-.422,1.29,1.015);
  // Dark inset pane and one tilted storm shutter.
  box(.85,.68,.066,teak,.64,1.78,.895);
  box(.67,.50,.034,"#24373a",.64,1.78,.946);
  box(.58,.18,.016,"#355952",.64,1.84,.969);
  box(.035,.52,.032,cedar,.64,1.78,.978);
  box(.72,.05,.037,cedar,.64,1.81,.978);
  box(.96,.092,.154,cedar,.64,1.435,.931);
  const shutter=new THREE.Quaternion().setFromAxisAngle(UP,-.31);
  p.add(new THREE.BoxGeometry(.30,.66,.046),"#48716a",1.22,1.79,.995,shutter);
  for(const y of [1.59,1.99]) box(.054,.052,.089,iron,1.07,y,.971);
  // A little high rear vent and low sea-green skirting.
  for(let i=0;i<4;i++) box(.56,.02,.034,dark,.55,1.86+i*.07,-1.562);
  box(3.295,.13,.061,teak,0,.54,front+.027);
  for(const side of [-1,1]) box(.065,.13,2.385,teak,1.65*side,.54,-.33);
  // Three raw steps and two poles framing the landing.
  for(let i=0;i<3;i++) box(1.02,.118,.23,wood[(i+2)%4],-.69,.058+i*.119,1.81-i*.155);
  for(const x of [-1.49,1.44]) box(.105,2.02,.105,teak,x,1.46,1.46);
  pole([-1.49,1.98,1.46],[-1.49,2.35,1.10],.068,cedar);
  pole([1.44,1.98,1.46],[1.44,2.35,1.10],.068,cedar);
  // Asymmetric tin roof: a long front shed slope shelters the steps.
  const ridge={y:2.95,z:-.41}, ends=[{y:2.37,z:1.72},{y:2.43,z:-1.7}];
  const roof = (cx,width,a,b,co) => {
    const slope=b.y-a.y, run=b.z-a.z, len=Math.hypot(slope,run);
    const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-Math.atan2(slope,Math.abs(run))*Math.sign(run));
    p.add(new THREE.BoxGeometry(width,.043,len),co,cx,(a.y+b.y)/2,(a.z+b.z)/2,q);
  };
  const colors=["#798080","#91928a","#626f71","#7c8581","#a08369","#5d6d71","#818d8b","#8f9188","#846b5a","#707c7d","#9a9684","#6a7877"];
  for(let i=0;i<12;i++) {
    const x=(i-5.5)*.319;
    for(const [end,j] of ends.map((point,j)=>[point,j])) {
      roof(x,.323,ridge,end,j?colors[(i+3)%12]:colors[i]);
      pole([x-.154,ridge.y+.03,ridge.z],[x-.154,end.y+.03,end.z],.025,j?"#97a19b":"#9a9b8c");
    }
  }
  function patch(x,w,a,b,co) {
    const e=ends[0];
    const at=t=>({y:ridge.y+(e.y-ridge.y)*t+.043,z:ridge.z+(e.z-ridge.z)*t});
    roof(x,w,at(a),at(b),co);
  }
  patch(.92,.94,.36,.72,"#a35f40");
  patch(-1.23,.63,.64,.92,"#b18a69");
  pole([-1.95,2.98,-.41],[1.95,2.98,-.41],.073,"#6c7d79");
  pole([-1.94,2.354,1.718],[1.94,2.354,1.718],.084,teak);
  for (const x of [-1.662,1.662]) {
    const tri=new THREE.BufferGeometry();
    const verts=[x,2.405,back,x,2.405,front,x,2.906,-.41];
    tri.setAttribute("position",new THREE.Float32BufferAttribute(x<0?verts:[...verts.slice(0,3),...verts.slice(6,9),...verts.slice(3,6)],3));
    p.add(tri,cedar);
    pole([x,2.44,back],[x,2.921,-.41],.058,teak);
    pole([x,2.921,-.41],[x,2.44,front],.058,teak);
  }
  // Porch lantern, enamel thermos, and a low bench.
  box(.055,.21,.055,iron,-.10,1.94,.91);
  box(.053,.051,.157,iron,-.10,1.969,.997);
  box(.16,.062,.16,iron,-.10,1.947,1.055);
  box(.133,.045,.127,iron,-.10,1.808,1.055);
  for(const x of [.54,1.19]) box(.09,.31,.33,teak,x,.626,1.185);
  box(.88,.077,.36,cedar,.86,.825,1.185);
  p.cyl(.063,.18,"#a44432",1.10,.950,1.195);
  p.cyl(.064,.036,"#ded4af",1.10,1.051,1.195);
  const root=p.finish();
  const glow=new THREE.Mesh(new THREE.BoxGeometry(.112,.119,.111),amber);
  glow.position.set(-.10,1.876,1.055);root.add(glow);
  return root;
}

function trap(p, x,y,z, w,d) {
  const {box,pole}=p, h=.34, top=y+h;
  for (const a of [-1,1]) for (const b of [-1,1]) box(.058,h,.058,cedar,x+a*(w/2-.025),y+h/2,z+b*(d/2-.025));
  for(const yEdge of [y+.029,top-.029]) {
    for(const a of [-1,1]) box(w,.056,.062,dark,x,yEdge,z+a*(d/2-.031));
    for(const a of [-1,1]) box(.056,.056,d,cedar,x+a*(w/2-.028),yEdge,z);
  }
  for(let i=1;i<=5;i++) {
    const a=x-w/2+i*w/6;
    for(const side of [-1,1]) pole([a,y+.06,z+side*(d/2-.018)],[a,top-.052,z+side*(d/2-.018)],.018,"#6d7251");
    box(.023,.025,d-.10,"#838261",a,top-.033,z);
  }
  for(let i=1;i<=3;i++) {
    const q=z-d/2+i*d/4;
    for(const side of [-1,1]) pole([x+side*(w/2-.015),y+.06,q],[x+side*(w/2-.015),top-.052,q],.018,"#6d7251");
    box(w-.12,.020,.024,"#838261",x,top-.031,q);
  }
  for(const side of [-1,1]) box(w-.095,.022,.02,"#838261",x,y+.173,z+side*(d/2-.017));
}

function traps() {
  const p=pieces();
  trap(p,-.29,0,0,1.12,.80);
  trap(p,-.38,.34,-.065,.91,.66);
  // Foam buoy on a scratchy little rope coil.
  const x=.70,z=.10;
  p.cyl(.173,.088,"#e9dfbc",x,.105,z);
  p.add(new THREE.CylinderGeometry(.128,.173,.082,8),"#ee813c",x,.19,z);
  p.cyl(.048,.055,"#514b37",x,.256,z);
  p.add(new THREE.TorusGeometry(.201,.021,5,12).rotateX(Math.PI/2),tan,x,.043,z);
  p.add(new THREE.TorusGeometry(.139,.021,5,12).rotateX(Math.PI/2),tan,x,.044,z);
  return p.finish();
}

function rack() {
  const p=pieces(), {box,pole}=p;
  for(const x of [-.91,.91]) {
    box(.122,1.49,.106,teak,x,.745,0);
    box(.34,.101,.63,dark,x,.05,0);
    pole([x,.14,.25],[x,.48,.008],.061,cedar);
  }
  box(1.92,.10,.098,cedar,0,1.41,0);
  box(1.77,.078,.071,teak,0,.40,0);
  // A triangular dip net, two crossed rods, and colorful floats along the rail.
  const frame=[[-.78,1.30,.064],[.09,1.21,.064],[-.37,.55,.064]];
  for(let i=0;i<3;i++) pole(frame[i],frame[(i+1)%3],.037,"#aeb399",true);
  const [a,b,c]=frame;
  const mix=(v,w,t)=>v.map((n,i)=>n+(w[i]-n)*t);
  for(let i=1;i<5;i++) {
    const t=i/5;
    pole(mix(a,c,t),mix(b,c,t),.016,"#9e9270",true);
    pole(mix(a,b,t),mix(a,c,t),.014,"#9e9270",true);
    pole(mix(b,a,t),mix(b,c,t),.014,"#9e9270",true);
  }
  pole(c,[-.06,.12,.217],.042,cedar,true);
  for(const [x,tip,ry] of [[.43,.83,1.72],[.68,.37,1.62]]) {
    const a=[x,.17,.17], b=[tip,ry,.052];
    pole(a,b,.026,"#3f544a",true);
    pole(a,mix(a,b,.23),.060,teak,true);
    p.cyl(.069,.10,iron,x+.02,.54,.21);
    pole(b,[tip-.025,1.05,.227],.009,"#a6a68c",true);
    p.add(new THREE.OctahedronGeometry(.05),"#d55335",tip-.025,1.05,.227);
  }
  return p.finish();
}

function skids() {
  const p=pieces();
  for(const x of [-.49,.49]) p.pole([x,.056,-1.62],[x,.18,1.60],.118,dark);
  for(let i=0;i<6;i++) {
    const z=-1.40+i*.55, y=.095+(z+1.4)*.039;
    p.box(1.28,.089,.127,wood[i%4],0,y-.026,z);
    p.pole([-.44,y+.04,z],[.44,y+.04,z],.14,"#4d514a",true);
    for(const x of [-.49,.49]) p.box(.070,.106,.090,"#8d8370",x,y+.003,z);
  }
  // Tiny mooring cleat near the landward edge.
  p.box(.25,.075,.12,"#6b6f63",.42,.216,1.40);
  p.box(.29,.032,.05,"#858477",.42,.272,1.40);
  return p.finish();
}

const builders = [shack, traps, rack, skids];
export const FISHING_CAMP_MESHES = FISHING_CAMP_PROPS.map((prop,i) => ({
  ...prop, make: builders[i],
}));
