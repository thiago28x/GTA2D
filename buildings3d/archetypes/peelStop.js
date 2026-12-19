import * as THREE from "three";
import { PEEL_STOP } from "../../shared/peel-stop.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const mat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const concrete = ["#d15112", "#e76315", "#e87519", "#f28322", "#f59732", "#e97019", "#ee8127"].map(mat);
// Ring heights and silhouette radii. The two middle courses deliberately
// omit four front facets so the ventanita is a recess, not a pasted-on decal.
const rings = [[.18,1.53],[.57,2.17],[1.17,2.65],[1.85,2.9],[2.77,2.98],
  [3.52,2.79],[4.09,2.44],[4.65,1.87],[5.03,1.10],[5.17,.16]];
const sides = 24;
const TAU = Math.PI * 2;

export function buildPeelStop() {
  const group = new THREE.Group();
  const { width, depth, shellZ } = PEEL_STOP;
  group.userData.supportSize = [width, depth, 0, 0];
  group.userData.fitFoundation = true;
  const terra = mat("#c7ae90"), cream = mat("#ffdda2"), deep = mat("#244940"), jade = mat("#386e45"),
    dark = mat("#22483e"), spring = mat("#699b4d"), mid = mat("#3f7448"), light = mat("#83ae51"),
    recess = mat("#342d28"), metal = mat("#afb5ab"), steel = mat("#606d61"), orange = mat("#f47b25");
  const put = (geom, material, x, y, z, name) => {
    const mesh = new THREE.Mesh(geom, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = name ?? "";
    group.add(mesh);
    return mesh;
  };
  const box = (w, h, d, x, y, z, material, name) => {
    const mesh = createWorldBox(w, h, d, material);
    group.add(mesh);
    mesh.position.set(x, y, z);
    mesh.name = name ?? "";
    return mesh;
  };
  const round = (r, h, n, x, y, z, material, rt = r) =>
    put(new THREE.CylinderGeometry(rt, r, h, n), material, x, y, z);
  const sign = (label, w, h, x, y, z, background, text) => {
    const panel = createSignPanel(label, w, h, { bgColor: background, textColor: text });
    panel.position.set(x, y, z);
    group.add(panel);
  };
  const pad = createGroundPad(width, .07, depth, terra, 1.7);
  pad.position.y = -.026;
  pad.userData.keepPad = true;
  pad.name = "Clear concrete forecourt";
  group.add(pad);
  const entry = box(3.2,.019,2.55,0,.028,3.67,cream,"Flush walk-up apron");
  entry.castShadow = false;
  for (const x of [-1.66, 1.66]) box(.066,.019,2.55,x,.033,3.67,jade).castShadow = false;
  round(1.85,.25,24,0,.15,shellZ,steel,1.69);
  round(1.59,.12,24,0,.31,shellZ,orange,1.82);

  const shell = new THREE.BufferGeometry();
  const points = [];
  const at = (level, segment) => {
    const angle = segment / sides * TAU;
    const [h, r] = rings[level];
    return [Math.sin(angle)*r,h,Math.cos(angle)*r];
  };
  const face = (a,b,c,shade) => {
    const offset = points.length / 3;
    points.push(...a,...b,...c);
    shell.addGroup(offset,3,shade);
  };
  for(let ring=0;ring<rings.length-1;ring++) {
    for(let i=0;i<sides;i++) {
      if ((ring===3 || ring===4) && (i<2 || i>=sides-2)) continue;
      const a=at(ring,i), b=at(ring,i+1), c=at(ring+1,i), d=at(ring+1,i+1);
      const base=(i*11+ring*23+i*ring*5)%concrete.length;
      face(a,b,d,base);
      face(a,d,c,(base+1+(i%4===0?2:0))%concrete.length);
    }
  }
  shell.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  shell.computeVertexNormals();
  // Consolidate triangles into one group per shade rather than per facet.
  const byShade=concrete.map(()=>[]);
  for(const {start,materialIndex} of shell.groups) byShade[materialIndex].push(start,start+1,start+2);
  shell.clearGroups();
  const indices=[];
  for(let i=0;i<byShade.length;i++) {
    shell.addGroup(indices.length,byShade[i].length,i);
    indices.push(...byShade[i]);
  }
  shell.setIndex(indices);
  put(shell,concrete,0,0,shellZ,"Faceted orange concrete shell");

  // A recessed dark opening behind painted window rails and a real counter.
  box(2.91,1.74,.10,0,2.67,1.57,recess,"Recessed service opening");
  box(2.85,.11,.98,0,3.48,2.02,jade);
  box(3.08,.17,.98,0,1.82,2.30,cream,"Concrete service counter");
  box(2.88,.055,.934,0,1.92,2.30,jade);
  for(const x of [-1.36,1.36]) box(.105,1.66,.15,x,2.66,1.878,cream);
  box(.07,1.59,.12,.27,2.67,1.68,cream);
  box(1.03,1.38,.075,.81,2.65,1.706,deep,"Green service shutter");
  for(let i=0;i<5;i++)box(1.03,.045,.027,.81,2.18+i*.211,1.754,mid);
  box(.33,.105,.26,-.86,1.997,2.09,recess);
  box(.26,.15,.065,-.86,2.09,2.05,steel);
  for(let i=0;i<4;i++)round(.07,.17,7,-.48+i*.175,2.03,2.12,cream,.09);
  box(3.35,.19,.16,0,3.57,2.35,jade);
  sign("FRESH OJ",1.47,.39,-.56,2.84,1.760,"#2b382b","#ffc876");
  box(3.35,.71,.15,0,3.98,2.155,jade);
  sign("PEEL STOP",3.19,.57,0,3.98,2.245,"#204b39","#ffe1a0");
  for (const x of [-1.54,1.54]) box(.12,.05,.095,x,3.98,2.33,cream);

  // Broad folded leaf supports the conspicuously ordinary rooftop A/C.
  const stem = round(.24,.72,8,-.10,5.30,shellZ,jade,.17);
  stem.rotation.z = -.18;
  const A = [-.17,5.39,-.72], B=[.86,5.46,-1.38], C=[1.75,5.34,-1.22],
    D=[2.60,5.08,-.68], E=[1.82,5.21,.22], F=[.81,5.28,.27], R=[1.27,5.52,-.55];
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute("position",new THREE.Float32BufferAttribute([
    ...A,...B,...R,...B,...C,...R,...C,...D,...R,...D,...E,...R,...E,...F,...R,...F,...A,...R
  ],3));
  leafGeo.addGroup(0,9,0);leafGeo.addGroup(9,9,1);
  leafGeo.computeVertexNormals();
  const leafMats = [spring,light].map(m=>{const copy=m.clone();copy.side=THREE.DoubleSide;return copy;});
  put(leafGeo,leafMats,0,0,0,"Sculpted leaf A/C shelf");
  const rib = box(2.52,.065,.074,1.08,5.45,-.65,mid);
  rib.rotation.z=-.08;
  for (const x of [1.04,1.89]) box(.18,.23,.75,x,5.54,-.56,jade);
  box(1.20,.60,.82,1.48,5.94,-.56,metal,"Air conditioner perched on the leaf");
  box(1.16,.54,.055,1.48,5.94,-.129,steel);
  for(let i=0;i<8;i++) box(.97,.028,.034,1.47,5.725+i*.061,-.085,metal);
  box(.23,.145,.042,1.88,6.13,-.076,cream);
  box(.15,.19,.18,1.99,5.64,-.91,steel);
  box(.081,.46,.076,2.02,5.44,-.94,steel);

  // Small street menu and a peel-colored litter bin on the sides, never
  // across the walk from the road to the window.
  box(.45,.09,.55,-3.55,.08,2.1,jade);
  box(.075,1.13,.075,-3.55,.63,2.10,deep);
  sign("OJ | ICE",1.07,.48,-3.55,1.31,2.14,"#23463b","#ffe3a3");
  round(.27,.65,9,3.61,.37,1.5,orange);
  round(.29,.10,9,3.61,.70,1.5,deep,.27);
  round(.17,.012,9,3.61,.759,1.5,recess);
  return group;
}
