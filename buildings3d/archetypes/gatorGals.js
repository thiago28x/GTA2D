import * as THREE from "three";
import { GATOR_GALS, gatorGalsLayout, gatorGalsLanePath } from "../../shared/gator-gals.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createDrivewayTexture, createPixelMaterial } from "../textures.js";
import { createBulbMaterial, createFrontDoor } from "../props.js";
import { createSignLettering, createSignPanel } from "../world-sign.js";

const flat=color=>new THREE.MeshBasicMaterial({color,toneMapped:false});
function shape(points,holes=[]) {
  const s=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  for(const pts of holes)s.holes.push(new THREE.Path(pts.map(([x,y])=>new THREE.Vector2(x,y))));
  return s;
}
function barArt(parent,points,color,z,depth=.041) {
  const m=new THREE.Mesh(new THREE.ExtrudeGeometry(shape(points),{depth,bevelEnabled:false}),flat(color));
  m.position.z=z;
  parent.add(m);
  return m;
}
const oval=(x,y,w,h)=>Array.from({length:18},(_,i)=>{
  const a=i*Math.PI/9;
  return [x+Math.cos(a)*w,y+Math.sin(a)*h];
});

// Back-to-front molded panel art. The squint, visor and headset mic
// are cutouts in solid color, so the character stays readable at editor scale.
function gatorMascot() {
  const mascot=new THREE.Group(), ink="#11312b", green="#4eac63", cheek="#9bd575";
  const white="#fff4ce", blush="#ee7764", coral="#dc5049", gold="#f3ae57";
  const add=(p,c,z)=>barArt(mascot,p,c,z);
  add([[-1.68,-.88],[-1.64,-.25],[-1.45,.06],[-1.58,.27],[-1.75,.18],[-1.89,.43],[-1.60,.60],[-1.46,.96],[-1.17,1.30],[-.71,1.38],[-.49,1.18],[-.23,1.27],[.13,1.11],[.26,.85],[.82,.80],[1.02,.57],[.98,.28],[.79,.06],[.41,-.07],[.07,-.19],[.03,-.75],[-.19,-.99]],ink,0);
  add([[-1.46,-.82],[-1.42,-.30],[-1.19,.01],[-1.42,.47],[-1.32,.91],[-1.10,1.13],[-.74,1.19],[-.44,.96],[-.18,1.09],[.04,.97],[.14,.74],[.79,.65],[.88,.52],[.83,.34],[.62,.20],[.16,.13],[-.10,.0],[-.12,-.68],[-.29,-.82]],green,.043);
  add([[-1.38,-.81],[-1.26,-.24],[-1.00,-.24],[-.66,-.49],[-.52,-.75],[-.31,-.82]],coral,.086);
  add([[-1.26,-.73],[-1.17,-.40],[-1.06,-.40],[-.91,-.75]],white,.129);
  add(oval(-.53,-.62,.18,.14),gold,.129);
  add([[.12,-.43],[.24,-.16],[.51,-.08],[.79,.21],[1.03,.24],[1.11,.39],[1.45,.47],[1.63,.33],[1.58,.09],[1.43,-.08],[1.11,-.14],[.96,-.47],[.57,-.58]],ink,.043);
  add([[.19,-.41],[.30,-.25],[.58,-.16],[.89,.14],[1.12,.16],[1.22,.34],[1.45,.35],[1.49,.22],[1.39,.08],[1.06,-.03],[.85,-.38],[.58,-.47]],green,.086);
  add([[.85,.13],[.93,.23],[1.12,.22],[1.10,.12],[.98,.08]],cheek,.129);

  // Lip and snout: a sideways smile with one buck tooth, not an angry maw.
  add([[-.78,.27],[-.46,.22],[-.15,.30],[.16,.38],[.59,.36],[.83,.48],[.78,.30],[.61,.18],[.29,.10],[-.16,.03],[-.43,.06],[-.68,.16]],ink,.086);
  add([[-.55,.20],[-.44,.16],[-.10,.17],[.16,.23],[.52,.27],[.73,.38],[.65,.20],[.37,.09],[.12,.03],[-.29,.03],[-.47,.10]],cheek,.129);
  add([[-.06,.26],[.10,.31],[.13,.22],[.06,.13],[.01,.14]],white,.172);
  add(oval(.61,.55,.058,.046),ink,.129);
  add(oval(.77,.53,.040,.034),ink,.129);
  add(oval(-.48,.30,.17,.082),blush,.129);
  add(oval(-.13,.81,.224,.250),ink,.086);
  add(oval(-.105,.813,.167,.188),white,.129);
  add(oval(-.04,.788,.064,.111),ink,.172);
  add(oval(-.027,.825,.021,.023),white,.215);
  add([[-.26,.93],[-.45,.97],[-.44,1.01],[-.29,1.02],[-.40,1.10],[-.36,1.13],[-.21,1.04]],ink,.172);

  // Visor and headset, including the microphone tracked to the smile.
  add([[-1.59,.89],[-1.51,1.22],[-1.28,1.45],[-.99,1.53],[-.69,1.46],[-.54,1.30],[-.18,1.35],[.16,1.52],[.25,1.42],[.19,1.28],[-.13,1.16],[-.56,1.08],[-1.04,1.03],[-1.47,.87]],ink,.129);
  add([[-1.45,1.00],[-1.33,1.27],[-1.11,1.40],[-.85,1.40],[-.71,1.21],[-1.02,1.13]],coral,.172);
  add([[-1.07,1.11],[-.60,1.19],[-.20,1.24],[.15,1.39],[.14,1.31],[-.13,1.22],[-.52,1.14],[-1.04,1.04]],blush,.172);
  add([[-1.36,1.04],[-1.49,.83],[-1.45,.63],[-1.33,.51],[-1.21,.56],[-1.31,.75],[-1.25,.96]],ink,.215);
  add(oval(-1.26,.53,.235,.239),ink,.258);
  add(oval(-1.29,.55,.129,.142),"#3e625c",.301);
  add(oval(-1.29,.55,.053,.064),gold,.344);
  add([[-1.23,.45],[-1.14,.27],[-.91,.18],[-.70,.16],[-.69,.09],[-.94,.10],[-1.19,.20],[-1.31,.41]],ink,.258);
  add(oval(-.665,.122,.114,.076),ink,.301);

  // A comically large cheeseburger: bun, lettuce fringe, patty and cheese.
  add([[.98,.34],[.96,.72],[1.06,.95],[1.29,1.12],[1.58,1.19],[1.87,1.11],[2.09,.97],[2.20,.74],[2.17,.36],[2.04,.24],[1.09,.24]],ink,.129);
  add([[1.02,.70],[1.06,.86],[1.28,1.04],[1.60,1.11],[1.86,1.04],[2.08,.89],[2.14,.70]],gold,.172);
  add([[1.05,.64],[1.25,.67],[1.44,.61],[1.61,.66],[1.82,.60],[1.99,.66],[2.13,.64],[2.09,.54],[1.89,.55],[1.76,.52],[1.45,.55],[1.28,.51],[1.07,.56]],"#64a84d",.172);
  add([[1.07,.53],[2.12,.53],[2.07,.41],[1.08,.43]],"#75432e",.172);
  add([[1.08,.59],[2.04,.59],[1.94,.54],[1.78,.54],[1.68,.44],[1.55,.54],[1.32,.54]],"#ffd05d",.215);
  add([[1.08,.40],[2.08,.40],[2.01,.31],[1.16,.31]],gold,.172);
  for(const [x,y] of [[1.31,.89],[1.52,.97],[1.80,.92],[1.94,.82]]){
    add([[x-.047,y-.011],[x+.025,y+.028],[x+.051,y+.012],[x-.024,y-.027]],white,.215);
  }
  mascot.name="Gator Gal with headset and burger";
  return mascot;
}

/** Pedestrian branch of the same chain. No rear drive-thru or parking controls. */
function buildGatorGalsExpress(recipe,textures,{lotW,lotD,body}) {
  const g=new THREE.Group(), p=recipe.palette;
  const front=body.z+body.d/2, w=body.w, h=2.67;
  g.userData.supportSize=[w,body.d,body.x,body.z];
  g.userData.fitFoundation=true;
  const tex=(c,seed)=>{
    const t=createConcreteTexture(c,recipe.seed+seed);textures.push(t);return createPixelMaterial(t);
  };
  const stucco=tex(p.wall,22), path=tex(p.foundation,29), apron=tex("#bfb29a",30);
  const [forest,palm,coral,cream,metal,chalk]=
    [p.roofTrim,p.roof,p.awning,"#fff0cd","#4f6259","#b98650"].map(c=>createPixelMaterial(c));
  const glass=createPixelMaterial("#4d7161",{emissive:"#24382d",emissiveIntensity:.37});
  const bulb=createBulbMaterial("#ffcd77");
  const box=(w,h,d,x,y,z,m,name)=>{
    const part=createWorldBox(w,h,d,m);
    part.position.set(x,y,z);
    if(name)part.name=name;
    g.add(part);return part;
  };
  const pad=(w,h,d,x,y,z,m)=>{
    const part=createGroundPad(w,h,d,m);
    part.position.set(x,y,z);g.add(part);return part;
  };
  const sign=(text,w,h,x,y,z,bg=p.signBg,ink=p.signText)=>{
    const s=createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.12});
    s.position.set(x,y,z);g.add(s);return s;
  };

  pad(lotW,.058,lotD,0,0,0,apron);
  // Small pedestrian forecourt, with a slightly raised apron under the canopy.
  pad(w+.4,.098,1.59,0,.028,front+.69,path);
  for(const x of [-3.47,3.47])pad(.15,.009,2.45,x,.039,front+2.10,cream);
  box(w+.11,.12,body.d+.12,0,.06,body.z,path);
  box(w,h,body.d,0,.12+h/2,body.z,stucco,"Express storefront body");
  box(w+.25,.22,body.d+.23,0,2.79,body.z,forest);
  box(w+.22,.10,body.d+.19,0,2.95,body.z,palm);
  box(5.83,.36,.36,.44,3.04,front-.017,palm);
  box(5.93,.11,.41,.44,3.25,front+.01,forest);
  box(.94,.19,.65,2.73,3.10,body.z-.56,metal);

  box(w+.12,.145,1.16,0,2.25,front+.52,palm);
  box(w+.15,.121,.11,0,2.23,front+1.09,coral);
  for(const x of [-3.03,-.88,1.24,3.16])box(.16,.048,.16,x,2.146,front+.84,bulb);

  const door=createFrontDoor({width:1.17,height:1.98,doorColor:p.door,hasAwning:false});
  door.name="Express walk-in door";
  door.position.set(-2.81,.1,front+.033);
  g.add(door);
  const counter=1.03, counterW=4.46;
  box(counterW,1.30,.125,counter,1.412,front+.058,forest);
  for(const x of [-.44,1.03,2.50]){
    box(1.36,1.10,.04,x,1.44,front+.131,glass);
    box(.57,.067,.035,x+.15,1.86,front+.166,cream);
    box(.63,.047,.026,x-.14,1.31,front+.163,chalk);
  }
  box(counterW+.28,.121,.34,counter,.855,front+.154,chalk,"Front walk-up counter");
  for(let j=0;j<13;j++){
    box(.317,.105,.055,counter+(j-6)*.336,.632,front+.073,j%2?coral:cream);
  }
  sign("WALK UP",3.80,.38,counter,1.14,front+.267,"#cb6248","#fff1cc");
  sign(recipe.burger.signText,5.25,.69,.64,2.78,front+.226);
  for(const s of [-1,1]){
    const x=s*(w/2+.035);
    box(.092,.10,4.36,x,2.09,body.z+.14,coral);
    box(.14,1.10,1.45,x,1.31,body.z+.58,forest);
    box(.041,.93,1.26,x+s*.089,1.34,body.z+.58,glass);
  }
  const gal=gatorMascot();
  gal.scale.setScalar(1.12);
  gal.position.set(-2.18,4.28,front+.29);
  gal.rotation.y=.02;
  g.add(gal);
  box(.28,1.02,.27,-2.25,3.46,front+.10,forest,null);
  return g;
}

export function buildGatorGals(recipe,textures) {
  const layout=gatorGalsLayout(recipe);
  if(layout!==GATOR_GALS)return buildGatorGalsExpress(recipe,textures,layout);
  const {lotW,lotD,body,window,signFoot,orderFoot,lane}=layout;
  const group=new THREE.Group(), p=recipe.palette;
  const front=body.z+body.d/2, rear=body.z-body.d/2, h=3.10;
  group.userData.supportSize=[body.w,body.d,body.x,body.z];
  group.userData.fitFoundation=true;

  const textured=(fn,color,offset)=>{
    const t=fn(color,recipe.seed+offset);textures.push(t);return createPixelMaterial(t);
  };
  const concrete=textured(createConcreteTexture,p.foundation,16);
  const stucco=textured(createConcreteTexture,p.wall,22);
  const asphalt=textured(createDrivewayTexture,"#49474e",32);
  const [forest,palm,orange,porcelain,ink,brass]=
    [p.roofTrim,p.roof,p.awning,"#ffeaca","#263a35","#b68f62"].map(c=>createPixelMaterial(c));
  const shade=createPixelMaterial("#334e48"), coral=createPixelMaterial("#cf6245");
  const glass=createPixelMaterial("#446c60",{emissive:"#194436",emissiveIntensity:.39});
  const lit=createBulbMaterial("#ffcc7a");
  const line=flat("#f5c364"), cream=flat("#eee9cc");

  const box=(w,h,d,x,y,z,material,name,parent=group)=>{
    const m=createWorldBox(w,h,d,material);
    m.position.set(x,y,z);
    if(name)m.name=name;
    parent.add(m);
    return m;
  };
  const pad=(w,h,d,x,y,z,material)=>{
    const m=createGroundPad(w,h,d,material);
    m.position.set(x,y,z);
    m.userData.parking=true;
    group.add(m);
    return m;
  };
  const plaque=(text,w,h,x,y,z,turn=0,bg=p.signBg,ink=p.signText)=>{
    const s=createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.13});
    s.position.set(x,y,z);s.rotation.y=turn;
    group.add(s);
    return s;
  };

  pad(lotW,.038,lotD,0,0,0,asphalt);
  pad(11.35,.103,1.31,0,.022,front+.614,concrete);
  for(const x of [-5.72,-3.47,-1.23,1.23,3.47,5.72])pad(.10,.012,4.33,x,.032,6.02,cream);
  for(const x of [-4.55,-2.38,2.38,4.55])pad(1.73,.035,.19,x,.038,4.12,concrete);
  for(let i=0;i<5;i++)pad(1.37,.013,.18,0,.034,4.12+i*.61,cream);

  // Contrasting drive-thru paving is a thin, continuous ribbon over the flat lot.
  const path=gatorGalsLanePath();
  const routeMat=flat("#3e4949");
  const points=[], uv=[], indices=[];
  for(const [i,[x,z]] of path.entries()){
    const previous=path[Math.max(0,i-1)],next=path[Math.min(i+1,path.length-1)];
    const dx=next[0]-previous[0],dz=next[1]-previous[1];
    const f=lane.width/(2*Math.hypot(dx,dz));
    for(const sign of [-1,1]){points.push(x+sign*dz*f,.024,z-sign*dx*f);uv.push((sign+1)/2,i);}
    if(i){const a=i*2-2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
  }
  const routeGeo=new THREE.BufferGeometry();
  routeGeo.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  routeGeo.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  routeGeo.setIndex(indices);routeGeo.computeVertexNormals();
  routeMat.side=THREE.DoubleSide;
  const pavement=new THREE.Mesh(routeGeo,routeMat);
  pavement.name="Drive-thru: open lane around rear";
  group.add(pavement);
  const arrowGeo=new THREE.ShapeGeometry(shape([[-.14,-.70],[.14,-.70],[.14,.10],[.52,.10],[0,.73],[-.52,.10],[-.14,.10]])).rotateX(-Math.PI/2);
  for(const [x,z,heading] of [[lane.x,8.40,0],[lane.x,3.02,0],[3.2,lane.rearZ,Math.PI/2],[-4.51,lane.rearZ,Math.PI/2],[-lane.x,1.8,Math.PI],[-lane.x,7.22,Math.PI]]){
    const arrow=new THREE.Mesh(arrowGeo,line);
    arrow.position.set(x,.036,z);arrow.rotation.y=heading;
    group.add(arrow);
  }
  const floorText=(caption,x,z,w,h,rotation=0)=>{
    const s=createSignLettering(caption,w,h,{color:"#fff0ae",depth:.004});
    s.rotation.set(-Math.PI/2,0,rotation);
    s.position.set(x,.04,z);group.add(s);
  };
  const labelZ=lotD/2-.90, stripeLength=lane.width-.50;
  floorText("ENTER",lane.x,labelZ,2.59,.70);
  floorText("EXIT",-lane.x,labelZ,2.34,.70);
  pad(stripeLength,.008,.14,lane.x,.038,.45,line);
  pad(.14,.009,stripeLength,-.22,.038,lane.rearZ,line);

  box(body.w+.12,.14,body.d+.12,0,.07,body.z,concrete);
  box(body.w,h,body.d,0,.14+h/2,body.z,stucco,"Drive-thru restaurant body");
  box(body.w+.33,.21,body.d+.30,0,3.27,body.z,forest);
  box(body.w+.24,.15,body.d+.20,0,3.44,body.z,palm);
  // Low Florida roof rim, with the rising center and scalloped coral sills.
  box(8.30,.29,.36,0,3.53,front+.035,palm);
  box(8.45,.095,.42,0,3.68,front+.061,forest);
  box(3.47,.26,.36,-2.46,3.76,front+.037,palm);
  box(3.52,.09,.43,-2.46,3.92,front+.064,forest);
  box(1.53,.34,.91,2.28,3.64,body.z-.91,shade);
  box(1.63,.07,.98,2.28,3.83,body.z-.91,forest);
  for(let i=0;i<7;i++)box(.083,.08,.57,1.83+i*.15,3.87,body.z-.91,brass);

  plaque(recipe.burger.signText,7.36,.83,-.42,3.20,front+.218);
  plaque("BURGERS",1.68,.43,4.20,3.01,front+.248,0,"#b65842","#fff0cf");
  box(10.62,.17,1.19,0,2.58,front+.48,palm);
  box(10.68,.12,.15,0,2.55,front+1.095,orange);
  for(const x of [-4.1,-2.4,2.4,4.1])box(.185,.049,.19,x,2.481,front+.73,lit);
  const door=createFrontDoor({width:1.37,height:2.14,doorColor:p.door,hasAwning:false});
  door.position.set(0,.14,front+.041);door.name="Dine-in door";group.add(door);

  for(const x of [-3.19,3.19]){
    box(3.62,1.52,.135,x,1.48,front+.044,forest);
    for(const dx of [-1.12,0,1.12]){
      box(1.058,1.32,.04,x+dx,1.49,front+.124,glass);
      box(.54,.051,.026,x+dx-.20,1.94,front+.155,porcelain);
      box(1.04,.044,.032,x+dx,1.08,front+.153,brass);
    }
    box(3.88,.16,.27,x,.74,front+.115,coral);
  }
  for(const side of [-1,1]){
    const x=side*(body.w/2+.04);
    box(.10,.17,5.79,x,2.45,body.z+.43,orange);
    for(const z of [body.z+1.51,body.z-.04]){
      box(.13,1.13,1.04,x,1.51,z,forest);
      box(.033,.99,.90,x+side*.081,1.53,z,glass);
    }
    for(const z of [front-.48,front+.12])box(.25,.32,.22,side*(body.w/2-.43),2.21,z,lit);
  }
  // Rear pickup window under a cantilever. No supports inside the rear turn.
  const edge=window.z-window.d/2;
  box(window.w,2.38,window.d,window.x,1.25,window.z,stucco);
  box(window.w+.12,.15,window.d+.32,window.x,2.40,window.z-.08,orange);
  box(window.w-.38,1.22,.145,window.x,1.55,edge-.045,forest);
  for(const x of [window.x-.80,window.x+.80])box(1.47,1.00,.042,x,1.57,edge-.137,glass);
  box(window.w-.29,.115,.298,window.x,.93,edge-.155,brass);
  box(window.w+.20,.15,.62,window.x,2.54,edge-.22,palm);
  box(window.w+.28,.095,.099,window.x,2.53,edge-.55,coral);
  box(.29,.09,.18,window.x,2.449,edge-.27,lit);
  plaque("2 PICK UP",3.37,.57,window.x,2.91,edge-.395,Math.PI);
  plaque("THANK YOU",2.14,.36,2.31,2.39,rear-.092,Math.PI,"#efab59","#243a34");
  box(.76,.76,.33,3.60,.44,rear+.13,shade);

  // The ordering island and sign pylon are outside the swept vehicle corridor.
  pad(orderFoot.w,.107,orderFoot.d,orderFoot.x,.028,orderFoot.z,concrete);
  const order=new THREE.Group();order.rotation.y=Math.PI/2;
  order.position.set(orderFoot.x,.081,orderFoot.z);group.add(order);
  box(.26,1.32,.21,-.43,.66,0,forest,"Intercom post",order);
  box(.435,.37,.245,-.43,1.35,.11,ink,"Order speaker",order);
  for(let i=0;i<5;i++)box(.24,.016,.017,-.43,1.24+i*.046,.240,brass,null,order);
  box(.13,1.60,.18,.39,.80,0,forest,"Menu post",order);
  const menu=createSignPanel("1 ORDER",1.04,.44,{bgColor:"#1d463b",textColor:"#fff2c8",depth:.12});
  menu.position.set(.34,2.15,.077);order.add(menu);
  box(.98,.91,.14,.34,1.51,.065,forest,null,order);
  box(.86,.80,.045,.34,1.51,.145,porcelain,null,order);
  box(.70,.11,.033,.34,1.75,.186,orange,null,order);
  for(let i=0;i<3;i++){
    box(.09,.067,.024,.055,1.57-i*.14,.188,coral,null,order);
    box(.40-.043*(i%2),.035,.030,.38,1.57-i*.14,.189,shade,null,order);
  }

  pad(signFoot.w,.10,signFoot.d,signFoot.x,.035,signFoot.z,concrete);
  box(.37,5.45,.34,signFoot.x,2.73,signFoot.z,forest,"Roadside mascot sign support");
  box(.58,.22,.56,signFoot.x,.17,signFoot.z,palm);
  const sign=new THREE.Group();sign.rotation.y=-.14;
  sign.position.set(signFoot.x,4.58,signFoot.z);
  group.add(sign);
  for(const [y,w,h,ink] of [[.0,6.04,1.58,"#254a3c"],[.0,5.91,1.40,"#f0b865"],[.0,5.65,1.15,"#174239"]]){
    const back=new THREE.Mesh(new THREE.BoxGeometry(w,h,.263),flat(ink));
    back.position.set(0,y,w>5.99?0:w>5.8?.021:.055);sign.add(back);
  }
  const signText=createSignLettering(recipe.burger.signText,5.13,.87,{color:"#fff0bf",depth:.007});
  signText.position.z=.254;sign.add(signText);
  const trim=createSignPanel("DRIVE THRU",3.89,.46,{bgColor:"#174239",textColor:"#fff0bf",depth:.15});
  trim.position.set(0,-.982,.18);sign.add(trim);
  const gal=gatorMascot();
  gal.position.set(-.40,1.57,.18);gal.scale.setScalar(1.29);
  sign.add(gal);
  return group;
}
