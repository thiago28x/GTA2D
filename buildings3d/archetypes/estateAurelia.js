import * as THREE from "three";

// A society bandleader's private supper club, built 1937. A low ballroom,
// metal-framed solarium and recessed carriage court step up to the lantern.
// Two opaque vertex-painted batches mean the windows, brasswork and garden
// don't each become another draw call. No alpha panes or coplanar decals.
export function detail(root,{spec,p,mat}){
  const xyz=[],normals=[],colors=[],idx=[],litIdx=[],cache=new Map();
  function face(verts,c,lit=false){
    let rgb=cache.get(c);if(!rgb){rgb=new THREE.Color(c);cache.set(c,rgb);}
    const [a,b,d]=verts, u=b.map((v,i)=>v-a[i]),v=d.map((n,i)=>n-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const l=Math.hypot(...n);if(l<1e-7)return;
    const start=xyz.length/3;
    for(const q of verts){xyz.push(...q);normals.push(n[0]/l,n[1]/l,n[2]/l);colors.push(rgb.r,rgb.g,rgb.b);}
    for(let j=1;j<verts.length-1;j++)(lit?litIdx:idx).push(start,start+j,start+j+1);
  }
  // All XZ profiles use positive winding and are convex.
  const rect=(x,z,w,d)=>[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]];
  function solid(ring,lo,hi,c,cap=c,lit=false){
    const level=y=>ring.map(([x,z])=>[x,y,z]);
    const bot=level(lo),top=level(hi);
    for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;face([bot[i],top[i],top[j],bot[j]],c,lit);}
    face(top.reverse(),cap);
  }
  function box(x,y,z,w,h,d,c){solid(rect(x,z,w,d),y-h/2,y+h/2,c);}
  function clipped(x,z,w,d,k){
    const a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2;
    return [[a+k,l],[b-k,l],[b,l+k],[b,r-k],[b-k,r],[a+k,r],[a,r-k],[a,l+k]];
  }
  function drum(x,z,r,y,h,c,n=12){
    solid(Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),z+r*Math.sin(i*2*Math.PI/n)]),y,y+h,c);
  }
  const glass="#48696c", glare="#75918c", dark="#35474a", brass=p.accent,
    stone="#baaa90", water="#3d8e88", teak="#986c4e";
  const [main,ballroom,garage]=spec.parts;
  const [front,back]=[main.z+main.d/2,main.z-main.d/2];
  const rx=garage.x+garage.w/2, lx=ballroom.x-ballroom.w/2;
  const bayZ=ballroom.z+ballroom.d/2;
  function frontLight(x,z,y,w,h,reverse=false){
    const s=reverse?-1:1;
    box(x,y,z+s*.037,w,h,.09,dark);
    box(x,y,z+s*.098,w-.16,h-.18,.065,glass);
    box(x-w*.27,y,z+s*.140,.09,h-.14,.04,brass);
    box(x+w*.27,y,z+s*.140,.09,h-.14,.04,brass);
    box(x,y-h/2-.035,z+s*.105,w+.23,.11,.23,p.trim);
  }
  function sideLight(x,z,y,w,h,side){
    box(x+side*.04,y,z,.09,h,w,dark);
    box(x+side*.10,y,z,.055,h-.17,w-.17,glare);
    box(x+side*.14,y,z-.16*w,.05,h-.12,.09,brass);
    box(x+side*.11,y-h/2-.045,z,.24,.13,w+.19,p.trim);
  }
  // Two prismatic picture bays flank the entrance. The glazing turns the
  // corner in real space rather than using a flat glass-colored facade.
  function bay(x,z,w,d,lo,hi,lit=false){
    const cut=.54,ring=[[x-w/2,z],[x+w/2,z],[x+w/2,z+d-cut],[x+w/2-cut,z+d],[x-w/2+cut,z+d],[x-w/2,z+d-cut]];
    solid(ring,lo,hi,dark);
    for(let i=1;i<5;i++){
      const a=ring[i],b=ring[i+1],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      const point=(t,y)=>[a[0]+t*dx+.014*dz/len,y,a[1]+t*dz-.014*dx/len];
      if(len>.15)face([point(.035,lo+.13),point(.035,hi-.13),point(.965,hi-.13),point(.965,lo+.13)],i===3?glass:glare,lit);
    }
    const wide=ring.map(([a,b])=>[x+(a-x)*1.065,z+(b-z)*1.10]);
    solid(wide,hi,hi+.16,p.trim);solid(wide,lo-.18,lo,p.wing);
  }
  for(const side of [-1,1]){
    const x=side*4.12;
    bay(x,front+.04,2.85,.73,.65,2.61);
    bay(x,front+.04,2.85,.68,3.75,5.33,side===1);
  }
  // Two-story central entry: actual recessed bronze doors under a bow-front
  // canopy; high banded pilasters give the lobby a tall, theatrical profile.
  box(0,2.75,front+.072,4.73,5.50,.18,p.wing);
  box(0,1.48,front+.191,2.20,2.82,.16,dark);
  for(const side of [-1,1]){
    box(side*.508,1.47,front+.30,.93,2.61,.12,p.door);
    box(side*.50,1.83,front+.38,.62,1.34,.06,glass);
    box(side*.13,1.08,front+.43,.09,.47,.085,brass);
    for(const [i,depth] of [.59,.47,.33].entries())
      box(side*(1.31+i*.28),(5.98-i*.40)/2,front+.17,.255,5.98-i*.40,depth,i===0?brass:p.trim);
  }
  const canopy=clipped(0,front+.72,3.18,1.61,.36);
  solid(canopy,2.86,3.00,p.trim);solid(canopy,3.00,3.10,p.door);
  // Brass fanlight: individual colored wedges, no alpha, tiny text or decals.
  const fan=(cx,y,z,r,h)=>{
    for(let i=0;i<9;i++){
      const a=i*Math.PI/9,b=(i+1)*Math.PI/9;
      face([[cx,y,z],[cx+r*Math.cos(a),y+h*Math.sin(a),z],[cx+r*Math.cos(b),y+h*Math.sin(b),z]],i%2?brass:p.door);
    }
  };
  fan(0,3.26,front+.29,1.17,1.65);
  box(0,3.25,front+.29,2.51,.12,.15,brass);
  for(let i=0;i<3;i++)solid(clipped(0,front+.99-i*.23,3.06-i*.18,2.13-i*.46,.28),.03,.115+i*.105,stone,p.trim);

  // The rooftop belvedere has a continuous, faceted clerestory and a tiered
  // crest like a radio dial; its outline survives even from the rear of the lot.
  const crownZ=main.z-.20,base=main.h+.16;
  solid(clipped(0,crownZ,7.55,4.82,.65),base,base+.38,p.wing,p.roof);
  solid(clipped(0,crownZ,6.80,4.08,.60),base+.37,base+.75,p.trim);
  const ring=clipped(0,crownZ,6.04,3.62,.60);
  solid(ring,base+.74,base+1.94,glass,p.roof,true);
  for(const [x,z] of ring)box(x,base+1.34,z,.14,1.25,.14,brass);
  solid(clipped(0,crownZ,6.39,3.97,.62),base+1.93,base+2.13,p.trim,p.roof);
  for(let j=0;j<3;j++){
    const width=3.92-j*.86, height=.29+j*.06;
    box(0,base+2.25+j*.29,crownZ,width,height,2.15-j*.4,j%2?brass:p.wall);
  }
  const tip=base+3.00;
  for(let i=-2;i<=2;i++)box(i*.32,tip+.72-Math.abs(i)*.13,crownZ,.21,1.46-Math.abs(i)*.26,.26,i%2?brass:p.trim);

  // Lower bays are brass-framed wraparound solarium, opposite a quieter
  // chauffeur's wing. A pair of uninterrupted shelf courses ties them together.
  bay(ballroom.x,bayZ+.012,5.18,.77,.66,2.94,true);
  for(const z of [ballroom.z-1.53,ballroom.z+1.52])sideLight(lx,z,1.86,2.36,1.82,-1);
  for(const y of [3.31,3.60]){
    box(ballroom.x,y,bayZ+.048,ballroom.w+.17,.115,.19,p.trim);
    box(lx-.055,y,ballroom.z,.19,.115,ballroom.d+.11,p.trim);
  }
  for(const z of [garage.z-1.33,garage.z+1.23])sideLight(rx,z,1.96,1.62,.83,1);
  for(const s of [-1,1])for(const z of [main.z-1.60,main.z+1.30])sideLight(s*main.w/2,z,4.65,1.88,1.38,s);
  for(const x of [-3.98,0,3.98]){
    frontLight(x,back,4.60,2.65,1.58,true);
    frontLight(x,back,1.65,2.55,2.25,true);
  }
  frontLight(ballroom.x,ballroom.z-ballroom.d/2,1.84,3.99,1.82,true);
  frontLight(garage.x,garage.z-garage.d/2,1.90,2.46,.90,true);
  // Rear sunset terrace: a real shaded sitting area, not leftover blank land.
  const terraceZ=back-1.36;
  solid(clipped(0,terraceZ,10.2,2.85,.48),.025,.22,stone,p.trim);
  for(const x of [-3.38,3.38]){
    box(x,.52,terraceZ,2.32,.17,.60,teak);
    box(x,.79,terraceZ+.22,2.32,.48,.16,teak);
    for(const k of [-.77,.77])box(x+k,.33,terraceZ,.12,.29,.48,p.door);
  }
  // Divided reflecting canal: both pools stay outside a continuous dry walk
  // from the street to the lobby. The carriage apron remains clear on +X.
  const end=spec.lot[1]/2-.25;
  box(0,.044,(end+front+.6)/2,1.93,.078,end-front-.6,stone);
  for(const side of [-1,1]){
    const x=side*2.76,z=5.25,w=2.97,d=6.62;
    solid(clipped(x,z,w,d,.63),.04,.31,p.trim);
    solid(clipped(x,z,w-.30,d-.30,.52),.30,.35,water);
    for(let i=0;i<3;i++)box(x+side*(.15+i*.12),.359,z-1.72+i*.43,.86-i*.14,.013,.056,"#82b6a8");
    drum(x,z-1.72,.54,.35,.14,p.door);
    // Three bronze sails: the center sheet stands tallest and catches the sky.
    for(let i=-1;i<=1;i++){
      const fx=x+i*.20,hh=1.45-Math.abs(i)*.35;
      const points=[[fx-.115,.48,z-1.72],[fx+.10,.48,z-1.72],[fx+.16,hh,z-1.69]];
      face(points,brass);face([...points].reverse(),brass);
    }
  }

  // A low crescent seat around a specimen palm makes the ballroom terrace a
  // usable outdoor room. The plan overlaps the salon, not the garage drive.
  const terraceX=ballroom.x,tz=2.22;
  solid(clipped(terraceX,tz,7.08,5.10,.78),.01,.09,stone);
  solid(clipped(terraceX,tz,6.76,4.79,.71),.09,.105,"#d3c3a5");
  const cx=terraceX-1.92,cz=tz+.18;
  drum(cx,cz,1.19,.107,.37,brass,10);drum(cx,cz,1.05,.477,.035,"#695b45",10);
  function palm(x,z,s){
    const a=(u,y,v)=>[x+u*s,.50+y*s,z+v*s];
    drum(x,z,.125*s,.5,2.63*s,"#886c4a",7);
    for(let i=0;i<8;i++){
      const k=2*Math.PI*i/8+.14,r=1.47+i%2*.21,ax=Math.cos(k),az=Math.sin(k);
      const start=a(0,2.58,0),mid=a(ax*r*.53,2.99,az*r*.53),tip=a(ax*r,2.11,az*r);
      for(const sign of [-1,1]){
        const side=a(ax*r*.56-az*.31*sign,2.77,az*r*.56+ax*.31*sign);
        for(const leaf of [[start,side,mid],[mid,side,tip]]){
          const color=sign===1?"#647f59":"#47705b";face(leaf,color);face([...leaf].reverse(),color);
        }
      }
    }
  }
  palm(cx,cz,1.07);
  const bench=clipped(terraceX+1.34,tz+.66,2.95,.68,.17);
  solid(bench,.30,.51,p.wing,teak);
  for(const x of [terraceX+.36,terraceX+2.28])box(x,.16,tz+.66,.26,.30,.44,p.door);

  const geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(xyz.length/3*2),2));
  geo.setIndex(idx);geo.computeBoundingSphere();
  const m=mat("#ffffff").clone();m.vertexColors=true;
  const detailMesh=new THREE.Mesh(geo,m);
  detailMesh.castShadow=detailMesh.receiveShadow=true;
  detailMesh.name="Aurelia · belvedere, fanlight and divided reflecting canal";
  root.add(detailMesh);
  const glazing=new THREE.BufferGeometry();
  for(const [name,attr] of Object.entries(geo.attributes))glazing.setAttribute(name,attr);
  glazing.setIndex(litIdx);glazing.boundingSphere=geo.boundingSphere.clone();
  const lit=new THREE.MeshLambertMaterial({vertexColors:true,emissive:0xffc986,emissiveIntensity:0});
  lit.userData.nightWindowGlow=true;
  const lantern=new THREE.Mesh(glazing,lit);
  lantern.name="Aurelia · evening salon and lantern glazing";
  lantern.receiveShadow=true;
  root.add(lantern);
}
