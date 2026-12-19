import * as THREE from "three";
import { createWorldBox } from "./geometry.js";
import { createPixelMaterial } from "./textures.js";
import { FENDER_BENDER_POST_X, FENDER_BENDER_POST_Z } from "../shared/fender-bender-billboard.js";

function advertisingArt() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 288;
  const ctx = canvas.getContext("2d");
  const rect = (x, y, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); };
  const poly = (fill, xy) => {
    ctx.beginPath();
    ctx.moveTo(...xy[0]);
    for (const p of xy.slice(1)) ctx.lineTo(...p);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const ellipse = (x, y, rx, ry, fill) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const label = (word, x, y, size, color, max) => {
    ctx.font = `900 ${size}px Arial, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(word, x, y, max);
  };
  const navy = "#151f35", warm = "#fff0c1", yellow = "#ffc858", rust = "#ad4339";
  rect(0, 0, 640, 288, navy);
  rect(8, 8, 624, 272, warm);
  rect(13, 75, 614, 160, "#d68456");
  poly("#eca666", [[13,75],[628,75],[534,207],[13,234]]);
  ellipse(320, 161, 107, 82, "#ffcb6a");
  for (const x of [54, 583]) {
    poly(warm, [[x,100],[x+8,112],[x+24,115],[x+10,121],[x,138],[x-6,121],[x-20,116],[x-6,110]]);
    poly(yellow, [[x-23,152],[x-17,157],[x-8,158],[x-17,162],[x-22,169],[x-28,162],[x-36,158],[x-27,155]]);
  }
  function lawyer(x, flip, jacket, lapel, skin, hair, tie, glasses) {
    ctx.save();
    ctx.translate(x, 141);
    ctx.scale(flip, 1);
    // Offset shoulders and bent sleeve read as a lean, not a posed headshot.
    poly(navy, [[-62,80],[-61,19],[-46,-2],[-14,-13],[21,-9],[46,0],[61,15],[66,76]]);
    poly(jacket, [[-57,75],[-54,19],[-42,4],[-15,-5],[20,-4],[54,10],[59,20],[57,74]]);
    poly("#fcf0db", [[-14,-9],[18,-9],[16,48],[4,71],[-2,46]]);
    poly(lapel, [[-49,3],[-18,-7],[4,54],[-29,30],[-23,21]]);
    poly(lapel, [[17,-7],[43,1],[17,17],[26,25],[6,55]]);
    poly(tie, [[1,12],[13,12],[15,22],[11,43],[5,49],[0,38],[6,22]]);
    rect(-14,-18,24,17,skin);
    poly(navy, [[-38,-40],[-28,-63],[-3,-72],[24,-64],[38,-46],[34,-17],[15,0],[-16,-2],[-31,-16]]);
    poly(skin, [[-30,-40],[-23,-56],[-4,-63],[23,-56],[33,-40],[27,-17],[13,-6],[-13,-8],[-24,-19]]);
    poly(hair, [[-34,-42],[-29,-63],[-7,-72],[16,-69],[32,-57],[36,-42],[23,-44],[12,-52],[-10,-49],[-24,-34]]);
    rect(-16,-36,7,5,navy);
    rect(8,-37,8,5,navy);
    if (glasses) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = navy;
      ctx.strokeRect(-21,-41,17,13);
      ctx.strokeRect(4,-42,17,13);
      rect(-4,-38,9,3,navy);
    }
    poly("#793d39", [[-17,-24],[-4,-22],[7,-23],[20,-29],[13,-16],[3,-12],[-9,-15]]);
    poly("#fff6dd", [[-13,-23],[-4,-21],[8,-23],[16,-26],[11,-21],[1,-18],[-7,-19]]);
    poly(lapel, [[35,2],[53,7],[74,26],[102,28],[107,42],[65,43],[39,25]]);
    rect(100,28,10,13,"#eee0c4");
    poly(skin, [[106,28],[123,29],[132,36],[132,42],[109,44],[103,37]]);
    ctx.restore();
  }
  lawyer(192, 1, "#245066", "#39778a", "#de9469", "#44332f", "#ffbc55", true);
  lawyer(465, -1, "#873f56", "#ac5672", "#af694e", "#262235", "#5fcbc2", false);

  // One busted sedan, a skewed bonnet, scuffed nose and buckled door.
  ellipse(327, 228, 202, 14, "#8d4a40");
  poly(navy, [[124,177],[180,171],[208,157],[264,149],[373,148],[425,165],[469,168],[510,147],[524,162],[529,193],[515,215],[451,222],[150,222],[124,208]]);
  poly("#55afa2", [[128,181],[179,176],[211,161],[267,154],[372,152],[419,171],[468,175],[506,156],[519,164],[510,190],[518,196],[507,209],[450,217],[154,217],[133,205]]);
  poly("#243a56", [[202,178],[216,163],[267,156],[295,156],[293,177]]);
  poly("#32465d", [[308,156],[370,155],[407,173],[391,177],[308,177]]);
  poly("#87c9bc", [[130,182],[212,180],[413,179],[475,178],[505,164],[496,179],[449,188],[156,192]]);
  poly("#367b80", [[320,188],[374,183],[403,194],[380,204],[410,216],[370,216],[363,205]]);
  poly("#244e64", [[383,181],[392,187],[384,193],[401,198],[385,204],[398,215],[374,208],[383,201],[365,195],[381,189]]);
  poly(rust, [[491,178],[518,163],[510,183],[521,191],[508,204],[484,204],[495,196],[483,190]]);
  poly(warm, [[492,171],[502,162],[505,166],[498,173],[510,175],[501,178],[490,177]]);
  rect(143,194,20,7,"#eeac54");
  poly("#ffde9a", [[489,184],[508,177],[506,187],[501,194],[490,193]]);
  poly("#252d40", [[494,203],[511,194],[517,201],[511,211],[487,218]]);
  poly("#6a8f8b", [[148,211],[490,211],[489,215],[152,216]]);
  for (const x of [204, 447]) {
    ellipse(x, 213, 25, 24, navy);
    ellipse(x, 214, 15, 15, "#aab0a4");
    ellipse(x, 214, 8, 8, "#466477");
  }
  // Their hands overlap the roof line so they share the same wreck.
  poly("#de9469", [[292,170],[300,165],[316,167],[324,172],[322,177],[302,177]]);
  poly("#af694e", [[355,168],[373,167],[380,174],[376,179],[356,177],[351,174]]);
  rect(13,13,614,62,warm);
  label("FENDER & BENDER", 320, 46, 63, navy, 586);
  rect(13, 237, 614, 38, navy);
  label("SAME WRECK. TWO LAWYERS.", 320, 258, 27, yellow, 595);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  return map;
}

export function createFenderBenderBillboard() {
  const group = new THREE.Group();
  const steel = createPixelMaterial("#424b50"), trim = createPixelMaterial("#637174");
  const concrete = createPixelMaterial("#aaa291"), slate = createPixelMaterial("#263038");
  const put = (w, h, d, mat, x, y, z) => {
    const mesh = createWorldBox(w, h, d, mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  const postZ = FENDER_BENDER_POST_Z;
  for (const x of FENDER_BENDER_POST_X) {
    put(.96,.17,1.0,concrete,x,.085,postZ);
    put(.42,5.28,.38,steel,x,2.68,postZ);
    put(.20,4.96,.06,trim,x,2.64,postZ+.21);
    put(.54,.12,.56,trim,x,.27,postZ);
    put(.25,1.28,.14,trim,x,4.51,postZ-.28).rotation.x = .45;
    put(.14,.75,.12,steel,x,3.3,postZ+.39).rotation.x = -.62;
    put(.46,.12,.25,trim,x,3.51,postZ+.61);
  }
  put(8.96,4.08,.22,steel,0,5.62,.04);
  put(8.84,3.93,.06,slate,0,5.62,-.105);
  // Rear slats, standoff frame and an underslung maintenance catwalk.
  for (let i = -4; i <= 4; i++) put(.055,3.89,.045,trim,i*.97,5.62,-.145);
  for (const y of [3.78,5.40,7.46]) put(8.76,.12,.09,steel,0,y,-.18);
  put(8.5,.09,.73,trim,0,3.56,-.29);
  put(8.58,.09,.14,steel,0,3.59,.34);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(8.78,3.951), new THREE.MeshBasicMaterial({map:advertisingArt()}));
  art.position.set(0,5.62,.154);
  group.add(art);
  return group;
}
