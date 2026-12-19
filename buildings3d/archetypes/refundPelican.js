import * as THREE from "three";
import { REFUND_PELICAN as cfg } from "../../shared/refund-pelican.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** Strip-mall tax office; the sewn mascot is a decorative roof inflatable. */
export function buildRefundPelican(recipe,textures) {
  const root=new THREE.Group();
  root.name="Refund Pelican";
  const {lotW,lotD,bodyW,bodyD,bodyZ}=cfg, front=bodyZ+bodyD*.5;
  root.userData.supportSize=[bodyW,bodyD,0,bodyZ];
  root.userData.fitFoundation=true;
  const seed=recipe.seed || 6142;
  const material=(color)=>createPixelMaterial(color);
  const stuccoTexture=createConcreteTexture("#f2bf90",seed);
  const plazaTexture=createConcreteTexture("#b9a490",seed+1);
  textures.push(stuccoTexture,plazaTexture);
  const wall=createPixelMaterial(stuccoTexture), plaza=createPixelMaterial(plazaTexture);
  const ink=material("#21313f"), teal=material("#135a61"), sea=material("#459291");
  const ivory=material("#fff0cc"), gold=material("#ffc262");
  const glass=material("#54777f"), paleGlass=material("#87aba9"), tile=material("#ddc29f");
  const plastic=material("#f2e0b0"), seam=material("#d8ae79"), bill=material("#eaba50");
  const pouch=material("#ea8b65"), billTip=material("#d28330"), dark=material("#083f42");
  const form=material("#f8f9e3"), mark=material("#69756b"), red=material("#ae3836");
  function mesh(geometry,mat,x,y,z,name,parent=root) {
    const obj=new THREE.Mesh(geometry,mat);
    obj.position.set(x,y,z);
    obj.name=name||"";
    obj.castShadow=true; obj.receiveShadow=true;
    parent.add(obj);return obj;
  }
  function box(w,h,d,x,y,z,mat,name,parent=root) {
    const obj=createWorldBox(w,h,d,mat);
    obj.position.set(x,y,z); obj.name=name||""; parent.add(obj); return obj;
  }
  function soft(mat,x,y,z,sx,sy,sz,name,parent=root) {
    const obj=mesh(new THREE.SphereGeometry(1,9,6),mat,x,y,z,name,parent);
    obj.scale.set(sx,sy,sz); return obj;
  }
  function line(a,b,r,mat,parent=root) {
    const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
    const d=end.clone().sub(start);
    const min=start.addScaledVector(d,.5);
    const obj=mesh(new THREE.CylinderGeometry(r,r,d.length(),5),mat,min.x,min.y,min.z,"",parent);
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
  }
  function sign(label,w,h,x,y,z,bg,fg="#fff1d7") {
    const m=createSignPanel(label,w,h,{bgColor:bg,textColor:fg,depth:.065});
    m.position.set(x,y,z);root.add(m);return m;
  }
  const pad=createGroundPad(lotW,.067,lotD,plaza,1.75);
  pad.position.y=-.021; pad.name="Flush Refund Pelican forecourt";pad.userData.keepPad=true;root.add(pad);
  box(bodyW,3.03,bodyD,0,1.52,bodyZ,wall,"Tax storefront shell");
  box(bodyW+.22,.18,bodyD+.24,0,3.1,bodyZ,teal);
  box(bodyW+.28,.13,bodyD+.31,0,3.22,bodyZ,ivory);
  box(bodyW,.20,.14,0,.13,front+.03,teal);
  box(bodyW+.32,.14,.81,0,2.57,front+.31,teal);
  box(bodyW+.39,.07,.82,0,2.66,front+.31,gold);
  sign("REFUND PELICAN",7.75,.51,0,2.96,front+.127,"#154b50");
  for(const x of [-4.55,4.55]) {
    box(3.00,1.58,.082,x,1.31,front+.021,teal);
    box(2.82,1.39,.08,x,1.31,front+.07,glass);
    for(const dx of [-.94,0,.94]) box(.035,1.42,.04,x+dx,1.31,front+.125,ivory);
    box(2.84,.040,.04,x,1.30,front+.122,ivory);
    box(3.20,.10,.28,x,.52,front+.16,ivory);
  }
  for(const x of [-2.56,2.56]) {
    box(.24,2.25,.23,x,1.13,front+.15,ivory);
    box(.29,.14,.26,x,.13,front+.15,teal);
  }
  box(2.15,2.13,.17,0,1.07,front+.044,teal);
  for(const x of [-.5,.5]) {
    box(.94,1.91,.09,x,1.06,front+.12,glass);
    box(.92,.24,.08,x,.25,front+.15,sea);
    box(.34,.042,.095,x,1.00,front+.20,ivory);
    box(.15,1.26,.018,x-.21,1.10,front+.178,paleGlass);
  }
  sign("WALK INS",1.58,.29,-4.55,1.66,front+.161,"#352f38");
  sign("TAX PREP",1.57,.32,4.55,1.66,front+.161,"#7d423a");
  sign("OPEN",.80,.25,4.55,1.06,front+.159,"#254f52","#ffda81");
  box(2.75,.020,4.13,0,.020,front+2.1,tile,"Clear tiled walk to doors");
  for(let i=0;i<7;i++) box(2.74,.005,.025,0,.034,front+.32+i*.59,seam);
  for(const x of [-7.18,-5.47,-3.76,3.76,5.47,7.18]) box(.045,.007,2.77,x,.024,4.61,ivory);
  for(const x of [-4.61,4.61]) box(3.41,.007,.052,x,.024,5.99,ivory);
  for(const x of [-5.77,5.77]) {
    box(.58,.35,.57,x,.19,front+.53,teal);
    soft(material("#4d7047"),x,.48,front+.53,.35,.35,.33,"Planter foliage");
  }
  for(const x of [-6.23,6.23]) {
    box(.07,1.5,.95,x,1.23,bodyZ+.54,teal);
    box(.08,1.36,.82,x*1.002,1.23,bodyZ+.54,glass);
  }

  const rig=new THREE.Group(); rig.name="Seamed inflatable pelican with tax form";
  rig.position.set(.13,3.28,-.46);root.add(rig);
  const limp=seed%5===1;
  box(3.94,.10,2.31,0,.012,-.2,dark,"Inflatable roof mat",rig);
  const pel=new THREE.Group();rig.add(pel);
  // Seed 6141 previews the deflated off-season dressing without a timer or live events.
  if(limp){pel.scale.set(1.06,.46,1.08);pel.rotation.z=-.055;}
  soft(plastic,-.46,.90,.02,1.23,.87,.84,"Inflated body",pel);
  soft(seam,-.46,.26,.02,1.01,.14,.65,"Hem",pel);
  const wing=soft(seam,-.61,1.02,.68,.88,.45,.24,"Folded vinyl wing",pel);
  wing.rotation.z=-.26;
  const wingFace=soft(plastic,-.67,1.075,.81,.72,.32,.115,"Wing panel",pel);
  wingFace.rotation.z=-.25;
  soft(plastic,-1.42,.92,-.02,.62,.39,.48,"Pillow tail",pel);
  soft(plastic,.31,1.52,.17,.48,.87,.53,"Air-filled neck",pel).rotation.z=-.21;
  soft(plastic,.64,2.06,.21,.59,.56,.57,"Inflatable head",pel);
  soft(ivory,.85,2.22,.65,.105,.117,.045,"White eye",pel);
  soft(ink,.893,2.22,.688,.065,.075,.031,"Black pupil",pel);
  soft(ink,.899,2.22,-.265,.053,.060,.047,"Far pupil",pel);
  soft(pouch,1.34,1.78,.19,.84,.34,.42,"Pink throat pouch",pel).rotation.z=-.06;
  soft(bill,1.46,1.997,.17,1.02,.13,.43,"Closed upper bill chomping paperwork",pel).rotation.z=-.04;
  soft(billTip,2.38,1.955,.17,.14,.090,.34,"Beak tip",pel);
  soft(bill,-.78,.23,.62,.34,.13,.36,"Welded webbed foot",pel);
  soft(bill,.08,.20,.66,.32,.12,.37,"Welded webbed foot",pel);
  line([-1.48,.60,.55],[-1.21,.66,.73],.018,seam,pel);
  line([-1.21,.66,.73],[-.80,.69,.84],.018,seam,pel);
  const tax=new THREE.Group();tax.position.set(1.96,1.80,.48);tax.rotation.z=-.33;tax.rotation.y=.06;pel.add(tax);
  box(.66,.83,.044,0,-.27,0,form,"Oversized printed tax form",tax);
  box(.48,.092,.012,0,-.06,.028,dark,"Form heading stripe",tax);
  for(let i=0;i<5;i++) {
    box(.32+i%2*.10,.022,.010,-.035,-.19-i*.078,.029,mark,"Tax form ruled row",tax);
  }
  box(.14,.093,.012,.19,-.52,.030,red,"Refund stamp",tax);
  line([-1.25,.20,.58],[-1.66,.061,.98],.012,ink,rig);
  line([.09,.18,.60],[.52,.061,.99],.012,ink,rig);
  box(.49,.23,.46,-1.48,.15,-.90,teal,"Inflatable blower fan",rig);
  line([-1.32,.22,-.77],[-1.04,.33,-.49],.058,teal,rig);
  return root;
}
