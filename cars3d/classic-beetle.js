import * as THREE from "three";
import { createExtrudedCarBody, computeProfileBounds } from "./geometry.js";
import { createPixelMaterial, finalizePixelTexture, shadeHex, WRAP_BANDS } from "./textures.js";

// Early Fusca reference: VW Classic 1300 and the Brazilian heritage garage.
// https://www.volkswagen-newsroom.com/en/beetle-kaefer-1300-19651967-19671973-19590
const PROFILE = [
  [-1.48,.24,"underbody"], [1.48,.24,"front"], [1.50,.40,"front"],
  [1.39,.49,"hood"], [1.15,.58,"hood"], [.81,.68,"hood"],
  [.62,.73,"windshield"], [.48,1.085,"windshield"], [.32,1.20,"roof"],
  [.08,1.255,"roof"], [-.23,1.244,"roof"], [-.49,1.18,"rearWindow"],
  [-.71,1.04,"rearWindow"], [-.92,.85,"trunk"], [-1.16,.66,"trunk"],
  [-1.39,.48,"rear"], [-1.48,.35,"rear"],
].map(([x,y,tag])=>({x,y,tag}));
const AXLES = [-.97,.97];
const TIRE_R = .25;

function texture(w,h,draw,owned) {
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext("2d"));
  const tex=finalizePixelTexture(canvas);
  owned.push(tex);
  return createPixelMaterial(tex);
}

function mesh(group,geometry,material,x=0,y=0,z=0) {
  const m=new THREE.Mesh(geometry,material);
  m.position.set(x,y,z);
  m.castShadow=true;m.receiveShadow=true;
  group.add(m);
  return m;
}

function bodyAtlas(group,color,owned) {
  const light=shadeHex(color,.10), dark=shadeHex(color,-.10);
  const b=computeProfileBounds(PROFILE), glass="#233748", highlight="#516d81", rubber="#1a2027";
  const side=texture(88,34,ctx=>{
    const x=v=>(v-b.xMin)/(b.xMax-b.xMin)*88, y=v=>(b.yMax-v)/(b.yMax-b.yMin)*34;
    const path=(pts,ink,stroke=false)=>{
      ctx.beginPath();ctx.moveTo(x(pts[0][0]),y(pts[0][1]));
      for(const [a,c] of pts.slice(1))ctx.lineTo(x(a),y(c));
      if(stroke){ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.stroke();}
      else{ctx.closePath();ctx.fillStyle=ink;ctx.fill();}
    };
    ctx.fillStyle=color;ctx.fillRect(0,0,88,34);
    ctx.fillStyle=dark;ctx.fillRect(0,29,88,5);
    const windows=[
      [[-.43,.741],[.51,.736],[.407,1.016],[.274,1.153],[.03,1.185],[-.42,1.154]],
      [[-.515,.745],[-.525,1.12],[-.65,1.054],[-.77,.937],[-.87,.79],[-.79,.75]],
    ];
    for(const points of windows){
      path(points,glass);
      path([...points,points[0]],rubber,true);
    }
    path([[.388,.77],[.31,1.113]],rubber,true);
    path([[.07,1.15],[.251,1.128],[.34,1.018]],highlight,true);
    path([[-.555,1.046],[-.653,.976]],highlight,true);
    path([[.53,.72],[.50,.35],[.32,.30],[-.42,.31],[-.48,.39],[-.48,1.13]],dark,true);
    path([[-1.24,.57],[-.84,.66],[.5,.66],[1.27,.51]],"#adbab9",true);
    path([[-.39,.641],[-.27,.641]],"#dae2e1",true);
  },owned);
  const wrap=texture(48,224,ctx=>{
    ctx.scale(2,2);
    const rect=(fill,x,y,w,h)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);};
    rect(color,0,0,24,112);
    rect(rubber,0,0,24,8);
    for(const tag of ["hood","roof","trunk"]){
      const {y0,y1}=WRAP_BANDS[tag];
      rect(light,8,y0,8,y1-y0);
      rect(color,9,y0,6,y1-y0);
      if(tag!=="roof"){
        rect(dark,11,y0,1,y1-y0);
        rect("#b0bec0",12,y0+1,1,Math.max(1,y1-y0-2));
      }
    }
    for(const tag of ["windshield","rearWindow"]){
      const {y0,y1}=WRAP_BANDS[tag];
      const inset=tag==="rearWindow"?4:2;
      rect(rubber,inset,y0+1,24-inset*2,y1-y0-2);
      rect(glass,inset+1,y0+2,22-inset*2,y1-y0-4);
      rect(highlight,inset+2,y0+3,5,1);
      rect(highlight,inset+3,y0+4,2,1);
    }
    const hood=WRAP_BANDS.hood, deck=WRAP_BANDS.trunk;
    rect("#c5d2d1",9,hood.y1-3,6,1);
    rect(dark,6,deck.y1-4,5,1);rect(dark,13,deck.y1-4,5,1);
    rect(dark,6,deck.y1-5.5,5,1);rect(dark,13,deck.y1-5.5,5,1);
    rect("#20242a",9,WRAP_BANDS.rear.y0+7,6,3);
    rect("#e6deca",10,WRAP_BANDS.rear.y0+7.5,4,2);
  },owned);
  const main=createExtrudedCarBody(PROFILE,1.06,side,wrap,{
    beltlineY:.70,cabinTaper:.155,roofCrown:.067,hoodCrown:.036,
    noseTaper:.29,tailTaper:.20,noseRound:.08,
  });
  group.add(main);
}

function shells(group,color) {
  const vertices=[],indices=[];
  for(const axle of AXLES) for(const side of [-1,1]){
    const base=vertices.length/3;
    for(let i=0;i<=10;i++){
      const a=i*Math.PI/10, arch=Math.sin(a), x=axle+.39*Math.cos(a);
      const y=.275+.347*arch;
      // A real bulbous wing surface, not a skinny tube floating over the tire.
      vertices.push(x,y-.026,side*.40,x,y+.026,side*(.55+.04*arch),
        x,y-.026,side*.745,x,y-.083,side*.747);
      if(i===0)continue;
      for(let j=0;j<3;j++){
        const k=base+(i-1)*4+j;
        if(side<0)indices.push(k,k+5,k+4,k,k+1,k+5);
        else indices.push(k,k+4,k+5,k,k+5,k+1);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  mesh(group,geometry,createPixelMaterial(color,{side:THREE.DoubleSide}));
}

function bumpers(group,chrome) {
  const points=[],index=[];
  for(const end of [-1,1]){
    const base=points.length/3;
    const zs=[-.755,-.62,-.42,0,.42,.62,.755];
    for(let i=0;i<zs.length;i++){
      const z=zs[i], frac=Math.abs(z)/.755, x=end*(1.60-.20*frac**2.6);
      const y=.344+.025*frac, bevel=frac>.94?.022:.037;
      points.push(x,y-bevel,z,x,y+bevel,z,x-end*.056,y+bevel,z,x-end*.056,y-bevel,z);
      if(!i)continue;
      for(let j=0;j<4;j++){
        const a=base+(i-1)*4+j, b=base+(i-1)*4+(j+1)%4;
        index.push(a,a+4,b+4,a,b+4,b);
      }
    }
    const last=base+(zs.length-1)*4;
    index.push(base,base+1,base+2,base,base+2,base+3,last,last+2,last+1,last,last+3,last+2);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  geo.setIndex(index);geo.computeVertexNormals();
  mesh(group,geo,chrome);
}

export function addClassicBeetleCoachwork(group,color,owned) {
  bodyAtlas(group,color,owned);
  shells(group,color);
  const chrome=createPixelMaterial("#c9d6da",{side:THREE.DoubleSide});
  const rubber=createPixelMaterial("#27282c");
  const red=createPixelMaterial("#bb2b35");
  const amber=createPixelMaterial("#c97627");
  const paint=createPixelMaterial(color);
  const front=texture(32,32,ctx=>{
    const disk=(color,x,y,r)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
    disk("#82939c",16,16,16);disk("#e0e9e8",16,16,14.5);
    disk("#66777e",16,16,12.5);disk("#beced0",16,16,10.8);
    for(let i=9;i<=23;i+=3){ctx.fillStyle="#82959b";ctx.fillRect(i,10,1,13);}
    ctx.fillStyle="#ecede4";ctx.fillRect(10,9,12,2);ctx.fillRect(11,20,10,2);
  },owned);
  bumpers(group,chrome);
  for(const s of [-1,1]){
    mesh(group,new THREE.BoxGeometry(1.03,.055,.144),rubber,.005,.267,s*.566);
    mesh(group,new THREE.BoxGeometry(.023,.033,.052),amber,1.03,.648,s*.58);
    const axis=new THREE.Vector3(.86,.50,s*.085).normalize();
    const mount=mesh(group,new THREE.CylinderGeometry(.122,.132,.057,10),paint,1.225,.54,s*.598);
    mount.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
    const lens=mesh(group,new THREE.CircleGeometry(.118,12),front,
      1.225+axis.x*.030,.54+axis.y*.030,s*.598+axis.z*.030);
    lens.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis);
    const tail=mesh(group,new THREE.SphereGeometry(.079,8,5),red,-1.253,.475,s*.615);
    tail.scale.set(.64,1.25,.82);
    const reflector=mesh(group,new THREE.CircleGeometry(.032,8),amber,-1.292,.494,s*.615);
    reflector.rotation.y=-Math.PI/2;
    for(const end of [-1,1]){
      const guard=mesh(group,new THREE.BoxGeometry(.055,.145,.046),chrome,end*1.539,.38,s*.29);
      guard.rotation.z=end*.11;
    }
  }
  const mirror=mesh(group,new THREE.SphereGeometry(.052,7,5),chrome,.46,.79,.566);
  mirror.scale.set(.62,.91,.91);
}
