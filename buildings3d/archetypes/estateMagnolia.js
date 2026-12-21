import * as THREE from "three";

// Facade, garden and carriage-house fittings are baked into one painted mesh.
// Directional sashes use a separate glow material for the blue-hour view.
export function detail(root,{p,spec,mat,ground}) {
  const batches=[{pos:[],nor:[],rgb:[],idx:[]},{pos:[],nor:[],rgb:[],idx:[]}], colors=new Map();
  function face(pts,tone,lamp=false) {
    const b=batches[+lamp], start=b.pos.length/3;
    let rgb=colors.get(tone);if(!rgb){rgb=new THREE.Color(tone).toArray();colors.set(tone,rgb);}
    const [a,v,w]=pts, u=v.map((n,i)=>n-a[i]), t=w.map((n,i)=>n-a[i]);
    const n=[u[1]*t[2]-u[2]*t[1],u[2]*t[0]-u[0]*t[2],u[0]*t[1]-u[1]*t[0]], length=Math.hypot(...n);
    if(length<1e-9)return;
    for(const v of pts){b.pos.push(...v);b.nor.push(...n.map(a=>a/length));b.rgb.push(...rgb);}
    for(let i=1;i<pts.length-1;i++)b.idx.push(start,start+i,start+i+1);
  }
  const TAU=2*Math.PI, paint=p.trim, accent=p.accent, dark=p.door, glass="#527279", lightGlass="#789296",
    brick="#a47765", copper="#729087", relief="#cabb9c", bluestone="#8e9790", gold="#bc9650";
  const ring=(x,y,z,r,d,n=8,angle=0)=>Array.from({length:n},(_,i)=>{
    const a=i/n*TAU+angle;return [x+Math.cos(a)*r,y,z+Math.sin(a)*d];
  });
  function hull(a,b,tone,cap=true){
    for(let i=0;i<a.length;i++){const j=(i+1)%a.length;face([a[i],b[i],b[j],a[j]],tone);}
    if(cap){face(a,tone);face([...b].reverse(),tone);}
  }
  function box(x,y,z,w,h,d,tone,a=0){
    const ringAt=yy=>[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([u,v])=>
      [x+u*Math.cos(a)+v*Math.sin(a),yy,z-u*Math.sin(a)+v*Math.cos(a)]);
    hull(ringAt(y-h/2),ringAt(y+h/2),tone);
  }
  function taper(x,y,z,r1,r2,h,tone,n=8){hull(ring(x,y,z,r1,r1,n),ring(x,y+h,z,r2,r2,n),tone);}
  function facade(x,y,z,angle=0){
    const c=Math.cos(angle), s=Math.sin(angle);
    const pt=(u,v,out)=>[x+c*u+s*out,y+v,z-s*u+c*out];
    return {pt,
      panel(u,v,out,w,h,tone,lamp=false){face([pt(u-w/2,v-h/2,out),pt(u+w/2,v-h/2,out),
        pt(u+w/2,v+h/2,out),pt(u-w/2,v+h/2,out)],tone,lamp);},
      block(u,v,out,w,h,d,tone){const o=pt(u,v,out);box(...o,w,h,d,tone,angle);}
    };
  }
  // Sash lights are in front of the cladding, not painted into a tiled wall.
  function sash(x,y,z,w,h,angle=0,shutters=true,warm=false){
    const {panel,block}=facade(x,y,z,angle);
    panel(0,0,.031,w+.16,h+.16,paint);
    panel(0,0,.048,w,h,glass);
    panel(0,.25*h,.052,w-.10,h*.42,warm?"#bf9980":lightGlass,warm);
    panel(0,0,.070,.06,h,paint);
    panel(0,.014,.070,w,.085,paint);
    block(0,-h/2-.056,.085,w+.28,.105,.19,paint);
    if(shutters)for(const side of [-1,1]){
      const sx=side*(w/2+.265);
      panel(sx,0,.04,.34,h+.07,dark);
      panel(sx,h*.05,.048,.26,.072,p.wing);
    }
  }
  const [main,wing,g,porch]=spec.parts,cx=main.x,front=main.z+main.d/2,rear=main.z-main.d/2, right=main.x+main.w/2;
  // Bluestone watertable and belt projecting just beyond the stucco or brick.
  for(const [yy,h,c] of [[.24,.45,accent],[.515,.095,relief],[3.12,.12,paint],[5.89,.12,paint]])
    box(cx,yy,main.z,main.w+.15,h,main.d+.15,c);
  for(const dx of [-5.25,-2.97,2.97,5.25]) {
    sash(cx+dx,1.75,front,1.00,1.50,0,true,dx===-5.25);
    sash(cx+dx,4.48,front,1.00,1.39);
  }
  // Side lights and transom make the dark central front door read in shadow.
  const entry=facade(cx,0,front);
  entry.block(0,1.47,.056,2.50,2.64,.14,paint);
  entry.panel(0,1.29,.14,1.48,2.23,dark);
  for(const sign of [-1,1]){
    entry.panel(sign*.951,1.41,.15,.26,1.72,lightGlass);
    for(const ty of [.81,1.43,1.99])entry.panel(sign*.951,ty,.16,.28,.055,paint);
    entry.panel(sign*.36,1.71,.16,.57,.75,p.wing);
    entry.panel(sign*.36,.78,.16,.57,.6,accent);
    entry.panel(sign*.36,.78,.17,.49,.5,dark);
  }
  entry.panel(0,2.57,.14,2.19,.30,glass);
  for(const u of [-.68,-.23,.23,.68])entry.panel(u,2.57,.155,.055,.30,paint);
  entry.block(.49,1.23,.18,.09,.09,.10,gold);
  sash(cx,4.47,front,1.43,1.63,0,false,true);
  // A little wrought-iron reading balcony hangs under the tall colonnade.
  box(cx,3.62,front+.34,2.50,.14,.73,relief);
  box(cx,4.17,front+.68,2.47,.075,.09,dark);
  for(const end of [-1,1])box(cx+end*1.18,4.17,front+.38,.075,.075,.67,dark);
  for(const u of [-1.17,-.77,-.38,0,.38,.77,1.17])
    box(cx+u,3.91,front+.68,.068,.53,.083,dark);
  for (const [sx,ang] of [[cx-main.w/2,-Math.PI/2],[right,Math.PI/2]]) {
    for (const zz of [main.z-2.04,main.z+.75]) sash(sx,4.50,zz,1.10,1.34,ang);
  }
  for(const dx of [-5.22,-2.62,0,2.62,5.22]){
    sash(cx+dx,4.50,rear,1.07,1.39,Math.PI,true,dx===2.62);
    if(dx!==0)sash(cx+dx,1.69,rear,1.15,1.48,Math.PI,false);
  }
  const rearDoor=facade(cx,0,rear,Math.PI);
  rearDoor.block(0,1.36,.05,1.6,2.53,.14,paint);
  rearDoor.panel(0,1.34,.16,1.42,2.37,dark);
  rearDoor.panel(0,1.67,.18,1.14,1.42,lightGlass);
  rearDoor.panel(0,1.67,.19,.067,1.45,paint);

  // Tall Tuscan portico on individual plinths. A single coherent prostyle
  // porch, rather than small columns pasted against a solid front wall.
  const pz=porch.z+porch.d/2;
  box(cx,.24,porch.z,porch.w+.27,.40,porch.d+.28,bluestone);
  for(let i=0;i<3;i++)box(cx,.08+i*.064,pz+.95-i*.29,4.36-i*.15,.13+i*.125,.35,relief);
  for(const u of [-2.71,-.92,.92,2.71]){
    box(cx+u,.53,pz-.095,.56,.27,.60,paint);
    taper(cx+u,.65,pz-.095,.272,.234,.18,relief);
    taper(cx+u,.83,pz-.095,.252,.209,4.51,paint,10);
    taper(cx+u,5.31,pz-.095,.215,.30,.18,relief);
    box(cx+u,5.54,pz-.095,.54,.16,.54,paint);
  }
  box(cx,5.57,porch.z,porch.w+.22,.25,porch.d+.32,paint);
  box(cx,5.72,pz+.13,porch.w+.37,.105,.29,relief);
  // Oculus and pronounced rake above the porch roofline.
  const tri=(x,y,z,w,h,tone)=>face([[x-w/2,y,z],[x+w/2,y,z],[x,y+h,z]],tone);
  tri(cx,porch.h+.035,pz+.05,porch.w-.15,porch.ridge-.05,p.wing);
  tri(cx,porch.h+.11,pz+.063,porch.w-1.05,porch.ridge-.27,paint);
  const disk=(x,y,z,rx,ry,color)=>face(Array.from({length:12},(_,i)=>[x+Math.cos(i*TAU/12)*rx,y+Math.sin(i*TAU/12)*ry,z]),color);
  disk(cx,porch.h+.38,pz+.080,.33,.205,dark);disk(cx,porch.h+.38,pz+.085,.23,.132,gold);
  // Stepped twin chimneys rise out of the hipped roof, not through the lawn.
  for(const dx of [-5.38,5.38]){
    box(cx+dx,6.91,main.z-.55,.87,2.74,.90,brick);
    box(cx+dx,8.17,main.z-.55,.99,.17,1.02,p.trim);
    box(cx+dx,8.32,main.z-.55,1.12,.15,1.13,accent);
    for(const off of [-.225,.225])taper(cx+dx+off,8.38,main.z-.55,.13,.155,.36,brick);
  }
  // Slender garden-room glazing and small rear windows of the carriage house.
  const wz=wing.z+wing.d/2;
  sash(wing.x,1.57,wz,1.74,1.99,0,false,true);
  for(const zz of [wing.z-1.04,wing.z+1.04])sash(wing.x-wing.w/2,1.60,zz,1.55,1.94,-Math.PI/2,false);
  sash(wing.x,1.62,wing.z-wing.d/2,1.73,1.81,Math.PI,false);
  for(const zz of [g.z-1.7,g.z+.45])sash(g.x+g.w/2,1.79,zz,1,.93,Math.PI/2,false);
  for(const dx of [-1.65,1.65])sash(g.x+dx,1.69,g.z-g.d/2,1.35,1.08,Math.PI,false);
  // Square copper cupola with louvered faces and an actual fox weather vane.
  box(g.x,4.65,g.z,1.34,1.08,1.31,p.wing);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;
    const l=facade(g.x+Math.sin(a)*.674,4.83,g.z+Math.cos(a)*.674,a);
    l.panel(0,0,.01,.82,.51,dark);
    for(const yy of [-.14,.01,.16])l.panel(0,yy,.02,.86,.056,paint);
  }
  box(g.x,5.21,g.z,1.62,.12,1.6,paint);
  hull(ring(g.x,5.25,g.z,1.12,1.12,4,Math.PI/4),ring(g.x,5.92,g.z,.075,.075,4,Math.PI/4),copper);
  box(g.x,6.11,g.z,.068,.51,.07,dark);box(g.x,6.22,g.z,.94,.065,.08,gold);
  face([[g.x-.39,6.21,g.z+.04],[g.x-.64,6.40,g.z+.04],[g.x-.26,6.33,g.z+.04]],gold);
  box(g.x+.07,6.32,g.z,.40,.105,.10,gold);
  tri(g.x+.265,6.335,g.z+.055,.21,.15,gold);
  // Front walk ends at the sidewalk; low formal parterres leave an open axis.
  const walk=ground(root,1.84,.045,8.15,cx,.032,8.39,mat("#a78470"));
  walk.name="Bluestone and brick front walk";
  walk.userData.keepPad=true;
  for(const side of [-1,1]) {
    const gx=cx+side*2.78,gz=7.56;
    for(const ex of [-1,1])box(gx+ex*1.13,.28,gz,.32,.44,2.52,"#476a52");
    for(const ez of [-1,1])box(gx,.28,gz+ez*1.12,1.99,.44,.32,"#52765a");
    taper(gx,0.05,gz,.45,.34,.17,bluestone);
    taper(gx,.20,gz,.16,.175,.61,relief);
    taper(gx,.79,gz,.24,.47,.14,relief);
    taper(gx,.92,gz,.45,.39,.10,"#86aba9");
  }
  // A southern magnolia: wide layered canopy, cream cup flowers on the
  // periphery rather than confetti. Kept off the axis of the entrance.
  const tx=-11.27,tz=5.36;
  taper(tx,.07,tz,.23,.145,2.96,"#725c50",7);
  for(const [x,z,y,r,h] of [[0,.3,1.91,1.51,1.70],[-.91,-.08,2.51,1.39,1.66],[.96,-.22,2.45,1.28,1.49],[-.05,-.51,3.25,1.34,1.87]]){
    const x0=tx+x,z0=tz+z;
    const a=ring(x0,y,z0,r*.43,r*.4,8),b=ring(x0+.09,y+h*.35,z0+.07,r,r*.87,8);
    const c=ring(x0-.05,y+h*.69,z0,r*.87,r*.78,8);
    hull(a,b,"#335a46");hull(b,c,"#527858");hull(c,ring(x0-.14,y+h,z0+.01,r*.41,r*.38,8),"#719065");
  }
  // Petal cups break the canopy edge; a pair of large cream lobes is legible
  // where tiny white dots would alias to the renderer's dark outline color.
  for(const [dx,dy,dz] of [[-1.82,3.41,.69],[1.38,3.10,.73],[.49,4.51,.27],[-.48,2.64,1.46],[1.92,3.49,.18],[-1.29,3.88,.48]]){
    const x=tx+dx,y=dy,z=tz+dz;
    hull(ring(x,y,z,.06,.06,6),ring(x,y+.27,z+.04,.29,.235,6),"#ffeac3");
    face([[x-.22,y+.18,z+.14],[x+.17,y+.19,z+.17],[x+.31,y+.45,z+.13],[x+.04,y+.39,z+.17],[x-.16,y+.50,z+.12]],"#f6ebd1");
  }
  // Rear lap pool and terrace can be read from the aerial game camera.
  const py=-9.03;
  box(cx,.09,py,9.6,.14,3.72,relief);
  box(cx,.175,py,8.98,.05,3.10,"#40989b");
  for(const xx of [-2.45,-1.06,1.10,2.45])
    box(cx+xx,.207,py+.22,.72,.011,.027,"#a1d1c5");
  for(let i=0;i<batches.length;i++){
    const b=batches[i],geo=new THREE.BufferGeometry();
    for(const [k,v] of [["position",b.pos],["normal",b.nor],["color",b.rgb]])
      geo.setAttribute(k,new THREE.Float32BufferAttribute(v,3));
    geo.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(b.pos.length/3*2),2));
    geo.setIndex(b.idx);geo.computeBoundingSphere();
    const material=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
    if(i){material.userData.nightWindowGlow=true;material.emissive.set("#e2ab68");material.emissiveIntensity=0;}
    const mesh=new THREE.Mesh(geo,material);
    mesh.name=i?"Lit magnolia sashes":"Magnolia: colonnade, carriage cupola and parterre";
    mesh.castShadow=!i;mesh.receiveShadow=true;root.add(mesh);
  }
}
