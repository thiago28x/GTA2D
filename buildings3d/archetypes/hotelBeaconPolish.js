import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createGlowMaterial } from "../props.js";
import { createSignPanel } from "../world-sign.js";

// Built as a little coastal signal station that gradually became a hotel.
// The brightest room on the strip sells sleep masks in the lobby.
export function buildBeaconPolish(recipe, textures) {
  const root = new THREE.Group();
  const { width: w = 5.8, depth: d = 4.2 } = recipe.hotel || {};
  root.userData.supportSize = [w, d];
  const seed = recipe.seed ?? 703;
  const pink = recipe.palette?.wall || "#e9b4b7";
  const color = createPixelMaterial;
  const plum = color("#84455a"), coral = color("#c67279"), milk = color("#ffe3b8");
  const teal = color("#426568"), ink = color("#263e4a"), copper = color("#c98c63");
  const pale = color("#f2ccb0"), roof = color("#8c7f83");
  const lamp = createGlowMaterial("#ffce83", { emissive: "#ffb454", intensity: 1.35 });
  const trimLight = createGlowMaterial("#f1d6a0", { emissive: "#ffd59c", intensity: 1.05 });
  const stuccoTexture = createConcreteTexture(pink, seed + 3);
  const pavementTexture = createConcreteTexture("#bca8a4", seed + 4);
  textures.push(stuccoTexture, pavementTexture);
  const stucco = color(stuccoTexture), terrazzo = color(pavementTexture);

  function box(name, x,y,z, width,height,depth, mat, rotY = 0) {
    const m = createWorldBox(width,height,depth,mat);
    m.position.set(x,y,z); m.rotation.y=rotY; m.name=name; root.add(m);
    return m;
  }
  function drum(name,x,y,z,rt,rb,height,mat,n=8,axis=0) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, height, n), mat);
    m.name=name; m.position.set(x,y,z); m.rotation.y=axis;
    m.castShadow=m.receiveShadow=true; root.add(m); return m;
  }
  function sign(copy,w,h,x,y,z,bg,fg,rot=0) {
    const board=createSignPanel(copy,w,h,{bgColor:bg,textColor:fg,depth:.047});
    board.name=copy; board.position.set(x,y,z); board.rotation.y=rot; root.add(board);
  }

  // Window relief is built directly in a few opaque material batches: actual
  // coloured jambs, inset panes, contrasting center stile and projecting sill.
  // There is no facade atlas to blur at a shallow side angle.
  const plain = new THREE.MeshLambertMaterial({ color:0xffffff, vertexColors:true });
  const lit = new THREE.MeshLambertMaterial({ color:0xffffff, vertexColors:true,
    emissive:0xffbd77, emissiveIntensity:0 });
  lit.userData.nightWindowGlow = true;
  const bins=new Map(), tmp=new THREE.Color(), colors=new Map();
  function quad(mat,paint,a,b,c,d) {
    if(!bins.has(mat)) bins.set(mat,{pos:[],col:[],ix:[]});
    const bin=bins.get(mat), i=bin.pos.length/3;
    if(!colors.has(paint)) colors.set(paint,tmp.set(paint).toArray());
    const rgb=colors.get(paint);
    for(const p of [a,b,c,d]) { bin.pos.push(...p); bin.col.push(...rgb); }
    bin.ix.push(i,i+1,i+2,i,i+2,i+3);
  }
  function face(x,y,z,angle) {
    const c=Math.cos(angle), s=Math.sin(angle);
    return (u,v,t)=>[x+u*c+t*s,y+v,z-u*s+t*c];
  }
  function rect(P,l,b,r,t,depth,paint,mat=plain) {
    quad(mat,paint,P(l,b,depth),P(r,b,depth),P(r,t,depth),P(l,t,depth));
  }
  function casement(x,y,z,width,height,angle,lights=false) {
    const P=face(x,y,z,angle), l=-width/2, r=width/2, b=-height/2, t=height/2;
    const lip=.065, reveal=.058, off=.086;
    rect(P,l,b,r,t,.016,"#314954");
    const innerL=l+lip, innerR=r-lip, innerB=b+lip, innerT=t-lip;
    for(const [x1,x2,paint] of [[innerL,-.026,"#75939e"],[.026,innerR,"#526e83"]])
      rect(P,x1,innerB,x2,innerT,.025,paint,lights?lit:plain);
    rect(P,-.025,innerB,.025,innerT,.038,"#e8d8be");
    // Splayed reveal casts its own side shades and protects each opening.
    quad(plain,"#edc3a8",P(l,b,off),P(innerL,innerB,reveal),P(innerL,innerT,reveal),P(l,t,off));
    quad(plain,"#a56971",P(innerR,innerB,reveal),P(r,b,off),P(r,t,off),P(innerR,innerT,reveal));
    quad(plain,"#985b6c",P(l,t,off),P(innerL,innerT,reveal),P(innerR,innerT,reveal),P(r,t,off));
    rect(P,l-.045,b-.05,r+.045,b+.022,.125,"#f0d4ae");
    quad(plain,"#dfbc9c",P(l-.045,b+.022,.125),P(r+.045,b+.022,.125),P(r+.045,b+.022,.014),P(l-.045,b+.022,.014));
  }

  // Keep the old support rectangle and the ground-pad convention, including
  // the street-side sidewalk bounds used by placed hotel instances.
  const pad=createGroundPad(w+5.5,.12,d+4.65,terrazzo);
  pad.position.set(0,-.06,1.53); root.add(pad);
  const walk=createGroundPad(w+5.5,.16,1.1,pale);
  walk.position.set(0,-.02,d/2+2.2); root.add(walk);

  const front=d/2, rear=-d/2;
  // A low pink podium ties two genuinely different-height guest wings together.
  box("Oxblood tile base",0,.105,0,w,.21,d,plum);
  box("Coral check-in hall",0,.84,0,w,1.43,d,coral);
  box("Continuous pale podium band",0,1.60,0,w+.12,.145,d+.14,milk);
  const westX=-.99, westZ=-.26, westW=3.60, westD=3.52, westH=3.28;
  const westFront=westZ+westD/2, westBack=westZ-westD/2, westLeft=westX-westW/2;
  box("Blush guest wing",westX,1.67+westH/2,westZ,westW,westH,westD,stucco);
  box("West wing cornice shadow",westX,4.96,westZ,westW+.15,.12,westD+.16,plum);
  box("West wing limestone lip",westX,5.08,westZ,westW+.26,.12,westD+.25,milk);
  box("West weathered flat roof",westX,5.155,westZ,westW-.15,.044,westD-.15,roof);
  const eastX=1.80, eastZ=-.66, eastW=2.05, eastD=2.75, eastFront=eastZ+eastD/2;
  box("Setback apricot guest wing",eastX,3.67,eastZ,eastW,4.00,eastD,pale);
  box("East guest coping",eastX,5.72,eastZ,eastW+.16,.14,eastD+.16,milk);
  box("East guest roof",eastX,5.81,eastZ,eastW-.13,.04,eastD-.13,roof);
  for(const [i,y] of [2.23,3.32,4.41].entries()) {
    for(const [j,x] of [-2.10,-.96,.17].entries()) {
      casement(x,y,westFront,.84,.72,0,(i+j)%4===2);
      casement(x,y,westBack,.75,.68,Math.PI,(i+j)%3===1);
    }
    for(const z of [-1.20,.45]) casement(westLeft,y,z,.90,.72,-Math.PI/2,i===1);
    for(const [j,z] of [-1.34,-.13].entries()) casement(eastX+eastW/2,y,z,.83,.72,Math.PI/2,(i+j)%3===2);
    for(const x of [1.35,2.31]) casement(x,y,eastZ-eastD/2,.65,.73,Math.PI,i===0);
    // One shared long eyebrow per bank; thin wrap turns its corner visibly.
    box("Guest wing horizontal brow",westX,y+.445,westFront+.094,westW-.09,.081,.232,milk);
    box("Turned eyebrow return",westLeft-.055,y+.445,westFront-.20,.18,.081,.57,milk);
  }
  // The suspended end of the left gallery catches the sun; no forest of rail posts.
  box("Guest loggia base",westX,1.76,westFront+.30,3.45,.16,.76,milk);
  box("Rose gallery parapet",westX,1.94,westFront+.63,3.45,.29,.14,plum);
  box("Gallery handrail",westX,2.11,westFront+.63,3.51,.06,.17,pale);
  for(const sx of [-1,1]) box("Parapet return",westX+sx*1.65,1.94,westFront+.31,.14,.29,.55,plum);

  // Stepped rooftop pergola: three champagne blades diminish toward the street.
  for(let k=0;k<3;k++) {
    const h=.62-.12*k, z=-1.62+.30*k;
    box("Sun deck screen",westX-.40,5.16+h/2,z,1.54-.14*k,h,.112,k===0?coral:pale);
  }

  // A clipped octagonal stair pier anchors the corner. Its lantern is large
  // enough to identify from the driving camera, not just in a zoomed preview.
  const tx=1.72, tz=1.13, phase=Math.PI/8;
  drum("Beacon stair turret",tx,3.00,tz,1.025,1.025,5.98,stucco,8,phase);
  drum("Turret tile skirting",tx,.38,tz,1.04,1.04,.69,plum,8,phase);
  for(const [i,y] of [2.28,3.54,4.83].entries()) {
    for(const theta of [0,Math.PI/4,Math.PI/2]) {
      casement(tx+Math.sin(theta)*.952,y,tz+Math.cos(theta)*.952,.50,.64,theta,i===1&&theta!==0);
    }
    drum("Turret string course",tx,y+.48,tz,1.055,1.055,.078,milk,8,phase);
  }
  drum("Signal gallery corbel",tx,5.95,tz,1.12,1.03,.18,plum,8,phase);
  drum("Signal gallery deck",tx,6.10,tz,1.17,1.17,.12,milk,8,phase);
  drum("Lantern base",tx,6.24,tz,.79,.94,.19,teal,8,phase);
  drum("Lantern warm lens",tx,6.61,tz,.68,.74,.61,lamp,8,phase);
  // Broad alternating bronze sections remain readable in front and side profile.
  for(let j=0;j<8;j++){
    const angle=j*Math.PI/4+phase;
    box("Bronze lantern upright",tx+Math.sin(angle)*.69,6.62,tz+Math.cos(angle)*.69,.072,.70,.083,teal,angle);
  }
  drum("Lantern hat brim",tx,6.99,tz,.95,.95,.15,teal,8,phase);
  drum("Copper lantern roof",tx,7.25,tz,.31,.91,.41,copper,8,phase);
  drum("Lantern tip",tx,7.55,tz,.066,.20,.20,plum,8,phase);

  // Door is recessed under a faceted proscenium; lettering sits above the
  // awning rather than fighting its front lip. The classic sunburst is inlaid.
  const doorX=-.65;
  box("Recessed door jamb",doorX,.74,front+.026,1.16,1.30,.10,ink);
  for(const dx of [-.257,.257]) {
    box("Bottle-glass lobby door",doorX+dx,.73,front+.090,.46,1.14,.05,teal);
    box("Brushed-brass door pull",doorX+dx*.32,.66,front+.13,.040,.19,.052,copper);
  }
  box("Lobby transom",doorX,1.34,front+.11,1.06,.09,.06,trimLight);
  casement(-2.14,.94,front,.94,.65,0,true);
  const awnX=-.97, awnZ=front+.29;
  box("Ticket counter marquee",awnX,1.52,awnZ,3.05,.19,.84,plum);
  box("Marquee brass lower reveal",awnX,1.415,awnZ,3.09,.056,.88,copper);
  box("Cream marquee top",awnX,1.64,awnZ,3.10,.075,.86,milk);
  sign("BEACON",2.71,.43,awnX,1.92,front+.335,"#334756","#ffe2b5");
  sign("SLEEP MASKS AT DESK",1.86,.18,awnX,1.53,awnZ+.456,"#754453","#fff0bf");
  for(const x of [-2.36,.42]) {
    box("Marquee lamp",x,1.49,awnZ+.464,.13,.095,.055,trimLight);
  }
  box("Porch approach",doorX,.028,front+.95,1.58,.046,1.68,pale);
  for(const x of [-1.31,.01]) box("Brass approach inlay",x,.054,front+.99,.048,.012,1.59,copper);
  // On the service side, the quieter lounge doubles down on the billboard promise.
  sign("LIGHT SLEEPERS",1.50,.31,2.925,1.24,-.73,"#6e394a","#ffe8b8",Math.PI/2);
  box("Rear service door",-1.64,.70,rear-.045,.70,1.28,.063,teal);
  box("Laundry transom",-1.64,1.21,rear-.090,.54,.12,.043,milk);
  casement(.05,.88,rear,1.09,.62,Math.PI,false);
  box("Guest wing side service grille",westLeft-.09,.76,-.83,.06,.64,.80,teal,-.001);
  for(const y of [.59,.76,.93]) box("Return air blade",westLeft-.125,y,-.83,.045,.055,.66,copper);

  // Offset seating court: coral terrazzo seat, two-tone parasol and a little
  // enamel ashtray. Deliberately no symmetric stock palms obscuring the entry.
  box("Built-in courtyard bench",-3.56,.24,1.36,.61,.42,1.89,plum);
  box("Bench stone top",-3.56,.49,1.36,.67,.105,1.99,pale);
  box("Bench backrest",-3.82,.69,1.36,.12,.47,1.91,coral);
  const ux=-3.61, uz=1.55, uy=2.02, n=8, rr=.95;
  drum("Cafe parasol standard",ux,uy/2,uz,.040,.054,uy,teal,8);
  for(let j=0;j<n;j++){
    const a=j*2*Math.PI/n, b=(j+1)*2*Math.PI/n;
    const head=[ux,uy+.31,uz], e1=[ux+rr*Math.sin(a),uy,uz+rr*Math.cos(a)], e2=[ux+rr*Math.sin(b),uy,uz+rr*Math.cos(b)];
    // Triangle as an indexed face; skirt beneath gives the parasol a visible hem.
    const binMat=j%2?"#f7deb6":"#c67a78";
    const mid=[(e1[0]+e2[0])/2,uy+.004,(e1[2]+e2[2])/2];
    quad(plain,binMat,head,e1,mid,e2);
    quad(plain,binMat,[e1[0],uy-.09,e1[2]],[e2[0],uy-.09,e2[2]],e2,e1);
  }
  drum("Bench ashtray",ux+.55,.34,uz-.78,.13,.105,.62,teal,8);

  for(const [mat,bin] of bins){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(bin.pos,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(bin.col,3));
    // Preserve the normal city batcher vertex format even for untextured glass.
    const uv = new Float32Array(bin.pos.length / 3 * 2);
    for (let i=0; i<uv.length; i+=8) uv.set([0,0,1,0,1,1,0,1],i);
    geo.setAttribute("uv",new THREE.BufferAttribute(uv,2));
    geo.setIndex(bin.ix); geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,mat);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.name=mat===lit?"Lit guest room panes":"Beacon casements and enamel inlay";
    root.add(mesh);
  }
  return root;
}
