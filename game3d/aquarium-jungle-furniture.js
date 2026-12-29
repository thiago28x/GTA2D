import * as THREE from "three";

const PI=Math.PI,TAU=2*PI;
const rng=n=>((Math.imul(n+23879,1597334677)^Math.imul(n+1321,2246822519))>>>0)/4294967296;
const stones=["#283e42","#314b4d","#3c5452","#475c56","#53665c","#374946"];
const stonesPurple=["#2a3547","#373b53","#454559","#484d64","#424356","#353d51"];
const fernTints=["#4a854d","#79a64c","#5e9a4e","#386943","#8ca852"];
const tropicalTints=["#337450","#266748","#3e8158","#296447","#47835b"];
const grottoTints=["#327273","#4c7d72","#4b687c","#649184","#38605c"];
const earth=["#4c463a","#554534","#695840","#313b35","#796247"];
const wood=["#533f37","#645144","#766150","#71584a","#423832"];
const bladeVein="#9bb575",leafShade="#2a6648";
const glide=(a,b,t)=>a+(b-a)*t;
class Facets{
  constructor(b){this.b=b;this.bins=new Map();}
  tri(c,a,b,d){
    if(!this.bins.has(c))this.bins.set(c,[]);
    this.bins.get(c).push(...a,...b,...d);
  }
  quad(c,a,b,d,e){this.tri(c,a,b,d);this.tri(c,a,d,e);}
  sheet(c,a,b,d,e){this.quad(c,a,b,d,e);this.quad(c,e,d,b,a);}
  flush(){
    for(const [color,positions] of this.bins){
      const g=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
      g.computeVertexNormals();this.b.meshShape(g,color);g.dispose();
    }
  }
}
function tube(out,points,radii,colors,sides=5){
  const rings=points.map((p,i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
    const axis=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const right=new THREE.Vector3().crossVectors(Math.abs(axis.y)<.88?new THREE.Vector3(0,1,0):new THREE.Vector3(1,0,0),axis).normalize();
    const cross=axis.clone().cross(right);
    return Array.from({length:sides},(_,j)=>{
      const t=j*TAU/sides,r=radii[i],c=Math.cos(t)*r,s=Math.sin(t)*r;
      return [p[0]+right.x*c+cross.x*s,p[1]+right.y*c+cross.y*s,p[2]+right.z*c+cross.z*s];
    });
  });
  for(let i=1;i<rings.length;i++)for(let j=0;j<sides;j++){
    const k=(j+1)%sides;out.quad(colors[(i+j)%colors.length],rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]);
  }
  for(let j=1;j<sides-1;j++){
    out.tri(colors[0],rings[0][0],rings[0][j+1],rings[0][j]);
    const last=rings.at(-1);out.tri(colors[1],last[0],last[j],last[j+1]);
  }
}
// Asymmetric layers, bevels and fault facets avoid stretched cube rocks or
// smooth garden stones. Colors are baked face by face into the room batch.
function rock(out,x,y,z,rx,ry,rz,i,palette=stones){
  const n=7+(i%2),rings=[],turn=TAU*rng(i+37);
  for(const [j,[a,s,dx,dz]] of [[0,.76,-.10,-.08],[.21,1,0,0],[.71,.84,.08,.043],[1,.52,.14,.026]].entries()){
    rings.push(Array.from({length:n},(_,k)=>{
      const t=turn+k*TAU/n,jitter=.85+.26*rng(i*13+k*17);
      return [x+rx*(Math.cos(t)*s*jitter+dx),y+ry*(a+(j?(.08*rng(i+7*k)-.041):0)),z+rz*(Math.sin(t)*s*jitter+dz)];
    }));
  }
  for(let j=0;j<rings.length-1;j++)for(let k=0;k<n;k++){
    const a=rings[j][k],b=rings[j][(k+1)%n],d=rings[j+1][(k+1)%n],e=rings[j+1][k];
    const col=palette[Math.floor(rng(i*23+k*11+j*313)*palette.length)];
    if(j%2===0)out.quad(col,e,d,b,a);
    else{out.tri(col,e,b,a);out.tri(palette[(k+i+j)%palette.length],e,d,b);}
  }
  for(let j=1;j<n-1;j++)out.tri(palette[(i+j)%palette.length],rings[3][0],rings[3][j+1],rings[3][j]);
}
function blade(out,x,y,z,a,l,w,h,col,variant="whole",bend=.16){
  const sn=Math.sin(a),cs=Math.cos(a);
  const point=(t,side,ylift=0)=>[x+sn*l*t+cs*side,y+h*t+l*bend*Math.sin(t*PI)+ylift,z+cs*l*t-sn*side];
  out.sheet(leafShade,point(0,-w*.026),point(0,w*.026),point(.19,w*.034),point(.19,-w*.034));
  if(variant==="fern"){
    for(const s of [-1,1])for(let i=0;i<10;i++){
      const t=.14+i*.078,r=w*Math.sin(PI*(t-.04))**.72;
      const a=point(t,0),b=point(t+.010,s*r*.53),c=point(t+.058,s*r,-.026*l);
      const d=point(t+.065,s*r*.65,-.032*l),e=point(t+.047,s*r*.23);
      out.sheet(col,a,b,c,d);out.sheet(col,a,d,e,a);
    }
  }else{
    const rib=[.17,.35,.58,.78,1];
    for(let i=1;i<rib.length;i++)for(const s of [-1,1]){
      const q=rib[i-1],t=rib[i],low=u=>w*Math.sin(PI*(u-.17)/.83)**.71;
      const a=point(q,0),b=point(q,s*low(q),-.043*l),c=point(t,s*low(t),-.046*l),d=point(t,0);
      out.sheet(col,a,b,c,d);
    }
  }
  // Fine midrib, aligned to the curved blade rather than floating above it.
  for(let i=0;i<4;i++){
    const t=.15+i*.18,fl=.009*l;
    out.sheet(bladeVein,point(t,-w*.026,fl),point(t,w*.026,fl),point(t+.20,w*.018,fl),point(t+.20,-w*.018,fl));
  }
}
function fern(out,x,y,z,s,seed,colors=fernTints) {
  for(let j=0;j<7;j++){
    const a=j*TAU/7+seed*.91,l=s*(.43+rng(seed*13+j*19)*.29);
    blade(out,x,y,z,a,l,s*.15,s*(.07+rng(seed+j*11)*.33),colors[j%colors.length],"fern",.28);
  }
}
// Monstera deliciosa has one broad, cordate blade, with a basal notch,
// irregular marginal incisions and oval fenestrations *inside* the blade.
// Cache the triangulation; the same leaf topology is curved per instance.
const monsteraProfiles=new Map();
function monsteraProfile(style){
  if(monsteraProfiles.has(style))return monsteraProfiles.get(style);
  const edge=[
    [.081,-.048],[.204,-.096],[.331,-.062],[.419,.027],[.449,.134],
    [.399,.200],[.225,.206],[.226,.231],[.405,.259],[.443,.334],
    [.423,.412],[.363,.443],[.185,.434],[.182,.466],[.351,.491],[.400,.554],
    [.375,.625],[.305,.655],[.159,.622],[.149,.655],[.292,.706],[.311,.760],
    [.255,.823],[.202,.824],[.126,.778],[.115,.806],[.173,.869],[.098,.945],
  ];
  const bank=(side)=>edge.map(([u,v],i)=>{
    const young=style===2&&i>=5&&i<=25&&[6,7,12,13,18,19,24,25].includes(i);
    const width=young?u+.088:u;
    return [side*width*(side===1?1:.93),v+(side===1?0:.039*Math.sin(v*8+style))];
  });
  const perimeter=[[0,0],...bank(1),[.010,1.025],...bank(-1).reverse()];
  const point=(a,b,t)=>[glide(a[0],b[0],t),glide(a[1],b[1],t)];
  const shape=new THREE.Shape();
  for(let i=0;i<perimeter.length;i++){
    const a=perimeter[(i+perimeter.length-1)%perimeter.length],b=perimeter[i],c=perimeter[(i+1)%perimeter.length];
    const pinch=i===0||i===edge.length+1?.13:.31;
    const first=point(b,a,pinch),last=point(b,c,pinch);
    if(i===0)shape.moveTo(...first);else shape.lineTo(...first);
    shape.quadraticCurveTo(...b,...last);
  }
  shape.closePath();
  const holes=[[.113,.222,.038,.077,-.32],[.105,.412,.037,.078,-.32],
    [.100,.593,.029,.060,-.38],[-.119,.317,.040,.084,.31],
    [-.103,.526,.034,.070,.31],[-.072,.709,.025,.054,.33]];
  for(let i=0;i<holes.length;i++){
    if(style===2&&i%2===0)continue;
    const [x,y,rx,ry,a]=holes[i],hole=new THREE.Path();
    hole.absellipse(x,y+.011*style,rx,ry,0,TAU,true,a);
    shape.holes.push(hole);
  }
  const {shape:outline,holes:gaps}=shape.extractPoints(3);
  const geo=new THREE.ShapeGeometry(shape,3),positions=geo.attributes.position;
  const xy=Array.from({length:positions.count},(_,i)=>[positions.getX(i),positions.getY(i)]);
  const triangles=Array.from(geo.index.array);
  geo.dispose();
  const inside=(loop,x,y)=>{
    let yes=false;
    for(let i=0,j=loop.length-1;i<loop.length;j=i++){
      const a=loop[i],b=loop[j];
      if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)yes=!yes;
    }
    return yes;
  };
  const result={xy,triangles,on:(x,y)=>inside(outline,x,y)&&!gaps.some(h=>inside(h,x,y))};
  monsteraProfiles.set(style,result);return result;
}
function monsteraBlade(out,x,y,z,a,length,lift,seed,colors=tropicalTints){
  const {xy,triangles,on}=monsteraProfile(((seed%3)+3)%3);
  const sn=Math.sin(a),cs=Math.cos(a),roll=(rng(seed*17)-.5)*.33;
  const point=(u,v,above=0)=>[x+length*(sn*v+cs*u),
    y+lift*v+length*(.21*Math.sin(v*PI)-.36*u*u+u*roll)+above,
    z+length*(cs*v-sn*u)];
  const transformed=xy.map(([x,y])=>point(x,y));
  const color=colors[((seed%colors.length)+colors.length)%colors.length];
  const shade=colors[(seed+colors.length*2+2)%colors.length];
  for(let i=0;i<triangles.length;i+=3){
    const ia=triangles[i],ib=triangles[i+1],ic=triangles[i+2],mean=(xy[ia][0]+xy[ib][0]+xy[ic][0])/3;
    const a=transformed[ia],b=transformed[ib],c=transformed[ic];
    out.tri(mean>0?color:shade,a,c,b);
    out.tri("#275e47",a,b,c);
  }
  const rib=(sx,sy,ex,ey,width,c,n)=>{
    for(let i=0;i<n;i++){
      const u=i/n,v=(i+1)/n,a=glide(sx,ex,u),b=glide(sx,ex,v),q=glide(sy,ey,u),r=glide(sy,ey,v);
      if(!on((a+b)*.5,(q+r)*.5))continue;
      const l=width*(1-u*.66),m=width*(1-v*.66),rise=length*.007;
      out.sheet(c,point(a-l,q,rise),point(a+l,q,rise),point(b+m,r,rise),point(b-m,r,rise));
    }
  };
  rib(0,.016,.007,.98,.012,"#719857",13);
  for(const side of [-1,1])for(const t of [.16,.32,.49,.65])
    rib(0,t,side*(.39-t*.23),t+.113,.0034,"#598052",9);
}
function monstera(out,x,y,z,s,seed,colors=tropicalTints,n=5){
  for(let j=0;j<n;j++){
    const k=seed*13+j*19,a=j*2.399+seed*.82;
    const l=s*(.58+rng(k)*.31),rise=s*(.33+rng(k+41)*.53);
    const sn=Math.sin(a),cs=Math.cos(a);
    const leafPos=[x+sn*l*.27,y+rise,z+cs*l*.27];
    tube(out,[[x,y,z],[x+sn*l*.09,y+rise*.48,z+cs*l*.09],leafPos],
      [.024*s,.016*s,.010*s],["#416f4f","#5b7d50","#487956"],5);
    monsteraBlade(out,...leafPos,a,l,s*(.10-.43*rng(k+23)),seed+j,colors);
  }
}
function vine(out,x,y,z,len,seed,colors=tropicalTints,n=5){
  const points=Array.from({length:n+1},(_,j)=>{
    const t=j/n,a=t*4.7+seed*.7;
    return [x+Math.sin(a)*t*.14,y-len*t,z+Math.cos(a)*t*.13];
  });
  tube(out,points,points.map((_,i)=>glide(.024,.005,i/n)),["#4f6150","#435e45","#64734e"],4);
  for(let j=1;j<=n;j++){
    const a=seed*.63+j*2.112,s=.15+.14*rng(seed*19+j);
    blade(out,...points[j],a,s,s*.31,-.08,colors[j%colors.length],"whole",.14);
  }
}
function forestBed(out,p,small=false){
  const {w,d,h,variant}=p,purple=variant==="grotto",colors=purple?grottoTints:tropicalTints;
  const rocks=purple?stonesPurple:stones;
  const n=small?7:11;
  // Craggy low lip; the planter's actual walk collider is its compact bed,
  // so all leaves stay inside this region or well above head height.
  rock(out,0,.016,0,w*.50,h*.31,d*.50,n+81,earth);
  for(let j=0;j<n;j++){
    const a=j*TAU/n+.10*rng(j*37),x=Math.sin(a)*w*.40,z=Math.cos(a)*d*.36;
    const s=.65+rng(j*7+71)*.42;
    rock(out,x,.026,z,w*(small?.14:.116)*s,h*.29*s,d*.24*s,j+5,rocks);
    if(j%3===1)rock(out,x*.89,h*.24*s,z*.89,w*.075*s,h*.092,d*.101,j+31,["#45624b","#496e52","#638154"]);
  }
  // Each bed has one deliberately readable species, not assorted foliage.
  const groups=small?Math.max(3,Math.round(w*2.25)):w>2.03?3:2;
  for(let j=0;j<groups;j++){
    const t=groups===1?.5:j/(groups-1);
    const x=(t-.5)*w*.66+(rng(j*21+7)-.5)*w*.06,z=(rng(76+j*23)-.5)*d*.36;
    const y=h*(.28+.042*(j%3)),q=j+Math.round(w*31);
    if(small)fern(out,x,y,z,Math.min(h*.83,d*.94)*(.82+.29*rng(j*18+22)),q,purple?grottoTints:fernTints);
    else monstera(out,x,y,z,Math.min(h*.94,d*.97)*(.83+.21*rng(j*23+22)),q,colors,4+(j%2));
  }
}
function spire(out,p){
  const {w,d,h,variant}=p,rockColors=variant==="grotto"?stonesPurple:stones;
  for(let i=0;i<5;i++){
    const a=i*2.399, x=Math.sin(a)*w*.23,z=Math.cos(a)*d*.23;
    rock(out,x,0,z,w*(i? .25:.37),h*(i? .44+rng(i*17)*.47:1),d*(i?.32:.43),i+24,rockColors);
    if(i%2===0)fern(out,x*1.08,.18,z*1.08,Math.min(w,d)*.43,i+51,variant==="grotto"?grottoTints:fernTints);
  }
}
function tree(out,p){
  const {w,d,h,variant}=p,colors=variant==="grotto"?grottoTints:tropicalTints;
  const trunk=[[0,.04,0],[-w*.095,h*.32,d*.11],[w*.109,h*.56,-d*.06],
    [w*.117,h*.75,-d*.023],[-w*.016,h*.88,d*.077]];
  tube(out,trunk,[w*.113,w*.095,w*.073,w*.058,w*.027],wood,7);
  for(let i=0;i<9;i++){
    const a=i*TAU/9+.178,rx=Math.sin(a)*w*.45,rz=Math.cos(a)*d*.45;
    const path=[[0,h*(.36+.1*rng(i+52)),0],[rx*.47,h*(.19+.14*rng(i*7+2)),rz*.50],
      [rx*.76,h*.118,rz*.82],[rx,h*.022,rz]];
    tube(out,path,[w*.059,w*.056,w*.037,.019],wood,5);
    if(i%2===0){
      rock(out,rx*.63,.015,rz*.60,w*.146,h*.092,d*.148,i+31,stones);
    }
  }
  for(let j=0;j<6;j++){
    const a=j*2.399,l=.23+rng(j*8)*.14,x=Math.sin(a)*w*l,z=Math.cos(a)*d*l;
    const y=h*(.86+.095*rng(j*113+5));
    const [ux,uy,uz]=trunk[j%2+2];
    tube(out,[[ux,uy,uz],[(ux+x)*.6,y*.94,(uz+z)*.58],[x,y,z]],
      [w*.065,w*.038,.021],wood,5);
    for(let k=0;k<5;k++){
      const q=k*TAU/5+a;
      blade(out,x,y,z,q,Math.min(w,d)*(.24+rng(j*9+k)*.18),Math.min(w,d)*.108,-.24,
        colors[(j+k)%colors.length],"whole",.22);
    }
    if(j%2===0)vine(out,x,y-.035,z,h*(.10+rng(j*33+41)*.14),j+13,colors,4);
  }
}
function canopy(out,p){
  const {w,d,h,variant}=p,colors=variant==="grotto"?grottoTints:tropicalTints;
  const y=h*.80;
  tube(out,[[-w*.49,y,-d*.14],[-w*.23,y*.89,d*.04],[w*.02,y*.94,-d*.13],[w*.28,y,d*.15],[w*.49,y*.95,d*.02]],
    [.084,.14,.107,.09,.022],wood,5);
  for(let i=0;i<11;i++){
    const x=(i/10-.5)*w*.82,z=(rng(i*21)*2-1)*d*.21,top=y*(.81+rng(i*9+4)*.29);
    for(let j=0;j<4;j++){
      const a=j*1.571+i*.81;
      const s=.41+.30*rng(i*31+j*7),l=Math.min(d,w)*s;
      monsteraBlade(out,x,top,z,a,l,-.20-.26*rng(i*7+j),i*3+j,colors);
    }
    if(i%3!==0)vine(out,x,top-.02,z,h*(.27+.47*rng(i*71+8)),i+5,colors,4);
  }
}
function arch(out,p){
  const {w,d,h,variant}=p,colors=variant==="warm"?["#3a774e","#306749","#508755","#376b48","#508255"]:tropicalTints;
  const rx=w*.48,ix=w*.348,head=h*.56;
  // Clearance follows the original wall gap: 2.39 m of uninterrupted width
  // at body height. Rock, vines and carving only cross above the head.
  for(const s of [-1,1]){
    for(let j=0;j<6;j++)
      rock(out,s*w*.438,h*j*.099,0,w*(.066+.013*rng(j*11)),h*.138,d*(.40+.12*rng(j+57)),j+56+(s>0?19:0));
    tube(out,[[s*w*.47,0,d*.55],[s*w*.424,h*.35,d*.39],[s*w*.45,h*.60,d*.31],[s*w*.316,h*.78,d*.29]],
      [.125,.091,.070,.029],wood,6);
    monstera(out,s*w*.426,h*.59,d*.27,.71,s+33,colors,4);
  }
  const A=(a,outer,z)=>[(outer?rx:ix)*Math.cos(a),head+(outer?h*.40:h*.148)*Math.sin(a),z];
  for(let i=0;i<11;i++){
    const a=i*PI/11+.015,t=(i+1)*PI/11-.015,depth=d*(.38+.11*rng(i*7));
    for(const s of [-1,1]){
      const col=stones[(i+(s>0?1:3))%stones.length];
      out.sheet(col,A(a,false,s*depth),A(a,true,s*depth),A(t,true,s*depth),A(t,false,s*depth));
    }
    out.sheet(stones[(i+2)%6],A(a,false,-depth),A(a,false,depth),A(t,false,depth),A(t,false,-depth));
    out.sheet(stones[(i+4)%6],A(a,true,depth),A(a,true,-depth),A(t,true,-depth),A(t,true,depth));
  }
  for(let i=0;i<8;i++){
    const a=.19+(i/7)*(PI-.38),[x,y,z]=A(a,true,d*.51);
    // Keep the plaque at the center readable even with foreground leaves.
    const n=i===3||i===4?.13:.28+.23*rng(i*9+5);
    vine(out,x,y,z,n,i+27,colors,4);
    if(i!==3&&i!==4)for(let j=0;j<2;j++)monsteraBlade(out,x,y,z,a+j*2.81,.36+.17*rng(i+j),-.14,i*7+j,colors);
  }
}
function lantern(b,p){
  const {w,d,h,variant}=p,brass="#8a684c",iron="#364849",glass=variant==="violet"?"#e2bbff":"#ffdd91";
  b.cyl(w*.35,w*.49,h*.11,0,h*.06,0,iron);
  b.cyl(w*.104,w*.157,h*.67,0,h*.375,0,brass);
  b.cyl(w*.36,w*.41,.046,0,h*.68,0,iron);
  for(const sx of [-1,1])for(const sz of [-1,1])
    b.box(.021,h*.229,.025,sx*w*.282,h*.799,sz*d*.282,brass,{rotX:sz*-.073,rotZ:sx*.08});
  b.box(w*.49,h*.203,d*.49,0,h*.800,0,glass,{glow:.95});
  b.cyl(w*.19,w*.44,.10,0,h*.933,0,iron,{sides:6});
  b.cyl(.032,.042,.052,0,h*.985,0,brass);
}
function boardwalk(b,p){
  const {w,d}=p,palette=["#765c48","#806955","#685844","#947962","#826f50","#725d4a"];
  const count=Math.max(5,Math.round(d/.178)),slat=d/count;
  for(let i=0;i<count;i++){
    const t=(i+.5)/count,z=(i+.5)*slat-d/2;
    const edge=1-Math.abs(t-.5)*.12,dx=.042*Math.sin(i*.47);
    b.box(w*edge,.044,slat-.014,dx,.035,z,palette[i%palette.length],{rotY:.022*Math.sin(i*.8)});
    for(const s of [-1,1]){
      b.box(.040,.008,.038,dx+s*(w*.40),.062,z,"#4d4d45",{rotY:.09});
      b.box(w*.19,.006,.012,dx+s*w*(.083+.24*rng(i*7+11)),.060,z+slat*.22,palette[(i+3)%palette.length],{rotY:s*.021});
    }
  }
  for(const s of [-1,1])b.box(.07,.039,d-.10,s*(w*.486),.072,0,"#645341",{rotY:s*.016});
}
// Low volcanic ledges and separated columns carry the existing walls into
// the scenography. No continuous wall trim across the specimen displays.
export function buildAquariumBasaltWall(b,l,h,partition=false){
  const out=new Facets(b),n=Math.max(1,Math.ceil(l/1.42));
  const p=partition?stonesPurple:stones;
  for(let i=0;i<n;i++){
    const x=-l*.5+(i+.5)*l/n,seed=i+Math.round(l*17);
    const rx=l/n*(.45+.13*rng(seed*13));
    rock(out,x,.028,partition?.085:.128,rx,.24+.24*rng(seed+8),partition?.14:.23,seed,p);
    if(i%3===1&&l>2){
      const peak=h*(.50+.41*rng(seed*3));
      rock(out,x,.12,.123,rx*.88,peak,.26+.12*rng(seed),seed+26,p);
      rock(out,x+.18,.025,.24,rx*.62,.58+.24*rng(seed+20),.28,seed+9,p);
    }
    if(!partition&&i%5===3){
      const edge=h*(.57+.27*rng(seed*17));
      vine(out,x-.12,edge,.294,Math.min(1.08,edge*.46),seed+36,tropicalTints,4);
      fern(out,x,.13,.35,.48,seed+8);
    }
  }
  out.flush();
}

export function buildAquariumJungleFurniture(type,b,p){
  if(type==="aqTrailLantern"){lantern(b,p);return true;}
  if(type==="aqWoodCrossing"){boardwalk(b,p);return true;}
  const draw=type==="aqBasaltPlanter"?forestBed:type==="aqFernGarden"?(o,p)=>forestBed(o,p,true):
    type==="aqMangrove"?tree:type==="aqCanopy"?canopy:type==="aqBasaltSpire"?spire:type==="aqJungleArch"?arch:null;
  if(!draw)return false;
  const out=new Facets(b);draw(out,p);out.flush();return true;
}

