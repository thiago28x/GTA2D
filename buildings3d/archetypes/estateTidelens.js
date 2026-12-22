import * as THREE from "three";

// The circular shade is a real aperture; the fins are free-standing and
// the glazing is inside the eaves, not painted onto the floor's outer face.
export function detail(root,{spec,p,ground,slabMat}) {
  const [base,garage,upper]=spec.parts;
  const solid={pos:[],norm:[],tint:[],idx:[]};
  const glass={pos:[],norm:[],tint:[],idx:[]};
  const tones=new Map();
  function face(pts,tone,b=solid) {
    let color=tones.get(tone);if(!color){color=new THREE.Color(tone);tones.set(tone,color);}
    const a=pts[0],u=pts[1],v=pts[2],ax=u[0]-a[0],ay=u[1]-a[1],az=u[2]-a[2],
      bx=v[0]-a[0],by=v[1]-a[1],bz=v[2]-a[2];
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,L=Math.hypot(nx,ny,nz);
    if(!L)return;
    const n=b.pos.length/3;
    for(const pt of pts){b.pos.push(...pt);b.tint.push(color.r,color.g,color.b);b.norm.push(nx/L,ny/L,nz/L);}
    for(let i=1;i<pts.length-1;i++)b.idx.push(n,n+i,n+i+1);
  }
  function block(x,y,z,w,h,d,tone,b=solid) {
    const l=x-w/2,r=x+w/2,a=y-h/2,t=y+h/2,q=z-d/2,f=z+d/2;
    face([[l,a,f],[r,a,f],[r,t,f],[l,t,f]],tone,b);face([[r,a,q],[l,a,q],[l,t,q],[r,t,q]],tone,b);
    face([[r,a,f],[r,a,q],[r,t,q],[r,t,f]],tone,b);face([[l,a,q],[l,a,f],[l,t,f],[l,t,q]],tone,b);
    face([[l,t,f],[r,t,f],[r,t,q],[l,t,q]],tone,b);face([[l,a,q],[r,a,q],[r,a,f],[l,a,f]],tone,b);
  }
  const metal="#384749",stone=p.wall, coping=p.trim, wood=p.accent, glazing=p.glaze, backGlass="#405a61";
  const left=upper.x-upper.w/2,right=upper.x+upper.w/2,front=upper.z+upper.d/2,back=upper.z-upper.d/2;
  const deck=upper.baseY,top=deck+upper.h, sill=deck+.26, head=top-.21,height=head-sill;
  const gf=front-.57, gr=back+.35, gl=left+.32;
  block(upper.x,deck+.05,upper.z,upper.w+.19,.24,upper.d+.16,coping);
  block(upper.x,top-.10,upper.z,upper.w+.13,.17,upper.d+.12,p.wing);
  // A deep corner window spans most of the upper pavilion. The outer reveal
  // remains in shade while the mullions pick up the coastal light.
  block((gl+right-.24)/2,(sill+head)/2,gf,right-.24-gl,height,.10,glazing,glass);
  block(gl,(sill+head)/2,(gf+gr)/2,.11,height,gf-gr,backGlass,glass);
  block((gl+right-.24)/2,(sill+head)/2,gr,right-.24-gl,height,.10,glazing,glass);
  block(right-.24,(sill+head)/2,upper.z,.13,height,gf-gr,p.door);
  for(const z of [gf+.08,gr-.08]) {
    for(let x=gl+.04;x<right-.20;x+=1.80)block(x,(head+sill)/2,z,.085,height,.075,metal);
    for(const y of [sill+.055,head-.055])block((gl+right-.22)/2,y,z,right-.22-gl,.11,.10,metal);
  }
  for(const z of [gr+.12,(gr+gf)/2,gf-.07])block(gl-.075,(head+sill)/2,z,.08,height,.08,metal);
  for(const x of [left+.12,right-.10])block(x,(deck+top)/2,upper.z,.20,upper.h,upper.d,p.wing);
  // The private side takes borrowed light from a narrow clerestory above
  // three slim timber fins, rather than another full-height public window.
  block(right+.035,deck+1.91,upper.z,.09,.74,3.85,metal);
  block(right+.089,deck+1.91,upper.z,.05,.55,3.61,glazing,glass);
  for(const z of [upper.z-1.28,upper.z,upper.z+1.28])
    block(right+.13,deck+1.64,z,.21,1.51,.095,wood);
  // Crescent/lens sun baffle. Outer and inner perimeters are unrolled together:
  // rectangular outside, elliptical cutout inside with a continuous reveal.
  const cx=right-2.62, cy=(deck+top)/2, wz=front+.08, ew=2.38,eh=1.36;
  const rings=[];
  // Every quarter includes the exact rectangle corner, keeping the edges square.
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,c=Math.cos(a),s=Math.sin(a),m=1/Math.max(Math.abs(c),Math.abs(s));
    rings.push([[cx+ew*c*m,cy+eh*s*m],[cx+1.70*c,cy+.86*s]]);
  }
  for(let i=0;i<rings.length;i++){
    const [o,a]=rings[i],[q,b]=rings[(i+1)%rings.length];
    const pt=(v,z)=>[v[0],v[1],z];
    face([pt(o,wz),pt(q,wz),pt(b,wz),pt(a,wz)],p.wing);
    face([pt(a,wz-.20),pt(b,wz-.20),pt(q,wz-.20),pt(o,wz-.20)],p.wing);
    face([pt(a,wz),pt(b,wz),pt(b,wz-.20),pt(a,wz-.20)],p.door);
    face([pt(q,wz),pt(o,wz),pt(o,wz-.20),pt(q,wz-.20)],coping);
  }
  for(let i=0;i<8;i++)block(cx-2.05+i*.57,cy,gf+.22,.15,2.62,.26,wood);
  // Cantilevered corner turns into a privacy screen on the west elevation.
  for(let i=0;i<5;i++)block(left+.12,(head+sill)/2,gr+.22+i*.48,.44,height,.105,wood);
  // Base: long low ribbon of living-room sliders, and a full-height pivot door
  // set between the strip of glazing and the carriage wing.
  const baseFront=base.z+base.d/2,baseBack=base.z-base.d/2;
  block(-4.85,1.42,baseFront+.015,6.69,2.46,.10,metal);
  for(let i=0;i<4;i++)block(-7.30+i*1.63,1.43,baseFront+.09,1.53,2.27,.07,i%2?glazing:backGlass,glass);
  block(.33,1.40,baseFront+.07,2.12,2.66,.13,metal);
  block(.14,1.39,baseFront+.17,1.56,2.42,.12,p.door);
  block(.65,1.35,baseFront+.29,.055,.70,.085,coping);
  block(1.20,1.39,baseFront+.18,.28,2.45,.08,glazing,glass);
  block(.43,2.97,baseFront+.46,3.12,.16,1.15,coping);
  for(let i=0;i<4;i++)block(-1.19+i*.21,1.46,baseFront+.15,.085,2.78,.24,wood);
  // Long gallery windows make the garden and rear read as designed elevations.
  block(-3.70,1.70,baseBack-.035,7.65,1.57,.11,metal);
  for(let i=0;i<4;i++)block(-6.54+i*1.90,1.70,baseBack-.12,1.72,1.36,.075,glazing,glass);
  block(base.x-base.w/2-.045,1.93,base.z,.12,1.20,4.18,metal);
  block(base.x-base.w/2-.12,1.93,base.z,.08,1.01,3.96,backGlass,glass);
  for(let i=0;i<4;i++)block(garage.x+garage.w/2+.055,2.08,garage.z-2+i*1.12,.12,.71,.78,backGlass,glass);
  block(garage.x,2.02,garage.z-garage.d/2-.07,3.5,.71,.12,wood);
  for(let i=0;i<5;i++)block(garage.x-1.35+i*.67,2.02,garage.z-garage.d/2-.15,.53,.47,.08,backGlass);
  // Reflecting rill running under an actual raised stone bridge. Sun glints
  // deliberately intermittent so the water doesn't read as decorative stairs.
  block(-4.47,.145,4.38,12.88,.23,2.87,coping);
  block(-4.47,.266,4.38,12.56,.045,2.55,"#44878c");
  block(-5.28,.291,4.54,9.38,.018,1.18,"#599c9f");
  for(const [x,z,w] of [[-8.4,4.11,1.97],[-5.4,4.46,2.14],[-2.84,4.96,1.37]])
    block(x,.306,z,w,.014,.08,"#a9cfc0");
  // Tread units are terrain-aware pads, except the bridge which must clear the water.
  const landing=ground(root,2.64,.11,2.90,.39,.065,1.64,slabMat);landing.userData.keepPad=true;
  block(.39,.32,4.37,2.42,.15,3.15,stone);
  const path=ground(root,2.42,.08,3.14,.39,.075,7.54,slabMat);path.userData.keepPad=true;
  const arm=ground(root,3.03,.07,1.33,2.93,.073,8.42,slabMat);arm.userData.keepPad=true;
  // Low slotted address lantern beside the footpath; stays out of the garage lane.
  block(-1.7,.78,8.20,.84,1.54,.49,wood);block(-1.7,1.04,8.46,.65,.20,.055,coping);
  // A clipped sea-grape canopy counterweights the cantilever without covering
  // the aperture. Its three turned crowns use broad facets rather than leaves.
  const tx=-11.43,tz=2.25;
  function crown(x,y,z,w,h,d,col,turn) {
    const rings=[[.08,.12],[.65,.98],[.91,.77],[1,.18]].map(([v,r])=>
      Array.from({length:7},(_,i)=>{const a=i*Math.PI*2/7+turn;
        return [x+w*r*Math.cos(a),y+h*v,z+d*r*Math.sin(a)];}));
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<7;i++) {
      const k=(i+1)%7;face([rings[j][i],rings[j+1][i],rings[j+1][k],rings[j][k]],col);
    }
    face([...rings.at(-1)].reverse(),col);face(rings[0],col);
  }
  function branch(ax,ay,bx,by,z,r) {
    const dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy),rx=dy/L*r,ry=-dx/L*r;
    const ring=(x,y,k)=>[[x-rx*k,y-ry*k,z-r*k],[x-rx*k,y-ry*k,z+r*k],
      [x+rx*k,y+ry*k,z+r*k],[x+rx*k,y+ry*k,z-r*k]];
    const a=ring(ax,ay,1),b=ring(bx,by,.72);
    for(let i=0;i<4;i++)face([a[i],a[(i+1)%4],b[(i+1)%4],b[i]],"#715d4b");
  }
  block(tx,.16,tz,2.9,.28,2.47,stone);block(tx,.30,tz,2.66,.04,2.2,"#726554");
  branch(tx,.32,tx+.28,1.70,tz,.16);branch(tx+.25,1.44,tx-.76,2.38,tz,.115);
  branch(tx+.25,1.44,tx+.74,2.55,tz,.12);branch(tx+.3,1.65,tx+.05,3.26,tz-.12,.11);
  crown(tx-.8,2.15,tz,1.10,1.07,.90,"#617956",.2);
  crown(tx+.77,2.28,tz+.03,1.15,1.10,.94,"#4f725d",.48);
  crown(tx+.02,2.88,tz-.08,1.28,1.22,1.06,"#6d8967",.08);
  for(const [data,name,isGlass] of [[solid,"Tidelens · lens screen, water garden and joinery",false],[glass,"Tidelens · recessed glazing",true]]){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(data.pos,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(data.norm,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(data.tint,3));
    g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(data.pos.length/3*2),2));
    g.setIndex(data.idx);g.computeBoundingSphere();
    const m=new THREE.MeshLambertMaterial({vertexColors:true});
    if(isGlass){m.emissive.set("#d09d67");m.emissiveIntensity=0;m.userData.nightWindowGlow=true;}
    const o=new THREE.Mesh(g,m);o.name=name;o.castShadow=!isGlass;o.receiveShadow=true;root.add(o);
  }
}
