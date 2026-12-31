import * as THREE from "three";
import { createPixelMaterial } from "../textures.js";
import { YACHTS } from "../../shared/yachts.js";

const cream = "#f0ead8", creamShade = "#d0cabe", blue = "#123046", glare = "#386582";
const chrome = "#d8ddd8", foam = "#faf1e0", teak = "#9e6c46", teakDark = "#6f4b35";

/** +X bow, +Y up. Closed sculpted hull, not an on-land display cradle. */
export function buildMotorYacht(body, ctx, yachtId) {
  const spec = YACHTS[yachtId], large = yachtId === "pierPressure";
  const a = spec.length / 2, b = spec.width / 2, line = spec.waterline, deck = large ? 1.39 : .94;
  const paint = ctx.color ?? spec.color;
  const mats = new Map();
  const material = color => {
    if (!mats.has(color)) mats.set(color, createPixelMaterial(color, { side: THREE.DoubleSide }));
    return mats.get(color);
  };
  // Combine opaque faces by color, keeping yacht draw calls bounded regardless of rails/trim.
  const parts = new Map();
  const v = (x,y,z) => new THREE.Vector3(x,y,z);
  function triangle(color,A,B,C) {
    if (!parts.has(color)) parts.set(color,[]);
    parts.get(color).push(...A,...B,...C);
  }
  function quad(color,A,B,C,D) { triangle(color,A,B,C); triangle(color,A,C,D); }
  function geometry(color,g, matrix) {
    g.applyMatrix4(matrix);
    const p=g.getAttribute("position"), ix=g.index;
    const pt=i=>[p.getX(i),p.getY(i),p.getZ(i)];
    for(let i=0;i<(ix?.count??p.count);i+=3) {
      const j=k=>ix?ix.getX(i+k):i+k;
      triangle(color,pt(j(0)),pt(j(1)),pt(j(2)));
    }
    g.dispose();
  }
  function box(color,x,y,z,w,h,d,ry=0) {
    geometry(color,new THREE.BoxGeometry(w,h,d),new THREE.Matrix4().compose(v(x,y,z),
      new THREE.Quaternion().setFromAxisAngle(v(0,1,0),ry),v(1,1,1)));
  }
  function hose(color,A,B,r=.025) {
    const p=v(...A), q=v(...B), d=q.clone().sub(p);
    geometry(color,new THREE.CylinderGeometry(r,r,d.length(),5),new THREE.Matrix4().compose(
      p.lerp(q,.5),new THREE.Quaternion().setFromUnitVectors(v(0,1,0),d.normalize()),v(1,1,1)));
  }
  function loft(points,colors) {
    for(let i=1;i<points.length;i++) {
      for(let j=0;j<points[i].length;j++) {
        const n=(j+1)%points[i].length;
        quad(colors[j],points[i-1][j],points[i-1][n],points[i][n],points[i][j]);
      }
    }
    for(const i of [0,points.length-1]) for(let j=1;j<points[i].length-1;j++) {
      const [A,B,C]=[points[i][0],points[i][j],points[i][j+1]];
      if(i===0) triangle(colors[0],A,C,B); else triangle(colors[0],A,B,C);
    }
  }
  const stations = [
    [-.92,.78,.05,.015],[-.78,.94,.015,0],[-.46,1,.01,0],
    [.10,1,.018,.015],[.50,.91,.13,.06],[.76,.67,.32,.16],[.92,.34,.47,.28],[1,.025,.59,.40],
  ].map(([x,w,k,s])=>[x*a,w*b,k,deck+s]);
  // Ring orientation has outward facing normals as x increases (top strip is cream).
  const rings=stations.map(([x,w,k,y])=>[
    [x,y,-w*.94],[x,y,w*.94],[x,y-.036,w],[x,y-.078,w],
    [x,line+.13+(y-deck)*.76,w*.98],
    [x,line+.034+(y-deck)*.58,w*.965],[x,line-.10+(y-deck)*.48,w*.865],
    [x,k,w*.47],[x,k-.018,0],[x,k,-w*.47],
    [x,line-.10+(y-deck)*.48,-w*.865],[x,line+.034+(y-deck)*.58,-w*.965],
    [x,line+.13+(y-deck)*.76,-w*.98],[x,y-.078,-w],[x,y-.036,-w],
  ]);
  // Alt palette colors paint the whole hull side (default keeps the cream
  // hull with its thin navy stripe); cabin/deck stay cream either way.
  const hullSide = ctx.color ? paint : cream;
  loft(rings,[cream,cream,blue,hullSide,paint,foam,"#283747","#202b38","#202b38","#283747",foam,paint,hullSide,blue,cream]);
  // Overhanging teak-planked swim platform and aft cockpit are visible from above.
  box(creamShade,-.923*a,deck-.145,0,.151*a,.13,1.46*b);
  box(teak,-.923*a,deck-.072,0,.145*a,.025,1.37*b);
  box(teak,-.665*a,deck+.019,0,.448*a,.025,1.35*b);
  for(let z=-.59; z<.63; z+=.15) {
    box(teakDark,-.923*a,deck-.057,z*b,.139*a,.006,.017);
    box(teakDark,-.666*a,deck+.033,z*b,.433*a,.007,.017);
  }
  box(foam,-.785*a,deck+.31,0,.22*a,.19,1.27*b);
  box(creamShade,-.867*a,deck+.46,0,.076*a,.29,1.27*b);
  box(creamShade,-.785*a,deck+.13,0,.18*a,.20,1.27*b);
  for(const z of [-.30,.30]) box("#c4b6a3",-.782*a,deck+.411,z*b,.177*a,.014,.016);

  // Separate class-specific roof volumes and tinted ribbon panes.
  function cabin(rows) {
    const solid=rows.map(([x,lo,hi,w,upper])=>[
      [x,hi,-upper],[x,hi,upper],[x,lo,w],[x,lo,-w],
    ]);
    loft(solid,[cream,creamShade,creamShade,creamShade]);
  }
  // Cut the window ribbon into the cabin sections. All four belt lines
  // meet at each station, including the turn into the sloped windshield.
  function glazedCabin(rows) {
    const rings = rows.map(([x,lo,hi,w,upper])=>{
      const side = [1,.84,.42,0].map(t=>[x,lo+(hi-lo)*t,w+(upper-w)*t]);
      return [...side,...side.slice().reverse().map(([x,y,z])=>[x,y,-z])];
    });
    for(let i=1;i<rings.length;i++) {
      const left=rings[i-1], right=rings[i];
      for(let k=0;k<8;k++) {
        const n=(k+1)%8;
        const pane=(k===1 || k===5) && i>1 && i<rings.length-1;
        quad(k===7 ? cream : pane ? blue : creamShade,left[k],left[n],right[n],right[k]);
      }
      if(i>1 && i<rings.length-1) {
        hose(chrome,right[1],right[2],.018);
        hose(chrome,right[5],right[6],.018);
      }
    }
    for(const end of [rings[0],rings.at(-1)]) quad(cream,end[0],end[3],end[4],end[7]);
  }
  function seats(y,x,z,sw) {
    box(creamShade,x-.06,y-.17,z,.36,.32,sw*.79);
    box(foam,x,y,z,.42,.13,sw);
    box(foam,x-.19,y+.22,z,.095,.46,sw);
    box(creamShade,x-.242,y+.23,z,.026,.31,sw*.79);
  }
  function wheel(x,y,z) {
    geometry("#212937",new THREE.TorusGeometry(.153,.026,5,10),
      new THREE.Matrix4().compose(v(x,y,z),new THREE.Quaternion().setFromAxisAngle(v(0,1,0),Math.PI/2),v(1,1,1)));
    hose(chrome,[x,y-.10,z],[x,y+.10,z],.017);
    hose(chrome,[x,y,z-.10],[x,y,z+.10],.017);
  }
  if(!large) {
    glazedCabin([
      [.10,deck,1.41,.79,.61],[.26,deck,1.43,.803,.625],[.88,deck,1.48,.84,.67],
      [1.58,deck+.02,1.35,.712,.58],[2.13,deck+.1,1.23,.51,.39],
    ]);
    // Taller swept glass screen ahead of the open cockpit. A low hardtop
    // on aft-swept pillars keeps the seated player visible on both sides.
    const L=[.72,1.49,-.78], R=[.72,1.49,.78], U=[.42,1.92,.61], T=[.42,1.92,-.61];
    quad(blue,L,T,U,R);
    quad(glare,[.69,1.52,-.38],[.45,1.89,-.325],[.45,1.89,-.17],[.69,1.52,-.19]);
    for(const [P,Q] of [[L,T],[T,U],[U,R]]) hose(cream,P,Q,.03);
    const lift = .39; // Leave room for the seated avatar and its headwear.
    for(const s of [-1,1]) hose(cream,[-1.51,1.11,s*.94],[-1.18,2.15+lift,s*.83],.069);
    cabin([[-1.43,2.118,2.18,.86,.82],[-1.10,2.13,2.267,.95,.876],[.07,2.141,2.25,.87,.79],[.55,2.12,2.19,.74,.63]].map(([x,lo,hi,w,u])=>[x,lo+lift,hi+lift,w,u]));
    box(blue,-.43,2.254+lift,0,.88,.018,.65);
    box(chrome,-.83,2.276+lift,0,.23,.032,.27);
    hose(chrome,[-.84,2.275+lift,.10],[-1.01,2.53+lift,.10],.016);
    seats(spec.seatLocal.y,spec.seatLocal.x,spec.seatLocal.z,.43);
    seats(1.31,-.22,.51,.44);
    wheel(.22,1.56,spec.seatLocal.z);
    box(blue,.394,1.44,-.52,.21,.17,.49);
  } else {
    glazedCabin([[-3.63,1.39,2.58,1.59,1.26],[-3.48,1.39,2.61,1.60,1.28],
      [-2.30,1.39,2.78,1.65,1.43],[.54,1.40,2.82,1.53,1.30],
      [1.20,1.41,2.80,1.43,1.20],[2.25,1.44,2.205,.984,.745],[3.16,1.46,1.72,.58,.52]]);
    // Framed sliding salon doors give the aft wall a readable face from the driving camera.
    box(creamShade,-3.645,2.088,0,.045,.91,1.64);
    for (const z of [-.386,.386]) {
      box(blue,-3.672,2.108,z,.021,.78,.698);
      box(glare,-3.687,2.376,z,.009,.09,.65);
      box(chrome,-3.688,2.038,z*.22,.037,.14,.032);
    }
    // Slanted panoramic windshield across the nose of the deckhouse.
    quad(blue,[1.36,2.727,-1.136],[1.36,2.727,1.136],[2.25,2.213,.745],[2.25,2.213,-.745]);
    hose(chrome,[1.362,2.727,0],[2.25,2.213,0],.024);
    // Upper helm and its dark windshield are distinct from the deckhouse.
    cabin([[-2.90,2.58,2.75,1.28,1.15],[-2.48,2.61,2.89,1.37,1.34],
      [.67,2.73,2.95,1.33,1.22],[1.22,2.70,2.87,1.10,.94]]);
    box(teak,-.73,2.949,0,2.35,.028,1.95);
    const L=[1.04,2.87,-1.08], R=[1.04,2.87,1.08], U=[.78,3.28,.985], T=[.78,3.28,-.985];
    quad(blue,L,T,U,R);
    for(const [P,Q] of [[L,T],[T,U],[U,R]]) hose(cream,P,Q,.037);
    box(blue,.84,2.995,-.49,.25,.21,.63);
    seats(spec.seatLocal.y,spec.seatLocal.x,spec.seatLocal.z,.58);
    wheel(.704,3.25,spec.seatLocal.z);
    box(foam,-1.97,3.10,0,.66,.27,1.83);
    box(creamShade,-2.25,3.245,0,.21,.41,1.83);
    const lift = .37;
    for(const s of [-1,1]) {
      hose(cream,[-2.20,2.76,s*1.18],[-1.93,3.73+lift,s*1.12],.086);
      hose(cream,[.31,2.97,s*1.1],[.18,3.72+lift,s*1.10],.057);
    }
    cabin([[-2.23,3.70,3.79,1.13,1.08],[-1.87,3.72,3.86,1.23,1.19],
      [.16,3.73,3.85,1.18,1.13],[.68,3.73,3.78,1.02,.97]].map(([x,lo,hi,w,u])=>[x,lo+lift,hi+lift,w,u]));
    box(blue,-.86,3.856+lift,0,1.22,.023,1.36);
    box(chrome,-1.32,3.96+lift,0,.17,.21,.17);
    box(foam,-1.32,4.08+lift,0,.20,.113,1.16);
    for (const s of [-1,1]) hose(chrome,[-1.90,3.83+lift,s*.68],[-2.21,4.40+lift,s*.68],.02);
    // Steps from the back deck to the upper helm; keep the bow clean.
    for(let i=0;i<6;i++) box(teak,-3.67+i*.17,1.48+i*.21,1.07,.21,.09,.45);
  }

  // Bow rails echo the narrowing deck, not a square fenced patio.
  const fore=stations.slice(4).map(([x,w,k,y])=>[x,y+.32,w*.89]);
  for(const s of [-1,1]) {
    for(let i=0;i<fore.length;i++) {
      const [x,y,z]=fore[i];
      if(i<fore.length-1) hose(chrome,[x,y-.315,s*z],[x,y,s*z],.028);
      if(i>0) { const [xp,yp,zp]=fore[i-1];hose(chrome,[xp,yp,s*zp],[x,y,s*z],.028); }
    }
    // Recessed-looking hull lights set into the straight midship panel.
    const z=s*b;
    for(const offset of (large ? [-.36,-.21,-.06,.084] : [-.32,-.105,.11])) {
      const x=offset*a, y=deck-(large ? .258 : .178), w=large ? .297 : .208;
      const port=(color,r,h,d)=>{
        const pane=[[x-r,y-h,z*d],[x+r*.76,y-h,z*d],[x+r,y+h,z*d],[x-r*.76,y+h,z*d]];
        quad(color,...pane);
      };
      port(chrome,w,.078,1.002);
      port(blue,w-.026,.058,1.004);
    }
    // Twin teak handholds flank the foredeck skylight.
    const railX=large ? 3.48 : 2.22;
    const railY=deck+(large ? .155 : .165);
    const aft=[railX-.26,railY-.033,s*b*.38], front=[railX+.23,railY+.032,s*b*.38];
    hose(teak,aft,front,.027);
    for(const [x,y,z] of [aft,front]) hose(chrome,[x,y,z],[x,y-.053,z],.019);
    box(s===-1?"#d04442":"#55ac71",fore[0][0],fore[0][1]-.26,s*fore[0][2],.112,.071,.11);
    box(chrome,-.81*a,deck+.08,s*.70*b,.21,.078,.076);
  }
  const hatchX=large ? 3.63 : 2.37;
  const slope=Math.atan2(.1,.26*a);
  for(const [color,w,d,h] of [[chrome,.46,.62,.036],[blue,.392,.553,.061]]) {
    geometry(color,new THREE.BoxGeometry(w,.043,d),new THREE.Matrix4().compose(
      v(hatchX,deck+.06+(hatchX-.5*a)*Math.tan(slope)+h,0),
      new THREE.Quaternion().setFromAxisAngle(v(0,0,1),slope),v(1,1,1)));
  }
  const bow=fore.at(-1);
  hose(chrome,[bow[0],bow[1],-bow[2]],bow,.028);
  box(creamShade,bow[0]-.14,deck+.38,0,.26,.07,.12);
  for(const [color,p] of parts) {
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,material(color));
    mesh.castShadow=mesh.receiveShadow=true;body.add(mesh);
  }
}
