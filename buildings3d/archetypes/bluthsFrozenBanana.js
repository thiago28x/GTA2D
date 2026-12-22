import * as THREE from "three";
import { createSignLettering } from "../world-sign.js";

const PAINT = {
  yellow: "#ffd315", peel: "#ffdd1a", darkPeel: "#e7b210",
  stem: "#38251a", cut: "#957552", skid: "#211e1a",
  red: "#a51e29", wine: "#52242a", darkWine: "#381b22",
  cream: "#f1ecdf", navy: "#202d74", silver: "#aeb6ba", steel: "#657176",
};

const SIGN_WIDTH = 3.22;
const SIGN_HEIGHT = 1.36;

// Printed detail lives on paintable surfaces, not on a flat photograph of the stand.
function paintAtlas(textures) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const fill = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const line = (color, width, points) => {
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const fruit = (x, y, s, mirror = false) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(mirror ? -s : s, s);
    ctx.beginPath();
    ctx.moveTo(-2, -25);
    ctx.bezierCurveTo(3, -13, -9, 2, -3, 16);
    ctx.bezierCurveTo(0, 24, 5, 26, 10, 25);
    ctx.bezierCurveTo(23, 17, 18, -9, 3, -26);
    ctx.closePath();
    ctx.fillStyle = "#e4ab16";
    ctx.fill();
    ctx.strokeStyle = "#a26f19";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    line("#ffe785", 2.5, [[1,-17],[8,-5],[11,9],[8,19]]);
    line("#563724", 4, [[1,-24],[-1,-28]]);
    line("#563724", 3, [[9,23],[9,25]]);
    ctx.restore();
  };

  // Main sign tile, with the reference's interrupted blue keyline.
  fill("#f5f1e9", 0, 0, 512, 218);
  line("#222e73", 2.8, [[140,101],[87,101],[85,105],[85,121]]);
  line("#222e73", 2.8, [[87,155],[87,182],[91,186],[181,186]]);
  line("#222e73", 2.8, [[156,101],[433,101],[439,107],[439,180],[433,186],[417,186]]);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.strokeStyle = "#ae7910";
  ctx.lineWidth = 1.1;
  ctx.fillStyle = "#e8b916";
  ctx.font = 'italic 900 75px "Arial Rounded MT Bold", "Trebuchet MS", "Arial Black", sans-serif';
  ctx.strokeText("BLUTH'S", 266, 51, 348);
  ctx.fillText("BLUTH'S", 266, 51, 348);
  ctx.fillStyle = "#202e75";
  ctx.font = '900 53px "Arial Black", Arial, sans-serif';
  ctx.fillText("FROZEN", 306, 133, 248);
  ctx.fillText("BANANA", 306, 172, 251);
  ctx.save();
  ctx.translate(113,144);
  ctx.rotate(-.25);
  ctx.fillStyle = "#211d17";
  ctx.font = 'bold italic 41px "Brush Script MT", "Segoe Script", cursive';
  ctx.fillText("Original", 0, 0, 137);
  ctx.restore();

  // The shutters carry the two blue-framed menus from the reference.
  for (const [x, variant] of [[0, 0], [124, 1]]) {
    const y = 229;
    fill("#263678", x, y, 116, 204);
    fill("#efca29", x+5, y+5, 106, 41);
    fill("#f2eee0", x+5, y+51, 106, 148);
    const iconX = x+(variant ? 96 : 25);
    fill("#263776", iconX-9, y+13, 17, 22);
    fruit(iconX-4, y+24, .39, variant === 1);
    const copyX = x+(variant ? 17 : 54);
    for (let i=0; i<3; i++) line("#28335b", 2, [[copyX,y+15+i*8],[copyX+23-i*5,y+16+i*8]]);
    line("#b63243", 4, [[x+12,y+61],[x+40,y+60],[x+77,y+62],[x+103,y+60]]);
    line("#fffaf0", 1.2, [[x+17,y+61],[x+47,y+61],[x+94,y+61]]);
    for (let i=0; i<2; i++) {
      const rowY = y+95+i*66;
      const side = (variant+i)%2 === 0;
      fruit(x+(side ? 25 : 94), rowY+2, .62, !side);
      const contentX = x+(side ? 50 : 19);
      line("#ce3639", 2.7, [[contentX+7,rowY-11],[contentX+18,rowY-11]]);
      for (let j=0; j<4; j++) line(j<2 ? "#334a91" : "#645345", j<2 ? 2 : 1,
        [[contentX,rowY+j*5-3],[contentX+22+(j%2)*8,rowY+j*5-2]]);
    }
  }

  // Small framed portrait behind the hatch, drawn in the game's pixel style.
  fill("#553326", 254, 229, 78, 82);
  fill("#623e2d", 259, 234, 68, 72);
  fill("#2c2226", 266, 282, 54, 22);
  fill("#33333a", 274, 272, 39, 32);
  fill("#c5aa87", 284, 248, 18, 21);
  fill("#815942", 282, 252, 4, 12);
  fill("#452f27", 285, 246, 16, 5);
  fill("#836047", 287, 255, 3, 2);
  fill("#836047", 296, 255, 3, 2);
  fill("#9d7153", 288, 266, 11, 6);
  fill("#eee5d7", 287, 274, 13, 25);
  fill("#553143", 292, 280, 4, 20);
  fill("#c4a079", 271, 280, 7, 8);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  textures.push(map);
  return map;
}

/** The stand's shop window is a real recess, with an open booth behind it. */
export function buildBluthsFrozenBanana(recipe, textures = []) {
  const root = new THREE.Group();
  const { bodyWidth, bodyDepth } = recipe.dimensions;
  const hw = bodyWidth / 2, hd = bodyDepth / 2;
  root.userData.supportSize = [bodyWidth, bodyDepth, 0, 0];
  const palette = new Map();
  const mat = (color, glow = color === "yellow" || color === "peel" ? .11 : 0) => {
    const hex = PAINT[color] ?? color;
    const key = hex + "/" + glow;
    if (!palette.has(key)) palette.set(key, new THREE.MeshLambertMaterial({
      color: hex, flatShading: true, emissive: glow ? hex : 0x000000, emissiveIntensity: glow,
    }));
    return palette.get(key);
  };
  const add = (geometry, material, name, x = 0, y = 0, z = 0, parent = root, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    parent.add(mesh);
    return mesh;
  };
  const box = (w,h,d,x,y,z,c,name,parent) =>
    add(new THREE.BoxGeometry(w,h,d),mat(c),name,x,y,z,parent);
  const cylinder = (r,h,x,y,z,c,name,rt=r,n=10) =>
    add(new THREE.CylinderGeometry(rt,r,h,n),mat(c),name,x,y,z);
  const map = paintAtlas(textures);
  const print = map && new THREE.MeshLambertMaterial({
    map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .25,
  });
  const atlasUV = (geometry,x,y,w,h) => {
    const uv = geometry.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setXY(i,
      (x+.5+uv.getX(i)*(w-1))/512, 1-(y+h-.5-uv.getY(i)*(h-1))/512);
    return geometry;
  };
  const decal = (w,h,x,y,z,tile,name,parent) => {
    if (print) add(atlasUV(new THREE.PlaneGeometry(w,h),...tile),print,name,x,y,z,parent,false);
    else box(w,h,.01,x,y,z,"cream",name,parent);
  };

  const footprint = [
    [-1.01,hd],[1.01,hd],[hw,.65],[hw,-.67],[.91,-hd],[-.91,-hd],[-hw,-.67],[-hw,.65],
  ];
  const polygon = (points) => new THREE.Shape(points.map(([x,y]) => new THREE.Vector2(x,y)));
  const slab = (points,y,h,color,name) => {
    const geometry = new THREE.ExtrudeGeometry(polygon(points.map(([x,z]) => [x,-z])),
      { depth: h, bevelEnabled: false, curveSegments: 1 });
    geometry.rotateX(-Math.PI/2);
    return add(geometry,mat(color),name,0,y,0);
  };
  // Lofted eight-sided shell. Rings share the same outline so the peel's
  // longitudinal facets continue from the lower yellow kiosk into the crown.
  const loft = (rings, color, name, startSide = 0, { inside = false } = {}) => {
    const position = [], indices = [], colors = [];
    const tint = [1,.91,.83,.78,.79,.85,.89,.96];
    const paletteColor = new THREE.Color(PAINT[color] ?? color);
    for (let level=0; level<rings.length-1; level++) {
      for (let i=startSide; i<footprint.length; i++) {
        const j = (i+1)%8, start = position.length/3;
        for (const [course,side] of [[level,i],[level,j],[level+1,j],[level+1,i]]) {
          const [y, dx, sx, sz, dz=0] = rings[course];
          const [x,z] = footprint[side];
          position.push(x*sx+dx,y,z*sz+dz);
          colors.push(paletteColor.r*tint[i],paletteColor.g*tint[i],paletteColor.b*tint[i]);
        }
        if (inside) indices.push(start,start+2,start+1,start,start+3,start+2);
        else indices.push(start,start+1,start+2,start,start+2,start+3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(position,3));
    geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    return add(geometry,new THREE.MeshLambertMaterial({
      vertexColors: true, flatShading: true, emissive: inside ? 0x532124 : 0x755300,
      emissiveIntensity: inside ? .15 : .26,
    }),name);
  };
  slab(footprint.map(([x,z])=>[x*.985,z*.985]),0,.15,"skid","Black octagonal kickplate");
  loft([[.14,0,1,1],[1.321,0,1,1]],"yellow","Faceted yellow base");
  slab(footprint.map(([x,z])=>[x*.975,z*.975]),1.25,.095,"darkWine","Raised service floor");
  loft([[1.320,0,1,1],[3.09,0,1,1]],"yellow","Kiosk side and back shell",1);
  loft([[1.34,0,.965,.95],[3.01,0,.965,.95]],"wine","Closed burgundy hatch lining",1,{ inside: true });
  for (const side of [-1,1]) {
    box(.145,1.74,.14,side*.985,2.185,1.12,"peel","Hatch jamb");
  }
  slab(footprint,3.005,.155,"peel","Yellow fascia over hatch");
  loft([[3.155,0,1,1],[3.70,-.02,.9,.91],[4.25,-.12,.73,.78],
    [4.80,-.34,.53,.60],[5.30,-.55,.36,.42],[5.62,-.70,.23,.28,-.04],
    [5.77,-.78,.17,.20,-.06]],"peel","Swept, faceted banana crown");
  const stalk = cylinder(.297,.50,-.86,5.948,-.065,"stem","Slanted brown banana stalk",.315,10);
  stalk.rotation.z = .34;
  const cut = add(new THREE.CircleGeometry(.313,10),mat("cut"),"Flat cut surface");
  cut.rotation.x = -Math.PI/2;
  stalk.add(cut);
  cut.position.set(0,.251,0);

  // Wavy sign with the left/right reverse curves of the photo, in real depth.
  const shape = new THREE.Shape();
  shape.moveTo(-1.41,.68);
  shape.lineTo(1.51,.68);
  shape.bezierCurveTo(1.68,.46,1.67,.17,1.43,-.05);
  shape.bezierCurveTo(1.23,-.25,1.20,-.46,1.43,-.68);
  shape.lineTo(-1.50,-.68);
  shape.bezierCurveTo(-1.70,-.46,-1.71,-.22,-1.51,-.035);
  shape.bezierCurveTo(-1.32,.15,-1.30,.42,-1.41,.68);
  const sx = -.10, sy = 3.94, sz = 1.235;
  for (const x of [-.83,.75]) box(.095,.87,.39,x,3.45,1.11,"darkPeel","Sign bracket");
  add(new THREE.ExtrudeGeometry(shape,{ depth:.075,bevelEnabled:false,curveSegments:6 }),
    mat("red"),"S-shaped red sign rim",sx,sy,sz);
  const plate = new THREE.ShapeGeometry(shape,6);
  const uv = plate.attributes.uv;
  const points = plate.attributes.position;
  for (let i=0;i<uv.count;i++) uv.setXY(i,.5+points.getX(i)/SIGN_WIDTH,.5+points.getY(i)/SIGN_HEIGHT);
  const face = add(atlasUV(plate,0,0,512,218),print ?? mat("cream"),"Bluth's Original Frozen Banana",sx,sy,sz+.077,root,false);
  face.scale.set(.97,.925,1);
  if (!print) for (const [word,w,h,x,y,color] of [
    ["BLUTH'S",2.27,.37,0,.30,"#d7a710"],["ORIGINAL",.72,.15,-.98,-.18,"#211e19"],
    ["FROZEN",1.62,.245,.41,-.12,PAINT.navy],["BANANA",1.62,.245,.41,-.40,PAINT.navy],
  ]) {
    const letters = createSignLettering(word,w,h,{ color,depth:0,compact:true });
    letters.position.set(sx+x,sy+y,sz+.08);
    root.add(letters);
  }

  const counter = [[-1.09,.91],[1.09,.91],[1.123,1.23],[.75,1.52],
    [.25,1.56],[-.52,1.53],[-1.05,1.35],[-1.13,1.22]];
  slab(counter,1.205,.095,"skid","Dark counter underside");
  slab(counter.map(([x,z])=>[x*1.017,1.14+(z-1.14)*1.04]),1.30,.080,"red","Curved red service counter");
  for (const side of [-1,1]) {
    const leaf = new THREE.Group();
    leaf.position.set(side*1.05,2.15,1.145);
    leaf.rotation.y = side*.16;
    root.add(leaf);
    box(1.10,1.63,.060,side*.55,0,0,"yellow","Open yellow menu shutter",leaf);
    decal(.87,1.43,side*.54,-.005,.032,[side===-1?0:124,229,116,204],"Blue-framed menu card",leaf);
    for (const y of [-.61,.61]) box(.09,.082,.079,side*.051,y,0,"darkPeel","Shutter hinge",leaf);
  }

  // Counter and visible interior props. No entry or shop interactions.
  box(.55,1.15,.57,-.64,1.94,.14,"cream","Off-white freezer cabinet");
  for (let i=0;i<3;i++) {
    box(.52,.34,.035,-.64,1.58+i*.353,.446,"#ddd9cf","Freezer drawer");
    box(.21,.033,.027,-.55,1.65+i*.353,.468,"steel","Drawer pull");
  }
  box(.59,.052,.60,-.64,2.527,.14,"cream","Freezer worktop");
  box(.25,.055,.20,-.71,2.566,.08,"steel","Storage box");
  box(.28,.049,.20,-.745,2.615,.08,"cream","Tissue dispenser");
  box(.59,.63,.048,.10,2.48,-1.079,"#8d6440","Portrait frame");
  decal(.50,.535,.10,2.48,-1.053,[254,229,78,82],"Portrait of a suited man",root);

  function hangingBanana(x,y,z,tilt,scale) {
    const group = new THREE.Group();
    group.position.set(x,y,z);
    group.rotation.z=tilt;
    group.scale.setScalar(scale);
    root.add(group);
    const sides = 7;
    const p = [], idx = [];
    for (let i=0; i<=8; i++) {
      const t = i/8, a = 1.13+2.13*t;
      const r = .018+.071*Math.sin(Math.PI*t)**.75;
      for (let j=0; j<sides; j++) {
        const b = 2*Math.PI*j/sides;
        p.push((.22+r*Math.cos(b))*Math.cos(a),(.29+r*Math.cos(b))*Math.sin(a),r*Math.sin(b));
        if (i<8) {
          const k=i*sides+j, l=i*sides+(j+1)%sides;
          idx.push(k,l,k+sides,l,l+sides,k+sides);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
    g.computeVertexNormals();
    add(g,mat("peel"),"One curved banana",0,0,0,group);
    box(.045,.044,.043,-.24,-.036,0,"stem","Fruit tip",group);
  }
  hangingBanana(.84,2.72,.66,-.25,.84);
  hangingBanana(.75,2.64,.55,.05,.86);
  hangingBanana(.81,2.10,.64,.33,.90);
  hangingBanana(.89,2.04,.50,.51,.77);

  box(.53,.066,.35,-.68,1.415,1.25,"silver","Register plinth");
  box(.46,.13,.31,-.68,1.507,1.25,"steel","Register");
  const keys=box(.43,.045,.21,-.68,1.589,1.305,"silver","Slanted key bed");
  keys.rotation.x=.14;
  for (let i=0;i<3;i++) box(.31,.008,.017,-.68,1.61-i*.006,1.275+i*.044,"steel","Key rows");
  box(.053,.17,.061,-.78,1.67,1.125,"skid","Till display post");
  box(.216,.12,.064,-.78,1.764,1.123,"skid","Till display");
  box(.166,.061,.01,-.78,1.772,1.159,"#c9be7c","Till display numerals");
  cylinder(.143,.239,.78,1.498,1.195,"silver","Stainless topping canister",.146,10);
  cylinder(.149,.047,.78,1.641,1.195,"steel","Steel canister lid",.127,10);
  cylinder(.038,.030,.78,1.676,1.195,"silver","Canister knob",.032,8);
  box(.17,.203,.125,.53,1.481,1.315,"steel","Napkin dispenser");
  box(.133,.151,.023,.53,1.485,1.39,"cream","Napkin stack");
  cylinder(.043,.168,.349,1.464,1.346,"darkWine","Chocolate squeeze bottle",.038,8);
  cylinder(.035,.068,.349,1.571,1.346,"cream","Bottle cap",.012,7);

  function stringLight(points, lamps) {
    const knots = points.map(([x,y,z])=>new THREE.Vector3(x,y,z));
    const cable = new THREE.CatmullRomCurve3(knots);
    add(new THREE.TubeGeometry(cable,24,.008,4,false),mat("skid"),"Hatch festoon cable");
    for (const [where, color] of lamps) {
      const v = cable.getPoint(where);
      add(new THREE.SphereGeometry(.084,8,6),mat(color,.2),"Colored festoon bulb",v.x,v.y,v.z,root,false);
    }
  }
  stringLight([[-.98,3.24,1.27],[-1.10,2.86,1.28],[-1.04,2.53,1.29],[-1.13,2.12,1.31],[-1.055,1.76,1.31],[-1.03,1.37,1.31]],
    [[.04,"#c62d28"],[.30,"#ff861b"],[.63,"#2848ad"],[.96,"#699b32"]]);
  stringLight([[1.01,3.19,1.27],[1.13,2.90,1.29],[1.125,2.56,1.30],[1.075,2.15,1.32],[1.145,1.76,1.33],[1.07,1.37,1.35]],
    [[.01,"#fb861c"],[.34,"#d22e34"],[.68,"#76b542"]]);
  stringLight([[-1.02,1.28,1.29],[-.65,1.22,1.43],[-.10,1.20,1.49],[.54,1.22,1.50],[1.02,1.28,1.30]],
    [[.19,"#bd282a"],[.56,"#fa8619"],[.96,"#2f4eb1"]]);

  return root;
}
