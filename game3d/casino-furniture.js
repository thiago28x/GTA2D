// Batched, playable-scale casino fixtures. No game logic or currency lives here.
import * as THREE from "three";

const brass="#b79159", gold="#efca82", black="#26303d", chrome="#91b9bd",
  mahogany="#58343a", trim="#744953", cream="#f9e7cc", felt="#386e5e",
  deep="#243d40", pink="#fb88b2", aqua="#7bf1d6", lilac="#c39bff";
const glow={glow:.92};
const accents={
  flamingo:{body:"#824b69",lamp:pink,symbol:"#ffb0c8",face:"#3c2943"},
  pearl:{body:"#3f6877",lamp:aqua,symbol:"#afeed8",face:"#24424a"},
  moon:{body:"#51496e",lamp:lilac,symbol:"#e3cafa",face:"#392e53"},
};
const glyphs={
  "7":["111","001","010","010","100"],
  "◆":["010","111","111","111","010"],
  "✦":["010","111","010","111","010"],
};

function solidPlan(b, points, y, h, color) {
  const shape=new THREE.Shape();
  points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));
  shape.closePath();
  const g=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:1});
  g.rotateX(-Math.PI/2);
  g.translate(0,y,0);
  b.meshShape(g,color);
  g.dispose();
}

function tablePlan(w,d,shape) {
  const x=w/2,z=d/2;
  if (shape==="oval") {
    const r=Math.min(z,x), straight=x-r;
    return [
      ...Array.from({length:9},(_,i)=>{const a=-Math.PI/2+i*Math.PI/8;return [straight+r*Math.cos(a),z*Math.sin(a)];}),
      ...Array.from({length:9},(_,i)=>{const a=Math.PI/2+i*Math.PI/8;return [-straight+r*Math.cos(a),z*Math.sin(a)];}),
    ];
  }
  if (shape==="crescent") return [[-x*.87,-z],[x*.87,-z],[x,-z*.57],[x,z*.04],
    [x*.86,z*.54],[x*.58,z*.86],[x*.29,z],[0,z*1.02],[-x*.29,z],[-x*.58,z*.86],
    [-x*.86,z*.54],[-x,z*.04],[-x,-z*.57]];
  const r=Math.min(x,z)*.37;
  return [[-x+r,-z],[x-r,-z],[x,-z+r],[x,z-r],[x-r,z],[-x+r,z],[-x,z-r],[-x,-z+r]];
}

function chip(b,x,y,z,c,stack=3,size=1) {
  const r=.039*size, thickness=.015*size;
  for(let i=0;i<stack;i++) b.cyl(r,r,thickness,x,y+(i+.5)*thickness,z,i%3===2?cream:c);
  b.cyl(r*.53,r*.53,.004*size,x,y+stack*thickness+.002,z,cream);
}
function card(b,x,y,z,red=false,rotY=0) {
  b.box(.079,.005,.109,x,y,z,"#fff5dd",{rotY});
  b.box(.018,.004,.020,x,y+.004,z,red?"#bd4f65":"#3a4560",{rotY});
}

function slot(b,p) {
  const {w,d,h}=p, a=accents[p.variant]??accents.flamingo;
  const C=(w1,h1,d1,x,y,z,c,o)=>b.box(w1*w,h1*h,d1*d,x*w,y*h,z*d,c,o);
  // Three silhouettes share exactly the same reel, lever and topper anchors.
  // The shell changes only; p.variant continues to select the existing game.
  const plan=(width,depth,y,height,c,z=0)=>solidPlan(b,
    tablePlan(w*width,d*depth,"octagon").map(([x,pz])=>[x,pz+d*z]),y*h,height*h,c);
  if(p.variant==="moon"){
    // Moonlight: tall, slender Streamline tower, smoked sides and neon rails.
    C(.98,.065,.98,0,.033,0,black);
    C(.67,.45,.81,0,.29,-.026,a.face);
    C(.80,.035,.90,0,.12,.005,chrome);
    C(.89,.045,.93,0,.51,.025,black);
    C(.78,.432,.70,0,.758,-.10,black);
    C(.91,.080,.69,0,.959,-.09,a.body);
    C(.83,.025,.68,0,.997,-.09,chrome);
    for(const side of [-1,1]){
      C(.055,.43,.78,side*.377,.30,-.015,a.body);
      C(.026,.32,.020,side*.295,.31,.39,a.lamp,glow);
      C(.07,.39,.67,side*.414,.766,-.11,a.body);
      C(.015,.33,.045,side*.452,.762,-.12,a.lamp,glow);
      C(.021,.014,.44,side*.456,.635,-.12,chrome);
      C(.021,.014,.44,side*.456,.872,-.12,chrome);
    }
  }else if(p.variant==="pearl"){
    // Pearl: compact vintage chrome cabinet, chamfered shell and low plinth.
    plan(.98,.99,0,.075,black);
    plan(.91,.86,.075,.43,a.body,-.015);
    plan(.96,.93,.50,.040,chrome,.025);
    plan(.88,.70,.539,.397,a.body,-.10);
    plan(.94,.70,.924,.065,chrome,-.09);
    plan(.79,.61,.989,.011,black,-.09);
    for(const side of [-1,1]){
      C(.022,.315,.51,side*.46,.32,-.02,chrome);
      C(.028,.31,.52,side*.442,.742,-.10,chrome);
      C(.035,.022,.48,side*.455,.67,-.10,a.lamp,glow);
      C(.035,.022,.48,side*.455,.82,-.10,a.lamp,glow);
      C(.064,.21,.022,side*.275,.32,.416,chrome);
    }
    C(.52,.03,.022,0,.225,.429,chrome);
    C(.52,.03,.022,0,.418,.429,chrome);
  }else{
    // Flamingo: sculpted Miami Art Deco, stepped brass shoulders and fluted doors.
    plan(.99,.99,0,.065,black);
    plan(.94,.94,.065,.03,brass);
    plan(.80,.86,.095,.40,a.body,-.015);
    plan(.96,.93,.495,.045,brass,.025);
    plan(.87,.70,.54,.355,a.body,-.10);
    plan(.95,.70,.895,.035,brass,-.09);
    plan(.84,.66,.93,.035,gold,-.09);
    plan(.72,.60,.965,.035,brass,-.09);
    for(const side of [-1,1]){
      // Brass pilasters and concentric side panel details.
      C(.068,.36,.045,side*.37,.313,.419,brass);
      C(.027,.32,.018,side*.37,.313,.445,gold);
      for(let j=0;j<3;j++)
        C(.025,.27-j*.065,.022,side*(.305-j*.050),.306,.422,brass);
      C(.025,.23,.47,side*.443,.731,-.075,brass);
      C(.028,.018,.37,side*.450,.845,-.075,gold);
      C(.028,.018,.37,side*.450,.625,-.075,gold);
    }
  }
  C(.79,.085,.034,0,.94,.265,a.face);
  C(.66,.024,.019,0,.951,.287,a.lamp,glow);
  C(.69,.252,.040,0,.746,.27,black);
  C(.61,.205,.026,0,.746,.299,a.face);
  for(const s of [-1,1]) {
    C(.040,.37,.025,s*.396,.756,.263,a.lamp,glow);
    C(.052,.35,.035,s*.343,.31,.42,chrome);
  }
  const marks=p.variant==="pearl"?["◆","✦","◆"]:p.variant==="moon"?["✦","7","✦"]:["7","7","7"];
  if(!p.liveCasino)for(let reel=0;reel<3;reel++) {
    const x=(reel-1)*.192;
    C(.164,.147,.021,x,.744,.321,cream);
    for(let j=0;j<5;j++)for(let i=0;i<3;i++) if(glyphs[marks[reel]][j][i]==="1")
      C(.027,.020,.012,x+(i-1)*.029,.791-j*.023,.338,reel===1?"#a94b76":"#354658");
  }
  C(.89,.087,.29,0,.557,.34,chrome,{rotX:.12});
  C(.56,.023,.12,0,.604,.41,black,{rotX:.12});
  for(let j=0;j<5;j++) C(.075,.020,.062,(j-2)*.105,.619,.412,j===4?a.lamp:gold,glow);
  C(.315,.167,.038,0,.32,.431,a.face);
  C(.12,.022,.025,-.067,.356,.459,a.lamp,glow);
  C(.41,.052,.12,0,.141,.462,black);
  // Small pulls and smoke-glass screen surrounds identify the cabinet from oblique views.
  if(!p.liveCasino){
    b.cyl(.045,.045,.22,w*.46,h*.64,d*.12,brass,{rotZ:-.27});
    b.cyl(.057,.057,.055,w*.485,h*.704,d*.12,a.lamp,glow);
  }
}

function gamingTable(type,b,p) {
  const {w,d,h}=p;
  const roulette=type==="casinoRouletteTable", craps=type==="casinoCrapsTable";
  const poker=type==="casinoPokerTable", baccarat=type==="casinoBaccaratTable";
  const shape=poker?"octagon":roulette||craps||baccarat?"oval":"crescent";
  const tone=p.color??(poker?"#4c6671":baccarat?"#52625f":felt);
  const top=h-(craps ? .15:.02);
  for(const x of [-w*.28,w*.28]){
    b.box(w*.25,.09,d*.50,x,.045,0,black);
    b.box(w*.19,top-.11,d*.36,x,top/2,0,mahogany);
    b.box(w*.2,.025,d*.38,x,.14,0,brass);
  }
  solidPlan(b,tablePlan(w,d,shape),top-.15,.15,mahogany);
  solidPlan(b,tablePlan(w*.985,d*.983,shape),top-.038,.048,trim);
  solidPlan(b,tablePlan(w*.89,d*.80,shape),top+.007,.012,tone);
  const y=top+.022, line=(w,h,d,x,z,c=cream,o)=>b.box(w,h,d,x,y,z,c,o);
  if(roulette){
    const cx=-w*.305, r=Math.min(d*.31,w*.17);
    b.cyl(r,r*.84,.095,cx,y+.024,0,brass);
    b.cyl(r*.88,r*.88,.04,cx,y+.086,0,black);
    const count=24;
    for(let j=0;j<count;j++){
      const a=j*Math.PI*2/count;
      b.box(r*.115,.013,r*.35,cx+Math.sin(a)*r*.65,y+.113,Math.cos(a)*r*.65,
        j===0?"#5e9f76":j%2?"#c4566a":"#293348",{rotY:a});
    }
    b.cyl(r*.36,r*.44,.043,cx,y+.105,0,mahogany);
    b.cyl(r*.075,r*.075,.08,cx,y+.16,0,gold);
  }
  if(roulette||craps||baccarat){
    const space=roulette ? .52:.78, center=roulette ? .16:0;
    const gw=w*space, gd=d*(craps ? .62:.49), n=roulette?8:craps?12:5;
    for(const s of [-1,1])line(gw,.006,.018,w*center,s*gd/2,gold);
    for(let j=0;j<=n;j++)line(.014,.006,gd,w*center-gw/2+j*gw/n,0,gold);
    for(const t of [-.18,.18])line(gw,.006,.012,w*center,t*gd,gold);
    if(!baccarat)for(let j=0;j<n;j++)for(const t of [-1,1])
      line(gw/n*.75,.006,gd*.18,w*center-gw/2+(j+.5)*gw/n,t*gd*.31,
        roulette?(j+t)%2?"#af6371":"#283843":j%2?"#7e8c65":"#416f5c");
    if(craps){
      const outline=tablePlan(w*.966,d*.948,"oval");
      for(const [i,[x,z]] of outline.entries()){
        const [xx,zz]=outline[(i+1)%outline.length];
        b.box(Math.hypot(xx-x,zz-z)+.012,.15,.074,(x+xx)/2,top+.075,(z+zz)/2,mahogany,{rotY:-Math.atan2(zz-z,xx-x)});
      }
      if(!p.liveCasino)for(const x of [-.13,-.022])b.box(.067,.067,.067,x,y+.029,d*.28,cream,{rotY:x*9});
    }
  }else{
    for(let i=-2;i<=2;i++) {
      const x=i*w*.135, z=d*(.23-Math.abs(i)*.038);
      // Mark individual places with small gold wager arcs, not legible rules.
      for(let j=-1;j<=1;j++)
        line(.067,.005,.015,x+j*.045,z+Math.abs(j)*.021,gold,{rotY:j*.42});
      if(i%2===0){card(b,x,y+.006,z-.12,i<0,-.17);card(b,x+.047,y+.008,z-.136,i>=0,.11);}
    }
  }
  for(let j=0;j<3;j++)chip(b,w*(.10+j*.071),y,d*.33,["#c85d82","#5ca49b","#796ab4"][j],3+j);
  if(poker||baccarat)for(let j=-1;j<=1;j++)card(b,j*.094,y+.006,-d*.115,j===0,j*.10);
}

function stair(b,p) {
  const {w,d,h}=p, treads=Math.round(h/.163), rise=h/treads, run=d/treads;
  for(let i=0;i<treads;i++){
    const y=(i+1)*rise,z=d/2-(i+.5)*run;
    b.box(w-.075,rise+.028,run+.005,0,y-rise*.53,z,mahogany);
    b.box(w-.15,.025,run*.91,0,y+.003,z,"#70536a");
    b.box(w-.11,.026,.047,0,y+.012,z+run*.45,brass);
    if(i%3===0) b.box(w*.49,.022,.022,0,y-.05,z+run*.50,pink,glow);
  }
  const length=Math.hypot(h,d), angle=Math.atan2(h,d);
  for(const side of [-1,1]){
    const x=side*(w/2-.055);
    b.box(.061,.072,length,x,h/2+.91,0,brass,{rotX:angle});
    b.box(.052,.045,length,x,h/2+.39,0,brass,{rotX:angle});
    for(let i=0;i<treads;i+=3)
      b.box(.045,.91,.045,x,(i+1)*rise+.455,d/2-(i+.5)*run,gold);
    b.box(.075,.97,.075,x,h+.475,-d/2+.047,brass);
  }
}

function mezzanine(b,p) {
  const {w,d,h}=p, edge=d/2-.049, lo=-w/2+.049, hi=w/2-.049;
  b.box(w,h,d,0,-h/2,0,mahogany);
  b.box(w-.08,.029,d-.08,0,-.017,0,"#513b57");
  b.box(w-.25,.008,.045,0,.002,edge-.17,gold);
  b.box(w,.06,.055,0,-h*.56,edge+.03,pink,glow);
  b.box(w,.038,.065,0,-h*.30,edge+.034,brass);
  // Deco runners break up the upper floor and keep the landing visible.
  for(const z of [-d*.36,d*.30]){
    b.box(w*.94,.009,.084,0,.004,z,"#ab7c75");
    b.box(w*.94,.008,.031,0,.006,z+.076,"#64495e");
  }
  const rail=(x1,z1,x2,z2)=>{
    const len=Math.hypot(x2-x1,z2-z1);
    if(len<.08)return;
    const theta=-Math.atan2(z2-z1,x2-x1), x=(x1+x2)/2,z=(z1+z2)/2;
    for(const y of [.92,.33])b.box(len+.013,.053,.048,x,y,z,brass,{rotY:theta});
    const steps=Math.max(1,Math.ceil(len/.63));
    for(let j=0;j<=steps;j++){
      const t=j/steps, xx=x1+(x2-x1)*t,zz=z1+(z2-z1)*t;
      b.box(.052,.91,.052,xx,.469,zz,gold);
      if(j<steps) {
        const mid=(j+.5)/steps;
        b.box(.115,.31,.028,x1+(x2-x1)*mid,.61,z1+(z2-z1)*mid,
          "#9c6b6c",{rotY:theta,rotZ:Math.PI/4});
      }
    }
  };
  const cx=p.railGapX??w*.27,g=(p.railGapW??1.88)/2;
  rail(lo,edge,cx-g,edge); rail(cx+g,edge,hi,edge);
  rail(lo,-d/2+.049,lo,edge); rail(hi,-d/2+.049,hi,edge);
  rail(lo,-d/2+.049,hi,-d/2+.049);
}

export function buildCasinoFurniture(type,b,p) {
  const {w,d,h}=p;
  switch(type) {
    case "casinoSlot":slot(b,p);break;
    case "casinoRouletteTable":case "casinoBlackjackTable":case "casinoPokerTable":
    case "casinoBaccaratTable":case "casinoCrapsTable": gamingTable(type,b,p);break;
    case "casinoChips":
      for(const [i,c] of ["#d8688d","#72b4a1","#9b80c6"].entries())chip(b,(i-1)*w*.33,0,0,c,2+i,1.05);
      card(b,w*.09,.004,-d*.32,true,.26);
      break;
    case "casinoStool":
      b.cyl(w*.39,w*.44,.063,0,.032,0,chrome);
      b.cyl(.063,.077,h*.72,0,h*.38,0,brass);
      b.cyl(w*.31,w*.31,.04,0,h*.43,0,chrome);
      b.cyl(w*.49,w*.44,h*.24,0,h*.85,0,p.color??"#935e78");
      b.cyl(w*.48,w*.48,.039,0,h-.036,0,p.color??"#a26983");
      break;
    case "casinoCashier":
      b.box(w,.11,d,0,.055,0,black);
      b.box(w*.96,h*.71,d*.89,0,h*.38,0,mahogany);
      b.box(w,h*.10,d,0,h*.77,0,brass);
      b.box(w,h*.08,d,0,h*.84,0,cream);
      for(const x of [-w*.31,0,w*.31]){
        b.box(w*.245,h*.44,.025,x,h*.38,d*.455,"#8f6873");
        b.box(w*.218,.028,.038,x,h*.56,d*.465,gold);
        b.box(.085,.22,.019,x,h*.395,d*.474,gold,{rotZ:Math.PI/4});
      }
      b.box(w*.81,.029,.02,0,h*.688,d*.463,pink,glow);
      b.box(.55,.11,.34,-w*.25,h*.95,-d*.09,black);
      b.box(.44,.16,.075,-w*.25,h*1.052,-d*.21,"#527677",{rotX:-.13});
      break;
    case "casinoPendant": {
      const c=p.color??"#ffc179",r=w/2;
      b.cyl(r*.58,r*.70,h*.32,0,h*.36,0,brass);
      b.cyl(r*.60,r*.94,h*.25,0,h*.22,0,mahogany);
      b.cyl(r*.98,r*.98,h*.105,0,h*.117,0,brass);
      b.cyl(r*.82,r*.88,h*.10,0,h*.048,0,c,glow);
      b.cyl(.028,.036,h*.56,0,h*.71,0,gold);
      break;
    }
    case "casinoLantern": {
      const c=p.color??"#ffae61";
      b.box(w,h*.16,d,0,h*.08,0,black);
      b.box(w*.74,h*.60,d*.74,0,h*.44,0,c,glow);
      b.box(w*.88,h*.12,d*.88,0,h*.76,0,brass);
      b.box(w*.53,h*.13,d*.53,0,h*.885,0,black);
      for(const x of [-w*.38,w*.38])for(const z of [-d*.38,d*.38])
        b.box(.025,h*.60,.025,x,h*.43,z,brass);
      break;
    }
    case "casinoUplight":
      b.cyl(w*.53,w*.46,h*.79,0,h*.40,0,black);
      b.cyl(w*.43,w*.43,.019,0,h*.79,0,p.color??aqua,glow);
      break;
    case "casinoStair":stair(b,p);break;
    case "casinoMezzanine":mezzanine(b,p);break;
    default:return false;
  }
  return true;
}
