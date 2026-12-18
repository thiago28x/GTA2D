import * as THREE from "three";

// Paint at the same density as the floors. Small objects get a few extra
// pixels for seams and labels. Keep textures local to the current room.
function paint(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rect = (color, x, y, width, height) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  draw(rect, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  return map;
}

const ink = "#261e38";
const cream = "#ffe2ad";
const css = color => "#" + color.toString(16).padStart(6, "0");

export class InteriorFinishes {
  constructor(type, skin) {
    this.type = type;
    this.skin = skin;
    this.maps = new Map();
    this.parts = [];
  }

  dispose() {
    for (const map of this.maps.values()) map.dispose();
  }

  coat(mesh, key, draw, density = 16) {
    const { width, height } = mesh.geometry.parameters;
    const w = Math.round(width * density);
    const h = Math.round(height * density);
    const id = [key, w, h].join("/");
    if (!this.maps.has(id)) this.maps.set(id, paint(w, h, draw));
    mesh.material.color.set(0xffffff);
    mesh.material.map = this.maps.get(id);
    if (mesh.material.isMeshLambertMaterial) mesh.material.emissiveMap = mesh.material.map;
    return mesh;
  }

  wall(mesh, side = false) {
    const { wall, trim } = this.skin;
    const brick = this.type === "bar" || this.type === "ammuNation";
    // Sample the edge color on the thin top and end faces, avoiding
    // a compressed copy of the entire wall pattern on the cutaway.
    const uv = mesh.geometry.attributes.uv;
    for (let i = 0; i < 16; i++) uv.setXY(i, .5, .99);
    // Use the long dimension for side wall UVs.
    if (side) mesh.rotation.y = Math.PI / 2;
    return this.coat(mesh, "wall", (r, w, h) => {
      r(css(wall), 0, 0, w, h);
      const step = brick ? 5 : 8;
      for (let y = 0; y < h; y += step) {
        r("#24193930", 0, y, w, 1);
        for (let x = brick && y % 10 ? -6 : 0; x < w; x += brick ? 12 : 8) {
          r("#24193930", x, y, 1, step);
          r("#ffdfae30", x + 1, y + 1, 5, 1);
          if ((x + y) % 7 === 0) r("#34234218", x + 1, y + 1, 7, step - 1);
        }
      }
      r(css(trim), 0, h - 15, w, 15);
      r("#261a3b88", 0, h - 13, w, 13);
      for (let x = 0; x < w; x += 7) {
        r("#21163088", x, h - 12, 1, 10);
        r("#fff1d029", x + 1, h - 12, 1, 10);
      }
      r(ink, 0, h - 2, w, 2);
      r(ink, 0, 0, w, 2);
      r(css(trim), 0, 2, w, 3);
      r(cream, 0, 3, w, 1);
      // The exposed cutaway edge should read as a single coping strip.
      r(css(trim), 0, 0, w, 1);
    });
  }

  counter(mesh) {
    const wood = ["surf", "bar", "barber"].includes(this.type);
    return this.coat(mesh, "counter", (r,w,h) => {
      r(wood ? "#885037" : css(this.skin.trim), 0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        r("#28183788", x, 0, 1, h);
        r("#ffebbc55", x + 1, 2, 1, h - 4);
        r("#311a3655", x + 3, 5, 11, 1);
        r(ink, x + 6, 3, 5, 2);
        r(cream, x + 6, 3, 4, 1);
        if (wood) {
          r("#562d36", x + 4, 8, 6, 1);
          r("#bd7651", x + 8, 9, 5, 1);
        }
      }
      r(ink, 0, 0, w, 2);
      r(ink, 0, h - 2, w, 2);
      r(cream, 0, h - 3, w, 1);
    });
  }

  cushion(mesh, color) {
    return this.coat(mesh, color, (r,w,h) => {
      r(css(color), 0, 0, w, h);
      for (let x = 0; x < w; x += 8) {
        r("#29152966", x, 0, 1, h);
        r("#ffb19544", x + 1, 1, 1, h - 2);
      }
      r("#ffcb9855", 0, 1, w, 1);
      r("#25183277", 0, h - 2, w, 2);
    }, 20);
  }

  package(mesh, color) {
    return this.coat(mesh, color, r => {
      r(css(color), 0, 0, 10, 10);
      r("#fff0c9", 1, 2, 8, 4);
      r(css(color), 3, 3, 4, 2);
      r("#41274288", 0, 8, 10, 2);
      r(cream, 2, 7, 3, 1);
    }, 24);
  }

  glass(mesh) {
    mesh.castShadow = false;
    mesh.material.transparent = true;
    mesh.material.opacity = 0.19;
    mesh.material.depthWrite = false;
    const {width:w, height:h, depth:d} = mesh.geometry.parameters;
    const {x,y,z} = mesh.position;
    for (const sign of [-1, 1]) {
      this.part(w, .045, .045, 0x83b5c6, x, y+h/2, z+sign*d/2);
      this.part(.045, .045, d, 0xcbecee, x+sign*w/2, y+h/2, z);
      for (const edge of [-1, 1]) this.part(.04, h, .04, 0x6993aa, x+sign*w/2, y, z+edge*d/2);
    }
    return mesh;
  }

  // Batch small trim and prop details into a single draw call.
  part(w, h, d, color, x, y, z) {
    this.parts.push({w,h,d,color,x,y,z});
  }

  lamp(group, position) {
    const light = new THREE.PointLight(0xffb467, 2.4, 3.6, 1.5);
    light.position.copy(position);
    light.position.y -= .18;
    group.add(light);
  }

  poster(group, x, side) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.65, .05), new THREE.MeshBasicMaterial());
    panel.position.set(x, 1.54, -4.39);
    const sunset = this.type === "surf" || (this.type === "bar" && side < 0);
    this.coat(panel, "print" + side, (r,w,h) => {
      r(ink, 0, 0, w, h);
      r(cream, 1, 1, w-2, h-2);
      r("#322346", 2, 2, w-4, h-4);
      if (sunset) {
        const sky = side < 0 ? ["#7e396d","#c34d79","#fa7064","#ffb466"] :
          ["#34619c","#299ca8","#6cdaca","#ffcf87"];
        sky.forEach((c,i) => r(c, 2, 2+i*3, 19, 3));
        for (let y = -4; y <= 4; y++) {
          const d = Math.round(Math.sqrt(19-y*y));
          r("#ffeb9b", 12-d, 9+y, d*2+1, 1);
        }
        for (let i = 0; i < 5; i++) {
          r(sky[1], 2, 14+i*2, 19, 1);
          r(sky[3], 9+i%3, 14+i*2, 6-i, 1);
          r(ink, 2, 13+i, 2+i*2, 1);
        }
      } else if (this.type === "barber") {
        for (let y = 5; y < 20; y++) {
          r(cream, 7, y, 9, 1);
          for (let i = 0; i < 9; i++) {
            const band = (i + y) % 10;
            if (band < 3 || band > 6) r(band < 3 ? "#f45760" : "#558ce4", 7+i, y, 1, 1);
          }
        }
        for (const y of [4,20]) r("#efb663", 6, y, 11, 2);
      } else if (this.type === "diner" || this.type === "donut") {
        // A steaming cup with a stepped handle and saucer.
        const cup = this.type === "donut" ? "#ff76b0" : "#ff5257";
        r(cup, 6, 10, 10, 7);
        r(cup, 8, 17, 6, 1);
        r(cream, 6, 10, 10, 1);
        r(cream, 16, 11, 3, 1);
        r(cream, 18, 12, 1, 3);
        r(cream, 16, 15, 3, 1);
        r(cream, 4, 19, 15, 1);
        for (const x of [9,12]) {
          r(cream, x, 7, 1, 2);
          r(cream, x+1, 5, 1, 2);
        }
      } else {
        const color = this.type === "bar" ? "#ff499e" : css(this.skin.trim);
        // Concentric neon target / vinyl record.
        for (let y = -7; y <= 7; y++) {
          for (let x = -7; x <= 7; x++) {
            const radius = Math.round(Math.hypot(x,y));
            if ([7,4,1,0].includes(radius)) r(radius === 4 ? cream : color, 11+x, 11+y, 1, 1);
          }
        }
        r(color, 5, 21, 13, 1);
      }
    });
    group.add(panel);
  }

  decorate(group) {
    const part = this.part.bind(this);
    const metal = 0xa2adbb;
    const dark = 0x272239;
    const gold = 0xffbc60;
    const paper = 0xffefcf;
    // Edge caps and inset skirting.
    for (const s of [-1,1]) {
      part(.34, .065, 9.6, dark, s*6.15, 2.63, 0);
      part(.08, .16, 9, dark, s*5.97, .08, 0);
      part(.08, .065, 9, this.skin.trim, s*5.97, .96, 0);
      if (this.type !== "grocery" && !(this.type === "donut" && s < 0)) this.poster(group, s*5.1, s);
    }
    part(12, .065, .34, dark, 0, 2.63, -4.65);
    if (this.type === "bar") {
      for (const s of [-1,1]) {
        const neon = new THREE.Mesh(
          new THREE.BoxGeometry(3.57, .09, .095),
          new THREE.MeshBasicMaterial({color: s < 0 ? 0xff538e : 0x67dfff}),
        );
        neon.position.set(s*1.8, 1.11, -2.845);
        group.add(neon);
        const light = new THREE.PointLight(s < 0 ? 0xff347c : 0x4354ff, 6, 4, 1.4);
        light.position.set(s*2.25, 1.8, -3.18);
        group.add(light);
        for (const z of [.35, 1.48]) {
          part(.27,.025,.27, paper, s*4.35,.838,z);
          part(.145,.24,.145, gold, s*4.35,.97,z);
          part(.15,.04,.15, paper, s*4.35,1.1,z);
        }
      }
    }
    if (this.type === "barber") {
      for (const x of [-4.25,-2.4,0,2.4,4.25]) {
        part(.09,1.2,.1,dark,x,1.75,-4.35);
        for (const y of [1.35,1.75,2.15]) part(.095,.095,.05,paper,x,y,-4.27);
      }
      for (const x of [-3.6,-1.2,1.2,3.6]) {
        part(.5,.22,.18,0x522035,x,1.71,-.12);
        part(.62,.06,.25,metal,x,.22,-1.18);
        part(.09,.08,.45,dark,x,.2,-.95);
      }
    }
    if (this.type === "grocery") {
      for (const x of [-4.9,4.9]) {
        part(.07,1.6,.05,dark,x,1.1,-2.88);
        for (const dx of [-.1,.1]) part(.05,.44,.08,metal,x+dx,1,-2.83);
        for (const y of [.6,1.1,1.6]) part(1.6,.055,.04,paper,x,y,-2.89);
      }
      for (const x of [-3.4,3.4]) {
        for (const y of [.13,.42]) part(1.12,.055,.92,0x6d3c36,x,y,3.3);
        part(.4,.21,.03,paper,x,.35,3.78);
      }
    }
    if (this.type === "surf") {
      for (const x of [-2.2,2.2]) {
        for (let i=0; i<6; i++) {
          const z = -.55+i*.46;
          part(.51,.08,.15,paper,x,1.17,z);
          part(.13,.12,.15,dark,x,1.47,z);
        }
      }
      for (const x of [-4.9,4.9]) {
        for (let i=0; i<5; i++) {
          const z = -1.35+i*.78;
          part(.18,.1,.5,paper,x,1.18,z);
          part(.18,.055,.5,dark,x,1.05,z);
        }
      }
    }
    if (this.type === "ammuNation") {
      for (const x of [-3.6,3.6]) {
        for (const dx of [-.28,.28]) part(.08,1.07,.82,dark,x+dx,.54,3.3);
        part(.26,.13,.04,gold,x,.35,3.72);
      }
      for (const y of [1.1,1.3,1.5]) part(.73,.085,.05,0x222934,0,y,1.83);
    }
    if (this.type === "diner" || this.type === "donut") {
      for (const x of [-2.4,0,2.4]) {
        for (const s of [-1,1]) {
          part(.5,.45,.09,this.type === "diner" ? 0x256779 : 0xbe416a,x,.68,.9+s*1.05);
          part(.51,.05,.1,paper,x,.91,.9+s*1.05);
        }
        part(.18,.22,.18,0xbe423a,x-.24,.95,.8);
        part(.19,.03,.19,paper,x-.24,1.07,.8);
        part(.13,.02,.13,0x552e34,x-.24,1.09,.8);
      }
      if (this.type === "diner") {
        for (const x of [-4.9,4.9]) {
          for (const z of [-1.2,1.4]) {
            part(.12,.27,.12,0xc52e39,x,.96,z-.18);
            part(.12,.24,.12,gold,x,.95,z+.02);
            part(.07,.06,.07,paper,x,1.12,z-.18);
          }
        }
      } else {
        for (const x of [-4.9,4.9]) {
          part(1.82,.12,.92,0xe85385,x,.85,-3.4);
          part(.7,.22,.05,paper,x,.55,-2.94);
        }
      }
    }
  }

  build(group) {
    const batch = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), this.parts.length);
    this.parts.forEach(({w,h,d,color,x,y,z}, i) => {
      batch.setMatrixAt(i, new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
      batch.setColorAt(i, new THREE.Color(color));
    });
    batch.receiveShadow = true;
    group.add(batch);
  }
}
