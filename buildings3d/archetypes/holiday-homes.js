// Christmas in Vice ’26 • two collectible buildings authored at game-world scale.
// +Z is the frontage. Palette-tinted solids are merged at build time; the
// glazing and colored lantern glass keep their own dusk-responsive materials.
import * as THREE from "three";
import { createPixelMaterial } from "../textures.js";

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const TAU=2*Math.PI;
const palette={
  cream:"#f4ddba", milk:"#fff1ce", shade:"#d9bfa0", coral:"#be5150", red:"#ab2d39",
  berry:"#852c3d", cedar:"#926246", brass:"#cc9c5e", gold:"#f3c779", iron:"#3e4b49",
  spruce:"#285950", leaf:"#497956", jade:"#73a08b", roof:"#608b82", seam:"#496e68",
  glass:"#436775", sky:"#77969c", amber:"#efb671", paper:"#f3cf94", soil:"#795743",
};

// Fixed palette and shared primitives; every batch owns its finished GPU buffers.
function workshop(name){
  const group=new THREE.Group();group.name=name;
  const bins=new Map(),prims=new Map(),colors=new Map(),resources=[];
  const primitive=(key,make)=>{if(!prims.has(key))prims.set(key,make());return prims.get(key);};
  const cube=primitive("cube",()=>new THREE.BoxGeometry(1,1,1));
  const egg=primitive("gem",()=>new THREE.IcosahedronGeometry(1,0));
  const base=(c)=>{let v=colors.get(c);if(!v){v=new THREE.Color(palette[c]||c);colors.set(c,v);}return v;};
  function bucket(glow,c){
    const k=glow?c:"body";
    if(!bins.has(k))bins.set(k,{p:[],n:[],c:[],i:[],glow});
    return bins.get(k);
  }
  function put(geo,c,pos,scale=[1,1,1],rot=null,glow=false){
    const b=bucket(glow,c), rgb=base(c),m=new THREE.Matrix4().compose(V(...pos),
      rot?.isQuaternion?rot:new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot||[0,0,0]))),V(...scale));
    const nm=new THREE.Matrix3().getNormalMatrix(m),v=new THREE.Vector3();
    const P=geo.getAttribute("position"),N=geo.getAttribute("normal"),off=b.p.length/3;
    for(let i=0;i<P.count;i++){
      v.fromBufferAttribute(P,i).applyMatrix4(m);b.p.push(v.x,v.y,v.z);
      v.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();b.n.push(v.x,v.y,v.z);b.c.push(rgb.r,rgb.g,rgb.b);
    }
    if(geo.index)for(const i of geo.index.array)b.i.push(off+i);
    else for(let i=0;i<P.count;i++)b.i.push(off+i);
  }
  function box(x,y,z,w,h,d,c,rot,glow){put(cube,c,[x,y,z],[w,h,d],rot,glow);}
  function gem(x,y,z,w,h,d,c,glow=false){put(egg,c,[x,y,z],[w,h,d],null,glow);}
  function cyl(x,y,z,r1,r2,h,c,n=8,rot=null,glow=false){
    const g=primitive(`c:${r1}:${r2}:${h}:${n}`,()=>new THREE.CylinderGeometry(r1,r2,h,n));
    put(g,c,[x,y,z],[1,1,1],rot,glow);
  }
  function beam(a,b,r,c,n=5,glow=false){
    const dir=V(...b).sub(V(...a)),len=dir.length();if(len<1e-6)return;
    const q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize());
    const g=primitive("rod"+n,()=>new THREE.CylinderGeometry(1,1,1,n));
    put(g,c,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[r,len,r],q,glow);
  }
  function face(coords,c,glow=false){
    const g=new THREE.BufferGeometry(),pos=[];
    for(let t=1;t<coords.length-1;t++)pos.push(...coords[0],...coords[t],...coords[t+1]);
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();put(g,c,[0,0,0],[1,1,1],null,glow);g.dispose();
  }
  function finish(){
    for(const [k,b] of bins){
      const g=new THREE.BufferGeometry();
      for(const [key,arr] of [["position",b.p],["normal",b.n],["color",b.c]])g.setAttribute(key,new THREE.Float32BufferAttribute(arr,3));
      g.setIndex(b.i);g.computeBoundingSphere();
      const m=createPixelMaterial("#ffffff",{vertexColors:true,side:THREE.DoubleSide});
      if(b.glow){m.emissive.copy(base(k));m.emissiveIntensity=.26;m.userData.nightGlow={intensity:1.1,seed:26,flicker:false};}
      const mesh=new THREE.Mesh(g,m);mesh.castShadow=!b.glow;mesh.receiveShadow=!b.glow;mesh.name=b.glow?"Holiday glass: "+k:"Authored architecture and fittings";
      group.add(mesh);resources.push(g,m);
    }
    for(const g of prims.values())g.dispose();
    let disposed=false;
    return {group,dispose(){if(disposed)return;disposed=true;group.removeFromParent();for(const r of resources)r.dispose();group.clear();}};
  }
  return {group,box,gem,cyl,beam,face,finish};
}

function gable(g,x,z,w,d,eave,rise,front,p){
  // Local u spans the ridge; v runs from one eave to the other.
  const pt=(u,y,v)=>front?[x+v,y,z+u]:[x+u,y,z+v];
  for(const s of [-1,1])g.face([pt(s*w/2,eave,-d/2),pt(s*w/2,eave,d/2),pt(s*w/2,eave+rise,0)],p.wall);
  const over=.24,edge=d/2+over,low=eave-over*rise/(d/2);
  for(const s of [-1,1]){
    const u=w/2+.26;
    g.face([pt(-u,eave+rise,0),pt(u,eave+rise,0),pt(u,low,s*edge),pt(-u,low,s*edge)],p.roof);
    g.beam(pt(-u,low,s*edge),pt(u,low,s*edge),.085,p.trim,4);
    for(const j of [-1,1])g.beam(pt(j*u,eave+rise,0),pt(j*u,low,s*edge),.095,p.trim,4);
    const count=Math.round(w/.65);
    for(let i=1;i<count;i++){const k=(i/count-.5)*2*u;g.beam(pt(k,eave+rise+.025,0),pt(k,low+.025,s*edge),.021,p.seam,4);}
  }
  g.beam(pt(-w/2-.29,eave+rise,0),pt(w/2+.29,eave+rise,0),.095,p.seam,6);
}

function windowFrame(g,x,y,z,w,h,side=0,warm=false){
  const P=(u,yy,v)=>[x+u*Math.cos(side)+v*Math.sin(side),y+yy,z-u*Math.sin(side)+v*Math.cos(side)];
  const b=(u,yy,v,ww,hh,dd,c,light)=>g.box(...P(u,yy,v),ww,hh,dd,c,[0,side,0],light);
  b(0,0,0,w+.17,h+.17,.11,"iron");b(0,0,.073,w,h,.06,warm?"paper":"glass",warm);
  b(0,0,.118,.068,h,.046,"milk");b(0,h*.22,.117,w,.055,.045,"milk");
  b(0,-h/2-.11,.095,w+.29,.10,.23,"shade");
}
function wreath(g,x,y,z,r){
  for(let i=0;i<14;i++){
    const a=i*TAU/14;g.gem(x+Math.cos(a)*r,y+Math.sin(a)*r,z,r*.34,r*.33,r*.25,i%3?"spruce":"leaf");
    if(i%3===1)g.gem(x+Math.cos(a)*r,y+Math.sin(a)*r,z+r*.20,r*.13,r*.13,r*.10,"coral");
  }
  for(const s of [-1,1])g.face([[x,y-r*.75,z+.07],[x+s*.50*r,y-r*.72,z+.08],[x+s*.40*r,y-r*1.23,z+.08]],"red");
}
function poinsettia(g,x,y,z,s){
  g.cyl(x,y+.26*s,z,.32*s,.23*s,.52*s,"cedar",7);
  g.cyl(x,y+.50*s,z,.34*s,.32*s,.13*s,"shade",7);
  for(let i=0;i<7;i++){
    const a=i*TAU/7;
    g.gem(x+Math.cos(a)*.20*s,y+.64*s,z+Math.sin(a)*.20*s,.22*s,.14*s,.21*s,"leaf");
    g.gem(x+Math.cos(a+.22)*.14*s,y+.80*s,z+Math.sin(a+.22)*.14*s,.16*s,.12*s,.13*s,i%2?"coral":"red");
  }
  g.gem(x,y+.88*s,z,.085*s,.08*s,.085*s,"gold");
}
function strand(g,a,b,count,sag,colors){
  const point=t=>a.map((v,k)=>v+(b[k]-v)*t-(k===1?sag*4*t*(1-t):0));
  let prior=point(0);
  for(let i=1;i<=count;i++){
    const p=point(i/count);g.beam(prior,p,.022,"iron",4);
    const q=point((i-.5)/count);g.box(q[0],q[1]-.038,q[2],.047,.09,.05,"iron");
    g.gem(q[0],q[1]-.13,q[2],.082,.12,.082,colors[(i-1)%colors.length],true);prior=p;
  }
}
function ribbonPost(g,x,y,z,h,r){
  // Helical painted ribbon around a faceted porch pillar, not a stack of rings.
  g.cyl(x,y+h/2,z,r,r,h,"milk",12);
  const rad=r+.012,turns=2.4,steps=42,band=.39;
  const point=(t,angle)=>[x+rad*Math.cos(TAU*t*turns+angle),y+t*h,z+rad*Math.sin(TAU*t*turns+angle)];
  // Three angular panels keep the ribbon outside the cylinder, including
  // between its vertices; one wide chord would sink into the white column.
  for(let i=0;i<steps;i++)for(let j=0;j<3;j++){
    const a=TAU*band*j/3,b=TAU*band*(j+1)/3;
    g.face([point(i/steps,a),point((i+1)/steps,a),point((i+1)/steps,b),point(i/steps,b)],"red");
  }
  for(const py of [y+.07,y+h-.07])g.box(x,py,z,r*2.7,.14,r*2.7,"red");
}

function candyBungalow(){
  const g=workshop("Candy Cane Bungalow"),{box,cyl,beam,face,gem}=g;
  g.group.userData.parking={kind:"garage",capacity:1,x:-4.72,z:2.2};
  // Living wing, little washhouse garage, a recessed gallery connecting them.
  box(.9,.17,-.73,7.5,.34,6.3,"shade");box(.9,1.72,-.73,7.35,2.84,6.14,"cream");
  box(-4.72,.12,-1.16,3.93,.24,5.65,"shade");box(-4.72,1.40,-1.16,3.84,2.59,5.52,"cream");
  box(-2.69,1.64,-1.15,.46,2.45,4.7,"berry");
  const roof={wall:"milk",roof:"roof",seam:"seam",trim:"red"};
  gable(g,.9,-.73,7.35,6.14,3.15,1.53,false,roof);
  gable(g,-4.72,-1.16,5.52,3.84,2.70,1.02,true,roof);
  // Enclosed gabled bays project past the long main ridge; front porch fits between.
  box(3.17,1.72,2.23,2.92,2.82,2.36,"cream");gable(g,3.17,2.23,2.36,2.92,3.14,1.42,true,roof);
  for(let k=0;k<9;k++){
    const y=.55+k*.295;
    box(.9,y,2.367,7.34,.049,.044,"shade");
    box(3.17,y,3.437,2.89,.049,.044,"shade");
    box(4.603,y,-.73,.044,.049,6.10,"shade");
    box(.9,y,-3.825,7.31,.049,.044,"shade");
  }
  for(const x of [-2.70,4.51])box(x,1.75,2.365,.12,2.83,.09,"milk");
  // Open-air low porch with carved knee braces and two barber-pole columns.
  box(-.53,.28,3.10,4.19,.30,1.71,"cedar");box(-.53,.47,3.10,4.22,.11,1.75,"shade");
  box(-1.42,.11,4.26,1.53,.22,.56,"shade");box(-1.42,.26,3.97,1.53,.20,.45,"cream");
  const yBack=3.00,yFront=2.61,zb=2.18,zf=4.20,xl=-2.84,xr=1.69;
  face([[xl,yBack,zb],[xr,yBack,zb],[xr,yFront,zf],[xl,yFront,zf]],"roof");
  box(-.575,yFront-.02,zf,xr-xl,.15,.14,"red");
  for(const x of [-2.53,1.38]){
    ribbonPost(g,x,.51,3.88,2.03,.105);
    for(const s of [-1,1])beam([x,2.21,3.88],[x+s*.31,2.53,3.88],.061,"milk",4);
    beam([x,2.15,3.88],[x,2.65,3.45],.07,"milk",4);
  }
  strand(g,[-2.58,2.56,4.18],[1.47,2.56,4.18],12,.12,["gold"]);
  for(const x of [-2.45,-.61,.38,1.33])box(x,.97,3.82,.066,.91,.075,"milk");
  for(const [x,w] of [[-2.39,.34],[.35,1.93]]){
    box(x,1.42,3.82,w,.095,.12,"coral");
    box(x,.75,3.82,w,.07,.085,"milk");
    const n=Math.floor(w/.22);
    for(let i=0;i<n;i++)box(x-w/2+(i+.5)*w/n,1.06,3.82,.044,.61,.055,"milk");
  }
  box(-1.46,1.58,2.39,1.21,2.13,.09,"milk");box(-1.46,1.55,2.46,1.01,1.99,.087,"red");
  box(-1.46,1.96,2.523,.68,.52,.033,"glass");wreath(g,-1.46,1.69,2.60,.245);
  box(-1.11,1.43,2.55,.08,.075,.085,"gold");
  windowFrame(g,.44,1.68,2.38,1.43,1.10,0,true);
  windowFrame(g,3.17,1.72,3.47,1.72,1.27,0,true);
  for(const x of [1.99,4.35]){
    box(x,1.72,3.47,.29,1.40,.095,"spruce");
    for(let j=0;j<5;j++)box(x,1.23+j*.22,3.54,.24,.046,.043,"jade");
  }
  // A red-and-cream pinwheel oculus above the bay.
  cyl(3.17,3.60,3.48,.42,.42,.10,"coral",16,[Math.PI/2,0,0]);
  for(let i=0;i<8;i++){
    const a=i*TAU/8, r=.33;face([[3.17,3.60,3.543],[3.17+r*Math.cos(a),3.60+r*Math.sin(a),3.543],
      [3.17+r*Math.cos(a+.41),3.60+r*Math.sin(a+.41),3.543]],"milk");
  }
  for(const z of [-2.48,-.54,1.27])windowFrame(g,4.60,1.75,z,1.06,1.04,Math.PI/2);
  for(const x of [-1.65,.60,3.03])windowFrame(g,x,1.7,-3.83,1.28,1.03,Math.PI);
  // The back of the workshop has a glazed service door and a high vent.
  box(-4.52,1.16,-3.948,1.07,2.08,.10,"milk");
  box(-4.52,1.16,-4.013,.89,1.90,.055,"seam");
  box(-4.52,1.56,-4.051,.58,.56,.035,"glass");
  box(-4.22,1.15,-4.07,.083,.08,.05,"brass");
  box(-4.52,.12,-4.21,1.20,.20,.58,"shade");
  box(-4.66,2.97,-3.989,.66,.30,.080,"spruce");
  for(let j=0;j<3;j++)box(-4.66,2.87+.085*j,-4.043,.57,.031,.046,"jade");
  windowFrame(g,-6.675,1.78,-.8,1.28,.85,-Math.PI/2);
  // Garage door and matching basketweave ribbon on the gable.
  box(-4.72,1.23,1.63,3.17,2.29,.10,"spruce");
  for(let r=0;r<4;r++)box(-4.72,.42+r*.50,1.70,2.98,.451,.04,"jade");
  for(const x of [-5.68,-5.04,-4.40,-3.76])box(x,1.98,1.733,.48,.26,.035,"glass");
  wreath(g,-4.72,3.11,1.70,.30);
  box(-4.72,.031,4.45,3.34,.062,5.77,"#c4b39b");
  for(const z of [3.32,5.16,6.99])box(-4.72,.067,z,3.32,.012,.025,"#a29888");
  for(let i=0;i<4;i++)box(-1.43,.045,4.78+i*.60,1.31,.07,.50,i%2?"shade":"cream");
  for(const x of [-2.68,1.45,4.50])poinsettia(g,x,0,4.04,.83);
  // Compact coastal front bed; palm-like fan leaves instead of snow or northern firs.
  box(3.19,.095,3.93,2.70,.19,.57,"soil");
  for(const x of [2.42,3.18,3.96])for(let i=0;i<7;i++){
    const a=TAU*i/7;face([[x-.08,.17,3.91],[x+Math.cos(a)*.36,.68+(i%2)*.15,3.91+Math.sin(a)*.29],[x+.10,.17,3.91]],i%2?"leaf":"jade");
  }
  // A small masonry flue and a copper rain chain make the reverse view read.
  box(2.84,3.85,-2.36,.64,1.77,.62,"coral");box(2.84,4.76,-2.36,.81,.16,.79,"milk");
  for(let j=0;j<5;j++)box(2.84,3.62+j*.22,-2.04,.62,.025,.025,"shade");
  for(let j=0;j<9;j++)gem(4.72,2.83-j*.26,-3.44,.069,.108,.07,"brass");
  cyl(4.72,.37,-3.44,.28,.23,.72,"seam",9);
  return g.finish();
}

function hideout(){
  const g=workshop("Santa’s Hideout"),{box,cyl,beam,gem,face}=g;
  g.group.userData.parking={kind:"outdoor",capacity:1,x:-3.10,z:4.81};
  // A hand-built, riveted canned-ham trailer. The shell is lofted through
  // sections rather than a box, with rolled shoulders, raked nose and belly.
  const xs=[[-4.56,.48,.38],[-4.34,.76,.16],[-3.94,.96,.03],[-3.51,1,0],[3.45,1,0],[3.95,.95,.04],[4.32,.71,.18],[4.43,.46,.34]];
  const rings=xs.map(([x,s,off])=>[
    [x,.59+off,-1.30*s],[x,.82+off,-1.49*s],[x,2.58-off,-1.49*s],[x,2.89-off,-1.33*s],[x,3.035-off,-.88*s],
    [x,3.065-off,.86*s],[x,2.92-off,1.32*s],[x,2.61-off,1.49*s],[x,.82+off,1.49*s],[x,.59+off,1.30*s]
  ]);
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<10;j++){
    const k=(j+1)%10;
    face([rings[i][j],rings[i+1][j],rings[i+1][k],rings[i][k]],["iron","#92b8a8","#bec7af","#c1c3ac","#c5bea2","#bfbca4","#afc5b1","#a9c4ac","#769d8e","iron"][j]);
  }
  for(const row of [rings[0],rings.at(-1)])face(row,"#a1b9a7");
  // Hand-folded accent stripe follows the changing width and slopes at both ends.
  for(const side of [-1,1])for(let i=0;i<xs.length-1;i++){
    const strip=(j,y,offset)=>[xs[j][0],y+xs[j][2]*.4,side*(1.49*xs[j][1]+offset)];
    for(const [y,h,c] of [[1.14,.29,"#497f79"],[1.46,.075,"milk"],[1.56,.038,"coral"]])
      face([strip(i,y,.014),strip(i+1,y,.014),strip(i+1,y+h,.014),strip(i,y+h,.014)],c);
  }
  for(const x of [-3.44,-2.52,-1.55,-.55,.52,1.57,2.65,3.40]){
    for(const s of [-1,1]){
      beam([x,.86,s*1.502],[x,2.55,s*1.502],.016,"#83a293",4);
      for(const y of [1.02,2.45])gem(x,y,s*1.526,.026,.025,.015,"shade");
    }
  }
  // Twin axles, tongue, jack and service door make the chassis legible in a turntable.
  for(const x of [-1.65,-.56])for(const s of [-1,1]){
    cyl(x,.50,s*1.31,.48,.48,.29,"#3e4140",12,[Math.PI/2,0,0]);
    cyl(x,.50,s*1.48,.23,.23,.055,"shade",10,[Math.PI/2,0,0]);
    cyl(x,.50,s*1.52,.09,.09,.06,"iron",8,[Math.PI/2,0,0]);
  }
  box(-1.09,.97,1.51,2.29,.12,.18,"seam");
  for(const s of [-1,1])beam([3.94,.59,s*.93],[5.53,.43,0],.08,"iron",5);
  cyl(5.30,.25,0,.07,.07,.48,"brass");box(5.30,.04,0,.31,.075,.27,"iron");
  cyl(4.79,.87,0,.25,.25,.64,"cream",10);gem(4.79,1.20,0,.26,.145,.26,"cream");
  box(.80,1.52,1.53,1.02,1.87,.09,"spruce");box(.80,1.53,1.59,.91,1.75,.064,"cream");
  box(.80,1.91,1.635,.55,.47,.041,"glass");box(1.13,1.46,1.657,.08,.06,.06,"brass");
  wreath(g,.80,1.61,1.70,.19);
  for(const [x,w] of [[-2.75,1.24],[-1.10,1.56],[2.55,1.05]])windowFrame(g,x,2.07,1.525,w,.70,0,x!==2.55);
  for(const x of [-2.77,-.43,2.39])windowFrame(g,x,1.99,-1.517,1.10,.71,Math.PI);
  box(4.42,1.77,.03,.08,.58,.76,"spruce");
  for(let k=0;k<4;k++)box(4.475,1.54+k*.14,.03,.051,.040,.63,"jade");
  // Red and faded cream scalloped Florida awning, on a real wood-deck stoop.
  box(1.24,.42,2.27,3.65,.20,1.55,"cedar");
  for(let i=0;i<11;i++)box(-.43+i*.33,.535,2.27,.303,.047,1.56,i%3?"#ba9265":"#b08054");
  for(const x of [-.37,2.86])for(const z of [1.73,2.93])box(x,.20,z,.14,.40,.15,"iron");
  box(.81,.12,3.38,1.12,.24,.58,"cedar");box(.81,.32,3.14,1.16,.19,.42,"shade");
  const awLeft=-.74,awRight=3.17,awBack=1.40,awFront=3.22,hi=2.93,lo=2.53;
  for(let i=0;i<11;i++){
    const x0=awLeft+(awRight-awLeft)*i/11, x1=x0+(awRight-awLeft)/11,c=i%3===0?"coral":i%3===1?"cream":"#be7a62";
    face([[x0,hi,awBack],[x1,hi,awBack],[x1,lo,awFront],[x0,lo,awFront]],c);
    face([[x0,lo,awFront],[x1,lo,awFront],[x1,lo-.14,awFront],[(x0+x1)/2,lo-.21,awFront],[x0,lo-.14,awFront]],c);
  }
  for(const x of [-.50,2.94]){
    beam([x,.53,2.92],[x,2.53,3.12],.052,"brass",6);
    beam([x,1.99,3.07],[x,2.65,2.52],.03,"iron",5);
  }
  const glass=["#ee6e6f","#e5bc65","#6fbdbc","#cca3ca"];
  strand(g,[-4.17,2.76,1.40],[-.52,2.86,1.50],9,.20,glass);
  strand(g,[-.65,2.35,3.24],[3.12,2.35,3.24],10,.13,glass);
  strand(g,[-4.00,2.85,-1.41],[3.95,2.85,-1.41],16,.13,glass);
  // Christmas flamingo roof sculpture: a raised knee, crooked neck, bent beak, stocking cap.
  const fx=-2.50,fy=3.04,fz=-.03;
  for(const s of [-1,1]){
    beam([fx+s*.18,fy,fz],[fx+s*.16,fy+.43,fz+.03],.039,"brass",5);
    beam([fx+s*.16,fy+.43,fz+.03],[fx+s*.12,fy+.65,fz],.044,"coral",5);
  }
  gem(fx,fy+.74,fz,.63,.30,.29,"#dd777e");gem(fx-.06,fy+.78,fz+.18,.48,.20,.13,"#ec9290");
  beam([fx+.31,fy+.80,fz],[fx+.53,fy+1.05,fz],.105,"#ed9696",7);
  beam([fx+.53,fy+1.05,fz],[fx+.41,fy+1.42,fz],.087,"#ed9696",7);
  gem(fx+.48,fy+1.47,fz,.23,.18,.17,"#ee9b98");gem(fx+.68,fy+1.40,fz,.17,.11,.11,"milk");
  gem(fx+.78,fy+1.33,fz,.095,.13,.089,"iron");gem(fx+.54,fy+1.50,fz+.146,.034,.033,.028,"iron");
  cyl(fx+.44,fy+1.61,fz,.18,.19,.08,"milk",8);
  cyl(fx+.39,fy+1.77,fz,.025,.18,.31,"red",8,[0,0,.29]);
  gem(fx+.31,fy+1.92,fz,.075,.074,.075,"milk");
  // Rooftop vent, period stripe and small repair patch on the service flank.
  box(1.66,3.16,-.21,1.05,.24,.73,"cream");
  for(let i=0;i<5;i++)box(1.27+i*.19,3.296,-.21,.06,.035,.54,"iron");
  box(-2.56,1.14,-1.517,.70,.25,.037,"#a2ab99",[0,0,.03]);
  // Visible gravel parking for a full car, tire tracks and worn wooden sleepers.
  box(-3.16,.028,4.74,3.48,.056,5.68,"#ad9f8a");
  for(const x of [-3.94,-2.38])for(let i=0;i<5;i++)box(x+.018*Math.sin(i),.064,2.77+i*.86,.27,.019,.63,"#a0917e");
  // Two meandering rows of light shell grit make the pad read as gravel,
  // not a second concrete driveway, without touching the usable car space.
  for(let i=0;i<34;i++){
    const x=-4.79+3.15*((i*.6180339)%1),z=2.11+5.24*((i*.4142136)%1);
    face([[x,.059,z],[x+.045+(i%4)*.017,.059,z+.018],[x+.02,.059,z+.052+(i%3)*.012]],i%3?"#c7baa6":"#978d7e");
  }
  for(const x of [-4.98,-1.35])box(x,.084,4.75,.14,.15,5.75,"cedar");
  for(let i=0;i<7;i++)box(.80+.08*Math.sin(i),.035,3.87+i*.57,.81,.065,.41,i%2?"shade":"#af9b7a");
  const gift=(x,z,w,h,d,c,rib,y=.565)=>{
    box(x,y+h/2,z,w,h,d,c);box(x,y+h/2,z,.095,h+.018,d+.015,rib);box(x,y+h+.014,z,w+.008,.034,.095,rib);
    for(const s of [-1,1])gem(x+s*.072,y+h+.068,z,.086,.055,.065,rib);
  };
  gift(2.43,2.62,.58,.40,.47,"spruce","coral");
  gift(2.73,2.30,.36,.29,.33,"coral","gold");
  poinsettia(g,-.22,.55,2.62,.57);
  // Curved shepherd's crook in sand with a tin bell lantern, beside the path.
  beam([1.79,.05,4.46],[1.79,1.55,4.46],.052,"red",8);
  for(let i=0;i<5;i++){
    const a=i*Math.PI/5,b=(i+1)*Math.PI/5;
    beam([1.56+.23*Math.cos(a),1.55+.23*Math.sin(a),4.46],[1.56+.23*Math.cos(b),1.55+.23*Math.sin(b),4.46],.053,i%2?"milk":"red",7);
  }
  cyl(1.33,1.43,4.46,.06,.16,.20,"gold",8,null,true);
  return g.finish();
}

export function buildHolidayHome(id){
  if(id==="xmas-candy-bungalow")return candyBungalow();
  if(id==="xmas-santas-hideout")return hideout();
  throw new RangeError("Unknown holiday home: "+id);
}
