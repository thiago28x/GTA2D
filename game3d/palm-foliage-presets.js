// Vice Key Palm Lab — deterministic, editable geometry. No textures or browser globals.
export const PALM_VARIANTS = Object.freeze([
  {id:"vk-coconut",name:"Vice Key Coconut",style:"Coastal low-poly",detail:"The all-purpose beach palm. A slim curved trunk, scalloped blades and three coconuts.",h:4.05,r:.17,x:.48,z:.11,s:7,k:11,trunk:["#a2734b","#c49566","#735139"],leaves:["#3f7f36","#608c35","#85a946","#abc050"],mode:"scallop",n:9,l:1.87,w:.52,arc:.66,d:.44,fruit:"coconut"},
  {id:"windward-surf",name:"Windward Surf",style:"Hand-sculpted coastal",detail:"An S-curved trunk bends toward the water; the crown trails visibly in one direction.",h:3.64,r:.19,x:1.54,z:.28,s:7,k:12,trunk:["#8f6a52","#ac8c6b","#625246"],leaves:["#245b44","#3c8660","#75a96b","#a7c576"],mode:"wind",n:10,l:1.86,w:.46,arc:.75,d:.45,fruit:"coconut"},
  {id:"windward-arc",name:"Windward • Breakwater Arc",style:"Curved coastal",detail:"A long, even sweep with a high airy crown.",h:4.57,r:.175,x:1.17,z:-.47,s:7,k:9,trunk:["#8d6e51","#b49877","#645245"],leaves:["#295d48","#4a8253","#77a160","#a2bd71"],mode:"wind",curve:"arc",facing:2.38,n:9,l:1.88,w:.50,arc:.72,d:.49},
  {id:"windward-s-bend",name:"Windward • Tidal S-Bend",style:"Curved coastal",detail:"An S-shaped trunk that first leans back, then hooks forward toward the crown.",h:3.87,r:.18,x:1.30,z:.14,s:7,k:11,trunk:["#946b4b","#b38964","#66493a"],leaves:["#2e6649","#46845f","#75a16a","#a5bf6d"],mode:"wind",curve:"s-bend",facing:.39,n:9,l:1.76,w:.47,arc:.76,d:.41},
  {id:"windward-low-lean",name:"Windward • Storm Lean",style:"Curved coastal",detail:"A low sideways sweep with swept-back fronds for exposed beaches.",h:2.87,r:.19,x:2.27,z:.31,s:7,k:9,trunk:["#8a6d56","#b79b78","#61513f"],leaves:["#285a43","#3d7a57","#6d9b58","#9cb96b"],mode:"wind",curve:"storm",facing:1.82,n:8,l:1.66,w:.51,arc:.59,d:.39,fruit:"coconut"},
  {id:"retro-sunset",name:"Retro Sunset",style:"90s console",detail:"Broad angular fronds and a faceted trunk read from far away at the lowest geometry budget.",h:4.22,r:.15,x:.48,z:-.06,s:5,k:4,trunk:["#a75d48","#d58f62","#804937"],leaves:["#286435","#3f7b32","#68a549","#a5ba52"],mode:"retro",n:7,l:1.8,w:.5,arc:.55,d:.42},
  {id:"paper-lagoon",name:"Paper Lagoon",style:"Origami / graphic",detail:"Crisp folds and deep teal undersides with long, pointed origami leaves.",h:3.98,r:.18,x:-.31,z:.15,s:6,k:6,trunk:["#b18366","#d39e7b","#724e46"],leaves:["#23645f","#348d78","#75b79a","#add7ac"],mode:"origami",n:10,l:1.9,w:.70,arc:.81,d:.52},
  {id:"poolside-pop",name:"Poolside Pop",style:"Soft toy / resort",detail:"An extra-plump, round crown with rounded leaf edges, a short warm trunk and a low-poly silhouette.",h:3.19,r:.235,x:.25,z:.08,s:7,k:6,trunk:["#b8865b","#deb289","#905d42"],leaves:["#397b4a","#5d9f4e","#87bc61","#aec872"],mode:"soft",n:8,l:1.60,w:.68,arc:.70,d:.25,fruit:"coconut"},
].map(Object.freeze));

export const PALM_FOLIAGE_PRESETS = Object.freeze(PALM_VARIANTS.map(({id,name}) =>
  Object.freeze({type: "foliage:palm-"+id, id, name})));

const SEED_ORDER = {
  "vk-coconut":0, "windward-surf":1, "retro-sunset":6, "paper-lagoon":8, "poolside-pop":9,
  "windward-arc":10, "windward-s-bend":11, "windward-low-lean":12,
};

const TAU=Math.PI*2, Y=[0,1,0];
const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,s)=>a.map(v=>v*s);
const norm=a=>mul(a,1/(Math.hypot(...a)||1));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function rand(seed) {
  return ()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
}

export function palmMeshData(id) {
  const variant=typeof id==="number"?PALM_VARIANTS[id]:PALM_VARIANTS.find(v=>v.id===id);
  if (!variant) throw new RangeError("Unknown palm variant "+id);
  const random=rand(518771+37*SEED_ORDER[variant.id]);
  const positions=[], normals=[], colors=[], lower=[Infinity,Infinity,Infinity], upper=[-Infinity,-Infinity,-Infinity];
  const linear = v => v <= .04045 ? v / 12.92 : ((v+.055)/1.055)**2.4;
  const palette = new Map();
  function color(hex,light) {
    if(!palette.has(hex)) { const d=parseInt(hex.slice(1),16); palette.set(hex,[d>>16,(d>>8)&255,d&255].map(i=>linear(i/255))); }
    return palette.get(hex).map(v=>Math.min(1,Math.max(0,v*light)));
  }
  function tri(a,b,c,h,q=1) {
    const raw=cross(sub(b,a),sub(c,a));
    if(Math.hypot(...raw)<.000001) return;
    const n=norm(raw), col=color(h,q);
    for(const p of [a,b,c]) {
      positions.push(...p); normals.push(...n); colors.push(...col);
      for(let i=0;i<3;i++) { lower[i]=Math.min(lower[i],p[i]); upper[i]=Math.max(upper[i],p[i]); }
    }
  }
  function quad(a,b,c,d,h,q=1) { tri(a,b,c,h,q); tri(a,c,d,h,q); }
  function tube(centers,radii,sides,colorset,phase=0) {
    const rings=centers.map((c,i)=>{
      const a=norm(sub(centers[Math.min(i+1,centers.length-1)],centers[Math.max(0,i-1)]));
      const normal=norm(cross(a,[0,0,1]));
      const ortho=norm(cross(normal,a));
      return Array.from({length:sides},(_,j)=>{const t=phase+j/sides*TAU;return add(c,add(mul(normal,Math.cos(t)*radii[i]),mul(ortho,Math.sin(t)*radii[i])));});
    });
    for(let i=0;i<rings.length-1;i++) for(let j=0;j<sides;j++){
      const k=(j+1)%sides, stripe=colorset[(i%4===0&&colorset.length>2)?2:(j%3===1?1:0)%colorset.length];
      quad(rings[i][j],rings[i+1][j],rings[i+1][k],rings[i][k],stripe,.83+.27*random());
    }
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides, last=rings.length-1;
      tri(centers[0],rings[0][j],rings[0][k],colorset[2]??colorset[0],.85);
      tri(centers[last],rings[last][k],rings[last][j],colorset[0]);
    }
    return rings;
  }
  function stem() {
    const r=variant.r,h=variant.h;
    const trunkCenter=t=>{
      const wind=variant.mode==="wind";
      let curve=t*t;
      let z=variant.z*t*t;
      if (variant.curve==="arc") {
        curve=.25*t+.75*t*t*t;
        z+=.17*Math.sin(Math.PI*t);
      } else if (variant.curve==="s-bend") {
        curve=.67*t+.33*t*t-.31*Math.sin(TAU*t);
        z+=.23*Math.sin(Math.PI*t);
      } else if (variant.curve==="storm") {
        curve=t**1.36;
        z+=.11*Math.sin(Math.PI*t);
      } else if(wind) {
        curve=.2*t+.8*t*t-.10*Math.sin(TAU*t);
        z+=.16*Math.sin(Math.PI*t);
      }
      return [variant.x*curve,h*t,z];
    };
    const points=Array.from({length:variant.k+1},(_,i)=>trunkCenter(i/variant.k));
    const radii=points.map((_,i)=>(r*(1.11-.30*i/variant.k+(i===0?.30:0)+(i%2===0?.052:0))));
    tube(points,radii,variant.s,variant.trunk,variant.mode==="retro"?.39:.21);
    return points.at(-1);
  }
  function leafAxes(a,root,L,arch,drop,curv) {
    const F=[Math.sin(a),0,Math.cos(a)], P=[Math.cos(a),0,-Math.sin(a)];
    const mid=t=>add(root,add(mul(F,L*t),add([0,Math.sin(Math.PI*t)*arch-drop*t*t,0],mul(P,curv*t*t))));
    const right=t=>norm(add(P,mul(F,curv*t/L)));
    return {F,P,mid,right};
  }
  function folded(root,a,L,W,arch,drop,curv,kind,k) {
    const {mid,right}=leafAxes(a,root,L,arch,drop,curv);
    const branch=kind==="scallop"||kind==="wind", natural=kind==="soft";
    const ts=kind==="retro"?[0,.30,.70,1]:kind==="origami"?[0,.22,.58,.81,1]:
      branch?[0,.14,.21,.28,.35,.43,.52,.59,.68,.75,.83,.91,1]:Array.from({length:6},(_,i)=>i/5);
    const halves=1, fold=kind==="origami"?.27:kind==="retro"?.085:natural?.13:.08;
    const row=(t,i,side,j)=>{
      const p=mid(t), width=W*(Math.max(0,Math.sin(Math.PI*t))**(natural?.64:.82))*(branch&&i%2===0?.70:1)/2;
      const f=j/halves;
      return add(p,add(mul(right(t),width*f*side), [0,-fold*f*(Math.sin(Math.PI*t)**.7)*(natural?f:1),0]));
    };
    for(let i=0;i<ts.length-1;i++) for(const side of [-1,1]) for(let j=0;j<halves;j++) {
      const col=variant.leaves[side===-1?(k%4===0?2:1):(k%3===0?3:2)];
      const ring=[row(ts[i],i,side,j),row(ts[i+1],i+1,side,j),row(ts[i+1],i+1,side,j+1),row(ts[i],i,side,j+1)];
      if(side===-1)ring.reverse();quad(...ring,col,.83+random()*.30+(j===0?.08:0));
    }
  }
  function nuts(root) {
    for(let i=0;i<3;i++){
      const a=i/3*TAU,r=.15+random()*.13;
      const c=add(root,[Math.cos(a)*r,-(.12+random()*.15),Math.sin(a)*r]);
      const f=.125*(.8+random()*.36);
      tube([add(c,[0,-f*.8,0]),c,add(c,[0,f*.7,0])],[f*.31,f,f*.47],variant.mode==="soft"?4:6,["#79513b","#a77c49","#603f30"],.1);
    }
  }
  function crown(root) {
    const R=variant.leaves;
    for(let k=0;k<variant.n;k++){
      const t=k/variant.n;
      let a=.24+t*TAU+(random()-.5)*.19;
      let L=variant.l*(.82+random()*.30),W=variant.w,arch=variant.arc*(.84+random()*.38),droop=variant.d*(.82+random()*.33),curv=(random()-.5)*.27;
      const tier=k%3===0;
      if(tier){L*=.78; arch*=1.38; droop*=.47;}
      if(variant.mode==="wind") {
        a=(a*.54)+(variant.facing??1.49);
        L*=Math.sin(a)>.0?1.11:.78; curv=.46+random()*.21; droop*=1.15;
      }
      const r=add(root,[0,tier?.095:0,0]);
      folded(r,a,L,W,arch,droop,curv,variant.mode,k);
    }
    folded(root,.51,variant.l*.60,variant.w*.45,variant.arc*1.26,-.15,0,"retro",2);
    tube([add(root,[0,-.056,0]),add(root,[0,.13,0]),add(root,[0,.21,0])],[.105,.13,.065],5,[R[0],R[1],R[2]],.3);
    if(variant.fruit) nuts(root);
  }
  crown(stem());
  return {variant,positions:new Float32Array(positions),normals:new Float32Array(normals),colors:new Float32Array(colors),bounds:{min:lower,max:upper},triangles:positions.length/9};
}

// Geometry and material are immutable/shared, just like the other foliage assets.
// Create a fresh Mesh for each map entry; its transform and editor metadata are not shared.
const templatesByThree = new WeakMap();

export function createPalmMesh(THREE,id="vk-coconut",heightScale=1,leanDir=0) {
  let templates=templatesByThree.get(THREE);
  if (!templates) templatesByThree.set(THREE,templates=new Map());
  let template=templates.get(id);
  if (!template) {
    const data=palmMeshData(id);
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.BufferAttribute(data.positions,3));
    geometry.setAttribute("normal",new THREE.BufferAttribute(data.normals,3));
    geometry.setAttribute("color",new THREE.BufferAttribute(data.colors,3));
    geometry.computeBoundingSphere();
    const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
    template={data:{variant:data.variant,triangles:data.triangles,bounds:data.bounds},geometry,material};
    templates.set(id,template);
  }
  const {data,geometry,material}=template;
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=data.variant.name; mesh.scale.setScalar(heightScale); mesh.rotation.y=leanDir;
  mesh.castShadow=true; mesh.receiveShadow=true;
  mesh.userData={palmVariant:data.variant.id,triangles:data.triangles,height:data.bounds.max[1]};
  return mesh;
}
