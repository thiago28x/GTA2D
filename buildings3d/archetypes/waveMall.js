import * as THREE from "three";
import { WAVE_MALL, waveMallPlan } from "../../shared/wave-mall.js";
import { createSignLetteringBlock } from "../world-sign.js";

const tones = {
  stucco: "#e0f7ff", blue: "#267eae", cyan: "#6ed7dc", ice: "#b9fcf4",
  teal: "#27b5bd", glass: "#1486a9", deep: "#115481", dark: "#083457",
  pearl: "#f6fffe", floor: "#c7dfe7", trim: "#9cbfce",
};

function roofHeight(u, v) {
  const crest = Math.exp(-(((u - .66) / .21) ** 2));
  const curl = Math.sin(Math.PI * (.21 + .66 * v)) ** 1.55;
  return 3.78 + .34 * Math.sin(Math.PI * u) + 1.95 * crest * curl - .22 * v;
}

/** A single-storey aquarium under an asymmetrical breaking-wave skylight. */
export function buildWaveMall(recipe) {
  const colors = { ...tones, stucco: recipe.palette?.wall || tones.stucco,
    cyan: recipe.palette?.roof || tones.cyan, blue: recipe.palette?.door || tones.blue };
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
        quad(j === 0 ? "pearl" : "teal",r(a,h),r(a,l),r(b,l),r(b,h));
      } else {
        // Opaque faceted "glass" avoids transparency sorting in the pixel renderer.
        tri(["blue","cyan","teal","ice"][(i + j) % 4], r(a,h),r(a,l),r(b,l));
        tri(["teal","ice","cyan","blue"][(i * 7 + j) % 4], r(a,h),r(b,l),r(b,h));
      }
      quad("dark",r(b,h,-.27),r(b,l,-.27),r(a,l,-.27),r(a,h,-.27));
      const rib = a + .0028;
      quad("pearl",r(a,h,.022),r(a,l,.022),r(rib,l,.022),r(rib,h,.022));
      if (i === 0) quad("blue",r(a,l,-.27),r(a,l),r(a,h),r(a,h,-.27));
      if (i === WAVE_MALL.bays - 1) quad("blue",r(b,h,-.27),r(b,h),r(b,l),r(b,l,-.27));
    }

    for (const v of [-.15, 1.12]) {
      if (v < 0) quad("cyan",r(a,v,-.27),r(b,v,-.27),r(b,v),r(a,v));
      else quad("blue",r(b,v,-.27),r(a,v,-.27),r(a,v),r(b,v));
    }

    // Continuous glazing follows each straight chord exactly. The sill and
    // header swell in opposite directions, pinching the ribbon at the wings.
    const sill = u => .55 + .42 * Math.cos(u * Math.PI * 6) ** 2;
    const lintel = u => 3.04 - .65 * Math.cos(u * Math.PI * 6) ** 2;
    for (const v of [0, 1]) {
      const strip = (key, al, bl, ah, bh) => {
        const corners = [p(a,v,al), p(b,v,bl), p(b,v,bh), p(a,v,ah)];
        quad(key, ...(v ? corners.reverse() : corners));
      };
      const l = sill(a), m = sill(b), h = lintel(a), k = lintel(b);
      wall("blue",a,b,v,0,.35);
      strip("stucco",.35,.35,l,m);
      strip("deep",l,m,l+.13,m+.13);
      strip(i%4 < 2 ? "glass" : "blue",l+.13,m+.13,h-.28,k-.28);
      strip("teal",h-.28,k-.28,h-.1,k-.1);
      strip("ice",h-.1,k-.1,h,k);
      strip("stucco",h,k,roofHeight(a,v)-.2,roofHeight(b,v)-.2);
      // Slanted silver fins pick up the rhythm of the skylight ribs.
      const face = v ? 1.008 : -.008;
      const fin = [p(a,face,l),p(a+.0027,face,l),p(a+.011,face,h+.06),p(a+.0083,face,h+.06)];
      quad("pearl", ...(v ? fin.reverse() : fin));
      if (i%3 === 1) {
        // Use chord interpolation so the reflected sky stays on the glass.
        const reflection = (t, y) => {
          const start = p(a,face,y), stop = p(b,face,y);
          return start.map((value,j) => value+(stop[j]-value)*t);
        };
        const glint = [reflection(.22,1.15),reflection(.38,1.15),
          reflection(.87,2.09),reflection(.71,2.09)];
        quad("teal", ...(v ? glint.reverse() : glint));
      }
    }

    // Portholes in the solid end walls, with inset blue rims and glints.
    if (i === 0 || i === WAVE_MALL.bays - 1) {
      const u = i ? b : a;
      const end = (key, ...points) => quad(key, ...(i ? points : points.reverse()));
      end("blue",p(u,0,0),p(u,1,0),p(u,1,.48),p(u,0,.48));
      end("stucco",p(u,0,.48),p(u,1,.48),r(u,1,-.2),r(u,0,-.2));
      const [x,z] = waveMallPlan(u,0), [dx,dz] = waveMallPlan(u,1);
      const length = Math.hypot(dx-x,dz-z);
      for (const [v,y,radius] of [[.31,1.65,.72],[.66,2.23,.47],[.8,1.26,.23]]) {
        const point = (j,scale) => {
          const angle = j*Math.PI/8;
          return p(u+(i ? .001 : -.001),v+Math.cos(angle)*radius*scale*
            WAVE_MALL.exteriorHeightScale/(length*WAVE_MALL.exteriorScale),y+Math.sin(angle)*radius*scale);
        };
        for (let j=0;j<16;j++) {
          end("blue",point(j,1),point(j+1,1),point(j+1,.81),point(j,.81));
          const disc = [point(j,0),point(j,.81),point(j+1,.81)];
          tri(j<4 ? "cyan" : "glass", ...(i ? disc : disc.reverse()));
        }
      }
    }

    band("floor",a,b,-.275,.01,.035);
    band("cyan",a,b,-.275,-.22,.045);
  }

  // Three flowing bands form a wave medallion flush with the paving.
  const slice = t => {
    const x = Math.sin(t), half = Math.cos(t);
    const point = z => [x*6,.045,-1.8+z*6];
    const swell = .32*Math.sin(4*x)*half;
    return [point(-half),point(swell-.26*half),point(swell-.1*half),
      point(swell+.32*half),point(half)];
  };
  for (let i=0;i<32;i++) {
    const l = slice(Math.PI*(i/32-.5)), h = slice(Math.PI*((i+1)/32-.5));
    ["cyan","pearl","glass","deep"].forEach((key,j)=>quad(key,l[j],l[j+1],h[j+1],h[j]));
  }

  // Pedestrian promenade joins the two curved wings without plugging the plaza.
  const course = [[-13.4,-10.8],[-18.5,-7.5],[-19.2,6.1],[-16.2,10.9],
    [-8.6,14.1],[7.9,14.5],[16.8,11.5],[18.9,6],[18.6,-7.4],[13.4,-10.8]];
  for (let i=0;i<course.length;i++) {
    const [x,z] = course[i], [nx,nz] = course[(i+1)%course.length];
    tri("floor", [0,.02,0], [x,.02,z], [nx,.02,nz]);
    quad("trim",[x,.025,z],[nx,.025,nz],[nx*.971,.025,nz*.971],[x*.971,.025,z*.971]);
  }
  const gate = WAVE_MALL.entranceZ;
  for (const side of [-1,1]) {
    const x = side*4 - .275;
    quad("teal",[x,.04,3],[x,.04,14],[x+.55,.04,14],[x+.55,.04,3]);
  }

  // Open portal at the actual visit point. Broad shoulders carry the sign.
  const arch = (t,outer,z) => [
    (outer ? 7 : 5.4)*Math.sin(t),
    (outer ? 4.08 : 2.64)*Math.cos(t)**.65, gate+z,
  ];
  for (let i=0;i<24;i++) {
    const a = Math.PI*(i/24-.5), b = Math.PI*((i+1)/24-.5);
    for (const z of [-1,1]) {
      const rim = [arch(a,false,z),arch(b,false,z),arch(b,true,z),arch(a,true,z)];
      quad("deep", ...(z>0 ? rim : rim.reverse()));
    }
    const edge = (t,offset) => {
      const [x,y,z] = arch(t,false,1.025);
      return [x+offset*Math.sin(t),y+offset*.48*Math.cos(t),z];
    };
    quad("ice",edge(a,0),edge(b,0),edge(b,.24),edge(a,.24));
    quad("cyan",arch(a,true,-1),arch(a,true,1),arch(b,true,1),arch(b,true,-1));
    quad("ice",arch(a,false,1),arch(a,false,-1),arch(b,false,-1),arch(b,false,1));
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

  const sign = createSignLetteringBlock([
    {text:"TIDAL WAVE",width:8.2,height:.60,y:.19,aspect:1.75},
    {text:"AQUA PARADISE",width:7.8,height:.32,y:-.32,aspect:1.85},
  ],{color:tones.pearl});
  sign.position.set(0,3.26,gate+1);
  root.add(sign);

  // The outer wrapper is necessary: buildProceduralHouse applies instance
  // modelScale to the returned group, so keep the native compact proportions
  // on a child. Signs and windows retain legible, human-scaled heights.
  root.scale.set(WAVE_MALL.exteriorScale,WAVE_MALL.exteriorHeightScale,WAVE_MALL.exteriorScale);
  const compact=new THREE.Group();compact.add(root);
  return compact;
}
