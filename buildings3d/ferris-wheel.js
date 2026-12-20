import * as THREE from "three";
import { FERRIS_DECK as site, PIER_DECK_Y } from "../shared/island-math.js";

const radius = 6.1, count = 16, turn = Math.PI * 2;
const ivory = "#fff1ce", teal = "#167a83", navy = "#243851", gold = "#ffbd45";
const paints = ["#e34939", "#12a998", "#ffb224", "#4280cd", "#ed6383", "#38b6ca", "#f27632", "#9255ae"];

// Bake rigid pieces together so a detailed cabin is still one draw call.
function assembly(material) {
  const positions = [], normals = [], colors = [], indices = [];
  function part(g, color, x, y, z) {
    const start = positions.length / 3, tint = new THREE.Color(color);
    const {position, normal} = g.attributes;
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i)+x, position.getY(i)+y, position.getZ(i)+z);
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colors.push(tint.r, tint.g, tint.b);
    }
    for (const index of g.index.array) indices.push(start + index);
    g.dispose();
  }
  function box(x,y,z,w,h,d,color) {
    part(new THREE.BoxGeometry(w,h,d), color,x,y,z);
  }
  function bar(a,b,r,color) {
    const delta = new THREE.Vector3().subVectors(b,a);
    const g = new THREE.CylinderGeometry(r,r,delta.length(),8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
    part(g,color,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
  }
  function finish(name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    const mesh = new THREE.Mesh(g,material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return {part,box,bar,finish, indexCount: () => indices.length};
}

function gondola(material,paint) {
  const {box,bar,finish,indexCount} = assembly(material);
  const V = THREE.Vector3;
  for (const s of [-1,1]) {
    bar(new V(0,0,0),new V(s*.43,-.38,0),.045,navy);
    for (const x of [-.52,0,.52]) box(x,-.74,s*.66,.046,.54,.045,ivory);
    box(.28,-.62,s*.663,.38,.055,.014,"#7cc2d2");
    box(0,-1.23,s*.651,.38,.35,.04,ivory);
    box(0,-1.23,s*.678,.29,.27,.022,paint);
    box(.09,-1.17,s*.699,.075,.035,.025,gold);
    box(s*.55,-.74,0,.04,.54,.05,ivory);
    box(0,-.48,s*.69,1.14,.065,.06,paint);
  }
  box(0,-.38,0,1.24,.13,1.48,ivory);
  box(0,-.29,0,.78,.06,1.04,paint);
  box(0,-1,0,1.17,.08,1.39,ivory);
  box(0,-1.23,0,1.12,.39,1.29,paint);
  box(0,-1.46,0,1.03,.07,1.21,navy);
  // Keep glass separate so the painted shell and window frames stay dark.
  const glassStart = indexCount();
  box(0,-.74,0,1.08,.52,1.26,"#203953");
  for (const s of [-1,1]) box(0,-.74,s*.639,.98,.49,.035,"#284761");
  const cabin = finish("Ferris gondola");
  cabin.geometry.addGroup(0,glassStart,0);
  cabin.geometry.addGroup(glassStart,indexCount()-glassStart,1);
  return cabin;
}

export function buildFerrisWheel() {
  const material = new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
  const V = THREE.Vector3;
  const wheel = new THREE.Group();
  wheel.name = "Bayside wheel";
  wheel.position.set(site.wheelX,PIER_DECK_Y + radius + 2.12,0);
  const stand = assembly(material), rim = assembly(material);
  const floor = -radius - 2.12;
  const point = (a,r,z) => new V(Math.cos(a)*r,Math.sin(a)*r,z);
  for (const side of [-1,1]) {
    const z = side * 1.05;
    for (const foot of [-1,1]) {
      const x = foot * site.footX;
      stand.box(x,floor+.15,side*site.footZ,.94,.3,.86,navy);
      stand.box(x,floor+.41,side*site.footZ,.68,.24,.62,teal);
      stand.bar(new V(x,floor+.44,side*site.footZ),new V(0,0,side*1.65),.18,ivory);
    }
    stand.bar(new V(-2.96,floor+1.64,side*2.09),new V(2.96,floor+1.64,side*2.09),.085,teal);
    stand.bar(new V(0,0,side*1.53),new V(0,0,side*1.89),.63,teal);
    stand.bar(new V(0,0,side*1.89),new V(0,0,side*2),.43,gold);
    for (const [r,t,c] of [[radius,.096,ivory],[radius-.46,.06,teal],[radius*.56,.055,gold]]) {
      rim.part(new THREE.TorusGeometry(r,t,8,96),c,0,0,z);
    }
    for (let i=0;i<count;i++) {
      const a = i*turn/count, next = (i+1)*turn/count;
      const pivot = point(a,radius,z);
      rim.bar(new V(0,0,z),pivot,.055,ivory);
      rim.bar(point(a,radius*.56,z),point(next,radius-.46,z),.036,teal);
      rim.bar(pivot,point((a+next)/2,radius-.46,z),.042,gold);
      rim.bar(point((a+next)/2,radius-.46,z),point(next,radius,z),.042,gold);
      rim.bar(pivot,point(a,radius,side*1.21),.16,paints[i%paints.length]);
      if (side === 1) rim.bar(pivot,point(a,radius,-z),.078,navy);
    }
  }
  rim.bar(new V(0,0,-1.6),new V(0,0,1.6),.36,navy);
  const rotor = rim.finish("Ferris rotor");
  rotor.userData.ferrisRotor = true;
  const cabins = paints.map(c=>gondola(material,c));
  const glass = material.clone();
  glass.emissive.set("#ffcf83");
  glass.emissiveIntensity = 0;
  for (let i=0;i<count;i++) {
    const cabin = cabins[i%paints.length].clone();
    if (Math.random() < .65) cabin.material = [material,glass];
    cabin.position.copy(point(i*turn/count,radius,0));
    rotor.add(cabin);
  }
  wheel.add(stand.finish("Ferris frame"),rotor);
  return wheel;
}

// Static city batching freezes transforms. Only refresh this moving subtree.
export function createFerrisAnimation(root) {
  const rotors = [];
  root.traverse(obj=>{ if (obj.userData.ferrisRotor) rotors.push(obj); });
  return (now, lampFactor = 0) => {
    const angle = (now % 68000) * turn / 68000;
    for (const rotor of rotors) {
      rotor.rotation.z = angle;
      rotor.updateMatrix();
      rotor.matrixWorld.multiplyMatrices(rotor.parent.matrixWorld,rotor.matrix);
      for (const cabin of rotor.children) {
        if (Array.isArray(cabin.material)) cabin.material[1].emissiveIntensity = lampFactor;
        cabin.rotation.z = -angle;
        cabin.updateMatrix();
        cabin.matrixWorld.multiplyMatrices(rotor.matrixWorld,cabin.matrix);
      }
    }
  };
}
