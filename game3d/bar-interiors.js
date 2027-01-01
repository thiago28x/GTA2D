import * as THREE from "three";
import {BAR_COUNTER_SURFACE_Y} from "../shared/bar-layouts.js";
import { parrot, anchorBadge } from "../buildings3d/bar-emblems.js";
import { createSignLettering } from "../buildings3d/world-sign.js";
import { barFloor } from "./bar-floor.js";
import { buildArcadeCabinet, buildArcadeScreens, workshopArcadePainter } from "./arcade-cabinet.js";
import { ARCADE_CABINET_SIZE } from "../shared/arcade-cabinets.js";

const ink = 0x24192e, timber = 0x593032, brass = 0xe09647, ivory = 0xffebc1;
const red = 0xce3e3a, jade = 0x18796d, cyan = 0x56f0fc, pink = 0xff4486;
const styles = {
  tikiBar: { wall:0x995534, trim:0x603032, face:0xc07c3c, top:0x67312d, seat:red, light:0xffb438 },
  neonBar: { wall:0x3e253e, trim:0x181428, face:0x602449, top:0x272238, seat:0xb32d60, light:pink },
  fishBar: { wall:0x447577, trim:0x342933, face:0x23696a, top:0xb16f42, seat:0xb94232, light:0xffdb8b },
};

// Keep the many little pieces of a bar in a few batches. Fixture coordinates
// are local to their footprint, including on the sloping sides of the hut.
class Workshop {
  constructor(group) {
    this.group = group;
    this.batches = new Map();
    this.at(0,0);
  }

  at(x,z,angle=0) {
    this.frame = new THREE.Matrix4().makeRotationY(angle).setPosition(x,0,z);
  }

  worldPos(x,y,z) {
    return new THREE.Vector3(x,y,z).applyMatrix4(this.frame);
  }

  part(shape, x,y,z, w,h,d, color, ry=0, rz=0, rx=0) {
    if (!this.batches.has(shape)) this.batches.set(shape, []);
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,"YXZ"));
    matrix.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z).premultiply(this.frame);
    this.batches.get(shape).push({matrix,color});
  }

  // Record just the pieces that move. Tank fish and equalizer bars use
  // small dedicated instance buffers so their updates skip static scenery.
  finish() {
    const animated = [];
    for (const [shape, parts] of this.batches) {
      const geometry = shape === "round" || shape === "litRound" ? new THREE.CylinderGeometry(.5,.5,1,12)
        : shape === "ball" || shape === "fish" ? new THREE.SphereGeometry(.5,10,7) : new THREE.BoxGeometry();
      const lit = shape === "lit" || shape === "litRound" || shape === "meter";
      const material = lit ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial();
      const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
      parts.forEach(({matrix,color},i) => {
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,new THREE.Color(color));
      });
      mesh.castShadow = mesh.receiveShadow = !lit;
      if (["fish","tail","meter"].includes(shape)) {
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        animated.push({mesh,shape,parts});
      }
      this.group.add(mesh);
    }
    const m = new THREE.Matrix4();
    if (!animated.length) return null;
    return (time) => {
      for (const {mesh,shape,parts} of animated) {
        for (let i=0; i<parts.length; i++) {
          m.copy(parts[i].matrix);
          if (shape === "meter") {
            const scale = .66 + .32*Math.sin(time*6+i*4);
            m.elements[13] -= m.elements[5]*(1-scale)/2;
            m.elements[5] *= scale;
          } else {
            const n = shape === "tail" ? i : Math.floor(i/2);
            m.elements[12] += .135*Math.sin(time*1.3+n*1.4);
            m.elements[13] += .06*Math.cos(time*2+n*1.4);
          }
          mesh.setMatrixAt(i,m);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
  }
}

function createGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  grad.addColorStop(0.0, "rgba(255,255,255,1)");
  grad.addColorStop(0.32, "rgba(255,245,220,0.55)");
  grad.addColorStop(0.68, "rgba(255,200,130,0.16)");
  grad.addColorStop(1.0, "rgba(255,160,80,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  return texture;
}

function stampJukebox(shop, w, trim, c, isJukebox = true) {
  const sides = [-1, 1];
  const box = (x,y,z,bw,bh,bd,color,ry=0,rz=0) => shop.part("box",x,y,z,bw,bh,bd,color,ry,rz);
  const glow = (x,y,z,bw,bh,bd,color) => shop.part("lit",x,y,z,bw,bh,bd,color);
  const disc = (x,y,z,r,bh,color) => shop.part("round",x,y,z,r*2,bh,r*2,color);
  box(0,1,-.12,w,2,.74,ink);
  box(0,.61,.11,w,1.22,.77,0x383353);
  box(0,2.04,-.02,w+.04,.22,.97,trim);
  glow(0,2.06,.48,w-.13,.112,.04,c);
  glow(0,1.59,.27,w-.17,.61,.05,c);
  box(0,1.59,.31,w-.25,.53,.05,0x10142d);
  for (let i=-2;i<=2;i++) {
    const h = .11+((i+3)*7%5)*.067;
    shop.part("meter",i*.122,1.36+h/2,.344,.07,h,.02,i%2?pink:cyan);
  }
  for (const s of sides) {
    glow(s*(w/2-.06),.68,.52,.058,1.09,.05,c);
    disc(s*.19,1.26,.406,.08,.083,s<0?red:cyan);
    glow(s*(w/2-.026),1.94,-.11,.051,.088,.79,c);
    glow(s*(w/2-.026),1.33,.21,.051,1.28,.075,c);
  }
  if (isJukebox) {
    for (let i=0;i<6;i++) box(0,.33+i*.118,.516,.79,.048,.076,brass);
    glow(0,2.21,0,.87,.12,.67,pink);
  }
}

export function buildJukebox(group, x, z, angle = 0, trim = 0x4a3a30) {
  const shop = new Workshop(group);
  shop.at(x, z, angle);
  stampJukebox(shop, 1.35, trim, brass, true);
  const p = shop.worldPos(0, 1.65, 0.75);
  const lamp = new THREE.PointLight(0xff6b9d, 4.5, 4.2, 1.5);
  lamp.position.copy(p);
  group.add(lamp);
  return shop.finish();
}

export function buildBar(type, plan, group) {
  const map = barFloor(type,plan,group);
  const emblems = [];
  const flickers = [];
  const style = styles[type];
  const tiki = type === "tikiBar", neon = type === "neonBar";
  const glowTex = tiki ? createGlowTexture() : null;
  if (glowTex) emblems.push(glowTex);
  // Gentle fill keeps dark hair and dark clothes legible under the cutaway.
  group.add(tiki
    ? new THREE.HemisphereLight(0xb382c4, 0x45264c, .56)
    : new THREE.HemisphereLight(0xffe8ce, 0x875a93, neon ? .42 : .55));
  const shop = new Workshop(group);
  const box = shop.part.bind(shop,"box");
  const glow = shop.part.bind(shop,"lit");
  const ball = shop.part.bind(shop,"ball");
  const disc = (x,y,z,d,h,c) => shop.part("round",x,y,z,d,h,d,c);
  const sides = [-1,1];

  function light(x,y,z,color,power,reach,flicker = 0) {
    const lamp = new THREE.PointLight(color,power,reach,1.65);
    lamp.position.copy(shop.worldPos(x,y,z));
    group.add(lamp);
    if (flicker) flickers.push({ lamp, base: power, amp: flicker, phase: flickers.length * 2.1 });
    return lamp;
  }
  function halo(x,y,z,color,size,opacity = .42,flicker = 0) {
    if (!glowTex) return null;
    const mat = new THREE.SpriteMaterial({
      map: glowTex,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(shop.worldPos(x,y,z));
    sprite.scale.set(size, size, 1);
    sprite.layers.set(1);
    group.add(sprite);
    if (flicker) flickers.push({ sprite, base: size, amp: flicker, phase: flickers.length * 1.7 });
    return sprite;
  }
  function lettering(text,x,y,z,w,h,color) {
    const label = createSignLettering(text,w,h,{color,depth:0});
    label.position.set(x,y,z);
    group.add(label);
  }
  function emblem(mesh,x,y,z,scale) {
    mesh.position.set(x,y,z);
    mesh.scale.setScalar(scale);
    emblems.push(mesh.material.map);
    group.add(mesh);
  }

  // The local +Z of each wall points inside. Cut away the viewer-facing
  // edges and split the entry at the exact position of the exit ring.
  for (const {x,z,length,angle,kind} of plan.walls) {
    shop.at(x,z,angle);
    const height = kind === "entry" || kind === "low" ? .63 : kind === "rail" ? .83 : tiki && angle !== 0 ? 1.22 : 2.85;
    function section(left,right) {
      const span = right-left, mid = (left+right)/2;
      box(mid,height/2,-.12,span+.04,height,.24,style.wall);
      box(mid,.13,-.01,span,.22,.12,style.trim);
      box(mid,height,-.12,span+.08,.12,.34,style.trim);
      const step = tiki ? .25 : .5;
      for (let i=left+.12; i<right; i+=step) {
        box(i,height/2,-.008,.045,height,.05,style.trim);
      }
      box(mid,height*.68,.012,span,.11,.1,style.trim);
      glow(mid,height-.105,.018,span,.047,.043,neon && angle !== 0 ? cyan : style.light);
    }
    if (kind === "entry") {
      const gap = x-plan.exit.x;
      section(-length/2,gap-1.2);
      section(gap+1.2,length/2);
      for (const side of sides) {
        const px = gap+side*1.26;
        box(px,.4,-.1,.16,.8,.34,brass);
        if (tiki) {
          // Petite brass post lantern flanking the entrance rug.
          box(px,.83,-.1,.21,.05,.21,ink);
          glow(px,.95,-.1,.15,.19,.15,0xffcb6b);
          box(px,1.07,-.1,.23,.05,.23,ink);
          box(px,1.12,-.1,.12,.05,.12,brass);
          halo(px,.95,-.06,0xffa648,.76,.40);
          light(px,1.15,.36,0xff9a42,2.8,5.0);
        }
      }
    } else section(-length/2,length/2);
    if (neon) {
      glow(0,height+.076,-.12,length,.035,.065,kind ? 0xe44078 : 0x229bbf);
    }
    if (tiki) {
      for (const u of (kind === "entry" ? [-length/2] : [-length/2,0])) {
        const high = kind && Math.abs(x+u*Math.cos(angle)) < 6 ? 1.34 : 3.05;
        disc(u,high/2,-.12,.26,high,timber);
        for (const y of [.24,high-.14]) disc(u,y,-.12,.28,.1,brass);
      }
      if (!kind) {
        const bulbPalette = [0xfff0c4, 0xff9e3b, 0xff7548, 0x7df2c8];
        for (let i=0; i<13; i++) {
          const t = (i+.5)/13, u = (t-.5)*length;
          const y = 2.92-.32*Math.sin(2*Math.PI*t)**2;
          const bulbColor = bulbPalette[i%bulbPalette.length];
          box(u,y,0,length/13+.025,.036,.046,ink,0,-.28*Math.sin(4*Math.PI*t));
          glow(u,y-.086,0,.115,.165,.116,bulbColor);
          halo(u,y-.086,.04,bulbColor,.58,.38);
        }
        if (angle !== 0) {
          light(0,2.46,.65,0xff9a40,4.2,6.4);
        }
      }
    }
  }

  function drink(x,y,z,i=0) {
    disc(x,y+.013,z,.295,.026,ivory);
    disc(x,y+.145,z,.18,.24,[0xf18627,0x9b284c,0x32af98][i%3]);
    disc(x,y+.276,z,.194,.04,0xffdc83);
    if (tiki) {
      box(x+.04,y+.38,z,.025,.27,.03,ivory,0,-.22);
      disc(x+.08,y+.51,z,.24,.048,[pink,cyan,red][i%3]);
    }
  }
  function plate(x,y,z) {
    disc(x,y+.03,z,.55,.054,0x8ebfc1);
    disc(x,y+.064,z,.46,.035,ivory);
    ball(x,y+.125,z,.36,.13,.2,0xe76437);
    ball(x-.14,y+.128,z-.1,.13,.104,.13,0xb0cc41);
  }
  function pendant(x,y,z,c) {
    box(x,y+.43,z,.04,.83,.04,ink);
    disc(x,y+.16,z,.28,.15,brass);
    disc(x,y,z,.68,.24,c);
    if (tiki) shop.part("litRound",x,y,z,.695,.085,.695,0xffb14c);
    disc(x,y-.142,z,.72,.07,ink);
    if (tiki) {
      shop.part("litRound",x,y-.19,z,.46,.1,.46,0xffe8a8);
      halo(x,y-.21,z,0xffb14c,1.35,.50);
    } else {
      glow(x,y-.19,z,.46,.1,.46,0xffdb8e);
    }
  }

  for (const [kind,x,z,w,d,angle,variant] of plan.fixtures) {
    shop.at(x,z,angle);
    switch (kind) {
      case "counter": {
        box(0,.55,0,w,1.1,d,style.face);
        box(0,.16,0,w,.2,d+.04,style.trim);
        for (let i=-w/2+.1; i<w/2; i += tiki ? .17 : .43) {
          box(i,.61,d/2,.056,.78,.044,tiki?0xefad58:style.trim);
        }
        box(0,BAR_COUNTER_SURFACE_Y-.095,0,w+.08,.19,d+.15,style.top);
        glow(0,1.015,d/2+.045,w,.055,.05,style.light);
        box(0,1.194,d/2+.077,w,.035,.045,neon?cyan:brass);
        box(0,.29,d/2+.12,w,.055,.065,brass);
        if (w>3) {
          for (const side of sides) {
            drink(side*w*.33,1.23,.19,side+1);
            if (!tiki && !neon) plate(side*w*.22,1.23,-.05);
          }
          box(w*.39,1.33,-.14,.47,.2,.33,ink);
          glow(w*.39,1.44,-.14,.32,.025,.19,cyan);
        } else if (tiki) drink(0,1.23,0,1);
        break;
      }
      case "shelf":
        box(0,.485,0,w,.97,d,style.trim);
        for (let j=0;j<2;j++) {
          const y=.99+j*.47;
          box(0,y,0,w,.085,d,ink);
          glow(0,y,.295,w,.048,.044,j?style.light:0xffb045);
          for (let i=0; i<17;i++) {
            const u = (i-8)*w/18;
            const color = [0xb43352,0x23956a,0xff912c,0x379cc1,0x762245][(i+2*j)%5];
            const h = .23+(i%3)*.035;
            disc(u,y+.05+h/2,0,.145,h,color);
            disc(u,y+.085+h,0,.072,.13,color);
            box(u,y+.18,.073,.107,.09,.025,ivory);
          }
        }
        break;
      case "stool":
        disc(0,.067,0,.49,.115,ink);
        disc(0,.39,0,.115,.67,neon?0x92849a:timber);
        disc(0,.25,0,.32,.055,brass);
        // Slim step ring: shorter stylized rigs rest their toes beneath the counter.
        disc(0,.59,0,.47,.048,style.trim);
        disc(0,.72,0,w,.085,style.trim);
        disc(0,.808,0,w-.04,.12,style.seat);
        disc(0,.876,0,w-.15,.024,tiki?0xfe7740:neon?0xe75684:0xe27247);
        break;
      case "drum":
        disc(0,.43,0,.78,.8,style.trim);
        for (const y of [.18,.69]) disc(0,y,0,.81,.08,brass);
        disc(0,.88,0,w,.16,timber);
        disc(0,.971,0,w-.14,.042,tiki?0xe9974b:0xc68551);
        for (const side of sides) drink(side*.32,1,side*.13,side+1);
        if (tiki) {
          // Warm hurricane votive candle in the center of each barrel table.
          disc(0,1.005,-.05,.22,.03,brass);
          shop.part("litRound",0,1.09,-.05,.16,.15,.16,0xe87a2c);
          glow(0,1.16,-.05,.07,.10,.07,0xfff0b0);
          halo(0,1.16,-.05,0xff9a3c,.84,.48,.05);
          light(0,1.34,-.05,0xff8830,2.8,4.0,.06);
        } else {
          plate(0,1,-.26);
        }
        break;
      case "palm":
        disc(0,.29,0,.69,.57,0xa64230);
        disc(0,.55,0,.83,.135,0xe87545);
        disc(0,.63,0,.7,.04,ink);
        disc(0,.99,0,.17,.79,timber);
        for (let i=0;i<9;i++) {
          const a=i*2.4;
          box(.34*Math.cos(a),1.39+i%3*.14,-.34*Math.sin(a),1.04,.12,.32,
            [0x136d4f,0x39964c,0x91bb42][i%3],a,(i%3-1)*.48);
        }
        if (tiki) {
          // Small emerald-green garden uplight nestled in the planter pot.
          disc(.22,.67,.16,.14,.08,ink);
          shop.part("litRound",.22,.72,.16,.10,.04,.10,0x76ffa8);
          halo(.22,.76,.16,0x48e88d,.68,.38);
          light(0,1.08,0,0x3ce688,2.6,4.2);
        }
        break;
      case "mask":
        box(0,1.24,0,.67,2.45,.59,timber);
        for (const y of [.27,.63,1.94,2.31]) box(0,y,0,.72,.13,.66,y<1?jade:brass);
        for (const side of sides) {
          box(.17*side,1.72,.31,.3,.14,.12,red,0,side*.32);
          glow(.17*side,1.56,.34,.16,.12,.08,0xffce63);
        }
        box(0,1.36,.38,.16,.32,.2,brass);
        box(0,1.01,.34,.5,.26,.08,ink);
        for (const i of [-1,0,1]) box(.14*i,1.04,.41,.095,.16,.07,ivory);
        if (tiki) {
          // Brazier fire-bowl perched atop each tiki totem.
          disc(0,2.52,0,.44,.14,ink);
          disc(0,2.58,0,.48,.06,brass);
          glow(0,2.66,0,.24,.18,.24,0xff7b2e);
          glow(0,2.75,0,.13,.14,.13,0xffe07d);
          halo(0,2.72,0,0xff7e30,1.15,.48,.07);
          light(0,2.82,.32,0xff762b,3.2,4.6,.08);
        }
        break;
      case "booth": {
        const velvet = neon?0x922353:jade;
        box(0,.41,-d*.33,w,.74,.68,velvet);
        box(0,1,-d*.45,w,1.06,.24,velvet);
        box(0,1.51,-d*.45,w+.02,.064,.26,neon?pink:ivory);
        for (let i=-w/2+.2;i<w/2;i+=.33) box(i,1.13,-d*.45+.13,.026,.73,.026,style.trim);
        for (const s of sides) {
          box(s*(w/2-.19),.41,-.06,.39,.77,d-.14,velvet);
          box(s*(w/2-.19),.84,-.06,.4,.095,d-.14,style.seat);
        }
        box(0,.48,d*.13,.19,.96,.19,ink);
        box(0,.97,d*.13,w-.94,.13,d*.46,style.top);
        box(0,.93,d*.36,w-.94,.05,.05,neon?pink:brass);
        for (const s of sides) drink(s*(w-.94)*.29,1.04,d*.18,s+1);
        if (!neon) plate(0,1.04,-.02);
        break;
      }
      case "pool":
        box(0,.46,0,w-.33,.92,d-.3,ink);
        box(0,.89,0,w,.22,d,timber);
        box(0,1,0,w-.17,.045,d-.17,0x137976);
        for (const side of sides) {
          glow(0,.794,side*d/2,w,.042,.035,cyan);
          box(0,1.03,side*(d/2-.06),w,.1,.13,brass);
          box(side*(w/2-.06),1.03,0,.13,.1,d,brass);
          for (const p of [-1,0,1]) disc(side*(w/2-.115),1.078,p*(d/2-.12),.21,.041,ink);
        }
        for (let row=0;row<4;row++) {
          for (let col=0;col<=row;col++) {
            ball((col-row/2)*.178,1.114,-.32-row*.16,.174,.174,.174,
              [ivory,red,brass,0x304ac2,ink,pink][(col+row*2)%6]);
          }
        }
        ball(.13,1.115,.92,.18,.18,.18,ivory);
        box(-.72,1.07,.29,.046,.05,2.45,ivory,.082);
        break;
      case "arcadeCabinet":
        // The shared cabinet, same mesh/screens as Split Decision Lanes.
        buildArcadeCabinet(workshopArcadePainter(shop),
          { w, d, h: ARCADE_CABINET_SIZE.h, variant });
        break;
      case "jukebox":
        stampJukebox(shop, w, style.trim, brass, true);
        break;
      case "tank":
        box(0,.58,0,w,1.15,d,style.trim);
        box(0,1.72,-.05,w,1.22,d-.12,0x125271);
        for (let i=0;i<8;i++) {
          const u=(i-3.5)*.79, y=1.48+(i*3%5)*.135;
          const c=[0xff8647,0xffcc4a,0x74dfca][i%3];
          shop.part("fish",u,y,.283,.48,.235,.13,c);
          shop.part("tail",u-.24,y,.28,.17,.16,.05,c,0,.785);
          shop.part("fish",u+.14,y+.03,.349,.054,.054,.04,ink);
          glow(u+.22,y+.16,.28,.045,.054,.045,cyan);
          box(u-.2,1.24,.31,.085,.32,.08,0x43bc8d,0,.27);
        }
        for (const y of [1.11,2.35]) {
          box(0,y,0,w+.07,.14,d+.08,style.trim);
          glow(0,y,.4,w,.046,.033,0x6efeed);
        }
        break;
      case "feast":
        for (const s of sides) {
          box(s*.95,.35,0,.42,.66,d-.25,timber);
          box(s*.95,.705,0,.46,.065,d-.19,jade);
          box(s*.43,.47,0,.09,.92,d-.5,ink);
        }
        box(0,.92,0,1.29,.14,d,style.top);
        for (let i=-2;i<=2;i++) {
          box(i*.25,1,0,.23,.036,d,0xc68852);
        }
        for (const u of [-1.35,0,1.35]) {
          for (const s of sides) plate(.32*s,1.025,u);
          drink(0,1.025,u+.46,2);
        }
        break;
      case "crate":
        box(0,.36,0,w,.71,d,timber);
        for (const s of sides) {
          box(0,.72,s*d/2,w,.21,.08,brass);
          box(s*w/2,.72,0,.08,.21,d,brass);
        }
        for (let i=-1;i<=1;i++) {
          ball(i*.275,.75,0,.24,.19,.67,0x81b1bc);
          ball(i*.275,.84,.2,.062,.05,.06,ink);
          box(i*.275,.774,-.3,.17,.08,.17,0x49858c,.785);
        }
        break;
    }
  }

  shop.at(0,0);
  if (tiki) {
    box(0,2.54,-5.26,5.3,.92,.15,0x114841);
    lettering("SALTY PARROT",0,2.54,-5.17,4.54,.84,0xffdf70);
    emblem(parrot(),-2.97,2.55,-5.12,.72);
    // Brass gooseneck down-lamps illuminating the sign & liquor backbar.
    for (const s of sides) {
      box(1.45*s,3.06,-5.14,.10,.08,.36,brass);
      disc(1.45*s,2.98,-4.96,.28,.12,brass);
      glow(1.45*s,2.91,-4.96,.14,.06,.14,0xffe8a6);
      halo(1.45*s,2.90,-4.94,0xffc062,.76,.42);
    }
    light(0,2.38,-4.65,0xffad52,4.4,6.4);
    for (const s of sides) {
      pendant(1.66*s,2.5,-1.87,0xcb5e26);
      light(1.66*s,2.02,-1.65,0xff9436,7.2,7.0);
    }
  } else if (neon) {
    box(-1.7,2.57,-5.01,6.48,.96,.15,ink);
    lettering("RUSTY ANCHOR",-1.7,2.57,-4.92,5.63,.93,pink);
    emblem(anchorBadge(),4.75,2.63,-4.95,.83);
    for (const s of sides) {
      glow(4.75+s*1.27,2.46,-5.4,1.12,.082,.06,pink);
      glow(4.75+s*1.27,2.29,-5.4,1.12,.047,.06,cyan);
    }
    light(5.39,1.65,-.83,0x6a27ff,4.8,3.6);
    // A pair of cues on the side wall next to the billiards table.
    for (const s of sides) {
      box(6.87,1.47,2.43+s*.19,.068,2.37,.063,brass,0,0,s*.27);
      box(6.87,.61,2.43+s*.42,.077,.63,.075,red,0,0,s*.27);
    }
    for (const y of [.51,1.88]) box(6.94,y,2.43,.12,.1,1.28,ink);
    for (const s of sides) {
      pendant(4.57,2.65,2.58+s*1.35,jade);
      light(-1.7+s*2.35,1.93,-3.04,s<0?0xff1166:0x138aff,6.3,4.6);
    }
    light(4.57,2.51,2.22,0x43ffd6,3.4,3.5);
    light(-6.04,1.72,-3.91,0xff324f,3.3,3);
  } else {
    // Brass portholes with stepped wave reflections in the dining wing.
    for (const s of sides) {
      const x = -6.22 + s*.82;
      shop.part("round",x,1.81,-4.26,1.23,.18,1.23,brass,0,0,Math.PI/2);
      shop.part("round",x,1.81,-4.16,.99,.05,.99,0x163957,0,0,Math.PI/2);
      glow(x-.075,1.69,-4.12,.72,.069,.04,0x44b8cf);
      glow(x+.09,1.55,-4.12,.51,.047,.04,0x8edfd4);
      ball(x+.075,1.92,-4.119,.33,.32,.063,0xff8b4a);
    }
    // Snapper trophy on the back wall, above the red leather banquette.
    ball(4.43,2.17,-4.23,1.75,.66,.26,0xea5541);
    ball(4.44,2.05,-4.17,1.57,.41,.23,0xffce8a);
    box(3.52,2.17,-4.24,.43,.43,.12,red,0,.78);
    ball(5,2.25,-4.1,.147,.147,.12,ink);
    box(-.63,2.83,-4.24,5.29,.8,.2,ivory);
    lettering("SNAPPER JACK",-.63,2.83,-4.13,4.88,.73,0xb4322a);
    for (const s of sides) {
      pendant(-6.05,2.52,-1+s*1.26,red);
      light(-6.05,2.11,-1+s*1.26,0xffac57,2.6,3.2);
      light(-.6+s*2,1.83,-3.62,0x3dedff,2.4,3.6);
    }
    for (let i=0;i<7;i++) {
      const x = -3.48 + i*.89, y = 2.39 + .17*(i%2);
      box(x,y+.34,-2.45,.032,.67,.032,timber);
      ball(x,y,-2.45,.29,.48,.29,[red,brass,jade][i%3]);
      disc(x,y,-2.45,.298,.094,ivory);
    }
  }
  const arcadeScreens = buildArcadeScreens(group, plan.fixtures
    .filter(([kind]) => kind === "arcadeCabinet")
    .map(([,x,z,w,d,angle,variant]) => ({ x, z, w, d, heading: angle, variant })));
  const animateMesh = shop.finish();
  const animate = animateMesh || flickers.length || arcadeScreens
    ? (time) => {
      animateMesh?.(time);
      arcadeScreens?.update(time);
      for (const f of flickers) {
        const wave = 1 + f.amp * (0.65 * Math.sin(time * 5.2 + f.phase) + 0.35 * Math.cos(time * 8.7 + f.phase * 1.4));
        if (f.lamp) f.lamp.intensity = f.base * wave;
        else if (f.sprite) f.sprite.scale.set(f.base * wave, f.base * wave, 1);
      }
    }
    : null;
  return {map, animate, arcadeScreens, dispose:() => {
    arcadeScreens?.dispose();
    emblems.forEach(texture => texture.dispose());
  }};
}
