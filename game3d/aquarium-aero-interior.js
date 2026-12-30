// Tidal Wave Aqua Paradise renderer shared by the game and Models Studio.
// The original Deep End aquarium has its own unchanged plan and renderer.
import * as THREE from "three";
import {tidalWaveAeroPlan,WAVE_BAYS,wavePoint,waveHeading,AERO_WAVE_LIGHT} from "../shared/aero-wave-layout.js";
import { WAVE_MALL } from "../shared/wave-mall.js";
import { homePropSpec } from "../shared/home-prop-catalog.js";
import { createSignLettering } from "../buildings3d/world-sign.js";
import { landmarkText, buildServiceInterior, buildServicePropMesh } from "./service-interior.js";
import { Batch } from "./home-interior.js";
import { addAeroWater } from "./aquarium-aero-water.js";

export const AERO_AQUARIUM_ID = "deepEndAquariumAero";
export const AERO_AQUARIUM_LABEL = "Tidal Wave · Aqua Paradise (2000s)";
const PI = Math.PI, TAU = PI*2;
const aqua="#09c3e2", mint="#65e2cc", pearl="#f2fffd", chrome="#bde7ed", lime="#a9da46", blue="#176cbe";
const lightTheme=AERO_WAVE_LIGHT;
export const aeroAquariumPlan=tidalWaveAeroPlan;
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
      const soft=Math.min(1,Math.max(0,(1.06-q)*3.3));
      puff=Math.max(puff,soft*soft*(3-2*soft));
    }
    const cloud=puff*.91;
    data[wi]=Math.min(255,r+(255-r)*cloud);data[wi+1]=Math.min(255,g+(255-g)*cloud);data[wi+2]=Math.min(255,b+(255-b)*cloud);data[wi+3]=255;
  }
  const tex=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);
  tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=true;tex.minFilter=THREE.LinearFilter;
  tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;return tex;
}
let skyAtmosphere;
export function getAeroAquariumAtmosphere(){
  return skyAtmosphere??=Object.freeze({...lightTheme,background:summerSky(),postProfile:"daylit",
    sunPosition:Object.freeze([-32,56,26]),hemiColor:0xd7f4ff,hemiGroundColor:0xa7c9ce});
}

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
function aeroDesk(b,p,gloss){
  const {w,d,h}=p;
  roundedFill(b,w,d,.29,0,.15,chrome);
  roundedFill(b,w-.08,d-.06,.27,.13,h-.24,pearl);
  roundedFill(gloss,w+.12,d+.11,.31,h-.12,.12,mint);
  b.box(w*.72,.44,.04,0,h*.52,d/2+.024,"#0d92bb",{glow:.55});
  b.box(w*.69,.29,.04,0,h*.52,d/2+.049,"#51d8db",{glow:.42});
  for(let i=0;i<6;i++){
    const x=(i-2.5)*w*.102;
    b.sphere(.055,.055,.032,x,h*.49+(i%2)*.085,d/2+.083,["#ffd868","#8bfaf3","#ff9f7f"][i%3],{glow:.46});
  }
  if(p.type==="aqTicketDesk"||p.variant==="gift"){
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
function aeroProp(b,p,gloss){
  if(p.type==="aqMangrove"&&p.z>15){aeroPalm(b,p);return;}
  if(p.type==="aqJungleArch"){aeroArch(b,p);return;}
  if(p.type==="aqTicketDesk"||p.type==="serviceCounter"){aeroDesk(b,p,gloss);return;}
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
    roundedFill(gloss,p.w,p.d,.18,.44,.10,lime);
    roundedFill(gloss,p.w*.92,.17,.07,.55,.20,mint);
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

// Keep the original baked vertex lighting under a narrow and a broad
// specular lobe. One batch for the glaze on benches and kiosk counters.
function glazeFurniture(mesh){
  mesh.geometry.computeVertexNormals();
  mesh.material.dispose();
  mesh.material=new THREE.ShaderMaterial({
    vertexColors:true,toneMapped:false,
    vertexShader:`varying vec3 wp,nw,baked;
      void main(){
        wp=(modelMatrix*vec4(position,1.)).xyz;nw=mat3(modelMatrix)*normal;baked=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 wp,nw,baked;
      void main(){
        vec3 v=isOrthographic?vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z):normalize(cameraPosition-wp);
        vec3 halfDir=normalize(v+vec3(-.46,.80,.38));
        float angle=clamp(dot(normalize(nw),halfDir),0.,1.);
        float spec=pow(angle,84.)*.27+pow(angle,18.)*.09;
        gl_FragColor=vec4(mix(baked,max(baked,vec3(.94,.985,1.)),spec),1.);
        #include <colorspace_fragment>
      }`,
  });
}

function rimGlass(material){
  // Fresnel adds polish at grazing angles, not a layer of white over the fish.
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      vec3 aeroV=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
      float aeroRim=pow(1.-clamp(dot(normal,aeroV),0.,1.),3.);
      outgoingLight=mix(outgoingLight,vec3(.63,.91,.99),aeroRim*.37);
      diffuseColor.a+=aeroRim*.12;
      #include <opaque_fragment>
    `);
  };
  return material;
}

const smoothRand=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
// A dedicated painted cloud-shadow decal clipped to the actual courtyard.
// No extra shadow lights or casters: a single transparent color-only draw,
// underneath the water inlays, furniture and characters.
function shadeAeroFloorClouds(room,clock){
  const shape=new THREE.Shape(aeroAquariumPlan.floorOutline.map(p=>new THREE.Vector2(p.x,-p.z)));
  const geo=new THREE.ShapeGeometry(shape);geo.rotateX(-PI/2);
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{cloudTime:clock},
    vertexShader:`varying vec2 ground;void main(){ground=position.xz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 ground;uniform float cloudTime;
      float puff(vec2 p,vec2 center,vec2 radius){
        return 1.-smoothstep(.94,1.065,length((p-center)/radius));
      }
      float cumulus(vec2 q){
        float a=puff(q,vec2(-3.35,-.25),vec2(3.0,2.0));
        a=max(a,puff(q,vec2(-.80,1.0),vec2(3.1,2.6)));
        a=max(a,puff(q,vec2(1.75,.15),vec2(3.4,2.25)));
        a=max(a,puff(q,vec2(4.15,-.8),vec2(2.7,1.65)));
        a=max(a,puff(q,vec2(-.25,-1.45),vec2(4.1,1.6)));
        return a;
      }
      void main(){
        // Projection of broad, lumpy overhead cloud banks. Shadows stay
        // fixed to the terrain in world space and drift visibly with the wind.
        vec2 p=ground-vec2(.68,.31)*cloudTime;
        vec2 a=mod(p+vec2(3.4,2.1),vec2(23.,15.))-vec2(11.5,7.5);
        vec2 b=mod(p+vec2(14.9,9.7),vec2(23.,15.))-vec2(11.5,7.5);
        float s=max(cumulus(a),.87*cumulus(b*vec2(1.18,1.07)));
        gl_FragColor=vec4(.105,.205,.29,s*.43);
      }`
  });
  const decal=new THREE.Mesh(geo,mat);
  decal.name="Tidal Wave / drifting overhead cloud shade";
  decal.position.y=.012;decal.renderOrder=1;room.group.add(decal);
}

// Moon Jelly alone has a closed, dark gallery behind its sunny storefront.
// The wall batches and tile texture already contain daylight. Use inward-facing
// panels and the same tile UVs here so neighbouring shops keep that daylight.
function moonJellyGallery({parent,group,plan,g,m,mesh,timeUniform}){
  const bay=WAVE_BAYS.find(b=>b.kind==="jelly");
  const tanks=plan.props.filter(p=>p.type==="aqJellyTower");
  const floor=parent.children.find(o=>o.isMesh&&o.geometry.type==="ShapeGeometry"&&o.material.map);
  if(!bay||tanks.length!==2||!floor)return;
  const room=new THREE.Group();
  room.name="Moon Jelly / tank-lit gallery";
  group.add(room);

  // Trace the real wall facets, both returns and the open threshold. Inset
  // each lining past the existing ceramic rail, joining corners on a miter.
  const point=(u,v)=>{const p=wavePoint(u,v);return new THREE.Vector2(p.x,p.z);};
  const facets=Math.round((bay.end-bay.start)*WAVE_MALL.bays);
  const outline=[point(bay.start+.020,.48),point(bay.start,.48),
    ...Array.from({length:facets+1},(_,i)=>point(bay.start+i/WAVE_MALL.bays,1)),
    point(bay.end,.48),point(bay.end-.020,.48)];
  const last=outline.length-1;
  const inward=outline.slice(1).map((p,i)=>{
    const tangent=p.clone().sub(outline[i]).normalize();
    return new THREE.Vector2(-tangent.y,tangent.x);
  });
  const lining=outline.map((p,i)=>{
    const a=inward[Math.max(0,i-1)],b=inward[Math.min(i,last-1)];
    return p.clone().addScaledVector(a.clone().add(b),.162/(1+a.dot(b)));
  });
  const threshold=outline[last].clone().sub(outline[0]).normalize();
  const intoRoom=new THREE.Vector2(threshold.y,-threshold.x);
  const ceilingY=3.245;
  const uniforms={
    tileMap:{value:floor.material.map},floorSize:{value:new THREE.Vector2(plan.width,plan.depth)},
    entrance:{value:new THREE.Vector3(intoRoom.x,intoRoom.y,-intoRoom.dot(outline[0]))},
    lampA:{value:new THREE.Vector2(tanks[0].x,tanks[0].z)},
    lampB:{value:new THREE.Vector2(tanks[1].x,tanks[1].z)},
    tintA:{value:new THREE.Color(tanks[0].light.color)},
    tintB:{value:new THREE.Color(tanks[1].light.color)},clock:timeUniform,
  };
  // Soft pools on the tiles, long broken reflections toward the viewer,
  // and a moving wash on the walls and ceiling from the two cylinders.
  const finish=(surface,side=THREE.FrontSide)=>m(new THREE.ShaderMaterial({
    uniforms:{...uniforms,surface:{value:surface}},side,toneMapped:false,
    vertexShader:`varying vec3 galleryPos,eye;
      void main(){
        galleryPos=position;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        eye=inverse(mat3(modelViewMatrix))*(isOrthographic?vec3(0.,0.,1.):-mv.xyz);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`varying vec3 galleryPos,eye;
      uniform sampler2D tileMap;
      uniform vec2 floorSize,lampA,lampB;
      uniform vec3 entrance,tintA,tintB;
      uniform float surface,clock;
      vec3 pool(vec2 source,vec3 tint,float phase){
        vec2 d=galleryPos.xz-source;
        float edge=max(0.,length(d)-.96);
        float light=exp(-1.26*edge);
        float ripple=sin(d.x*4.7+d.y*2.5+galleryPos.y*2.2+clock*.84+phase);
        float ripple2=cos(d.y*5.7-d.x*3.3+clock*.61+.87*ripple);
        float wash=.88+.12*ripple*ripple2;
        if(surface<.5){
          vec3 v=normalize(eye);
          vec2 axis=v.xz/max(length(v.xz),.001);
          float forward=dot(d,axis);
          float across=dot(d,vec2(-axis.y,axis.x))+.049*ripple2;
          float reflectedY=forward*v.y/max(.001,length(v.xz));
          float trail=exp(-1.95*across*across-.48*edge)*smoothstep(0.,.65,forward)
                     *(1.-smoothstep(2.45,3.7,reflectedY));
          return tint*(.28*light*wash+trail*(.16+.036*ripple));
        }
        if(surface>1.5)return tint*(.17*light*wash);
        float belt=1.-smoothstep(1.08,1.65,abs(galleryPos.y-1.62));
        return tint*(.27*light*wash*(.29+.71*belt));
      }
      void main(){
        vec3 glow=pool(lampA,tintA,0.)+pool(lampB,tintB,2.4);
        vec3 c=vec3(.006,.009,.032)+glow;
        if(surface<.5){
          vec3 tile=texture2D(tileMap,galleryPos.xz/floorSize+.5).rgb;
          float depth=dot(entrance,vec3(galleryPos.xz,1.));
          c=tile*(c+vec3(.008,.014,.022));
          c=mix(tile,c,smoothstep(0.,.91,depth));
        }else if(surface<1.5){
          float y=galleryPos.y;
          c*=.65+.35*smoothstep(.06,.74,y);
          c*=1.-.44*smoothstep(2.94,3.24,y);
          float rail=1.-smoothstep(.014,.033,abs(y-.90));
          c+=rail*(.45*glow+vec3(.012,.025,.045));
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  }));

  const footprint=g(new THREE.ShapeGeometry(new THREE.Shape(outline.map(p=>new THREE.Vector2(p.x,-p.y)))));
  footprint.rotateX(-PI/2);
  // The new floor sits above the cloud decal. Its ceiling faces down so
  // the overhead cutaway still shows the exhibits and visitors.
  mesh(room,footprint,finish(0),0,.019,0);
  mesh(room,footprint,finish(2,THREE.BackSide),0,ceilingY,0);
  const vertices=[];
  for(let i=0;i<=last;i++){
    const a=lining[i],b=lining[(i+1)%lining.length],lo=i===last?2.85:0;
    vertices.push(a.x,lo,a.y, b.x,lo,b.y, a.x,ceilingY,a.y,
                  b.x,lo,b.y, b.x,ceilingY,b.y, a.x,ceilingY,a.y);
  }
  const panels=g(new THREE.BufferGeometry());
  panels.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  mesh(room,panels,finish(1));
}

// Echo the exterior portal just beyond the exit ring. Keep both approaches
// legible, including the overview camera looking in from outside the room.
function exitPortalGeometry(){
  const positions=[],colors=[];
  const navy=new THREE.Color("#115481"),cap=new THREE.Color(aqua),rim=new THREE.Color("#aafff8");
  const quad=(color,a,b,c,d)=>{
    positions.push(...a,...b,...c,...a,...c,...d);
    for(let i=0;i<6;i++)colors.push(color.r,color.g,color.b);
  };
  const profile=(t,width,height,z)=>[width*Math.sin(t),height*Math.cos(t)**.65,z];
  const inner=(t,z)=>profile(t,2.22,2.52,z);
  const outer=(t,z)=>profile(t,3.04,3.78,z);
  for(let i=0;i<24;i++){
    const a=PI*(i/24-.5),b=PI*((i+1)/24-.5);
    for(const z of [-.28,.28]){
      const l=profile(a,2.35,2.64,z),r=profile(b,2.35,2.64,z);
      const face=(color,...points)=>quad(color,...(z<0?points.reverse():points));
      face(rim,inner(a,z),inner(b,z),r,l);
      face(navy,l,r,outer(b,z),outer(a,z));
    }
    quad(cap,outer(a,-.28),outer(a,.28),outer(b,.28),outer(b,-.28));
    quad(rim,inner(a,.28),inner(a,-.28),inner(b,-.28),inner(b,.28));
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  return geo;
}

function studioDetails(parent,plan,isFollowing){
  const group=new THREE.Group();group.name="Aqua Paradise / skylight, hydroglass and kinetic sculpture";parent.add(group);
  const materials=new Set(),geometry=new Set(),arcs=[],timeUniform={value:0};
  const g=o=>(geometry.add(o),o);
  const m=o=>(materials.add(o),o);
  const mesh=(parent,geo,mat,x=0,y=0,z=0)=>{
    const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o;
  };
  const exit=mesh(group,g(exitPortalGeometry()),m(new THREE.MeshBasicMaterial({vertexColors:true})),
    plan.exit.x,0,plan.exit.z+.42);
  const label=createSignLettering(landmarkText("EXIT"),2.42,.62,{color:pearl,depth:.30,twoSided:true});
  label.position.y=3.12;
  g(label.geometry);
  m(label.material);
  exit.add(label);
  const porcelain=m(new THREE.MeshPhongMaterial({color:pearl,emissive:"#67b8c8",emissiveIntensity:.16,specular:"#ffffff",shininess:95}));
  const metallic=m(new THREE.MeshPhongMaterial({color:"#9cd7eb",emissive:"#2e98c6",emissiveIntensity:.22,specular:"#ffffff",shininess:140}));
  const neon=m(new THREE.MeshBasicMaterial({color:"#9ffcff",toneMapped:false}));
  const gleam=m(new THREE.MeshBasicMaterial({color:"#f0ffff",transparent:true,opacity:.40,depthWrite:false,side:THREE.DoubleSide,toneMapped:false}));
  const ico=g(new THREE.SphereGeometry(1,12,8)),bubmat=m(new THREE.MeshPhongMaterial({color:"#a4eeff",emissive:"#58cbea",emissiveIntensity:.24,specular:"#ffffff",shininess:150,transparent:true,opacity:.37,depthWrite:false}));
  const tube=(p,points,r,mat,segments=40,closed=false)=>mesh(p,g(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,closed),segments,r,8,closed)),mat);

// The Tidal Wave canopy is a continuous horseshoe, following the exact
// exterior ellipse. Nothing covers the central shark courtyard.
  const roofY=(u,v)=>4.16+.63*Math.sin(v*PI)+1.94*Math.exp(-(((u-.66)/.23)**2))*Math.sin(PI*(.18+.64*v));
  const at=(u,v,y)=>{const p=wavePoint(u,v);return new THREE.Vector3(p.x,y??roofY(u,v),p.z);};
  const glazed=m(rimGlass(new THREE.MeshPhongMaterial({color:"#5ad6e9",emissive:"#189fd5",emissiveIntensity:.18,
    specular:"#ffffff",shininess:125,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide})));
  for(let i=0;i<24;i++){
    const a=i/24,b=(i+1)/24,u=(a+b)/2;
    const arch=new THREE.Group();group.add(arch);
    const panelGroup=new THREE.Group();arch.add(panelGroup);
    // Each canopy rib curves outward from the court and lifts into the wave crest.
    if(i%2===0){
      const pts=Array.from({length:13},(_,j)=>at(a,-.10+j/12*1.16));
      tube(arch,pts,.115,porcelain,22);
      tube(arch,pts.map(p=>p.clone().add(new THREE.Vector3(0,-.085,0))),.041,neon,22);
    }
    // A continuous thin inner lip, outer rim and second glass support line.
    for(const [v,r,material] of [[-.09,.12,porcelain],[.21,.044,metallic],[1.03,.10,metallic]]){
      const pts=Array.from({length:5},(_,j)=>at(a+(b-a)*j/4,v));
      tube(arch,pts,r,material,12);
    }
    // Two faceted glazed strips, always open at the center and lightly tinted.
    for(const [from,to] of [[.03,.46],[.46,1.02]]){
      const positions=[],elements=[];
      for(let j=0;j<=5;j++){
        const k=a+(b-a)*j/5;
        positions.push(...at(k,from).toArray(),...at(k,to).toArray());
        if(j<5){const v=j*2;elements.push(v,v+1,v+2,v+1,v+3,v+2);}
      }
      const geo=g(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(positions,3)));
      geo.setIndex(elements);geo.computeVertexNormals();mesh(panelGroup,geo,glazed).renderOrder=7;
    }
    const mid=wavePoint(u,.40);
    arcs.push({arch,panelGroup,x:mid.x,z:mid.z});
  }
  // Retail lintels and clerestory bands echo the two-row glazing of Tidal
  // Wave's exterior, while the real ground-floor shop entrances stay open.
  for(const bay of WAVE_BAYS){
    const a=wavePoint(bay.start+.012,.475),d=wavePoint(bay.end-.012,.475);
    const mid=wavePoint(bay.u,.475),head=waveHeading(bay.u),w=Math.hypot(d.x-a.x,d.z-a.z);
    const portal=new THREE.Group();portal.position.set(mid.x,0,mid.z);portal.rotation.y=head;group.add(portal);
    // Shop jambs are placed at the real partition endpoints below, not
    // again on this approximate chord where they could overlap the wall.
    const fascia=m(new THREE.MeshPhongMaterial({color:bay.color,emissive:bay.color,emissiveIntensity:.09,specular:"#ffffff",shininess:88}));
    mesh(portal,g(new THREE.BoxGeometry(w,.35,.19)),fascia,0,3.02,0);
    mesh(portal,g(new THREE.BoxGeometry(w+.10,.085,.31)),porcelain,0,3.28,0);
    // Rounded, colorful retail awnings are deliberately individual rather
    // than a repeated dark arcade sign on every storefront.
    const awning=mesh(portal,g(new THREE.BoxGeometry(w*.77,.105,.68)),fascia,0,2.94,.32);
    awning.rotation.x=-.09;
    // A shallow face at the front edge carries the lettering panel instead
    // of letting the sloped awning cross the glyphs.
    mesh(portal,g(new THREE.BoxGeometry(w*.77,.36,.085)),fascia,0,2.94,.672);
    for(const x of [-w*.42,w*.42]){
      mesh(portal,g(new THREE.BoxGeometry(w*.10,1.54,.025)),glazed,x,1.15,.12).renderOrder=6;
      mesh(portal,g(new THREE.BoxGeometry(w*.10,.064,.09)),porcelain,x,.37,.12);
      mesh(portal,g(new THREE.BoxGeometry(w*.10,.058,.09)),porcelain,x,1.92,.12);
    }
    mesh(portal,g(new THREE.BoxGeometry(w-.18,.56,.025)),glazed,0,3.61,-.035).renderOrder=6;
    for(let j=1;j<4;j++)mesh(portal,g(new THREE.BoxGeometry(.05,.62,.09)),metallic,-w/2+j*w/4,3.61,0);
    mesh(portal,g(new THREE.BoxGeometry(w,.072,.14)),porcelain,0,3.96,0);
  }
  // Exactly one rounded jamb at each partition joint and free storefront
  // end. Its curved surface cannot z-fight with the flat wainscot faces.
  const jambs=new Map();
  const registerJamb=(u,v,h)=>{const key=u.toFixed(4)+":"+v.toFixed(3);jambs.set(key,{...wavePoint(u,v),h});};
  for(let i=0;i<=8;i++){registerJamb(i/8,.48,2.88);registerJamb(i/8,1,2.88);}
  for(const bay of WAVE_BAYS){registerJamb(bay.start+.020,.48,2.72);registerJamb(bay.end-.020,.48,2.72);}
  const jambBase=m(new THREE.MeshPhongMaterial({color:"#267eae",specular:"#d9fbff",shininess:70}));
  for(const {x,z,h} of jambs.values()){
    mesh(group,g(new THREE.CylinderGeometry(.133,.133,.865,12)),jambBase,x,.4325,z);
    mesh(group,g(new THREE.CylinderGeometry(.141,.141,.066,12)),metallic,x,.898,z);
    mesh(group,g(new THREE.CylinderGeometry(.129,.129,h-.931,12)),porcelain,x,(h+.931)*.5,z);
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
      float detail=1.-smoothstep(.40,1.55,length(fwidth(p)));
      float fresnel=pow(1.-abs(normalize(cameraPosition-world).y),3.);
      c=mix(c,vec3(.81,1.,.95),clamp(wave*detail*.76+fresnel*.13,0.,.86));
      gl_FragColor=vec4(c,.88);}`
  }));
  const tileRing=(x,z,r,w)=>{const rgeo=g(new THREE.RingGeometry(r-w,r,96));
    const o=mesh(group,rgeo,water,x,.025,z);o.rotation.x=-PI/2;o.renderOrder=3;
    for(const rad of [r,r-w]){
      const rim=mesh(group,g(new THREE.TorusGeometry(rad,.028,6,96)),porcelain,x,.041,z);rim.rotation.x=PI/2;
    }
  };
  // Shallow optical floor inlays have no steps or blocking colliders.
  tileRing(0,14.0,3.22,.56);tileRing(0,-10.03,3.27,.32);
  function ribbon(points,width){
    const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,.018,z)),true);
    const segments=Math.max(144,Math.ceil(curve.getLength()/.32));
    const pos=[],indices=[],ends=[[],[]];
    for(let i=0;i<=segments;i++){
      const pt=curve.getPoint(i/segments),t=curve.getTangent(i/segments);
      for(const side of [-1,1]){
        const v=new THREE.Vector3(pt.x+t.z*width/2*side,pt.y,pt.z-t.x*width/2*side);
        pos.push(v.x,v.y,v.z);ends[(side+1)/2].push(v.clone().add(new THREE.Vector3(0,.018,0)));
      }
      if(i<segments){const v=i*2;indices.push(v,v+1,v+2,v+1,v+3,v+2);}
    }
    const geo=g(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(pos,3)));
    geo.setIndex(indices);geo.computeVertexNormals();
    mesh(group,geo,water).renderOrder=3;
    for(const line of ends)tube(group,line.slice(0,-1),.025,porcelain,segments,true);
  }
  // Two independent, fully closed water courses. The outer one is an
  // uninterrupted horseshoe returning around the arrival plaza. The inner
  // one wraps the shark habitat on all four sides. No visible dead ends,
  // overlapping surfaces or X-junctions with rails running through water.
  ribbon([...Array.from({length:49},(_,i)=>{const p=wavePoint(i/48,.31);return[p.x,p.z];}),
    [17.2,8.0],[18.3,11.4],[17.2,14.3],[13.4,17.0],[8.5,18.55],[0,18.8],
    [-8.5,18.55],[-13.4,17.0],[-17.2,14.3],[-18.3,11.4],[-16.1,8.8]],.54);
  ribbon([[-10.3,6.36],[0,6.54],[10.3,6.36],[13.1,4.75],[13.55,1.15],
    [13.55,-2.15],[12.65,-4.95],[10.1,-6.20],[0,-6.31],[-10.1,-6.20],
    [-12.65,-4.95],[-13.55,-2.15],[-13.55,1.15],[-13.1,4.75]],.42);
  moonJellyGallery({parent,group,plan,g,m,mesh,timeUniform});
  addAeroWater({group,plan,g,m,mesh,timeUniform});

  // Distinctive chrome/blue leaping-dolphin sculpture on the shell pedestal;
  // living sharks, rays and fish remain inside their original actual tanks.
  const plinth=plan.props.find(p=>p.type==="aqExhibitPlinth"&&p.variant==="shell"&&p.z>10);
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
  // Oversized suspended glass spheres, with physical specular glints.
  for(const [i,[x,y,z,r]] of [[-6.6,3.92,14.1,.42],[5.9,3.75,13.8,.34],[-3.5,4.32,10.3,.26],[4.9,4.50,9.7,.49],[-6.5,4.08,-10.2,.38],[6.5,4.12,-10.7,.31]].entries()){
    const orb=new THREE.Group();orb.position.set(x,y,z);group.add(orb);
    const shell=mesh(orb,ico,bubmat);shell.scale.setScalar(r);shell.renderOrder=6;
    const rim=mesh(orb,g(new THREE.TorusGeometry(r*.97,.017,6,32)),metallic);rim.rotation.x=.73;rim.rotation.y=i*.72;
    const shine=mesh(orb,ico,gleam,-r*.35,r*.44,r*.64);shine.scale.set(r*.12,r*.21,r*.035);
  }
  function update(t){timeUniform.value=t;}
  function cutaway(azimuth,player){
    // Overview keeps the architecture readable but not an opaque roof.
    // Walk mode tucks the arch directly above the viewer out of the way.
    const follow=isFollowing();
    for(const a of arcs){
      const distance=player?Math.hypot(a.x-player.x,a.z-player.z):100;
      a.arch.visible=!follow||distance>2.1;
      a.panelGroup.visible=follow?distance>3.7:true;
    }
  }
  return {update,cutaway,dispose(){group.removeFromParent();geometry.forEach(o=>o.dispose());materials.forEach(o=>o.dispose());}};
}

export function buildAeroAquariumInterior(parent,isFollowing=()=>false){
  const gloss=new Batch([],[],lightTheme.mesh);
  const room=buildServiceInterior(aeroAquariumPlan,parent,{
    propMesh:(b,p)=>aeroProp(b,p,gloss.api(p)),
  });
  const glaze=gloss.addTo(room.group,"Aqua Paradise / glazed counters and seats");
  if(glaze)glazeFurniture(glaze);
  const decor=studioDetails(room.group,aeroAquariumPlan,isFollowing);
  const cloudTime={value:0};
  shadeAeroFloorClouds(room,cloudTime);
  const oldMotion=room.landmarkVisuals,oldCut=room.updateCutaway,oldDispose=room.dispose;
  room.landmarkVisuals={...oldMotion,update(t){cloudTime.value=t;oldMotion?.update(t);decor.update(t);}};
  room.updateCutaway=(a,p,c)=>{const hide=oldCut(a,p,c);decor.cutaway(a,p);return hide;};
  room.dispose=()=>{decor.dispose();oldDispose();};
  return room;
}


export const buildAeroAquariumPreview=buildAeroAquariumInterior;
