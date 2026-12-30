import * as THREE from "three";
import { WAVE_MALL, waveMallPlan } from "../../shared/wave-mall.js";
import { createSignLettering } from "../world-sign.js";

const tones = {
  stucco: "#f4dec0", shadow: "#b9907e", coral: "#ee796c", cream: "#fff2d0",
  metal: "#356b6c", dark: "#253d50", teal: "#429e98", cyan: "#76d1c9",
  ice: "#b2e9da", blue: "#277c9d", lilac: "#738ba9", gold: "#ecc17b",
  floor: "#d4ba99", trim: "#e7cbaa", wet: "#5aaeae",
};

function roofHeight(u, v) {
  const crest = Math.exp(-(((u - .66) / .21) ** 2));
  const curl = Math.sin(Math.PI * (.21 + .66 * v)) ** 1.55;
  return 6.55 + .45 * Math.sin(Math.PI * u) + 2.7 * crest * curl - .48 * v;
}

/** An open-air Art Deco mall under an asymmetrical breaking-wave skylight. */
export function buildWaveMall(recipe) {
  const colors = { ...tones, stucco: recipe.palette?.wall || tones.stucco,
    cyan: recipe.palette?.roof || tones.cyan, coral: recipe.palette?.door || tones.coral };
  const root = new THREE.Group();
  const batches = new Map();
  const tri = (key, a, b, c) => {
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(...a, ...b, ...c);
  };
  const quad = (key, a, b, c, d) => {
    tri(key, a, b, c);
    tri(key, a, c, d);
  };
  const p = (u, v, y) => {
    const [x, z] = waveMallPlan(u, v);
    return [x, y, z];
  };
  const r = (u, v, nudge = 0) => p(u, v, roofHeight(u, v) + nudge);
  const wall = (key, a, b, v, low, high) => {
    if (v < .5) quad(key, p(a,v,low), p(b,v,low), p(b,v,high), p(a,v,high));
    else quad(key, p(b,v,low), p(a,v,low), p(a,v,high), p(b,v,high));
  };
  const band = (key, a, b, from, to, y) => quad(key,p(a,to,y),p(a,from,y),p(b,from,y),p(b,to,y));

  for (let i = 0; i < WAVE_MALL.bays; i++) {
    const a = i / WAVE_MALL.bays, b = (i + 1) / WAVE_MALL.bays;
    const vRoof = [-.15, .11, .36, .62, .86, 1.12];
    for (let j = 0; j < vRoof.length - 1; j++) {
      const l = vRoof[j], h = vRoof[j+1];
      if (j === 0 || j === 4) {
        quad(j === 0 ? "cream" : "teal",r(a,h),r(a,l),r(b,l),r(b,h));
      } else {
        // Opaque faceted "glass" avoids transparency sorting in the pixel renderer.
        tri(["blue","cyan","teal","ice"][(i + j) % 4], r(a,h),r(a,l),r(b,l));
        tri(["teal","ice","cyan","blue"][(i * 7 + j) % 4], r(a,h),r(b,l),r(b,h));
      }
      quad("dark",r(b,h,-.27),r(b,l,-.27),r(a,l,-.27),r(a,h,-.27));
      const rib = a + .0028;
      quad("cream",r(a,h,.022),r(a,l,.022),r(rib,l,.022),r(rib,h,.022));
      if (i === 0) quad("metal",r(a,l,-.27),r(a,l),r(a,h),r(a,h,-.27));
      if (i === WAVE_MALL.bays - 1) quad("metal",r(b,h,-.27),r(b,h),r(b,l),r(b,l,-.27));
    }

    for (const v of [-.15, 1.12]) {
      if (v < 0) quad("coral",r(a,v,-.27),r(b,v,-.27),r(b,v),r(a,v));
      else quad("metal",r(b,v,-.27),r(a,v,-.27),r(a,v),r(b,v));
    }

    // The envelope is recessed below the overhanging roof and wraps the court.
    for (const v of [0, 1]) {
      const front = v === 0;
      const face = v + (front ? -.012 : .003);
      wall("stucco",a,b,v,0,5.9);
      const upper = [p(a,v,5.9),p(b,v,5.9),r(b,v,-.21),r(a,v,-.21)];
      if (!front) upper.reverse();
      quad(front ? "metal" : "stucco", ...upper);

      const margin = (b-a) * (front ? .055 : .15);
      for (let floor = 0; floor < 2; floor++) {
        const y = floor * 2.74;
        const glass = front ? ["dark","blue","lilac","metal"][(i+floor) % 4] : "metal";
        const count = front ? 2 : 1;
        const width = (b-a-2*margin) / count;
        for (let pane=0; pane < count; pane++) {
          const l = a + margin + pane * width;
          const h = l + width * .91;
          wall(glass, l, h, face, y+.34, y+2.36);
          if ((i + pane + floor) % 3 === 0) wall("teal", l, h, face + (front ? -.001 : .001), y+2.15, y+2.27);
        }
      }
      for (const [key,y] of [["shadow",.09],["cream",2.53],["coral",5.42]]) {
        wall(key,a,b,face,y,y+(key === "coral" ? .3 : .19));
      }
      if (front) {
        // Step the cantilever at the level above the storefronts.
        band(i % 6 < 3 ? "coral" : "gold",a,b,-.22,.013,2.76);
        band("shadow",b,a,-.22,.013,2.58);
        wall("cream",a,b,-.22,2.58,2.76);
      }
    }

    if (i === 0 || i === WAVE_MALL.bays - 1) {
      const u = i === 0 ? a : b;
      const sections = 8;
      for (let j=0; j<sections; j++) {
        const l = j / sections, h = (j+1)/sections;
        const a0 = p(u,l,0), b0 = p(u,h,0), a1 = r(u,l,-.22), b1 = r(u,h,-.22);
        if (i === 0) quad(j%2 ? "cream" : "coral",b0,a0,a1,b1);
        else quad(j%2 ? "cream" : "teal",a0,b0,b1,a1);
      }
    }

    // Low apron around the facade, with contrasting bands on retail side.
    band("floor",a,b,-.275,.01,.035);
    band("trim",a,b,-.275,-.25,.042);
    band("shadow",a,b,-.21,-.202,.046);
  }

  // Flush mosaic of a sun reflected in water in the open court.
  const center = [0,.036,2.0];
  const tile = (a,rad,y) => [center[0]+rad*Math.sin(a),y,center[2]+rad*Math.cos(a)];
  for (let i=0;i<28;i++) {
    const a = 2*Math.PI*i/28, b = 2*Math.PI*(i+1)/28;
    quad("trim",tile(a,7.0,.03),tile(b,7.0,.03),tile(b,5.7,.03),tile(a,5.7,.03));
    tri(i%7===0 ? "teal" : "wet",center,tile(a,5.7,.034),tile(b,5.7,.034));
    if (i % 3 === 0) {
      const angle = a + .025;
      tri(i%2===0 ? "cream" : "gold", tile(angle,1.5,.044),tile(a+.12,5.1,.044),tile(b-.045,2.7,.044));
    }
  }

  // Pedestrian promenade joins the two curved wings without plugging the plaza.
  const course = [[-13.4,-10.8],[-18.5,-7.5],[-19.2,6.1],[-16.2,10.9],
    [-8.6,14.1],[7.9,14.5],[16.8,11.5],[18.9,6],[18.6,-7.4],[13.4,-10.8]];
  for (let i=0;i<course.length;i++) {
    const [x,z] = course[i], [nx,nz] = course[(i+1)%course.length];
    tri("floor", [0,.02,0], [x,.02,z], [nx,.02,nz]);
    quad("trim",[x,.025,z],[nx,.025,nz],[nx*.971,.025,nz*.971],[x*.971,.025,z*.971]);
  }
  for (let i = -6; i <= 6; i++) {
    const x = i * 1.1;
    quad(i % 2 === 0 ? "teal" : "trim", [x,.033,14.9],[x+.46,.033,14.9],
      [x+.32,.033,8.7],[x-.17,.033,8.7]);
  }

  for (const [key, positions] of batches) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: colors[key] }));
    mesh.name = "Wave Mall " + key;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  const marquee = new THREE.Group();
  marquee.position.set(0, 4.93, -11.1);
  marquee.scale.y=WAVE_MALL.exteriorScale/WAVE_MALL.exteriorHeightScale;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(9.65, 1.16, .25),
    new THREE.MeshLambertMaterial({ color: tones.dark }));
  frame.castShadow = true;
  for (const x of [-3.8, 3.8]) {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(.22, .20, 1.15), frame.material.clone());
    mount.position.set(x, .05, -.65);
    marquee.add(mount);
  }
  marquee.add(frame, createSignLettering("TIDAL WAVE", 8.7, .87, { color: tones.cream, depth: .15 }));
  root.add(marquee);

  // Small blade signs face the approach, not the sky.
  for (const [x,z,angle,label,color] of [
    [-14.1,-3.6,-.9,"ARCADE",tones.gold],[13.8,-4.2,.8,"FOOD HALL",tones.ice],
  ]) {
    const sign = new THREE.Group();
    sign.position.set(x, 3.05, z);
    sign.rotation.y = angle;
    sign.scale.y=WAVE_MALL.exteriorScale/WAVE_MALL.exteriorHeightScale;
    sign.add(new THREE.Mesh(new THREE.BoxGeometry(4.15,.7,.20),
      new THREE.MeshLambertMaterial({color:tones.dark})),
    createSignLettering(label,3.85,.49,{color,depth:.125}));
    root.add(sign);
  }
  // The outer wrapper is necessary: buildProceduralHouse applies instance
  // modelScale to the returned group, so keep the native compact proportions
  // on a child. Signs and windows retain legible, human-scaled heights.
  root.scale.set(WAVE_MALL.exteriorScale,WAVE_MALL.exteriorHeightScale,WAVE_MALL.exteriorScale);
  const compact=new THREE.Group();compact.add(root);
  return compact;
}
