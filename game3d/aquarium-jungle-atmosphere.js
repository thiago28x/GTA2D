import * as THREE from "three";
import {AQUARIUM_PATHS} from "../shared/landmark-aquarium-jungle.js";

const cap=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const mix=(a,b,t)=>a+(b-a)*t;
const noise=(x,z)=>{
  let v=Math.imul(x+739,1597334677)^Math.imul(z+127,2246822519);
  v=Math.imul(v^(v>>>15),1274126177);
  return ((v^(v>>>16))>>>0)/4294967296;
};
const slot=(x,z)=>x*4096+z;
export const isJungleAquarium=plan=>plan.exterior?.presetKey==="deepEndAquarium"||plan.aeroWave;

export function aquariumJungleFloor(plan){
  const cell=1.35,grid=new Map(),offset=(plan.depth-24)*.5;
  // Smoothed lanes are sampled once and bucketed. Floor baking only sees
  // nearby segments instead of every curve for every pixel.
  for(const [w,...path] of AQUARIUM_PATHS){
    const curve=new THREE.CatmullRomCurve3(path.map(([x,z])=>new THREE.Vector3(x,0,z+offset)));
    const pts=curve.getPoints(Math.ceil(curve.getLength()/.44));
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,div=dx*dx+dz*dz;
      if(div<1e-6)continue;
      const segment={x:a.x,z:a.z,dx,dz,div,w},margin=w+.66;
      const lx=Math.floor((Math.min(a.x,b.x)-margin)/cell),ux=Math.floor((Math.max(a.x,b.x)+margin)/cell);
      const lz=Math.floor((Math.min(a.z,b.z)-margin)/cell),uz=Math.floor((Math.max(a.z,b.z)+margin)/cell);
      for(let z=lz;z<=uz;z++)for(let x=lx;x<=ux;x++){
        const k=slot(x,z);
        if(!grid.has(k))grid.set(k,[]);
        grid.get(k).push(segment);
      }
    }
  }
  return function paint(x,z,i,j,finish,base){
    const segments=grid.get(slot(Math.floor(x/cell),Math.floor(z/cell)));
    let edge=-2;
    if(segments)for(const p of segments){
      const x1=x-p.x,z1=z-p.z,t=cap((x1*p.dx+z1*p.dz)/p.div);
      edge=Math.max(edge,p.w-Math.hypot(x1-p.dx*t,z1-p.dz*t));
    }
    const unit=finish==="sharkbed"?1.28:.96;
    const ox=x/unit+.068*Math.sin(z*3.2),oz=z/unit+.076*Math.cos(x*2.8);
    const cx=Math.floor(ox),cz=Math.floor(oz);
    let a=Infinity,b=Infinity,rock=0;
    // Irregular stone slabs, not a square/circular tile overlay.
    for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
      const qx=cx+u,qz=cz+v,r=noise(qx,qz),s=noise(qz+44,qx-13);
      const xx=ox-qx-.19-r*.61,zz=oz-qz-.18-s*.63,d=xx*xx+zz*zz;
      if(d<a){b=a;a=d;rock=noise(qx-12,qz+61);}
      else if(d<b)b=d;
    }
    const n=noise(i,j),chunk=noise(Math.floor(i/10),Math.floor(j/9));
    const boundary=Math.sqrt(b)-Math.sqrt(a);
    const infill=cap((edge+.27+(chunk-.5)*.25)/.56);
    const weather=1+(rock-.5)*.40+(n-.5)*.10+(chunk-.5)*.22;
    const seam=cap((boundary-.020-(n-.5)*.028)/.068);
    const trail=seam*(.35+.65*infill);
    let r=mix(base[0]*.60,base[0]*1.27+14,trail)*weather;
    let g=mix(base[1]*.81,base[1]*1.23+9,trail)*weather;
    let bl=mix(base[2]*.69,base[2]*1.15+9,trail)*weather;
    // Ragged moss gathers in the seams. A few tiny fallen ochre blades
    // keep even the shadowed off-trail parts from going flat black.
    if(boundary<.11&&chunk>.53){
      const m=(1-seam)*(chunk-.53)*(edge<.14?28:14);
      r+=m*.56;g+=m*1.52;bl+=m*.58;
    }
    const sx=Math.floor(x/.31),sz=Math.floor(z/.31);
    const q=noise(sx,sz),u=x/.31-sx-.53,v=z/.31-sz-.48;
    if(edge<.25&&q>.84&&Math.abs(u+v*.52)<.076&&Math.abs(v-u*.42)<.23-1.0*Math.abs(u+v*.52)){
      r+=q>.965?28:13;g+=q>.965?16:22;bl+=2;
    }
    // Static translucency at the edges of the deep and violet pools gives
    // a useful baseline even in a frozen furniture/Models Studio image.
    const water=finish==="grotto"?.58:finish==="sharkbed"?1:.24;
    const lace=Math.max(0,1-Math.abs(Math.sin(x*4.1+.65*Math.sin(z*3.4))+Math.cos(z*4.27-x*.77))*7.0);
    r+=lace*water*4;g+=lace*water*11;bl+=lace*water*17;
    return (cap(Math.round(r),0,255)<<16)|(cap(Math.round(g),0,255)<<8)|cap(Math.round(bl),0,255);
  };
}

const causticVertex=`
  varying vec2 patchUV;
  varying vec3 wp;
  void main(){
    patchUV=uv;
    wp=(modelMatrix*vec4(position,1.0)).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }
`;
const causticFragment=`
  uniform float t;
  uniform vec3 tint;
  uniform float strength;
  varying vec2 patchUV;
  varying vec3 wp;
  void main(){
    vec2 uv=(floor(vec2(wp.x+wp.z*.21,wp.z*.82+wp.y*.86)*24.0)+.5)/24.0;
    vec2 p=uv*vec2(5.1,4.7)+vec2(t*.27,-t*.19);
    p+=vec2(.78*sin(p.y*.72+t*.32),.86*cos(p.x*.61-t*.29));
    float a=abs(sin(p.x+.19*sin(p.y*2.0))+.84*cos(p.y));
    float b=abs(cos(p.x*.86-p.y*.42)+sin(p.y*.79+t*.10));
    float thin=pow(max(0.0,1.0-a*2.6),8.0);
    float thread=pow(max(0.0,1.0-b*3.6),7.0);
    vec2 rim=smoothstep(vec2(0.0),vec2(.27,.24),patchUV)*
      (1.0-smoothstep(vec2(.73,.76),vec2(1.0),patchUV));
    float fade=rim.x*rim.y*(.73+.27*cos(uv.x*.96+uv.y*1.22+t*.52));
    gl_FragColor=vec4(tint,fade*(thin*.85+thread*.40)*strength);
  }
`;
const moteVertex=`
  uniform float t;
  attribute vec3 drift;
  attribute vec4 flow;
  varying float glow;
  varying float kind;
  void main(){
    kind=flow.w;
    float q=fract(t*flow.y+flow.x);
    float pulse=sin(3.14159265*q);
    float d=t*flow.y*5.0+flow.x*14.0;
    vec3 p=position+vec3(drift.x*sin(d+q),kind<.5 ? drift.y*q : drift.y*sin(d*.67),drift.z*cos(d));
    vec4 mv=modelViewMatrix*vec4(p,1.0);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp((flow.z*pulse+.46)*(15.0/max(3.0,-mv.z)),1.0,4.3);
    glow=pulse*(kind<.5 ? .57 : .41);
  }
`;
const moteFragment=`
  varying float glow;
  varying float kind;
  void main(){
    float r=length(gl_PointCoord-.5)*2.0;
    float rim=1.0-smoothstep(.15,.43,abs(r-.64));
    float core=1.0-smoothstep(.10,.96,r);
    vec3 color=kind<.5?vec3(.53,.85,.91):kind>1.5?vec3(.99,.75,.43):vec3(.45,.94,.78);
    gl_FragColor=vec4(color,glow*(kind<.5 ? .74*rim+.17*core:core));
  }
`;
const tanks=new Set(["aqSharkTank","aqGreatReefTank","aqDeepRayTank","aqJellyTower","aqTropicalTank","aqTouchPool"]);
const sideCaps={"cyan":[.43,.92,.98],"viridian":[.37,.95,.78],"orchid":[.84,.62,.99],"blue":[.41,.72,1]};
function world(p,x,z){
  const a=p.heading??0,c=Math.cos(a),s=Math.sin(a);
  return [p.x+x*c+z*s,p.z+z*c-x*s];
}

export function buildAquariumJungleMotion(parent,plan,props){
  if(!isJungleAquarium(plan))return null;
  const root=new THREE.Group();root.name="Rainforest light and underwater particles";parent.add(root);
  const time={value:0},geos=[],mats=[],reflections=[];
  const haze=(x,y,z,w,h,ax,ay,tint="cyan",strength=.32)=>{
    const g=new THREE.PlaneGeometry(w,h),mat=new THREE.ShaderMaterial({
      vertexShader:causticVertex,fragmentShader:causticFragment,transparent:true,depthWrite:false,
      side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false,
      uniforms:{t:time,tint:{value:new THREE.Vector3(...sideCaps[tint])},strength:{value:strength}},
    });
    const patch=new THREE.Mesh(g,mat);patch.position.set(x,y,z);patch.rotation.set(ax,ay,0,"YXZ");
    patch.renderOrder=1;root.add(patch);geos.push(g);mats.push(mat);return patch;
  };
  const position=[],drift=[],flow=[];
  const speck=(p,lx,ly,lz,rate,seed,kind,vertical)=>{
    const [x,z]=world(p,lx,lz);
    position.push(x,(p.y??0)+ly,z);
    drift.push(.056+.13*noise(seed+17,4),vertical,.055+.14*noise(seed+27,11));
    flow.push(noise(seed,55),rate,1.2+1.04*noise(seed,17),kind);
  };
  for(const [i,p] of props.entries()){
    if(tanks.has(p.type)){
      const shark=p.type==="aqSharkTank",jelly=p.type==="aqJellyTower",reef=p.type==="aqGreatReefTank";
      // The mall has its own wraparound caustics, but shares the motes.
      if(!plan.aeroWave){
        const hue=jelly?"orchid":shark?"blue":reef?"viridian":"cyan";
        const [x,z]=world(p,0,p.d/2+(shark?.98:.77));
        haze(x,.016,z,p.w*(shark?.94:.97),shark?2.38:2.14,-Math.PI/2,p.heading??0,hue,shark?.31:.26);
        if(reef||jelly){
          const [x2,z2]=world(p,p.w*.40,0);
          haze(x2,.016,z2,2.10,p.d*1.02,-Math.PI/2,p.heading??0,hue,.19);
        }
      }
      const pCount=shark?100:reef?57:jelly?36:26, emitRate=jelly?3:4;
      for(let j=0;j<pCount;j++){
        const k=i*103+j,nd=noise(k,99),np=noise(k,10);
        const emit=j%emitRate===0&&p.type!=="aqTouchPool",a=np*Math.PI*2;
        let lx=(nd-.5)*p.w*.76,lz=(np-.50)*p.d*.70;
        if(jelly){lx=Math.cos(a)*(.25+nd*.63);lz=Math.sin(a)*(.25+nd*.63);}
        if(emit&&!jelly){
          const sources=shark?5:reef?3:2,which=Math.floor(nd*sources);
          lx=(which/(sources-1)-.5)*p.w*.75+(np-.5)*.22;
          lz=-p.d*(.18+.12*noise(k,54));
        }
        const y=emit?.48:.57+noise(k,31)*Math.max(.05,p.h-1.22);
        speck(p,lx,y,lz,emit?.15+nd*.054:.085+nd*.058,k,emit?0:1,emit?p.h-.91:p.type==="aqTouchPool"?.025:.123);
      }
    }
    if(p.type==="aqCanopy"&&p.variant!=="grotto"){
      for(let j=0;j<5;j++){
        const seed=i*41+j;
        speck({...p,y:0},(noise(seed,21)-.5)*p.w*.72,1.01+noise(seed,56)*2.08,
          (noise(seed,27)-.5)*p.d*.72,.108,seed,2,.21);
      }
    }
  }
  const offset=(plan.depth-24)*.5;
  // Small, softly edged reflections on the genuine perimeter and the
  // approach wall. Leave the passage, artwork and species signs alone.
  if(!plan.aeroWave){
  haze(0,2.02,-11.902+offset,10.6,2.20,0,0,"cyan",.18);
  reflections.push([haze(14.897,1.93,-2.51+offset,6.41,2.37,0,-Math.PI/2,"orchid",.22),1]);
  reflections.push([haze(-14.897,1.48,2.95+offset,5.41,2.51,0,Math.PI/2,"viridian",.19),-1]);
  reflections.push([haze(-14.897,2.00,-21.9+offset,7.1,2.52,0,Math.PI/2,"blue",.21),-1]);
  reflections.push([haze(14.897,2.00,-21.9+offset,7.1,2.52,0,-Math.PI/2,"blue",.21),1]);
  }
  if(position.length){
    const g=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(position,3))
      .setAttribute("drift",new THREE.Float32BufferAttribute(drift,3)).setAttribute("flow",new THREE.Float32BufferAttribute(flow,4));
    const m=new THREE.ShaderMaterial({vertexShader:moteVertex,fragmentShader:moteFragment,uniforms:{t:time},
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
    const motes=new THREE.Points(g,m);motes.renderOrder=2;motes.frustumCulled=false;
    root.add(motes);geos.push(g);mats.push(m);
  }
  return {update(t){time.value=((t%1200)+1200)%1200;},
    cutaway(x){for(const [patch,s] of reflections)patch.visible=x*s<.28;},
    dispose(){root.removeFromParent();geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());}};
}

