import * as THREE from "three";
import { BEIGE_COMPLIANCE as c } from "../../shared/beige-compliance.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

export function buildBeigeCompliance(recipe, textures) {
  const root = new THREE.Group();
  const front = c.bodyZ+c.bodyD/2;
  root.userData.supportSize = [c.bodyW,c.bodyD,0,c.bodyZ];
  root.userData.fitFoundation = true;
  const seed=recipe.seed||6152;
  const mat=createPixelMaterial;
  const paving=createConcreteTexture("#777c68",seed);
  const wrongBeige=createConcreteTexture("#e3b57d",seed+1);
  textures.push(paving,wrongBeige);
  const wall=mat(wrongBeige), rose=mat("#ab7c72"), stone=mat("#d9c4ac");
  const lid=mat("#776b69"), trim=mat("#e6cbad"), ink=mat("#484139"), glass=mat("#536760");
  const skyGlass=mat("#90a99a"), official=mat("#b9a391"), hedge=mat("#416340");
  const hedgeLit=mat("#547247"), hedgeTop=mat("#63834b"), soil=mat("#6d5740"), turf=mat("#778b4e");
  const rackWood=mat("#544a43"), brass=mat("#e3b16c");
  function box(w,h,d,x,y,z,material,name="",parent=root) {
    const o=createWorldBox(w,h,d,material);
    o.position.set(x,y,z); o.name=name; parent.add(o); return o;
  }
  function sign(words,w,h,x,y,z,bg,fg="#f6ebd9") {
    const o=createSignPanel(words,w,h,{bgColor:bg,textColor:fg,depth:.048});
    o.position.set(x,y,z); root.add(o); return o;
  }
  const pad=createGroundPad(c.lotW,.063,c.lotD,mat(paving),2);
  pad.position.y=-.024; pad.userData.keepPad=true; pad.name="Flush HOA approach"; root.add(pad);
  box(2.72,.016,6.74,0,.024,3.14,stone,"Clear center entrance walk");
  for(let i=0;i<13;i++)box(2.69,.008,.019,0,.035,.17+i*.5,trim);
  for(const x of [-c.hedgeX,c.hedgeX]) box(2.05,.011,4.59,x,.023,3.66,turf,"Identical hedge bed");

  box(c.bodyW,3.18,c.bodyD,0,1.59,c.bodyZ,wall,"Obviously wrong shade of beige stucco");
  box(c.bodyW+.095,.23,c.bodyD+.095,0,.14,c.bodyZ,rose);
  box(c.bodyW+.42,.24,c.bodyD+.43,0,3.30,c.bodyZ,lid,"Concrete roof coping");
  box(c.bodyW+.38,.28,.24,0,3.01,front+.037,rose);
  box(c.bodyW+.4,.068,.27,0,3.17,front+.041,trim);
  box(10.22,.85,.23,0,3.17,front+.065,ink,"Main office masonry sign mount");
  sign("BEIGE COMPLIANCE CENTER",9.82,.75,0,3.17,front+.213,"#47392f","#fff4d8");
  box(3.06,.17,.93,0,2.52,front+.43,lid,"Entry eyebrow");
  box(3.10,.055,.96,0,2.42,front+.435,rose);
  box(1.77,2.17,.093,0,1.12,front+.058,ink);
  box(1.59,2.03,.06,0,1.13,front+.119,glass);
  box(1.56,.28,.026,0,1.86,front+.158,skyGlass);
  box(.055,2.03,.064,0,1.13,front+.157,ink);
  for(const x of [-.17,.17])box(.124,.055,.057,x,1.07,front+.20,brass);
  for(const x of [-4.0,-2.31,2.31,4.0]){
    box(1.38,1.24,.067,x,1.39,front+.05,rose);
    box(1.23,1.08,.048,x,1.39,front+.094,glass);
    box(1.22,.22,.027,x,1.67,front+.128,skyGlass);
    box(.04,1.07,.036,x,1.39,front+.136,trim);
    box(1.45,.068,.131,x,.78,front+.09,trim);
  }
  // A real approved finish sample on the obviously wrong facade.
  box(1.25,.75,.06,-4.62,1.02,front+.244,ink,"Approved beige comparison");
  box(1.08,.37,.05,-4.62,1.14,front+.286,official);
  sign("APPROVED BEIGE",1.20,.25,-4.62,.80,front+.316,"#544741");
  sign("THIS WALL: NOT APPROVED",2.40,.27,-4.53,.50,front+.203,"#824753");
  for(const side of [-1,1]) {
    const x=side*(c.bodyW/2+.008);
    for(const z of [-4.8,-2.36]){
      box(.074,1.08,1.24,x,1.42,z,rose);
      box(.084,.96,1.1,x+side*.041,1.42,z,glass);
      box(.092,.038,1.09,x+side*.079,1.60,z,skyGlass);
    }
    box(.055,2.80,.11,x+side*.035,1.49,-5.61,lid);
  }
  for(const x of [-2.8,2.8]){
    box(.69,.31,.71,x,3.58,-3.87,stone,"Flat roof HVAC");
    for(const dz of [-.18,-.06,.06,.18])box(.43,.018,.022,x,3.747,-3.87+dz,lid);
  }

  // Reused facet placement and dimensions make the HOA's symmetry the joke.
  for(const side of [-1,1]) for(const z of c.hedgeZ){
    const x=side*c.hedgeX;
    box(1.30,.10,1.00,x,.071,z,stone,"Identical concrete hedge planter");
    box(1.19,.025,.91,x,.127,z,soil);
    box(1.15,.63,.86,x,.46,z,hedge,"Precisely clipped hedge");
    box(1.03,.14,.77,x,.838,z,hedgeTop);
    for(const dx of [-.36,0,.36]) {
      box(.15,.20,.026,x+dx,.62,z+.435,hedgeLit);
      box(.13,.16,.026,x+dx,.40,z-.435,hedgeLit);
    }
  }

  // Physical swatches sit in their own sidewalk rack, not on the visitor path.
  const {rackX:x,rackZ:z}=c;
  for(const xx of [x-1.12,x+1.12]){
    box(.09,1.64,.12,xx,.84,z,rackWood,"Paint sample rack support");
    box(.20,.08,.40,xx,.065,z,brass);
  }
  box(2.55,1.12,.13,x,1.12,z-.028,rackWood,"Banned paint samples rack");
  sign("BANNED PAINT",2.49,.38,x,1.65,z+.065,"#733f48");
  const chips=["#f77566","#e9c94f","#6da4bd","#8ab85b","#c27ab5","#d6a05d","#e2b97e","#75b9a7"];
  for(let i=0;i<chips.length;i++){
    const px=x+(i%4-1.5)*.53, py=i<4?1.17:.85;
    box(.43,.268,.034,px,py,z+.047,trim);
    box(.37,.20,.024,px,py+.012,z+.074,mat(chips[i]),"Prohibited paint chip");
    box(.14,.020,.018,px,py-.103,z+.078,ink);
  }
  sign("INCLUDING THIS BUILDING",2.47,.25,x,.58,z+.065,"#51443b");
  return root;
}
