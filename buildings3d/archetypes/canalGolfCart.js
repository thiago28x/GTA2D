import * as THREE from "three";

function palette(hex) {
  return new THREE.MeshLambertMaterial({ color: hex, flatShading: true });
}

function add(parent, name, geometry, material, x = 0, y = 0, z = 0) {
  const part = new THREE.Mesh(geometry, material);
  part.name = name;
  part.position.set(x, y, z);
  part.castShadow = part.receiveShadow = true;
  parent.add(part);
  return part;
}

function post(parent, name, points, radius, material) {
  const [a, b] = points.map(p => new THREE.Vector3(...p));
  const offset = b.clone().sub(a);
  const center = a.clone().addScaledVector(offset, .5);
  const rod = add(parent, name, new THREE.CylinderGeometry(radius, radius, offset.length(), 6), material, ...center);
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), offset.normalize());
}

function octagon(x, z, cut, y) {
  return [[-x + cut,y,-z],[-x,y,-z + cut],[-x,y,z - cut],[-x + cut,y,z],
    [x - cut,y,z],[x,y,z - cut],[x,y,-z + cut],[x - cut,y,-z]];
}

function canopy(parent, trim, sand, faded) {
  const loops = [octagon(.58,.92,.14,.23), octagon(.65,.98,.16,.30), octagon(.56,.91,.15,.39)];
  const coords = [], mats = [];
  const tri = (a,b,c,slot) => { const start = coords.length / 3; coords.push(...a,...b,...c); mats.push([start,slot]); };
  for (let i=0; i<8; i++) {
    const j=(i+1)%8;
    for (let n=0;n<2;n++) {
      tri(loops[n][i],loops[n][j],loops[n+1][j],n);
      tri(loops[n][i],loops[n+1][j],loops[n+1][i],n);
    }
    tri(loops[2][i],loops[2][j],[0,.442,0],i%4===1?2:1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
  g.computeVertexNormals();
  for (const [start,slot] of mats) g.addGroup(start,3,slot);
  return add(parent,"Sun-bleached golf cart roof",g,[trim,sand,faded]);
}

function umbrella(parent, rose, red, ivory, roseTrim, metal) {
  const stand = new THREE.Group();
  stand.name = "Little drinks umbrella";
  stand.position.set(.34,.40,-.39);
  stand.rotation.set(.09, .08, -.14);
  parent.add(stand);
  post(stand,"Umbrella pole",[[0,-.03,0],[0,.76,0]],.018,metal);
  const r=.49, sectors=12;
  for (let i=0;i<sectors;i++) {
    const a=i/sectors*Math.PI*2,b=(i+1)/sectors*Math.PI*2;
    const p=[Math.cos(a)*r,.54,Math.sin(a)*r],q=[Math.cos(b)*r,.54,Math.sin(b)*r];
    const k=[Math.cos((a+b)/2)*r*1.015,.515,Math.sin((a+b)/2)*r*1.015];
    const xyz=[0,.775,0,...q,...k,0,.775,0,...k,...p];
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));
    g.computeVertexNormals();
    add(stand,"Striped umbrella panel",g,[rose,ivory,red,ivory][i%4]);
    const valance=new THREE.BufferGeometry();
    const down=[k[0],.472,k[2]];
    valance.setAttribute("position",new THREE.Float32BufferAttribute([...p,...k,...down,...k,...q,...down],3));
    valance.computeVertexNormals();
    add(stand,"Scalloped fringe",valance,i%2?ivory:roseTrim);
  }
  add(stand,"Umbrella ferrule",new THREE.CylinderGeometry(.023,.029,.037,8),roseTrim,0,.786,0);
}

function ripple(parent, x, z, rx, rz, a, b, color) {
  const vertices=[];
  let prev;
  for (let i=0;i<=7;i++) {
    const k=THREE.MathUtils.lerp(a,b,i/7);
    const v=[x+Math.cos(k)*rx,.008,z+Math.sin(k)*rz];
    if (prev) {
      vertices.push(...prev,...v, v[0]-Math.cos(k)*.043,.008,v[2]-Math.sin(k)*.043,
        ...prev,v[0]-Math.cos(k)*.043,.008,v[2]-Math.sin(k)*.043,prev[0]-(prev[0]-x)/rx*.043,.008,prev[2]-(prev[2]-z)/rz*.043);
    }
    prev=v;
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  const m=new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide});
  const part=add(parent,"Waterline ripple",g,m);
  part.castShadow=part.receiveShadow=false;
}

export function createCanalGolfCart() {
  const group=new THREE.Group();
  group.name="Half-submerged Golf Cart";
  const cart=new THREE.Group();
  cart.rotation.set(-.13,.19,-.22);
  group.add(cart);
  const trim=palette("#75674b"), sand=palette("#e4c886"), faded=palette("#f4d898");
  const rose=palette("#ed6b76"), roseTrim=palette("#9f3d53"), red=palette("#ce455c");
  const ivory=palette("#fff0ca"), metal=palette("#683c35"), aluminum=palette("#686f5d");
  canopy(cart,trim,sand,faded);
  // Only the canopy and tips of its rails break the surface. Everything below
  // is deliberate shallow-water silhouette, not a parked or driveable car.
  for (const x of [-.49,.49]) for (const z of [-.75,.74]) {
    post(cart,"Half-drowned roof rail",[[x,-.43,z+.10],[x,.27,z]],.031,aluminum);
    add(cart,"Roof mounting foot",new THREE.BoxGeometry(.105,.075,.122),trim,x,.231,z);
  }
  add(cart,"Submerged bench silhouette",new THREE.BoxGeometry(.86,.17,.54),trim,0,-.415,.06);
  add(cart,"Drowned base silhouette",new THREE.BoxGeometry(.94,.23,1.58),aluminum,0,-.55,-.03);
  umbrella(cart,rose,red,ivory,roseTrim,metal);
  ripple(group,0,0,.91,1.16,.1,1.37,"#70bbc2");
  ripple(group,0,0,.94,1.21,2.08,3.06,"#86cbd0");
  ripple(group,0,0,1.06,1.37,3.48,4.58,"#70bbc2");
  ripple(group,0,0,1.04,1.31,5.15,6.05,"#67b2bc");
  return group;
}
