import * as THREE from "three";

const PI=Math.PI,TAU=PI*2;
const cyan="#70bad0",trim="#3d657d",ink="#24374d",deep="#244b65",sand="#b2b7a0",mint="#75cdb4",brass="#dbb67b";
const rand=(n)=>((Math.imul(n+41,1664525)+1013904223)>>>0)%983/983;
function plan(w,d,r){
  const x=w/2,z=d/2,points=[];
  r=Math.min(w/2-.001,d/2-.001,r);
  for(const [cx,cz,start] of [[x-r,-z+r,-PI/2],[x-r,z-r,0],[-x+r,z-r,PI/2],[-x+r,-z+r,PI]]){
    for(let i=0;i<=5;i++){const a=start+i*PI/10;points.push([cx+Math.cos(a)*r,cz+Math.sin(a)*r]);}
  }
  return points;
}
function fill(b,w,d,r,y,h,color){
  const shape=new THREE.Shape(plan(w,d,r).map(([x,z])=>new THREE.Vector2(x,-z)));
  const g=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:2});
  g.rotateX(-PI/2);g.translate(0,y,0);b.meshShape(g,color);g.dispose();
}
function ring(b,w,d,r,y,h,color,thick=.16){
  const points=plan(w,d,r);
  for(let i=0;i<points.length;i++){
    const [x,z]=points[i],[xx,zz]=points[(i+1)%points.length];
    const len=Math.hypot(xx-x,zz-z);
    if(len>.011)b.box(len+.028,h,thick,(x+xx)/2,y+h/2,(z+zz)/2,color,{rotY:Math.atan2(z-zz,xx-x)});
  }
}
function legs(b,x,z,w,d,color){
  for(const dx of [-w*.40,w*.40])for(const dz of [-d*.34,d*.34])
    b.box(.095,.66,.095,x+dx,.35,z+dz,color);
}
function coral(b,x,y,z,s,col,seed=1){
  b.sphere(.18*s,.17*s,.15*s,x,y+.12*s,z,col);
  for(let j=0;j<4;j++){
    const a=seed*.99+j*1.59,h=(.40+.34*rand(j+seed*7))*s;
    const dx=Math.cos(a)*.12*s,dz=Math.sin(a)*.14*s;
    b.cyl(.042*s,.076*s,h,x+dx,y+.18*s+h/2,z+dz,col,{rotX:Math.sin(a)*.29,rotZ:Math.cos(a)*.26});
    b.sphere(.066*s,.073*s,.057*s,x+dx,y+.28*s+h,z+dz,col);
  }
}
function kelp(b,x,y,z,s,seed){
  for(let i=0;i<5;i++){
    const h=(.37+rand(seed*11+i)*.61)*s,dx=(i-2)*.066*s;
    b.box(.061*s,h,.033*s,x+dx,y+h/2,z+(i%2)*.048*s,
      ["#4d9e8a","#8abf98","#3e867c","#85b99c"][i%4],{rotZ:(i-2)*.17});
    b.box(.15*s,.052*s,.036*s,x+dx+.082*s,y+h*.62,z+.018*s,"#68aa8e",{rotZ:.35});
  }
}
function staticFish(b,x,y,z,s,color,flip=1){
  b.sphere(.16*s,.11*s,.31*s,x,y,z,color,{rotY:PI/2*flip});
  b.box(.05*s,.18*s,.13*s,x-.31*s*flip,y,z,color,{rotZ:.38});
  b.box(.11*s,.033*s,.16*s,x,y+.10*s,z,"#eed6a5",{rotY:PI/2});
  b.sphere(.024*s,.025*s,.024*s,x+.15*s*flip,y+.022*s,z+.09*s,ink);
}
function showTank(type,b,p){
  const {w,d,h}=p,r=Math.min(d*.37,w*.16),base=type==="aqDeepRayTank"?.32:.39;
  const shallow=type==="aqDeepRayTank",tropical=type==="aqTropicalTank";
  const bodyColor=shallow?"#2d4c71":tropical?"#3a817e":"#245a75";
  fill(b,w,d,r,0,base,ink);
  fill(b,w-.12,d-.13,r-.05,base,.106,trim);
  fill(b,w-.28,d-.29,r-.10,base+.097,.055,shallow?"#65889a":sand);
  if(type!=="aqGreatReefTank")b.box(w-r*1.08,h-base-.22,.117,0,(h+base)*.5,-d/2+.089,bodyColor,{sampleVertices:true});
  // Large blue backing strata and a gallery silhouette. The actual front
  // is thin transparent glass in the live scene, not an opaque box.
  if(type!=="aqGreatReefTank")for(let i=0;i<3;i++){
    const sw=w*.89,hy=(h-base)*.22;
    b.box(sw,hy,.035,0,base+.22+i*hy,-d/2+.167,
      shallow?["#426a90","#426982","#3487a9"][i]:["#4b918f","#3986a2","#51a9b2"][i],{glow:.22});
  }
  ring(b,w,d,r,h-.22,.22,ink,.13);
  ring(b,w+.016,d+.014,r,h-.019,.035,cyan,.077);
  ring(b,w-.04,d-.04,r,base+.096,.085,mint,.061);
  for(const [i,[x,z]] of plan(w-.10,d-.10,r-.05).entries()){
    if(i%3===0)b.box(.057,h-base-.32,.057,x,(h+base)*.5,z,trim);
  }
  const n=tropical?8:shallow?10:15;
  for(let i=0;i<n;i++){
    const x=(rand(i*9+8)-.5)*(w-1.1),zz=(rand(i*17+2)-.5)*(d-.6);
    const size=(shallow?.52:.58)+rand(i*7)*.52,col=["#696b78","#7b8a82","#91938b","#526a78"][i%4];
    b.sphere(.28*size,.21*size,.30*size,x,base+.20*size,zz,col);
    if(shallow){
      if(i%2===0)kelp(b,x,base+.13,zz,.9+rand(i+19)*.24,i);
    }else if(i%3===0)kelp(b,x,base+.12,zz,.71+size*.35,i);
    else coral(b,x,base+.18,zz,size*.80,["#dda588","#cc7895","#ccca7d","#ad9bc7","#78c49f"][i%5],i+6);
  }
  // A facade label strip sits below water level; the frame does not form a
  // walkable platform or opaque barrier in front of the moving wildlife.
  b.box(w*.76,.12,.026,0,base*.52,d/2+.020,trim);
  b.box(w*.44,.027,.021,0,base*.65,d/2+.036,cyan,{glow:.53});
  if(!p.liveLandmark){
    const colors=shallow?["#b9ccd0","#8dcce3"]:tropical?["#efb46f","#f1d3a5","#d9785a"]:["#f0c48a","#83d9d1","#dd7d8e"];
    for(let i=0;i<(tropical?5:7);i++)
      staticFish(b,(rand(i*31)-.5)*(w-.8),base+.48+rand(i*23+3)*(h-base-1),.35*(i%2),.66+rand(i*7+5)*.31,colors[i%colors.length],i%2?1:-1);
  }
}
function showJelly(b,p){
  const {w,h}=p,r=w*.46;
  b.cyl(r*1.05,r*1.05,.26,0,.13,0,ink);
  b.cyl(r*.94,r*1.015,.105,0,.31,0,"#7778a4");
  b.cyl(r*.88,r*.88,.051,0,.38,0,"#6e96ad",{glow:.28});
  // The tube is open for rendering; the panels supplied by the room motion
  // are translucent. A subdued center column gives the habitat depth.
  b.cyl(.28,.37,h-.57,0,(h-.57)/2+.39,0,"#455575");
  b.cyl(r*1.04,r*.99,.17,0,h-.09,0,ink);
  b.cyl(r*.91,r*.91,.045,0,h-.161,0,"#c5a8e5",{glow:.72});
  for(const a of [0,PI/2,PI,3*PI/2]){
    b.cyl(.036,.036,h-.58,Math.cos(a)*r,(h-.58)/2+.40,Math.sin(a)*r,trim);
  }
  if(!p.liveLandmark){
    for(let i=0;i<6;i++){
      const a=i*2.4,x=Math.cos(a)*r*.61,z=Math.sin(a)*r*.61,y=.8+(i%4)*.44;
      b.sphere(.124,.095,.124,x,y,z,i%2?"#d9c2ef":"#acb8e9",{glow:.38});
      for(let j=0;j<4;j++)b.cyl(.008,.011,.23,x+Math.cos(j*PI/2)*.05,y-.14,z+Math.sin(j*PI/2)*.05,"#bcaed7");
    }
  }
}
function showTouch(b,p){
  const {w,d,h}=p;
  fill(b,w,d,.52,0,.39,trim);
  fill(b,w-.18,d-.18,.45,.36,.071,"#b1c2ab");
  fill(b,w-.44,d-.44,.40,.43,.031,"#95c6b5");
  ring(b,w,d,.52,.40,h-.40,"#427f83",.26);
  ring(b,w+.08,d+.08,.56,h-.04,.08,"#e1d6ad",.30);
  ring(b,w-.19,d-.19,.42,h-.098,.04,cyan,.085);
  for(let i=0;i<8;i++){
    const x=(rand(i*13+19)-.5)*(w-.76),z=(rand(i*27+3)-.5)*(d-.9);
    b.sphere(.23,.08,.15,x,.50,z,["#677e7b","#9caa87","#b3b28d"][i%3]);
    if(i%3===0)for(let j=0;j<5;j++){
      const a=j*TAU/5;
      b.box(.24,.036,.074,x+Math.cos(a)*.075,.545,z+Math.sin(a)*.075,"#bf8260",{rotY:-a});
    }
  }
  if(!p.liveLandmark){
    b.sphere(.34,.048,.29,.19,.59,.14,"#728d91");
    b.box(.034,.026,.43,.19,.57,-.17,"#637a83");
  }
}
function ticket(b,p){
  const {w,d,h}=p;
  fill(b,w,d,.26,0,.15,ink);
  fill(b,w-.06,d-.05,.24,.15,h-.25,"#487781");
  for(let i=0;i<9;i++)b.box(.046,h-.34,.026,(-.5+(i+.5)/9)*(w-.18),h*.49,d/2-.010,cyan);
  fill(b,w+.13,d+.11,.28,h-.105,.105,"#d6c7a2");
  b.box(.52,.085,.40,-w*.29,h+.045,d*.046,ink);
  b.box(.37,.34,.095,-w*.29,h+.226,-.026,ink);
  b.box(.29,.22,.025,-w*.29,h+.248,.034,"#9ed8ce",{glow:.55});
  b.box(.41,.065,.29,w*.22,h+.035,.10,"#d9d8b5");
  for(let i=0;i<5;i++)b.box(.33,.015,.24,w*.22,h+.082+i*.003,.10-i*.007,"#f2dfb3");
  b.cyl(.046,.057,.12,w*.4,h+.057,-.2,"#7ba59d");
}
function souvenirs(b,p){
  const {w,d,h}=p;
  b.box(w,.085,d,0,.105,0,trim);
  b.box(w,h,.095,0,h/2,-d/2+.035,deep);
  for(const x of [-w/2+.037,w/2-.037])b.box(.075,h,d,x,h/2,0,trim);
  for(let j=0;j<4;j++){
    const y=.18+j*.41;
    b.box(w-.13,.045,d-.07,0,y,0,"#92b6a8");
    for(let i=0;i<4;i++){
      const x=(-.5+(i+.5)/4)*(w-.18);
      if((j+i)%3===0||p.variant==="plush")staticFish(b,x,y+.109,.036,.48,["#f1c17c","#b9d9c0","#a892ce","#63b9bd"][(i+j)%4],i%2?1:-1);
      else{
        b.box(.15,.22,.09,x,y+.135,-.024,["#78b4b0","#d9be83","#cf8b8f","#8eabc4"][(j+i)%4]);
        b.box(.12,.117,.011,x,y+.154,.027,"#d9e3c9");
      }
    }
  }
  b.box(w,.10,d,0,h-.05,0,trim);
}
function edu(b,p){
  const {w,d,h}=p;
  b.box(w*.73,.08,d,0,.10,0,ink);
  for(const x of [-w*.24,w*.24])b.box(.079,1.10,.082,x,.59,-.007,trim);
  b.box(w,.83,.078,0,h-.425,d*.06,trim);
  b.box(w-.12,.69,.033,0,h-.426,d*.06+.053,"#d2ddc2");
  for(let i=0;i<3;i++){
    b.box(w*.34,.035,.012,w*.19,h-.23-i*.106,d*.06+.076,"#507e87");
    b.box(w*.24,.025,.011,w*.24,h-.288-i*.106,d*.06+.077,"#82ae9f");
  }
  staticFish(b,-w*.23,h-.40,d*.06+.137,.64,p.variant==="jelly"?"#c3a5dc":"#63a7ad",1);
  b.box(w*.85,.044,.019,0,h-.106,d*.06+.078,cyan);
}
function stand(b,p){
  const {w,d,h}=p;
  fill(b,w,d,.12,0,.10,ink);
  fill(b,w-.13,d-.14,.11,.10,h-.33,"#477479");
  fill(b,w+.02,d+.02,.13,h-.27,.085,"#c4d2b1");
  if(p.variant==="shell"){
    for(let i=0;i<7;i++){
      const a=i*TAU/7,x=Math.cos(a)*.20,z=Math.sin(a)*.14;
      b.sphere(.10,.098,.07,x,h-.112,z,["#ddd3b2","#e8c697","#d3bb92"][i%3]);
    }
  }else coral(b,0,h-.18,0,.56,"#d39c8e",9);
}
function pump(b,p){
  const {w,d,h}=p;
  b.box(w,.12,d,0,.065,0,ink);
  for(const x of [-w*.30,0,w*.30]){
    b.cyl(.20,.23,.62,x,.43,0,"#6a95a4");
    b.cyl(.23,.23,.075,x,.78,0,trim);
    b.box(.13,.45,.13,x,.99,-.12,deep);
    b.box(.42,.09,.13,x,1.20,-.14,"#8facb2");
    b.cyl(.10,.10,.03,x,.52,d*.28,"#d0b979",{rotX:PI/2});
    b.box(.23,.045,.027,x,.52,d*.28+.03,"#c66568",{rotZ:.12});
  }
  b.box(w-.09,.10,.16,0,1.34,-.22,trim);
  b.box(.51,.37,.13,w*.30,h-.24,-.03,ink);
  for(let i=0;i<3;i++)b.box(.076,.028,.022,w*.29+(i-1)*.085,h-.25,.049,i?"#87b8a7":"#cda66c",{glow:.42});
}
function pendant(b,p){
  const {w,d,h}=p;
  const warm=p.type==="aqLobbyPendant";
  b.cyl(.07,.07,h*.38,0,h*.79,0,trim);
  b.cyl(w*.31,w*.46,h*.59,0,h*.32,0,warm?"#b5a477":"#3e798d");
  b.cyl(w*.36,w*.35,.034,0,.028,0,warm?"#ffdf9f":"#a4e1dc",{glow:.97});
}
function bench(b,p){
  const {w,d,h}=p;
  b.box(w*.91,.09,d*.84,0,.08,0,ink);
  b.box(w*.85,.36,d*.61,0,.26,0,trim);
  fill(b,w,d,.17,.44,.097,"#9fc0b2");
  b.box(w*.88,.27,.13,0,.65,-d/2+.075,"#45747b");
  for(const x of [-w*.41,w*.41])b.box(.089,.17,.19,x,.62,-.12,brass);
}
function divider(b,p){
  for(const x of [-p.w*.42,p.w*.42]){
    b.cyl(.075,.075,.053,x,.033,0,ink);b.cyl(.034,.042,.91,x,.52,0,trim);
    b.sphere(.051,.051,.051,x,.995,0,brass);
  }
  b.box(p.w*.88,.052,.061,0,.79,0,mint);
  b.box(p.w*.88,.052,.061,0,.51,0,mint);
}
export function buildAquariumChapelFurniture(type,b,p){
  switch(type){
    case "aqGreatReefTank":case "aqDeepRayTank":case "aqTropicalTank":showTank(type,b,p);break;
    case "aqJellyTower":showJelly(b,p);break;
    case "aqTouchPool":showTouch(b,p);break;
    case "aqTicketDesk":ticket(b,p);break;
    case "aqGiftRack":souvenirs(b,p);break;
    case "aqEducationBoard":edu(b,p);break;
    case "aqExhibitPlinth":stand(b,p);break;
    case "aqPumpStation":pump(b,p);break;
    case "aqOceanPendant":case "aqLobbyPendant":pendant(b,{...p,type});break;
    case "aqOceanBench":bench(b,p);break;
    case "aqReefDivider":divider(b,p);break;
    default:return false;
  }
  return true;
}

// Animated wildlife is local scenery, completely separate from outdoor
// collecting/fishing. A transparent pane and every living mesh belong to the
// visit and are disposed when the player leaves (or Studio switches rooms).
function aquariumMotion(parent,props){
  const group=new THREE.Group();group.name="Deep End aquarium wildlife";parent.add(group);
  const geometry=new Set(),materials=new Set(),swimmers=[],jellies=[],ripples=[];
  const mat=(color,extra={})=>{
    const m=new THREE.MeshBasicMaterial({color,toneMapped:false,...extra});materials.add(m);return m;
  };
  const geo=g=>(geometry.add(g),g);
  const bodyGeo=geo(new THREE.SphereGeometry(1,10,6)),eyeGeo=geo(new THREE.SphereGeometry(1,6,4)),
    cube=geo(new THREE.BoxGeometry(1,1,1)),finGeo=geo(new THREE.BufferGeometry().setAttribute("position",
      new THREE.Float32BufferAttribute([0,0,0,0,.17,-.21,0,-.17,-.21],3))),
    dorsalGeo=geo(new THREE.BufferGeometry().setAttribute("position",
      new THREE.Float32BufferAttribute([0,0,.03,0,.15,-.036,0,0,-.15],3))),
    rayWingGeo=geo(new THREE.BufferGeometry().setAttribute("position",
      new THREE.Float32BufferAttribute([0,.02,.19,.48,0,-.075,.12,-.02,-.27,0,.02,.19,.12,-.02,-.27,0,-.021,-.19],3)));
  const dark=mat("#20374c"),white=mat("#f5dfac"),flipper=mat("#9fc2c6",{side:THREE.DoubleSide});
  const glass=mat("#86dce3",{transparent:true,opacity:.105,depthWrite:false,side:THREE.DoubleSide});
  const jellyGlass=mat("#b4acdf",{transparent:true,opacity:.095,depthWrite:false,side:THREE.DoubleSide});
  const water=mat("#81d0c9",{transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide});
  const fishColors=["#f0bd72","#e9a28b","#79d4c5","#b2bcda","#e0d7a7","#75bdd2"].map(c=>mat(c,{side:THREE.DoubleSide}));
  const vividColors=["#d68963","#e1ae66","#79bfd7","#deda9e","#a2ceb0"].map(c=>mat(c,{side:THREE.DoubleSide}));
  const fish=(housing,color,s,i)=>{
    const actor=new THREE.Group();housing.add(actor);
    const m=(g,m,x,y,z,w,h,d)=>{
      const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.scale.set(w,h,d);actor.add(o);return o;
    };
    m(bodyGeo,color,0,0,.015,.095*s,.13*s,.27*s);
    for(const sign of [-1,1]){
      m(eyeGeo,dark,sign*.083*s,.037*s,.155*s,.023*s,.023*s,.023*s);
      if(i%3===0)m(cube,white,sign*.084*s,0,0,.014*s,.185*s,.084*s);
      if(i%3===1)m(cube,flipper,sign*.085*s,.023*s,-.099*s,.017*s,.091*s,.090*s);
    }
    m(dorsalGeo,color,0,.105*s,-.004*s,s,s,s);
    const tail=new THREE.Group();tail.position.set(0,0,-.226*s);actor.add(tail);
    const fin=new THREE.Mesh(finGeo,color);fin.scale.setScalar(s);tail.add(fin);
    return {actor,tail};
  };
  function ray(housing,s,color,i){
    const actor=new THREE.Group();housing.add(actor);
    const center=new THREE.Mesh(bodyGeo,color);center.scale.set(.16*s,.055*s,.26*s);actor.add(center);
    const wings=[];
    for(const side of [-1,1]){
      const f=new THREE.Group();actor.add(f);const plate=new THREE.Mesh(rayWingGeo,color);
      plate.scale.set(side*s,s,s);f.add(plate);wings.push(f);
      const eye=new THREE.Mesh(eyeGeo,dark);eye.scale.setScalar(.020*s);
      eye.position.set(side*.092*s,.052*s,.14*s);actor.add(eye);
    }
    const tail=new THREE.Group();tail.position.set(0,0,-.18*s);actor.add(tail);
    const cord=new THREE.Mesh(cube,color);cord.scale.set(.035*s,.029*s,.45*s);cord.position.z=-.18*s;tail.add(cord);
    return {actor,wings,tail};
  }
  const bell=geo(new THREE.SphereGeometry(1,12,6,0,TAU,0,PI*.63)),tentacleGeo=geo(new THREE.CylinderGeometry(.008,.009,1,5));
  const jellyColors=["#c4a9e5","#d9cee8","#a0c5e9","#e3b3d4"].map(color=>mat(color,{transparent:true,opacity:.77,depthWrite:false,side:THREE.DoubleSide}));
  function jelly(housing,p,i,index){
    const actor=new THREE.Group();housing.add(actor);
    const color=jellyColors[(i+index)%jellyColors.length],s=.78+rand(i*9+index*7)*.55;
    const cap=new THREE.Mesh(bell,color);cap.scale.set(.168*s,.143*s,.168*s);actor.add(cap);
    const core=new THREE.Mesh(eyeGeo,jellyColors[(i+2)%4]);core.scale.set(.065*s,.058*s,.065*s);core.position.y=-.044*s;actor.add(core);
    const tentacles=[];
    for(let j=0;j<7;j++){
      const a=j*TAU/7,path=new THREE.Group();path.position.set(Math.cos(a)*.084*s,-.06*s,Math.sin(a)*.084*s);actor.add(path);
      const len=(.17+rand(i*11+j)*.20)*s,tentacle=new THREE.Mesh(tentacleGeo,color);
      tentacle.scale.set(1,len,1);tentacle.position.y=-len/2;path.add(tentacle);tentacles.push({path,angle:a});
    }
    const a=i*2.399+index*.51,r=p.w*(.105+rand(i+4)*.20);
    jellies.push({actor,cap,tentacles,a,r,base:.83+(i%5)*.38,phase:rand(i*13+index)*TAU,s});
  }
  function glassBox(housing,p){
    const w=p.w-.03,d=p.d-.03,r=Math.min(d*.37,w*.16),bottom=p.type==="aqDeepRayTank"?.41:.49;
    const height=p.h-bottom-.21,points=plan(w,d,r);
    for(let i=0;i<points.length;i++){
      const [x,z]=points[i],[xx,zz]=points[(i+1)%points.length];
      const len=Math.hypot(xx-x,zz-z);
      if(len<.01)continue;
      const panel=new THREE.Mesh(cube,glass);
      panel.position.set((x+xx)/2,bottom+height/2,(z+zz)/2);
      panel.rotation.y=Math.atan2(z-zz,xx-x);panel.scale.set(len+.007,height,.022);
      panel.renderOrder=4;housing.add(panel);
    }
  }
  function jellyTube(housing,p){
    const r=p.w*.435,h=p.h-.57,g=geo(new THREE.CylinderGeometry(r,r,h,24,1,true));
    const tube=new THREE.Mesh(g,jellyGlass);
    tube.position.y=.39+h/2;tube.renderOrder=4;housing.add(tube);
  }
  function poolWater(housing,p){
    const pShape=new THREE.Shape(plan(p.w-.45,p.d-.45,.41).map(([x,z])=>new THREE.Vector2(x,-z)));
    const g=geo(new THREE.ShapeGeometry(pShape));g.rotateX(-PI/2);
    const top=new THREE.Mesh(g,water);top.position.y=p.h-.125;top.renderOrder=4;housing.add(top);
    for(let i=0;i<3;i++){
      const rgeo=geo(new THREE.RingGeometry(.74,.79,16)),rmat=mat("#cbefe2",{side:THREE.DoubleSide,transparent:true,opacity:.17,depthWrite:false});
      const ring=new THREE.Mesh(rgeo,rmat);ring.rotation.x=-PI/2;ring.position.set((i-1)*p.w*.18,p.h-.108,.12*(i%2));
      ring.renderOrder=5;housing.add(ring);ripples.push({ring,rmat,phase:i*2.04});
    }
  }
  for(const [index,p] of props.entries()){
    const type=p.type;
    if(!["aqGreatReefTank","aqDeepRayTank","aqTropicalTank","aqJellyTower","aqTouchPool"].includes(type))continue;
    const housing=new THREE.Group();group.add(housing);housing.position.set(p.x,p.y??0,p.z);housing.rotation.y=p.heading??0;
    if(type==="aqJellyTower"){
      jellyTube(housing,p);
      for(let i=0;i<12;i++)jelly(housing,p,i,index);
      continue;
    }
    if(type==="aqTouchPool"){
      poolWater(housing,p);
      const color=mat("#648e91",{side:THREE.DoubleSide});
      for(let i=0;i<2;i++){
        const animal=ray(housing,.46+i*.07,color,i);
        swimmers.push({...animal,rx:p.w*.28,rz:p.d*.19,phase:i*PI,base:p.h-.30,range:.025,speed:.54+i*.09,index:i+index,ray:true});
      }
      continue;
    }
    glassBox(housing,p);
    const count=type==="aqGreatReefTank"?16:type==="aqDeepRayTank"?12:9;
    for(let i=0;i<count;i++){
      const isRay=type==="aqDeepRayTank"&&i<3;
      const color=isRay?mat(["#a5b8c2","#88aab5","#83b9bf"][i],{side:THREE.DoubleSide}):type==="aqTropicalTank"?vividColors[(i+index)%vividColors.length]:fishColors[(i+index)%fishColors.length];
      const s=isRay?1.02+rand(i+index)*.27:.51+rand(i*11+index)*.44;
      const animal=isRay?ray(housing,s,color,i):fish(housing,color,s,i);
      const phase=i*2.395+index*0.64,rx=p.w*(.22+rand(i*13+index)*.14),
        rz=p.d*(.14+rand(i*7+index*3)*.17),base=.9+rand(i*27+index)*(p.h-1.8);
      swimmers.push({...animal,rx,rz,phase,base,range:isRay?.17:.19+rand(i+18)*.11,
        speed:isRay?.18+.04*i:.23+rand(i*3+index)*.24,index:i+index,ray:isRay});
    }
  }
  function update(time){
    // Irregular individual paths loop within the true glass perimeter.
    for(const f of swimmers){
      const a=f.phase+time*f.speed,dx=-Math.sin(a)*f.rx,dz=Math.cos(a)*f.rz;
      f.actor.position.set(Math.cos(a)*f.rx,f.base+Math.sin(a*1.7+f.phase)*f.range,Math.sin(a)*f.rz);
      f.actor.rotation.y=Math.atan2(dx,dz);
      f.tail.rotation.y=Math.sin(time*(f.ray?4.1:9.8)+f.phase)* (f.ray?.25:.53);
      if(f.wings){f.wings[0].rotation.z=.18*Math.sin(time*3.0+f.phase);f.wings[1].rotation.z=-.18*Math.sin(time*3.0+f.phase);}
    }
    for(const j of jellies){
      const a=j.a+time*.27,b=time*2.2+j.phase,breath=.91+.11*Math.sin(b);
      j.actor.position.set(Math.cos(a)*j.r,j.base+.16*Math.sin(time*.58+j.phase),Math.sin(a)*j.r);
      j.actor.rotation.y=a;
      j.cap.scale.set(.168*j.s*breath,.143*j.s*(1+.09*Math.cos(b)),.168*j.s*breath);
      for(const {path,angle} of j.tentacles){path.rotation.z=.13*Math.sin(time*1.7+j.phase+angle);path.rotation.x=.16*Math.cos(time*1.62+j.phase+angle);}
    }
    for(const {ring,rmat,phase} of ripples){const q=(time*.42+phase)%1;ring.scale.setScalar(.39+q*.71);rmat.opacity=(1-q)*.18;}
  }
  update(0);
  return {update,dispose(){group.removeFromParent();geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}};
}
export function buildAquariumChapelMotion(parent,plan,props){
  return plan.exterior?.presetKey==="deepEndAquarium"?aquariumMotion(parent,props):null;
}
