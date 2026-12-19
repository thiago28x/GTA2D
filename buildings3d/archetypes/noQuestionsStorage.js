import * as THREE from "three";
import { NO_QUESTIONS_STORAGE as cfg } from "../../shared/no-questions-storage.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createCorrugatedTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

export function buildNoQuestionsStorage(recipe, textures) {
  const root = new THREE.Group();
  const {lotW,lotD,bodyW,bodyD,bodyZ,doorXs,cones,pylon} = cfg;
  const front = bodyZ + bodyD / 2;
  root.userData.supportSize = [bodyW, bodyD, 0, bodyZ];
  root.userData.fitFoundation = true;
  const seed = recipe.seed || 5940;
  const maps = [
    createConcreteTexture("#858381",seed),
    createConcreteTexture("#cec3a8",seed+1),
    createCorrugatedTexture("#e47a29",seed+2)
  ];
  textures.push(...maps);
  const [pavement,stucco,shutter] = maps.map(map=>createPixelMaterial(map));
  const pixel = color=>createPixelMaterial(color);
  const dark=pixel("#283238"), roof=pixel("#6d7471"), brown=pixel("#753c27");
  const cream=pixel("#e7ddc6"), orange=pixel("#f97928"), ink=pixel("#3c302b");
  const blue=pixel("#486b78"), glass=pixel("#728e8c"), paint=pixel("#e0d49d");
  const white=pixel("#fff1d6"), chrome=pixel("#aeb1a7"), coneBase=pixel("#423840");
  const lamp=new THREE.MeshBasicMaterial({color:"#ffdea0",toneMapped:false});
  function box(w,h,d,x,y,z,mat,name) {
    const mesh=createWorldBox(w,h,d,mat);
    mesh.position.set(x,y,z); if(name)mesh.name=name;
    root.add(mesh); return mesh;
  }
  function sign(text,w,h,x,y,z,bg,fg="#fff1d6") {
    const mesh=createSignPanel(text,w,h,{bgColor:bg,textColor:fg,depth:.08});
    mesh.position.set(x,y,z); root.add(mesh); return mesh;
  }
  function frustum(rt,rb,h,x,y,z,mat,name) {
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,6),mat);
    mesh.position.set(x,y,z); mesh.name=name; mesh.castShadow=true; mesh.receiveShadow=true;
    root.add(mesh);
  }

  const pad=createGroundPad(lotW,.072,lotD,pavement,2.1);
  pad.name="Driveable self-storage forecourt"; pad.position.y=-.02;
  pad.userData.keepPad=true; root.add(pad);

  const wallH=3.45;
  box(bodyW,wallH,bodyD,0,wallH/2,bodyZ,stucco,"Solid self-storage building");
  box(bodyW+.2,.34,bodyD+.18,0,wallH+.04,bodyZ,dark);
  box(bodyW+.32,.09,bodyD+.26,0,wallH+.25,bodyZ,roof);
  box(bodyW+.18,.40,.30,0,3.11,front+.10,orange);
  box(bodyW+.22,.075,.33,0,2.87,front+.11,dark);
  box(bodyW,.21,.12,0,.18,front+.045,blue);

  // A modest, temporarily unstaffed office anchored to the left end.
  box(4.55,2.70,.10,-9.03,1.35,front+.031,blue);
  box(1.20,2.30,.11,-10.19,1.15,front+.101,dark);
  box(.97,1.95,.055,-10.19,1.22,front+.172,glass);
  box(.12,.085,.046,-9.84,1.10,front+.224,chrome);
  box(2.46,1.42,.12,-8.34,1.52,front+.105,ink);
  box(2.29,1.25,.04,-8.34,1.52,front+.183,glass);
  box(.049,1.25,.065,-8.34,1.52,front+.214,cream);
  box(2.29,.045,.067,-8.34,1.73,front+.213,cream);
  sign("OFFICE",1.22,.16,-10.18,2.52,front+.169,"#233438");
  sign("BACK IN 5",1.22,.21,-8.34,1.33,front+.237,"#cf6430");
  box(4.58,.10,.60,-9.05,2.81,front+.22,dark);
  box(4.12,.032,.10,-9.05,2.743,front+.363,lamp);

  for (const [index,x] of doorXs.entries()) {
    const odd=index===3;
    box(2.91,2.70,.12,x,1.39,front+.064,dark,"Bay "+(index+1)+" frame");
    box(2.69,2.46,.07,x,1.35,front+.144,shutter,"Bright orange roll-up door");
    for(let y=.25;y<2.46;y+=.20) box(2.67,.021,.020,x,y,front+.189,odd?brown:ink);
    box(2.73,.10,.11,x,.14,front+.175,dark);
    box(.29,.09,.045,x,.45,front+.212,chrome);
    box(.105,.14,.07,x+.19,.34,front+.237,odd?orange:chrome);
    sign("0"+(index+1),.45,.25,x,2.715,front+.233,odd?"#4a2427":"#443b32");
    if (odd) {
      const notice=sign("NOTHING TO SEE",1.49,.27,x-.35,1.53,front+.235,"#301e29");
      notice.rotation.z=-.065;
      box(.86,.33,.02,x+.64,1.05,front+.195,brown).rotation.z=.105;
      box(.12,.18,.057,x-.22,.29,front+.224,cream);
    }
  }

  // Low-profile floor markings leave an open cross-lot route at the street side.
  for(const x of [-9.15,-6.35,-3.55]) box(.068,.012,4.6,x,.029,3.15,paint);
  for(let x=-8.2;x<9;x+=2.45) box(1.09,.012,.072,x,.030,7.7,paint);
  for(const x of [3.08,6.54]) box(.055,.012,3.7,x,.029,1.03,paint);
  for(const [i,[x,z]] of cones.entries()) {
    box(.42,.058,.42,x,.043,z,coneBase,"Bay 04 cone base");
    const h=i%2?.58:.71;
    frustum(.055,.18,h,x,h/2+.07,z,orange,"Traffic cone");
    frustum(.096,.121,.112,x,h*.53+.07,z,white,"Cone reflector");
  }

  const [sx,sz]=pylon;
  box(.55,.17,.47,sx,.097,sz,ink,"Sign post plinth");
  box(.19,2.38,.19,sx,1.23,sz,blue,"Sign post");
  sign("NO QUESTIONS",3.51,.62,sx,2.49,sz+.15,"#82392d");
  sign("STORAGE",3.28,.41,sx,1.975,sz+.15,"#26343b");
  sign("NO QUESTIONS STORAGE",14.0,.95,-.55,3.63,front+.32,"#29353b");
  box(14.44,.09,.11,-.55,4.155,front+.31,orange);
  box(14.44,.09,.11,-.55,3.10,front+.34,orange);
  for(const x of [-9.2, -5.1,1.5,8.1,10.45]) {
    box(.17,.37,.17,x,2.92,front+.31,dark);
    box(.128,.12,.03,x,2.92,front+.405,lamp);
  }
  for(const x of [-4.8,7.4]) {
    box(1.45,.32,.98,x,3.84,bodyZ-.61,roof);
    for(let i=-2;i<=2;i++) box(.12,.022,.62,x+i*.23,4.01,bodyZ-.61,dark);
  }
  return root;
}
