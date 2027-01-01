import * as THREE from "three";
import { ALMOST_NEW_AUTO as cfg } from "../../shared/almost-new-auto.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** A roadside used-car lot. The vehicle inventory comes from real building parking spots. */
export function buildAlmostNewAuto(recipe,textures) {
  const root=new THREE.Group();
  root.name="Almost New Auto";
  const {lotW,lotD,bodyW,bodyD,bodyZ,displayW,displayD,displayX,displayZ}=cfg;
  const front=bodyZ+bodyD/2;
  const signText=recipe.shopSignText;
  root.userData.supportSize=[bodyW,bodyD,0,bodyZ];
  root.userData.fitFoundation=true;
  const mat=createPixelMaterial;
  const seed=recipe.seed||6150;
  const paving=createConcreteTexture("#777978",seed);
  const stucco=createConcreteTexture("#d9c8a4",seed+1);
  textures.push(paving,stucco);
  const lot=mat(paving), wall=mat(stucco), ink=mat("#24404a"), teal=mat("#296d71");
  const faded=mat("#5d9991"), cream=mat("#fff0c9"), gold=mat("#f0b459");
  const glass=mat("#3e5b66"), glassLit=mat("#73909a"), metal=mat("#aab2ab"), slate=mat("#434948");
  function box(w,h,d,x,y,z,m,name="",parent=root) {
    const o=createWorldBox(w,h,d,m); o.position.set(x,y,z); o.name=name; parent.add(o); return o;
  }
  function sign(label,w,h,x,y,z,bg,fg="#fff5d7",parent=root){
    const o=createSignPanel(label,w,h,{bgColor:bg,textColor:fg,depth:.07});
    o.position.set(x,y,z); parent.add(o); return o;
  }
  const pad=createGroundPad(lotW,.073,lotD,lot,2);
  pad.position.y=-.025; pad.name="Flush used-car forecourt"; pad.userData.keepPad=true; root.add(pad);
  box(bodyW,3.08,bodyD,0,1.54,bodyZ,wall,"Sales office shell");
  box(bodyW+.34,.22,bodyD+.24,0,3.19,bodyZ,teal);
  box(bodyW+.42,.10,bodyD+.30,0,3.34,bodyZ,cream);
  box(bodyW,.34,.12,0,.19,front+.03,teal);
  box(bodyW+.08,.24,.25,0,2.66,front+.06,ink);
  box(bodyW+.06,.08,.28,0,2.51,front+.07,gold);
  box(12.16,.62,.31,0,3.53,front-.27,teal,"Stepped marquee parapet");
  box(12.38,.09,.39,0,3.86,front-.27,cream);
  box(10.91,.41,.36,0,3.97,front-.23,teal);
  box(11.08,.09,.44,0,4.20,front-.23,gold);
  sign(signText??"ALMOST NEW AUTO",10.75,.90,0,3.65,front+.16,"#a33330");
  for(const x of [-7,7]) {
    box(.87,.32,1.00,x,3.51,bodyZ-1.46,metal,"Roof vent");
    for(const dx of [-.27,-.09,.09,.27])box(.04,.025,.75,x+dx,3.68,bodyZ-1.46,ink);
  }
  for(const x of [-8.72,8.72])for(const y of [2.12,2.34,2.56])
    box(.048,.055,2.88,x,y,bodyZ,teal);
  for (const x of [-6.34,-2.68,5.90]) {
    box(2.88,1.57,.09,x,1.40,front+.04,teal);
    box(2.75,1.44,.08,x,1.40,front+.105,glass);
    for(const dx of [-.88,0,.88])box(.028,1.45,.055,x+dx,1.4,front+.158,cream);
    box(2.86,.055,.16,x,.67,front+.125,cream);
    box(.58,.60,.018,x-.68,1.67,front+.151,glassLit);
    box(.68,.37,.023,x+.62,1.05,front+.153,glassLit);
  }
  sign("TRADE-INS",2.24,.35,-6.32,1.57,front+.213,"#254650");
  sign("FINANCING",2.24,.35,5.90,1.57,front+.213,"#3a4950");
  box(1.86,2.18,.16,3.10,1.11,front+.048,ink);
  box(1.70,1.99,.08,3.10,1.10,front+.14,glass);
  box(.050,1.99,.04,3.10,1.10,front+.194,cream);
  box(.24,.04,.07,3.28,.96,front+.201,metal);
  box(.24,.04,.07,2.92,.96,front+.201,metal);
  sign("SALES OFFICE",2.12,.31,3.10,2.37,front+.198,"#326460");
  box(1.98,.014,2.19,3.10,.023,front+1.11,cream);
  box(2.1,.018,.3,3.10,.024,front+.17,faded);
  for(const x of [-8.05,-4.40,-.78,1.81,4.27,7.65]){
    box(.22,2.35,.19,x,1.19,front+.03,cream);
    box(.28,.15,.26,x,.095,front+.06,teal);
  }

  const placards=[
    {bg:"#a12f32",fine:"TRUST US",w:2.38,angle:-.06},
    {bg:"#236368",fine:"DEFINITELY",w:2.57,angle:0},
    {bg:"#433855",fine:"SINCE TUESDAY",w:2.45,angle:.06},
  ];
  displayX.forEach((x,i)=>{
    // Keep the familiar bay outlines at wheel height so cars can drive off them.
    box(displayW,.036,displayD,x,.026,displayZ,ink,"Drive-on display bay");
    box(displayW-.10,.012,displayD-.08,x,.046,displayZ,slate);
    box(displayW,.049,.075,x,.027,displayZ+displayD/2,cream);
    const board=new THREE.Group();
    const {bg,fine,w,angle}=placards[i];
    board.position.set(x,0,displayZ+displayD/2-.095);
    board.rotation.y=angle; root.add(board);
    for(const sx of [-.87,.87])box(.08,.66,.08,sx,.64,-.09,metal,"Placard post",board);
    sign("ONE OWNER",w,.49,0,.98,.049,bg,"#fff0ba",board);
    sign(fine,w,.28,0,.60,.05,bg,"#ffffff",board);
  });

  // Flush markings and a wide opening between the displays and the curb.
  for(const x of [-10.75,-8.16,-5.57,5.57,8.16,10.75]){
    box(.055,.012,3.33,x,.022,7.53,cream,"Parking divider");
  }
  for(const x of [-8.16,8.16])box(5.17,.012,.057,x,.022,5.85,cream,"Parking head line");

  const roadX=-lotW/2+.68;
  box(.38,3.21,.45,roadX,1.60,5.40,ink,"Roadside pylon");
  sign(signText??"ALMOST NEW",2.8,.53,roadX,3.13,5.68,"#a33330");
  sign(signText?"SALES OFFICE":"AUTO",1.78,.40,roadX,2.60,5.68,"#24404a");
  return root;
}
