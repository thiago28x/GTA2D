// Gator Gal's: a sun-faded Gulf Coast burger stand. The menu is printed art and
// floor inlays are baked, so the chrome, tilework and food props cost only a few draws.
import * as THREE from "three";
import { createSignLettering } from "../buildings3d/world-sign.js";
import { PIXEL_FONT_5X7 } from "../buildings3d/sign-glyphs.js";

const ink=0x173a35, forest=0x216456, jade=0x388775, jadeHi=0x66ad91;
const cream=0xffe8bd, vanilla=0xf3cf9e, coral=0xe46b54, red=0xa9483c;
const brass=0xf3b653, steel=0x98b9ad, shine=0xdce3c7, charcoal=0x364344;

// Lower-left origin only at upload: artwork below is authored top-to-bottom.
function bitmap(w,h,background) {
  const data=new Uint8Array(w*h*4);
  const pixel=(x,y,c)=>{
    if(x<0||y<0||x>=w||y>=h)return;
    const i=((h-1-y)*w+x)*4;
    data[i]=c>>16;data[i+1]=c>>8;data[i+2]=c;data[i+3]=255;
  };
  const rect=(x,y,sw,sh,c)=>{
    for(let j=Math.max(0,y);j<Math.min(h,y+sh);j++)for(let i=Math.max(0,x);i<Math.min(w,x+sw);i++)pixel(i,j,c);
  };
  const poly=(points,c)=>{
    const yy=points.map(p=>p[1]);
    for(let y=Math.max(0,Math.min(...yy));y<=Math.min(h-1,Math.max(...yy));y++){
      const line=[];
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length],v=y+.5;
        if((v>=a[1])===(v>=b[1]))continue;
        line.push(a[0]+(v-a[1])*(b[0]-a[0])/(b[1]-a[1]));
      }
      line.sort((a,b)=>a-b);
      for(let i=0;i+1<line.length;i+=2)for(let x=Math.ceil(line[i]-.5);x<line[i+1]-.5;x++)pixel(x,y,c);
    }
  };
  const oval=(x,y,rx,ry,c)=>{
    for(let j=y-ry;j<=y+ry;j++)for(let i=x-rx;i<=x+rx;i++)
      if(((i-x)/rx)**2+((j-y)/ry)**2<=1)pixel(i,j,c);
  };
  const label=(s,cx,y,n,c)=>{
    const glyphs=[...s].map(ch=>PIXEL_FONT_5X7[ch]??(ch==="$"?["00100","01111","10100","01110","00101","11110","00100"]:PIXEL_FONT_5X7[" "]));
    const left=Math.round(cx-(s.length*6-1)*n/2);
    glyphs.forEach((g,k)=>g.forEach((r,j)=>[...r].forEach((bit,i)=>{
      if(bit==="1")rect(left+(k*6+i)*n,y+j*n,n,n,c);
    })));
  };
  rect(0,0,w,h,background);
  const texture=()=>{
    const t=new THREE.DataTexture(data,w,h);
    t.colorSpace=THREE.SRGBColorSpace;
    t.generateMipmaps=true;
    t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.NearestFilter;t.needsUpdate=true;
    return t;
  };
  return {pixel,rect,poly,oval,label,texture};
}

function artwork(){
  const b=bitmap(600,100,ink),{rect,oval,poly,label}=b;
  // A sign painter's mascot: coral visor, headset, two teeth and enamel cheek.
  rect(3,3,594,94,cream);rect(5,5,590,90,forest);
  for(let i=0;i<6;i++)poly([[3,23+i*12],[106,9+i*12],[106,12+i*12],[3,28+i*12]],jade);
  oval(53,51,39,39,brass);oval(53,51,35,35,0xf38b65);
  poly([[14,87],[25,66],[27,53],[23,40],[29,28],[41,23],[52,23],[62,28],[65,35],[87,34],[94,39],[95,47],[89,56],[68,61],[55,59],[51,68],[61,82],[54,88]],ink);
  poly([[20,83],[32,63],[32,54],[28,43],[34,33],[46,28],[58,31],[62,40],[87,38],[91,41],[89,48],[80,53],[62,55],[49,51],[47,68],[54,78]],0x79b968);
  poly([[42,44],[50,47],[60,48],[80,46],[91,42],[89,49],[79,55],[61,58],[51,53]],ink);
  poly([[58,50],[63,50],[61,55]],cream);poly([[79,49],[83,48],[82,53]],cream);
  oval(54,34,5,7,cream);oval(56,34,2,4,ink);oval(83,41,2,1,ink);
  poly([[24,35],[28,24],[36,17],[48,16],[54,21],[53,26],[68,22],[75,20],[72,27],[52,31]],ink);
  poly([[29,30],[32,23],[41,19],[49,19],[51,24],[44,27]],coral);
  poly([[28,32],[46,27],[67,24],[70,24],[62,28],[41,31]],0xffad83);
  oval(32,45,6,8,ink);oval(32,44,3,4,brass);
  poly([[31,49],[35,54],[44,55],[45,58],[34,57],[30,52]],ink);oval(46,56,3,2,ink);oval(46,45,4,2,coral);
  poly([[23,73],[33,67],[42,71],[53,77],[55,84],[20,84]],coral);
  poly([[29,73],[32,70],[39,83],[35,83]],cream);
  label("GATOR",162,11,4,cream);label("GAL'S",162,45,4,cream);
  rect(102,81,122,3,brass);
  // Three separate illustrated backlit panels, not rows of unreadable copy.
  const gold=0xf9c36b;
  const menu=(x,w,i)=>{
    rect(x,5,w,90,ink);rect(x+2,7,w-4,85,gold);rect(x+4,9,w-8,81,0xffdf9d);
    const mx=x+w/2;
    if(i===0){
      oval(mx,41,34,21,0xf4c17f);
      poly([[mx-27,41],[mx-24,30],[mx-17,23],[mx-6,20],[mx+7,20],[mx+20,25],[mx+26,34],[mx+27,41]],0xcf793c);
      rect(mx-25,42,50,4,jade);poly([[mx-24,46],[mx+25,46],[mx+24,53],[mx-23,53]],0x693c30);
      poly([[mx-21,45],[mx+19,45],[mx+8,51],[mx+2,47],[mx-8,47]],brass);
      rect(mx-22,54,45,5,0xdf8b42);
      for(const [xx,yy] of [[-13,32],[-2,26],[12,32],[3,35]])rect(mx+xx,yy,3,2,cream);
    }else if(i===1){
      for(let k=0;k<7;k++){
        const xx=mx-19+k*5,h=[17,23,20,30,18,26,21][k];
        rect(xx,46-h,4,h,0xc78336);rect(xx,46-h,2,h,brass);
      }
      poly([[mx-23,37],[mx-6,43],[mx+8,42],[mx+23,36],[mx+18,58],[mx-17,58]],coral);
      label("G",mx,46,1,cream);
    }else{
      poly([[mx+3,30],[mx+11,12],[mx+15,12],[mx+7,30]],red);
      oval(mx,31,18,8,0xb8d393);oval(mx-5,27,9,8,0xa4c879);
      poly([[mx-17,33],[mx+17,33],[mx+12,59],[mx-11,59]],jade);
      rect(mx-18,32,37,4,cream);poly([[mx-13,44],[mx+14,40],[mx+13,47],[mx-11,51]],cream);
      oval(mx+13,23,7,7,forest);oval(mx+13,23,5,5,0xcce98d);
    }
    rect(x+7,64,w-14,24,0xffe5a7);
  };
  menu(233,117,0);menu(352,117,1);menu(471,123,2);
  const result=b.texture();result.generateMipmaps=false;result.minFilter=THREE.NearestFilter;return result;
}

function floorPrint(plan){
  const w=Math.round(plan.width*20),h=Math.round(plan.depth*20),b=bitmap(w,h,cream);
  let seed=73;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=(i-w/2)/20,z=(j-h/2)/20,u=Math.abs(x);
    const band=Math.min(Math.abs(u-3.48),Math.abs(u-6.2));
    let c=0xd8c9a8;
    if(u>3.48&&u<6.2)c=0xabc1a7; // booth bays in sea-glass green
    if(band<.06)c=forest;
    if(z<-2.76)c=((Math.floor(i/10)+Math.floor(j/10))%2)?0xa2aca0:0x82978e;
    else if(z>4.15&&u<1.42)c=z>4.21&&u<1.35?forest:brass;
    else if(Math.abs(u-3.28)<.045)c=coral;
    const f=random();
    if(f<.022&&z>=-2.76&&!(z>4.14&&u<1.43))c=f<.008?0xa5a891:f<.016?0xe9dcbc:0xbba995;
    b.pixel(i,j,c);
  }
  // A brass-edged terrazzo medallion, not a rug or another sign: round sunset,
  // flat water and a swimming gator. Quiet margins preserve the queue sightline.
  const mx=Math.round(w/2),my=Math.round(h/2+18);
  b.oval(mx,my,36,28,0xaa9876);b.oval(mx,my,34,26,0xe7cca0);
  b.oval(mx,my,31,23,0x668f80);b.oval(mx,my,29,21,0x90ad97);
  b.oval(mx+5,my-7,10,10,0xd79667);
  const silhouette=(points,c)=>b.poly(points.map(([x,y])=>[mx+x,my+y]),c);
  silhouette([[-28,7],[-19,4],[-14,1],[-9,4],[-6,1],[0,4],[4,1],[7,1],[9,-2],[13,-2],[14,1],[23,0],[25,2],[23,4],[13,7],[-1,8],[-13,6],[-20,7]],0x376c5c);
  b.rect(mx+10,my-1,2,2,0xdfca95);
  silhouette([[-24,9],[-17,8],[-4,9],[-9,10],[-22,10]],0xd9cda3);
  silhouette([[3,9],[13,8],[20,7],[17,9],[9,10]],0xd9cda3);
  silhouette([[-13,15],[-4,13],[9,14],[5,15]],0x608f7d);
  // Non-overlapping baked contact shadows keep the wide aisles clear at 2px.
  for(const p of [plan.counter,...plan.booths,...plan.kitchen,plan.sideStation]){
    const x=Math.round((p.x-p.w/2)*20+w/2),z=Math.round((p.z-p.d/2)*20+h/2);
    b.rect(x-1,z,Math.round(p.w*20)+2,Math.round(p.d*20)+2,0x839584);
  }
  return b.texture();
}

// Single instances per shared primitive; no live lights per appliance or booth.
class Fixtures {
  constructor(){this.batches=new Map();}
  part(kind,x,y,z,w,h,d,color,rz=0,rx=0){
    if(!this.batches.has(kind))this.batches.set(kind,[]);
    const matrix=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,0,rz));
    matrix.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
    this.batches.get(kind).push([matrix,color]);
  }
  flush(group){
    for(const [kind,parts] of this.batches){
      const geo=kind==="round"?new THREE.CylinderGeometry(.5,.5,1,10):kind==="bowl"?new THREE.CylinderGeometry(.5,.34,1,10):new THREE.BoxGeometry();
      const mat=kind==="light"?new THREE.MeshBasicMaterial():new THREE.MeshLambertMaterial();
      const mesh=new THREE.InstancedMesh(geo,mat,parts.length);
      mesh.name="Gator Gal's "+kind;mesh.receiveShadow=kind!=="light";mesh.castShadow=!["light","shell"].includes(kind);
      parts.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new THREE.Color(c));});
      mesh.computeBoundingSphere();group.add(mesh);
    }
  }
}

export function buildGatorGalsInterior(plan,group){
  const hw=plan.width/2,hd=plan.depth/2,wh=plan.wallHeight;
  const f=new Fixtures(),box=f.part.bind(f,"box"),wall=f.part.bind(f,"shell"),glow=f.part.bind(f,"light");
  const disc=(x,y,z,d,h,c)=>f.part("round",x,y,z,d,h,d,c);
  const bowl=(x,y,z,d,h,c)=>f.part("bowl",x,y,z,d,h,d,c);
  const map=floorPrint(plan),art=artwork();
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(plan.width,plan.depth),new THREE.MeshLambertMaterial({map,emissiveMap:map}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;floor.name="Sea-glass terrazzo and brass aisle inlays";group.add(floor);
  group.add(new THREE.HemisphereLight(0xffedcb,0x8b948c,.55));
  // A proper cutaway: silhouette the doorway but never hide the entering player.
  wall(0,wh/2,-hd-.08,plan.width+.3,wh,.16,vanilla);
  wall(0,wh-.055,-hd,plan.width+.36,.12,.27,forest);
  wall(0,.58,-hd+.025,plan.width,1.16,.11,jade);
  for(const s of [-1,1]){
    wall(s*(hw+.08),wh/2,0,.16,wh,plan.depth,cream);
    wall(s*hw,wh-.06,0,.24,.12,plan.depth+.12,forest);
    wall(s*(hw-.012),.61,0,.12,1.2,plan.depth,jade);
    wall(s*(hw-.065),1.2,0,.12,.09,plan.depth,ink);
    wall(s*(hw-.084),1.275,0,.1,.07,plan.depth,coral);
    wall(s*(hw-.102),.13,0,.11,.22,plan.depth,forest);
    for(let i=0;i<20;i++)wall(s*(hw-.061),.62,-hd+.25+i*.52,.036,1.02,.018,jadeHi);
    const fw=hw-1.12,cx=s*(1.12+fw/2);
    wall(cx,.24,hd,fw,.48,.19,jade);wall(cx,.49,hd,fw+.06,.07,.24,forest);
    wall(s*1.16,.39,hd,.16,.78,.25,forest);wall(s*1.16,.79,hd,.2,.06,.28,brass);
    // Deep-set picture windows: afternoon glass with a single broad reflection.
    for(const wz of [-.86,2.04]){
      const ix=s*(hw-.08);
      wall(ix,2.03,wz,.14,1.25,2.58,forest);
      wall(ix-s*.085,2.03,wz,.05,1.09,2.42,0x6aa69d);
      wall(ix-s*.115,2.29,wz,.022,.49,2.4,0x87b8ad);
      wall(ix-s*.126,1.89,wz-.60,.035,.20,1.05,0xb5cdc0);
      wall(ix-s*.144,2.03,wz,.06,1.11,.075,forest);
      wall(ix-s*.14,1.42,wz,.22,.1,2.68,vanilla);
    }
    // Two cream and gold saucer sconces between the window bays.
    for(const wz of [-2.61,3.72]){
      box(s*(hw-.12),2.1,wz,.26,.36,.17,forest);
      box(s*(hw-.24),2.17,wz,.31,.075,.44,brass);
      glow(s*(hw-.24),2.11,wz,.28,.07,.37,cream);
    }
  }
  const sx=0,sy=2.29,sz=-hd+.10,sw=11.83,sh=1.57;
  wall(sx,sy,sz,sw+.16,sh+.16,.12,ink);wall(sx,sy+sh/2+.066,sz+.04,sw+.2,.055,.18,brass);
  const print=new THREE.Mesh(new THREE.PlaneGeometry(sw,sh),new THREE.MeshBasicMaterial({map:art,toneMapped:false}));
  print.name="Gator Gal's hand-painted mascot and illustrated menu";print.position.set(sx,sy,sz+.068);group.add(print);
  // High-resolution depth-tested sign pass: the food illustrations stay chunky
  // but the menu survives even the 3px renderer without tiny baked lettering.
  for(const [px,name] of [[291.5,"STACK 18"],[410.5,"FRIES 6"],[532.5,"SHAKE 9"]]){
    const label=createSignLettering(name,2.18,.49,{color:"#173a35",depth:0,compact:true});
    label.position.set((px/600-.5)*sw,sy+(.5-.762)*sh,sz+.073);
    group.add(label);
  }
  const burger=(x,y,z)=>{
    disc(x,y+.035,z,.29,.07,0xcf8547);disc(x,y+.082,z,.30,.045,0x784536);
    box(x,y+.111,z,.24,.018,.245,brass,0);disc(x,y+.13,z,.30,.04,0x71a454);
    bowl(x,y+.17,z,.275,.063,0xe7a75e);
  };
  const cup=(x,y,z,c)=>{
    bowl(x,y+.105,z,.17,.21,c);disc(x,y+.221,z,.18,.023,cream);
    box(x+.018,y+.292,z,.024,.14,.024,coral,-.15);
  };
  const carton=(x,y,z)=>{
    box(x,y+.084,z,.20,.17,.105,coral);
    for(let n=0;n<4;n++)box(x-.072+n*.048,y+.17+n%2*.026,z,.032,.105,.056,brass,(n-1.5)*.09);
  };
  // Opposed banquettes have a plinth, a rounded piped back, and channel seams;
  // the aisle side stays open so guests can actually slide in.
  plan.booths.forEach(({x,z,w,d},i)=>{
    const vinyl=x<0?jade:coral,welt=x<0?0xb7d8b0:0xfbc198,edge=x<0?forest:red;
    for(const s of [-1,1]){
      const seat=z+s*(d/2-.365),back=z+s*(d/2-.097);
      box(x,.16,seat,w-.16,.30,.57,forest);
      box(x,.34,seat,w,.19,.64,edge);box(x,.454,seat,w,.075,.65,vinyl);
      box(x,.695,back,w,.61,.16,edge);
      box(x,.76,back-s*.073,w-.05,.41,.1,vinyl,0,-s*.09);
      box(x,.978,back,w,.065,.18,welt);
      for(let n=-2;n<=2;n++)box(x+n*.316,.76,back-s*.130,.025,.365,.025,edge);
      box(x,.43,seat-s*.322,w-.035,.035,.03,welt);
    }
    disc(x,.067,z,.56,.11,ink);disc(x,.398,z,.17,.58,steel);
    box(x,.756,z,w-.27,.075,.67,steel);box(x,.811,z,w-.24,.055,.68,cream);
    const s=Math.sign(x);
    box(x+s*.53,.922,z,.21,.167,.115,steel);box(x+s*.53,1.006,z,.16,.022,.08,cream);
    if(i===0||i===3){
      box(x-s*.21,.857,z,.56,.032,.35,red);
      box(x-s*.21,.878,z,.49,.016,.29,cream);
      if(i===0)burger(x-s*.26,.891,z);else carton(x-s*.25,.895,z);
      cup(x-s*.52,.843,z+.13,i===0?jade:coral);
    }
  });

  const {x:cx,z:cz,w:cw,d:cd}=plan.counter,front=cz+cd/2;
  box(cx,.10,cz,cw-.12,.2,cd-.1,ink);box(cx,.56,cz,cw,.83,cd,jade);
  // Ribbed glazed tiles and chrome nosing, with alternating glaze rather than checker noise.
  for(let i=0;i<22;i++){
    const tw=cw/22,x=cx-cw/2+(i+.5)*tw;
    for(let j=0;j<2;j++)box(x,.39+j*.33,front+.011,tw-.021,.30,.025,[forest,jade,0x47917c,0x448c77][(i*3+j)%4]);
  }
  box(cx,.866,front+.025,cw,.058,.045,coral);
  box(cx,.96,cz,cw+.08,.13,cd+.08,steel);box(cx,1.045,cz,cw+.12,.055,cd+.1,cream);
  box(cx,.951,front+.062,cw+.1,.036,.035,shine);
  // Two register zones: counter service at left, an outgoing meal under brass lamps at right.
  const tx=cx-cw*.30;
  box(tx,1.115,cz,.56,.084,.41,ink);box(tx,1.24,cz-.04,.4,.20,.18,charcoal,0,-.16);
  box(tx,1.276,cz+.057,.30,.10,.02,0x9dd1a3,0,-.16);
  box(tx+.385,1.102,cz+.12,.205,.064,.175,forest);box(tx+.385,1.142,cz+.12,.14,.025,.1,jadeHi);
  for(let n=0;n<2;n++){
    const x=cx+1.52+n*.85;
    box(x,1.094,cz-.04,.71,.042,.44,red);box(x,1.12,cz-.04,.61,.018,.36,cream);
    if(n===0){burger(x-.11,1.132,cz-.04);carton(x+.16,1.132,cz-.02);}
    else{box(x-.06,1.28,cz-.04,.25,.31,.20,0xd7ad70);box(x-.06,1.447,cz-.04,.23,.045,.13,0xb98b51);cup(x+.19,1.132,cz+.015,jade);}
  }
  // Service pass on back wall. Distinct silhouettes: flat-top with patties,
  // fryer with wire basket handles, steel landing table with a stack of buns.
  plan.kitchen.forEach(({x,z,w,d},i)=>{
    box(x,.52,z,w-.08,.86,d-.04,charcoal);box(x,.55,z+d*.51,w-.17,.67,.04,steel);
    box(x,.95,z,w,.09,d+.05,shine);
    if(i===0){
      box(x,1.025,z,w-.13,.09,d-.10,ink);
      for(let n=0;n<4;n++)disc(x-.57+n*.35,1.084,z+(.04*(n%2)),.21,.033,0x805437);
      for(let n=0;n<3;n++)box(x-.55+n*.53,.76,z+d*.55,.13,.115,.045,ink);
    }else if(i===1){
      for(const s of [-1,1]){
        box(x+s*.44,1.018,z,.71,.055,.52,ink);
        box(x+s*.44,1.055,z,.52,.04,.34,0xcf964c);
        for(let n=0;n<4;n++)box(x+s*.44-.16+n*.10,1.089,z,.047,.037,.24,brass);
        box(x+s*.44,1.092,z+.28,.045,.045,.29,charcoal);
      }
    }else{
      box(x-.25,1,z,.66,.045,.43,0xa89361);burger(x-.27,1.027,z);
      for(let n=0;n<3;n++)disc(x+.51,1.005+n*.045,z,.43,.036,cream);
    }
  });
  // The appliance hoods sit below the menu rather than blocking it.
  for(const x of [plan.kitchen[0].x,plan.kitchen[1].x]){
    wall(x,1.445,-hd+.25,1.94,.13,.40,steel);glow(x,1.375,-hd+.33,1.76,.035,.20,0xffdaa1);
  }

  // Self-serve soda fountain along the left wall, with ordered silhouette of cup stacks and taps.
  const {x:fx,z:fz,w:fw,d:fd}=plan.sideStation;
  box(fx,.47,fz,fw-.10,.89,fd,forest);box(fx,.94,fz,fw+.04,.10,fd+.04,steel);
  box(fx-.18,1.30,fz,.53,.69,fd-.12,ink);box(fx-.12,1.66,fz,.68,.21,fd-.07,jade);
  box(fx+.235,1.655,fz,.037,.115,fd-.17,brass);
  for(let i=0;i<4;i++){
    const z=fz-.51+i*.30;
    box(fx+.102,1.41,z,.06,.17,.215,[coral,brass,jadeHi,vanilla][i]);
    box(fx+.17,1.27,z,.15,.09,.065,steel);
  }
  box(fx+.26,1.011,fz,.29,.045,fd-.13,charcoal);
  f.flush(group);
  return {map,dispose(){art.dispose();}};
}
