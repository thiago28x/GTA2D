// Models Studio only. The production Deep End room plan and door registry
// are deliberately never modified; this is a visual alternate copy.
import * as THREE from "three";
import { deepEndAquariumRoom } from "../shared/landmark-aquarium-chapel-rooms.js";
import { homePropSpec } from "../shared/home-prop-catalog.js";
import { buildServiceInterior, buildServicePropMesh } from "../game3d/service-interior.js";

export const AERO_AQUARIUM_ID = "deepEndAquariumAero";
export const AERO_AQUARIUM_LABEL = "Deep End Aquarium · Aqua Paradise (2000s)";
const PI = Math.PI, TAU = PI*2;
const aqua="#09c3e2", mint="#65e2cc", pearl="#f2fffd", chrome="#bde7ed", lime="#a9da46", blue="#176cbe";
const lightTheme = Object.freeze({background:"#a4e3fa",sunColor:0xfaffed,sunIntensity:.82,hemiIntensity:.96,mesh:1.04,floor:.96,finish:"tile"});
const base=deepEndAquariumRoom;
const recoloredZone = (z,i) => ({...z,finish:"tile",color:
  z.finish==="grotto" ? "#b9d8ec" :
  z.finish==="sharkbed" ? ["#b8e8f1","#e7f8f5","#cdeaf7"][i%3] :
  z.finish==="concrete" ? "#b7d5da" :
  ["#eaf9f4","#bdebf0","#def5ef","#c7eff1"][i%4]});
const remappedProps = base.props.map(p => {
  const spec=homePropSpec(p), lit=spec.light;
  const light=lit ? {...lit,strength:lit.strength*.69, color: p.type==="aqJellyTower"?"#c7aaff":
    p.type==="aqTrailLantern"?"#c2faff":p.type.includes("Pendant")?"#effffa":"#69dfff"} : undefined;
  return {...p,...(light?{light}:{}),...(p.type==="aqCanopy"?{variant:"jade"}:{})};
});
export const aeroAquariumPlan = Object.freeze({...base,
  label:AERO_AQUARIUM_LABEL,previewElevation:.68,previewAzimuth:.30,
  studioTheme:lightTheme,studioAero:true,
  palette:{...base.palette,wall:"#e0f7ff",trim:"#267eae",accent:"#6ed7dc",floor:"#e2f7f2",wood:"#e2f6f1",textile:"#b7e35e"},
  walls:base.walls.map(w=>({...w,finish:w.finish==="basalt"?"aero":w.finish})),
  zones:base.zones.map(recoloredZone),props:remappedProps,
  signs:[...base.signs.map(s=>({...s,color:"#f3ffff",bgColor:"#137db0",face:"roundModern",
    text:s.text==="DEEP END AQUARIUM"?"AQUA PARADISE":s.text==="THE BLUE DROP"?"BLUE PLANET":s.text})),
    {text:"AQUA CAFE",x:7.65,z:14.1,y:2.14,heading:0,w:2.55,h:.42,color:"#f6ffff",bgColor:"#168dbb",face:"roundModern"}],
});
// Procedural Dreamcast-like summer sky for the open glass canopy.
function summerSky(){
  const w=512,h=256,data=new Uint8Array(w*h*4);
  const clouds=[[.10,.42,.060,.080],[.19,.39,.054,.085],[.25,.43,.060,.060],
    [.46,.24,.045,.075],[.51,.20,.052,.085],[.57,.25,.064,.055],
    [.75,.44,.077,.082],[.83,.39,.057,.083],[.89,.45,.058,.058],
    [.04,.74,.065,.061],[.12,.70,.070,.079],[.91,.70,.063,.070]];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/(w-1),v=y/(h-1),wi=(y*w+x)*4;
    let r=34+v*148,g=156+v*75,b=235+v*17;
    const day=Math.max(0,1-Math.hypot((u-.19)*1.6,(v-.19)*1.25)*1.7);
    r+=day*35;g+=day*22;b+=day*8;
    let puff=0;
    for(const [cx,cy,rx,ry] of clouds){
      const q=((u-cx)/rx)**2+((v-cy)/ry)**2;
      puff=Math.max(puff,Math.min(1,Math.max(0,(1-q)*5.2)));
    }
    const cloud=puff*.91;
    data[wi]=Math.min(255,r+(255-r)*cloud);data[wi+1]=Math.min(255,g+(255-g)*cloud);data[wi+2]=Math.min(255,b+(255-b)*cloud);data[wi+3]=255;
  }
  const tex=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);
  tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=true;tex.minFilter=THREE.LinearFilter;
  tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;return tex;
}
export const aeroAquariumAtmosphere=Object.freeze({...lightTheme,background:summerSky()});

// Apply a completely separate candy/ceramic palette to the original
// geometry, preserving all its fish routes, exhibits and seat contact points.
const aquaColors={
  "#24374d":"#e7f7f8","#22394d":"#dceff8","#21374c":"#e0f5fa",
  "#3d657d":"#5cbacb","#416676":"#c7f1f5","#457582":"#32b3c4",
  "#486e7b":"#41b6d4","#245a75":"#208fc5","#2d4c71":"#257bc1",
  "#3a817e":"#36b9b4","#2c516b":"#138ccf","#315f79":"#1999d8",
  "#356b86":"#26b0ea","#43829b":"#4dcced","#426a90":"#13a2de",
  "#426982":"#26b1ec","#3487a9":"#58d7f2","#4b918f":"#28c5d3",
  "#3986a2":"#1597c7","#51a9b2":"#62ddeb","#b2b7a0":"#f3e5b9",
  "#aebca4":"#f4e9c4","#65889a":"#b5e1e2","#70bad0":"#a7fcff",
  "#75cdb4":"#9effd9","#dbb67b":"#d7f8f6","#244b65":"#2886b4",
  "#487781":"#42d0d9","#d6c7a2":"#edfffa","#645444":"#70c1cf",
  "#664e3b":"#94c7cd","#9b7757":"#c9eeee","#d2ddc2":"#f2fded",
  "#b6a672":"#8ee6df","#477479":"#32b6c9","#c4d2b1":"#e6fff7",
  "#427f83":"#21b2cb","#e1d6ad":"#f6ffff","#b1c2ab":"#e5f3d4",
  "#95c6b5":"#83e6de","#7778a4":"#7cc4ee","#455575":"#449ccc",
  "#6e96ad":"#7edff7","#c5a8e5":"#e8b9ff","#45747b":"#b5e55e",
  "#9fc0b2":"#d3f2a2","#b5a477":"#edfdf6","#3e798d":"#7bd7df",
  "#ffdf9f":"#fffad7","#a4e1dc":"#d4ffff",
};
const jungleColors={
  "#283e42":"#a9d1d2","#314b4d":"#c4e7e6","#3c5452":"#d5f5ee",
  "#475c56":"#abd0c5","#53665c":"#e1f5eb","#374946":"#8abebe",
  "#2a3547":"#b8d9eb","#373b53":"#c0d5f1","#454559":"#b6d9ef",
  "#484d64":"#d8e6fa","#424356":"#a9ccde","#353d51":"#8fb7ce",
  "#337450":"#3f9b32","#266748":"#297b3f","#3e8158":"#54b13c",
  "#296447":"#228a47","#47835b":"#72c74c","#4a854d":"#64b83e",
  "#79a64c":"#98dc44","#5e9a4e":"#7ccb37","#386943":"#398e38",
  "#8ca852":"#a5de51","#9bb575":"#c3e988","#2a6648":"#349f4f",
  "#327273":"#38ae63","#4c7d72":"#5fc56c","#4b687c":"#379f73",
  "#649184":"#8bd667","#38605c":"#2f9a59",
};
const mapColor=(c,p) => typeof c!=="string"?c:
  p.type.startsWith("aq") ? (jungleColors[c]??aquaColors[c]??c) : c;
function mappedBatch(b,p) {
  const call=(fn,at)=>(...args)=>{args[at]=mapColor(args[at],p);return b[fn](...args);};
  return {...b,box:call("box",6),sphere:call("sphere",6),cyl:call("cyl",6),meshShape:call("meshShape",1)};
}
function roundedFill(b,w,d,r,y,h,color){
  const s=new THREE.Shape();
  const x=w/2,z=d/2;
  r=Math.min(r,x-.005,z-.005);
  s.moveTo(-x+r,-z);s.lineTo(x-r,-z);s.quadraticCurveTo(x,-z,x,-z+r);
  s.lineTo(x,z-r);s.quadraticCurveTo(x,z,x-r,z);s.lineTo(-x+r,z);
  s.quadraticCurveTo(-x,z,-x,z-r);s.lineTo(-x,-z+r);s.quadraticCurveTo(-x,-z,-x+r,-z);
  const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:5});
  g.rotateX(-PI/2);g.translate(0,y,0);b.meshShape(g,color);g.dispose();
}
function aeroArch(b,p){
  const {w,h,d}=p,curve=new THREE.CatmullRomCurve3(Array.from({length:19},(_,i)=>{
    const a=i*PI/18;return new THREE.Vector3(-Math.cos(a)*w*.45,.14+Math.sin(a)*(h-.31),0);
  }));
  for(const [r,c] of [[.145,pearl],[.105,chrome],[.061,aqua]]){
    const g=new THREE.TubeGeometry(curve,28,r,8,false);g.translate(0,0,c===aqua?.125:c===chrome?.065:0);
    b.meshShape(g,c);g.dispose();
  }
  for(const x of [-w*.45,w*.45]){b.cyl(.20,.30,.12,x,.06,0,chrome);b.cyl(.17,.17,.22,x,.22,0,pearl);}
}
function aeroDesk(b,p){
  const {w,d,h}=p;
  roundedFill(b,w,d,.29,0,.15,chrome);
  roundedFill(b,w-.08,d-.06,.27,.13,h-.24,pearl);
  roundedFill(b,w+.12,d+.11,.31,h-.12,.12,mint);
  b.box(w*.72,.44,.04,0,h*.52,d/2+.024,"#0d92bb",{glow:.55});
  b.box(w*.69,.29,.04,0,h*.52,d/2+.049,"#51d8db",{glow:.42});
  for(let i=0;i<6;i++){
    const x=(i-2.5)*w*.102;
    b.sphere(.055,.055,.032,x,h*.49+(i%2)*.085,d/2+.083,["#ffd868","#8bfaf3","#ff9f7f"][i%3],{glow:.46});
  }
  if(p.type==="aqTicketDesk"){
    b.box(.39,.20,.32,-w*.24,h+.11,0,chrome);
    b.box(.35,.19,.045,-w*.24,h+.12,.18,"#318dbd",{glow:.5});
  }else{
    for(const x of [-.29,0,.29]){b.cyl(.065,.055,.17,x,h+.086,-.09,"#f3ffff");b.cyl(.067,.067,.024,x,h+.174,-.09,lime);}
    b.box(.32,.31,.30,.63,h+.155,-.05,chrome);b.box(.28,.22,.04,.63,h+.17,.12,blue);
  }
}
// Arched ringed palms at the arrival court, separate from the dense
// monstera/fern patches and rear mangrove habitat.
function aeroPalm(b,p){
  const H=p.h*.79,W=p.w*.48;
  const center=t=>new THREE.Vector3(.16*Math.sin(t*PI/2),t*H,-.10*t*t);
  for(let i=0;i<11;i++){
    const a=center(i/11),d=center((i+1)/11),v=d.clone().sub(a),q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),v.clone().normalize());
    const e=new THREE.Euler().setFromQuaternion(q),mid=a.clone().add(d).multiplyScalar(.5);
    b.cyl(.080+.045*(1-i/11),.087+.049*(1-i/11),v.length()+.014,mid.x,mid.y,mid.z,i%2?"#b39c71":"#cbb58b",{rotX:e.x,rotY:e.y,rotZ:e.z});
  }
  const crown=center(1);
  for(let i=0;i<10;i++){
    const a=i*TAU/10+.30,xdir=Math.sin(a),zdir=Math.cos(a),length=W*(.79+.25*smoothRand(i+3));
    const at=(t,s=0)=>[crown.x+xdir*t*length+zdir*s,crown.y+Math.sin(t*PI)*.44-.28*t*t,crown.z+zdir*t*length-xdir*s];
    const tris=[],tri=(a,c,d)=>tris.push(...a,...c,...d,...a,...d,...c);
    for(let j=1;j<10;j++){
      const t=j/11,width=.29*length*Math.sin(t*PI)**.66;
      for(const side of [-1,1])tri(at(t-.06),at(t+.019,side*width),at(t+.10));
    }
    const geo=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(tris,3));geo.computeVertexNormals();
    b.meshShape(geo,["#45b943","#70c93e","#9fdf48","#2d9f46"][i%4]);geo.dispose();
    const stem=new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(0),at(.35),at(.66),at(1)].map(v=>new THREE.Vector3(...v))),12,.017,5,false);
    b.meshShape(stem,"#a1d66a");stem.dispose();
  }
  roundedFill(b,p.w*.82,p.d*.81,.33,.02,.14,pearl);
  roundedFill(b,p.w*.74,p.d*.72,.29,.16,.05,"#6cac61");
}
function aeroProp(b,p){
  if(p.type==="aqMangrove"&&p.z>15){aeroPalm(b,p);return;}
  if(p.type==="aqJungleArch"){aeroArch(b,p);return;}
  if(p.type==="aqTicketDesk"||p.type==="serviceCounter"){aeroDesk(b,p);return;}
  if(p.type==="aqBasaltSpire"){
    const r=Math.min(p.w,p.d)*.43;
    b.cyl(r*1.05,r*1.20,.13,0,.065,0,chrome);
    b.cyl(r,r,.15,0,.19,0,pearl);b.cyl(r*.96,r*.96,.04,0,.277,0,aqua,{glow:.85});
    b.cyl(r,r,.13,0,p.h-.065,0,pearl);return;
  }
  if(p.type==="aqTrailLantern"){
    b.cyl(.10,.13,.17,0,.085,0,chrome);b.cyl(.035,.061,.49,0,.40,0,chrome);
    b.sphere(.16,.17,.16,0,.72,0,"#c6fff5",{glow:.89});return;
  }
  if(p.type==="aqWoodCrossing"){
    roundedFill(b,p.w,p.d,.22,.004,.035,"#e7faf7");
    for(let i=0;i<4;i++) b.box(p.w*.82,.012,.036,0,.046,(i-1.5)*p.d*.20,"#5acecd");
    return;
  }
  if(p.type==="aqOceanBench"){
    roundedFill(b,p.w*.88,p.d*.78,.19,.04,.12,chrome);
    roundedFill(b,p.w*.83,p.d*.65,.18,.14,.31,pearl);
    roundedFill(b,p.w,p.d,.18,.44,.10,lime);
    roundedFill(b,p.w*.92,.17,.07,.55,.20,mint);
    return;
  }
  // Preserve the verified individually planted fern/monstera leaf topology;
  // turquoise glazed rocks and lime leaves replace the dark forest floor.
  if(["aqBasaltPlanter","aqFernGarden"].includes(p.type)){
    roundedFill(b,p.w+.09,p.d+.09,.28,.023,.13,pearl);
    roundedFill(b,p.w+.04,p.d+.04,.26,.15,.035,aqua);
  }
  buildServicePropMesh(mappedBatch(b,p),p);
}

const smoothRand=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
function studioDetails(parent,plan,isFollowing){
  const group=new THREE.Group();group.name="Aqua Paradise / skylight, hydroglass and kinetic sculpture";parent.add(group);
  const materials=new Set(),geometry=new Set(),columns=[],arcs=[],bubbles=[],timeUniform={value:0};
  const g=o=>(geometry.add(o),o);
  const m=o=>(materials.add(o),o);
  const mesh=(parent,geo,mat,x=0,y=0,z=0)=>{
    const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o;
  };
  const porcelain=m(new THREE.MeshPhongMaterial({color:pearl,emissive:"#67b8c8",emissiveIntensity:.16,specular:"#ffffff",shininess:95}));
  const metallic=m(new THREE.MeshPhongMaterial({color:"#9cd7eb",emissive:"#2e98c6",emissiveIntensity:.22,specular:"#ffffff",shininess:140}));
  const neon=m(new THREE.MeshBasicMaterial({color:"#9ffcff",toneMapped:false}));
  const azure=m(new THREE.MeshPhongMaterial({color:"#32cce5",emissive:"#26aee7",emissiveIntensity:.26,specular:"#ffffff",shininess:140,
    transparent:true,opacity:.19,depthWrite:false,side:THREE.DoubleSide}));
  const gleam=m(new THREE.MeshBasicMaterial({color:"#f0ffff",transparent:true,opacity:.40,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));
  const ico=g(new THREE.SphereGeometry(1,12,8)),bubmat=m(new THREE.MeshPhongMaterial({color:"#a4eeff",emissive:"#58cbea",emissiveIntensity:.24,specular:"#ffffff",shininess:150,transparent:true,opacity:.37,depthWrite:false}));
  const tube=(p,points,r,mat,segments=40)=>mesh(p,g(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),segments,r,8,false)),mat);

  // Transparent barrel vaults bring the optimistic 2000s airport/oceanarium
  // silhouette indoors. Glass is discontinuous at the roof's central oculus
  // and transparent in overview, rather than covering the floor with a lid.
  for(const [k,z] of [16.1,9.3,1.3,-7.1,-14.6].entries()){
    const arch=new THREE.Group();arch.position.z=z;group.add(arch);
    const pts=Array.from({length:41},(_,i)=>{
      const a=i*PI/40;return new THREE.Vector3(-13.55*Math.cos(a),2.25+3.75*Math.sin(a),0);
    });
    tube(arch,pts,.13,porcelain,48);
    tube(arch,pts.map(p=>p.clone().add(new THREE.Vector3(0,-.084,.15))),.047,metallic,48);
    tube(arch,pts.map(p=>p.clone().add(new THREE.Vector3(0,-.133,-.12))),.027,neon,48);
    const panelGroup=new THREE.Group();arch.add(panelGroup);
    for(const side of [-1,1]){
      const pos=[],idx=[];
      for(let i=0;i<=16;i++){
        const a=(side<0?0:PI*.65)+i/16*(PI*.35);
        const x=-13.55*Math.cos(a),y=2.26+3.75*Math.sin(a);
        pos.push(x,y,-.3,x,y,1.83);
        if(i<16){const v=i*2;idx.push(v,v+1,v+2,v+1,v+3,v+2);}
      }
      const geo=g(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(pos,3)));
      geo.setIndex(idx);geo.computeVertexNormals();mesh(panelGroup,geo,azure).renderOrder=7;
      for(const x of [side*13.55]){
        const post=mesh(arch,g(new THREE.CylinderGeometry(.11,.16,2.25,12)),metallic,x,1.125,0);
        const foot=mesh(arch,g(new THREE.CylinderGeometry(.30,.36,.12,16)),porcelain,x,.06,0);
      }
    }
    arcs.push({arch,panelGroup,z});
  }
  // The signature double-ring skylight over the central reef: an open
  // oculus framed by glossy concentric white and cyan bands.
  const oculus=new THREE.Group();oculus.position.set(0,5.44,4.79);group.add(oculus);
  for(const [r,t,mat,y] of [[4.64,.15,porcelain,0],[4.42,.065,metallic,-.04],[3.75,.07,neon,-.15]]){
    const ring=mesh(oculus,g(new THREE.TorusGeometry(r,t,9,72)),mat,0,y,0);ring.rotation.x=PI/2;
    ring.scale.y=.67;
  }
  for(let j=0;j<8;j++){
    const a=j*TAU/8;
    tube(oculus,[new THREE.Vector3(3.78*Math.cos(a),-.07,2.53*Math.sin(a)),new THREE.Vector3(4.64*Math.cos(a),0,3.10*Math.sin(a))],.038,metallic,6);
  }
  const water=m(new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
    uniforms:{t:timeUniform},
    vertexShader:`varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float t;varying vec3 world;void main(){
      vec2 p=world.xz*3.8; p+=.23*vec2(sin(p.y*2.+t*.95),cos(p.x*1.6-t*.8));
      float a=abs(sin(p.x+sin(p.y*.71+t*.30))+.74*cos(p.y));
      float b=abs(cos(p.y*.88+sin(p.x*.43-t*.32))+sin(p.x*.87));
      float wave=pow(max(0.,1.-a*2.6),5.)*.65+pow(max(0.,1.-b*2.7),6.)*.46;
      float shade=.5+.5*sin(p.x*.35+p.y*.24+t*.35);
      vec3 c=mix(vec3(.015,.47,.78),vec3(.18,.88,.91),shade);
      c=mix(c,vec3(.81,1.,.95),clamp(wave,0.,1.));
      gl_FragColor=vec4(c,.88);}`
  }));
  const tileRing=(x,z,r,w)=>{const rgeo=g(new THREE.RingGeometry(r-w,r,96));
    const o=mesh(group,rgeo,water,x,.025,z);o.rotation.x=-PI/2;o.renderOrder=3;
    for(const rad of [r,r-w]){
      const rim=mesh(group,g(new THREE.TorusGeometry(rad,.028,6,96)),porcelain,x,.041,z);rim.rotation.x=PI/2;
    }
  };
  // Shallow optical floor inlays have no steps or blocking colliders.
  tileRing(0,12.8,2.66,.55);tileRing(0,4.79,5.0,.38);tileRing(0,-12.46,5.4,.42);
  function ribbon(points,width){
    const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,.018,z)));
    const pos=[],indices=[],ends=[[],[]];
    for(let i=0;i<=112;i++){
      const pt=curve.getPoint(i/112),t=curve.getTangent(i/112);
      for(const side of [-1,1]){
        const v=new THREE.Vector3(pt.x+t.z*width/2*side,pt.y,pt.z-t.x*width/2*side);
        pos.push(v.x,v.y,v.z);ends[(side+1)/2].push(v.clone().add(new THREE.Vector3(0,.018,0)));
      }
      if(i<112){const v=i*2;indices.push(v,v+1,v+2,v+1,v+3,v+2);}
    }
    const geo=g(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(pos,3)));
    geo.setIndex(indices);geo.computeVertexNormals();
    mesh(group,geo,water).renderOrder=3;
    for(const line of ends)tube(group,line,.025,porcelain,112);
  }
  ribbon([[-1.7,19.9],[-2.55,16],[-4.9,11.4],[-6.8,7.7],[-7.1,2.5],[-6.6,-4.8],[-7,-9.7]],.38);
  ribbon([[1.7,19.9],[2.55,16],[4.9,11.4],[6.9,7.6],[7.2,2.5],[6.7,-4.8],[7,-9.7]],.38);
  ribbon([[-11,-11.2],[-7.2,-12.3],[0,-13.5],[7.2,-12.3],[11,-11.2]],.39);

  // Bubble columns replace the original basalt spires while keeping their
  // exact footprints and separate fern/monstera plantings.
  const bubbleColumns=plan.props.filter(p=>p.type==="aqBasaltSpire");
  for(const [i,raw] of bubbleColumns.entries()){
    const p=homePropSpec(raw),r=Math.min(p.w,p.d)*.43;
    const col=new THREE.Group();col.position.set(p.x,0,p.z);group.add(col);
    const glassMesh=mesh(col,g(new THREE.CylinderGeometry(r,r,p.h-.45,24,1,true)),azure,0,(p.h+.13)/2,0);
    glassMesh.renderOrder=6;
    const spine=mesh(col,g(new THREE.CylinderGeometry(r*.34,r*.34,p.h-.52,12)),neon,0,p.h/2,0);
    for(let j=0;j<21;j++){
      const a=smoothRand(i*91+j*3)*TAU,rr=r*(.43+.38*smoothRand(i*37+j));
      const bubble=mesh(col,ico,bubmat,Math.cos(a)*rr,.35,Math.sin(a)*rr);
      bubble.scale.setScalar(.035+.095*smoothRand(i*27+j*17));bubble.renderOrder=5;
      bubbles.push({bubble,h:p.h-.52,offset:smoothRand(i*29+j*2),speed:.15+.17*smoothRand(j*51+i),a,rr});
    }
    columns.push(col);
  }

  // Distinctive chrome/blue leaping-dolphin sculpture on the shell pedestal;
  // living sharks, rays and fish remain inside their original actual tanks.
  const plinth=plan.props.find(p=>p.type==="aqExhibitPlinth"&&p.variant==="shell");
  if(plinth){
    const p=homePropSpec(plinth),root=new THREE.Group();root.position.set(p.x,p.h+.37,p.z);root.rotation.z=-.29;root.rotation.y=.76;group.add(root);
    const dolphin=m(new THREE.MeshPhongMaterial({color:"#73cfef",emissive:"#468dbd",emissiveIntensity:.13,specular:"#fffdff",shininess:135}));
    const belly=porcelain;
    function ell(mat,x,y,z,sx,sy,sz,rz=0){const o=mesh(root,ico,mat,x,y,z);o.scale.set(sx,sy,sz);o.rotation.z=rz;return o;}
    ell(dolphin,0,.12,0,.38,.20,.17,.26);ell(belly,.03,.048,.01,.30,.09,.15,.28);
    ell(dolphin,.28,.22,0,.17,.145,.13,.13);ell(dolphin,.43,.21,0,.19,.052,.074);
    ell(dolphin,-.27,.035,0,.24,.105,.11,.48);
    for(const s of [-1,1]){
      const fin=ell(dolphin,-.48,-.035,s*.13,.15,.042,.16,-.09);fin.rotation.x=s*.20;
      const wing=ell(dolphin,.08,.022,s*.16,.13,.039,.16,-.31);wing.rotation.x=s*.15;
      ell(metallic,.31,.25,s*.113,.018,.018,.012);
    }
    ell(dolphin,-.12,.27,0,.10,.17,.038,.43);
  }
  // A subtle broad diagonal reflection on the real glass of each display.
  const glint=m(new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,
    uniforms:{t:timeUniform},vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float t;void main(){float s=abs(v.x+v.y*.38-.35-.04*sin(t*.18));float edge=smoothstep(.0,.08,v.y)*(1.-smoothstep(.86,1.,v.y));float a=(1.-smoothstep(.012,.045,s))*.19+(1.-smoothstep(.005,.012,abs(s-.09)))*.13;gl_FragColor=vec4(.77,1.,1.,a*edge);}`}));
  for(const raw of plan.props.filter(p=>["aqGreatReefTank","aqDeepRayTank","aqTropicalTank","aqSharkTank"].includes(p.type))){
    const p=homePropSpec(raw),housing=new THREE.Group();housing.position.set(p.x,p.y??0,p.z);housing.rotation.y=p.heading??0;group.add(housing);
    const w=p.w*.69,h=p.h-.67;
    mesh(housing,g(new THREE.PlaneGeometry(w,h)),glint,0,.44+h/2,p.d/2+.014).renderOrder=8;
  }
  // Oversized suspended glass spheres, with physical specular glints.
  for(const [i,[x,y,z,r]] of [[-6.6,3.92,14.1,.42],[5.9,3.75,13.8,.34],[-3.5,4.32,10.3,.26],[4.9,4.50,9.7,.49],[-6.5,4.08,-10.2,.38],[6.5,4.12,-10.7,.31]].entries()){
    const orb=new THREE.Group();orb.position.set(x,y,z);group.add(orb);
    const shell=mesh(orb,ico,bubmat);shell.scale.setScalar(r);shell.renderOrder=6;
    const rim=mesh(orb,g(new THREE.TorusGeometry(r*.97,.017,6,32)),metallic);rim.rotation.x=.73;rim.rotation.y=i*.72;
    const shine=mesh(orb,ico,gleam,-r*.35,r*.44,r*.64);shine.scale.set(r*.12,r*.21,r*.035);
  }
  function update(t){
    timeUniform.value=t;
    for(const entry of bubbles){
      const q=(t*entry.speed+entry.offset)%1;
      entry.bubble.position.set(Math.cos(entry.a+t*.27)*entry.rr,.31+q*entry.h,Math.sin(entry.a+t*.27)*entry.rr);
    }
  }
  function cutaway(azimuth,player){
    // Overview keeps the architecture readable but not an opaque roof.
    // Walk mode tucks the arch directly above the viewer out of the way.
    const follow=isFollowing();
    for(const a of arcs){
      const dz=player?a.z-player.z:100;
      a.arch.visible=!follow||Math.abs(dz)>1.15;
      a.panelGroup.visible=follow||Math.abs(Math.cos(azimuth))>.30;
    }
    oculus.visible=!follow||Math.hypot(player?.x??100,(player?.z??100)-4.79)>2.0;
  }
  return {update,cutaway,dispose(){group.removeFromParent();geometry.forEach(o=>o.dispose());materials.forEach(o=>o.dispose());}};
}

export function buildAeroAquariumPreview(parent,isFollowing=()=>false){
  const room=buildServiceInterior(aeroAquariumPlan,parent,{propMesh:aeroProp});
  const decor=studioDetails(room.group,aeroAquariumPlan,isFollowing);
  const oldMotion=room.landmarkVisuals,oldCut=room.updateCutaway,oldDispose=room.dispose;
  room.landmarkVisuals={...oldMotion,update(t){oldMotion?.update(t);decor.update(t);}};
  room.updateCutaway=(a,p,c)=>{const hide=oldCut(a,p,c);decor.cutaway(a,p);return hide;};
  room.dispose=()=>{decor.dispose();oldDispose();};
  return room;
}

