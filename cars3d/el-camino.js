import * as THREE from "three";
import { afterhoursDecalCanvas, paintAfterhoursDecal } from "./afterhours-decal-painter.js";
import { createPixelMaterial, finalizePixelTexture, shadeHex } from "./textures.js";

// One atlas and one static mesh for all the coachwork, including the lamps.
// +X is forward. The normal catalog wheel pivots and sprung body stay in use.
const SIDES = [-1, 1];
const BEAMS = [.435, .625], BEAM_Y = .464, TAIL_Z = .688;
const STEEL = "#8b99a8", CHROME = "#d6e3ee", GLINT = "#fcfff9";
const BLACK = "#141820", RUBBER = "#252932";

function sheet(width,height=width) {
  const c = document.createElement("canvas");
  c.width=width;c.height=height;
  return c.getContext("2d");
}

function disk(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

export function createRallyWheelTexture() {
  const c = sheet(64);
  c.fillStyle = "#15171e";
  c.fillRect(0, 0, 64, 64);
  for (const [radius, color] of [[29,RUBBER],[26,"#17191f"],[22,STEEL],[21,GLINT],[19,STEEL],[17,BLACK]]) {
    disk(c, 32, 32, radius, color);
  }
  c.translate(32, 32);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = STEEL;
    c.fillRect(-4, -18, 8, 15);
    c.fillStyle = CHROME;
    c.fillRect(-3, -18, 5, 15);
    c.fillStyle = GLINT;
    c.fillRect(-2, -17, 2, 11);
    c.rotate(Math.PI * .4);
  }
  disk(c, 0, 0, 7, STEEL);
  disk(c, 0, 0, 5, CHROME);
  disk(c, 0, 0, 3, RUBBER);
  return finalizePixelTexture(c.canvas);
}

// Tile coordinates are in pixels (top left origin), inset to keep adjacent
// paint out of the edges. Solids use single swatches on the last scanline.
function coachwork(c, style, palette) {
  const pos = [], uv = [], swatches = new Map();
  const batches = { paint:[], trim:[], chrome:[], glass:[] };
  const isPaint = color => [palette.body,palette.bodyLight,palette.bodyDark,palette.accent].includes(color);
  function face(points, paint, normal, surface) {
    const key = !style ? "paint" : surface || (
      paint === CHROME || paint === GLINT || paint === STEEL ? "chrome" : isPaint(paint) ? "paint" : "trim");
    const indices = batches[key];
    const n = pos.length / 3;
    if (typeof paint === "string" && !swatches.has(paint)) {
      const x = swatches.size;
      c.fillStyle = paint;
      c.fillRect(x, 255, 1, 1);
      swatches.set(paint, [x + .5, 255.5]);
    }
    const solid = swatches.get(paint);
    points.forEach((p, i) => {
      const [u, v] = solid || paint[i];
      pos.push(...p);
      uv.push(u / (style?.graphics?512:256), 1 - v / 256);
    });
    // Signed dominant axis (+/-1=X, +/-2=Y, +/-3=Z) lets both sides
    // share a profile without mirroring the winding or the artwork.
    const [a,b,d] = points;
    const i = Math.abs(normal) % 3, j = (i + 1) % 3;
    const reverse = normal * ((b[i]-a[i])*(d[j]-a[j]) - (b[j]-a[j])*(d[i]-a[i])) < 0;
    for (let k = 1; k < points.length - 1; k++) {
      if (reverse) indices.push(n, n+k+1, n+k);
      else indices.push(n, n+k, n+k+1);
    }
  }
  function box(x, y, z, dx, dy, dz, color) {
    const p = (a,b,d) => [x + a*dx/2, y + b*dy/2, z + d*dz/2];
    for (const s of SIDES) {
      face([p(s,-1,-1),p(s,-1,1),p(s,1,1),p(s,1,-1)],color,s);
      face([p(-1,s,-1),p(1,s,-1),p(1,s,1),p(-1,s,1)],color,2*s);
      face([p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s)],color,3*s);
    }
  }
  function finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(Object.values(batches).flat());
    g.computeVertexNormals();
    const map = finalizePixelTexture(c.canvas);
    let material;
    if (style) {
      map.magFilter = THREE.LinearFilter;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.generateMipmaps = true;
      map.anisotropy = 4;
      material = [
        new THREE.MeshPhysicalMaterial({ map, ...style.finish }),
        new THREE.MeshStandardMaterial({ map, roughness:.62, metalness:.08 }),
        new THREE.MeshPhysicalMaterial({ map, roughness:.35, metalness:.69, envMapIntensity:1.15 }),
        new THREE.MeshPhysicalMaterial({ map, roughness:.25, metalness:.14, clearcoat:.8, envMapIntensity:.76 }),
      ];
      let offset=0;
      Object.values(batches).forEach((list,index)=>{
        if(list.length)g.addGroup(offset,list.length,index);
        offset+=list.length;
      });
    } else {
      material = createPixelMaterial(map);
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.name = "ElCaminbro";
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  return {face, box, finish};
}

function tile(x,y,w,h) {
  return [[x+.5,y+h-.5],[x+w-.5,y+h-.5],[x+w-.5,y+.5],[x+.5,y+.5]];
}

function atlas(c, p, style, decal) {
  const rect = (color,x,y,w,h) => { c.fillStyle = color; c.fillRect(x,y,w,h); };
  const path = (color, pts, stroke = false) => {
    c.beginPath();
    for (const [x,y] of pts) c.lineTo(x,y);
    if (stroke) { c.strokeStyle = color; c.stroke(); }
    else { c.fillStyle = color; c.fill(); }
  };
  function vinyl(x,y,w,h,panel) {
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
    c.translate(x,y);c.scale(w/100,h/50);
    if(panel.name!=="side"){c.translate(100,50);c.rotate(Math.PI);}
    style.graphics(c,panel);
    c.restore();
  }
  const red = p.accent, wine = shadeHex(red,-.15), hot = shadeHex(red,.065);
  const seam = shadeHex(p.body,-.29);
  // Reuse the same paint and trim positions on both sides. A separate custom
  // tile lets the far-side race numbers read normally without flipping the truck.
  function paintSide(offset,reverseText){
    c.save();c.translate(offset,0);
    rect(p.body,0,0,248,36);
    rect(p.bodyLight,0,0,248,3);
    rect(shadeHex(p.body,.03),0,3,248,4);
    rect(shadeHex(p.body,-.06),0,14,248,1);
    rect(p.bodyDark,0,31,248,5);
    if (style?.graphics) vinyl(0,0,248,36,{name:"side",width:3.64,length:.48,
      badge:{x:53,y:25,r:.146},run:[32,68],reverseText});
    else {
      rect(red,0,18,169,11);
      rect(wine,0,27,169,2);
      rect(hot,0,18,169,1);
      path(red,[[157,19],[166,0],[180,0],[170,29],[160,29]]);
      path(wine,[[170,29],[180,0]],true);
    }
    const sprite=afterhoursDecalCanvas(decal);
    if(sprite) paintAfterhoursDecal(c,decal,132,17,17*sprite.width/sprite.height,22);
    rect(CHROME,0,31,248,1);
    rect(seam,0,33,248,2);
    path(seam,[[101,0],[101,26],[104,29],[165,29],[166,26],[166,0]],true);
    rect(seam,106,5,11,3);
    rect(CHROME,106,5,10,1);
    rect(BLACK,109,9,2,2);
    rect("#472216",169,7,6,6);
    rect("#ffcb6d",170,8,4,3);
    rect("#913318",171,9,2,4);
    rect("#692e16",230,15,8,4);
    rect("#ff8c2a",231,16,6,2);
    rect("#7a251c",3,14,7,4);
    rect("#ef4034",4,15,5,2);
    c.restore();
  }
  paintSide(0,false);
  if(style?.graphics)paintSide(256,true);
  // Hood and pinstripes, looking from the windshield towards the nose.
  rect(p.body,0,40,112,80);
  if (style?.hood === "carbon") {
    rect("#242831",0,40,112,80);
    for(let x=0;x<112;x+=3)for(let y=40;y<120;y+=3) {
      if(((x+y)/3|0)%2)rect("#313641",x,y,3,3);
    }
  }
  if (style?.graphics) {
    vinyl(0,40,112,80,{name:"hood",width:1.54,length:1.08,
      badge:{x:73,y:19,r:.164}});
    rect(p.body,120,188,47,18);
    vinyl(120,188,47,18,{name:"roof",width:1.218,length:.536});
  } else {
    rect(red,0,110,112,10);
    rect(red,34,40,44,80);
    rect(hot,34,40,2,70);
    rect(wine,76,40,2,70);
    for (const x of [29,80]) rect(red,x,40,3,71);
  }
  for (const x of [11,100]) {
    rect(style?.hood === "carbon" ? "#12161d" : seam,x,40,1,80);
    rect(style?.hood === "carbon" ? "#3b424e" : p.bodyLight,x-1,40,1,70);
  }
  rect(BLACK,16,116,80,4);
  for(let x=18;x<96;x+=4) rect("#484650",x,117,2,2);
  // Windshield and backlight. A dark top strip, glints, wipers and mirror.
  const tint = style?.glass;
  for (const y of [40,86]) {
    rect(CHROME,120,y,116,42);
    rect(BLACK,121,y+1,114,40);
    rect(tint ? shadeHex(tint,-.045) : "#162836",124,y+3,108,36);
    rect(tint ?? "#233e50",124,y+8,108,29);
    path(tint ? shadeHex(tint,.09) : "#33566b",[[131,y+8],[165,y+8],[146,y+34],[124,y+34],[124,y+18]]);
    path(tint ? shadeHex(tint,.115) : "#426578",[[168,y+8],[172,y+8],[153,y+34],[149,y+34]]);
    rect(tint ? shadeHex(tint,.125) : "#47687c",204,y+10,20,2);
    rect(BLACK,171,y+6,14,5);
  }
  for(const x of [130,180]) path(BLACK,[[x,76],[x+39,72],[x+39,74],[x,78]]);
  // Stamped cargo floor. Leave a dark continuous seam at each edge.
  rect(p.bedDark,0,126,112,96);
  rect(p.bedFloor,3,129,106,90);
  for(let y=132;y<218;y+=8) {
    rect(style?.bed === "liner" ? "#3e4650" : "#b7732e",6,y,100,2);
    rect(style?.bed === "liner" ? "#1d212a" : "#743f17",6,y+2,100,2);
  }
  // Tailgate, centered model badge, rear plate, and fluted sealed beam.
  rect(p.bodyDark,120,133,128,30);
  rect(p.body,122,134,124,27);
  rect(p.bodyLight,122,134,124,2);
  rect(seam,176,136,16,4);
  rect(CHROME,177,136,14,2);
  c.font = "bold 10px monospace";
  c.textAlign = "center";
  c.fillStyle = "#4c2e22";
  [..."CHEVRE"].forEach((ch,i) => c.fillText(ch,146+i*15,153));
  c.fillStyle = GLINT;
  [..."CHEVRE"].forEach((ch,i) => c.fillText(ch,146+i*15,152));
  rect(RUBBER,120,168,44,17);
  rect("#ffebbd",122,170,40,13);
  c.fillStyle = "#332c2a";
  c.fillText("EL-59",142,180);
  rect("#8595a9",172,168,32,32);
  disk(c,188,184,15,"#dee9ed");
  disk(c,188,184,12,style?.lens ?? "#fff5dc");
  for (let x=179;x<199;x+=4) rect("#b6c3c7",x,176,1,16);
  rect(GLINT,180,176,16,4);
  rect("#c3cfda",180,192,16,2);
  // Side glass sits between the chrome drip rails and the belt moulding.
  rect(CHROME,120,208,96,34);
  rect(BLACK,121,209,94,32);
  rect(tint ?? "#1a303f",124,211,89,27);
  path(tint ? shadeHex(tint,.09) : "#335365",[[135,212],[154,212],[144,236],[127,236]]);
  rect(tint ? shadeHex(tint,.125) : "#486781",169,214,18,2);
  rect(BLACK,198,211,3,28);
}

function bodySides({face}, spec, style) {
  const p = spec.palette;
  const contour = [[-1.84,.17],[-1.454,.17]];
  for (const {x,y,archR:r} of spec.wheels) {
    if (x>0) contour.push([-.46,.17],[.72,.17]);
    contour.push([x-r,.17]);
    for (let n=0;n<=8;n++) {
      const a = n*Math.PI/8;
      contour.push([x-r*Math.cos(a),y+r*Math.sin(a)]);
    }
    contour.push([x+r,.17]);
  }
  contour.push([1.498,.17],[1.80,.17]);
  for (const s of SIDES) {
    const offset=style?.graphics&&s===-1?256:0;
    const uv=([x,y])=>[offset+.5+(x+1.84)*247/3.64,.5+(.65-y)*35/.48];
    // True wheel cutouts: the panels, rolled lips and dark returns all
    // follow the same sampled contour, not a decal on a solid fender.
    for (const {x,archR:r} of spec.wheels) {
      face([[x-r,.17,.54*s],[x+r,.17,.54*s],[x+r,.52,.54*s],[x-r,.52,.54*s]],BLACK,3*s);
    }
    let prev;
    for (const [x,y] of contour) {
      const isFront = x > .72, isRear = x < -.46;
      const t = isFront ? (x-.72)/1.08 : isRear ? (-.46-x)/1.38 : 0;
      const h = .65 - (isFront ? .052 : .016)*t;
      const w = .78 - (isFront ? .038 * Math.max(0,(x-1.498)/.302) : .021 * Math.max(0,(-1.454-x)/.386));
      const low = [x,y,s*w], top = [x,h,s*w], inner = [x,y,s*.54];
      const lip = [x,y+.016,s*(w+.009)];
      if (prev) {
        const pts = [prev.low,low,top,prev.top];
        if (prev.low[0] !== x) face(pts,pts.map(uv),3*s,"paint");
        face([prev.low,low,inner,prev.inner],BLACK,prev.low[0] === x ? (y > prev.low[1] ? 1 : -1) : -2);
        if (y>.17 || prev.low[1]>.17) {
          face([prev.low,low,lip,prev.lip],CHROME,prev.low[0] === x ? (y > prev.low[1] ? 1 : -1) : 3*s);
        }
      }
      prev = {low,top,inner,lip};
    }
  }
  face([[-1.84,.17,.54],[1.80,.17,.54],[1.80,.17,-.54],[-1.84,.17,-.54]],BLACK,-2);
}

function cabin({face,box}, p, style) {
  const roof = (x,y,z) => [[x,y,z],[x,y,-z]];
  const strip = ([a,b],[c,d],ink,normal,surface) => face([a,b,d,c],ink,normal,surface);
  strip(roof(.72,.65,.78),roof(.27,.993,.641),tile(120,40,116,42),1,"glass");
  strip(roof(.27,.993,.641),roof(.216,1.019,.609),p.bodyLight,2);
  strip(roof(.216,1.019,.609),roof(-.32,1.019,.609),style?.graphics ? tile(120,188,47,18) : p.body,2,"paint");
  strip(roof(-.32,1.019,.609),roof(-.37,.989,.639),p.bodyLight,2);
  strip(roof(-.46,.65,.78),roof(-.37,.989,.639),tile(120,86,116,42),-1,"glass");
  for (const s of SIDES) {
    const at = (x,y,z) => [x,y,z*s];
    const a=at(-.46,.65,.78), b=at(.72,.65,.78), e=at(.27,.993,.641), f=at(-.37,.989,.639);
    const win = [at(-.32,.671,.772),at(.638,.671,.772),at(.241,.962,.653),at(-.288,.962,.653)];
    for (const [i,q] of [a,b,e,f].entries()) {
      const j=(i+1)%4;
      face([q,[a,b,e,f][j],win[j],win[i]],i===1 ? p.bodyLight : p.body,3*s);
    }
    face(win,tile(120,208,96,34),3*s,"glass");
    face([f,e,at(.216,1.019,.609),at(-.32,1.019,.609)],p.bodyLight,3*s);
    // Sail panel flares from the cabin down onto the bed rail.
    const foot=at(-.817,.646,.78), back=at(-.817,.646,.693), inner=at(-.37,.989,.584);
    face([foot,a,f],p.body,3*s);
    face([foot,f,inner,back],p.bodyLight,2);
    face([back,inner,at(-.46,.65,.68)],p.bodyDark,-3*s);
    box(.44,.691,s*.799,.041,.034,.122,STEEL);
    box(.444,.74,s*.861,.058,.083,.135,CHROME);
    face([at(.413,.709,.806),at(.413,.709,.916),at(.413,.77,.916),at(.413,.77,.806)],"#435466",-1);
    box(-.204,.579,s*.789,.146,.023,.019,CHROME);
  }
}

function cargoBed({face,box},p,style) {
  const floor=.388, inner=.671;
  face([[-1.75,floor,inner],[-.46,floor,inner],[-.46,floor,-inner],[-1.75,floor,-inner]],tile(0,126,112,96),2);
  face([[-.46,floor,inner],[-.46,floor,-inner],[-.46,.65,-inner],[-.46,.65,inner]],p.bedDark,-1);
  face([[-1.75,floor,inner],[-1.75,floor,-inner],[-1.75,.635,-inner],[-1.75,.635,inner]],p.bedDark,1);
  for (const s of SIDES) {
    const at=(x,y,z)=>[x,y,s*z];
    face([at(-1.75,floor,inner),at(-.46,floor,inner),at(-.46,.65,inner),at(-1.75,.635,inner)],p.bedDark,-3*s);
    const rail=[[-1.84,.634,.759],[-1.454,.65-.016*.994/1.38,.78],[-.46,.65,.78]];
    for (let i=1;i<rail.length;i++) {
      const [x,y,w]=rail[i-1], [u,v,d]=rail[i];
      face([at(x,y,w),at(u,v,d),at(u,v,inner),at(x,y,inner)],p.bodyLight,2);
      face([at(x,y+.002,inner),at(u,v+.002,inner),at(u,v+.002,.69),at(x,y+.002,.69)],CHROME,2);
    }
    // Real wheel tubs: keep a raised chamfered cap above each rear tire.
    const tub=[[-1.43,floor],[-1.39,.508],[-1.323,.548],[-.877,.548],[-.81,.508],[-.77,floor]];
    face(tub.map(([x,y])=>at(x,y,.459)),p.bedFloor,-3*s);
    for(let i=1;i<tub.length;i++) {
      const [x,y]=tub[i-1], [u,v]=tub[i];
      face([at(x,y,.459),at(u,v,.459),at(u,v,inner),at(x,y,inner)],i===3 && style?.bed !== "liner" ? "#ba7431" : p.bedFloor,2);
    }
  }
  box(-1.795,.63,0,.09,.013,1.348,p.bodyLight);
}

function hood({face},p,style) {
  // Raised side creases, a raked center scoop and a wide red stripe
  // with twin pinstripes: still legible from the overhead game camera.
  const row = (x,h,w,v) => {
    const t = [-1,-.84,-.68,0,.68,.84,1];
    return t.map(f => ({pos:[x,h+(Math.abs(f)===1 ? 0 : Math.abs(f)===.84 ? .028 : .014),w*f],
      uv:[56-f*55.5,v]}));
  };
  const rows=[row(.72,.65,.78,119.5),row(1.498,.65-.052*.778/1.08,.78,62),row(1.80,.598,.742,40.5)];
  for(let i=1;i<rows.length;i++) for(let j=1;j<rows[i].length;j++) {
    const pts=[rows[i-1][j-1],rows[i-1][j],rows[i][j],rows[i][j-1]];
    face(pts.map(q=>q.pos),pts.map(q=>q.uv),2,style?.hood==="carbon" ? "trim" : "paint");
  }
  for (const [i,d] of [[0,-1],[2,1]]) {
    const row=rows[i];
    for (let j=1;j<row.length;j++) {
      const [x,y,z]=row[j-1].pos, [u,v,w]=row[j].pos;
      const h = i === 0 ? .65 : .598;
      face([[x,h-.002,z],[u,h-.002,w],[u,v,w],[x,y,z]],j===3||j===4?p.accent:p.body,d);
    }
  }
  // Alternate bolt-on intakes live in the shop; only one scoop is visible.
  if (style?.hood && style.hood !== "stock") return;
  const red=shadeHex(p.accent,.09), wine=shadeHex(p.accent,-.16);
  for (const s of SIDES) {
    face([[.867,.654,.165*s],[1.321,.625,.194*s],[1.287,.726,.156*s],[.917,.679,.142*s]],wine,3*s);
    face([[1.321,.625,.194*s],[1.287,.726,.156*s],[1.29,.716,.135*s],[1.311,.644,.15*s]],red,1);
  }
  face([[.917,.679,.142],[1.287,.726,.156],[1.287,.726,-.156],[.917,.679,-.142]],red,2);
  face([[.867,.654,.165],[.917,.679,.142],[.917,.679,-.142],[.867,.654,-.165]],wine,-1);
  face([[1.287,.726,.156],[1.287,.726,-.156],[1.29,.716,-.135],[1.29,.716,.135]],red,1);
  face([[1.29,.716,.135],[1.29,.716,-.135],[1.311,.644,-.15],[1.311,.644,.15]],BLACK,1);
  face([[1.311,.644,.15],[1.311,.644,-.15],[1.321,.625,-.194],[1.321,.625,.194]],wine,1);
}

function fascia({face,box},p) {
  const panel=(x,y,z,w,h,paint)=>face([[x,y-h/2,z-w/2],[x,y-h/2,z+w/2],
    [x,y+h/2,z+w/2],[x,y+h/2,z-w/2]],paint,Math.sign(x),Array.isArray(paint)&&y>.3?"paint":undefined);
  panel(1.80,.384,0,1.484,.428,p.body);
  panel(1.802,.457,0,1.456,.239,BLACK);
  panel(1.804,.459,0,.667,.208,"#313841");
  for(let i=0;i<5;i++) panel(1.807,.389+.034*i,0,.661,.012,STEEL);
  for (const s of SIDES) {
    panel(1.808,.457,.335*s,.018,.202,CHROME);
    const a = .061*s;
    face([[1.814,.504,a],[1.814,.482,a],[1.814,.425,0],[1.814,.447,0]],CHROME,1);
  }
  panel(1.814,.481,0,.045,.038,p.accent);
  box(1.803,.579,0,.035,.017,1.422,CHROME);
  box(1.803,.345,0,.035,.015,1.418,CHROME);

  // Four separate fluted sealed beams seated in rolled chrome rings.
  for (const side of SIDES) for (const offset of BEAMS) {
    const z = side*offset;
    const pt=(a,r,x)=>[x,BEAM_Y+Math.sin(a)*r,z+Math.cos(a)*r];
    const uv=a=>[188+15*Math.cos(a),184-15*Math.sin(a)];
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6, b=(i+1)*Math.PI/6;
      face([pt(a,.094,1.803),pt(b,.094,1.803),pt(b,.079,1.824),pt(a,.079,1.824)],i<6?CHROME:STEEL,1);
      face([pt(a,.079,1.824),pt(b,.079,1.824),pt(b,.071,1.818),pt(a,.071,1.818)],i<6?RUBBER:GLINT,1);
      face([pt(a,.071,1.818),pt(b,.071,1.818),[1.824,BEAM_Y,z]],[uv(a),uv(b),[188,184]],1);
    }
  }

  panel(-1.84,.402,0,1.518,.464,p.body);
  panel(-1.843,.482,0,1.257,.286,tile(120,133,128,30));
  for(const s of SIDES) {
    const z=s*TAIL_Z;
    panel(-1.844,.48,z,.123,.276,CHROME);
    panel(-1.847,.48,z,.105,.261,"#5b1620");
    panel(-1.849,.564,z,.088,.065,"#ff5a30");
    panel(-1.849,.434,z,.088,.164,"#d7212b");
    panel(-1.85,.457,z,.084,.026,"#ffe0b6");
    panel(-1.85,.386,z,.084,.012,"#ff6544");
    box(-1.737,.153,s*.483,.32,.068,.083,STEEL);
    panel(-1.90,.153,s*.483,.064,.046,BLACK);
  }
  // Three-tone wraparound bumpers with inset marker lamps and valance.
  for(const end of SIDES) {
    const x=end>0 ? 1.877 : -1.915;
    const section=z=>[x-end*Math.max(0,Math.abs(z)-.682)*.78,z];
    const corners=[-.786,-.682,.682,.786];
    for (let i=1;i<corners.length;i++) {
      const [a,b]=section(corners[i-1]),[d,e]=section(corners[i]);
      for(const [lo,hi,ink] of [[.21,.248,STEEL],[.248,.31,CHROME],[.31,.332,GLINT]]) {
        face([[a,lo,b],[d,lo,e],[d,hi,e],[a,hi,b]],ink,end);
      }
      face([[a,.332,b],[d,.332,e],[x-end*.161,.332,e],[x-end*.161,.332,b]],CHROME,2);
      face([[a,.21,b],[d,.21,e],[x-end*.161,.21,e],[x-end*.161,.21,b]],STEEL,-2);
    }
    for(const s of SIDES) {
      const [a,b]=section(s*.786), y=x-end*.161;
      face([[a,.21,b],[y,.21,b],[y,.332,b],[a,.332,b]],CHROME,3*s);
      if(end>0) {
        panel(x+.003,.272,.527*s,.166,.067,RUBBER);
        panel(x+.006,.272,.527*s,.129,.045,"#ed8827");
      }
    }
  }
  panel(1.881,.262,0,.683,.078,BLACK);
  panel(1.883,.264,0,.627,.014,STEEL);
  panel(-1.918,.27,0,.273,.111,tile(120,168,44,17));
}

export function createElCaminoBody(spec, textures, style, decal = null) {
  const c=style?sheet(style.graphics?1024:512,512):sheet(256);
  if (style) c.scale(2,2);
  const {palette}=spec;
  const batch=coachwork(c,style,palette);
  atlas(c,palette,style,decal);
  bodySides(batch,spec,style);
  cabin(batch,palette,style);
  cargoBed(batch,palette,style);
  hood(batch,palette,style);
  fascia(batch,palette);
  const mesh=batch.finish();
  const map=(style ? mesh.material[0] : mesh.material).map;
  if(afterhoursDecalCanvas(decal)){
    map.name="Afterhours decal: "+decal;
    map.magFilter=map.minFilter=THREE.NearestFilter;
    map.generateMipmaps=false;
  }
  textures.push(map);
  return mesh;
}

// The gameplay rig faces +Z. Batch each pair of illuminated inserts by
// material so four round beams replace the stock rectangular lamp boxes.
export function addElCaminoLamps(rig, {lensMat, brakeMat, indicatorMat, reverseMat}) {
  const beams = [];
  for (const s of SIDES) for (const offset of BEAMS) {
    const circle = new THREE.Shape();
    circle.absarc(s*offset, BEAM_Y, .066, 0, Math.PI*2, false);
    beams.push(circle);
  }
  const heads = new THREE.Mesh(new THREE.ShapeGeometry(beams, 6), lensMat);
  heads.position.z = 1.827;
  rig.add(heads);

  function pair(mat, x, y, z, w, h) {
    const rects = SIDES.map(s => {
      const shape = new THREE.Shape();
      shape.moveTo(s*x-w/2, y-h/2);
      shape.lineTo(s*x+w/2, y-h/2);
      shape.lineTo(s*x+w/2, y+h/2);
      shape.lineTo(s*x-w/2, y+h/2);
      shape.closePath();
      return shape;
    });
    const lamp = new THREE.Mesh(new THREE.ShapeGeometry(rects), mat);
    lamp.position.z = z;
    if (z < 0) lamp.rotation.y = Math.PI;
    rig.add(lamp);
  }
  pair(brakeMat, TAIL_Z, .434, -1.853, .082, .156);
  pair(reverseMat, TAIL_Z, .457, -1.855, .082, .026);
  pair(indicatorMat, TAIL_Z, .564, -1.853, .082, .061);
  pair(indicatorMat, .527, .272, 1.887, .128, .044);
}
