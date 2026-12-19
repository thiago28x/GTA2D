import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createNeonMaterial } from "../props.js";
import { createSignPanel } from "../world-sign.js";

/** A compact Miami-style ventanita, with a rooftop espresso cup and electric steam. */
export function buildThreeSips(recipe, textures) {
  const group = new THREE.Group();
  const { width:w, depth:d, wallHeight:h, lotWidth, lotDepth } = recipe.coffeeWindow;
  const centerZ = -(lotDepth-d)/2 + .26;
  const front = centerZ + d/2;
  group.userData.supportSize = [w,d,0,centerZ];
  group.userData.fitFoundation = true;

  const pixel = color => createPixelMaterial(color);
  const concrete = (color, seed) => {
    const tex = createConcreteTexture(color, recipe.seed + seed);
    textures.push(tex);
    return createPixelMaterial(tex);
  };
  const cream = pixel("#ffe9b6"), jade = pixel("#136861"), dark = pixel("#192e36");
  const salmon = pixel("#cf604c"), silver = pixel("#9b9a8c"), brick = pixel("#8f3b2e");
  const plaster = concrete("#f3c78e",37), paving = concrete("#c4a88d",63);
  const counter = concrete("#e3cdad",71), roof = concrete("#875347",91);
  const coffee = pixel("#44231c"), crema = pixel("#c88849");
  const glass = createPixelMaterial("#473034",{emissive:"#ff9850",emissiveIntensity:.30});
  const steam = createNeonMaterial("#fde45e",{intensity:.82});
  const mid = createNeonMaterial("#ffa64e",{intensity:.42});
  const box = (w,h,d,x,y,z,mat,name) => {
    const m = createWorldBox(w,h,d,mat);
    m.position.set(x,y,z);
    if(name) m.name = name;
    group.add(m);
    return m;
  };
  const pad = (w,h,d,x,y,z,mat) => {
    const m = createGroundPad(w,h,d,mat);
    m.position.set(x,y,z);
    group.add(m);
  };
  const sign = (label,w,h,x,y,z,bg,ink) => {
    const panel = createSignPanel(label,w,h,{bgColor:bg,textColor:ink,depth:.075});
    panel.position.set(x,y,z); group.add(panel); return panel;
  };

  pad(lotWidth,.055,lotDepth,0,0,0,paving);
  box(w,h,d,0,h/2+.055,centerZ,plaster,"Ventanita stucco shell");
  box(w+.14,.22,d+.10,0,.125,centerZ,jade);
  box(w+.35,.29,d+.34,0,h+.145,centerZ,salmon);
  box(w+.42,.075,d+.41,0,h+.33,centerZ,roof);
  box(w+.40,.045,.085,0,h+.175,front+.205,cream);

  // Service opening: broad dark glass with the warm counter visible from the street.
  const cx = -.84;
  box(3.90,1.42,.07,cx,1.64,front+.044,jade,"Window surround");
  box(3.65,1.21,.07,cx,1.64,front+.094,dark);
  box(3.48,.99,.024,cx,1.68,front+.141,glass);
  box(3.83,.12,.50,cx,1.00,front+.245,counter,"Walk-up coffee counter");
  box(3.66,.45,.075,cx,.70,front+.073,brick);
  for(let row=0;row<2;row++) for(let i=0;i<14;i++)
    box(.242,.202,.018,cx+(i-6.5)*.254,.594+row*.214,front+.119,(i+row)%2?jade:cream);
  for(const x of [-1.46,-.19])
    box(.052,1.18,.070,x,1.64,front+.166,silver);
  box(.9,.07,.045,-.89,1.36,front+.156,cream);
  box(.12,.13,.09,-1.22,1.11,front+.29,cream);
  box(.12,.12,.08,-1.00,1.11,front+.29,cream);
  box(.12,.11,.07,-.78,1.11,front+.29,cream);

  // Canvas awning and a separate staff door keep the ventanita distinct from a diner.
  for(let i=0;i<12;i++){
    const x = cx+(i-5.5)*.348;
    const fabric = i%2?cream:jade;
    const stripe = box(.35,.075,.93,x,2.56,front+.46,fabric);
    stripe.rotation.x=.20;
    box(.35,.165,.06,x,2.42,front+.912,fabric);
  }
  box(.92,2.05,.105,2.16,1.08,front+.054,jade);
  box(.62,.53,.040,2.16,1.649,front+.122,glass);
  box(.09,.075,.091,1.87,1.01,front+.164,silver);
  sign("CAFECITO",1.51,.40,2.16,2.42,front+.11,"#312a34","#ffe5b1");
  sign("THREE SIPS",4.26,.77,cx,3.02,front+.210,"#145650","#fff4c8");
  box(.58,.44,.72,-2.49,h+.44,centerZ-.71,silver);

  // A sculpted coffee cup, rim, crema and handle; no sprites or billboarded geometry.
  const cup = new THREE.Group();
  const mountY=h+.39;
  cup.position.set(.62,mountY,centerZ+.12);
  cup.rotation.z=.11;
  group.add(cup);
  const piece = (geo,mat,x,y,z,name)=>{
    const m = new THREE.Mesh(geo,mat);
    m.position.set(x,y,z); if(name)m.name=name;
    cup.add(m); return m;
  };
  piece(new THREE.CylinderGeometry(1.15,1.27,.14,14),salmon,0,.08,0,"Espresso saucer");
  piece(new THREE.CylinderGeometry(1.10,1.15,.045,14),cream,0,.162,0);
  piece(new THREE.CylinderGeometry(.94,.61,1.23,14),jade,0,.79,0,"Espresso cup");
  piece(new THREE.CylinderGeometry(.952,.918,.14,14),cream,0,1.37,0);
  piece(new THREE.CylinderGeometry(.839,.839,.023,14),coffee,0,1.448,0);
  piece(new THREE.CylinderGeometry(.56,.57,.024,11),crema,0,1.456,0);
  piece(new THREE.CylinderGeometry(.41,.42,.024,11),coffee,-.13,1.47,.13);
  const handle = piece(new THREE.TorusGeometry(.47,.116,5,11),jade,.91,.89,.0,"Cup handle");
  handle.scale.set(.86,1.0,1.0);

  const bolt = (x,y,s,mat,spin) => {
    const shape=new THREE.Shape();
    shape.moveTo(-.18,.57);shape.lineTo(.13,.57);shape.lineTo(-.02,.13);
    shape.lineTo(.25,.13);shape.lineTo(-.18,-.63);shape.lineTo(-.04,-.11);
    shape.lineTo(-.30,-.11);shape.closePath();
    const mesh=piece(new THREE.ExtrudeGeometry(shape,{depth:.12,bevelEnabled:false}),mat,x,y,.02,"Lightning-bolt steam");
    mesh.scale.setScalar(s);mesh.rotation.z=spin;
  };
  bolt(-.54,2.12,.66,mid,-.21);
  bolt(.04,2.55,1.08,steam,-.19);
  bolt(.64,2.04,.44,steam,.32);
  return group;
}
