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
// Curved broad ribbons, with a transparent lane left in front of each habitat.
function kelp(b,x,y,z,s,seed){
  const colors=["#3a8770","#58aa84","#377968","#8ac197","#437e65"];
  for(let i=0;i<6;i++){
    const verts=[],a=i*2.39+seed*.47,len=s*(.48+.81*rand(seed*13+i));
    const sn=Math.sin(a),cs=Math.cos(a),dx=(i-2.5)*.044*s;
    const vertex=(t,side)=>{
      const wave=.175*s*Math.sin(4.1*t+i+seed)*t;
      const w=s*(.021+.125*Math.sin(PI*t)**.72)*(1-.52*t);
      return [x+dx+sn*(.23*s*t+wave)+cs*side*w,y+len*t,z+cs*(.23*s*t+wave)-sn*side*w];
    };
    for(let j=0;j<7;j++){
      const u=j/7,t=(j+1)/7,k=1+.16*(j%2);
      const a=vertex(u,-1),b=vertex(u,1),d=vertex(t,k),e=vertex(t,-k);
      verts.push(...a,...b,...d,...a,...d,...e,...a,...d,...b,...a,...e,...d);
    }
    const geo=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(verts,3));
    geo.computeVertexNormals();b.meshShape(geo,colors[(seed+i)%colors.length]);geo.dispose();
  }
}
function seaFan(b,x,y,z,s,seed,color){
  const theta=seed*1.23,c=Math.cos(theta),n=Math.sin(theta);
  const p=(u,v,w=0)=>[x+(c*u+n*w)*s,y+v*s,z+(-n*u+c*w)*s];
  const twig=(a,d,r,tip)=>{
    const del=new THREE.Vector3(d[0]-a[0],d[1]-a[1],d[2]-a[2]),len=del.length();
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),del.normalize());
    const e=new THREE.Euler().setFromQuaternion(q);
    b.cyl(tip*s,r*s,len,(a[0]+d[0])/2,(a[1]+d[1])/2,(a[2]+d[2])/2,color,{rotX:e.x,rotY:e.y,rotZ:e.z});
  };
  for(let i=0;i<7;i++){
    const a=(i-3)*.157,off=(i%2?.03:-.03),v=.81-.54*Math.abs(a);
    const trunk=p(0,.09),mid=p(a*.58,v*.59,off),top=p(a,v,off);
    twig(trunk,mid,.031,.020);twig(mid,top,.021,.011);
    for(const j of [-1,1])twig(mid,p(a*.77+j*.124,v*.79,off),.017,.006);
    if(i%2===0)b.sphere(.034*s,.035*s,.030*s,...top,"#e9bd9a",{glow:.13});
  }
}
function tubeCoral(b,x,y,z,s,seed){
  for(let j=0;j<8;j++){
    const a=j*2.4,dx=Math.cos(a)*(.08+.17*rand(seed+j))*s,zs=Math.sin(a)*(.08+.16*rand(seed+j*11))*s;
    const h=(.13+.24*rand(seed*3+j))*s,r=(.043+.026*rand(seed+j*7))*s;
    b.cyl(r*.84,r*.56,h,x+dx,y+h*.5,z+zs,["#d6a777","#c78572","#d99380"][j%3]);
    b.cyl(r,r,.022*s,x+dx,y+h,z+zs,"#e7b6a8",{glow:.26});
    b.cyl(r*.50,r*.50,.008*s,x+dx,y+h+.011*s,z+zs,"#6c5967");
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
      if(i%2===0)kelp(b,x,base+.13,zz,zz<0?1.16+rand(i+19)*.22:.76,i);
    }else if(i%4===0)kelp(b,x,base+.12,zz,zz<0?1.03+size*.76:.65+size*.30,i);
    else if(i%4===1)seaFan(b,x,base+.18,zz,size*.89,i+12,["#d88983","#bc88b7","#d8ac71"][i%3]);
    else if(i%4===2)tubeCoral(b,x,base+.18,zz,size*1.0,i+9);
    else coral(b,x,base+.18,zz,size*.80,["#dda588","#cc7895","#ccca7d","#ad9bc7","#78c49f"][i%5],i+6);
  }
  if(type==="aqGreatReefTank"){
    for(let j=0;j<9;j++){
      const x=(-.43+j*.105)*w,z=-d*(.29+.062*rand(j+72)),s=.75+rand(j+51)*.65;
      b.sphere(.46*s,.31*s,.37*s,x,base+.27*s,z,["#486d70","#577c71","#597877"][j%3]);
      if(j%3===0)kelp(b,x,base+.39*s,z,1.43+rand(j*5)*.39,j+42);
      else if(j%3===1)seaFan(b,x,base+.40,z,1.27,j+23,"#c597a7");
      else tubeCoral(b,x,base+.31,z,.88,j);
    }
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
const sharkTankRadius=p=>Math.min(p.d*.282,p.w*.113);
const sharkTankBase=.41;
// Show the same anatomy in the furniture preview, with real swimming rigs
// replacing these three static models in the live gallery.
function staticShark(b,x,y,z,s,heading,type){
  const angled=(u,v)=>[x+u*Math.cos(heading)+v*Math.sin(heading),z-u*Math.sin(heading)+v*Math.cos(heading)];
  const at=(u,yy,v)=>{const [xx,zz]=angled(u,v);return [xx,y+yy*s,zz]};
  const hull=type==="hammerhead"?"#a0b8bf":type==="sandbar"?"#899eac":"#718d9f";
  const belly="#d4ddcf";
  b.sphere(.327*s,.321*s,1.04*s,...at(0,0,.20*s),hull,{rotY:heading});
  b.sphere(.269*s,.14*s,.86*s,...at(0,-.135,.23*s),belly,{rotY:heading});
  b.sphere(.20*s,.17*s,.62*s,...at(0,-.021,-.71*s),hull,{rotY:heading});
  b.box(.060*s,.61*s,.26*s,...at(0,.25,-.13*s),hull,{rotY:heading,rotX:-.44});
  for(const side of [-1,1])
    b.box(.72*s,.059*s,.232*s,...at(side*.28*s,-.093,-.13*s),hull,{rotY:heading+side*.42,rotZ:side*.18});
  b.box(.067*s,.87*s,.31*s,...at(0,.106,-1.39*s),hull,{rotY:heading,rotX:-.51});
  b.box(.060*s,.47*s,.22*s,...at(0,-.14,-1.38*s),hull,{rotY:heading,rotX:.48});
  if(type==="hammerhead")b.sphere(.59*s,.133*s,.27*s,...at(0,-.017,1.10*s),hull,{rotY:heading});
  else b.sphere(.20*s,.178*s,.35*s,...at(0,-.017,1.05*s),hull,{rotY:heading});
  for(const side of [-1,1])
    b.sphere(.028*s,.028*s,.028*s,...at(side*(type==="hammerhead"?.54:.194)*s,.05,1.16*s),ink);
}
function sharkTank(b,p){
  const {w,d,h}=p,r=sharkTankRadius(p),base=sharkTankBase;
  fill(b,w,d,r,0,base-.105,"#22394d");
  fill(b,w-.07,d-.07,r-.031,base-.105,.103,"#457582");
  fill(b,w-.21,d-.21,r-.087,base-.003,.063,"#aebca4");
  const rock=["#739090","#658188","#879d97","#456b7a","#91a5a0"];
  // Dark rear depth bands leave the side glazing and whole front arc clear.
  if(!p.aeroPanoramic)for(let i=0;i<4;i++){
    const ht=(h-base-.27)/4;
    b.box(w-r*1.20,ht+.012,.16,0,base+ht*(i+.5),-d/2+.11,
      ["#2c516b","#315f79","#356b86","#43829b"][i],{glow:.37});
  }
  // Tiered rock outcrops against the deep background, a sandy channel in
  // the middle and low coral behind the three paths through the foreground.
  for(let i=0;i<30;i++){
    const s=(i<11?1.0:.52)+rand(i*5+7)*.67,x=(rand(i*27+37)-.5)*(w-1.5),
      z=i<11?-d*.42+rand(i*5)*.81:(rand(i*39+9)-.5)*(d-1.4);
    b.sphere(.60*s,.29*s,.44*s,x,base+.24*s,z,rock[i%5],{rotY:i*.68});
    if(i<11){
      b.sphere(.56*s,.24*s,.37*s,x+.24*s,base+.53*s,z-.15,rock[(i+1)%5],{rotY:i*.78});
      if(i%2===0)kelp(b,x-.21,base+.46*s,z+.18,.92+s*.54,i);
      else if(i%3===1)seaFan(b,x+.52,base+.29*s,z+.17,1.14,i,"#799ca6");
    }else if(i%3===0){
      if(i%2===0)tubeCoral(b,x,base+.16,z,.72+rand(i*83)*.33,i);
      else coral(b,x,base+.22,z,.63+rand(i*83)*.47,["#7995a2","#9bac9e","#a8a3bf","#c8a39a"][i%4],i+7);
    }
  }
  // Reading the display from the promenade: wide uninterrupted central
  // view, slender structural stations and a discreet scalloped light rim.
  ring(b,w,d,r,h-.195,.195,"#21374c",.144);
  ring(b,w+.011,d+.009,r,h-.051,.038,"#69aac4",.075);
  ring(b,w-.042,d-.040,r,base-.015,.060,"#82c6c7",.072);
  for(const [i,[x,z]] of plan(w-.09,d-.09,r-.049).entries()){
    if(i%3===0)b.box(.083,h-base-.175,.084,x,(h+base)*.5-.07,z,"#416676");
  }
  for(const x of [-w*.344,0,w*.344]){
    b.box(2.85,.225,.047,x,.255,d/2+.019,"#486e7b");
    b.box(2.62,.035,.031,x,.114,d/2+.051,"#76b6c1",{glow:.49});
  }
  if(!p.liveLandmark){
    staticShark(b,-w*.292,h*.49,d*.207,1.02,PI*.42,"blacktip");
    staticShark(b,w*.02,h*.65,-d*.103,1.36,-PI*.48,"sandbar");
    staticShark(b,w*.273,h*.46,d*.158,1.15,-PI*.62,"hammerhead");
    for(let i=0;i<29;i++){
      const x=(i%2?-w*.28:w*.23)+(rand(i*19+9)-.5)*3.47,z=(rand(i*31+53)-.5)*(d*.52);
      staticFish(b,x,1.59+rand(i*73)*.85,z,.59+rand(i*7+3)*.28,
        ["#b5d4cf","#a6c3cd","#b7c4ac"][i%3],i%2?1:-1);
    }
  }
}
function galleryPortal(b,p){
  const {w,d,h}=p,head=h-.48,depth=d*.93;
  for(const s of [-1,1]){
    b.box(.178,h-.42,depth,s*(w/2-.11),(h-.42)*.5,0,trim);
    b.box(.056,h-.70,.035,s*(w/2-.10),(h-.60)*.5,d*.53,"#8cb9b3");
    b.box(.083,.42,.042,s*(w/2-.092),2.73,d*.55,"#75bdcf",{glow:.48});
  }
  b.box(w,.44,depth,0,head-.12,0,"#304d64");
  b.box(w+.039,.077,d*.99,0,h-.34,.015,"#75a1a9");
  b.box(w-.155,.037,d*.91,0,head-.352,.025,"#b0dcc6",{glow:.66});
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
  for(const x of [-w*.24,w*.24]){
    b.box(.087,1.12,.090,x,.59,-.007,"#664e3b",{rotZ:x*.08});
    b.box(.022,.50,.025,x-.021,.40,d*.10,"#9b7757",{rotZ:x*.09});
  }
  b.box(w,.83,.084,0,h-.425,d*.06,"#645444");
  b.box(w-.12,.69,.033,0,h-.426,d*.06+.053,"#d2ddc2");
  for(let i=0;i<3;i++){
    b.box(w*.34,.035,.012,w*.19,h-.23-i*.106,d*.06+.076,"#507e87");
    b.box(w*.24,.025,.011,w*.24,h-.288-i*.106,d*.06+.077,"#82ae9f");
  }
  if(p.variant==="shark")staticShark(b,-w*.223,h-.41,d*.06+.111,.191,PI/2,"hammerhead");
  else staticFish(b,-w*.23,h-.40,d*.06+.137,.64,p.variant==="jelly"?"#c3a5dc":"#63a7ad",1);
  b.box(w*.85,.044,.019,0,h-.106,d*.06+.078,"#b6a672");
  for(const x of [-w*.442,w*.442])for(const y of [h-.74,h-.14])
    b.cyl(.022,.022,.015,x,y,d*.06+.102,"#b9a580",{rotX:PI/2});
}
function stand(b,p){
  const {w,d,h}=p;
  fill(b,w,d,.12,0,.10,ink);
  fill(b,w-.13,d-.14,.11,.10,h-.33,"#477479");
  fill(b,w+.02,d+.02,.13,h-.27,.085,"#c4d2b1");
  if(p.variant==="sharkTooth"){
    for(const x of [-.18,.04,.23]){
      b.cyl(.003,.106,.25,x,h-.115,0,"#e8dcb2",{rotZ:.21});
      b.box(.16,.035,.098,x,h-.225,.0,"#a59179");
    }
  }else if(p.variant==="shell"){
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
    case "aqSharkTank":sharkTank(b,p);break;
    case "aqGalleryPortal":galleryPortal(b,p);break;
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
function aquariumMotion(parent,props,aeroWave){
  const group=new THREE.Group();group.name="Deep End aquarium wildlife";parent.add(group);
  if(aeroWave)group.userData.aeroWildlife=true;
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
  const sharks=[],schools=[];
  const sharkBodyMat=mat("#ffffff",{vertexColors:true,side:THREE.DoubleSide});
  const sharkFins=["#708999","#869da8","#8ca7af"].map(c=>mat(c,{side:THREE.DoubleSide}));
  const sharkTip=mat("#374f63",{side:THREE.DoubleSide});
  const sharkBelly=mat("#c8d8d3");
  const schoolsilver=["#a9c4ce","#98bec7","#c2d0bd","#83aebe"]
    .map(c=>mat(c,{side:THREE.DoubleSide}));
  function hullGeometry(rings,topCol,sideCol){
    const top=new THREE.Color(topCol),side=new THREE.Color(sideCol),bottom=new THREE.Color("#d4ded0");
    const positions=[],rgb=[];
    const sections=10;
    function vertex(i,j,facet){
      const [z,rx,ry,cy]=rings[i], a=j*TAU/sections;
      positions.push(rx*Math.cos(a),cy+ry*Math.sin(a),z);
      const y=Math.sin(a),upper=Math.max(0,y),lower=Math.min(1,Math.max(0,(-y-.13)*1.40));
      const c=side.clone().lerp(top,upper).lerp(bottom,lower).multiplyScalar(facet);
      rgb.push(c.r,c.g,c.b);
    }
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<sections;j++){
      const light=.91+.09*Math.sin((j+.5)*TAU/sections+1.1);
      for(const [r,k] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]])vertex(r,k,light);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();
    return geo(g);
  }
  const sharkHulls=[
    hullGeometry([[-1.21,.052,.044,-.019],[-.91,.095,.109,-.025],[-.59,.205,.209,-.009],[-.16,.313,.318,.003],
      [.41,.310,.251,-.006],[.77,.254,.188,-.020],[1.026,.167,.104,-.041],[1.22,.01,.014,-.064]],
      "#4f708a","#849eaf"),
    hullGeometry([[-1.24,.066,.054,-.036],[-.91,.121,.120,-.039],[-.58,.219,.236,-.023],[-.07,.338,.324,-.003],
      [.43,.346,.278,.01],[.81,.287,.184,-.03],[1.11,.177,.105,-.072],[1.31,.007,.016,-.091]],
      "#688394","#9caeb4"),
    hullGeometry([[-1.18,.051,.045,-.024],[-.88,.083,.103,-.019],[-.54,.191,.186,-.025],[-.10,.272,.274,-.011],
      [.46,.265,.232,-.017],[.83,.197,.158,-.028],[1.03,.126,.095,-.041],[1.15,.007,.009,-.059]],
      "#67818f","#97adb8"),
  ];
  function plate(points,parent,color){
    const verts=[];
    for(let i=1;i<points.length-1;i++)verts.push(...points[0],...points[i],...points[i+1]);
    const def=geo(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(verts,3)));
    const o=new THREE.Mesh(def,color);parent.add(o);return o;
  }
  function shark(housing,p,index){
    const actor=new THREE.Group();housing.add(actor);
    actor.scale.setScalar([.98,1.29,1.10][index]);
    actor.name=["Blacktip reef shark","Sandbar shark","Smooth hammerhead"][index];
    actor.add(new THREE.Mesh(sharkHulls[index],sharkBodyMat));
    const tint=sharkFins[index],kind=index===2?"hammer":index===1?"sandbar":"blacktip";
    const dorsal=index===1?.924:index===2?.755:.736;
    plate([[0,.186,.49],[0,.267,.31],[0,dorsal,-.054],[0,.69,-.244],[0,.215,-.363]],actor,tint);
    if(index===0)plate([[0,.581,.091],[0,dorsal,-.054],[0,.69,-.244],[0,.556,-.193]],actor,sharkTip);
    plate([[0,.114,-.66],[0,.308,-.91],[0,.084,-1.033]],actor,tint);
    const wings=[];
    for(const s of [-1,1]){
      const wing=new THREE.Group();wing.position.set(s*.246,-.102,.40);actor.add(wing);wings.push(wing);
      plate([[0,0,.137],[s*.27,-.064,-.363],[s*.76,-.17,-.680],[s*.58,-.19,-.731],[0,-.023,-.219]],wing,tint);
      if(index===0)plate([[s*.55,-.137,-.57],[s*.76,-.17,-.68],[s*.58,-.19,-.731],[s*.41,-.115,-.529]],wing,sharkTip);
      plate([[s*.151,-.108,-.642],[s*.35,-.158,-.990],[s*.091,-.141,-.941]],actor,tint);
      const eye=new THREE.Mesh(eyeGeo,dark);
      eye.scale.set(.036,.034,.036);eye.position.set(s*(kind==="hammer"?.625:.220),.015,kind==="hammer"?1.093:.936);actor.add(eye);
      for(let g=0;g<5;g++){
        const slit=new THREE.Mesh(cube,dark);slit.scale.set(.009,.075-g*.004,.015);
        slit.position.set(s*(.286+g*.006),-.045,.62-g*.047);slit.rotation.x=.11+g*.035;actor.add(slit);
      }
    }
    if(kind==="hammer"){
      const top=new THREE.Mesh(bodyGeo,tint),lower=new THREE.Mesh(bodyGeo,sharkBelly);
      top.scale.set(.655,.148,.318);top.position.set(0,-.048,.984);
      lower.scale.set(.601,.053,.283);lower.position.set(0,-.131,.986);actor.add(top,lower);
    }
    const stalk=new THREE.Group(),fluke=new THREE.Group();actor.add(stalk);stalk.add(fluke);
    stalk.position.set(0,-.025,-1.16);fluke.position.z=-.184;
    const neck=new THREE.Mesh(bodyGeo,tint);neck.scale.set(.075,.078,.225);neck.position.z=-.123;stalk.add(neck);
    plate([[0,-.045,.105],[0,.122,.072],[0,.609,-.401],[0,.496,-.515],[0,.041,-.253],[0,-.432,-.427],[0,-.361,-.234]],fluke,tint);
    if(index===0)plate([[0,.427,-.280],[0,.609,-.401],[0,.496,-.515],[0,.333,-.411]],fluke,sharkTip);
    sharks.push({actor,stalk,fluke,wings,rx:p.w*[.36,.31,.312][index],rz:p.d*[.309,.235,.297][index],
      y:[1.65,2.31,1.29][index],angle:[.58,2.81,4.91][index],
      rate:[.157,-.121,.137][index],phase:index*2.66});
  }
  function school(housing,p,j){
    const group=new THREE.Group();housing.add(group);
    group.name=j?"Silversides":"Pilchard school";
    const members=[];
    for(let i=0;i<(j?11:17);i++){
      const s=.47+rand(i*31+j*5)*.21,f=fish(group,schoolsilver[(i+j)%schoolsilver.length],s,1);
      members.push({...f,x:(rand(i*13+7)-.5)*1.92,y:(rand(i*43+13)-.5)*.73,
        z:(rand(i*19+4)-.5)*2.8,phase:i*2.153});
    }
    schools.push({group,members,angle:.82+3.1*j,rate:j?-.225:.211,rx:p.w*(j?.214:.199),rz:p.d*(j?.272:.276),y:j?2.7:1.46});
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
    const isShark=p.type==="aqSharkTank",w=p.w-.03,d=p.d-.03,
      r=isShark?sharkTankRadius(p):Math.min(d*.37,w*.16),bottom=isShark?sharkTankBase:p.type==="aqDeepRayTank"?.41:.49;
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
    if(!aeroWave){
      const pShape=new THREE.Shape(plan(p.w-.45,p.d-.45,.41).map(([x,z])=>new THREE.Vector2(x,-z)));
      const g=geo(new THREE.ShapeGeometry(pShape));g.rotateX(-PI/2);
      const top=new THREE.Mesh(g,water);top.position.y=p.h-.125;top.renderOrder=4;housing.add(top);
    }
    for(let i=0;i<3;i++){
      const rgeo=geo(new THREE.RingGeometry(.74,.79,16)),rmat=mat("#cbefe2",{side:THREE.DoubleSide,transparent:true,opacity:.17,depthWrite:false});
      const ring=new THREE.Mesh(rgeo,rmat);ring.rotation.x=-PI/2;ring.position.set((i-1)*p.w*.18,p.h-.108,.12*(i%2));
      ring.renderOrder=5;housing.add(ring);ripples.push({ring,rmat,phase:i*2.04});
    }
  }
  for(const [index,p] of props.entries()){
    const type=p.type;
    if(!["aqGreatReefTank","aqDeepRayTank","aqTropicalTank","aqJellyTower","aqTouchPool","aqSharkTank"].includes(type))continue;
    const housing=new THREE.Group();group.add(housing);housing.position.set(p.x,p.y??0,p.z);housing.rotation.y=p.heading??0;
    if(type==="aqJellyTower"){
      if(!aeroWave)jellyTube(housing,p);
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
    // Tidal Wave builds a continuous curved shell in aquarium-aero-water.
    if(!aeroWave)glassBox(housing,p);
    if(type==="aqSharkTank"){
      for(let i=0;i<3;i++)shark(housing,p,i);
      school(housing,p,0);school(housing,p,1);
      for(let i=0;i<2;i++){
        const animal=ray(housing,1.37+i*.22,flipper,i);
        swimmers.push({...animal,rx:p.w*.255,rz:p.d*.243,phase:i*2.75+.44,
          base:.84+i*.16,range:.119,speed:.146+i*.024,index:i+index,ray:true});
      }
      continue;
    }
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
    for(const a of sharks){
      const th=a.angle+time*a.rate,dx=-Math.sin(th)*a.rx*a.rate,dz=Math.cos(th)*a.rz*a.rate;
      const p=time*2.64+a.phase;
      a.actor.position.set(Math.cos(th)*a.rx,a.y+.199*Math.sin(th*1.75+a.phase),Math.sin(th)*a.rz);
      a.actor.rotation.set(.046*Math.cos(th*1.75+a.phase),Math.atan2(dx,dz)+.040*Math.sin(p),
        Math.sign(a.rate)*(.093+.047*Math.sin(th*2)), "YXZ");
      a.stalk.rotation.y=.233*Math.sin(p);
      a.fluke.rotation.y=.215*Math.sin(p-.91);
      a.wings[0].rotation.z=.043*Math.sin(p*.48);
      a.wings[1].rotation.z=-.048*Math.sin(p*.51+.7);
    }
    for(const s of schools){
      const a=s.angle+time*s.rate,dx=-Math.sin(a)*s.rx*s.rate,dz=Math.cos(a)*s.rz*s.rate;
      s.group.position.set(Math.cos(a)*s.rx,s.y+Math.sin(a*1.5)*.191,Math.sin(a)*s.rz);
      s.group.rotation.y=Math.atan2(dx,dz);
      for(const f of s.members){
        const q=time*5.1+f.phase;
        f.actor.position.set(f.x+.065*Math.sin(q*.50),f.y+.081*Math.cos(q*.63),f.z+.126*Math.sin(q*.56));
        f.actor.rotation.y=.15*Math.sin(q*.80);
        f.tail.rotation.y=.50*Math.sin(q);
      }
    }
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
  return (plan.exterior?.presetKey==="deepEndAquarium"||plan.aeroWave)?aquariumMotion(parent,props,plan.aeroWave):null;
}
