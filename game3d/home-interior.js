// Cutaway residential rooms. Finishes and lamp bounce are baked at room-build
// time; no shadow cameras, full-room light or per-pixel dynamic lights.
import * as THREE from "three";
import {buildAquariumJungleFurniture} from "./aquarium-jungle-furniture.js";
import { buildJakeProp, buildJakeLining } from "./jake-stilt-props.js";
import { buildTrailerProp } from "./travis-interior-props.js";
import { buildNightlifeFurniture } from "./landmark-nightlife-furniture.js";
import { estateFurniture, estateWindow } from "./estate-interior-details.js";
import { magnoliaEntry, magnoliaMarble, magnoliaSash } from "./magnolia-interior-details.js";
import { buildHomeFurniture } from "./home-furniture.js";
import { buildServiceFurniture } from "./service-furniture.js";
import { buildHomeUtilityProp } from "./home-utility-props.js";
import { homePropSpec,mountHomeFixture } from "../shared/home-prop-catalog.js";
import {activityFixtureKey,buildHingedFridge,buildHomeActivityProp,createHomeFurnitureMotion} from "./home-furniture-motion.js";
import { azulejoInk, buildAzulejoArch, buildAzulejoDado } from "./azulejo-interior-details.js";

export const HOME_ATMOSPHERE = Object.freeze({
  postProfile: "home",
  background: new THREE.Color("#191921"), sunColor: 0xffe6c9,
  sunIntensity: .16, hemiIntensity: .69,
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, f) => a + (b - a) * f;
const mod = (n, d) => ((n % d) + d) % d;
const noise = (x, y) => ((Math.imul(x + 271, 1610612741) ^ Math.imul(y + 37, 805306457)) >>> 0) / 4294967295;
const cLinear = new Map();
const tColor = new THREE.Color();
function linear(color) {
  if (!cLinear.has(color)) cLinear.set(color, tColor.set(color ?? 0xffffff).toArray());
  return cLinear.get(color);
}
function srgb(color) {
  return tColor.set(color).toArray().map(c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055);
}
export function homeFurniturePalette(p) {
  return {wall:"#f2dbbe",accent:"#69958d",wood:"#a2674e",trim:"#fff0cd",textile:"#b26860",...p};
}
function toWorld(part, x, z) {
  const c=Math.cos(part.heading??0),s=Math.sin(part.heading??0);
  return [part.x+c*x+s*z,part.z-s*x+c*z];
}
function contains(poly,x,z) {
  let has=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [ax,az]=poly[i],[bx,bz]=poly[j];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)has=!has;
  }
  return has;
}
function floorPolygons(floors) {
  return floors.map(f => ({...f,poly:f.polygon??[
    toWorld(f,-f.w/2,-f.d/2),toWorld(f,f.w/2,-f.d/2),
    toWorld(f,f.w/2,f.d/2),toWorld(f,-f.w/2,f.d/2),
  ]})).reverse();
}
function lineBlocked(x,z,toX,toZ,walls){
  const ax=Math.min(x,toX),bx=Math.max(x,toX),az=Math.min(z,toZ),bz=Math.max(z,toZ);
  for(const {x1,z1,x2,z2,kind,loX=Math.min(x1,x2),hiX=Math.max(x1,x2),loZ=Math.min(z1,z2),hiZ=Math.max(z1,z2)} of walls){
    if(kind==="screen"||kind==="rail"||kind==="sill")continue;
    if (bx<loX||ax>hiX||bz<loZ||az>hiZ)continue;
    const ux=toX-x,uz=toZ-z,vx=x2-x1,vz=z2-z1,det=ux*vz-uz*vx;
    if(Math.abs(det)<1e-5)continue;
    const dx=x1-x,dz=z1-z,t=(dx*vz-dz*vx)/det,b=(dx*uz-dz*ux)/det;
    if(t>.075&&t<.94&&b>.01&&b<.99)return true;
  }
  return false;
}
function bounce(lights,walls,x,z,sample,height) {
  let amount=0;
  sample[0]=sample[1]=sample[2]=0;
  for(const lamp of lights) {
    const q=((x-lamp.x)**2+(z-lamp.z)**2+(height===undefined||lamp.y===undefined?0:(height-lamp.y)**2*.54))/lamp.radius**2;
    if(q>=1||lineBlocked(x,z,lamp.x,lamp.z,walls))continue;
    const strength=lamp.strength*(1-q)**2;
    amount+=strength;
    const color=lamp.tint??[1,.63,.32];
    for(let i=0;i<3;i++) sample[i]+=color[i]*strength;
  }
  if(amount>1)for(let i=0;i<3;i++)sample[i]/=amount;
  return Math.min(1,amount);
}

const boxShape = new THREE.BoxGeometry(1,1,1);
const ballShape = new THREE.SphereGeometry(1,8,5);
const cylinders=new Map();
function cylinderShape(top,bottom,height) {
  const r=Math.max(top,bottom);
  if(!r)return null;
  // The cache has bounded profiles because a cylinder can be scaled without
  // baking its world dimensions into the source geometry.
  const a=Math.round(8*top/r)/8,b=Math.round(8*bottom/r)/8,key=a+"/"+b;
  if(!cylinders.has(key))cylinders.set(key,new THREE.CylinderGeometry(a,b,1,10,1));
  return [cylinders.get(key),r,height,r];
}
export class Batch {
  constructor(lights,walls,ambient=1){this.pos=[];this.colors=[];this.lights=lights;this.walls=walls;this.ambient=ambient;}
  push(geometry,w,h,d,x,y,z,color,o={}){
    if(!geometry||w<=0||h<=0||d<=0)return;
    const base=linear(color),p=geometry.attributes.position,n=geometry.attributes.normal;
    const matrix=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rotX??0,o.rotY??0,o.rotZ??0));
    const local=new THREE.Vector3(),normal=new THREE.Vector3(),scale=new THREE.Vector3(w,h,d),index=geometry.index;
    const sample=[0,0,0];
    const lightAt=(px,pz,py)=>bounce(this.lights,this.walls,px,pz,sample,py);
    lightAt(x,z,y);
    for(let i=0;i<(index?.count??p.count);i++){
      const j=index?index.getX(i):i;
      local.fromBufferAttribute(p,j).multiply(scale).applyMatrix4(matrix);
      const px=local.x+x,py=local.y+y,pz=local.z+z;
      normal.fromBufferAttribute(n,j).transformDirection(matrix);
      const f=(.43+.49*Math.max(0,normal.y)+.12*Math.max(0,-normal.x)+.16*Math.max(0,normal.z))*this.ambient;
      if(o.sampleVertices||w>1.45||d>1.45)lightAt(o.sampleVertices?px:px*.88+x*.12,o.sampleVertices?pz:pz*.88+z*.12,py);
      const e=clamp(o.glow??0,0,1);
      const depthTint=normal.y>.6?0:.031;
      this.pos.push(px,py,pz);
      this.colors.push(base[0]*(mix(f,1,e)+sample[0]*.42)+sample[0]*.037,
                       base[1]*(mix(f,1,e)+sample[1]*.38)+sample[1]*.026,
                       base[2]*(mix(f+depthTint,1,e)+sample[2]*.40)+sample[2]*.022);
    }
  }
  api(origin, lights=this.lights) {
    const decorate=(shape,w,h,d,x,y,z,color,o={})=>{
      const [fx,fz]=toWorld(origin,x,z);
      this.push(shape,w,h,d,fx,(origin.y??0)+y,fz,color,{...o,rotY:(origin.heading??0)+(o.rotY??0)});
    };
    return {
      box:(w,h,d,x,y,z,color,o)=>decorate(boxShape,w,h,d,x,y,z,color,o),
      sphere:(rx,ry,rz,x,y,z,color,o)=>decorate(ballShape,rx,ry,rz,x,y,z,color,o),
      cyl:(top,bottom,h,x,y,z,color,o)=>{
        const g=cylinderShape(top,bottom,h);
        if(g)decorate(...g,x,y,z,color,o);
      },
      meshShape:(geometry,color)=>decorate(geometry,1,1,1,0,0,0,color),
      // A catalog prop may reuse an existing native low-poly mesh. Bake its
      // positioned parts into this same colored batch, then discard the
      // private temporary geometry/materials.
      model:(model,w,h,d)=>{
        model.updateMatrixWorld(true);
        const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
        const geometries=new Set(),materials=new Set();
        model.traverse(node=>{
          if(!node.isMesh||!node.geometry||Array.isArray(node.material))return;
          const geom=node.geometry.clone().applyMatrix4(node.matrixWorld);
          geom.translate(-center.x,-bounds.min.y,-center.z);
          geom.scale(w/Math.max(.001,size.x),h/Math.max(.001,size.y),d/Math.max(.001,size.z));
          decorate(geom,1,1,1,0,0,0,node.material.color.getHex(),{sampleVertices:true});
          geom.dispose();geometries.add(node.geometry);materials.add(node.material);
        });
        geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
      },
      pool:(x,z,rx,rz,color,alpha=.35)=>{
        const [fx,fz]=toWorld(origin,x,z);
        lights.push({x:fx,z:fz,radius:Math.max(rx,rz),strength:alpha});
      },
    };
  }
  addTo(group,name){
    if(!this.pos.length)return null;
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.pos,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(this.colors,3));
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
    m.name=name;group.add(m);return m;
  }
}

function floorSwatch(f,p) {
  const base={
    wood:p.floorWood??"#b7815c",tile:p.floorTile??"#e5cab0",carpet:p.floorCarpet??"#bb9f82",
    azulejo:p.floorCeramic??"#edddba",terracotta:p.terracotta??"#b16b50",
    concrete:"#797b77",lanai:"#a99d84",trailerVinyl:"#ad935b",trailerCarpet:"#8b693c",
  }[f.finish]??p.floorWood??"#b7815c";
  return srgb(f.color??base);
}
function floorSample(f,x,z) {
  const a=Math.cos(f.heading??0),b=Math.sin(f.heading??0);
  // A room finish may split an original floor polygon; keep its wood-plank
  // UV frame coherent across adjoining open kitchen and living areas.
  const frame=f.sampleFrame??f;
  const ox=x-(frame.x??0),oz=z-(frame.z??0);
  const u=a*ox-b*oz+(frame.w??0)/2,v=b*ox+a*oz+(frame.d??0)/2;
  const n=noise(Math.floor(u*72),Math.floor(v*72));
  if(f.finish==="trailerVinyl"||f.finish==="trailerCarpet"){
    const xx=Math.floor((x+5)*3.1),zz=Math.floor((z+2)*3.8);
    const darkStain=Math.max(0,1-((x-.44)**2*2.0+(z+.54)**2*9))*.43
      +Math.max(0,1-((x+1.36)**2*2.7+(z-.51)**2*7))*.36;
    const grime=noise(xx,zz)>.72 ? .10+noise(xx*7,zz)*.12 : 0;
    if(f.finish==="trailerCarpet")return .89-grime-darkStain+(n-.5)*.18;
    const line=mod(x,.34)<.014||mod(z,.34)<.014;
    const oldCheck=(Math.floor(x/.34)+Math.floor(z/.34))&1;
    const gouge=mod(x+z*.13,1.83)<.019&&noise(xx,zz)>.46;
    return (gouge?.45:line?.60:oldCheck?.86:1.07)-grime-darkStain+(n-.5)*.09;
  }
  if(f.finish==="cottoStar"){
    const dx=Math.abs(mod(x,.61)-.305),dz=Math.abs(mod(z,.61)-.305);
    if(Math.max(dx,dz)>.285)return .56;
    if(dx+dz<.109||Math.max(dx,dz)<.084)return .42;
    return dx+dz>.46?.70:1+(n-.5)*.055;
  }
  if(f.finish==="lensStone"){
    const stripe=mod(u,1.22);
    if(stripe<.024||mod(v,.81)<.022)return .68;
    return .98+.04*Math.sin(z*6+x*3)+(n-.5)*.049;
  }
  if(f.finish==="parquet"){
    const row=Math.floor(v/.82),along=u+(row%2?v:-v);
    const joint=Math.abs(mod(along,.33)-.165);
    const shade=.85+.22*noise(row,Math.floor(along/.33+.5));
    return mod(v,.82)<.04?.68:shade*(.74+.26*Math.min(1,joint/.058));
  }
  if(f.finish==="deco"){
    const edge=2.1-Math.abs(x),r=Math.hypot(x,z-1.8);
    if(edge<.23||edge>.31&&edge<.39)return .25;
    if(r<1.64){
      if(r<.29||r>1.46)return .32;
      return Math.cos(16*Math.atan2(z-1.8,x))>(r-.9)*.88?.43:1.1;
    }
    return mod(z,.94)<.028||mod(x+.47,.94)<.028?.71:1;
  }
  if(f.finish==="magnoliaMarble")return magnoliaMarble(x,z)+(n-.5)*.046;
  if(f.finish==="saltwood"){
    // World-aligned grain continues across the two interior floor zones.
    const row=Math.floor(z/.236), along=x+mod(row*1.071,1.37);
    const seam=mod(z,.236)<.023||mod(along,1.37)<.021;
    const board=noise(row*11,Math.floor(along/1.37)*17);
    const repair=x>1.24&&z>.72&&z<1.47&&row%3!==0;
    const abrasion=.04*noise(Math.floor(x*48),row*7)+.13*Math.exp(-((x-1.21)**2*2+(z-.61)**2*.65));
    return seam?.57:(repair?.69:.87+board*.22)+abrasion+(n-.5)*.07;
  }
  if(f.finish==="wood") {
    const board=Math.floor(v/.265),along=u+mod(board*3.14,1.39);
    const patch=noise(board,Math.floor(along/1.4));
    return mod(v,.265)<.018||mod(along,1.4)<.018 ? .66 : .89+patch*.17+(n-.5)*.056;
  }
  if(f.finish==="azulejo"||f.finish==="terracotta"){
    const cell=f.finish==="azulejo"?.48:.34, stagger=f.finish==="terracotta" ? (Math.floor(z/cell)&1)*cell/2 : 0;
    const line=mod(x+stagger,cell)<.013||mod(z,cell)<.012;
    return line?.66:.96+noise(Math.floor((x+stagger)/cell),Math.floor(z/cell))*.08+(n-.5)*.043;
  }
  if(f.finish==="tile"||f.finish==="lanai"){
    const row=Math.floor(v/.43),col=Math.floor(u/.43);
    if(mod(u,.43)<.023||mod(v,.43)<.023)return .66;
    return (f.finish==="tile"&&((row+col)&1)?.91:1)+(n-.5)*.048;
  }
  if(f.finish==="concrete") {
    if(Math.abs(u-(f.w??0)/2)<.017||mod(v,2.45)<.018)return .70;
    return .93+n*.13-(noise(Math.floor(u*3),Math.floor(v*5))<.22?.08:0);
  }
  return .90+n*.16;
}
function distanceToSegment(x,z,w){
  const dx=w.x2-w.x1,dz=w.z2-w.z1,l=dx*dx+dz*dz;
  if(l===0)return 100;
  const t=clamp(((x-w.x1)*dx+(z-w.z1)*dz)/l,0,1);
  return Math.hypot(x-w.x1-t*dx,z-w.z1-t*dz);
}
function buildFloor(group,polys,palette,lights,walls,obstacles){
  walls = walls.map(w=>({...w,loX:Math.min(w.x1,w.x2),hiX:Math.max(w.x1,w.x2),loZ:Math.min(w.z1,w.z2),hiZ:Math.max(w.z1,w.z2)}));
  const all=polys.flatMap(f=>f.poly),xs=all.map(a=>a[0]),zs=all.map(a=>a[1]);
  const left=Math.min(...xs)-.015,back=Math.min(...zs)-.015;
  const w=Math.max(...xs)-left+.015,d=Math.max(...zs)-back+.015;
  const nx=Math.min(768,Math.ceil(w*38)),nz=Math.min(768,Math.ceil(d*38));
  const data=new Uint8Array(nx*nz*4);
  const floorSources=polys.map(f=>({...f,bounds:[Math.min(...f.poly.map(p=>p[0])),Math.max(...f.poly.map(p=>p[0])),Math.min(...f.poly.map(p=>p[1])),Math.max(...f.poly.map(p=>p[1]))],tint:floorSwatch(f,palette)}));
  const near=(w,x,z,r)=>x>w.loX-r&&x<w.hiX+r&&z>w.loZ-r&&z<w.hiZ+r;
  const ceramic=polys.some(f=>f.finish==="azulejo")?[palette.floorCeramic??"#edddba",palette.ceramicInk??"#263f69",palette.ceramicBlue??"#346394","#b0824e"].map(srgb):null;
  const sample=[0,0,0],shadow=[0,.018,.034],glow=[.17,.15,.13];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=left+(i+.5)*w/nx,z=back+(j+.5)*d/nz;
    const f=floorSources.find(({poly,bounds:[l,r,b,t]})=>x>=l&&x<=r&&z>=b&&z<=t&&contains(poly,x,z));
    if(!f)continue;
    const lit=bounce(lights,walls,x,z,sample);
    const wallShade=walls.some(a=>near(a,x,z,.17)&&distanceToSegment(x,z,a)<.12)? .79:1;
    const under=obstacles.some(o=>Math.abs(x-o.x)<o.halfW+.035 && Math.abs(z-o.z)<o.halfD+.035)? .83 : 1;
    const fvalue=floorSample(f,x,z)*wallShade*under*(.725+lit*.22);
    const k=((nz-j-1)*nx+i)*4;
    // Neutral falloff plus the actual catalog shade (incandescent orange,
    // opaline off-white, or cool utility strips).
    const tint=f.finish==="azulejo"?ceramic[azulejoInk(x,z)]:f.tint;
    for(let c=0;c<3;c++)data[k+c]=clamp(Math.round((tint[c]*fvalue+sample[c]*glow[c]+shadow[c]*(1-lit))*255),0,255);
    data[k+3]=255;
  }
  const texture=new THREE.DataTexture(data,nx,nz);
  texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=THREE.NearestFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;
  texture.needsUpdate=true;
  // Use the actual polygon silhouette for the normals pass as well. An alpha
  // cutout over a rectangular plane otherwise leaves a black rectangular
  // outline around angled garages and a U-shaped court.
  const positions=[],uvs=[];
  for(const {poly} of polys){
    const contour=poly.map(([x,z])=>new THREE.Vector2(x,-z));
    for(const triangle of THREE.ShapeUtils.triangulateShape(contour,[])){
      const a=poly[triangle[0]],b=poly[triangle[1]],c=poly[triangle[2]];
      const top=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
      for(const k of top<0?[triangle[0],triangle[2],triangle[1]]:triangle){
        const [x,z]=poly[k];
        positions.push(x,.004,z);uvs.push((x-left)/w,(back+d-z)/d);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({map:texture,alphaTest:.42,toneMapped:false}));
  mesh.name="Baked floor finishes, apartment pools and contact shadows";
  group.add(mesh);
  return texture;
}

function wallParts(w,style,lights,walls,base,uppers,group,polys,props){
  const dx=w.x2-w.x1,dz=w.z2-w.z1,length=Math.hypot(dx,dz);
  if(length<.06)return;
  const outer=w.kind!=="partition",ang=-Math.atan2(dz,dx);
  const x=(w.x1+w.x2)/2,z=(w.z1+w.z2)/2;
  const n=[-dz/length,dx/length];
  const inward=w.inside??(polys.some(f=>contains(f.poly,x+n[0]*.11,z+n[1]*.11))?1:-1);
  const camper=style.style==="teardrop";
  const trailer=camper||style.style==="travisTrailer";
  const low=outer?(trailer?.44:.65):1.00, hi=w.height??style.wallHeight;
  const p={x,z,heading:ang},lower=base.api(p);
  const frame=style.trim,wall=w.color??style.wall,accent=style.accent,rail="#53443d";
  const stilt=style.style==="jakeStilt";
  const screens=w.kind==="screen",garage=Boolean(w.garageDoor),door=Boolean(w.entryDoor||w.door);
  const pane=Boolean(w.window)&&length>(camper?.78:1.05);
  const thickness=outer?.145:.115;
  const isUtility=w.role==="garage"||w.role==="carport";
  const painted=(garage||isUtility)?"#969b8e":screens?"#8c9c87":wall;
  if(w.kind==="sill"){
    lower.box(length+.022,.125,.16,0,.062,0,wall);
    lower.box(length+.022,.029,.18,0,.128,0,frame);
    return;
  }
  if(w.kind==="rail") {
    const railHeight=Math.min(.85,hi);
    const posts=Math.max(1,Math.round(length/.51));
    lower.box(length+.025,.062,.115,0,railHeight,0,frame);
    lower.box(length,.049,.092,0,.17,0,frame);
    for(let i=0;i<=posts;i++)lower.box(.056,railHeight,.063,(i/posts-.5)*length,railHeight/2,0,frame);
    return;
  }
  const frontHeight=Math.min(low,hi);
  const gap=garage?(Number(w.garageDoor?.width)||length-.1):Math.min(1,length-.08);
  lower.box(length+.026,frontHeight,thickness,0,frontHeight/2,0,painted);
  // Stop the chair rail and skirting at the jambs.
  const trimWidth=door?(length-gap)/2:length;
  if(trimWidth>.04)for(const u of door?[-(length+gap)/4,(length+gap)/4]:[0]){
    lower.box(trimWidth+.032,.038,thickness+.032,u,frontHeight-.006,0,frame);
    lower.box(trimWidth+.015,.10,thickness+.044,u,.066,0,garage?"#575b58":frame);
  }
  if(!stilt&&!screens&&!garage&&!door){
    lower.box(length,.30,.018,0,.247,inward*(thickness*.5+.008),isUtility?"#5d6266":accent);
    lower.box(length,.039,.022,0,.414,inward*(thickness*.5+.014),frame);
    if(!outer){
      lower.box(length,.30,.018,0,.247,-inward*(thickness*.5+.008),accent);
      lower.box(length,.048,.022,0,.414,-inward*(thickness*.5+.014),frame);
    }
  }
  if(style.style==="magnolia"&&!door&&!isUtility){
    const panels=Math.ceil(length/.83),pitch=length/panels;
    for(const side of outer?[inward]:[-1,1]){
      const face=side*(thickness/2+.024);
      for(let i=0;i<panels;i++){
        const u=(i+.5)*pitch-length/2;
        lower.box(pitch-.054,.248,.022,u,.247,face,"#25493f");
        lower.box(pitch-.105,.198,.029,u,.247,face+side*.004,"#4b7968");
      }
      lower.box(length,.024,.032,0,.454,face,"#d4a35b");
    }
  }
  if(style.style==="azulejo"&&w.ceramic&&!door)
    buildAzulejoDado(lower,length,inward,inward*(thickness*.5+.023),frame);
  if(stilt&&!door){
    const seed=Math.trunc(x*1477+z*9127);
    const lining={length,inward,outer,seed,region:w.lining,face:inward*(thickness*.5+.007)};
    buildJakeLining(lower,{...lining,y0:.035,y1:frontHeight-.029});
    if(!outer)buildJakeLining(lower,{...lining,face:-lining.face,inward:-inward,y0:.035,y1:frontHeight-.029});
  }
  if(garage||door) {
    const inset=w.slider?"#546f70":garage?"#465652":"#654334";
    lower.box(gap-.07,door?frontHeight:frontHeight-.06,thickness+.022,0,frontHeight/2,0,w.slider?"#7c9996":garage?"#a5aca3":"#9b694a");
    lower.box(gap+.04,.05,thickness+.10,0,.08,0,inset);
    for(const side of [-1,1])lower.box(.075,frontHeight,thickness+.085,side*gap/2,frontHeight/2,0,inset);
    if(garage){
      for(let y=.19;y<frontHeight;y+=.24)
        lower.box(gap-.07,.024,thickness+.051,0,y,0,"#647371");
    }
  }
  if(hi<=frontHeight+.045)return;
  if(!outer&&!w.fullHeight&&!style.localCutaway)return;
  const high=style.localCutaway?base:new Batch(lights,walls),upper=high.api(p),span=hi-frontHeight;
  if(screens){
    // Screen cloth is suggested by the tinted sash and mosquito strips rather
    // than a big smoky overlay, which would hide the garden-room furniture.
    upper.box(length,.072,thickness,0,hi-.04,0,frame);
    const bays=Math.max(1,Math.round(length/1.23));
    for(let bin=0;bin<=bays;bin++){
      const o=(bin/bays-.5)*length;
      upper.box(.052,span,thickness*.65,o,frontHeight+span/2,0,"#738c86");
    }
    upper.box(length,.037,.040,0,1.33,0,"#798f84");
  }else if(garage||door) {
    const maxY=Math.min(garage?(Number(w.doorHeight??w.garageDoor?.height)||2.04):2.02,hi-.04);
    // The leaf is narrower than the authored wall bay. Back the full surround.
    const backingBottom=garage?maxY:frontHeight;
    upper.box(length,hi-backingBottom,thickness,0,(hi+backingBottom)/2,0,painted);
    if(style.style==="magnolia"&&w.entryDoor)
      magnoliaEntry(upper,gap,maxY,thickness,inward);
    const railColor=w.slider?"#688887":garage?"#475854":"#623e37";
    upper.box(gap-.065,maxY-frontHeight,thickness+(garage?.017:.022),0,(maxY+frontHeight)/2,0,w.slider?"#7c9996":garage?"#a0aaa5":"#9b694a");
    for(const side of [-1,1])upper.box(.075,maxY-frontHeight,thickness+.085,side*gap/2,(maxY+frontHeight)/2,0,railColor);
    upper.box(gap+.083,.077,thickness+.09,0,maxY,0,railColor);
    if(garage){
      const glassY=maxY-.22;
      for(let y=frontHeight+.095;y<maxY;y+=.23)upper.box(gap-.07,.023,thickness+.055,0,y,0,"#657571");
      if(gap>1.25)for(const off of [-.30,-.10,.10,.30]){
        upper.box(gap*.16,.128,thickness+.061,gap*off,glassY,0,"#4d6667");
        upper.box(gap*.15,.024,thickness+.067,gap*off,glassY+.036,0,"#a3c0ba");
      }
      upper.box(.22,.055,thickness+.11,0,.86,0,"#384846");
    }else if(w.slider){
      const glassSide=inward*(thickness*.5+.028);
      upper.box(gap-.087,1.10,.041,0,1.28,glassSide,"#4a6e7a");
      upper.box(gap-.106,.25,.045,0,1.52,glassSide+inward*.016,"#87ada7");
      upper.box(.039,1.15,.066,0,1.28,glassSide+inward*.019,"#c6d1bb");
      upper.box(.037,.191,.059,.074,1.23,glassSide+inward*.047,"#344d58");
    }else {
      upper.box(.14,.046,thickness+.085,gap*.35,1.03,0,"#d9ad68");
      upper.box(gap*.65,.53,thickness+.028,0,1.55,0,"#b67c58");
      upper.box(gap*.49,.38,thickness+.045,0,1.55,0,"#825340");
    }
  }else {
    // Subdivide the strip without introducing seams, so local lamp color
    // reaches the nearby plaster rather than washing the whole wall at once.
    const cells=Math.max(1,Math.ceil(length/.66));
    for(let i=0;i<cells;i++)upper.box(length/cells+.001,span,thickness,((i+.5)/cells-.5)*length,frontHeight+span/2,0,painted,{sampleVertices:true});
    upper.box(length+.034,.058,thickness+.035,0,hi-.022,0,frame);
    if(style.style==="magnolia"&&!isUtility){
      upper.box(length,.12,.20,0,hi-.112,0,frame);
      upper.box(length,.028,.21,0,hi-.189,0,"#b28954");
    }
    if(isUtility){
      upper.box(length,.038,.025,0,1.26,inward*(thickness*.5+.014),"#c49e58");
      upper.box(length,.033,.019,0,1.30,inward*(thickness*.5+.012),"#7c6954");
    }
    if(stilt)buildJakeLining(upper,{length,y0:frontHeight,y1:hi-.033,inward,outer,
      seed:Math.trunc(x*1477+z*9127),region:w.lining,face:inward*(thickness*.5+.007)});
    if(trailer){
      const surface=inward*(thickness*.5+.014);
      // Nicotine-stained fake walnut with channel seams and water marks.
      for(let i=1;i<Math.ceil(length/.19);i++){
        const px=-length/2+i*.19;
        upper.box(.012,span-.08,.016,px,frontHeight+span/2,surface, i%3?"#8d683f":"#71533a");
        if(noise(Math.round(x*47)+i,Math.round(z*41))>.72) for(let k=0;k<3;k++){
          const stain=Math.max(.065,.19-.033*k);
          upper.box(.035+k*.017,stain,.012,px+.035*k,hi-.16-.073*k,surface+inward*.012,k%2?"#7b6c47":"#655840");
        }
      }
    }
    if(trailer&&!camper&&length>1.40&&z<-.95){
      const nearStove=x>.5;
      const surface=inward*(thickness*.5+.024);
      if(nearStove){
        // Soot over the hob, spreading in stepped pixel clusters.
        for(let i=0;i<18;i++){
          const px=(noise(i,74)-.30)*length*.69;
          const py=1.26+noise(i,101)*.45;
          const dark=noise(i,38)>.52;
          upper.box(.041+noise(i,9)*.10,.033+noise(i,15)*.10,.018,px,py,surface,
            dark?"#5e5238":"#776039");
        }
      }else if(x> -1.7){
        // A crooked paper calendar hangs over the far end of the bench.
        const cx=-length*.36, cy=1.47;
        upper.box(.24,.38,.021,cx,cy,surface,"#bcb089",{rotZ:.10});
        upper.box(.20,.125,.027,cx-.005,cy+.104,surface+inward*.014,"#9d6039",{rotZ:.10});
        for(let i=0;i<4;i++)upper.box(.16,.012,.020,cx,cy-.012-i*.030,surface+inward*.017,"#787358",{rotZ:.10});
        upper.box(.040,.042,.024,cx-.023,cy-.074,surface+inward*.029,"#904b37",{rotZ:.10});
      }
    }
    if(pane){
      const candidates=length>4.35
        ? (style.localCutaway ? [-.26,.26,-.32,.32,0] : [-.26,.26,0])
        : [0,-.17,.17];
      const fw=w.privacyWindow?Math.min(.86,length*.47):trailer&&w.role==="windshield"?length*.84:Math.min(1.50,length*.52),fy=Math.min(w.privacyWindow?1.87:1.57,hi-.50);
      const layer=inward*(thickness*.5+.016),selected=[];
      const blockers=props.filter(p=>(p.h>1.12&&p.solid&&["kitchenRun","fridge","bookshelf","shower","garageRack","workbench","wardrobe","storageShelf","vanity"].includes(p.type))||
        ((p.cutawayFixture||p.mountWall)&&["artwork","wallSconce"].includes(p.type)));
      for(const k of candidates) {
        const wx=k*length;
        if(selected.length>=(length>6.3?2:1))break;
        if(Math.abs(wx)+fw/2+.09>length/2||selected.some(v=>Math.abs(wx-v)<fw+.26))continue;
        const [vx,vz]=toWorld(p,wx,.22*inward);
        const obstructed=blockers.some(o=>{
          const a=o.heading??0,c=Math.cos(a),s=Math.sin(a),dx=vx-o.x,dz=vz-o.z;
          const reach=o.mountWall ? fw/2+(style.style==="maravilla" ? .3 : .18) : fw*.42;
          return Math.abs(c*dx-s*dz)<o.w/2+reach&&Math.abs(s*dx+c*dz)<o.d/2+.27;
        });
        if(!obstructed)selected.push(wx);
      }
      for(const wx of selected){
        if(!isUtility&&!w.privacyWindow&&["tidelens","aurelia","maravilla"].includes(style.style)){
          estateWindow(upper,style.style,wx,fw,layer,inward);
          continue;
        }
        if(style.style==="magnolia"&&!isUtility){
          magnoliaSash(upper,wx,fw,layer,inward,w.fanlight);
          continue;
        }
        const mode=Math.round(Math.abs(x*1.27+z*1.83+wx*3.3))%3;
        const frameTint=trailer?"#675842":stilt?"#776b55":mode===2?style.wood:frame;
        if(w.privacyWindow){
          upper.box(fw+.10,.52,.055,wx,fy,layer,frameTint);
          upper.box(fw,.41,.064,wx,fy,layer+inward*.014,"#9eb9b9");
          upper.box(fw-.08,.14,.07,wx,fy+.10,layer+inward*.02,"#bfd3d0");
          upper.box(.035,.42,.08,wx,fy,layer+inward*.025,frameTint);
          continue;
        }
        upper.box(fw+.10,.89,.055,wx,fy,layer,frameTint);
        upper.box(fw,.77,.064,wx,fy,layer+inward*.014,mode===1?"#526b76":"#58797a");
        upper.box(fw-.09,.29,.070,wx,fy+.17,layer+inward*.018,mode===2?"#a0b7a0":"#87a4a2");
        upper.box(fw+.18,.069,.135,wx,fy-.43,layer+inward*.034,frameTint);
        upper.box(.045,.79,.077,wx,fy,layer+inward*.018,frameTint);
        upper.box(fw-.05,.044,.078,wx,fy-.043,layer+inward*.024,frameTint);
        if(camper){
          const face=layer+inward*.09;
          upper.box(fw+.17,.04,.04,wx,fy+.42,face,style.wood);
          for(const side of [-1,1])for(let i=0;i<4;i++){
            const u=wx+side*(fw*.5+.025-i*.04);
            upper.box(.045,.715,.04,u,fy+.05,face+inward*(i%2)*.018,i%2?style.textile:"#e98168");
            upper.box(.046,.057,.05,u,fy-.1,face+inward*.025,style.trim);
          }
        }else if(trailer){
          const why=layer+inward*.069;
          upper.box(fw+.04,.065,.060,wx,fy+.43,why,"#7c5334");
          for(let i=0;i<9;i++){
            const ch=.33+(i%3)*.084;
            upper.box(.055,ch,.028,wx-fw*.43+i*fw*.038,fy+.39-ch/2,why,inward===1&&i%2?"#9b6838":"#a78455");
          }
          if(x>=.2||x< -2.1)for(const [a,y,angle] of [[.14,.09,.47],[.19,.075,-.82]])
            upper.box(.25,.027,.018,wx+fw*a,fy+y,why,"#b7a07b",{rotZ:angle});
        }else if(mode===0){
          // Roll-up reed blind: an inset cloth header and a tiny pull cord.
          upper.box(fw-.06,.22,.080,wx,fy+.252,layer+inward*.036,"#bfa171");
          for(let i=0;i<4;i++)upper.box(fw-.065,.011,.082,wx,fy+.172+.047*i,layer+inward*.038,"#957b57");
          upper.box(.017,.31,.046,wx+fw*.39,fy+.05,layer+inward*.074,"#e0c8a2");
        }else if(mode===1){
          // Short cafe curtains leave the dusk glass readable.
          for(const side of [-1,1])for(let i=0;i<3;i++)upper.box(.040,.68-i*.05,.065,wx+side*(fw*.39-.038*i),fy+.05+i*.029,layer+inward*(.064+.009*i),i%2?style.textile:frame);
          upper.box(fw+.12,.037,.046,wx,fy+.417,layer+inward*.066,style.wood);
        }else {
          upper.box(fw-.08,.06,.072,wx,fy+.254,layer+inward*.032,"#b4c9b7");
          upper.box(.062,.062,.105,wx+fw*.29,fy-.386,layer+inward*.075,"#654437");
        }
      }
    }else if(length>1.35){
      // A narrow pale switch plate with a contrasting toggle.
      upper.box(.09,.126,.025,-length*.25,1.04,inward*(thickness/2+.017),"#e5d5ac");
      upper.box(.023,.04,.025,-length*.25,1.047,inward*(thickness/2+.035),rail);
    }
  }
  if(style.localCutaway)return;
  const mesh=high.addTo(group,`Upper ${screens?"screen":garage?"garage":"cutaway"} wall`);
  if(mesh)uppers.push({mesh,normalX:-inward*n[0],normalZ:-inward*n[1]});
}

function lookupProp(p,palette) {
  return {...homePropSpec(p),palette};
}
function lampsFor(all){
  return all.flatMap(p=>p.light?[{x:p.x,z:p.z,y:(p.y??0)+p.light.y,radius:p.light.radius,strength:p.light.strength,
    tint:srgb(p.color??p.light.color)}]:[]);
}
// Shared with the Models Studio so its isolated props use the finished mesh
// (including the hinged fridge door) rather than a second display model.
export function buildHomePropMesh(entry) {
  const {p,api:b}=entry;
  if(p.type==="fridge")return buildHingedFridge(entry);
  if(Object.hasOwn(estateFurniture,p.type)){estateFurniture[p.type](b);return;}
  if(p.type.startsWith("night")&&buildNightlifeFurniture(p.type,b,p))return;
  if(!buildAquariumJungleFurniture(p.type,b,p)&&!buildHomeFurniture(p.type,b,p)&&!buildHomeUtilityProp(p.type,b,p)&&!buildServiceFurniture(p.type,b,p)&&!buildTrailerProp(p.type,b,p))buildJakeProp(p.type,b,p);
  return buildHomeActivityProp(entry);
}
// Project each floor polygon into wall coordinates once. This also covers
// rotated garages and rooms split into several clipped floor fragments.
function localWallVisibility(items,polys){
  const zones=polys.map(f=>({
    space:f.space??f.room??f.role, poly:f.poly,
    left:f.x-f.w/2, right:f.x+f.w/2, back:f.z-f.d/2, front:f.z+f.d/2,
  }));
  const panels=items.map(({mesh,wall:w})=>{
    const x=w.x1,z=w.z1,length=Math.hypot(w.x2-x,w.z2-z);
    const tx=(w.x2-x)/length,tz=(w.z2-z)/length,spaces=new Set();
    for(const r of zones){
      let lo=Infinity,hi=-Infinity,near=Infinity,far=-Infinity;
      for(const [vx,vz] of r.poly){
        const u=(vx-x)*tx+(vz-z)*tz,v=(vz-z)*tx-(vx-x)*tz;
        lo=Math.min(lo,u);hi=Math.max(hi,u);
        near=Math.min(near,v);far=Math.max(far,v);
      }
      if(lo<length-.01 && hi>.01 && near<.12 && far>-.12)spaces.add(r.space);
    }
    return {mesh,x,z,tx,tz,length,spaces,height:w.height};
  });
  return (azimuth=0,player,camera)=>{
    const px=player?.x,pz=player?.z;
    let space=null;
    for(const r of zones){
      if(px>=r.left-.001&&px<=r.right+.001&&pz>=r.back-.001&&pz<=r.front+.001&&contains(r.poly,px,pz)){
        space=r.space;break;
      }
    }
    const dx=camera?camera.x-px:Math.sin(azimuth)*4.6;
    const dz=camera?camera.z-pz:Math.cos(azimuth)*4.6;
    const eyeY=camera?.y??5.7;
    for(const {mesh,x,z,tx,tz,length,spaces,height} of panels){
      const distance=dz*tx-dx*tz;
      if(!spaces.has(space)||Math.abs(distance)<.001){mesh.visible=true;continue;}
      // Finite eye-to-avatar segment with extra clearance at the jamb
      // when restoring a wall, so small orbit changes do not flicker.
      const t=((z-pz)*tx-(x-px)*tz)/distance;
      const margin=mesh.visible ? .39 : .51;
      let cut=false;
      if(t>0 && t<1+.1/Math.abs(distance) && .42+(eyeY-.42)*t<height+.08){
        const u=(px-x+t*dx)*tx+(pz-z+t*dz)*tz;
        cut=u>=-margin && u<=length+margin;
      }
      mesh.visible=!cut;
    }
  };
}

const wallUnits=new Set(["fridge","wallSconce","artwork","utilityLamp","reefCabinet","magnoliaHearth","nightBottleWall","orchardFountain",
  "decoConsole","bookshelf","wardrobe","garageRack","workbench","storageShelf","shower"]);
function supportingWall(p,walls){
  const x=p.x-Math.sin(p.heading??0)*p.d/2,z=p.z-Math.cos(p.heading??0)*p.d/2;
  return walls.find(w=>w.kind!=="sill"&&distanceToSegment(x,z,w)<.21);
}

export function buildHomeInterior(plan,parent){
  const group=new THREE.Group();
  group.name=`${plan.label} · ground floor`;
  parent.add(group);
  const palette=homeFurniturePalette(plan.palette),style={...palette,style:plan.style,localCutaway:plan.localCutaway,wallHeight:plan.wallHeight??2.36};
  const walls=plan.localCutaway ? plan.walls.map(w=>
    w.kind==="partition" && w.height<style.wallHeight ? {...w,height:style.wallHeight} : w
  ) : plan.walls;
  const polys=floorPolygons(plan.floors),props=plan.props.map(p=>{
    const spec=lookupProp(p,palette);
    return plan.rooms||plan.localCutaway ? mountHomeFixture(spec,walls,plan.localCutaway) : spec;
  });
  const lights=lampsFor(props),uppers=[];
  const base=new Batch(lights,walls);
  // Each solid wall and its mounted pieces share one switchable mesh.
  const localWalls=plan.localCutaway?new Map():null;
  for(const wall of walls){
    let batch=base;
    if(localWalls && wall.kind!=="sill" && wall.kind!=="rail"){
      batch=new Batch(lights,walls);
      localWalls.set(wall,batch);
    }
    wallParts(wall,style,lights,walls,batch,uppers,group,polys,props);
  }
  if(plan.arches?.length && (plan.style==="azulejo"||plan.style==="maravilla")){
    const loggia=new Batch(lights,walls);
    for(const arch of plan.arches){
      if(localWalls){
        const dx=Math.cos(arch.heading)*arch.width/2,dz=-Math.sin(arch.heading)*arch.width/2;
        const batch=new Batch(lights,walls);
        buildAzulejoArch(batch.api(arch),arch);
        localWalls.set({x1:arch.x-dx,z1:arch.z-dz,x2:arch.x+dx,z2:arch.z+dz,height:arch.spring+arch.rise+.16},batch);
      }else buildAzulejoArch((arch.front?loggia:base).api(arch),arch);
    }
    const arcade=loggia.addTo(group,plan.label+" · loggia arches");
    if(arcade)uppers.push({mesh:arcade,normalX:0,normalZ:1});
  }
  base.addTo(group,"Cutaway walls, trim, and thresholds");
  const furniture=new Batch(lights,walls);
  const extraPools=[];
  // Group elevated wall-mounted fixtures by facade normal, so cutaway
  // walls hide their own attachments rather than leaving floating lamps.
  const wallFurniture=new Map(),motions=new Map();
  const makeBatch=()=>new Batch(lights,walls);
  for(const [i,p] of props.entries()) {
    let batch=furniture;
    if(localWalls){
      // Built-ins on the far face of a partition would otherwise obscure
      // the occupant even after the wall itself disappears.
      const backing=p.mountWall ?? (wallUnits.has(p.type) && supportingWall(p,walls));
      if(backing)batch=localWalls.get(backing)??furniture;
    }
    if(p.cutawayFixture){
      const {normalX,normalZ}=p.cutawayFixture,key=normalX.toFixed(4)+","+normalZ.toFixed(4);
      if(!wallFurniture.has(key))wallFurniture.set(key,{batch:new Batch(lights,walls),normalX,normalZ});
      batch=wallFurniture.get(key).batch;
    }
    const b=batch.api(p,extraPools);
    const motion=buildHomePropMesh({p,api:b,makeBatch,group});
    // Keep the hinged door with its cabinet when the backing wall vanishes.
    if(motion?.kind==="fridge" && batch!==furniture)(batch.hinges??=[]).push(motion.node);
    if(motion)motions.set(activityFixtureKey(i),motion);
  }
  for(const {batch,normalX,normalZ} of wallFurniture.values()){
    const mesh=batch.addTo(group,"Wall-mounted residential fixtures");
    if(mesh)uppers.push({mesh,normalX,normalZ});
  }
  if(localWalls)for(const [wall,batch] of localWalls){
    const mesh=batch.addTo(group,"Residential wall and fittings");
    if(mesh){
      if(batch.hinges)mesh.add(...batch.hinges);
      uppers.push({mesh,wall});
    }
  }
  furniture.addTo(group,"Batched residential furnishings");
  const obstacles=props.filter(p=>p.solid)
    .map(p=>({x:p.x,z:p.z,halfW:p.w/2,halfD:p.d/2}));
  const texture=buildFloor(group,polys,palette,[...lights,...extraPools],walls,obstacles);
  const updateCutaway = plan.localCutaway ? localWallVisibility(uppers,polys) : (azimuth=0)=>{
    const x=Math.sin(azimuth),z=Math.cos(azimuth);
    for(const item of uppers) item.mesh.visible=x*item.normalX+z*item.normalZ<-.08;
  };
  updateCutaway();
  const furnitureMotion=createHomeFurnitureMotion(motions);
  return {group,updateCutaway,furnitureMotion,dispose(){
    furnitureMotion.dispose();
    texture.dispose();
    group.traverse(node=>{node.geometry?.dispose();node.material?.dispose();});
    parent.remove(group);
  }};
}
