import * as THREE from "three";

// All painted stone, ceramic and iron share one opaque mesh. The lantern
// and the loggia are real through-arches; no window decal imitates the holes.
export function detail(root,{spec,p}) {
  const pos=[],colors=[],cache=new Map(),glassPos=[];
  function face(points,color,glazed=false) {
    const buffer=glazed?glassPos:pos;
    if(!cache.has(color)) cache.set(color,new THREE.Color(color).toArray());
    const rgb=cache.get(color);
    for(let i=1;i<points.length-1;i++) for(const pt of [points[0],points[i],points[i+1]]) {
      buffer.push(...pt); if(!glazed) colors.push(...rgb);
    }
  }
  const ink="#414947", terracotta="#bb7957", tile=p.accent, bronze="#987842";
  const [main,tower,garage,porch]=spec.parts;
  const {doorOffsetX,doorWidth,loggia}=spec.entry;
  const turn=(x,z,angle)=>(u,y,v)=>[x+u*Math.cos(angle)+v*Math.sin(angle),y,z-u*Math.sin(angle)+v*Math.cos(angle)];
  const id=(x,y,z)=>[x,y,z];
  function box(x,y,z,w,h,d,color,tr=id) {
    const a=x-w/2,b=x+w/2,l=y-h/2,t=y+h/2,k=z-d/2,f=z+d/2;
    const A=tr(a,l,k),B=tr(b,l,k),C=tr(b,l,f),D=tr(a,l,f);
    const E=tr(a,t,k),F=tr(b,t,k),G=tr(b,t,f),H=tr(a,t,f);
    for(const poly of [[D,C,G,H],[B,A,E,F],[C,B,F,G],[A,D,H,E],[H,G,F,E],[A,B,C,D]]) face(poly,color);
  }
  function sheet(tr,x,y,w,h,z,c,glazed=false) {
    face([[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]].map(([a,b])=>tr(a,b,z)),c,glazed);
  }
  function window(tr,u,y,w,h,doors=false) {
    box(u,y,.052,w+.20,h+.19,.13,p.trim,tr);
    sheet(tr,u,y,w,h,.128,ink);
    sheet(tr,u,y,w-.13,h-.13,.141,"#6e9291",!doors);
    if(doors) {
      sheet(tr,u,y-.02,w-.15,h-.13,.144,p.door);
      // Upper glazing on the French doors carries the dusk light through
      // the shaded loggia. Lower solid panels remain stained wood.
      for(const side of [-1,1])sheet(tr,u+side*w*.225,y+h*.12,w*.34,h*.56,.153,"#6e9291",true);
    }
    box(u,y,.156,.085,h,.037,doors?ink:p.trim,tr);
    if(!doors)sheet(tr,u,y+h*.20,w,.067,.173,ink);
    box(u,y-h/2-.095,.125,w+.34,.12,.22,tile,tr);
  }
  // Segment face at the edge of the opening, and the deep dark underside.
  function arch(tr,u,base,w,spring,rise,top,thick,faceColor=p.wall) {
    const xs=[],n=9;
    for(let j=0;j<=n;j++) {
      const a=Math.PI*(1-j/n);
      xs.push([u+w/2*Math.cos(a),spring+rise*Math.sin(a)]);
    }
    for(let j=0;j<n;j++){
      const [x1,y1]=xs[j],[x2,y2]=xs[j+1];
      face([tr(x1,y1,0),tr(x2,y2,0),tr(x2,top,0),tr(x1,top,0)],faceColor);
      face([tr(x2,y2,-thick),tr(x1,y1,-thick),tr(x1,top,-thick),tr(x2,top,-thick)],p.wing);
      face([tr(x1,y1,-thick),tr(x2,y2,-thick),tr(x2,y2,0),tr(x1,y1,0)],p.trim);
      const d1=j*Math.PI/n,d2=(j+1)*Math.PI/n;
      const band=(a,offset)=>tr(u-(w/2+offset)*Math.cos(a),spring+(rise+offset)*Math.sin(a),.012);
      face([band(d1,0),band(d2,0),band(d2,.115),band(d1,.115)],j===4?tile:p.trim);
    }
    for(const s of [-1,1]) {
      const x=u+s*(w/2+.115);
      box(x,(base+top)/2,-thick/2,.23,top-base,thick,faceColor,tr);
      box(x,spring-.045,-thick/2,.34,.115,thick+.12,p.trim,tr);
      box(x,base+.14,-thick/2,.37,.28,thick+.12,tile,tr);
    }
  }
  const front=turn(main.x,main.z+main.d/2,0);
  for(const x of [-3.57,doorOffsetX,.99,3.27]){
    if(x===doorOffsetX) {
      // Recess-colored, arched entrance distinguishes the hall from the
      // neighboring French doors even beneath the deep arcade shadow.
      function portal(rad,top,depth,col) {
        const q=[front(x-rad,.13,depth),front(x+rad,.13,depth),front(x+rad,1.80,depth)];
        for(let i=1;i<=10;i++)q.push(front(x+rad*Math.cos(i*Math.PI/10),1.80+top*Math.sin(i*Math.PI/10),depth));
        face(q,col);
      }
      portal(.88,.76,.023,p.trim);portal(.72,.59,.033,tile);portal(doorWidth/2,.52,.043,p.door);
      box(x,1.12,.062,.047,1.94,.037,ink,front);
      for(const s of [-1,1]) {
        box(x+s*.19,1.13,.081,.079,.14,.042,bronze,front);
        box(x+s*.97,1.58,.13,.17,.29,.22,ink,front);
        sheet(front,x+s*.97,1.59,.11,.16,.247,"#f6ca85");
      }
    } else window(front,x,1.25,1.27,2.23,true);
    window(front,x,4.08,1.22,1.68,true);
    for(const s of [-1,1]) box(x+s*.88,4.08,.07,.325,1.71,.11,p.door,front);
  }
  // A full-length usable balcony over the arched walk, with one solid
  // stucco end and low, widely spaced wrought-iron rail panels.
  const street=turn(porch.x,porch.z+porch.d/2+.07,0);
  const {count,opening,pitch:step}=loggia;
  for(let i=0;i<count;i++) arch(street,(i-1.5)*step,.11,opening,1.70,.75,2.80,.31);
  box(0,2.81,-.055,8.85,.22,.37,p.trim,street);
  box(0,2.99,-.055,8.83,.095,.34,tile,street);
  for(let i=0;i<=4;i++)box((i-2)*2.11,3.39,0,.23,.80,.26,p.trim,street);
  for(const h of [3.14,3.70])box(0,h,.024,8.55,.075,.07,ink,street);
  for(let i=-9;i<=9;i++)box(i*.44,3.42,.025,.057,.55,.058,ink,street);
  for(const s of [-1,1])box(porch.x+s*4.22,3.37,porch.z,.20,.68,porch.d,p.wing);

  // Belvedere, with sky visible on all four sides. Roof flashes have a
  // chunky glazed finial: readable at street distance, not filigree.
  const tx=tower.x,tz=tower.z,base=tower.h+.24,h=1.95,L=2.95;
  for(let j=0;j<4;j++) {
    const a=j*Math.PI/2, tr=turn(tx+Math.sin(a)*L/2,tz+Math.cos(a)*L/2,a);
    arch(tr,0,base,L-.48,base+1.02,.69,base+h,.23,p.wing);
    box(0,base-.02,-.06,L+.05,.15,.25,tile,tr);
  }
  box(tx,base+h+.065,tz,L+.54,.17,L+.54,p.trim);
  function ring(cx,cz,rad,y,n,offset=0){return Array.from({length:n},(_,i)=>[cx+rad*Math.cos(i*2*Math.PI/n+offset),y,cz+rad*Math.sin(i*2*Math.PI/n+offset)]);}
  const eaves=ring(tx,tz,2.60,base+h+.18,4,Math.PI*.25);
  const peak=[tx,base+h+1.26,tz];
  for(let i=0;i<4;i++)face([eaves[(i+1)%4],eaves[i],peak],p.roof);
  box(tx,peak[1]+.13,tz,.19,.27,.19,bronze);
  const tfront=turn(tx,tz+tower.d/2,0);
  window(tfront,0,3.56,1.30,1.54);
  box(0,2.64,.25,1.79,.2,.53,p.trim,tfront);
  for(let i=-2;i<=2;i++)box(i*.31,2.96,.45,.06,.54,.055,ink,tfront);
  box(0,3.19,.45,1.63,.08,.07,ink,tfront);
  // A glazed compass tile marks the tower on approach; pierced clay
  // rounds ventilate the exposed side gable above the carriage roof.
  function disc(tr,x,y,r,depth,color,n=12,phase=0){
    face(Array.from({length:n},(_,i)=>{
      const a=phase+i*2*Math.PI/n;return tr(x+r*Math.cos(a),y+r*Math.sin(a),depth);
    }),color);
  }
  disc(tfront,0,5.12,.41,.032,tile,4);
  disc(tfront,0,5.12,.25,.041,p.trim,8,Math.PI/8);
  disc(tfront,0,5.12,.14,.051,tile,4,Math.PI/4);
  const east=turn(main.x+main.w/2,main.z,Math.PI/2);
  for(const [u,y] of [[-.29,5.35],[.29,5.35],[0,5.70]]){
    disc(east,u,y,.198,.036,p.trim);
    disc(east,u,y,.125,.055,ink);
  }
  const twest=turn(tx-tower.w/2,tz,-Math.PI/2);
  window(twest,0,3.58,1.16,1.50);
  const rear=turn(main.x,main.z-main.d/2,Math.PI);
  for(const u of [-4,-1.39,1.39,4]){
    window(rear,u,1.54,1.30,1.61); window(rear,u,4.03,1.12,1.35);
  }
  const gside=turn(garage.x+garage.w/2,garage.z,Math.PI/2);
  window(gside,-1.80,1.68,1.06,.87); window(gside,1.34,1.21,1.03,2.07,true);
  const grear=turn(garage.x,garage.z-garage.d/2,Math.PI);
  for(const u of [-1.73,1.74])window(grear,u,1.64,1.09,.87);
  // Walled forecourt and inlaid ceramic runner. The path remains separate
  // from the two carriage lanes; leave its center gateway open.
  const cx=-1.68,cz=4.45,pw=8.82,pd=5.85;
  box(cx,.045,cz,pw,.085,pd,terracotta);
  for(const side of [-1,1]){
    box(cx+side*pw/2,.33,cz,.22,.62,pd,p.wing);
    box(cx+side*pw/2,.66,cz,.30,.12,pd+.09,p.trim);
    box(cx+side*3.03,.26,cz+pd/2,2.78,.50,.22,p.wing);
    box(cx+side*3.03,.54,cz+pd/2,2.88,.10,.31,p.trim);
    box(cx+side*1.65,.42,cz+pd/2,.40,.83,.40,p.trim);
    box(cx+side*1.65,.89,cz+pd/2,.40,.12,.40,tile);
  }
  // The pedestrian gate has a path of its own, separate from the motor court.
  const gate=cz+pd/2,kerb=spec.lot[1]/2-.6;
  box(cx,.024,(gate+kerb)/2,2.50,.047,kerb-gate,terracotta);
  for (const side of [-1,1])
    box(cx+side*1.14,.052,(gate+kerb)/2,.13,.018,kerb-gate,tile);
  function diamond(x,z,r,tone) {
    const y=.0945;face([[x-r,y,z],[x,y,z+r],[x+r,y,z],[x,y,z-r]],tone);
  }
  for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++) if(Math.abs(i)>1||Math.abs(j)>1)diamond(cx+i*1.05,cz+j*.98,.33,((i+j)&1)?p.trim:tile);
  function drum(x,z,r0,r1,y0,y1,tone,n=12){
    const lower=ring(x,z,r0,y0,n),upper=ring(x,z,r1,y1,n);
    for(let i=0;i<n;i++){const j=(i+1)%n;face([lower[i],upper[i],upper[j],lower[j]],tone);}
    face(upper.slice().reverse(),tone);
  }
  drum(cx,cz,1.35,1.39,.087,.26,p.trim,8);
  drum(cx,cz,1.28,1.34,.26,.39,tile,8);
  drum(cx,cz,1.12,1.13,.39,.412,"#79b9b0",8);
  drum(cx,cz,.32,.20,.412,.94,p.trim);
  drum(cx,cz,.19,.69,.94,1.14,tile);
  drum(cx,cz,.58,.59,1.14,1.158,"#8ec4bb");
  drum(cx,cz,.12,.07,1.158,1.44,bronze,8);
  // Two clipped cypresses flank the courtyard without hiding the arcade.
  for(const [x,z,tall] of [[cx-pw/2-.72,4.13,3.55],[cx-pw/2-.75,6.67,2.72]]){
    drum(x,z,.33,.45,.05,.52,terracotta,8);
    drum(x,z,.24,.41,.52,.85,"#586951",8);
    drum(x,z,.41,.49,.85,tall*.58,"#52684c",8);
    drum(x,z,.49,.10,tall*.58,tall,"#637655",8);
  }
  function finish(points,cs,material,name) {
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    if(cs)geometry.setAttribute("color",new THREE.Float32BufferAttribute(cs,3));
    geometry.computeVertexNormals();geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  }
  finish(pos,colors,new THREE.MeshLambertMaterial({vertexColors:true}),"Azulejo · tiled court, arcade and belvedere");
  const glass=new THREE.MeshLambertMaterial({color:"#688b89",emissive:"#dfad74",emissiveIntensity:0});
  glass.userData.nightWindowGlow=true;
  finish(glassPos,null,glass,"Azulejo · glazed casements");
}
