import * as THREE from "three";
import { NPC_WORLD_SCALE } from "./builders.js";
import { PLACEHOLDER_COLORS } from "./archetypes.js";

// Studio-only concept study. Dimensions are modeled in unscaled rig units;
// +Z is the front, and both soles sit at Y=0 in the neutral pose.
export const STYLE_A_PRESET = {
  id: "casual_chic_style_a",
  name: "Style A · Casual Chic",
  body: "glam",
  skin: "#edb88f",
  topStyle: "cropTop", topColor: "#f4a8bf",
  bottomStyle: "cuteShorts", bottomColor: "#6488a0",
  shoesStyle: "platformBoots", shoesColor: "#393235",
  hair: "bob", hairColor: "#4f392e",
  glasses: "sunglasses",
};

const HIP = .755;
const HEIGHT = 1.743;
const SIDE_LIGHT = [1, .96, .91, .87, .83, .75, .67, .81];

function shifted(hex, delta) {
  const color = new THREE.Color(hex);
  const { h, s, l } = color.getHSL({}, THREE.SRGBColorSpace);
  return color.setHSL(h, s, THREE.MathUtils.clamp(l + delta, 0, 1), THREE.SRGBColorSpace);
}

function pivot(parent, name, x, y, z = 0) {
  const node = new THREE.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// One flat-shaded, vertex-colored mesh per moving part. Lofts preserve the
// chamfered voxel silhouette without forcing the bust, waist or limbs into boxes.
function sculpt(parent, material) {
  const points = [], colors = [];
  const tri = (a, b, c, color, light = 1) => {
    points.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(color.r * light, color.g * light, color.b * light);
  };
  function loft(rows, hex, ox = 0) {
    const rings = rows.map(([y, w, d, z = 0, cut = .01]) => {
      const x = w * .5, a = z + d * .5, b = z - d * .5;
      const c = Math.min(cut, x * .65, d * .32);
      return [
        [ox - x + c, y, a], [ox + x - c, y, a],
        [ox + x, y, a - c], [ox + x, y, b + c],
        [ox + x - c, y, b], [ox - x + c, y, b],
        [ox - x, y, b + c], [ox - x, y, a - c],
      ];
    });
    for (let j = 0; j < rings.length - 1; j++) {
      const a = rings[j], b = rings[j + 1];
      const color = new THREE.Color(rows[j + 1][5] ?? hex);
      for (let k = 0; k < 8; k++) {
        const q = (k + 1) % 8;
        tri(a[k], a[q], b[q], color, SIDE_LIGHT[k]);
        tri(a[k], b[q], b[k], color, SIDE_LIGHT[k]);
      }
    }
    const bot = rings[0], top = rings.at(-1);
    const c = new THREE.Color(rows.at(-1)[5] ?? hex), base = new THREE.Color(hex);
    for (let i = 1; i < 7; i++) {
      tri(top[0], top[i], top[i + 1], c, 1.04);
      tri(bot[0], bot[i + 1], bot[i], base, .76);
    }
  }
  function box(x, y, z, w, h, d, color, bevel = 0) {
    loft([[y - h / 2, w, d, z, bevel], [y + h / 2, w, d, z, bevel]], color, x);
  }
  // Planar tailored details, with per-corner Z so they follow a garment fold.
  // Points are wound counterclockwise from the front.
  function patch(vertices, hex) {
    const color = new THREE.Color(hex);
    for (let i = 1; i < vertices.length - 1; i++) tri(vertices[0], vertices[i], vertices[i + 1], color);
  }
  function done() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }
  return { loft, box, patch, done };
}

export function buildCasualChicStyleA(config = STYLE_A_PRESET, options = {}) {
  const { debugPlaceholder = false } = options;
  const scale = Number.isFinite(options.scale) ? options.scale : NPC_WORLD_SCALE;
  const group = new THREE.Group();
  group.name = "NPC_casual_chic_style_a";
  group.scale.setScalar(scale);
  const bodyPivot = pivot(group, "BodyPivot", 0, HIP);
  const headPivot = pivot(bodyPivot, "HeadPivot", .008, .757, .008);
  headPivot.scale.set(1.057, 1.20, 1.093);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const skin = debugPlaceholder ? PLACEHOLDER_COLORS.skin : config.skin;
  const pink = debugPlaceholder ? PLACEHOLDER_COLORS.torsoBase : config.topColor;
  const denim = debugPlaceholder ? PLACEHOLDER_COLORS.upperLeg : config.bottomColor;
  const leather = debugPlaceholder ? PLACEHOLDER_COLORS.shoe : config.shoesColor;
  const hair = config.hairColor;
  const rose = shifted(pink, -.109);
  const collar = shifted(pink, .065);
  const indigo = shifted(denim, -.123), fade = shifted(denim, .085), cuff = shifted(denim, .193);
  const outsole = shifted(leather, -.047), leatherLight = shifted(leather, .062);
  const hairShade = shifted(hair, -.077), hairLight = shifted(hair, .058);

  const trunk = sculpt(bodyPivot, material);
  // Denim meets the smallest part of the waist, then flares to the high hip.
  trunk.loft([[-.077,.378,.225,-.003,.025],[-.035,.394,.231,-.004,.025],
    [.038,.379,.230,-.003,.024],[.103,.310,.189,0,.020],
    [.151,.268,.180,0,.018]], denim);
  trunk.loft([[.119,.301,.194,0,.019],[.155,.274,.181,0,.018]],indigo);
  trunk.loft([[.150,.271,.180,0,.020],[.171,.249,.172,-.003,.020],
    [.208,.249,.174,-.001,.022],[.263,.279,.190,.003,.023]], skin);
  trunk.box(.018,.191,.087,.013,.014,.006,"#c88b6b",.002);

  // A narrow curved hem, full chest plane and sloped shoulder. Each side
  // tapers independently in depth, leaving a defined back and a fitted front.
  trunk.loft([[.207,.257,.178,.004,.022],[.218,.264,.190,.009,.024],
    [.256,.279,.211,.014,.026,shifted(pink,-.033)],[.306,.320,.254,.026,.030,shifted(rose,-.04)],
    [.356,.338,.252,.023,.029,shifted(pink,.018)],[.407,.307,.205,.011,.025],
    [.456,.336,.180,-.008,.022],[.480,.303,.163,-.013,.022]], pink);
  trunk.loft([[.469,.111,.117,.005,.013],[.512,.105,.114,.002,.013],
    [.580,.116,.117,.006,.014]], skin);

  // Scalloped square opening follows the shirt planes instead of projecting a plaque.
  // Two darker shoulder seams follow the angled fabric panels.
  for(const side of [-1,1]){
    const seam=[[side*.108,.426,.103],[side*.121,.425,.102],[side*.137,.470,.071],[side*.122,.473,.073]];
    trunk.patch(side<0?seam.reverse():seam, shifted(rose,-.05));
  }
  const necklineZ = y => y <= .456
    ? THREE.MathUtils.lerp(.1135,.082,(y-.407)/.049)
    : THREE.MathUtils.lerp(.082,.0685,(y-.456)/.024);
  const panel = (y0,w0,y1,w1,color,lift) => trunk.patch([
    [-w0,y0,necklineZ(y0)+lift],[w0,y0,necklineZ(y0)+lift],
    [w1,y1,necklineZ(y1)+lift],[-w1,y1,necklineZ(y1)+lift],
  ],color);
  panel(.407,.069,.419,.086,collar,.002);
  panel(.419,.086,.456,.108,collar,.002);
  panel(.456,.108,.480,.099,collar,.002);
  panel(.416,.061,.429,.077,skin,.004);
  panel(.429,.077,.456,.092,skin,.004);
  panel(.456,.092,.480,.086,skin,.004);
  const chain = (points,color) => trunk.patch(points.map(([x,y])=>[x,y,necklineZ(y)+.006]),color);
  chain([[-.063,.451],[-.025,.430],[-.021,.436],[-.055,.455]],"#ceb181");
  chain([[-.025,.430],[.027,.430],[.022,.437],[-.021,.436]],"#e5cb92");
  chain([[.027,.430],[.063,.451],[.055,.455],[.022,.437]],"#ccb58f");
  trunk.box(0,.433,necklineZ(.433)+.010,.022,.016,.006,"#e9d58d",.002);
  trunk.box(0,.135,.097,.018,.017,.008,"#cfb584",.002);

  // Front stitching and clean slanted pockets do most of the denim work.
  trunk.patch([[-.006,.023,.113],[.005,.023,.113],[.006,.101,.096],[-.006,.101,.096]],indigo);
  trunk.patch([[-.006,-.053,.113],[.005,-.053,.113],[.005,.023,.113],[-.006,.023,.113]],indigo);
  for (const s of [-1,1]) {
    trunk.box(s*.084,.133,.100,.015,.035,.009,denim,.003);
    const pocket = [[s*.066,.108,.102],[s*.121,.070,.114],[s*.151,.064,.110],[s*.145,.080,.105],[s*.085,.121,.101]];
    trunk.patch(s < 0 ? [...pocket].reverse() : pocket, indigo);
    const stitch=[[s*.078,.101,.106],[s*.119,.063,.117],[s*.148,.056,.113],
      [s*.147,.064,.113],[s*.120,.073,.117],[s*.083,.106,.105]];
    trunk.patch(s<0 ? stitch.reverse() : stitch, shifted(denim,.075));
  }
  trunk.done();

  const head = sculpt(headPivot, material);
  // The narrower square jaw and shorter cranium leave the shoulders in charge
  // of the silhouette. The bob is a layered shell with visible cheek and ear.
  head.loft([[-.166,.249,.245,.012,.018],[-.137,.290,.281,.005,.020],
    [.055,.316,.293,.001,.019],[.140,.306,.287,-.002,.017]], skin);
  head.box(0,-.054,.151,.034,.031,.014,shifted(skin,.031),.004);
  head.box(.007,-.072,.150,.061,.020,.006,"#d06c83",.002);
  head.box(.010,-.084,.150,.040,.013,.006,"#e8818f",.002);
  for (const s of [-1,1]) head.box(s*.089,-.060,.151,.039,.013,.005,"#e79c86",.003);

  head.loft([[-.166,.322,.107,-.115,.027],[-.133,.362,.120,-.107,.022],
    [.074,.379,.144,-.092,.021],[.146,.366,.135,-.083,.019]],hairShade);
  head.loft([[.084,.366,.310,-.005,.016],[.141,.372,.318,-.009,.016],
    [.151,.357,.307,-.014,.011,hairLight],[.171,.350,.298,-.022,.011],
    [.179,.334,.282,-.021,.008,hairLight],[.191,.321,.277,-.021,.008]],hair);
  for (const s of [-1,1]) {
    head.loft([[-.165,.061,.258,-.031,.016],[-.13,.070,.279,-.026,.017],
      [-.036,.068,.308,-.014,.019],[.071,.085,.31,-.005,.020],
      [.125,.083,.303,-.009,.014]],hair,s*.146);
    head.loft([[-.154,.027,.067,.108,.007],[-.096,.038,.073,.117,.008],
      [.054,.040,.076,.123,.009],[.105,.051,.073,.126,.008]],hairShade,s*.155);
    head.box(s*.182,-.015,.080,.012,.066,.024,skin,.003);
    const sideTone = shifted(hair,.017);
    // Block highlights carry down the crown and separate the front locks.
    head.box(s*.178,.103,.028,.013,.028,.164,sideTone,.002);
    head.box(s*.184,.069,.070,.011,.030,.069,hairLight,.003);
    head.box(s*.182,.061,.016,.013,.039,.039,sideTone,.002);
    head.box(s*.178,.032,-.120,.015,.045,.039,sideTone,.004);
  }
  for (const [x,w,y,tone] of [
    [-.121,.039,.007,hairShade],[-.088,.041,.046,hairLight],[-.050,.036,.055,hair],
    [-.014,.038,.031,hairLight],[.024,.040,.038,hair],[.061,.034,.056,hairLight],
    [.095,.038,.046,hair],[.129,.036,.025,hair],
  ]) {
    head.loft([[y,w*.94,.044,.140,.005],[.102,w,.053,.139,.007]],tone,x);
    if (x>-.10 && x<.11) {
      head.box(x,y+( .102-y )*.65,.164,w*.67,.021,.006,shifted(tone,.051),.001);
    }
  }

  if (config.glasses !== "none") {
    const frame = "#242027", lens = "#34333e";
    head.box(0,.010,.172,.049,.018,.017,frame,.002);
    for (const s of [-1,1]) {
      const x=s*.080;
      head.loft([[-.026,.088,.020,.166,.006],[-.014,.132,.027,.165,.007],
        [.042,.133,.028,.163,.007],[.051,.114,.019,.162,.004]],frame,x);
      head.loft([[-.017,.076,.009,.181,.004],[-.006,.106,.009,.180,.005],
        [.035,.105,.010,.180,.005]],lens,x);
      head.patch([[x-.048,-.011,.186],[x-.029,-.011,.186],[x+.011,.028,.185],
        [x-.009,.028,.185]],"#535461");
      head.patch([[x-.019,-.013,.186],[x-.008,-.013,.186],[x+.033,.026,.186],
        [x+.022,.026,.186]],"#444450");
      head.box(s*.152,.030,.099,.032,.019,.126,frame,.004);
    }
  } else {
    for (const s of [-1,1]) {
      head.box(s*.075,-.011,.150,.054,.028,.006,"#fff3e6",.003);
      head.box(s*.073,-.011,.154,.022,.029,.006,"#49362d",.002);
      head.box(s*.075,.023,.149,.062,.013,.006,hairShade,.002);
    }
  }
  head.done();

  const parts = {
    bodyPivot, headPivot, hipY: HIP, seatFrame: { active: false },
    seatRig: { depth: .214, heelDepth: .087 },
  };
  for (const [side,prefix] of [[1,"left"],[-1,"right"]]) {
    const arm=parts[prefix+"ArmPivot"]=pivot(bodyPivot,prefix+"Shoulder",side*.180,.472,side*.004);
    const upper=sculpt(arm,material);
    upper.loft([[-.272,.080,.081,0,.013],[-.162,.089,.090,.001,.015],
      [-.065,.100,.103,.002,.014],[.011,.105,.110,0,.014]],skin);
    upper.loft([[-.130,.112,.111,.002,.009],[-.119,.112,.114,.002,.009,shifted(pink,.019)],
      [-.025,.127,.125,0,.012],[.019,.102,.114,-.002,.014]],shifted(pink,-.025));
    upper.done();

    const elbow=parts[prefix+"Elbow"]=pivot(arm,prefix+"Elbow",0,-.257);
    const lower=sculpt(elbow,material);
    lower.loft([[-.240,.060,.062,.011,.008],[-.137,.074,.076,.008,.012],
      [-.009,.082,.083,0,.013],[.014,.083,.084,0,.012]],skin);
    const wrist = side===1 ? "#292528" : "#aaa5a2";
    lower.loft([[-.239,.071,.077,.011,.006],[-.214,.075,.078,.011,.007]],wrist);
    lower.box(0,-.227,.051,side===1?.046:.057,.014,.007,side===1?"#494249":"#c3bfc1",.002);
    lower.loft([[-.307,.052,.055,.014,.009],[-.288,.068,.070,.013,.010],
      [-.234,.063,.067,.012,.009]],skin);
    lower.box(-side*.029,-.270,.035,.026,.041,.030,shifted(skin,-.060),.005);
    lower.box(-side*.017,-.281,.047,.014,.024,.010,shifted(skin,-.105),.003);
    lower.done();
    parts[prefix+"HandMount"]=pivot(elbow,prefix+"HandMount",0,-.274,.049);

    const leg=parts[prefix+"LegPivot"]=pivot(bodyPivot,prefix+"Hip",side*.096,-.032,side*.022);
    const thigh=sculpt(leg,material);
    thigh.loft([[-.311,.108,.119,-.004,.011],[-.275,.116,.123,0,.013],
      [-.185,.138,.147,.003,.015],[-.120,.163,.177,.002,.016],
      [-.003,.178,.189,0,.015]],skin);
    thigh.loft([[-.091,.170,.175,.004,.013],[-.069,.177,.192,.004,.014],
      [-.012,.181,.204,0,.016],[.088,.160,.188,0,.016]],denim);
    thigh.loft([[-.093,.172,.181,.003,.011],[-.057,.180,.207,.003,.013]],cuff);
    thigh.box(side*.028,-.032,.109,.055,.015,.006,fade,.002);
    thigh.box(side*.013,-.047,.107,.039,.010,.006,fade,.002);
    thigh.done();

    const knee=parts[prefix+"Knee"]=pivot(leg,prefix+"Knee",0,-.297);
    const shin=sculpt(knee,material);
    const soleY=-(HIP-.032-.297);
    shin.loft([[soleY+.172,.083,.092,-.008,.009],[soleY+.235,.091,.099,-.009,.010],
      [soleY+.295,.106,.112,-.003,.011],[-.052,.113,.127,.002,.013],
      [-.034,.107,.118,.001,.011,shifted(skin,-.032)],
      [.009,.112,.121,-.003,.011]],skin);
    shin.loft([[soleY,.134,.224,.042,.009],[soleY+.012,.144,.238,.043,.011],
      [soleY+.044,.143,.234,.040,.011]],outsole);
    shin.loft([[soleY+.039,.143,.234,.040,.010],[soleY+.082,.141,.227,.040,.011],
      [soleY+.096,.137,.223,.043,.012],[soleY+.129,.116,.168,.024,.014]],leather);
    shin.loft([[soleY+.086,.112,.136,-.001,.014],[soleY+.158,.106,.128,-.009,.013],
      [soleY+.199,.113,.130,-.010,.012],[soleY+.211,.110,.125,-.010,.013,leatherLight]],leather);
    shin.box(0,soleY+.151,.061,.077,.098,.010,outsole,.005);
    shin.box(0,soleY+.051,.158,.111,.014,.008,leatherLight,.002);
    shin.box(0,soleY+.024,.159,.127,.012,.007,shifted(leather,.026),.001);
    for(const s of [-1,1]){
      shin.box(s*.070,soleY+.038,.053,.005,.009,.187,leatherLight,.001);
      shin.box(s*.035,soleY+.150,.068,.010,.083,.007,shifted(leather,.024),.002);
    }
    for (const dy of [.113,.136,.157,.178]) shin.box(0,soleY+dy,.069,.052,.008,.007,leatherLight,.001);
    shin.done();
  }

  const {leftArmPivot:la,rightArmPivot:ra,leftElbow:le,rightElbow:re,
    leftLegPivot:ll,rightLegPivot:rl,leftKnee:lk,rightKnee:rk}=parts;
  for(const arm of [la,ra])arm.rotation.order="YXZ";
  function setPose(state="idle",phase=0) {
    parts.seatFrame.active=false;
    bodyPivot.position.set(0,HIP,0);
    bodyPivot.rotation.set(0,0,0);
    headPivot.rotation.set(0,-.026,-.014);
    la.rotation.set(.035,.016,.158);
    ra.rotation.set(-.017,-.019,-.229);
    le.rotation.set(-.074,0,.018);
    re.rotation.set(-.111,0,.020);
    ll.rotation.set(0,.065,0);
    rl.rotation.set(0,-.112,0);
    lk.rotation.set(0,0,0); rk.rotation.set(0,0,0);

    if(state==="downed") {
      bodyPivot.position.y=.185;
      bodyPivot.rotation.x=-Math.PI/2;
    } else if(state==="walk"||state==="run"||state==="panic") {
      const run=state!=="walk", t=phase*(run?1.5:1), s=Math.sin(t);
      const step=run?.64:.37;
      bodyPivot.position.y+=Math.abs(Math.cos(t))*(run?.045:.022);
      bodyPivot.rotation.set(run?.15:.02,s*.046,0);
      headPivot.rotation.x=-bodyPivot.rotation.x*.68;
      ll.rotation.x=s*step; rl.rotation.x=-s*step;
      lk.rotation.x=Math.max(0,-s)*step*.75;
      rk.rotation.x=Math.max(0,s)*step*.75;
      la.rotation.x=-s*(run?.62:.31);
      ra.rotation.x=s*(run?.62:.31);
      le.rotation.x=re.rotation.x=run?-.69:-.11;
      if(state==="panic"){la.rotation.z=.40;ra.rotation.z=-.40;}
    } else if(phase) {
      const shift=Math.sin(phase*.44);
      headPivot.rotation.y+=shift*.038;
      la.rotation.x+=shift*.014;ra.rotation.x-=shift*.012;
    }
  }

  setPose();
  return {
    group,parts,config,setPose,
    meta:{id:config.id,name:config.name,body:config.body,height:HEIGHT*scale},
    setWalkPhase:phase=>setPose("walk",phase),
    dispose(){
      group.traverse(obj=>{if(obj.isMesh)obj.geometry.dispose();});
      material.dispose();
    },
  };
}
