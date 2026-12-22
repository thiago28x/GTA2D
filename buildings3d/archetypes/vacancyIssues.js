import * as THREE from "three";
import { VACANCY_ISSUES } from "../../shared/vacancy-issues.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignLettering, createSignPanel, signInk } from "../world-sign.js";
import { createBulbMaterial } from "../props.js";
import { signTrianglePositions } from "../sign-glyphs.js";

const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
const statusBackground = "#392a43";
const statusLabels = ["VACANCY", "ISSUES"];
const statusInks = ["#afffdf", "#ff9ec2"];
const statusWidth = 2.89, statusHeight = .78, letteringDepth = .047;

const MOTEL_COLORS = {
  classic: {
    teal: "#4c9492", mint: "#a9e0cd", cream: "#fff0ce", coral: "#e9917e", steel: "#b9b8b1",
    exterior: "#f1cbb0", pavement: "#686877", deck: "#cf9a86", roof: "#a58a80",
  },
  sunfaded: {
    teal: "#397b77", mint: "#a9d4b8", cream: "#f8e3b6", coral: "#cc7566", steel: "#aaa7a2",
    exterior: "#ebc699", pavement: "#74707a", deck: "#c19d95", roof: "#8a807b",
  },
};

function motelStatus(back, startedAt, stagger) {
  const first = createSignLettering(statusLabels[0], statusWidth, statusHeight, {
    color: signInk(statusBackground, statusInks[0]), depth: letteringDepth,
  });
  const texts = statusLabels.map(text => signTrianglePositions(text, statusWidth, statusHeight, letteringDepth).verts);
  const ranges = texts.map((verts, i) => [i ? texts[0].length / 3 : 0, verts.length / 3]);
  first.geometry.setAttribute("position", new THREE.Float32BufferAttribute([...texts[0], ...texts[1]], 3));
  const colors = statusInks.map(color => new THREE.Color(signInk(statusBackground, color)));
  const resting = back ? 1 : 0;
  let displayed = resting;
  first.name = back ? "Motel rear status lettering" : "Motel street status lettering";
  // Swap the draw range of one persistent sign mesh: no texture/geometry
  // rebuild or per-instance timer, and still one draw call per visible face.
  first.renderOrder = 1;
  first.geometry.setDrawRange(...ranges[displayed]);
  first.material.color.copy(colors[displayed]);
  first.onBeforeRender = function () {
    const tick = reducedMotion?.matches ? 0 : Math.floor((performance.now() - startedAt + stagger) / 2500) & 1;
    const next = resting ^ tick;
    if (next === displayed) return;
    displayed = next;
    this.geometry.setDrawRange(...ranges[next]);
    this.material.color.copy(colors[next]);
  };
  return first;
}

export function buildVacancyIssues(recipe, textures) {
  const {lotW,lotD,lobby,wings,pool,pylon}=VACANCY_ISSUES;
  const root=new THREE.Group();
  // The solid wings sit on the perimeter; don't let a whole-lot foundation
  // become an obstacle across the forecourt or disconnect the courtyard.
  root.userData.supportSize=[18.9,15.2,0,-2.2];
  const c=createPixelMaterial;
  const colors=recipe.motelColorway === "sunfaded" ? MOTEL_COLORS.sunfaded : MOTEL_COLORS.classic;
  const dark=c("#29364a"), tar=c("#606573"), teal=c(colors.teal), mint=c(colors.mint);
  const cream=c(colors.cream), coral=c(colors.coral), plum=c("#875664"), steel=c(colors.steel);
  const glass=c("#4e7589"), curtain=c("#c7957e"), tile=c("#407d88"), palm=c("#48765a");
  const amber = createBulbMaterial("#ffd093");
  const water=new THREE.MeshBasicMaterial({color:"#4499b6"});
  const aqua=new THREE.MeshBasicMaterial({color:"#b7f5dd",toneMapped:false});
  const pink=new THREE.MeshBasicMaterial({color:"#ff94bd",toneMapped:false});
  const yellow=new THREE.MeshBasicMaterial({color:"#ffcc80",toneMapped:false});
  function concrete(tint,salt) {
    const tex=createConcreteTexture(tint,(recipe.seed||7178)+salt);
    textures.push(tex);
    return c(tex);
  }
  const exterior=concrete(colors.exterior,1), pav=concrete(colors.pavement,2);
  const deck=concrete(colors.deck,3), roof=concrete(colors.roof,4);
  function box(w,h,d,x,y,z,mat,name,parent=root) {
    const o=createWorldBox(w,h,d,mat);
    o.position.set(x,y,z);
    o.name=name||"";
    parent.add(o);
    return o;
  }
  function sign(text,w,h,x,y,z,bg,ink,parent=root,turn=0) {
    const board=createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.08});
    board.position.set(x,y,z);
    board.rotation.y=turn;
    board.name=text;
    parent.add(board);
  }
  function rod(from,to,r,mat,name,parent=root) {
    const a=new THREE.Vector3(...from), b=new THREE.Vector3(...to), v=b.clone().sub(a);
    const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,v.length(),6),mat);
    o.position.copy(a.addScaledVector(v,.5));
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());
    o.name=name;
    parent.add(o);
  }

  // Extruded thin planes read as real motel roof construction. The end
  // elevations have a deep eave and the rise stops well within the lot.
  function canopySlab(w, d, x, z, low, high, left, right, name, parent = root) {
    const mid = -.10 * w;
    const span = (lo, hi, y0, y1, mat, label) => {
      const grade = (y1-y0)/(hi-lo);
      const roofPanel = box(Math.hypot(hi-lo,y1-y0), .132, d, x+(lo+hi)/2, (y0+y1)/2, z, mat, label, parent);
      roofPanel.rotation.z = Math.atan(grade);
    };
    span(-w/2, mid, high, low, left, name);
    span(mid, w/2, low, high-.16, right, name);
  }

  const base=createGroundPad(lotW,.04,lotD,pav,3.2);
  base.position.y=-.009;
  base.userData.keepPad=true;
  root.add(base);
  box(16.25,.052,10.3,0,.029,.46,deck,"Walkable central court deck");
  box(15.4,.045,1.42,0,.029,6.79,deck,"Flush roadside walk");
  box(2.2,.049,5.3,0,.029,10.05,deck,"Clear arrival path");
  // Smooth inlaid chevrons lead from the parking apron to the courtyard.
  for (const z of [6.43,7.14,7.85]) for (const side of [-1,1]) {
    const inset = box(.11,.008,.83,side*.28,.061,z,side < 0 ? cream : mint,"Terrazzo arrival marker");
    inset.rotation.y = side*.72;
    inset.castShadow = false;
  }
  for (const side of [-1,1]) {
    for (const x of [1.4,4.18,6.96,9.74])
      box(.063,.019,4.9,side*x,.026,10.3,cream,"Stall stripe");
    for (const x of [2.8,5.58,8.36])
      box(2.66,.019,.075,side*x,.028,7.89,cream,"Stall head");
  }

  // Two separate, genuinely diagonal one-story guest wings. Each row of
  // doors faces the inside of the V and clear courtyard rather than street.
  for (const wing of wings) {
    const side=Math.sign(wing.x), inward=-side;
    const g=new THREE.Group();
    g.position.set(wing.x,0,wing.z);
    g.rotation.y=wing.heading;
    root.add(g);
    const B=(w,h,d,x,y,z,mat,name)=>box(w,h,d,x,y,z,mat,name,g);
    const x=inward*wing.w/2;
    B(wing.w,2.67,wing.d,0,1.335,0,exterior,"Angled guest wing");
    B(wing.w+.21,.18,wing.d+.21,0,2.69,0,teal,"Continuous teal eave");
    B(wing.w+.27,.055,wing.d+.27,0,2.79,0,cream,"Ceramic roof rim");
    B(.14,.25,wing.d-.20,x+inward*.025,2.10,0,plum,"Glazed tile gallery frieze");
    B(wing.w-.22,.043,wing.d-.22,0,2.83,0,roof,"Flat weathered roof");
    B(.94,.11,wing.d-.3,x+inward*.37,.058,0,deck,"Room threshold strip");
    B(1.30,.145,wing.d-.22,x+inward*.49,2.48,0,teal,"Deep guest gallery awning");
    B(.135,.19,wing.d-.24,x+inward*1.07,2.455,0,cream,"Striped gallery valance");
    B(.035,.046,wing.d-.31,x+inward*1.145,2.45,0,aqua,"Gallery neon rail");
    for (const [i,z] of [-4.32,-1.47,1.38,4.23].entries()) {
      B(.08,1.82,.76,x,1.02,z-.53,dark,"Door casing");
      B(.065,1.62,.63,x+inward*.045,.98,z-.53,i%2?mint:coral,"Numbered room door");
      B(.048,.028,.049,x+inward*.091,.95,z-.75,steel,"Door knob");
      B(.035,.155,.23,x+inward*.049,1.83,z-.54,cream,"Room number plaque");
      B(.090,1.26,1.43,x,1.39,z+.64,dark,"Picture window shadow box");
      B(.049,1.13,1.34,x+inward*.045,1.39,z+.64,cream,"Picture window casing");
      B(.032,1.0,1.18,x+inward*.079,1.39,z+.64,glass,"Picture window");
      B(.031,.96,.39,x+inward*.101,1.39,z+.28,curtain,"Curtain silhouette");
      B(.037,1.01,.038,x+inward*.115,1.39,z+.66,cream,"Sash");
      B(.23,.22,1.25,x+inward*.115,.67,z+.64,steel,"Window air conditioner");
      B(.028,.096,.78,x+inward*.243,.67,z+.64,dark,"Single dark AC grille");
      B(.059,.09,.185,x+inward*.044,2.18,z-.52,amber,"Porch light above room door");
    }
    B(2.62,.38,.095,0,2.21,wing.d/2,coral,"Motor lodge end stripe");
    // Inset address board framed by two wide cream ceramic pilasters.
    for (const side of [-1,1]) B(.20,2.20,.11,side*1.37,1.11,wing.d/2,cream,"Wing end tile pier");
    B(2.53,.10,.094,0,1.76,wing.d/2,teal,"Motor lodge lower pinstripe");
    sign(side<0?"ROOMS 01-04":"ROOMS 05-08",2.81,.49,0,1.58,wing.d/2+.061,"#29364a","#ffdfad",g);
  }

  box(lobby.w,2.95,lobby.d,lobby.x,1.475,lobby.z,exterior,"Shared registration lobby");
  box(lobby.w+.26,.24,lobby.d+.22,0,2.96,lobby.z,teal,"Butterfly roof spring line");
  canopySlab(lobby.w+.74,lobby.d+.50,0,lobby.z,3.104,3.86,cream,teal,"Lobby butterfly roof");
  const lfront=lobby.z+lobby.d/2;
  box(3.1,2.24,.132,0,1.124,lfront+.052,dark,"Deep registration portal");
  for (const side of [-1,1]) {
    box(.26,2.29,.26,side*1.4,1.16,lfront+.122,plum,"Glazed lobby portal side");
    box(1.20,.63,.078,side*2.13,1.55,lfront+.065,dark,"Office picture window casing");
    box(1.07,.51,.04,side*2.13,1.57,lfront+.122,glass,"Office picture window");
    box(1.22,.074,.13,side*2.13,1.20,lfront+.134,cream,"Office terrazzo sill");
  }
  box(2.3,1.85,.07,0,1.036,lfront+.124,glass,"Lobby entrance");
  box(.067,1.82,.084,0,1.035,lfront+.174,cream,"Lobby center stile");
  box(3.86,.175,1.06,0,2.31,lfront+.37,cream,"Terrazzo reception canopy");
  box(3.78,.058,.052,0,2.28,lfront+.916,aqua,"Reception canopy glow");
  sign("MOTOR COURT OFFICE",3.74,.41,0,2.65,lfront+.151,"#29364a","#ffd9a5");
  sign("NO REFUNDS",1.14,.25,2.13,1.01,lfront+.084,"#654251","#ffdfac");
  sign("ICE MACHINE",1.23,.24,-2.13,1.01,lfront+.084,"#29364a","#b7f5dd");
  sign("OUT OF ORDER",1.23,.22,-2.13,.70,lfront+.084,"#654251","#ffdfac");
  box(2.82,.033,.73,0,.047,lfront+.37,deck,"Lobby threshold");

  // Real non-rectangular pool: one lobe is bigger, and the far inside
  // curve pinches in. A bowl-shaped coped edge surrounds the lower water.
  function poolShape() {
    const s=new THREE.Shape();
    s.moveTo(-3.37,-.37);
    s.bezierCurveTo(-3.37,-1.73,-1.84,-2.08,-.70,-1.5);
    s.bezierCurveTo(.04,-1.07,.27,-.91,1.11,-1.30);
    s.bezierCurveTo(2.43,-1.96,3.24,-.91,3.12,.22);
    s.bezierCurveTo(3.01,1.36,1.74,1.99,.52,1.81);
    s.bezierCurveTo(-.52,1.68,-.41,.93,-1.1,1.04);
    s.bezierCurveTo(-2.71,1.43,-3.33,.75,-3.37,-.37);
    return s;
  }
  function poolMesh(geometry,mat,y,name,scale=1) {
    geometry.rotateX(-Math.PI/2);
    const mesh=new THREE.Mesh(geometry,mat);
    mesh.position.set(pool.x,y,pool.z);
    mesh.scale.set(scale,1,scale);
    mesh.receiveShadow=true;
    mesh.name=name;
    root.add(mesh);
  }
  const outline=poolShape(), waterShape=poolShape();
  const opening=poolShape().getPoints(5).map(p=>p.multiplyScalar(.88)).reverse();
  outline.holes.push(new THREE.Path(opening));
  poolMesh(new THREE.ExtrudeGeometry(outline,{depth:.24,bevelEnabled:false,curveSegments:5}),tile,.033,"Raised kidney basin");
  poolMesh(new THREE.ShapeGeometry(outline,5),cream,.282,"Cream kidney coping");
  poolMesh(new THREE.ShapeGeometry(waterShape,5),water,.204,"Quiet pool water",.90);
  for (const [i,[x,z,w]] of [[-1.95,.32,.72],[-1.17,-.2,.31],[-.3,-.48,.53],[1.0,.63,.70],[1.67,.13,.6],[1.43,-.43,.29]].entries())
    box(w,.004,.028,pool.x+x,.210,pool.z+z,i%2?mint:aqua,"Water glint");
  for (const x of [-.24,.24]) {
    rod([x,.05,pool.z+1.94],[x,.56,pool.z+1.92],.028,steel,"Pool ladder rail");
    rod([x,.56,pool.z+1.92],[x,.55,pool.z+1.52],.028,steel,"Pool ladder return");
    rod([x,.55,pool.z+1.52],[x,.29,pool.z+1.45],.028,steel,"Pool ladder end");
  }
  for (const y of [.34,.44]) rod([-.24,y,pool.z+1.52],[.24,y,pool.z+1.52],.022,steel,"Pool ladder rung");

  // The front and rear take turns disagreeing, but reduced-motion players
  // keep the original front/back joke without the timed sign change.
  root.userData.previewMotion = true;
  root.userData.previewMotionInterval = 200;
  const startedAt = performance.now();
  const stagger = Math.abs(Math.imul(recipe.seed ?? 7178, 137)) % 1100;
  box(.38,3.78,.40,pylon.x,1.89,pylon.z,teal,"Roadside neon pylon");
  box(.50,.16,.51,pylon.x,.084,pylon.z,dark,"Pylon shoe");
  box(3.23,1.73,.27,pylon.x+.72,4.57,pylon.z,dark,"Motel sign cabinet");
  // Roadside arrow points to the same open forecourt as the inlay.
  const arrow = new THREE.Shape();
  arrow.moveTo(-.77,-.08);
  arrow.lineTo(.22,-.08);
  arrow.lineTo(.22,-.24);
  arrow.lineTo(.75,0);
  arrow.lineTo(.22,.24);
  arrow.lineTo(.22,.08);
  arrow.lineTo(-.77,.08);
  arrow.closePath();
  const arrowMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(arrow,{depth:.075,bevelEnabled:false}), aqua);
  arrowMesh.position.set(pylon.x+.86,3.52,pylon.z+.134);
  arrowMesh.name = "Roadside direction arrow";
  root.add(arrowMesh);
  box(statusWidth,statusHeight,.08,pylon.x+.72,4.53,pylon.z,new THREE.MeshBasicMaterial({color:statusBackground,toneMapped:false}),"Status sign backing");
  for (const back of [false,true]) {
    const side=back?-1:1, z=pylon.z+side*.156, turn=back?Math.PI:0, x=pylon.x+.72;
    sign("VACANCY ISSUES",3.09,.47,x,5.17,z,"#2a273b","#ffe4b3",root,turn);
    const status = motelStatus(back, startedAt, stagger);
    status.position.set(x,4.53,z);
    status.rotation.y = turn;
    root.add(status);
    sign("MOTOR LODGE",2.87,.295,x,3.95,z,"#29364a","#ffc090",root,turn);
    box(3.17,.038,.029,x,4.935,z+side*.046,back?pink:aqua,"Frame neon");
    box(3.17,.038,.029,x,4.113,z+side*.046,yellow,"Frame neon");
  }
  for (const [x,z] of [[-11.75,-5.8],[11.75,-5.8]]) {
    box(.84,.33,.73,x,.17,z,plum,"Breezeblock planter");
    box(.68,.047,.56,x,.35,z,tar,"Planter soil");
    for (const [dx,dz] of [[.1,.1],[-.14,.09],[0,-.18]])
      rod([x,.37,z],[x+dx,.82,z+dz],.066,palm,"Planter blade");
  }
  return root;
}
