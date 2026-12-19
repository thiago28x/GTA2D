import * as THREE from "three";
import { SUDDEN_FOAM as cfg } from "../../shared/sudden-foam.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

export function buildSuddenFoam(recipe, textures) {
  const root = new THREE.Group();
  const { lotW,lotD,shellW,shellD,shellH,portalW,portalH,bubbleMachine,exitPost } = cfg;
  const hw=shellW/2, hd=shellD/2, opening=portalW/2;
  const seed=recipe.seed || 5946;
  const asphaltMap=createConcreteTexture("#56565a",seed);
  textures.push(asphaltMap);
  const pixel=color=>createPixelMaterial(color);
  const asphalt=createPixelMaterial(asphaltMap);
  const sidewalk=pixel("#c5bbb4"), inner=pixel("#278988"), stripe=pixel("#fff1c6");
  const dark=pixel("#252f42"), mint=pixel("#80d4be"), coral=pixel("#d65456");
  const golden=pixel("#f2b744"), yellow=pixel("#ffcd56"), lemon=pixel("#ffe591");
  const steel=pixel("#566c77"), slate=pixel("#566466");
  const lamp=new THREE.MeshBasicMaterial({color:"#dffdeb",toneMapped:false});

  function box(w,h,d,x,y,z,mat,name) {
    const mesh=createWorldBox(w,h,d,mat);
    mesh.position.set(x,y,z);
    if(name) mesh.name=name;
    root.add(mesh);
    return mesh;
  }
  function sign(copy,w,h,x,y,z,bg,fg,back=false) {
    const mesh=createSignPanel(copy,w,h,{bgColor:bg,textColor:fg,depth:.08});
    mesh.position.set(x,y,z);
    if(back) mesh.rotation.y=Math.PI;
    root.add(mesh);
    return mesh;
  }

  const pad=createGroundPad(lotW,.075,lotD,asphalt,2);
  pad.name="Open drive-through forecourt";
  pad.position.y=-.024; pad.userData.keepPad=true; root.add(pad);
  root.userData.supportSize=[shellW,shellD,0,0];
  root.userData.fitFoundation=true;

  // Extrude a horseshoe profile rather than blocking a solid shell with a
  // painted doorway. Both ends really open onto the same level floor.
  const profile = [
    [-hw+.64,.00],[-hw,.69],[-hw,4.02],[-hw+.20,4.75],[-hw+.69,5.38],
    [-hw+1.49,5.98],[-3.18,shellH-.07],[-.28,shellH],[2.35,shellH-.12],
    [4.79,shellH-.13],[hw-.60,5.38],[hw-.11,4.65],[hw,3.96],[hw,1.02],[hw-.54,.00],
    [opening+.057,.00],[opening+.057,portalH-.57],
    [opening-.53,portalH+.05],[-opening+.50,portalH+.05],[-opening-.057,portalH-.57],[-opening-.057,.00],
  ];
  const shape=new THREE.Shape();
  profile.forEach(([x,y],i)=>i ? shape.lineTo(x,y) : shape.moveTo(x,y));
  shape.closePath();
  const outer=new THREE.ExtrudeGeometry(shape,{depth:shellD-.12,bevelEnabled:true,
    bevelThickness:.06,bevelSize:.06,bevelSegments:1,steps:1,curveSegments:1});
  outer.translate(0,0,-hd+.06);
  const shell=new THREE.Mesh(outer,[yellow,golden]);
  shell.name="Giant golden sponge with open portal";
  shell.castShadow=true; shell.receiveShadow=true; root.add(shell);

  // Inset-looking irregular pore bowls in dark amber with light lower rims.
  // The lightweight vertex-colored geometry keeps all of each face's pores
  // in one mesh, with no decals or coplanar layers.
  const amber=new THREE.Color("#a96b28"), bottom=new THREE.Color("#8b5424");
  const rim=new THREE.Color("#d89531"), highlight=new THREE.Color("#f6d174");
  function pores(list, point, flip=false) {
    const pos=[], col=[];
    function vert(p,c) { pos.push(...p); col.push(c.r,c.g,c.b); }
    function tri(a,b,c,A,B,C) {
      if(flip){vert(a,A);vert(c,C);vert(b,B);}
      else{vert(a,A);vert(b,B);vert(c,C);}
    }
    list.forEach(([u,v,rx,ry],i)=>{
      const edge=[], innerRing=[], center=point(u,v,.012), n=7;
      for(let j=0;j<n;j++){
        const angle=(j+i*.19)*2*Math.PI/n;
        const wave=.88+.18*Math.sin(j*1.37+i*1.78);
        const dx=rx*Math.cos(angle)*wave, dy=ry*Math.sin(angle)*wave;
        edge.push(point(u+dx,v+dy,.007));
        innerRing.push(point(u+dx*.73,v+dy*.75,.016));
      }
      for(let j=0;j<n;j++){
        const k=(j+1)%n;
        const c=j>2&&j<6 ? highlight : rim, d=k>2&&k<6 ? highlight : rim;
        tri(edge[j],edge[k],innerRing[k],c,d,amber);
        tri(edge[j],innerRing[k],innerRing[j],c,amber,amber);
        tri(innerRing[j],innerRing[k],center,amber,amber,bottom);
      }
    });
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
    mesh.name="Faceted sponge pores"; mesh.receiveShadow=true; root.add(mesh);
  }
  const portalPores=[
    [-5.24,.91,.49,.31],[-4.12,1.35,.34,.37],[-5.523,2.19,.62,.47],
    [-4.22,2.95,.45,.27],[-5.17,3.85,.65,.50],[-4.06,4.48,.35,.30],
    [-3.25,5.45,.28,.19],[3.79,5.42,.37,.28],
    [5.05,4.58,.49,.32],[5.58,3.54,.44,.30],[4.46,3.25,.47,.44],
    [5.35,2.30,.72,.46],[4.32,1.69,.35,.22],[5.10,.91,.51,.26],
  ];
  pores(portalPores,(x,y,offset)=>[x,y,hd+offset]);
  pores(portalPores.map(([x,y,w,h],i)=>[-x,y,w*(i%2?.89:1.08),h]),(x,y,offset)=>[x,y,-hd-offset],true);
  const flanks=[];
  for(let i=0;i<4;i++) for(let j=0;j<4;j++){
    flanks.push([-4.25+j*2.80+.21*Math.sin(i*4+j),1.05+i*.84+.15*Math.cos(j*3+i),
      .36+.22*(.5+.5*Math.sin(i*4+j*6)),.22+.14*(.5+.5*Math.cos(j*2+i*3))]);
  }
  for(const side of [-1,1])
    pores(flanks,(z,y,offset)=>[side*(hw+.065+offset),y,z],side===1);
  // The exposed top has a shallow slope through each of these two sections.
  for(const [min,max,y0,y1] of [[-3.18,-.28,shellH-.07,shellH],[-.28,2.35,shellH,shellH-.12],[2.35,4.79,shellH-.12,shellH-.13]]){
    const topPores=[];
    for(let i=0;i<6;i++) topPores.push([min+(max-min)*(.30+(i%2)*.36),-4.48+i*1.77,.25+(i%3)*.12,.30+(i%2)*.13]);
    pores(topPores,(x,z,offset)=>[x,y0+(y1-y0)*(x-min)/(max-min)+.067+offset,z],true);
  }

  // Nested trim traces the portal without narrowing its driveable opening.
  for(const side of [-1,1]) {
    const z=side*(hd+.081);
    for(const edge of [-1,1]) {
      box(.105,3.57,.095,edge*(opening+.155),1.80,z,inner);
      box(.052,3.39,.021,edge*(opening+.160),1.79,z+side*.059,lamp);
      const curve=box(.106,.91,.095,edge*(opening-.139),3.844,z,inner);
      curve.rotation.z=edge*.745;
      const tube=box(.052,.81,.022,edge*(opening-.146),3.844,z+side*.06,lamp);
      tube.rotation.z=edge*.745;
    }
    box(portalW-1.03,.104,.095,0,portalH+.083,z,inner);
    box(portalW-1.13,.043,.026,0,portalH+.083,z+side*.058,lamp);
    sign("SUDDEN FOAM",8.12,1.04,0,5.31,side*(hd+.124),"#275d65","#fff3c4",side<0);
    box(8.3,.10,.10,0,5.875,side*(hd+.11),coral);
    sign(side>0?"ENTER  /  WASH":"EXIT  /  DRY",2.88,.29,0,4.546,side*(hd+.119),"#315a60","#d4ffdd",side<0);
  }
  for(const edge of [-1,1]){
    box(.07,.10,shellD,edge*(opening+.02),1.51,0,inner);
    box(.08,.266,shellD,edge*(opening+.019),.143,0,inner);
    for(let z=-4.7;z<=4.8;z+=2.35){
      box(.16,.072,1.28,edge*(opening-.01),3.13,z,dark);
      box(.033,.038,1.16,edge*(opening-.103),3.13,z,lamp);
    }
    for(let z=-9.2;z<=9.3;z+=1.42)
      box(.083,.014,.70,edge*2.62,.032,z,stripe);
  }
  box(5.5,.011,19.9,0,.024,0,slate,"Flush tunnel lane");
  for(const z of [-8.8,0,8.8]){
    box(.16,.015,.79,0,.038,z+.13,stripe);
    for(const side of [-1,1]){
      const wing=box(.16,.015,.53,side*.139,.038,z-.34,stripe);
      wing.rotation.y=side*.70;
    }
  }

  const bx=bubbleMachine.x,bz=bubbleMachine.z;
  box(2.45,.055,3.36,bx,.030,bz-.02,sidewalk,"Side vending slab");
  box(bubbleMachine.w,.21,bubbleMachine.d,bx,.12,bz,steel);
  box(1.39,1.43,.96,bx,.91,bz,inner,"Bubble machine housing");
  box(1.49,.123,1.02,bx,1.67,bz,coral);
  box(1.27,.68,.071,bx,1.20,bz+.493,dark);
  box(.43,.43,.092,bx-.31,1.195,bz+.53,slate);
  box(.23,.08,.045,bx+.373,1.335,bz+.545,steel);
  box(.095,.10,.10,bx+.373,1.109,bz+.546,coral);
  box(.40,.17,.055,bx+.37,.96,bz+.546,dark);
  sign("BUBBLE-O-MATIC",1.33,.29,bx,1.74,bz+.545,"#5b454f","#fce59b");
  const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.226,.29,.35,9),steel);
  nozzle.position.set(bx-.34,1.85,bz-.09); root.add(nozzle);
  const mist=new THREE.MeshLambertMaterial({color:"#9ae3df",transparent:true,opacity:.79,depthWrite:false});
  for(const [x,y,z,r] of [[-.37,2.13,-.10,.23],[.01,2.47,-.13,.31],[-.47,2.7,-.30,.29],[-.09,3.08,-.41,.25],[.30,2.89,-.24,.19],[-.47,3.38,-.55,.18]]){
    const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(r,1),mist);
    orb.position.set(bx+x,y,bz+z); root.add(orb);
    const shine=new THREE.Mesh(new THREE.IcosahedronGeometry(r*.24,0),lamp);
    shine.position.copy(orb.position).add(new THREE.Vector3(-r*.43,r*.46,r*.52)); root.add(shine);
  }

  const ex=exitPost.x,ez=exitPost.z;
  box(.48,.10,.48,ex,.056,ez,dark);
  box(.14,1.45,.14,ex,.77,ez,steel);
  sign("THANKS / FOR FLOATING BY",2.41,.43,ex,1.62,ez-.12,"#275c62","#fff4cd",true);
  for(const edge of [-1,1]){
    box(.26,.084,9.2,edge*6.18,.047,-.1,lemon);
    for(let j=0;j<7;j++) box(.095,.012,.84,edge*5.90,.027,-9.6+j*.32,mint);
  }
  return root;
}
