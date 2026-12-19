import * as THREE from "three";
import { createPixelMaterial, shadeHex } from "../textures.js";

export const VIRTUE_SIGNAL = Object.freeze({
  id: "virtueSignal", name: "Virtue Signal", label: "Virtue Signal",
  length: 4.28, width: 1.88, height: 1.45, color: "#d8e3c7",
});

const front = 1.32, rear = -1.30, radius = .303;
const green = "#659e32", leafLight = "#a5d950", leafDark = "#395f23";
const glass = "#293d52", glassMid = "#3e576b", rubber = "#27313a", chrome = "#a6b0b4";

// +X forward. Everything fixed is batched by finish; the four wheel pivots
// retain the same steering/suspension contract as the other stock vehicles.
export function buildVirtueSignal(body, ctx, carWheels) {
  const paint = ctx.color ?? VIRTUE_SIGNAL.color;
  const edge = shadeHex(paint, -.21), highlight = shadeHex(paint, .10);
  const batches = new Map();
  function batch(color, geometry) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!batches.has(color)) batches.set(color, { positions: [], normals: [] });
    const { positions, normals } = batches.get(color);
    positions.push(...g.attributes.position.array);
    normals.push(...g.attributes.normal.array);
    if (g !== geometry) g.dispose();
    geometry.dispose();
  }
  function box(color, size, p) {
    const g = new THREE.BoxGeometry(...size);
    g.translate(...p);
    batch(color, g);
  }
  function poly(color, flat, map, desired) {
    const pts = flat.map(([x, y]) => new THREE.Vector2(x, y));
    const triangles = THREE.ShapeUtils.triangulateShape(pts, []);
    const out = [], want = new THREE.Vector3(...desired);
    for (let [a, b, c] of triangles) {
      const va = new THREE.Vector3(...map(pts[a])), vb = new THREE.Vector3(...map(pts[b])), vc = new THREE.Vector3(...map(pts[c]));
      if (vb.clone().sub(va).cross(vc.clone().sub(va)).dot(want) < 0) [b, c] = [c, b];
      out.push(...map(pts[a]), ...map(pts[b]), ...map(pts[c]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    g.computeVertexNormals();
    batch(color, g);
  }
  function quad(color, vertices, desired) {
    const g = new THREE.BufferGeometry();
    const [a, b, c, d] = vertices;
    const ab = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const ac = new THREE.Vector3(...c).sub(new THREE.Vector3(...a));
    const p = ab.cross(ac).dot(new THREE.Vector3(...desired)) < 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
    g.setAttribute("position", new THREE.Float32BufferAttribute(p.flat(), 3));
    g.computeVertexNormals();
    batch(color, g);
  }
  function loft(color, rings) {
    for (let i = 0; i < rings.length - 1; i++) {
      const [x, y, w, sy, sw] = rings[i], [nx, ny, nw, nsy, nsw] = rings[i + 1];
      quad(color, [[x,y,-w],[x,y,w],[nx,ny,nw],[nx,ny,-nw]], [0,1,0]);
      for (const s of [-1, 1]) quad(color, [[x,y,s*w],[nx,ny,s*nw],[nx,nsy,s*nsw],[x,sy,s*sw]], [0,0,s]);
    }
  }
  // Cut actual arches into the lower extrusion rather than drawing black wheel discs.
  const wheelOpening = .346;
  const bottom = [[-2.065, .315]];
  for (const x of [rear, front]) {
    for (let i = 0; i <= 9; i++) {
      const t = Math.PI * (1 - i / 9);
      bottom.push([x + Math.cos(t) * wheelOpening, .306 + Math.sin(t) * wheelOpening]);
    }
  }
  bottom.push([2.045,.290]);
  const sideProfile = [...bottom, [2.074,.592], [1.92,.685], [.96,.818], [-.56,.868], [-1.76,.873], [-2.065,.796]];
  const outline = new THREE.Shape();
  outline.moveTo(...sideProfile[0]);
  for (const pt of sideProfile.slice(1)) outline.lineTo(...pt);
  outline.closePath();
  const lower = new THREE.ExtrudeGeometry(outline, { depth: 1.642, bevelEnabled: false });
  lower.translate(0,0,-.821);
  batch(paint, lower);

  // One peaked aerodynamic arc above the long, flat beltline. +X nose,
  // steeply raked windshield, rear spoiler and split hatch at the tail.
  const rings = [
    [-2.067,.851,.70,.795,.815], [-1.76,.918,.73,.873,.821], [-.94,1.343,.636,.869,.821],
    [-.34,1.437,.640,.861,.821], [.12,1.405,.628,.844,.821],
    [.85,.920,.738,.827,.821], [1.15,.802,.753,.792,.821],
    [1.84,.724,.681,.697,.821], [2.069,.613,.655,.599,.810],
  ];
  loft(highlight, rings);
  quad(edge, [[2.071,.600,-.814],[2.071,.600,.814],[2.069,.315,.805],[2.069,.315,-.805]], [1,0,0]);
  quad(edge, [[-2.069,.797,-.815],[-2.069,.797,.815],[-2.069,.337,.798],[-2.069,.337,-.798]], [-1,0,0]);

  // Coordinate windows with the actual cabin faces, so the painted pillars
  // read crisply even from a high isometric camera.
  const clipPane = (points, lower) => {
    const dist = ([u,v]) => (u+v-1) * (lower ? -1 : 1);
    const out = [];
    for (let i=0; i<points.length; i++) {
      const a=points[i], b=points[(i+1)%points.length], da=dist(a), db=dist(b);
      if (da>=0) out.push(a);
      if ((da<0 && db>0) || (da>0 && db<0)) {
        const t=da/(da-db);
        out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
      }
    }
    return out;
  };
  for (const [i, u0, u1, v0, v1] of [[1,.05,.88,.215,.90],[2,.08,.92,.16,.86],[3,.08,.92,.17,.86],[4,.07,.94,.175,.91]]) {
    const [x,y,w,sy,sw] = rings[i], [nx,ny,nw,nsy,nsw] = rings[i+1];
    for (const s of [-1,1]) {
      // Split each pane at the hull's own diagonal; a single floating
      // quad would dip through the sharply tapered front and rear pillars.
      const corners=[[x,sy,sw],[nx,nsy,nsw],[x,y,w],[nx,ny,nw]];
      const draw = (color, outline, offset) => {
        for (const lower of [true,false]) {
          const clipped=clipPane(outline,lower);
          if (clipped.length<3) continue;
          poly(color,clipped,({x:u,y:v})=>{
            const weights=lower ? [1-u-v,u,v,0] : [0,1-v,1-u,u+v-1];
            const [px,py,pz]=corners[0].map((_,axis)=>corners.reduce((n,c,j)=>n+c[axis]*weights[j],0));
            return [px,py,s*(pz+offset)];
          },[0,0,s]);
        }
      };
      draw(glass,[[u0,v0],[u1,v0],[u1,v1],[u0,v1]],.012);
      draw(glassMid,[[u0+.022,v1-.15],[u1-.03,v1-.28],[u1-.025,v1-.04],[u0+.02,v1-.035]],.015);
    }
  }
  function upperGlass(i, x0, x1, edge, tint) {
    const [x,y,w] = rings[i], [nx,ny,nw] = rings[i+1];
    const at = (u,v) => [x+(nx-x)*u, y+(ny-y)*u+.009, (w+(nw-w)*u)*v];
    quad(tint, [at(x0,-edge),at(x0,edge),at(x1,edge),at(x1,-edge)], [0,1,0]);
  }
  upperGlass(4,.075,.94,.91,glass);
  upperGlass(1,.09,.95,.87,glass);
  upperGlass(0,.10,.94,.84,glassMid);
  box(rubber,[.111,.049,1.30],[-1.78,.936,0]); // split hatch spoiler rail
  box(rubber,[.019,.109,.92],[-2.084,.708,0]); // lower tail pane
  box(rubber,[.066,.11,.76],[2.102,.413,0]);
  for (const yy of [.388,.418,.448]) box(chrome,[.016,.009,.735],[2.139,yy,0]);
  box(chrome,[.075,.055,1.62],[2.085,.323,0]);
  box(chrome,[.085,.052,1.42],[-2.077,.344,0]);
  box("#f0eecc",[.017,.085,.239],[-2.127,.518,0]);

  const leafShape = [[-1,-.18],[-.80,.34],[-.49,.68],[-.10,.87],[.31,.85],[.70,.64],[1,.34],[.77,.13],[.56,-.19],[.36,-.59],[.06,-.85],[-.26,-.89],[-.58,-.66],[-.81,-.43]];
  const vein = [[-.99,-.30],[-.97,-.10],[-.50,-.21],[-.12,-.13],[.24,.03],[.64,.26],[.84,.34],[.64,.16],[.32,-.10],[-.07,-.34],[-.51,-.40]];
  const veins = [
    [[-.48,-.26],[-.39,.12],[-.24,.45],[-.36,.39],[-.50,.10],[-.61,-.28]],
    [[-.13,-.23],[.01,.06],[.22,.52],[.09,.45],[-.12,.12],[-.27,-.31]],
    [[.19,-.15],[.40,-.31],[.55,-.40],[.36,-.38],[.04,-.22]],
  ];
  function leaf(map, normal) {
    poly(leafDark,leafShape.map(([x,y])=>[x*1.075,y*1.12]),p=>map(p,0),normal);
    poly(green,leafShape,p=>map(p,.003),normal);
    poly(leafLight,vein,p=>map(p,.006),normal);
    for (const twig of veins) poly(leafLight,twig,p=>map(p,.006),normal);
  }
  for (const s of [-1,1]) {
    const z = s*.824;
    // The door illustration remains readable as a silhouette at gameplay zoom.
    leaf(({x,y},offset)=>[-.05+x*.80,.66+y*.18,s*(.832+offset)],[0,0,s]);
    box(edge,[.02,.44,.012],[-.995,.598,z]);
    box(edge,[.017,.43,.012],[.751,.611,z]);
    box(edge,[.014,.39,.011],[-.109,.648,z]);
    box(chrome,[.123,.026,.030],[-.795,.813,s*.839]);
    box(chrome,[.138,.026,.030],[.073,.802,s*.839]);
    box(rubber,[.168,.057,.19],[.739,.928,s*.836]);
    box(paint,[.219,.09,.144],[.752,.968,s*.943]);
    box(chrome,[.018,.059,.113],[.636,.972,s*.947]);
    box(rubber,[1.53,.040,.034],[.007,.364,s*.831]);

    poly("#e3ffff",[[1.745,.707],[1.886,.656],[2.077,.609],[2.078,.534],[1.774,.607]],
      ({x,y})=>[x,y,s*.823],[0,0,s]);
    box("#e3ffff",[.032,.067,.318],[2.088,.564,s*.613]);
    box("#f6b340",[.024,.02,.08],[2.106,.520,s*.726]);
    poly("#db414b",[[-2.078,.558],[-2.078,.808],[-1.850,.820],[-1.839,.751],[-1.902,.687],[-1.943,.573]],
      ({x,y})=>[x,y,s*.825],[0,0,s]);
    box("#de4651",[.037,.141,.181],[-2.086,.760,s*.683]);
    box("#ffe2db",[.039,.029,.149],[-2.088,.755,s*.685]);
  }
  // Repeat it on the hood, spacious enough for an overhead camera to get the joke.
  leaf(({x,y},offset)=>{
    const xx=1.485+x*.372;
    const yy=xx<1.84?.802+(.724-.802)*(xx-1.15)/.69:.724+(.613-.724)*(xx-1.84)/.229;
    return [xx,yy+.014+offset,y*.49];
  },[0,1,0]);

  for (const [color,{positions,normals}] of batches) {
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
    const mesh=new THREE.Mesh(g,createPixelMaterial(color));
    mesh.castShadow=mesh.receiveShadow=true;
    body.add(mesh);
  }

  carWheels(body,ctx.wheels,ctx.textures,{
    frontX:front,rearX:rear,z:.739,r:radius,width:.210,rim:"#c1c9cd",
  });
}
