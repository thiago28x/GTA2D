// Christmas in Vice '26. Collector coachwork; shared showroom and road detail levels.
// Local +X is the nose. Rigid hand-built details share a few vertex-colour batches.
import * as THREE from "three";
import { buildShowCar, disposeShowMeshes } from "./show-models/coachwork.js";

const V = (x,y,z) => new THREE.Vector3(x,y,z);
const M = (a,b,t) => a+(b-a)*t;
const TAU = 2*Math.PI;
const finish = {metalness:.28,roughness:.33,clearcoat:.61,clearcoatRoughness:.27};
const options = { accent:"stock",brakes:"stock",camber:"stock",diameter:"stock",hood:"stock",kit:"stock",rim:"stock",tires:"stock",vinyl:"stock",wing:"stock" };
const types = {
  satin: {roughness:.78,metalness:.03},
  metal: {roughness:.34,metalness:.43},
  paint: {roughness:.33,metalness:.22},
  glass: {roughness:.22,metalness:.30},
};
function workshop(parent,road=false) {
  const batches=new Map(), pos=V(0,0,0), norm=V(0,0,0), m4=new THREE.Matrix4(), n3=new THREE.Matrix3();
  const col=new THREE.Color(), unit=V(1,1,1), yAxis=V(0,1,0);
  function add(geo,tone,kind="satin",at=[0,0,0],rotation=[0,0,0],scale=unit) {
    const b=batches.get(kind)??{p:[],n:[],c:[],idx:[]};
    batches.set(kind,b);
    const q=rotation.isQuaternion?rotation:new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation));
    m4.compose(V(...at),q,scale);n3.getNormalMatrix(m4);col.set(tone);
    const base=b.p.length/3, attr=geo.attributes.position,n=geo.attributes.normal;
    for(let i=0;i<attr.count;i++) {
      pos.fromBufferAttribute(attr,i).applyMatrix4(m4);norm.fromBufferAttribute(n,i).applyNormalMatrix(n3);
      b.p.push(pos.x,pos.y,pos.z);b.n.push(norm.x,norm.y,norm.z);b.c.push(col.r,col.g,col.b);
    }
    if(geo.index){for(const i of geo.index.array)b.idx.push(base+i);}
    else for(let i=0;i<attr.count;i++)b.idx.push(base+i);
    geo.dispose();
  }
  function poly(points,tone,kind) {
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(points.flat(),3));
    const indices=[];for(let i=1;i<points.length-1;i++)indices.push(0,i,i+1);
    g.setIndex(indices);g.computeVertexNormals();add(g,tone,kind);
  }
  const box=(at,size,tone,kind,rot=[0,0,0])=>add(new THREE.BoxGeometry(...size),tone,kind,at,rot);
  const orb=(at,size,tone,kind)=>add(new THREE.SphereGeometry(1,road?6:10,road?4:7),tone,kind,at,[0,0,0],V(...size));
  function rod(a,b,r,tone,kind,r2=r) {
    const A=V(...a),B=V(...b),u=B.clone().sub(A),q=new THREE.Quaternion().setFromUnitVectors(yAxis,u.clone().normalize());
    add(new THREE.CylinderGeometry(r2,r,u.length(),road?5:7),tone,kind,A.add(B).multiplyScalar(.5).toArray(),q);
  }
  const line=(points,r,tone,kind)=>points.slice(1).forEach((p,i)=>rod(points[i],p,r,tone,kind));
  const ring=(at,r,t,tone,kind,rot=[0,0,0])=>add(new THREE.TorusGeometry(r,t,road?3:5,road?12:28),tone,kind,at,rot);
  function bake(name) {
    const group=new THREE.Group();group.name=name;
    for(const [kind,b] of batches) {
      const g=new THREE.BufferGeometry();
      for(const [k,arr] of [["position",b.p],["normal",b.n],["color",b.c]])g.setAttribute(k,new THREE.Float32BufferAttribute(arr,3));
      g.setIndex(b.idx);g.computeBoundingSphere();
      const mat=kind.startsWith("lit")?new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false}):
        new THREE.MeshStandardMaterial({...types[kind],side:THREE.DoubleSide,vertexColors:true});
      const mesh=new THREE.Mesh(g,mat);mesh.castShadow=!kind.startsWith("lit");mesh.receiveShadow=true;mesh.name=name+" / "+kind;group.add(mesh);
    }
    parent.add(group);return group;
  }
  return {add,poly,box,orb,rod,line,ring,bake};
}

function plate(text) {
  const can=document.createElement("canvas");can.width=192;can.height=72;
  const c=can.getContext("2d");
  c.fillStyle="#f4e7bb";c.fillRect(0,0,192,72);c.strokeStyle="#b79d60";c.lineWidth=5;c.strokeRect(4,4,184,64);
  c.textAlign="center";c.fillStyle="#225346";c.font="bold 11px monospace";c.fillText("VICE KEY   •   2026",96,18);
  c.font="bold 37px monospace";c.fillText(text,96,54);
  const tex=new THREE.CanvasTexture(can);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}

// Panel-matched hand lining; both flanks remain symmetrical without mirrored lettering.
function coachLines(c,_style,_accent,_num,panel) {
  const path=(points,tone,weight)=>{
    c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);
    c.lineWidth=weight;c.strokeStyle=tone;c.stroke();
  };
  if(panel.name==="roof"){
    c.fillStyle="#eee2c9";c.fillRect(0,0,100,50);
    for(const x of [11,88]){c.fillStyle="#d0b895";c.fillRect(x,0,.55,50);}
    for(const z of [5,44]){c.fillStyle="#dac7a7";c.fillRect(12,z,76,.24);}
    return;
  }
  if(panel.name==="side"){
    c.fillStyle="#064d40";c.fillRect(0,12,100,15);
    for(const x of [0,100]){
      c.save();c.translate(x,0);if(x)c.scale(-1,1);
      c.fillStyle="#247365";c.beginPath();c.moveTo(0,11);c.lineTo(42,12);c.lineTo(29,17);c.lineTo(6,24);c.lineTo(0,26);c.fill();
      path([[0,10.6],[35,11.3],[45,12.3],[29,18.1],[0,27.2]],"#d6ad62",.54);
      path([[0,12.6],[25,13.5],[31,14.5],[19,18.6],[0,23.7]],"#85b99e",.45);
      c.restore();
    }
    return;
  }
  // Paired scallops and diamond pinstripe on hood and deck.
  for(const s of [-1,1]){
    c.save();c.translate(50,0);c.scale(s,1);
    c.beginPath();c.moveTo(2,6);c.bezierCurveTo(13,18,25,16,38,5);c.bezierCurveTo(31,25,18,39,2,44);c.bezierCurveTo(20,28,20,19,2,6);c.fillStyle="#176456";c.fill();
    c.lineWidth=.8;c.strokeStyle="#deb86e";c.stroke();
    c.beginPath();c.moveTo(7,11);c.bezierCurveTo(17,19,26,16,34,11);c.bezierCurveTo(26,25,21,32,12,36);c.lineWidth=.55;c.strokeStyle="#95bea6";c.stroke();c.restore();
  }
}

function lowrider(road=false) {
  const car=buildShowCar("lowrider",{options:{...options,rim:"wire",tires:"white"},number:"26"},
    {paint:"#10604a",accent:"#ddc487",rim:"#d2a65d",glass:"#213b3e",lens:"#ffdfad",finish},
    coachLines,plate("MSTL-26"),{road});
  car.group.name="Mistletoe Lowrider";car.lights(!road);
  const k=workshop(car.bodyGroup,road),gold="#c99f58",light="#ead49a",jade="#297357",ink="#104539";
  // Extended Continental kit: half-moon covered spare, stamped ribs and gold centre medallion.
  for(const s of [-1,1]){
    const edge=[[-2.015,.241,s*.657],[-2.16,.24,s*.621],[-2.281,.252,s*.479],[-2.33,.261,s*.24],[-2.34,.263,0]];
    k.poly(edge.concat([[-2.017,.247,0]]),"#455a50","metal");
    k.line(edge,.029,"#d0cec0","metal");
  }
  for(const s of [-1,1]){
    k.rod([-2.10,.27,s*.55],[-2.33,.33,s*.43],.025,gold,"metal");
    k.rod([-2.32,.33,s*.44],[-2.32,.33,s*.22],.031,light,"metal");
  }
  const spare=[-2.21,.50,0];
  k.add(new THREE.CylinderGeometry(.279,.279,.15,road?16:36),"#163d32","paint",spare,[0,0,Math.PI/2]);
  k.ring([-2.29,.5,0],.267,.015,gold,"metal",[0,Math.PI/2,0]);
  k.add(new THREE.CylinderGeometry(.246,.246,.014,road?16:36),"#eee1c1","paint",[-2.293,.50,0],[0,0,Math.PI/2]);
  for(const r of [.206,.227])k.ring([-2.305,.50,0],r,.0038,gold,"metal",[0,Math.PI/2,0]);
  const leaf=(root,tip,width,s)=>{
    const [x,y,z]=root,[tx,ty,tz]=tip,m=[M(x,tx,.52),M(y,ty,.52),M(z,tz,.52)],n=V(0,-(tz-z),ty-y).normalize().multiplyScalar(width);
    const a=V(...m).add(n).toArray(), b=V(...m).sub(n).toArray(),v=[m[0]-.009,m[1],m[2]];
    k.poly([root,a,tip,v],s?jade:ink,"paint");k.poly([root,v,tip,b],s?ink:jade,"paint");k.rod(root,tip,.004,gold,"metal");
  };
  for(const s of [-1,1]){
    k.line([[-2.313,.455,0],[-2.313,.54,s*.053],[-2.313,.604,s*.091]],.005,gold,"metal");
    leaf([-2.315,.526,s*.043],[-2.315,.523,s*.141],.026,s===1);
    leaf([-2.315,.549,s*.062],[-2.315,.643,s*.047],.028,s!==1);
    k.orb([-2.329,.468,s*.024],[.012,.026,.025],"#a83343","paint");
    // Fender-top spears and little sculpted hood fleur. The silhouette stays restrained.
    k.line([[1.04,.727,s*.62],[1.40,.718,s*.605],[1.76,.696,s*.59]],.009,gold,"metal");
    k.rod([1.87,.693,0],[1.805,.766,s*.055],.009,light,"metal",.002);
    k.orb([1.86,.694,0],[.079,.012,.024],gold,"metal");
    k.rod([1.91,.235,s*.666],[1.995,.174,s*.823],.005,light,"metal");
    k.orb([2.0,.172,s*.824],[.011,.011,.011],gold,"metal");
    // Twin tapered rear fender skirts, inset pin with an enamel jewel.
    const skirt=[[-1.56,.28],[-1.52,.38],[-1.44,.482],[-1.33,.532],[-1.18,.538],[-1.055,.493],[-.955,.381],[-.923,.277]];
    k.poly(skirt.map(([x,y])=>[x,y,s*.861]),"#115241","paint");
    k.line(skirt.map(([x,y])=>[x,y,s*.864]),.009,gold,"metal");
    k.line([[-1.53,.327,s*.867],[-1.35,.36,s*.869],[-1.08,.35,s*.869],[-.97,.325,s*.867]],.007,light,"metal");
    k.orb([-1.24,.372,s*.869],[.054,.021,.008],"#9a333e","paint");
  }
  k.orb([-2.335,.44,0],[.013,.022,.024],"#c03945","paint");
  k.bake("Continental carrier, cloisonné mistletoe and fender spears");
  return car;
}

// Santa's Getaway: bespoke 1950s long-roof woodie; not a sedan with boxes on top.
function getaway(road=false) {
  const group=new THREE.Group();group.name="Santa’s Getaway";const body=new THREE.Group();group.add(body);
  const k=workshop(body,road),cran="#9b3441",red="#762b36",ivory="#f0dfb6",brass="#bfa36e",brt="#dcd9bb",dark="#28353a";
  const maple="#d19c61",wood="#98552e",seal="#4c3428",glass="#294351";
  const stations=[[-2.04,.65,.72],[-1.96,.74,.78],[-1.70,.78,.795],[-.88,.80,.787],[.35,.792,.78],[.79,.797,.83],[1.18,.792,.855],[1.68,.77,.824],[1.94,.70,.724],[2.01,.61,.64]];
  const sample=x=>{
    let i=stations.findIndex(row=>row[0]>=x);if(i<1)return stations[i===0?0:stations.length-1].slice(1);
    const [a,w,y]=stations[i-1],[b,w1,y1]=stations[i],t=(x-a)/(b-a);
    return [M(w,w1,t),M(y,y1,t)];
  };
  const axles=[[-1.29,.285],[1.21,.285]];
  function base(x){let h=.194;for(const[a,r] of axles){const dx=x-a,R=r+.04;if(Math.abs(dx)<=R)h=Math.max(h,r+Math.sqrt(Math.max(0,R*R-dx*dx)));}return h;}
  function side(x,y,s,offset=0){return [x,y,s*(sample(x)[0]-.03*Math.max(0,(.38-y)/.19)+offset)];}
  const xs=[...new Set([...stations.map(s=>s[0]),...axles.flatMap(([a,r])=>Array.from({length:road?11:19},(_,i)=>a+(r+.04)*Math.cos(i*Math.PI/(road?10:18))))])].sort((a,b)=>a-b);
  for(let i=1;i<xs.length;i++) {
    const a=xs[i-1],b=xs[i],[wa,ha]=sample(a),[wb,hb]=sample(b);
    for(const s of [-1,1]){
      const points=[side(a,base(a),s),side(b,base(b),s),side(b,hb-.055,s),side(a,ha-.055,s)];
      k.poly(points,cran,"paint");
      const t0=[a,ha,s*(wa-.066)],t1=[b,hb,s*(wb-.066)];
      k.poly([points[3],points[2],t1,t0],cran,"paint");
      k.poly([t0,t1,[b,hb+.028,0],[a,ha+.028,0]],cran,"paint");
    }
  }
  for(const s of [-1,1])for(const [x,r] of axles) {
    const pts=Array.from({length:road?11:21},(_,i)=>{const a=Math.PI*i/(road?10:20);return side(x+(r+.044)*Math.cos(a),r+(r+.044)*Math.sin(a),s,.006)});
    k.line(pts,.012,brt,"metal");
  }
  k.box([0,.218,0],[3.99,.075,1.22],dark,"satin");
  for(const [x,w,top] of [[-2.04,.65,.72],[2.01,.61,.64]])k.box([x,(top+.192)/2,0],[.018,top-.192,w*2],cran,"paint");
  // Pilothouse roof: separate crown, eave and burgundy drip gutter.
  const roof=[[-1.94,.655,1.13],[-1.82,.67,1.23],[-1.61,.666,1.29],[-.87,.654,1.31],[.17,.626,1.30],[.31,.59,1.264]];
  for(let i=1;i<roof.length;i++)for(const s of [-1,1]){
    const [a,w,h]=roof[i-1],[b,v,f]=roof[i];
    k.poly([[a,h-.050,s*w],[b,f-.050,s*v],[b,f-.015,s*(v-.025)],[a,h-.015,s*(w-.025)]],ivory,"paint");
    k.poly([[a,h-.015,s*(w-.025)],[b,f-.015,s*(v-.025)],[b,f+.012,0],[a,h+.012,0]],ivory,"paint");
    k.rod([a,h-.05,s*w],[b,f-.05,s*v],.012,brass,"metal");
  }
  const cabBase=-1.99,front=.76,skirt=.784;
  const windows=[[-1.88,-1.34,-1.82,-1.34,1.17,1.216],[-1.29,-.61,-1.29,-.61,1.219,1.235],[-.57,front-.07,-.57,.265,1.235,1.21]];
  for(const s of [-1,1]){
    const P=(x,y,d=0)=>[x,y,s*(M(.727,.643,Math.min(1,Math.max(0,(y-skirt)/.49)))+d)];
    k.poly([P(cabBase,skirt),P(front,skirt),P(.29,1.245),P(-1.78,1.204),P(-1.935,1.085)],ivory,"paint");
    for(const [a,b,c,d,e,f] of windows){
      const trim=[P(a,skirt+.055,.007),P(b,skirt+.055,.007),P(d,f,.007),P(c,e,.007)];
      k.poly(trim,glass,"glass");k.line([...trim,trim[0]],.011,seal,"satin");
      k.line([P(a+.045,skirt+.069,.013),P(b-.06,skirt+.069,.013)],.006,brt,"metal");
    }
    k.rod(P(.18,.847,.013),P(.02,1.218,.013),.012,brt,"metal");
    // Matched ash frames, split mahogany door panels, expressed corner fasteners.
    for(const [a,b] of [[-1.94,-1.34],[-1.31,-.66],[-.63,.52]]){
      const ylo=x=>Math.max(.37,base(x)+.02);
      const X=Array.from({length:road?6:11},(_,i)=>M(a,b,i/(road?5:10)));
      const band=(x,y,o)=>side(x,y,s,o);
      for(let i=1;i<X.length;i++){
        const x=X[i-1],q=X[i];
        k.poly([band(x,ylo(x),.012),band(q,ylo(q),.012),band(q,.75,.012),band(x,.75,.012)],wood,"satin");
      }
      k.line(X.map(x=>band(x,ylo(x),.025)),.017,maple,"satin");
      k.line(X.map(x=>band(x,.745,.025)),.024,maple,"satin");
      for(const x of [a,b])k.rod(band(x,ylo(x),.025),band(x,.742,.025),.019,maple,"satin");
      for(const y of [.647,.681,.715]){
        k.line(X.map((x,i)=>band(x,y+Math.sin(i*.49+a)*.004,.021)),.0028,"#b87746","satin");
      }
      for(const x of [a+.036,b-.036])k.orb(band(x,.738,.043),[.009,.009,.005],brass,"metal");
    }
    for(const x of [-1.21,-.53])k.box(side(x,.718,s,.051),[.12,.019,.032],brt,"metal");
    k.line([side(.77,.766,s,.014),side(1.17,.802,s,.019),side(1.67,.778,s,.016),side(1.88,.729,s,.009)],.014,brt,"metal");
    k.rod([.63,.841,s*.704],[.646,.897,s*.815],.013,brt,"metal");
    k.orb([.652,.902,s*.832],[.033,.040,.061],cran,"paint");
  }
  k.poly([[front,.812,-.722],[front,.812,.722],[.31,1.223,.617],[.31,1.223,-.617]],glass,"glass");
  for(const s of [-1,1])k.line([[front,.816,s*.728],[.31,1.224,s*.62]],.025,ivory,"paint");
  k.rod([front+.009,.814,0],[.319,1.22,0],.014,brt,"metal");
  k.line([[front,.815,-.722],[front,.815,.722]],.016,brt,"metal");
  k.poly([[-2.025,.776,-.72],[-2.025,.776,.72],[-1.936,1.08,.65],[-1.936,1.08,-.65]],ivory,"paint");
  k.poly([[-2.023,.82,-.608],[-2.023,.82,.608],[-1.951,1.053,.568],[-1.951,1.053,-.568]],glass,"glass");
  k.rod([-2.025,.824,0],[-1.953,1.054,0],.017,maple,"satin");
  // Grille with scalloped bars and bumper overriders; lit amber fog lenses.
  k.box([2.031,.474,0],[.037,.215,1.09],dark,"satin");
  for(let i=0;i<6;i++){const y=.394+.032*i;k.line([[2.035,y+.020,-.526],[2.06,y,-.24],[2.077,y,0],[2.06,y,.24],[2.035,y+.02,.526]],.009,brt,"metal");}
  for(const s of [-1,1]){
    for(const [r,y,z,tone] of [[.116,.656,.586,"#fff1b9"],[.063,.370,.409,"#eeb16a"]]){
      const x=r>.1?1.965:2.09;
      k.orb([x-.031,y,s*z],[r*.88,r*1.15,r*1.18],cran,"paint");
      k.ring([x+.038,y,s*z],r,.014,brt,"metal",[0,Math.PI/2,0]);
      k.orb([x+.042,y,s*z],[.026,r*.91,r*.91],tone,r>.1?"lit-front":"lit-indicator");
      for(const f of [-.5,0,.5])k.rod([x+.069,y-r*.54,s*z+f*r],[x+.069,y+r*.54,s*z+f*r],.0026,"#d7c296","metal");
    }
    k.orb([-2.048,.614,s*.58],[.035,.092,.052],brt,"metal");
    k.orb([-2.08,.615,s*.58],[.022,.076,.038],"#e65a45","lit-rear");

    k.rod([-.25,1.303,s*.45],[-1.54,1.303,s*.45],.019,brt,"metal");
  }
  for(const end of [-1,1]){
    const x=end*2.09;k.line([[x-end*.13,.28,-.749],[x,.28,-.61],[x+end*.035,.28,0],[x,.28,.61],[x-end*.13,.28,.749]],.045,brt,"metal");
    for(const s of [-1,1])k.orb([x+end*.02,.303,s*.485],[.045,.097,.039],brass,"metal");
  }
  // The rear loading hatch carries the same ash-framed joinery as the flanks.
  k.box([-2.055,.524,0],[.026,.269,.986],wood,"satin");
  for(const z of [-.486,-.169,.169,.486])k.box([-2.073,.523,z],[.025,.281,.024],maple,"satin");
  for(const y of [.383,.66])k.box([-2.073,y,0],[.027,.030,.993],maple,"satin");
  for(const y of [.444,.533,.588])k.rod([-2.076,y,-.455],[-2.076,y,.455],.003,"#b67947","satin");
  k.box([-2.090,.679,0],[.035,.022,.133],brt,"metal");
  for(const z of [-.323,.323])k.box([-2.087,.389,z],[.028,.056,.043],brt,"metal");
  if(road)for(const z of [-.44,.44])k.box([-2.094,.385,z],[.012,.046,.066],"#e4e6da","lit-reverse");
  // Two stained-oak luggage slats and a tied-down nursery fir, not floating scenery.
  for(const x of [-1.50,-.82,-.17]){
    for(const s of [-1,1])k.box([x,1.329,s*.415],[.062,.098,.053],dark,"satin");
    k.box([x,1.385,0],[.086,.045,1.02],maple,"satin");
  }
  // The narrowing fir tips downward into a wrapped parcel at the forward rail.
  k.box([-.29,1.493,.01],[.368,.17,.47],"#812d39","satin");
  k.box([-.29,1.582,.01],[.056,.014,.474],ivory,"satin");
  k.box([-.29,1.493,.248],[.056,.177,.009],ivory,"satin");
  const treeY=x=>1.663-(x+1.52)*.118;
  k.rod([-1.795,treeY(-1.795),0],[-.123,treeY(-.123),0],.048,"#775138","satin",.012);
  const greens=["#24513e","#356449","#3c7052","#2e5946","#386b4d"];
  for(let layer=0;layer<7;layer++){
    const base=-1.52+layer*.192,r=.309-layer*.038,len=.48-layer*.04,n=road?8:11;
    const polar=(x,rad,a)=>[x,treeY(x)+rad*.81*Math.cos(a),rad*Math.sin(a)];
    for(let j=0;j<n;j++){
      const a=(j+.41*(layer%2))*TAU/n,d=TAU/n,tip=polar(base+len,.008,a), mid=base+.15;
      const l=polar(mid,r*.62,a-d*.53),m=polar(mid,r*.64,a),rt=polar(mid,r*.62,a+d*.53);
      const L=polar(base+.043,r*.90,a-d*.52),M=polar(base-.049-.019*Math.cos(j*2.3),r,a),R=polar(base+.048,r*.91,a+d*.52);
      k.poly([tip,l,m],greens[(j+layer+1)%5],"satin");k.poly([tip,m,rt],greens[(j+layer)%5],"satin");
      k.poly([l,L,M,m],greens[(j+layer+2)%5],"satin");k.poly([m,M,R,rt],greens[(j+layer)%5],"satin");
    }
  }
  for(const [x,r] of [[-1.24,.279],[-.626,.165]]){
    const yTree=treeY(x);
    const sling=(xx)=>[[xx,1.402,-.48],[xx,yTree-.03,-r*.99],[xx,yTree+r*.71,-r*.44],[xx,yTree+r*.83,0],[xx,yTree+r*.71,r*.44],[xx,yTree-.03,r*.99],[xx,1.402,.48]];
    const a=sling(x-.017),b=sling(x+.017);
    for(let i=1;i<a.length;i++)k.poly([a[i-1],b[i-1],b[i],a[i]],"#c66555","satin");
    k.box([x,1.431,.466],[.069,.04,.035],brass,"metal");
  }
  // Warm ivory hood flash, aged brass running crest and a restrained dash of holly.
  for(const s of [-1,1]){
    k.line([[.85,.868,s*.107],[1.2,.892,s*.107],[1.59,.866,s*.077],[1.83,.783,s*.044]],.008,ivory,"paint");
    k.line([[1.74,.827,0],[1.68,.903,s*.073],[1.63,.919,s*.100]],.013,brass,"metal");
  }
  const coach=k.bake("Woodie coachwork, fir and hitching hardware");
  const frontLamp=coach.children.find(m=>m.name.endsWith("/ lit-front"))?.material;
  const rearLamp=coach.children.find(m=>m.name.endsWith("/ lit-rear"))?.material;
  const indicatorLamp=coach.children.find(m=>m.name.endsWith("/ lit-indicator"))?.material;
  const reverseLamp=coach.children.find(m=>m.name.endsWith("/ lit-reverse"))?.material;
  function lights(on,brake=false,signals=null){frontLamp?.color.setScalar(on?1:.46);rearLamp?.color.setScalar(brake||signals?.blink?1.5:on?1:.40);indicatorLamp?.color.setScalar(signals?.blink?1.65:on?1:.46);reverseLamp?.color.setScalar(signals?.reverse?1.7:.45);}
  lights(!road);
  // Period moon caps, a cream sidewall and a stamped red centre rather than a modern cast rim.
  const wheels=[];
  for(const [x,r] of axles)for(const side of [-1,1]){
    const wheel=new THREE.Group();wheel.name="Whitewall with dog-dish cap";
    wheel.position.set(x,r,side*(sample(x)[0]-.081));group.add(wheel);wheels.push(wheel);
    const w=workshop(wheel,road),hub=(R,depth,z,tone,kind)=>w.add(new THREE.CylinderGeometry(R,R,depth,road?12:24),tone,kind,[0,0,z*side],[Math.PI/2,0,0]);
    hub(r-.006,.17,0,"#1b2328","satin"); w.ring([0,0,.072*side],r-.023,.021,"#20282c","satin");
    hub(r-.031,.010,.090,"#e5d8ba","satin");
    hub(.175,.012,.097,red,"paint");w.ring([0,0,.103*side],.160,.010,brt,"metal");
    w.orb([0,0,.108*side],[.127,.127,.031],brt,"metal");
    w.ring([0,0,.134*side],.051,.004,brass,"metal");hub(.034,.008,.141,cran,"paint");
    w.bake("Stamped cap and ivory sidewall");
  }
  return {group,bodyGroup:body,wheels,lights,length:4.34,width:1.76,dispose:()=>disposeShowMeshes(group)};
}

export function buildHolidayClassic(id,{road=false}={}) {
  if(id==="xmas-mistletoe-lowrider")return lowrider(road);
  if(id==="xmas-santas-getaway")return getaway(road);
  return null;
}
