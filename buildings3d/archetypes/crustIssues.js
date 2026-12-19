import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createFrontDoor, createNeonMaterial } from "../props.js";
import { createBrickTexture, createConcreteTexture, createDrivewayTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

// Slightly crooked pizza palace. The sign supports are on the roof, not in the parking apron.
export function buildCrustIssues(recipe, textures) {
  const group = new THREE.Group();
  const { width:w, depth:d, wallHeight:h, parking:lot } = recipe.commercial;
  const z = -lot.depth/2+.3+d/2, face = z+d/2, top = h+.14;
  group.userData.supportSize = [w,d,0,z];
  group.userData.fitFoundation = true;

  const plain = color => createPixelMaterial(color);
  const tiled = (maker,color,seed) => {
    const tex=maker(color,recipe.seed+seed);
    textures.push(tex);
    return createPixelMaterial(tex);
  };
  const wall=tiled(createConcreteTexture,"#f1bb7c",32), brick=tiled(createBrickTexture,"#8d453c",23);
  const tarmac=tiled(createDrivewayTexture,"#4a4653",31), concrete=tiled(createConcreteTexture,"#bbac9b",84);
  const red=plain("#a03448"), ink=plain("#262d36"), green=plain("#296c5e"), cream=plain("#ffe3a5");
  const lime=createNeonMaterial("#b6ed75",{intensity:.50});
  const glass=createPixelMaterial("#71434d",{emissive:"#f07e45",emissiveIntensity:.26});
  const sh=plain("#585e69");
  const box=(a,b,c,x,y,zz,mat,name)=>{
    const m=createWorldBox(a,b,c,mat);
    m.position.set(x,y,zz); if(name) m.name=name;
    group.add(m); return m;
  };
  const pavement=(a,b,c,x,y,zz,mat)=>{
    const m=createGroundPad(a,b,c,mat);
    m.position.set(x,y,zz); m.userData.parking=true; group.add(m); return m;
  };
  const beam=(a,b,r,mat)=>{
    const point=new THREE.Vector3(...a), target=new THREE.Vector3(...b), axis=target.clone().sub(point);
    const m=new THREE.Mesh(new THREE.BoxGeometry(r,axis.length(),r),mat);
    m.position.copy(point).addScaledVector(axis,.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    m.name="Steel slice brace";group.add(m);
  };

  pavement(lot.lotWidth,.06,lot.depth,0,0,0,tarmac);
  pavement(w,.086,1.07,0,.042,face+.5,concrete);
  pavement(1.65,.006,lot.depth/2-face,0,.034,(face+lot.depth/2)/2,concrete);
  for(const x of [-7.12,-4.45,-1.78,1.78,4.45,7.12])
    pavement(.075,.007,4.65,x,.035,lot.depth/2-3.65,cream);
  for(const x of [-5.79,-3.12,3.12,5.79])
    pavement(1.7,.007,.08,x,.035,lot.depth/2-5.97,cream);

  box(w+.12,.14,d+.1,0,.07,z,concrete);
  box(w,h,d,0,.14+h/2,z,wall,"Stucco restaurant shell");
  box(w+.09,.61,d+.09,0,.44,z,brick);
  box(w+.30,.27,d+.26,0,top+.13,z,red);
  box(w+.44,.12,d+.36,0,top+.32,z,ink);
  box(w+.16,.07,.11,0,top+.18,face+.175,lime);
  // Recessed black framing and striped awning give the windows a late-night glow.
  for(const x of [-3.57,3.57]) {
    box(3.25,1.45,.13,x,1.59,face+.055,ink);
    for(let i=-1;i<=1;i++)
      box(.94,1.17,.06,x+i*1.04,1.59,face+.139,glass);
    box(3.44,.13,.34,x,.81,face+.13,green);
    for(let i=0;i<8;i++) {
      const a=box(.407,.07,.78,x+(i-3.5)*.408,2.52,face+.39,i%2===0?cream:red);
      a.rotation.x=.19;
      box(.407,.132,.043,a.position.x,2.39,face+.773,i%2===0?cream:red);
    }
  }
  const door=createFrontDoor({width:1.43,height:2.21,doorColor:"#296c5e",hasAwning:false});
  door.position.set(0,.14,face+.015); group.add(door);
  const board=createSignPanel("CRUST ISSUES",7.05,1.17,{
    bgColor:"#392834",textColor:"#ffe6a2",depth:.17,
  });
  board.position.set(.1,top-.21,face+.25); group.add(board);
  for(const s of [-1,1])
    box(7.15,.053,.12,.1,top-.21+s*.60,face+.36,lime);

  // Tilt the triangular slice as a whole so the sculpted crust and toppings follow.
  const pie=new THREE.Group();
  pie.position.set(-.59,top+1.49,z+.70);
  pie.rotation.z=-.32;group.add(pie);
  const outline=new THREE.Shape();
  outline.moveTo(0,-1.23);
  outline.lineTo(1.75,1.31);
  outline.quadraticCurveTo(0.05,2.42,-1.75,1.31);
  outline.closePath();
  const pastry=plain("#d97b31"), cheese=plain("#ffd15f"), sauce=plain("#aa2e3e"), olives=plain("#443339");
  function pizzaLayer(shape,depth,position,mat){
    const part=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:7}),mat);
    part.position.z=position;pie.add(part);
  }
  pizzaLayer(outline,.42,-.19,pastry);
  const cheeseOutline=new THREE.Shape();
  cheeseOutline.moveTo(0,-1.06); cheeseOutline.lineTo(1.47,1.29);
  cheeseOutline.quadraticCurveTo(.03,2.12,-1.47,1.29);
  cheeseOutline.closePath();
  pizzaLayer(cheeseOutline,.045,.23,cheese);
  for(const [x,y,s] of [[-.88,1.28,.22],[.18,1.56,.22],[.76,1.23,.25],[-.43,.78,.26],[.38,.69,.20],[-.14,.13,.22]]){
    const p=new THREE.Mesh(new THREE.CylinderGeometry(s,s,.035,8),sauce);
    p.rotation.x=Math.PI/2;p.position.set(x,y,.287);pie.add(p);
  }
  for(const [x,y] of [[-.53,1.36],[.48,1.48],[.11,1.05],[-.21,.46],[.12,-.39]]) {
    const olive=new THREE.Mesh(new THREE.TorusGeometry(.063,.027,4,7),olives);
    olive.position.set(x,y,.29); pie.add(olive);
  }
  // Two visible braces leave the logo silhouetted with a clear mechanical gag.
  beam([1.62,top+.42,z+.72],[.42,top+2.85,z+.56],.16,sh);
  beam([1.58,top+.42,z-.97],[.50,top+2.85,z+.45],.125,sh);
  beam([-1.63,top+.39,z+.86],[-.74,top+1.82,z+.53],.115,sh);
  box(.47,.10,.67,1.61,top+.41,z+.72,ink);
  box(1.20,.41,.71,w*.36,top+.51,z-1.58,sh);
  return group;
}
