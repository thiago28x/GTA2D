import * as THREE from "three";
import { suburbanDrive } from "../../shared/florida-suburban.js";

// The street-facing Florida room and a plywood driveway backboard are this
// family's two upgrades. All their painted geometry shares one opaque batch;
// only the inset window panes need their own night-light material.
export function detail(root, {layout, p, ground, yard, slabMat}) {
  const [main, room, garage] = layout.parts;
  const paint = new THREE.MeshLambertMaterial({vertexColors:true});
  const glazing = new THREE.MeshLambertMaterial({
    vertexColors:true, emissive:0xffbf80, emissiveIntensity:0,
  });
  glazing.userData.nightWindowGlow = true;
  const finishes = new Map(), colors = new Map();
  const unit = new THREE.BoxGeometry(1,1,1);
  const coords = unit.attributes.position, indices = unit.index.array;
  const vec = new THREE.Vector3();
  function append(material, color, points, index) {
    let b = finishes.get(material);
    if (!b) finishes.set(material,b={positions:[],colors:[],indices:[]});
    if (!colors.has(color)) colors.set(color,new THREE.Color(color).toArray());
    const c=colors.get(color), start=b.positions.length/3;
    for (const point of points) { b.positions.push(...point); b.colors.push(...c); }
    for (const i of index) b.indices.push(start+i);
  }
  // Return a façade-local frame, so the hoop follows the angled garage.
  function frame(part, x, z, yaw=0) {
    const a=part.heading||0, cs=Math.cos(a), sn=Math.sin(a);
    const ox=part.x+x*cs+z*sn, oz=part.z-x*sn+z*cs;
    const c=Math.cos(a+yaw), s=Math.sin(a+yaw);
    return (u,y,v)=>[ox+u*c+v*s,y,oz-u*s+v*c];
  }
  function block(F,x,y,z,w,h,d,color,tilt=0,material=paint) {
    const points=[], c=Math.cos(tilt),s=Math.sin(tilt);
    for (let i=0;i<coords.count;i++){
      vec.fromBufferAttribute(coords,i);
      const v=vec.y*h, t=vec.z*d;
      points.push(F(x+vec.x*w,y+v*c-t*s,z+v*s+t*c));
    }
    append(material,color,points,indices);
  }
  const glass="#639093", bronze="#414f4e", chalk=p.trim, accent=p.door;
  function window(F,x,y,w,h,divisions=2,lights=true) {
    block(F,x,y,.035,w+.12,h+.14,.075,bronze);
    block(F,x,y,.085,w,h,.035,glass,0,lights?glazing:paint);
    for(let i=1;i<divisions;i++) block(F,x-w/2+w*i/divisions,y,.117,.075,h,.06,chalk);
    block(F,x,y-h/2-.069,.105,w+.24,.11,.22,chalk);
  }
  function stripeShade(F,w,count) {
    // Not a texture: folded aluminium panels cast shade over the ribbon glass.
    const dw=w/count;
    for(let i=0;i<count;i++){
      const x=-w/2+(i+.5)*dw, color=i%2 ? chalk : accent;
      block(F,x,2.04,.362,dw,.085,.78,color,.365);
      block(F,x,1.833,.716,dw,.156,.075,color);
    }
    for(const s of [-1,1]) block(F,s*(w/2-.19),1.78,.35,.055,.06,.7,bronze,-.25);
  }
  const front=frame(room,0,room.d/2);
  window(front,0,1.47,2.99,1.06,3);
  stripeShade(front,3.42,7);
  const side=frame(room,-room.w/2,.69,-Math.PI/2);
  window(side,0,1.47,2.57,1.06,3);
  stripeShade(side,2.96,7);

  // A pair of divided sliders over the kitchen sink and a high service
  // window give the two quieter elevations their own domestic scale.
  window(frame(main,0,-main.d/2,Math.PI),0,1.56,2.38,.96,2);
  window(frame(main,-main.w/2,-.85,-Math.PI/2),0,1.50,1.35,1.05,2);
  window(frame(garage,garage.w/2,-.84,Math.PI/2),0,1.91,1.5,.51,2,false);
  const porch=frame(main,0,main.d/2);
  const benchX=-.48;
  block(porch,benchX,.55,.34,.91,.105,.37,accent);
  for(const x of [-.32,.32]) block(porch,benchX+x,.32,.34,.085,.45,.27,bronze);

  // The concrete walk turns toward the driveway instead of stopping in grass.
  // Only this short leg is extra; the shared shell owns the original front walk.
  const drive=suburbanDrive(layout), turnZ=layout.entry[1]+2.87;
  const leftEdge=drive.x+(turnZ-drive.z)*Math.tan(drive.heading)
    -drive.halfW/Math.cos(drive.heading);
  const startX=layout.entry[0]+.49;
  const turn=ground(yard,leftEdge-startX+.12,.038,.86,
    (startX+leftEdge+.12)/2,.014,turnZ,slabMat);
  turn.userData.keepPad=true;

  // A little raised bed sits under the windows, not in either garage lane.
  // Wide folded leaves hold up as shapes at the game's coarse pixel setting.
  block(front,0,.20,.36,3.02,.35,.56,"#aa765d");
  block(front,0,.39,.36,3.09,.09,.63,"#d3a785");
  block(front,0,.442,.36,2.88,.025,.46,"#624f40");
  for(const [i,cx] of [-.96,0,.93].entries()){
    for(let j=0;j<6;j++) {
      const a=j*Math.PI/3+i*1.1, dx=Math.cos(a),dz=Math.sin(a);
      const length=.27+.09*(j%2), lift=.23+.14*((i+j)%2);
      const pts=[
        front(cx,.44,.36),front(cx+dx*.14-dz*.09,.57,.36+dz*.14+dx*.09),
        front(cx+dx*length,.44+lift,.36+dz*length),
        front(cx+dx*.14+dz*.09,.57,.36+dz*.14-dx*.09),
        front(cx+dx*.14,.65,.36+dz*.14),
      ];
      append(paint,j%2?"#58784f":"#849554",pts,[0,1,4,1,2,4,2,3,4,3,0,4]);
    }
  }

  // The backboard has clipped corners, real thickness, a painted bank square
  // and a metal hoop projecting in front. Neither bay is obstructed below.
  const hoop=frame(garage,0,garage.d/2);
  const profile=[[-.76,2.78],[.76,2.78],[.76,3.36],[.55,3.57],[-.55,3.57],[-.76,3.36]];
  const face=profile.map(([x,y])=>hoop(x,y,.315));
  append(paint,"#e6d7b4",face,[0,1,2,0,2,3,0,3,4,0,4,5]);
  for(let i=0;i<profile.length;i++){
    const j=(i+1)%profile.length,[a,b]=profile[i],[c,d]=profile[j];
    append(paint,"#8a7964",[hoop(a,b,.245),hoop(c,d,.245),face[j],face[i]],[0,1,2,0,2,3]);
  }
  for(const x of [-.33,.33]) {
    block(hoop,x,3.08,.13,.11,.49,.26,bronze);
    block(hoop,x,3.105,.332,.045,.36,.029,"#9e513e");
  }
  for(const y of [2.94,3.27]) block(hoop,0,y,.335,.70,.048,.032,"#9e513e");
  block(hoop,0,2.956,.400,.15,.073,.18,"#a94d30");
  // Square-section octagonal rim, open at the centre, with an open string net.
  const r=.247, centerZ=.687, rimY=2.96;
  function ring(radius,y,i,n){const a=i/n*Math.PI*2;return [radius*Math.cos(a),y,centerZ+radius*Math.sin(a)];}
  function quad(a,b,c,d,color){append(paint,color,[a,b,c,d].map(v=>hoop(...v)),[0,1,2,0,2,3]);}
  for(let i=0;i<10;i++){
    const a=ring(r+.026,rimY+.026,i,10), b=ring(r+.026,rimY+.026,i+1,10);
    const c=ring(r-.026,rimY+.026,i+1,10), d=ring(r-.026,rimY+.026,i,10);
    quad(d,c,b,a,"#ce6840");
    const al=ring(r+.026,rimY-.026,i,10),bl=ring(r+.026,rimY-.026,i+1,10);
    quad(a,b,bl,al,"#b55132");
  }
  for(let i=0;i<6;i++) {
    // Crossed ribbons rather than transparent netting.
    for(const offset of [-.36,.36]) {
      const a=ring(r-.014,rimY-.024,i-.058,6), b=ring(r-.014,rimY-.024,i+.058,6);
      const c=ring(.124,rimY-.31,i+offset+.058,6),d=ring(.124,rimY-.31,i+offset-.058,6);
      quad(b,a,d,c,"#e0d3b7");
    }
  }

  unit.dispose();
  for(const [material,b] of finishes) {
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(b.positions,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(b.colors,3));
    g.setAttribute("uv",new THREE.BufferAttribute(new Float32Array(b.positions.length/3*2),2));
    g.setIndex(b.indices); g.computeVertexNormals(); g.computeBoundingSphere();
    const m=new THREE.Mesh(g,material);
    m.name=material===glazing?"Buttonwood: inset windows":"Buttonwood: striped sunroom and driveway hoop";
    m.castShadow=m.receiveShadow=true;
    root.add(m);
  }
}
