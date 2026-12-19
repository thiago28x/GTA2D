import * as THREE from "three";
import { TACO_TANTRUM } from "../../shared/taco-tantrum.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createDrivewayTexture, createPixelMaterial } from "../textures.js";
import { createBulbMaterial } from "../props.js";
import { createSignPanel } from "../world-sign.js";

function relief(parent, points, material, z, depth=.026) {
  const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),material);
  mesh.position.z=z;
  parent.add(mesh);
  return mesh;
}

function roundedTop(w,h,segments=10) {
  const r=w/2, y=h-r;
  return [[-r,0],[r,0],...Array.from({length:segments+1},(_,i)=>{
    const t=i/segments*Math.PI;
    return [r*Math.cos(t),y+r*Math.sin(t)];
  })];
}

// Solid cutout layers survive Turbo Vice's low-resolution renderer. All artwork is original.
function tantrumTaco() {
  const crest=new THREE.Group(), taco=new THREE.Group();
  const color=hex=>new THREE.MeshBasicMaterial({color:hex,toneMapped:false});
  const [ink,orange,gold,pale,red,lime,olive,cheese,fire,pink]=
    ["#29203e","#c86639","#eeb451","#ffe396","#dc4c51","#a3e76b",
     "#437d4b","#fff2c7","#d9a9ff","#ef788f"].map(color);
  const layer=(pts,m,z,d)=>relief(taco,pts,m,z,d);
  crest.name="Taco Tantrum outraged taco crest";

  // The oversized shell leans left and bridges two little lightning-shaped motion marks.
  const base=[[-1.47,-.51],[-1.41,-.10],[-1.21,.35],[-.88,.70],[-.49,.93],
     [-.07,1.02],[.35,.98],[.78,.76],[1.14,.43],[1.39,.01],[1.50,-.51],[1.41,-.66],[-1.36,-.66]];
  layer(base,ink,0,.125);
  layer([[-1.40,-.62],[-1.26,-.17],[-.92,.20],[-.61,.23],[-.36,.59],[-.08,.52],
     [.16,.79],[.41,.62],[.63,.72],[.86,.48],[1.12,.45],[1.16,.21],[1.38,.08],[1.49,-.37],[1.39,-.61]],olive,.137);
  layer([[-1.30,-.51],[-1.18,-.14],[-.93,.21],[-.64,.24],[-.37,.63],[-.11,.52],
      [.17,.82],[.405,.64],[.64,.74],[.83,.50],[1.06,.48],[1.13,.22],[1.38,.06],[1.41,-.49]],lime,.161);
  layer([[-1.21,-.51],[-1.06,-.10],[-.77,.19],[-.51,.22],[-.20,.46],[.02,.36],
      [.32,.59],[.53,.43],[.79,.45],[.95,.22],[1.22,.09],[1.33,-.48]],red,.189);
  layer([[-1.43,-.55],[-1.28,-.13],[-1.05,.24],[-.79,.50],[-.45,.67],[-.07,.72],
      [.29,.66],[.65,.51],[.93,.26],[1.14,-.04],[1.28,-.39],[1.20,-.56]],orange,.215,.078);
  layer([[-1.35,-.47],[-1.19,-.10],[-.98,.22],[-.74,.44],[-.42,.60],[-.07,.65],
      [.27,.59],[.60,.44],[.86,.22],[1.06,-.075],[1.21,-.43],[1.16,-.49]],gold,.295);
  layer([[-1.30,-.42],[-1.16,-.06],[-.94,.23],[-.65,.48],[-.28,.61],[.02,.61],
    [-.28,.535],[-.63,.405],[-.89,.17],[-1.09,-.13],[-1.19,-.42]],pale,.327);
  // Eyebrows converge on the nose; the tiny off-center pupils keep the face readable at map scale.
  layer([[-.75,.22],[-.52,.22],[-.23,.085],[-.27,-.075],[-.49,-.14],[-.69,-.06]],ink,.336);
  layer([[-.68,.13],[-.47,.092],[-.29,.019],[-.33,-.048],[-.50,-.085],[-.63,-.040]],cheese,.365);
  layer([[.034,.076],[.265,.25],[.54,.309],[.62,.114],[.48,-.071],[.23,-.089],[.071,-.024]],ink,.336);
  layer([[.102,.04],[.31,.16],[.49,.21],[.51,.093],[.41,-.012],[.25,-.040]],cheese,.365);
  layer([[-.441,.077],[-.355,.044],[-.356,-.071],[-.445,-.073]],ink,.398);
  layer([[.231,.12],[.336,.163],[.34,-.016],[.25,-.017]],ink,.398);
  layer([[-.81,.31],[-.73,.405],[-.213,.179],[-.243,.074]],ink,.385);
  layer([[.049,.165],[.54,.446],[.636,.353],[.108,.065]],ink,.385);
  layer([[-.41,-.161],[-.22,-.084],[.072,-.091],[.35,-.234],[.27,-.45],
    [.035,-.493],[-.21,-.447],[-.44,-.30]],ink,.34);
  layer([[-.359,-.169],[-.185,-.127],[.075,-.138],[.185,-.194],[.088,-.239],
    [-.145,-.227],[-.345,-.258]],cheese,.383);
  layer([[-.14,-.389],[.03,-.349],[.234,-.36],[.186,-.434],[.023,-.449]],pink,.381);
  for(const [x,y] of [[-.99,-.231],[-.83,-.386],[.78,-.31],[.96,-.346],[.68,-.20]]) {
    layer([[x-.04,y],[x+.053,y+.04],[x+.072,y-.008],[x+.013,y-.047]],orange,.339);
  }
  taco.rotation.z=.12;
  crest.add(taco);
  const bolt=[[-.235,.34],[.105,.24],[-.03,.043],[.205,-.027],[-.128,-.42],[-.073,-.098],[-.286,-.040]];
  for(const [x,y,a,s] of [[-1.59,.30,.53,.92],[1.58,.40,-.81,1.03]]) {
    const spark=new THREE.Group();
    relief(spark,bolt.map(([u,v])=>[u*1.26,v*1.18]),ink,0,.058);
    relief(spark,bolt,fire,.067,.036);
    spark.position.set(x,y,.081);
    spark.rotation.z=a;
    spark.scale.setScalar(s);crest.add(spark);
  }
  return crest;
}

export function buildTacoTantrum(recipe,textures) {
  const g=new THREE.Group(),p=recipe.palette,{lotW,lotD,body,entry,kitchen}=TACO_TANTRUM;
  const slab=.126, front=body.z+body.d/2, doorway=entry.z+entry.d/2;
  g.userData.supportSize=[body.w,body.d,body.x,body.z];
  g.userData.fitFoundation=true;
  const textured=(fn,c,seed)=>{
    const t=fn(c,recipe.seed+seed);textures.push(t);return createPixelMaterial(t);
  };
  const stucco=textured(createConcreteTexture,p.wall,21);
  const berry=textured(createConcreteTexture,"#643c91",38);
  const asphalt=textured(createDrivewayTexture,"#47414f",6);
  const concrete=textured(createConcreteTexture,p.foundation,16);
  const [plum,cap,steel,tile,cream,mint,shade,glass]=
    [p.roofTrim,p.roof,"#615568","#3f6c69","#ffdfab","#9cce68","#49355d","#38636b"].map(c=>createPixelMaterial(c));
  const [lime,peach]=[p.awning,"#ffa571"].map(c=>createBulbMaterial(c));

  const box=(w,h,d,x,y,z,m,name)=>{
    const mesh=createWorldBox(w,h,d,m);
    mesh.position.set(x,y,z);if(name)mesh.name=name;
    g.add(mesh);return mesh;
  };
  const pad=(w,h,d,x,y,z,m)=>{
    const mesh=createGroundPad(w,h,d,m);
    mesh.position.set(x,y,z);mesh.userData.parking=true;g.add(mesh);return mesh;
  };
  const sign=(copy,w,h,x,y,z,bg,ink,rotation=0)=>{
    const mesh=createSignPanel(copy,w,h,{bgColor:bg,textColor:ink,depth:.14});
    mesh.position.set(x,y,z);mesh.rotation.y=rotation;g.add(mesh);
    return mesh;
  };

  // Six marked bays and a flush pedestrian path to the off-center door.
  pad(lotW,.054,lotD,0,0,0,asphalt);
  pad(13.05,.069,2.52,.38,.037,.57,concrete);
  pad(2.03,.042,4.55,entry.x,.036,4.13,concrete);
  for(const x of [-9.48,-7.13,-4.78,-2.13,.18,2.49,4.80,7.11])pad(.067,.010,4.02,x,.033,3.90,cream);
  for(const x of [-8.305,-5.955,-.975,1.335,3.645,5.955])pad(1.53,.061,.18,x,.049,2.15,concrete);
  for(let i=0;i<6;i++)pad(1.51,.010,.13,entry.x,.060,2.56+i*.54,cream);

  const buildWall=(section,h,material,name)=>{
    const {x,z,w,d}=section;
    box(w+.035,slab,d+.035,x,slab/2,z,concrete);
    box(w,h,d,x,h/2+slab,z,material,name);
    box(w+.15,.19,d+.15,x,h+slab-.043,z,plum);
    box(w+.23,.079,d+.23,x,h+slab+.082,z,tile);
  };
  buildWall(body,3.13,stucco,"Taco Tantrum dining room wall");
  buildWall(kitchen,2.72,berry,"Taco Tantrum stepped side kitchen");
  buildWall(entry,4.46,berry,"Taco Tantrum arched entrance tower");
  // Two progressively offset tower steps create an asymmetric profile above the entrance.
  box(2.76,.45,2.83,-3.69,4.83,-.75,stucco);
  box(2.87,.128,2.97,-3.69,5.074,-.75,plum);
  box(1.92,.43,2.30,-4.055,5.354,-.90,berry);
  box(2.06,.134,2.46,-4.055,5.622,-.90,tile);
  box(2.0,.042,.056,-4.055,5.607,.357,lime);
  box(2.84,.048,.062,-3.69,5.07,.771,lime);
  for(const x of [entry.x-1.41,entry.x+1.41]) {
    box(.157,3.32,.112,x,2.25,doorway+.04,plum);
    box(.067,3.02,.052,x,2.34,doorway+.105,lime);
  }

  // Layered adobe arch over tinted double doors. No opaque trim crosses the doorway.
  const arch=new THREE.Group();arch.position.set(entry.x,slab,doorway+.006);g.add(arch);
  relief(arch,roundedTop(2.36,2.98),plum,0,.091);
  relief(arch,roundedTop(2.178,2.895),peach,.096,.060);
  relief(arch,roundedTop(2.02,2.800),tile,.158,.029);
  relief(arch,roundedTop(1.84,2.70),shade,.19,.025);
  relief(arch,roundedTop(1.69,2.51),glass,.223,.034);
  box(.051,2.489,.044,entry.x,1.37,doorway+.273,plum);
  box(1.71,.087,.051,entry.x,1.49,doorway+.273,plum);
  for(const side of [-1,1])box(.066,.304,.066,entry.x+side*.134,1.14,doorway+.301,cream);
  for(const x of [-4.17,-3.69,-3.21,-2.73])box(.243,.101,.051,x,3.66,doorway+.019,tile);

  // Main lettering is an actual world sign, clear of the facade canopy.
  const signX=1.66, signZ=front+.231;
  box(6.45,.85,.31,signX,3.54,front+.073,berry);
  box(6.54,.093,.37,signX,3.981,front+.099,plum);
  box(6.33,.079,.063,signX,3.986,front+.307,lime);
  sign(recipe.tacos.signText,6.36,1.014,signX,3.52,signZ,"#352448","#fff2bd")
    .name="Taco Tantrum main marquee";
  const mascot=tantrumTaco();mascot.position.set(2.02,4.73,front-.01);mascot.scale.setScalar(1.11);g.add(mascot);
  box(.17,.96,.112,1.28,4.2,front+.03,plum);
  box(.17,.96,.112,2.77,4.2,front+.03,plum);

  // A slim faceted shade ledge, big dining windows, and a tiny kitchen pickup sign.
  const visor=box(6.10,.19,1.08,1.43,2.52,front+.51,cap);
  visor.rotation.x=.106;
  box(6.03,.09,.079,1.43,2.454,front+1.058,lime);
  for(const x of [-.74,1.08,2.90,4.02]) {
    const w=x>4?.89:1.62;
    box(w+.11,1.49,.11,x,1.54,front+.047,plum);
    box(w,1.344,.045,x,1.55,front+.116,glass);
    box(w*.67,.059,.02,x-.057,1.97,front+.147,mint);
    box(w,.051,.021,x,1.113,front+.146,tile);
    box(w+.18,.115,.232,x,.754,front+.089,cream);
  }
  const pickup=kitchen.z+kitchen.d/2;
  box(1.65,1.21,.1,5.38,1.49,pickup+.055,plum);
  box(1.48,.89,.051,5.38,1.53,pickup+.122,glass);
  box(1.68,.106,.33,5.38,1.043,pickup+.137,tile);
  box(1.78,.41,1.53,5.40,2.51,pickup+.68,plum);
  box(1.84,.072,1.58,5.40,2.758,pickup+.68,tile);
  sign("ORDER UP",1.71,.435,5.40,2.51,pickup+1.48,"#442356","#e5ff9c");
  const kitchenSide=kitchen.x+kitchen.w/2;
  sign("LATE BITES",3.32,.51,kitchenSide+.135,2.33,kitchen.z,"#432852","#fff2b6",Math.PI/2);
  for(const zz of [-4.92,-3.46,-2.00]) {
    box(.095,.79,1.08,kitchenSide+.044,1.535,zz,plum);
    box(.035,.69,.96,kitchenSide+.104,1.553,zz,glass);
  }
  for(let i=0;i<3;i++)box(.34,.363,.62,5.24+i*.43,3.007,-3.23,steel);

  // Low terra cotta planters at the ends of the storefront, never in the drive aisle.
  for(const x of [-6.06,6.72]) {
    box(1.06,.313,.68,x,.227,.56,shade);
    box(1.12,.076,.75,x,.398,.56,cream);
    box(.94,.037,.59,x,.440,.56,plum);
    const leaf=new THREE.Group();leaf.position.set(x,.442,.56);g.add(leaf);
    for(let i=0;i<7;i++) {
      const t=i*2.399;
      const m=new THREE.Mesh(new THREE.ConeGeometry(.122,.66+(i%3)*.09,4),i%2?mint:tile);
      m.position.set(Math.sin(t)*.129,.207,Math.cos(t)*.16);
      m.rotation.set(Math.sin(t)*.65,0,Math.cos(t)*.68);
      leaf.add(m);
    }
  }
  return g;
}
