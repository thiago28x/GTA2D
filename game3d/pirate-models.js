import * as THREE from "three";

// These are working Gulf watercraft, not historical ships. An opaque
// vertex-colored batch keeps each hull independent of the normal car builders.
const INK=0x232b33, RUBBER=0x4e565c, STEEL=0x8d9fa0, LIGHT=0xbfc8be;
const UP=new THREE.Vector3(0,1,0);
class Batch {
  constructor(){this.pos=[];this.col=[];this.color=new THREE.Color();}
  tri(a,b,c,color){
    this.color.set(color);
    this.pos.push(...a,...b,...c);
    for(let i=0;i<3;i++)this.col.push(this.color.r,this.color.g,this.color.b);
  }
  quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col);}
  geo(g,col,x,y,z,rotation=null){
    const src=g.index?g.toNonIndexed():g;
    if(rotation)src.applyQuaternion(rotation);
    src.translate(x,y,z);
    const p=src.getAttribute("position");
    this.color.set(col);
    for(let i=0;i<p.count;i++){
      this.pos.push(p.getX(i),p.getY(i),p.getZ(i));
      this.col.push(this.color.r,this.color.g,this.color.b);
    }
    if(src!==g)src.dispose();
    g.dispose();
  }
  box(w,h,d,x,y,z,col,pitch=0,yaw=0){
    const q=pitch||yaw?new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,yaw,0,"YXZ")):null;
    this.geo(new THREE.BoxGeometry(w,h,d),col,x,y,z,q);
  }
  bar(a,b,r,col,sides=5){
    const dir=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const l=dir.length();
    this.geo(new THREE.CylinderGeometry(r,r,l,sides,1),col,
      (a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,new THREE.Quaternion().setFromUnitVectors(UP,dir.divideScalar(l)));
  }
  mesh(name){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(this.pos,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(this.col,3));
    geo.computeVertexNormals();
    const m=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
    m.name=name;m.receiveShadow=true;
    return m;
  }
}
const hulls={
  runner:{width:1.75,length:5.6,seatY:.69,crewZ:-.17,deck:.41,
    rows:[[-2.62,.71,.36],[-1.82,.85,.39],[.22,.875,.42],[1.45,.70,.49],[2.13,.43,.57],[2.79,.04,.71]],
    body:0x4b6270,deckColor:0x79867f,dark:0x283239,engines:2},
  rib:{width:2.18,length:5.3,seatY:.68,crewZ:-.4,deck:.38,
    rows:[[-2.48,.72,.38],[-1.56,.84,.41],[.65,.84,.44],[1.68,.69,.49],[2.57,.05,.58]],
    body:0x596569,deckColor:0x858d80,dark:0x30393f,engines:1},
  skiff:{width:1.72,length:4.5,seatY:.65,crewZ:-.52,deck:.33,
    rows:[[-2.18,.69,.32],[-1.48,.82,.36],[.65,.85,.37],[1.54,.64,.42],[2.22,.06,.48]],
    body:0x667967,deckColor:0x8d9584,dark:0x333f3b,engines:1},
};
const shape=([z,w,y],side,low=false)=>[side*w*(low ? .61 : 1),low?-.25+(y-.35)*.7:y,z];

export function buildPirateBoat(hull,color){
  const s=hulls[hull]??hulls.runner;
  const group=new THREE.Group();
  group.name=hull==="rib"?"Pirate rigid inflatable":hull==="skiff"?"Pirate flat-bottom skiff":"Pirate runabout";
  const body=new Batch(),rows=s.rows;
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    for(const side of [-1,1]){
      const u=shape(a,side),v=shape(b,side),lo=shape(a,side,true),hi=shape(b,side,true);
      body.quad(u,v,hi,lo,s.body);
      body.quad(lo,hi,[0,hi[1]-.062,hi[2]],[0,lo[1]-.062,lo[2]],s.dark);
      // The stripe is on the side planes, not an overlay coplanar with paint.
      const stripe=(p,q,t)=>[p[0]+(q[0]-p[0])*t+side*.012,p[1]+(q[1]-p[1])*t,p[2]];
      if(hull!=="rib")body.quad(stripe(u,lo,0),stripe(v,hi,0),stripe(v,hi,.14),stripe(u,lo,.14),LIGHT);
      if(hull==="runner")body.quad(stripe(u,lo,.21),stripe(v,hi,.21),stripe(v,hi,.53),stripe(u,lo,.53),color);
      if(hull==="skiff")body.bar([u[0],u[1]+.012,u[2]],[v[0],v[1]+.012,v[2]],.033,STEEL);
      if(hull==="rib"){
        const tube=p=>[p[0]*1.058,p[1]+.025,p[2]];
        body.bar(tube(u),tube(v),i===1?.235:.249,RUBBER,8);
        body.bar([v[0]*1.058,v[1]+.025,v[2]-.067],[v[0]*1.058,v[1]+.025,v[2]+.015],
          i===rows.length-1?.126:.257,i%2?INK:0x4e585b,8);
        if(i===2)body.bar([u[0]*1.20,u[1]+.13,u[2]+.11],[v[0]*1.20,v[1]+.13,v[2]-.11],.050,color,5);
        if(i===2||i===4){
          const z=u[2]+(v[2]-u[2])*.48, x=(u[0]+v[0])*.529, y=(u[1]+v[1])*.5+.025;
          body.bar([x,y,z-.078],[x,y,z+.078],.254,color,8);
        }
      }
    }
    const y=(hull==="runner"&&i>2)||(hull==="rib"&&i>3)?1: .85;
    const deckPoint=(p,side)=>[side*p[1]*.99, p[2]*y,p[0]];
    body.quad(deckPoint(a,-1),deckPoint(a,1),deckPoint(b,1),deckPoint(b,-1),s.deckColor);
  }
  for(const end of [rows[0],rows.at(-1)])body.quad(shape(end,-1),shape(end,1),shape(end,1,true),shape(end,-1,true),s.dark);
  if(hull==="runner"){
    body.box(1.29,.055,1.73,0,.489,1.29,0x777f77,.07);
    body.box(.71,.19,.23,0,.585,.4,INK);
    body.box(.73,.3,.055,0,.835,.45,0x354f59,-.32);
    body.box(.76,.035,.055,0,.981,.405,LIGHT,-.32);
    body.box(1.11,.17,.43,0,.485,-1.57,0x4b5656);
    body.box(.42,.085,.33,0,.525,-1.07,color);
    for(const side of [-1,1])body.bar([side*.71,.48,.42],[side*.49,.6,1.88],.027,STEEL);
  }else if(hull==="rib"){
    body.box(.52,.46,.51,0,.635,.30,0x656f70);
    body.box(.56,.07,.55,0,.9,.30,INK);
    body.box(.46,.21,.045,0,1.01,.369,0x304450,-.22);
    for(const side of [-1,1]){
      body.bar([side*.69,.55,-1.83],[side*.60,1.21,-1.74],.039,STEEL);
      body.bar([side*.64,.55,-1.18],[side*.60,1.21,-1.74],.037,STEEL);
    }
    body.bar([-.60,1.21,-1.74],[.60,1.21,-1.74],.034,STEEL);
    body.bar([.39,1.21,-1.74],[.37,1.89,-1.81],.015,INK);
    body.box(.24,.13,.51,.54,.53,1.04,0x847a4d);
  }else{
    for(const z of [-1.4,.32,.88])body.box(1.24,.073,.27,0,.405,z,0x454a3a);
    body.box(.46,.35,.39,0,.53,.18,0x6f7c68);
    body.box(.50,.05,.43,0,.73,.18,INK);
    body.box(.42,.28,.52,.39,.49,-1.45,0x7e6944,.02);
    body.box(.31,.043,.51,.39,.66,-1.45,color,.04);
    for(const side of [-1,1]){
      body.bar([side*.72,.43,.68],[side*.45,.52,1.72],.027,STEEL);
      body.box(.035,.10,.46,side*.817,.296,.12,0x9c9277,0,side*-.02);
    }
  }
  const pad=hull==="runner"?0x343936:0x373c36;
  body.box(.52,.29,.47,0,s.seatY-.14,s.crewZ,pad);
  body.box(.53,.32,.09,0,s.seatY+.15,s.crewZ-.26,pad,-.14);
  body.box(.55,.04,.48,0,s.seatY+.01,s.crewZ,color);
  const wheelY=hull==="runner"?.83:hull==="rib"?.88:.77;
  const wheel=new Batch();
  for(let i=0;i<8;i++){
    const p=i*Math.PI/4,q=p+Math.PI/4;
    wheel.bar([.128*Math.cos(p),.128*Math.sin(p),0],[.128*Math.cos(q),.128*Math.sin(q),0],.018,INK);
  }
  wheel.bar([-.10,0,0],[.10,0,0],.013,STEEL);
  wheel.bar([0,-.10,0],[0,0,0],.013,STEEL);
  const rudder=wheel.mesh("Helm wheel");
  rudder.position.set(0,wheelY,s.crewZ+.47);rudder.rotation.x=-.51;
  const motors=new THREE.Group();motors.position.z=rows[0][0]-.044;
  const motor=new Batch();
  for(const x of s.engines===2?[-.36,.36]:[0]){
    motor.box(.34,.36,.38,x,.387,-.13,s.dark,.06);
    motor.box(.33,.07,.37,x,.595,-.13,color,.06);
    motor.box(.125,.48,.24,x,.041,-.18,INK,.14);
    motor.box(.35,.047,.33,x,-.17,-.17,STEEL);
  }
  motors.add(motor.mesh("Outboards"));
  group.add(body.mesh(group.name),rudder,motors);
  return {group,rudder,motors,seatY:s.seatY,crewZ:s.crewZ,width:s.width,length:s.length,
    dispose(){disposeModel(group);}};
}

export function buildPirateChest({floating=false}={}){
  const box=new Batch(),lidGeo=new Batch(), group=new THREE.Group(),hinge=new THREE.Group();
  const wood=floating?0x51636a:0x654834, dark=floating?0x283c45:0x392f27;
  const band=floating?0xe8a534:0x9d854b;
  const w=floating?.69:.92,d=floating?.47:.62,h=floating?.27:.38;
  box.box(w,.07,d,0,.035,0,dark);
  for(const side of [-1,1]){
    box.box(w,.232,.064,0,h-.115,side*(d/2-.031),wood);
    box.box(.064,.225,d-.065,side*(w/2-.031),h-.11,0,wood);
    if(!floating){
      for(let i=0;i<3;i++)box.box(w-.02,.012,.012,0,.10+i*.065,side*(d/2+.001),i%2?0x8b6041:dark);
    }
    for(const x of [-.34,.34].map(n=>n*w/.92))
      box.box(.087,h+.013,.019,x,h*.5,side*(d/2+.005),band);
  }
  box.box(w+.02,.034,.055,0,h,-d/2,dark);
  box.box(w+.02,.034,.055,0,h,d/2,dark);
  if(!floating){
    const colors=[0xf9d36d,0x99703e,0xd9bb79];
    for(let i=0;i<8;i++)box.box(.07+(i%3)*.016,.026,.066,Math.sin(i*2.17)*.26,
      .094+(i%4)*.012,Math.cos(i*2.17)*.18,colors[i%3],0,i*.55);
    box.box(.16,.035,.06,.11,.135,-.045,0xeee5c8,0,-.71);
  }
  hinge.position.set(0,h,-d/2);
  if(floating){
    lidGeo.box(w+.027,.075,d+.026,0,.028,d/2,dark);
    lidGeo.box(.21,.041,.081,0,.076,d*.50,band);
    lidGeo.box(.104,.065,.028,0,.017,d+.012,band);
  }else{
    // Five facets, with metal bands enclosing the rounded timber lid.
    const qs=Array.from({length:6},(_,i)=>[d*i/5,.015+.145*Math.sin(i*Math.PI/5)]);
    for(let i=1;i<qs.length;i++){
      const [z0,y0]=qs[i-1],[z1,y1]=qs[i];
      lidGeo.quad([-w/2,y0,z0],[w/2,y0,z0],[w/2,y1,z1],[-w/2,y1,z1],i%2?0x836044:wood);
      for(const side of [-1,1]){
        lidGeo.tri([side*w/2,.006,d/2],[side*w/2,y0,z0],[side*w/2,y1,z1],dark);
        const x=side*w*.369;
        lidGeo.quad([x-.046,y0+.009,z0],[x+.046,y0+.009,z0],[x+.046,y1+.009,z1],[x-.046,y1+.009,z1],band);
      }
    }
    lidGeo.box(.117,.107,.036,0,.001,d+.012,band);
    lidGeo.box(.026,.041,.014,0,.001,d+.036,dark);
  }
  hinge.add(lidGeo.mesh(floating?"Sealed dry case":"Hinged chest lid"));
  group.add(box.mesh(floating?"Floating loot case":"Weathered treasure chest"),hinge);
  return {group,hinge,dispose(){disposeModel(group);}};
}
function disposeModel(group){
  group.removeFromParent();
  group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
}
