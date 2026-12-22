// Fontaine is a former mineral-baths club. The white concrete wings sweep
// around the spring; the only "natural" water in the court comes from a tap.
import * as THREE from "three";
import { createGroundPad } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

const C = {
  shell:"#f2dcb8", porcelain:"#fff0d0", sand:"#d1ae8d", stone:"#a17f79",
  ink:"#253d4d", lagoon:"#326f78", tide:"#76b2a6", mist:"#b6d8c0",
  glass:"#547e91", dim:"#355568", linen:"#dbc4a2", peach:"#dc9178",
  bronze:"#af7656", brass:"#e3ac6f", water:"#58bcc1", foam:"#b2e7d5",
  roof:"#88918a", leaf:"#527b66", tip:"#81a180",
};

// Batch fixed-color faces by lighting behavior. Hundreds of separate window
// components would otherwise cost more in draw submissions than in triangles.
function makeBatch(root, name, mat) {
  const positions = [], colors = [], indices = [], palette = new Map();
  function rgb(hex) {
    if (!palette.has(hex)) palette.set(hex, new THREE.Color(hex));
    return palette.get(hex);
  }
  function face(hex, points) {
    const offset = positions.length / 3, c = rgb(hex);
    for (const p of points) { positions.push(...p); colors.push(c.r,c.g,c.b); }
    for (let i=1; i<points.length-1; i++) indices.push(offset,offset+i,offset+i+1);
  }
  function finish() {
    if (!indices.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo,mat);
    mesh.name=name; mesh.receiveShadow=true; mesh.castShadow=true;
    root.add(mesh);
  }
  return {face,finish};
}

export function buildFontainePolish(recipe, textures) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const cfg = recipe.hotel || {}, w=cfg.width||11.5, d=cfg.depth||5.2;
  root.userData.supportSize=[w,d];
  body.scale.set(w/11.5, ((cfg.floors||7)*(cfg.floorH||1.35))/9.45, d/5.2);

  const dark=makeBatch(body,"Fontaine · limestone wings, galleries and thermal court",
    createPixelMaterial("#ffffff",{vertexColors:true}));
  function nightBatch(name,tint,intensity) {
    const material=createPixelMaterial("#ffffff",{vertexColors:true,emissive:tint,emissiveIntensity:0});
    material.userData.nightGlow={intensity,flicker:false,seed:0};
    return makeBatch(body,name,material);
  }
  const amber=nightBatch("Fontaine · occupied guest rooms and lobby","#efb873",.77);
  const moon=nightBatch("Fontaine · cool occupied guest rooms","#acd8dc",.46);
  const lamps=nightBatch("Fontaine · fountain porcelain and court lights","#bff7d9",1.32);
  const q=dark.face;
  // Small rectangular objects can sit on any tangent to the crescent.
  function box(col,w,h,d,x,y,z,angle=0,batch=dark) {
    const cs=Math.cos(angle), sn=Math.sin(angle);
    const V=(a,b,c)=>[x+a*cs+c*sn,y+b,z-a*sn+c*cs];
    const a=w/2,b=h/2,c=d/2;
    const A=V(-a,-b,c),B=V(a,-b,c),D=V(-a,b,c),E=V(a,b,c);
    const F=V(-a,-b,-c),G=V(a,-b,-c),H=V(-a,b,-c),I=V(a,b,-c);
    const f=batch.face;
    f(col,[A,B,E,D]); f(col,[G,F,H,I]); f(col,[B,G,I,E]); f(col,[F,A,D,H]);
    f(col,[D,E,I,H]); f(col,[F,G,B,A]);
  }
  // Extruded polygon lying in a horizontal plane. Supply its rim clockwise
  // around +Y as seen from above (positive XZ signed area).
  function level(poly,lo,hi,edge,top=edge,bottom=edge) {
    const up=poly.map(([x,z])=>[x,hi,z]),dn=poly.map(([x,z])=>[x,lo,z]);
    q(top,[...up].reverse()); q(bottom,dn);
    for(let i=0;i<up.length;i++){const j=(i+1)%up.length;q(edge,[dn[j],dn[i],up[i],up[j]]);}
  }
  // Ridged planar ornament; no texture interpolation or lettering required.
  function badge(cx,cy,z,r,bg,metal) {
    const disc=[[cx,cy,z]];
    for(let i=0;i<=10;i++){const a=Math.PI*i/10;disc.push([cx+r*Math.cos(a),cy+r*Math.sin(a),z]);}
    q(bg,disc);
    for(let i=1;i<8;i++){
      const a=Math.PI*i/8,ux=Math.cos(a),uy=Math.sin(a),px=-uy*.035,py=ux*.035;
      q(metal,[[cx+.13*ux+px,cy+.13*uy+py,z+.014],[cx+.13*ux-px,cy+.13*uy-py,z+.014],
        [cx+r*.91*ux-px,cy+r*.91*uy-py,z+.014],[cx+r*.91*ux+px,cy+r*.91*uy+py,z+.014]]);
    }
  }
  function sign(text,w,h,x,y,z,background,ink,ry=0) {
    const board=createSignPanel(text,w,h,{bgColor:background,textColor:ink,depth:.068,compact:true});
    board.position.set(x,y,z);board.rotation.y=ry;body.add(board);
  }
  const pad=createGroundPad(w+5.5,.12,d+4.65,createPixelMaterial("#c3ae9e"));
  pad.position.set(0,-.06,1.53);root.add(pad);

  const half=5.55, count=8, base=1.68, pitch=1.26;
  const heights=[4,5,6,6,5,5,4,3];
  const front=x=>.02+1.77*(x/half)**2;
  const back=x=>-2.39+.94*(x/half)**2;
  // Each bay shares its corner with the next. Both front and rear genuinely
  // curve. The upper rooms step down toward the pool end instead of making
  // a straight high-rise with horizontal stripes painted on it.
  for(let i=0;i<count;i++){
    const x0=-half+i*(half*2/count), x1=x0+half*2/count;
    const f0=front(x0),f1=front(x1), b0=back(x0),b1=back(x1);
    const frontAngle=-Math.atan2(f1-f0,x1-x0);
    const rearAngle=Math.PI-Math.atan2(b1-b0,x1-x0);
    const mid=(x0+x1)/2, fm=(f0+f1)/2,bm=(b0+b1)/2;
    const fw=Math.hypot(x1-x0,f1-f0), rw=Math.hypot(x1-x0,b1-b0);
    const topY=base+pitch*heights[i];
    const ring=(ff,bb)=>[[x0,b0+bb],[x1,b1+bb],[x1,f1+ff],[x0,f0+ff]];
    level(ring(0,0),0,topY,i<2?C.sand:C.shell,C.roof);
    // Coordinates are along and normal to one facet. Panels sit in their
    // own bay, fully behind the projecting deck, eyebrow and fins.
    function panel(col,w,h,depth,u,y,out,rear=false,batch=dark){
      const a=rear?rearAngle:frontAngle, z=rear?bm:fm;
      const cs=Math.cos(a),sn=Math.sin(a);
      // The glass, gaskets and painted sash touch a solid wall. Only their
      // outward face is visible at game scale; keep free-standing rails as solids.
      if (depth<=.075 && out<.2) {
        const off=out+depth/2, x=mid+u*cs+off*sn, cz=z-u*sn+off*cs;
        const dx=w*cs/2,dz=-w*sn/2,b=y-h/2,t=y+h/2;
        batch.face(col,[[x-dx,b,cz-dz],[x+dx,b,cz+dz],[x+dx,t,cz+dz],[x-dx,t,cz-dz]]);
        return;
      }
      box(col,w,h,depth,mid+u*cs+out*sn,y,z-u*sn+out*cs,a,batch);
    }
    for(let floor=0;floor<heights[i];floor++){
      const y=base+floor*pitch;
      // Frame with one deep reveal, one narrow opening casement, and thick
      // ivory mullion. The colour split survives sub-pixel window widths.
      const litIndex=(floor*7+i*11+(recipe.seed||0))%9;
      const roomLight=litIndex===2?amber:litIndex===5?moon:dark;
      panel(C.ink,fw*.79,.92,.07,0,y+.68,.04);
      panel(C.glass,fw*.45,.75,.035,-fw*.10,y+.68,.091,false,roomLight);
      panel(C.dim,fw*.17,.75,.035,fw*.24,y+.68,.091);
      panel(C.linen,.063,.81,.05,fw*.133,y+.68,.122);
      // Groups of two terraces have privacy fins on their outside ends.
      // Solid side cheeks and a narrow rail read as a balcony, not a stripe.
      level(ring(.58,.015),y-.04,y+.10,C.porcelain,C.tide,C.sand);
      panel(i<3?C.tide:C.mist,fw*.66,.255,.08,-fw*.11,y+.245,.52);
      panel(C.porcelain,fw*.70,.045,.10,-fw*.11,y+.389,.52);
      if(i%2===0||i===7)panel(C.shell,.115,.93,.48,(i===7?1:-1)*fw*.438,y+.56,.29);
      panel(C.porcelain,.085,.26,.085,fw*.30,y+.246,.51);
      panel(C.ink,fw*.25,.044,.055,fw*.23,y+.389,.51);
      // Rear rooms: a quieter service elevation with paired recessed sashes.
      panel(C.ink,rw*.63,.70,.055,0,y+.65,.036,true);
      panel(C.glass,rw*.46,.52,.045,0,y+.65,.082,true,litIndex===7?amber:dark);
      panel(C.porcelain,.067,.57,.045,.04,y+.65,.113,true);
      panel(C.sand,rw*.72,.069,.19,0,y+.252,.11,true);
      if((i===2||i===6)&&floor===1){
        panel(C.peach,.30,.29,.055,-fw*.20,y+.25,.575);
        panel(C.shell,.067,.28,.060,-fw*.23,y+.25,.578);
      }
    }
    level(ring(.64,-.09),topY-.055,topY+.14,C.porcelain,C.roof,C.sand);
    level(ring(.55,-.045),topY+.14,topY+.21,C.tide,C.mist);
    // Low lounge glass wraps all the way into the concave court.
    panel(C.ink,fw*.88,1.25,.06,0,.83,.04);
    panel(C.glass,fw*.73,1.03,.055,0,.83,.095,false,i===4?amber:dark);
    panel(C.brass,.055,1.13,.04,fw*.086,.83,.14);
    panel(C.sand,fw*.82,.08,.16,0,.26,.09);
    if(i%2===0)panel(C.peach,.13,1.38,.15,-fw*.46,.73,.09);

    for(const [side,x] of [[-1,x0],[1,x1]]){
      const other=heights[i+side]||0;
      if(other>=heights[i])continue;
      const z=(front(x)+back(x))/2;
      for(let floor=other;floor<heights[i];floor++){
        const y=base+floor*pitch+.65;
        for(const dz of [-.59,.59]){
          box(C.ink,.055,.71,.81,x+side*.032,y,z+dz);
          box(C.glass,.031,.56,.65,x+side*.079,y,z+dz,0,floor%4===2?moon:dark);
          box(C.porcelain,.044,.57,.065,x+side*.102,y,z+dz);
          box(C.tide,.16,.075,.93,x+side*.078,y-.397,z+dz);
        }
      }
    }
  }

  // A fluted copper elevator marker breaks the sweep: the head is a 1930s
  // scallop fountain emblem, not another rectangular roof mechanical box.
  const lift=-1.30, crownY=base+pitch*6;
  box(C.lagoon,1.18,crownY+1.10,.65,lift,(crownY+1.10)/2,.30);
  box(C.sand,1.34,.16,.82,lift,crownY+1.13,.30);
  for(const [j,off] of [-.37,0,.37].entries()){
    const end=crownY+(j===1?1.86:1.52);
    box(j===1?C.brass:C.peach,j===1?.19:.13,end-1.9,.23,lift+off,(end+1.9)/2,.67);
  }
  box(C.ink,1.36,1.09,.15,lift,crownY+.42,.70);
  badge(lift,crownY+.03,.793,.57,C.lagoon,C.brass);
  box(C.mist,.85,.059,.04,lift,crownY-.02,.807,0,lamps);

  // A shallow asymmetrical folded canopy sweeps out from beneath the hotel.
  // Its rose underside faces the pavement, where it is visible from the street.
  const canopy=[[-2.7,.45],[2.55,.42],[2.72,1.35],[2.22,2.54],[-1.12,3.19],[-2.52,2.55]];
  level(canopy,1.64,1.80,C.tide,C.porcelain,C.peach);
  for(const x of [-1.57,1.65]){
    box(C.brass,.13,1.61,.13,x,.815,1.94);
    box(C.shell,.29,.50,.31,x,.25,1.94);
    box(C.lagoon,.31,.075,.33,x,.50,1.94);
  }
  box(C.ink,3.76,.74,.19,.38,2.20,.96);
  box(C.brass,3.93,.082,.22,.38,2.61,.97);
  sign("FONTAINE",3.53,.58,.38,2.20,1.091,C.ink,C.porcelain);
  box(C.tide,2.10,.17,.19,.54,1.85,1.02);
  // Ribbed entry mat points to the sheltered doors without a raised obstacle.
  box(C.stone,2.23,.032,1.73,.1,.026,2.82);
  for(const x of [-.86,-.57,.71,.98])box(C.brass,.043,.009,1.61,x,.046,2.82);

  // The spring occupies the left forecourt. A stepped scallop head pours
  // three narrow water sheets into a genuinely oval travertine bowl.
  const px=-4.58,pz=3.34;
  function oval(cx,cz,rx,rz,n=14) {
    return Array.from({length:n},(_,i)=>{const a=2*Math.PI*i/n;return[cx+rx*Math.cos(a),cz+rz*Math.sin(a)];});
  }
  level(oval(px,pz,2.35,1.24),.016,.105,C.stone,C.porcelain);
  level(oval(px,pz,2.17,1.05),.105,.135,C.tide,C.water);
  for(const [dx,dz,l] of [[.4,.28,.84],[-.62,.22,.56],[.8,-.22,.30]])
    box(C.foam,l,.012,.047,px+dx,.143,pz+dz);
  box(C.lagoon,.87,.52,.47,px-.13,.37,pz-.35);
  box(C.brass,1.16,.095,.50,px-.13,.673,pz-.31);
  for(const [i,dx] of [-.31,0,.31].entries()){
    const h=i===1?.56:.29;
    box(C.peach,.23,h,.25,px-.13+dx,.66+h/2,pz-.39);
    box(C.mist,.14,.39,.039,px-.13+dx,.45,pz-.043,0,lamps);
  }
  // Resort humor kept local to the pool machinery, never competing with
  // the main sign: the "natural" spring has an admissions booth and hours.
  box(C.peach,1.28,.81,.57,px-1.58,.45,pz-.72);
  box(C.porcelain,1.48,.11,.79,px-1.58,.92,pz-.72);
  sign("SPRING HOURS",1.20,.24,px-1.58,.66,pz-.408,C.lagoon,C.porcelain);
  sign("BY APPT",.82,.21,px-1.57,.36,pz-.405,C.lagoon,C.porcelain);

  // A raised sun lounge on the opposite roof makes the stepped end legible
  // from the rear as well. The three tilted louvers are opaque cut-outs.
  const roofY=base+3*pitch+.24, sunX=4.90;
  for(const off of [-.42,.42])for(const z of [-.84,.79])
    box(C.bronze,.085,.88,.085,sunX+off,roofY+.44,z);
  for(const z of [-.89,-.32,.25,.81])
    box(C.peach,1.13,.085,.29,sunX,roofY+.89,z);
  sign("TIDE CLUB",1.37,.265,sunX,roofY+.63,.88,C.ink,C.porcelain);

  // A single low fan palm, not a duplicated suburban landscape kit.
  function fanPalm(x,z) {
    level(oval(x,z,.49,.43,8),.02,.26,C.stone,C.shell);
    level(oval(x,z,.38,.33,8),.26,.30,C.stone);
    for(let j=0;j<5;j++){
      const y=.30+j*.44;
      level(oval(x-.04*j,z,.10-.006*j,.10-.006*j,7),y,y+.46,j%2?C.bronze:C.stone);
    }
    for(let j=0;j<9;j++){
      const a=j*2.40, reach=.75+(j%3)*.16, bx=x-.19,by=2.48;
      const dx=Math.cos(a),dz=Math.sin(a),l=[bx+dx*.52+dz*.15,by+.39,z+dz*.52-dx*.15],
        r=[bx+dx*.52-dz*.15,by+.39,z+dz*.52+dx*.15], tip=[bx+dx*reach,by-.12,z+dz*reach];
      const stem=[bx,by,z],mid=[bx+dx*.57,by+.47,z+dz*.57];
      // Double-sided thin folded leaves without a transparent material.
      for(const f of [[stem,l,mid],[stem,mid,r],[l,tip,mid],[mid,tip,r]]) {
        q(j%2?C.leaf:C.tip,f);q(C.leaf,[...f].reverse());
      }
    }
  }
  fanPalm(5.53,3.24);
  dark.finish(); amber.finish(); moon.finish(); lamps.finish();
  return root;
}
