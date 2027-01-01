import * as THREE from "three";
import { createPixelMaterial } from "../textures.js";
import { createGableEndWalls, createWorldBox } from "../geometry.js";

// A close-only child, not a second copy of the building. A boolean tag avoids
// Object3D cycles in editor cloning/serialization of userData.
export function createTrailerDetail(root) {
  const group = new THREE.Group();
  group.name = "TrailerCloseDetail";
  group.userData.trailerCloseDetail = true;
  root.add(group);
  return group;
}

export function trailerBox(root, w, h, d, material, x, y, z) {
  const mesh = createWorldBox(w, h, d, material);
  mesh.position.set(x,y,z);
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

// Gables have two solid roof slabs plus plain fascia, rather than multi-material
// boxes that dispatch a separate draw for all twelve roof faces.
export function trailerGable(root, {
  w,d,rise,x=0,y,z=0,wall,roof,trim,overX=.2,overZ=.2,thickness=.105
}) {
  const gable = createGableEndWalls(w-.015,d-.015,rise,wall);
  gable.position.set(x,y,z); root.add(gable);
  const run=d*.5+overZ;
  const angle=Math.atan2(rise,d*.5);
  const length=run/Math.cos(angle)+.065;
  const edge=y-overZ*Math.tan(angle);
  for(const side of [-1,1]){
    const slab=trailerBox(root,w+2*overX,thickness,length,roof,x,(edge+y+rise)/2+thickness*.4,z+side*run*.496);
    slab.rotation.x=side*angle;
    trailerBox(root,w+2*overX+.024,thickness*.97,.074,trim,x,edge+thickness*.30,z+side*run);
    for(const ex of [-1,1]){
      const verge=trailerBox(root,.069,thickness*.92,length,trim,x+ex*(w*.5+overX),slab.position.y,slab.position.z);
      verge.rotation.x=slab.rotation.x;
    }
  }
  trailerBox(root,w+2*overX+.045,.074,.115,trim,x,y+rise+.097,z);
}

// Painted/scratched sheet metal, not a pile of thin geometry for every seam.
// Two repeat bands are deliberately muted to avoid shimmer at map-view scale.
export function paintedTrailerMetal(color, seam, textures, {
  seed = 1, vertical = false, repeat = 3, aluminum = false, rough = false, fasteners = true
} = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = 128; canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = color; ctx.fillRect(0,0,128,64);
  const span = vertical ? 128 : 64;
  const step = vertical ? 16 : aluminum ? 22 : 11;
  for (let i = 0; i < span; i += step) {
    ctx.globalAlpha = .57; ctx.fillStyle = seam;
    if (vertical) ctx.fillRect(i,0,2,64); else ctx.fillRect(0,i,128,1);
    ctx.globalAlpha = aluminum ? .33 : .16; ctx.fillStyle = "#fff3da";
    if (vertical) ctx.fillRect(i+2,0,2,64); else ctx.fillRect(0,i+1,128,1);
    ctx.globalAlpha = 1;
  }
  let n = seed >>> 0;
  const rand = () => ((n = (Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
  for (let i = 0; i < (rough ? 104 : 60); i++) {
    const kind = rand();
    ctx.fillStyle = kind < .3 ? "#664632" : kind < .63 ? "#383b31" : "#fff4d9";
    ctx.globalAlpha = (rough ? .15 : .11) * rand();
    const x = rand()*128, y = rand()*64;
    ctx.fillRect(x,y,1+rand()*(rough ? 9 : 5),1+rand()*2);
  }
  // Paired pixels catch light at the fasteners. Only a few bleed rust.
  for (let seamAt = 0; fasteners && seamAt < span; seamAt += step) {
    for (let along = 6; along < (vertical ? 64 : 128); along += 16) {
      const x = vertical ? seamAt + 3 : along;
      const y = vertical ? along : seamAt + 3;
      if (rand() < (aluminum ? .07 : rough ? .38 : .19)) {
        ctx.fillStyle = "#904623";
        ctx.globalAlpha = .36;
        ctx.fillRect(x, y, 2, 3);
        ctx.globalAlpha = .23;
        ctx.fillRect(x, y + 3, 1, 1 + Math.floor(rand() * 5));
      }
      ctx.globalAlpha = .52;
      ctx.fillStyle = "#403e37";
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = "#fff0cf";
      ctx.fillRect(x, y + 1, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  const wash = ctx.createLinearGradient(0,0,0,64);
  wash.addColorStop(0,"rgba(45,40,31,0.14)");
  wash.addColorStop(.27,"rgba(45,40,31,0)");
  wash.addColorStop(.72,"rgba(45,40,31,0)");
  wash.addColorStop(1,"rgba(45,40,31,0.16)");
  ctx.fillStyle = wash; ctx.fillRect(0,0,128,64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, 1);
  textures.push(texture);
  return createPixelMaterial(texture);
}

// Cross sections along the trailer's length: [x, floorY, roofY, halfWidth].
// This uses 8 planes around each section; glazing and paint do not determine
// the profile. Partial-width end sections give period rounded end caps.
export function trailerShell(root, sections, z, shellMaterial, roofMaterial = shellMaterial) {
  const positions = [[],[]], uvs = [[],[]];
  const ring = (x, low, high, depth) => {
    const h = high-low;
    return [[x,low,z+depth*.82],[x,low+h*.14,z+depth],[x,high-h*.22,z+depth],[x,high-h*.05,z+depth*.72],
            [x,high-h*.05,z-depth*.72],[x,high-h*.22,z-depth],[x,low+h*.14,z-depth],[x,low,z-depth*.82]];
  };
  const rings = sections.map(section => ring(...section));
  const x0 = sections[0][0], length = sections.at(-1)[0]-x0;
  const low = Math.min(...sections.map(s=>s[1])), height = Math.max(...sections.map(s=>s[2]))-low;
  function triangle(mat, a, b, c, end = false) {
    for (const p of [a,b,c]) {
      positions[mat].push(...p);
      uvs[mat].push(end ? (p[2]-z)*.3+.5 : (p[0]-x0)/length,
        mat === 1 ? (p[2]-z)*.3+.5 : (p[1]-low)/height);
    }
  }
  for (let k=0;k<rings.length-1;k++) for (let j=0;j<8;j++) {
    const next=(j+1)%8, which=(j>=2&&j<=4&&roofMaterial!==shellMaterial)?1:0;
    // Keep the swept side normals facing out.
    triangle(which,rings[k][j],rings[k+1][j],rings[k+1][next]);
    triangle(which,rings[k][j],rings[k+1][next],rings[k][next]);
  }
  const a=rings[0], b=rings.at(-1);
  for (let j=1;j<7;j++) {
    triangle(0,a[0],a[j],a[j+1],true);
    triangle(0,b[0],b[j+1],b[j],true);
  }
  for (let i=0;i<positions.length;i++) {
    if (!positions[i].length) continue;
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(positions[i],3));
    geo.setAttribute("uv",new THREE.Float32BufferAttribute(uvs[i],2));
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,i===0?shellMaterial:roofMaterial);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
  }
}

// Window glass and sash read at middle distances; shades, curtain divisions,
// mitered sill and door hardware belong only to the close detail group.
export function trailerWindow(root, detail, x, y, z, w = .8, h = .7, ry = 0, shade = "#bdb29e") {
  const frame = new THREE.Group();
  const furniture = new THREE.Group();
  for (const [group,parent] of [[frame,root],[furniture,detail]]) {
    group.position.set(x,y,z);
    group.rotation.y=ry;
    parent.add(group);
  }
  const M=createPixelMaterial, box=trailerBox;
  box(frame,w+.08,h+.08,.046,M("#c5c0ad"),0,0,0);
  box(frame,w,h,.045,M("#222e30"),0,0,.019);
  box(frame,w-.055,h-.055,.032,M("#3c565a"),0,0,.037);
  box(frame,.038,h,.035,M("#a39f8b"),0,0,.049);
  box(furniture,w*.32,h*.71,.018,M(shade),-w*.24,-h*.02,.058);
  box(furniture,.026,h*.67,.022,M("#766f63"),-w*.33,-h*.02,.058);
  box(furniture,w*.37,.027,.015,M("#66868a"),w*.23,h*.27,.060);
  box(furniture,w+.12,.039,.105,M("#aaa793"),0,-h*.5-.035,.03);
}

export function trailerDoor(root, detail, x, y, z, color, ry=0, w=.74,h=1.84) {
  const door=new THREE.Group(), fittings=new THREE.Group(), M=createPixelMaterial, box=trailerBox;
  for (const [group,parent] of [[door,root],[fittings,detail]]) {
    group.position.set(x,y,z); group.rotation.y=ry; parent.add(group);
  }
  box(door,w+.11,h+.11,.075,M("#c9c3af"),0,0,0);
  box(door,w,h,.076,M(color),0,0,.022);
  box(door,w*.66,h*.29,.037,M("#2c4247"),0,h*.23,.064);
  box(fittings,w*.63,.023,.023,M("#a29e88"),0,h*.17,.090);
  box(fittings,w*.7,.033,.048,M("#9d9b85"),0,-h*.37,.065);
  box(fittings,.095,.085,.041,M("#423e35"),w*.4,-h*.03,.076);
  box(fittings,.072,.028,.067,M("#b7a675"),w*.38,-h*.03,.084);
  for(const hy of [-.31,.31]) box(fittings,.056,.116,.031,M("#a9a28d"),-w*.5,hy*h,.065);
}
