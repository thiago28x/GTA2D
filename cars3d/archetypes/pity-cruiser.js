import * as THREE from "three";
import { buildBottomProfilePoints, computeProfileBounds, createExtrudedCarBody } from "../geometry.js";
import { createPixelMaterial, finalizePixelTexture, shadeHex, WRAP_BANDS } from "../textures.js";

export const PITY_CRUISER_WHEELS = Object.freeze({
  frontX: 1.16, rearX: -1.18, z: .674, r: .294, width: .166, rim: "#d4c7d5",
});

// Stubby cowl, long upright glasshouse and a rounded rear hatch, not a regular hatch recolor.
const PROFILE = [
  ...buildBottomProfilePoints({
    xRear: -1.77, xFront: 1.77, yBottom: .29,
    wheels: [PITY_CRUISER_WHEELS.rearX, PITY_CRUISER_WHEELS.frontX].map(x => ({
      x, y: PITY_CRUISER_WHEELS.r, archR: .36,
    })),
  }),
  [1.83, .40, "front"], [1.79, .58, "front"], [1.74, .73, "hood"],
  [1.58, .83, "hood"], [1.22, .884, "hood"], [.78, .905, "windshield"],
  [.57, 1.238, "windshield"], [.39, 1.47, "roof"], [.18, 1.52, "roof"],
  [-.25, 1.55, "roof"], [-.78, 1.54, "roof"], [-1.18, 1.49, "roof"],
  [-1.42, 1.37, "rearWindow"], [-1.57, 1.13, "rearWindow"],
  [-1.71, .91, "trunk"], [-1.78, .72, "rear"], [-1.82, .49, "rear"],
  [-1.81, .37, "rear"],
].map(p => Array.isArray(p) ? { x:p[0], y:p[1], tag:p[2] } : p);
const bounds = computeProfileBounds(PROFILE);
const glass = "#243143";
const trim = "#191726";
const highlight = "#63758d";
const chrome = "#c8c2ce";

function atlas(owned, w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"));
  const t = finalizePixelTexture(c);
  owned.push(t);
  return createPixelMaterial(t);
}

function shape(ctx, points, color, width = 0) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.lineJoin = "round";
  if (width) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); }
  else { ctx.closePath(); ctx.fillStyle = color; ctx.fill(); }
}

function sideAtlas(owned, color) {
  const w = 144, h = 50;
  return atlas(owned, w, h, ctx => {
    const x = value => (value - bounds.xMin) / (bounds.xMax - bounds.xMin) * w;
    const y = value => (bounds.yMax - value) / (bounds.yMax - bounds.yMin) * h;
    const path = (points, ink, line) => shape(ctx, points.map(([px,py]) => [x(px),y(py)]), ink, line);
    const rect = (ink, lo, hi) => { ctx.fillStyle = ink; ctx.fillRect(0,y(hi),w,y(lo)-y(hi)); };
    const dark = shadeHex(color,-.145), bright = shadeHex(color,.13);
    rect(color,bounds.yMin,bounds.yMax);
    rect(bright,.89,1.55);
    rect(dark,.29,.46);
    rect(shadeHex(color,.05),.77,.91);

    const panes = [
      [[.60,.92],[.23,.92],[.18,1.427],[.36,1.405],[.49,1.235]],
      [[.16,.921],[-.44,.923],[-.46,1.448],[.12,1.432]],
      [[-.52,.926],[-1.31,.944],[-1.40,1.20],[-1.21,1.393],[-.53,1.443]],
    ];
    for (const pts of panes) {
      path(pts,glass);
      path([...pts,pts[0]],trim,2);
    }
    path([[.52,.956],[.41,1.218],[.32,1.365]],highlight,1.2);
    path([[.07,1.384],[-.39,1.398]],highlight,1.1);
    path([[-.58,1.392],[-1.18,1.348],[-1.31,1.245]],highlight,1.0);

    // Paint flows backwards from the front wheel: dark keyline, red-orange body and yellow tips.
    const flame = [[1.78,.665],[1.57,.776],[1.34,.751],[1.10,.79],[.97,.75],[.65,.71],[.22,.738],
      [.055,.719],[.31,.651],[.45,.642],[.33,.601],[.05,.582],[-.18,.622],[-.46,.615],
      [-.23,.552],[-.09,.553],[-.21,.505],[-.57,.505],[-.80,.466],[-.40,.457],
      [.20,.488],[.63,.57],[.88,.57],[1.16,.546],[1.54,.545],[1.76,.56]];
    path([...flame,flame[0]],"#5a164e",2);
    path(flame,"#f45832");
    path([[1.73,.648],[1.52,.727],[1.28,.693],[1.07,.742],[.84,.70],[.63,.663],[.29,.693],
      [.49,.612],[.38,.562],[.08,.545],[-.23,.594],[-.13,.533],[-.28,.487],
      [-.49,.47],[-.19,.481],[.18,.515],[.65,.602],[.98,.625],[1.32,.564],[1.72,.576]],"#ff9b42");
    path([[1.63,.663],[1.36,.689],[1.23,.656],[1.04,.694],[.64,.627],[.46,.641],[.65,.577],
      [.27,.536],[.70,.551],[.95,.606],[1.24,.584],[1.56,.59]],"#ffe173");
    path([[.65,.892],[.65,.778],[.62,.734],[.61,.47],[.54,.405],[.02,.404],[.006,.916]],dark,1.0);
    path([[.0,.405],[-.59,.402],[-.68,.478],[-.69,.901]],dark,1.0);
    path([[-.37,.848],[-.26,.848]],chrome,1.5);
    path([[.13,.846],[.275,.846]],chrome,1.5);
    path([[1.60,.873],[.65,.904],[-1.45,.90]],bright,1.25);
    path([[-1.70,.54],[-1.62,.68],[-1.61,.805]],"#a52953",2.2);
  });
}

function wrapAtlas(owned, color) {
  return atlas(owned, 48, 224, ctx => {
    ctx.scale(2,2);
    const r = (ink,x,y,w,h) => { ctx.fillStyle = ink; ctx.fillRect(x,y,w,h); };
    const bright = shadeHex(color,.12), dark = shadeHex(color,-.155);
    r(color,0,0,24,112);
    r(dark,0,0,24,8);
    for (const key of ["roof","hood"]) {
      const b = WRAP_BANDS[key];
      r(bright,4,b.y0,16,b.y1-b.y0);
      r(shadeHex(color,.06),6,b.y0,12,b.y1-b.y0);
    }
    for (const key of ["windshield","rearWindow"]) {
      const b = WRAP_BANDS[key];
      const inset = key === "windshield" ? 3 : 4;
      r(trim,inset,b.y0+1,24-2*inset,b.y1-b.y0-2);
      r(glass,inset+1,b.y0+2,22-2*inset,b.y1-b.y0-4);
      shape(ctx,[[inset+2,b.y0+3],[inset+7,b.y0+3],[inset+4,b.y1-4],[inset+2,b.y1-5]],highlight);
      if(key === "windshield") r("#3b4659",11.8,b.y0+2,.45,b.y1-b.y0-4);
    }
    // Two short hood licks; center stays visibly purple over the grille.
    for (const s of [-1,1]) {
      const q = v => 12 + s*v;
      const pts = [[2,35],[5,34],[7,36],[9,33],[8,31],[7,33],[5,28],[4,33],[2,29]]
        .map(([a,b])=>[q(a),b]);
      shape(ctx,pts,"#f45832");
      shape(ctx,[[q(2),34],[q(5),33],[q(7),35],[q(5),31],[q(4),33]].map(([a,b])=>[a,b]),"#ffe173");
    }
  });
}

export function addPityCruiserCoachwork(group, color, owned) {
  const main = createExtrudedCarBody(PROFILE,1.52,sideAtlas(owned,color),wrapAtlas(owned,color), {
    beltlineY:.89,cabinTaper:.145,roofCrown:.039,hoodCrown:.037,
    noseTaper:.18,tailTaper:.075,noseRound:.052,tailRound:.018,
  });
  main.name = "Pity Cruiser · Flame-painted body";
  group.add(main);

  const metal = createPixelMaterial(chrome);
  const rubber = createPixelMaterial("#282632");
  const lamp = createPixelMaterial("#f8e7c5");
  const red = createPixelMaterial("#952347");
  const deepPurple = createPixelMaterial("#4c245d");
  const mesh = (geo,mat,x,y,z) => {
    const m = new THREE.Mesh(geo,mat);
    m.position.set(x,y,z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const box = (w,h,d,mat,x,y,z) => mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z);

  // Retro vertical chrome grille and dark intake; no real manufacturer emblem.
  const grille = box(.045,.295,.587,metal,1.805,.619,0);
  grille.rotation.z = .205;
  const insert = box(.035,.254,.51,rubber,1.838,.619,0);
  insert.rotation.z = .205;
  for (let i = -4; i <= 4; i++) {
    const slat = box(.028,.242,.012,metal,1.855,.619,i*.047);
    slat.rotation.z = .205;
  }
  box(.042,.09,.52,rubber,1.833,.402,0);
  box(.046,.028,1.15,metal,1.808,.421,0);
  box(.052,.035,1.24,metal,-1.819,.422,0);
  box(.029,.094,.28,rubber,-1.834,.563,0);
  box(.025,.061,.206,createPixelMaterial("#ded7cd"),-1.848,.564,0);
  box(.04,.033,.24,metal,-1.799,.677,0);

  for (const s of [-1,1]) {
    // Low-poly oval lamps sit proud of the rounded front wings; inset rear lenses.
    const h = mesh(new THREE.SphereGeometry(1,10,6),metal,1.677,.713,s*.507);
    h.scale.set(.116,.092,.145);
    const lens = mesh(new THREE.SphereGeometry(1,10,5),lamp,1.727,.725,s*.506);
    lens.scale.set(.082,.075,.121);
    const tail = mesh(new THREE.SphereGeometry(1,8,5),red,-1.745,.706,s*.592);
    tail.scale.set(.057,.115,.077);
    const mirrorStem = box(.079,.046,.113,rubber,.517,1.006,s*.752);
    mirrorStem.rotation.x = s*.20;
    const mirror = mesh(new THREE.SphereGeometry(1,8,5),deepPurple,.494,1.025,s*.818);
    mirror.scale.set(.104,.052,.074);
  }
}
