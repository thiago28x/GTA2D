import * as THREE from "three";
import { LAST_STOP, lastStopShell } from "../../shared/last-stop.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** A late-night Florida corner shop beside a genuinely open wash tunnel. */
export function buildLastStop(recipe, textures) {
  const { lotW, lotD, shop, wash, posts } = LAST_STOP;
  const root = new THREE.Group();
  root.userData.supportSize = [shop.w, shop.d, shop.x, shop.z];
  root.userData.fitFoundation = true;
  const tex = (color, offset) => {
    const mapped = createConcreteTexture(color, (recipe.seed || 7123) + offset);
    textures.push(mapped);
    return createPixelMaterial(mapped);
  };
  const paint = createPixelMaterial;
  const wall = tex("#c2b798", 1), asphalt = tex("#474752", 5), pavement = tex("#a8a8a1", 7);
  const navy = paint("#242b47"), violet = paint("#58496c"), teal = paint("#136e6c");
  const tile = paint("#5b8f8a"), metal = paint("#7c8791"), cream = paint("#eee9cd");
  const yellow = paint("#ffc951"), road = paint("#f0d57f"), black = paint("#30323c");
  const lamp = new THREE.MeshBasicMaterial({ color:"#e5fff3", toneMapped:false });
  const amber = new THREE.MeshBasicMaterial({ color:"#ffbc56", toneMapped:false });
  const blue = new THREE.MeshBasicMaterial({ color:"#51d5c3", toneMapped:false });
  const glass = paint("#264553"), glassLit = paint("#5f9292"), paper = paint("#f9e2a5");
  const marker = paint("#393047"), red = paint("#ce4755"), white = paint("#e7e3d6");

  function box(w,h,d,x,y,z,mat,name) {
    const mesh = createWorldBox(w,h,d,mat);
    mesh.position.set(x,y,z);
    if (name) mesh.name = name;
    root.add(mesh);
    return mesh;
  }
  function panel(label,w,h,x,y,z,bg,fg,name,rotation=0) {
    const face = createSignPanel(label,w,h,{bgColor:bg,textColor:fg,depth:.08});
    face.name = name || label;
    face.position.set(x,y,z);
    face.rotation.y = rotation;
    root.add(face);
    return face;
  }
  function pad(w,d,x,z,mat) {
    const surface = createGroundPad(w,.045,d,mat,3.05);
    surface.position.set(x,-.011,z);
    surface.userData.keepPad = true;
    root.add(surface);
    return surface;
  }

  pad(lotW,lotD,0,0,asphalt).name = "Open forecourt";
  box(12.78,.035,2.11,shop.x,.024,3.92,pavement,"Flush pedestrian apron");
  box(5.72,.021,21.75,wash.x,.025,0,pavement,"Wash lane slab");
  for (const x of [wash.x-2.62,wash.x+2.62]) {
    for (const z of [-8.55,7.05,9.64]) box(.075,.01,1.5,x,.042,z,road);
    box(.07,.012,9.1,x,.04,wash.z,metal,"Wash drain");
  }
  for (const x of [-9.7,-7.0,-4.3,-1.6]) box(.065,.01,3.66,x,.023,8.12,white);
  for (const x of [-8.35,-5.65,-2.95]) box(1.02,.01,.057,x,.023,6.31,white);
  for (const z of [8.6,-8.43]) {
    box(.14,.012,.86,wash.x,.043,z+.26,road);
    for (const side of [-1,1]) {
      box(.09,.012,.54,wash.x+side*.17,.043,z-.19,road).rotation.y = side*.68;
    }
  }
  for (let i=0;i<6;i++) box(.20,.012,.14, .75,.028,6.21+i*.27,white);

  const front = shop.z+shop.d/2, h=3.75;
  box(shop.w,h,shop.d,shop.x,h/2,shop.z,wall,"Convenience shop body");
  box(shop.w+.27,.19,shop.d+.25,shop.x,h+.06,shop.z,navy);
  box(shop.w+.15,.78,.15,shop.x,3.47,front+.06,navy);
  box(shop.w+.13,.13,.17,shop.x,3.18,front+.10,tile);
  box(shop.w+.13,.34,.13,shop.x,.27,front+.067,teal);
  box(1.65,.33,1.12,-8.48,3.96,-3.58,metal,"Rooftop compressor");
  box(1.47,.06,1.0,-8.48,4.15,-3.58,navy);
  box(.49,.27,.58,-1.4,3.98,-3.7,metal,"Shop vent");
  for (const x of [-8.28,-5.65,-2.99,-.28]) {
    box(2.44,1.63,.125,x,1.56,front+.043,navy);
    box(2.26,1.45,.035,x,1.56,front+.119,glass);
    box(2.17,.079,.016,x,2.14,front+.142,glassLit);
    box(.059,1.44,.038,x,1.57,front+.15,metal);
    box(2.01,.095,.039,x,1.36,front+.144,tile);
  }
  // Recess is only visual: no interior or interactive doors.
  box(1.65,2.22,.16,-4.31,1.12,front+.064,teal,"Glazed entry");
  box(1.39,1.94,.065,-4.31,1.19,front+.156,glassLit);
  box(.055,1.96,.05,-4.31,1.19,front+.192,metal);
  for (const x of [-4.46,-4.16]) box(.055,.29,.054,x,1.10,front+.205,yellow);
  box(.91,1.12,.49,-9.58,.56,front+.48,white,"Busted ice machine");
  box(.76,.56,.023,-9.58,.81,front+.73,glass);
  box(.64,.53,.045,-9.58,.83,front+.76,paper,"Taped handwritten notice");
  const ink = [];
  function scratch(points) {
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1];
      const span=Math.hypot(dx,dy);
      const px=-dy/span*.008, py=dx/span*.008;
      const l=[a[0]+px,a[1]+py,front+.786], r=[a[0]-px,a[1]-py,front+.786];
      const u=[b[0]+px,b[1]+py,front+.786], v=[b[0]-px,b[1]-py,front+.786];
      ink.push(...l,...r,...u,...u,...r,...v);
    }
  }
  // The actual handwriting, using a few intentionally crooked marker strokes.
  const hand={
    I:[[.09,.29],[.48,.29],null,[.30,.29],[.3,.02],null,[.10,.02],[.50,.02]],
    C:[[.54,.26],[.22,.29],[.09,.22],[.09,.09],[.24,.02],[.55,.04]],
    E:[[.55,.28],[.10,.29],[.09,.02],[.55,.02],null,[.10,.15],[.43,.17]],
    M:[[.06,.02],[.10,.28],[.33,.13],[.55,.28],[.59,.02]],
    A:[[.08,.02],[.32,.30],[.57,.02],null,[.16,.11],[.49,.12]],
    H:[[.09,.02],[.09,.29],null,[.55,.02],[.55,.28],null,[.10,.16],[.55,.16]],
    N:[[.10,.02],[.10,.28],[.56,.03],[.55,.29]],
    O:[[.54,.04],[.19,.02],[.08,.10],[.10,.23],[.26,.30],[.5,.27],[.57,.18],[.54,.04]],
    U:[[.09,.29],[.10,.10],[.22,.02],[.46,.03],[.56,.11],[.56,.28]],
    T:[[.04,.28],[.60,.29],null,[.33,.28],[.32,.02]],
    G:[[.56,.27],[.20,.28],[.08,.21],[.09,.08],[.25,.02],[.55,.05],[.55,.14],[.34,.14]],
  };
  for (const [line,y] of [["ICE MACHINE",1.00],["OUT AGAIN",.74]]) {
    const unit=.064;
    for (let n=0;n<line.length;n++) {
      const shape=hand[line[n]]||[];
      let run=[];
      for(const p of [...shape,null]) {
        if (!p) { scratch(run); run=[]; }
        else run.push([-9.58+(n-(line.length-1)*.5)*unit+p[0]*unit,y+(p[1]-.13)*.53]);
      }
    }
  }
  const handGeo=new THREE.BufferGeometry();
  handGeo.setAttribute("position",new THREE.Float32BufferAttribute(ink,3));
  handGeo.computeVertexNormals();
  root.add(new THREE.Mesh(handGeo,marker));
  for (const x of [-9.8,-9.36]) box(.10,.04,.014,x,1.087,front+.785,cream).rotation.z = x< -9.6 ? .32 : -.31;
  panel("ICE MACHINE OUT AGAIN",2.65,.34,-8.53,1.51,front+.18,"#eee2b4","#462c47",
    "Readable handwritten ice notice");
  box(.72,.76,.57,1.61,.38,3.48,teal,"Store trash bin");
  box(.79,.10,.61,1.61,.81,3.48,navy);

  // Cantilever fascia and fluorescent tubes remain high and clear above the apron.
  box(12.9,.20,2.58,shop.x,3.02,front+1.26,navy,"Fluorescent canopy");
  box(13.02,.165,.135,shop.x,3.08,front+2.51,teal);
  box(12.82,.051,.092,shop.x,2.965,front+2.588,blue);
  for (const {x,z} of posts) {
    box(.24,2.92,.24,x,1.46,z,teal,"Canopy support");
    box(.42,.22,.42,x,.115,z,black);
  }
  for (const x of [-8.42,-4.0,.43]) {
    box(1.84,.055,.20,x,2.894,front+1.63,metal);
    box(1.72,.038,.075,x,2.854,front+1.63,lamp,"Fluorescent tube");
  }
  panel("LAST STOP",6.72,1.10,-5.18,4.24,front+.306,"#1b2738","#fff1bb","Main Last Stop sign");
  panel("PROBABLY",2.56,.66,-.36,4.05,front+.306,"#105855","#d9fff1");
  box(9.12,.087,.15,-4.31,3.72,front+.29,blue);
  for(const x of [-8.63,.21]) box(.10,.80,.18,x,3.77,front+.04,navy);

  // Two continuous side walls leave an open, unobstructed entry and exit.
  const doorZ=wash.z+wash.d/2, rearZ=wash.z-wash.d/2;
  for (const part of lastStopShell().slice(1,3)) {
    box(part.w,wash.clearance,part.d,part.x,wash.clearance/2,part.z,wall,"Solid wash wall");
    box(.20,.51,part.d,part.x,.35,part.z,teal);
    for (const dz of [doorZ+.009,rearZ-.009]) {
      box(part.w,1.02,.016,part.x,.53,dz,violet);
      box(part.w,.15,.018,part.x,.99,dz,yellow);
    }
  }
  box(wash.w, .69, wash.d, wash.x,wash.clearance+.345,wash.z,navy,"Overhead wash roof");
  box(wash.w+.38,.13,wash.d+.33,wash.x,4.11,wash.z,teal);
  for (const z of [doorZ+.10,rearZ-.10]) {
    box(wash.w+.065,.55,.18,wash.x,3.77,z,violet);
    box(wash.w-.16,.062,.19,wash.x,3.44,z,amber);
  }
  panel("CAR WASH",3.75,.60,wash.x,3.78,doorZ+.218,"#3c365a","#ccfff0");
  panel("THANKS - PROBABLY",4.56,.51,wash.x,3.78,rearZ-.218,"#29354f","#fee3a9","Rear wash exit sign",Math.PI);
  panel("ENTER",1.25,.43,wash.x-2.16,3.02,doorZ+.18,"#166b68","#ecfff5");
  panel("EXIT",1.25,.43,wash.x+2.16,3.02,rearZ-.18,"#166b68","#ecfff5","Rear exit marker",Math.PI);
  for (const z of [-3.7,-1.3,1.1,3.5]) {
    box(4.63,.07,.15,wash.x,wash.clearance-.06,z,metal);
    for (const x of [wash.x-2.11,wash.x+2.11]) {
      box(.18,.06,.26,x,wash.clearance-.08,z,blue);
    }
  }
  // Shallow brushes sit inside their side frames, never in the usable lane.
  for (const side of [-1,1]) {
    const x=wash.x+side*2.80;
    box(.19,2.61,.3,x,1.31,-.36,metal,"Wash brush frame");
    for(let i=0;i<8;i++) box(.24,.147,.49,x-side*.126,.79+i*.192,-.36,i%2?red:yellow);
  }
  return root;
}
