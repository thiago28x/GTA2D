// The workshop gets a close-up mesh; traffic keeps its inexpensive native builder.
// Each family uses its own sections, glass rails, wheels, fascias and light units.
import * as THREE from "three";
import { roadFinishSettings } from "../paint-finish.js";
import { afterhoursDecalCanvas, paintAfterhoursDecal } from "../afterhours-decal-painter.js";
import { PROFILES } from "./profiles.js";
import { MOONLIGHT, MOONLIGHT_WING } from "../../shared/moonlight.js";
import { addSignature } from "./signatures.js";
import { addMoonlightHood, moonlightTopHeight, MOONLIGHT_HOOD_RAIL } from "./moonlight-deck.js";

const {clamp,lerp}=THREE.MathUtils;
const sample=(rows,x)=>{
  const i=rows.findIndex(r=>r[0]>=x);
  if(i<0)return rows.at(-1);
  if(!i)return rows[0];
  const a=rows[i-1], b=rows[i], t=(x-a[0])/(b[0]-a[0]);
  return a.map((v,j)=>lerp(v,b[j],t));
};
const steps=(a,b,n)=>Array.from({length:n+1},(_,i)=>lerp(a,b,i/n));
const sorted=ns=>[...new Set(ns.map(n=>+n.toFixed(6)))].sort((a,b)=>a-b);
const color=(c,options={})=>new THREE.MeshStandardMaterial({color:c,roughness:.51,metalness:.14,side:THREE.DoubleSide,...options});
const ink=c=>new THREE.MeshBasicMaterial({color:c,toneMapped:false,side:THREE.DoubleSide});
const add=(group,geometry,material,pos=[0,0,0])=>{
  const obj=new THREE.Mesh(geometry,material);
  obj.position.set(...pos);group.add(obj);return obj;
};
function surface(group,material,us,vs,point,texture=(u,v)=>[u,v],flip=false){
  const pos=[],uv=[],ix=[],nx=us.length;
  for(const [j,v] of vs.entries())for(const [i,u] of us.entries()){
    pos.push(...point(u,v));uv.push(...texture(u,v));
    if(i&&j){
      const q=j*nx+i;
      if(flip)ix.push(q-nx-1,q,q-nx,q-nx-1,q-1,q);
      else ix.push(q-nx-1,q-nx,q,q-nx-1,q,q-1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(ix);g.computeVertexNormals();
  return add(group,g,material);
}
function polygon(group,material,coords,map,maxSpan=.121,flip=false) {
  const shape=coords.map(([x,y])=>new THREE.Vector2(x,y));
  const geometry=new THREE.BufferGeometry();
  // A single chord across a curved bumper cuts through the outer skin.
  // Subdivide in panel space before projecting onto that skin, not after.
  const points=[];
  const mid=(a,b)=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
  function face(a,b,c) {
    if(Math.max(a[0],b[0],c[0])-Math.min(a[0],b[0],c[0])<maxSpan){
      if(flip)points.push(...map(...a),...map(...c),...map(...b));
      else points.push(...map(...a),...map(...b),...map(...c));
      return;
    }
    const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);
    face(a,ab,ca);face(ab,b,bc);face(ca,bc,c);face(ab,bc,ca);
  }
  for(const [i,j,k] of THREE.ShapeUtils.triangulateShape(shape,[]))face(coords[i],coords[j],coords[k]);
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  geometry.computeVertexNormals();
  return add(group,geometry,material);
}
function trimLine(group,material,points,r=.008,loop=false,road=false){
  const path=new THREE.CatmullRomCurve3(points.map(x=>new THREE.Vector3(...x)),loop,"catmullrom",.08);
  return add(group,new THREE.TubeGeometry(path,Math.max(4,points.length*(road?1:2)),r,road?4:6,loop),material);
}
const roadLine=(group,material,points,r,loop)=>trimLine(group,material,points,r,loop,true);

// Batch rigid parts with like materials; lamp materials remain individually switchable.
// Never flatten a sprung group into the wheels or a pop-up lamp into the hood.
function batch(group){
  const buckets=new Map();
  for(const m of group.children){
    if(!m.isMesh || m.isSkinnedMesh || Array.isArray(m.material) || m.material.map)continue;
    if(!buckets.has(m.material))buckets.set(m.material,[]);
    buckets.get(m.material).push(m);
  }
  for(const [material,meshes] of buckets){
    if(meshes.length<2)continue;
    const pos=[],norm=[],ix=[];
    for(const m of meshes){
      m.updateMatrix();const g=m.geometry;g.applyMatrix4(m.matrix);
      const base=pos.length/3;
      for(const v of g.attributes.position.array)pos.push(v);
      for(const v of g.attributes.normal.array)norm.push(v);
      if(g.index){for(const i of g.index.array)ix.push(i+base);}
      else{for(let i=0;i<g.attributes.position.count;i++)ix.push(i+base);}
      group.remove(m);g.dispose();
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute("normal",new THREE.Float32BufferAttribute(norm,3));
    g.setIndex(ix);add(group,g,material);
  }
}

function makeSurfaces(p,o,styles,drawGraphic,number,road=false){
  const {paint,accent,finish}=styles;
  function texture(width,height,render,crisp=false){
    if(road){width=Math.max(128,width>>1);height=Math.max(64,height>>1);}
    const c=document.createElement("canvas");c.width=width;c.height=height;
    const ctx=c.getContext("2d");
    ctx.fillStyle=paint;ctx.fillRect(0,0,width,height);ctx.scale(width/100,height/50);
    render(ctx);
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
    if(crisp){
      map.magFilter=map.minFilter=THREE.NearestFilter;
      map.generateMipmaps=false;
      map.name="Afterhours decal: "+o.decal;
    }
    return road?new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,metalness:finish?.metalness??.25,roughness:finish?.roughness??.43}):new THREE.MeshPhysicalMaterial({map,side:THREE.DoubleSide,...finish});
  }
  const decal=afterhoursDecalCanvas(o.decal);
  const [tail]=p.stations[0], [nose]=p.stations.at(-1), width=nose-tail, length=.71-p.lip;
  const sideU=x=>100*(x-tail)/width;
  const shoulder=Math.min(.71,...[-.31,0,.31].map(x=>sample(p.stations,x)[2]))-.025;
  const rocker=p.lip+.071;
  // Intakes are actual raised parts on these three cars, not texture lines.
  // Place the small markings on clean paint ahead of them on both flanks.
  const offsetBadge={
    rosa:[.579,.432,.106], countash:[.320,.427,.132], comet:[.444,.455,.105],
  }[p.family];
  // Directional vinyls keep canvas-right at the nose on both flanks, so
  // bolts and the itasha racer face forward instead of mirroring to the tail.
  const forwardBolt=["arc-flash","itasha-ember","tora-tiger","plasma-surge","sakura-wink","teal-diva","ghost-maid","straw-captain"].includes(o.vinyl);
  const pairedSides=offsetBadge&&["afterhours","sunset","checker"].includes(o.vinyl)||forwardBolt&&Boolean(decal);
  const [badgeX,badgeY,badgeRadius]=offsetBadge??[0,(shoulder+rocker)/2,Math.min(.158,(shoulder-rocker)*.43)];
  const sidePanel={name:"side",width,length,
    badge:{x:sideU(badgeX),y:50*(.71-badgeY)/length,r:badgeRadius},
    run:[sideU(p.axles[0][0]+p.axles[0][1]+.095),sideU(p.axles[1][0]-p.axles[1][1]-.095)]};
  if(o.vinyl==="arc-flash"){
    sidePanel.boltBand=(u,v)=>{
      const x=tail+u*width/100;
      let bottom=p.lip+.018;
      for(const [axle,radius] of p.axles){
        const r=radius+.035, dx=x-axle;
        if(Math.abs(dx)<r)bottom=Math.max(bottom,radius+Math.sqrt(r*r-dx*dx));
      }
      const top=Math.min(.71,Math.max(sample(p.stations,x)[2]-.021,bottom+.022));
      return (.71-lerp(top,bottom,v))/length;
    };
  }
  function sidePaint(reverseText){
    return texture(768,192,c=>{
      if(p.family==="tofu"){c.fillStyle=accent;c.fillRect(0,28,100,22);c.fillRect(0,24,100,2);}
      if(p.family==="endurance"){c.fillStyle=accent;c.fillRect(0,41,100,10);}
      if(p.family==="impaled"){c.fillStyle="#dbc6b9";c.fillRect(0,11,100,1.4);}
      if(o.vinyl==="stock"&&p.family==="endurance"){
        c.fillStyle="#fffde8";c.beginPath();c.ellipse(50,28.3,5.54,15.54,0,0,Math.PI*2);c.fill();
        c.fillStyle="#162332";c.font="900 8.6px monospace";c.scale(1,2.55);c.fillText("9",47.45,14.2);
      }
      if(o.vinyl==="stock"&&p.family==="tofu"){
        c.fillStyle="#191e28";c.font="bold 3.4px monospace";c.scale(1,2.35);c.fillText("TOFU EXPRESS",40.25,8.2);
      }
      drawGraphic(c,o.vinyl,accent,number,{...sidePanel,reverseText});
      if(decal){
        const height=.32;
        c.save();
        if(reverseText){c.translate(100,0);c.scale(-1,1);}
        paintAfterhoursDecal(c,o.decal,50,50*(1-.22/length),
          100*height*decal.width/decal.height/width,50*height/length);
        c.restore();
      }
    },Boolean(decal));
  }
  function deckPaint(panel,a,b){
    const deckWidth=sample(p.stations,(a+b)/2)[1]*2, deckLength=b-a;
    const badgeY=p.family==="muscle"||o.hood==="vents"?30:20;
    const badgeX=o.hood==="scoop"?72:50;
    const panelFit={name:panel,width:deckWidth,length:deckLength,
      badge:panel==="hood"?{x:badgeX,y:badgeY,r:Math.min(deckWidth*.14,deckLength*.165)}:null};
    return texture(512,320,c=>{
      if(panel==="hood"&&o.hood==="carbon"){
        c.fillStyle="#20262d";c.fillRect(0,0,100,50);
        c.fillStyle="#303a42";for(let i=0;i<100;i++)for(let j=0;j<50;j++)if((i+j)%2)c.fillRect(i,j,1.02,1.02);
      }else if(o.vinyl==="stock"){
        if(p.family==="endurance"){
          c.fillStyle="#193144";c.fillRect(39,0,22,50);c.fillStyle=accent;c.fillRect(40,0,20,50);
          if(panel==="hood"){
            c.save();c.fillStyle="#fffde8";c.beginPath();c.ellipse(50,28,13.6,10.6,0,0,Math.PI*2);c.fill();
            c.fillStyle="#152330";c.font="bold 21px monospace";c.textAlign="center";c.translate(50,28);c.rotate(Math.PI);c.fillText("9",0,7.2);c.restore();
          }
        }
        if(p.family==="muscle"&&panel!=="roof"){c.fillStyle=accent;for(const x of [28,53]){c.fillRect(x,0,19,50);c.fillRect(x-2,0,.9,50);c.fillRect(x+20,0,.9,50);}}
        if(p.family==="impaled"&&panel==="roof"){c.fillStyle="#e0dbd0";c.fillRect(0,0,100,50);}
        if(p.family==="chirp"){c.fillStyle="#dadbe5";c.fillRect(49.7,0,.6,50);}
      }
      if(panel==="hood"){c.translate(100,50);c.rotate(Math.PI);}
      drawGraphic(c,o.vinyl,accent,number,panelFit);
    });
  }
  return {side:sidePaint(false),farSide:pairedSides?sidePaint(true):null,forwardBolt,hood:deckPaint("hood",p.cab.at(-1)[0],nose),
    deck:deckPaint("deck",tail,p.cab[0][0]),
    roof:deckPaint("roof",p.cab[p.roof[0]][0],p.cab[p.roof[1]][0])};
}

function makeBody(shape,p,o,materials,road=false){
  const {body,paint,trim,rubber,glass,chrome,accent}=shape;
  const {stations,cab}=p;
  const tail=stations[0][0], nose=stations.at(-1)[0], length=nose-tail;
  const section=x=>sample(stations,x), breadth=x=>section(x)[1];
  const line=road?roadLine:trimLine;
  const arches=p.axles.map(([x,r])=>({x,y:r,r:r+.035,outer:r+.062}));
  const clearance=x=>{
    let base=p.lip;
    for(const w of arches){
      const dx=Math.abs(x-w.x);
      if(dx<w.r)base=Math.max(base,w.y+Math.sqrt(Math.max(0,w.r*w.r-dx*dx)));
    }
    return base;
  };
  // The end rounding is shared with the fascia coordinate system, including corner lights.
  function longitudinal(x,t,y){
    const sign=Math.sign(x), fade=clamp((.42-(length/2-Math.abs(x)))/.42,0,1);
    const corner=sign*p.radius*Math.pow(Math.abs(t),3.5)*fade;
    // Pull the rocker below the nose and rear deck inward without cutting
    // off the green bumper shoulders or changing the wheelbase.
    let roll=0;
    if(p.family==="moonlight"&&y!==undefined){
      const lower=1-clamp((y-p.lip)/.222,0,1);
      roll=sign*(sign>0?.114:.082)*lower*lower*fade;
    }
    return x-corner-roll;
  }
  function fender(x){
    return p.flare*Math.max(...arches.map(w=>Math.exp(-Math.pow((x-w.x)/.45,2))));
  }
  function side(x,y,s,offset=0){
    const [,w,h]=section(x), shoulder=Math.max(h,clearance(x)+.016);
    const bevel=clamp((.25-y)/.145,0,1);
    return [longitudinal(x,1,y),y,s*(w-.027*bevel+.005*Math.sin(clamp(y/shoulder,0,1)*Math.PI)+offset)];
  }
  function deck(x,t,offset=0){
    const [,w,h,center]=section(x), edge=Math.max(h,clearance(x)+.016);
    if(p.family==="moonlight"&&x>=MOONLIGHT_HOOD_RAIL[0][0]){
      const worldX=longitudinal(x,t);
      return [worldX,moonlightTopHeight(x,worldX,t,w,edge)+offset,w*t];
    }
    const a=Math.abs(t);
    const crest=Math.max(edge+.015,lerp(center,edge,.66)+.033)+fender(x);
    const height=sample([[0,center+.012],[.43,center+.006],[.68,lerp(center,crest,.68)],[.82,crest],[.936,lerp(crest,edge,.38)],[1,edge]],a)[1];
    return [longitudinal(x,t),height+offset,w*t];
  }
  const endWidth=(x,y)=>p.family==="moonlight"?side(x,y,1)[2]:breadth(x);
  const glassStart=cab[0][0], cabEnd=cab.at(-1)[0], glassEnd=p.cowlX??cabEnd;
  const xs=sorted([...stations.map(r=>r[0]),...steps(tail,nose,road?18:40),...arches.flatMap(w=>[
    w.x-w.r-.001,w.x+w.r+.001,...steps(0,Math.PI,road?10:24).map(a=>w.x+w.r*Math.cos(a)),
  ]),glassStart,cabEnd,glassEnd]);
  for(const s of [-1,1]){
    const farSide=s===-1&&materials.farSide;
    surface(body,farSide||materials.side,xs,road?[0,.52,1]:[0,.08,.41,.84,1],(x,t)=>{
      const y0=clearance(x),top=deck(x,s)[1];
      return side(x,lerp(y0,top,t),s);
    },(x,t)=>{
      const y0=clearance(x),top=deck(x,s)[1], y=lerp(y0,top,t);
      const u=(x-tail)/length;return [s===1||farSide||materials.forwardBolt?u:1-u,(y-p.lip)/(.71-p.lip)];
    },s<0);
    // A dark return around each cut-out makes the opening read as a recess, not a decal.
    for(const w of arches){
      const angles=steps(0,Math.PI,road?10:24);
      const archPoint=(a,offset=0,dr=0)=>side(w.x+(w.r+dr)*Math.cos(a),w.y+(w.r+dr)*Math.sin(a),s,offset);
      surface(body,rubber,angles,[0,1],(a,t)=>{
        const point=archPoint(a,-.236*t);
        // Tuck the front liner under Moonlight's low hood instead of
        // stretching it horizontally into the stamping above the inner tire.
        if(p.family==="moonlight"&&w.x>0)point[1]-=.108*t*Math.sin(a);
        return point;
      },undefined,s<0);
      const wide=o.kit==="wide", gulf=p.family==="gulf";
      const lip=wide?.081:gulf?.03:.016;
      const width=wide?.053:gulf?.047:.019;
      surface(body,wide?accent:gulf?trim:paint,angles,[0,.5,1],(a,t)=>archPoint(a,lerp(lip,.002,t),t*width),undefined,s>0);
      if(!road)trimLine(body,trim,angles.map(a=>archPoint(a,lip)),wide?.011:.006);
      if(wide)for(const a of angles.filter((_,i)=>i%4===0)){
        const bolt=add(body,new THREE.SphereGeometry(.01,6,4),chrome,archPoint(a,lip+.003,.006));
        bolt.scale.z=.59;
      }
    }
  }
  const ts=road?[-1,-.82,-.43,0,.43,.82,1]:[-1,-.936,-.82,-.68,-.43,-.25,0,.25,.43,.68,.82,.936,1];
  for(const [a,b,surfacePaint] of [[tail,glassStart,materials.deck],[glassStart,glassEnd,paint],[glassEnd,nose,materials.hood]]){
    const slice=xs.filter(x=>x>=a-.00001&&x<=b+.00001);
    const uv=(x,t)=>[(t+1)/2,(x-a)/(b-a)];
    if(p.family==="moonlight"&&a===glassEnd){
      const outer=sorted([...slice,...MOONLIGHT_HOOD_RAIL.map(([x])=>x)]);
      addMoonlightHood(body,surfacePaint,trim,deck,surface,outer,uv);
    } else {
      surface(body,surfacePaint,slice,ts,deck,uv,true);
    }
  }
  for(const s of [-1,1]){
    const x=s>0?nose:tail;
    surface(body,paint,ts,p.family==="moonlight"?[0,.12,.32,.55,.76,.90,1]:[0,.25,.78,1],(t,v)=>{
      const [,top]=deck(x,t);
      const y=lerp(p.lip,top,v);
      return [longitudinal(x,t,y),y,t*endWidth(x,y)];
    },undefined,s>0);
    const lower=ts.map(t=>[longitudinal(x,t,p.lip),p.lip,t*endWidth(x,p.lip)]);
    line(body,trim,lower,p.family==="moonlight"?.009:.016);
  }
  add(body,new THREE.BoxGeometry(length-.1,.038,.89),rubber,[0,p.lip+.019,0]);
  const roofStart=cab[p.roof[0]][0], roofEnd=cab[p.roof[1]][0];
  const belt=(x)=>Math.max(section(x)[3],section(x)[2]-.015)+.007;
  const canopyEdgeDrop=(x,h)=>p.family==="moonlight"?Math.min(.023,Math.max(0,h-belt(x))*.75):.025;
  const canopy=(x,t,rise=0)=>{
    const [,height,half]=sample(cab,x);
    const top=Math.max(height,belt(x)+.008);
    return [x,top-canopyEdgeDrop(x,height)*t*t+rise,t*half];
  };
  function windowPoint(x,q,s,offset=0){
    const [,h,w]=sample(cab,x);
    const a=belt(x),b=Math.max(h,a+.008)-canopyEdgeDrop(x,h);
    return [x,lerp(a,b,q),s*(lerp(breadth(x)*.874,w,q)+offset)];
  }
  for(const [a,b,m] of [[glassStart,roofStart,glass],[roofStart,roofEnd,materials.roof],[roofEnd,glassEnd,glass]]){
    if(a===roofEnd && p.cowlX!=null){
      // The Countash cowl dips between the fenders, ahead of the A-pillars.
      const across=[-1,-.92,-.83,-.73,-.54,-.31,0,.31,.54,.73,.83,.92,1];
      const base=t=>{
        const x=lerp(glassEnd,cabEnd,Math.max(0,(Math.abs(t)-.54)/.46));
        return deck(x,t*cab.at(-1)[2]/breadth(x),.003);
      };
      surface(body,glass,[0,1],across,(v,t)=>v?base(t):canopy(roofEnd,t),undefined,true);
      line(body,trim,across.map(t=>canopy(roofEnd,t,.004)),.012);
      line(body,trim,across.map(base),.007);
      continue;
    }
    const cx=sorted([...cab.map(r=>r[0]).filter(x=>x>=a&&x<=b),...steps(a,b,8)]);
    surface(body,m,cx,[-1,-.73,-.31,0,.31,.73,1],(x,u)=>canopy(x,u),(x,t)=>[(t*sample(cab,x)[2]/breadth(x)+1)*.5,(x-a)/(b-a)],true);
    if(m===glass){
      for(const x of [a,b])line(body,trim,steps(-1,1,10).map(t=>canopy(x,t,.004)),.012);
    }
  }
  for(const s of [-1,1]){
    const cg=sorted([...cab.map(r=>r[0]),...steps(glassStart,cabEnd,22),p.pillar]);
    surface(body,glass,cg,[0,.54,1],(x,q)=>windowPoint(x,q,s),undefined,s<0);
    surface(body,paint,cg,[0,1],(x,q)=>q?windowPoint(x,0,s):deck(x,s*.93),undefined,s<0);
    const lower=cg.map(x=>windowPoint(x,0,s,.004));
    const rail=cg.map(x=>windowPoint(x,1,s,.003));
    line(body,trim,lower,p.family==="moonlight"?.009:.013);
    line(body,paint,rail,p.family==="moonlight"?.016:.024);
    const blackRoof=["comet","chirp"].includes(p.family);
    trimLine(body,blackRoof?trim:paint,cg.filter(x=>x<=roofStart).map(x=>windowPoint(x,.89,s,.004)),p.family==="moonlight"?.019:.031);
    trimLine(body,trim,[windowPoint(p.pillar,0,s,.007),windowPoint(p.pillar+.028,1,s,.008)],p.family==="impaled"?.009:p.family==="gulf"?.036:.017);
    if(p.family==="impaled"||p.family==="muscle"){
      line(body,chrome,rail.map(([x,y,z])=>[x,y-.01,z+s*.016]),.009);
      line(body,chrome,lower,.009);
    }
    const [d0,d1]=p.door;
    const y0=section(d0)[2]-.025, y1=section(d1)[2]-.019;
    const bottom=p.lip+.092;
    line(body,trim,[[d0,y0],[d0-.039,.437],[d0-.031,bottom+.072],[d0+.029,bottom],[d1-.12,bottom],[d1-.065,bottom+.04],[d1-.023,.444],[d1,y1]].map(([x,y])=>side(x,y,s,.006)),.004);
    const handle=side(d0+.129,y0-.071,s,.013);
    add(body,new THREE.BoxGeometry(.112,.021,.016),p.family==="impaled"?chrome:trim,handle);
    const mx=d1-.025, my=belt(mx)+.038,mz=s*(breadth(mx)+.057);
    line(body,trim,[[mx,my-.012,s*breadth(mx)*.855],[mx+.017,my+.026,mz]],.015);
    const shell=add(body,new THREE.SphereGeometry(1,10,6),["tofu","comet"].includes(p.family)?trim:paint,[mx,my+.035,mz]);
    shell.scale.set(.057,p.family==="moonlight"?.036:.046,p.family==="moonlight"?.073:.083);
    const face=add(body,new THREE.SphereGeometry(1,12,6),chrome,[mx-.045,my+.035,mz]);
    face.scale.set(.011,.032,.064);
    const innerA=arches[0].x+arches[0].r,innerB=arches[1].x-arches[1].r;
    const rock=steps(innerA,innerB,10);
    surface(body,trim,rock,[0,1],(x,v)=>side(x,p.lip+.012+v*.039,s,.008+v*.009),undefined,s<0);
    if(o.accent!=="stock"||p.family==="comet"){
      line(body,accent,rock.map(x=>side(x,p.lip+.044,s,.021)),.009);
    }
  }
  Object.assign(shape,{tail,nose,deck,breadth,section,side,canopy,windowPoint,glassStart,glassEnd,longitudinal,endWidth});
}

// Rounded tread, a recessed brake disc and a real spoke face replace the tiny
// traffic sprites even when no wheel upgrade is installed.
export function buildShowWheels(root,p,o,styles,road=false){
  const tire=color("#121520",{roughness:.91}), seam=color("#242830",{roughness:.88});
  const rim=color(styles.rim,{metalness:.64,roughness:.28});
  const dark=color("#202630",{metalness:.42}), drum=color("#68717b",{roughness:.44,metalness:.58});
  const cap=color(styles.accent,{metalness:.55,roughness:.25}), cream=color("#f8edcf");
  const caliper=color(o.brakes==="race"?"#ffc343":o.brakes==="sport"?"#f44734":"#3b4046");
  const camber=THREE.MathUtils.degToRad({stock:0,sport:2,track:4,show:9}[o.camber]);
  const stock=o.rim==="stock", style=stock?(p.family==="impaled"?"wire":p.family==="countash"?"disc":"oem"):o.rim;
  const n=road&&style==="wire"?12:{wire:18,mesh:12,five:5,star:10,disc:0,oem:p.spokes}[style];
  const face={stock:0,plus1:.044,plus2:.09,plus4:.151}[o.diameter], moving=[];
  for(const [x,r] of p.axles)for(const s of [-1,1]){
    const width=o.tires==="drag"?.246:o.tires==="track"?.224:o.tires==="drift"?.165:.192;
    const wide=o.kit==="wide"?.078:0, half=width/2;
    const wheel=new THREE.Group();wheel.name="wheel";root.add(wheel);
    wheel.position.set(x,r,s*(sample(p.stations,x)[1]-half+.013+wide));
    wheel.rotation.x=-s*camber; moving.push(wheel);
    function hub(m,radius,depth,z){
      const c=add(wheel,new THREE.CylinderGeometry(radius,radius,depth,road?12:28),m,[0,0,s*z]);
      c.rotation.x=Math.PI/2;return c;
    }
    const ring=(m,radius,depth,z)=>add(wheel,new THREE.TorusGeometry(radius,depth,road?4:6,road?12:32),m,[0,0,s*z]);
    const R=r*Math.min(.86,p.wheelFace+face);
    hub(tire,r-.008,width,0);ring(tire,r-.02,.02,half-.017);
    if(!road)for(const f of [-.29,0,.29])ring(seam,r-.006,.003,width*f);
    ring(seam,r-.041,.0035,half);
    if(o.tires==="white"||(o.tires==="stock"&&p.family==="impaled")){
      add(wheel,new THREE.RingGeometry(R+.008,Math.max(R+.013,r-.024),road?16:36),cream,[0,0,s*(half+.003)]);
    }
    hub(dark,R,.018,half-.003); hub(drum,R*.76,.009,half+.008);
    ring(rim,R,.013,half+.016);ring(dark,R*.868,.009,half+.011);
    const cx=R*.495;
    add(wheel,new THREE.BoxGeometry(R*.25,R*.55,.014),caliper,[cx,.023,s*(half+.019)]);
    if(!n){
      hub(rim,R*.898,.02,half+.016);
      for(const a of steps(0,Math.PI*2,5).slice(0,-1)){
        const hole=hub(dark,.034,.009,half+.03);hole.position.x=R*.548*Math.cos(a);hole.position.y=R*.548*Math.sin(a);
      }
    }
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n+Math.PI/2, delta=style==="wire"||style==="mesh"?(i%2?.36:-.36):style==="star"?(i%2?.23:-.23):.018;
      const spoke=add(wheel,new THREE.BoxGeometry(R*.823,Math.max(.009,R*(n>14?.057:n>9?.107:n>6?.189:.243)),.018),rim,[R*.523*Math.cos(a),R*.523*Math.sin(a),s*(half+.028)]);
      spoke.rotation.z=a+delta;
    }
    hub(rim,R*.268,.022,half+.032);hub(cap,R*.123,.013,half+.049);
    if(!road)for(const a of steps(0,Math.PI*2,5).slice(0,-1)){
      const nut=hub(dark,.005,.007,half+.046);nut.position.x=R*.197*Math.cos(a);nut.position.y=R*.197*Math.sin(a);
    }
    batch(wheel);
  }
  return moving;
}

function addMoonlightWing(shape) {
  const wing=new THREE.Group();
  wing.name="Moonlight GT wing";
  shape.body.add(wing);
  const x=-1.746, wide=.744;
  const deckY=shape.deck(x,.58)[1], y=deckY+.303;
  const foil=color("#252e31",{roughness:.38,metalness:.36});
  const alloy=color("#a1aaab",{roughness:.38,metalness:.62});
  const dark=color("#1c2326",{roughness:.55});
  const blade=add(wing,new THREE.BoxGeometry(.262,.039,wide*2),foil,[x-.027,y,0]);
  blade.rotation.z=-.11;
  add(wing,new THREE.BoxGeometry(.018,.018,wide*1.91),alloy,[x+.104,y+.002,0]);
  for(const s of [-1,1]){
    const z=s*.422;
    add(wing,new THREE.BoxGeometry(.172,.025,.084),dark,[x,deckY+.005,z]);
    trimLine(wing,alloy,[[x+.046,deckY+.013,z],[x-.064,y-.021,z]],.030);
    trimLine(wing,alloy,[[x-.050,deckY+.013,z],[x+.042,y-.018,z]],.017);
    polygon(wing,dark,[[-.169,-.058],[-.171,.044],[-.093,.073],[.123,.042],[.145,-.035],[.113,-.054]],
      (u,v)=>[x+u,y+v,s*(wide+.006)],undefined,s<0);
  }
}
function afterMarket(shape,p,o){
  const {body,deck,side,nose,tail,trim,paint,accent,breadth,glassEnd,glassStart}=shape;
  const sides=[-1,1];
  if(o.kit!=="stock"){
    const extra=o.kit==="wide"?.089:o.kit==="track"?.066:.032;
    const splitter=o.kit==="track"?.138:.083;
    for(const s of sides){
      const x=s===1?nose:tail;
      const width=breadth(x)+extra;
      const y=p.lip+.022;
      const tip=steps(-1,1,18).map(t=>[x+s*(splitter-p.radius*Math.abs(t)**3.5),y,width*t]);
      trimLine(body,accent,tip,.018);
      surface(body,trim,steps(-1,1,18),[-.235,splitter],(t,u)=>[x+s*(u-p.radius*Math.abs(t)**3.5),y,width*t],undefined,s<0);
      const a=p.axles[0][0]+p.axles[0][1]+.028,b=p.axles[1][0]-p.axles[1][1]-.028;
      surface(body,trim,steps(a,b,7),[0,1],(t,v)=>side(t,p.lip+v*.076,s,lerp(extra,.022,v)),undefined,s<0);
      trimLine(body,accent,steps(a,b,7).map(t=>side(t,p.lip+.006,s,extra)),.011);
      if(o.kit==="track"){
        add(body,new THREE.BoxGeometry(.26,.123,.018),trim,[nose-.14,y+.056,s*width]);
        for(const z of [.22,.34,.45])add(body,new THREE.BoxGeometry(.25,.108,.016),trim,[tail+.055,y+.01,s*z]);
      }
    }
  }
  const hx=lerp(glassEnd,nose,.495);
  if(o.hood==="vents"){
    for(const s of sides){
      const panel=(x,t,h)=>deck(x,s*t,h);
      surface(body,trim,steps(hx-.15,hx+.15,6),[.18,.39],(x,t)=>panel(x,t,.016),undefined,s>0);
      for(const x of steps(hx-.117,hx+.117,4))trimLine(body,accent,[panel(x,.192,.026),panel(x,.377,.026)],.009);
    }
  }
  if(o.hood==="scoop"){
    const high=deck(hx-.19,0)[1]+.103;
    surface(body,accent,[hx-.204,hx+.17],[-1,-.873,.873,1],(x,t)=>[
      x,Math.abs(t)===1?deck(x,t*.22)[1]+.003:high+(x-hx)*.052,t*.197,
    ],undefined,true);
    add(body,new THREE.BoxGeometry(.02,.074,.317),trim,[hx+.164,high-.039,0]);
  }
  if (p.family==="moonlight") {
    if (o.wing===MOONLIGHT_WING[0]) addMoonlightWing(shape);
    return;
  }
  const stock=o.wing==="stock",stockWing=["nine","skyline","countash"].includes(p.family);
  if(!stock||stockWing){
    const anch=lerp(tail,glassStart,.37);
    const root=deck(anch,.52)[1]-.011;
    const height=stock?(p.family==="countash"?.245:.225):o.wing==="duck"?.089:o.wing==="gt"?.306:.394;
    const half=breadth(anch)*(o.wing==="duck"?.899:1.016), finY=root+height;
    const foil=stock&&p.family!=="nine"?paint:o.wing==="duck"?accent:trim;
    for(const s of sides){
      const support=add(body,new THREE.BoxGeometry(stock?.116:.094,height+.019,.036),stock&&p.family==="skyline"?paint:trim,[anch,root+height*.5,s*half*.514]);
      support.rotation.z=-.16;
      if(o.wing!=="duck"&&p.family!=="countash")add(body,new THREE.BoxGeometry(.251,.107,.026),stock?foil:accent,[anch,finY,s*half]);
    }
    if(stock&&p.family==="countash"){
      // The wedge has a swept, two-piece delta wing instead of a straight board.
      for(const s of sides){
        const blade=add(body,new THREE.BoxGeometry(.241,.039,half*1.098),paint,[anch+.025,finY,s*half*.503]);
        blade.rotation.y=s*.288;blade.rotation.z=-.094;
      }
    }else{
      const blade=add(body,new THREE.BoxGeometry(o.wing==="duck"?.142:.245,.037,half*2.024),foil,[anch+.009,finY,0]);
      blade.rotation.z=-.084;
    }
    if(o.wing==="twin"){
      add(body,new THREE.BoxGeometry(.183,.026,half*1.969),accent,[anch+.018,finY+.107,0]);
      for(const s of sides)add(body,new THREE.BoxGeometry(.213,.114,.022),accent,[anch+.02,finY+.063,s*half*.978]);
    }
  }
}

// Include late-mounted neon and other accessories; dispose only the owning build.
export function disposeShowMeshes(group, ownedMaterials = []){
  const materials=new Set(ownedMaterials),geometries=new Set(),textures=new Set();
  group.traverse(m=>{
    if(!m.isMesh)return;
    geometries.add(m.geometry);
    for(const mat of Array.isArray(m.material)?m.material:[m.material])if(!mat?.userData?.shared)materials.add(mat);
  });
  for(const m of materials)if(m.map)textures.add(m.map);
  for(const t of textures)t.dispose();
  for(const g of geometries)g.dispose();
  for(const m of materials)m.dispose();
}

export function buildShowCar(id,setup,styles,drawGraphic,plate,{road=false}={}){
  const p=PROFILES[id];if(!p)throw Error("Unknown shop body: "+id);
  const o=setup.options;
  const group=new THREE.Group(),body=new THREE.Group();group.add(body);
  group.name=id;body.name="sprung body";
  const paint=road?color(styles.paint,{metalness:styles.finish?.metalness??.25,roughness:styles.finish?.roughness??.43}):new THREE.MeshPhysicalMaterial({color:styles.paint,side:THREE.DoubleSide,...styles.finish});
  const accent=color(styles.accent,{roughness:.35,metalness:.34});
  const chrome=color("#e0e5e3",{roughness:.28,metalness:.72,envMapIntensity:1.7});
  const trim=color("#161c24",{roughness:.55}),rubber=color("#0b0e15",{roughness:.9});
  const glass=road?color(styles.glass,{metalness:.19,roughness:.25}):new THREE.MeshPhysicalMaterial({color:styles.glass,side:THREE.DoubleSide,metalness:.19,roughness:.21,clearcoat:.85,clearcoatRoughness:.14,envMapIntensity:.8});
  const shape={body,paint,accent,chrome,trim,rubber,glass};
  const maps=makeSurfaces(p,o,styles,drawGraphic,setup.number,road);
  makeBody(shape,p,o,maps,road);
  const facet=(group,material,coords,map,_maxSpan,flip)=>polygon(group,material,coords,map,.188,flip);
  const lights=addSignature(shape,p,o,styles,plate,{add,ink,color,trimLine:road?roadLine:trimLine,surface,polygon:road?facet:polygon,steps,road});
  afterMarket(shape,p,o);
  const wheelMeshes=buildShowWheels(group,p,o,styles,road);
  batch(body);
  group.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  // A shop preview is rebuilt often; dispose only the owning build, never shared game assets.
  return {group,bodyGroup:body,wheels:wheelMeshes,lights,
    length:shape.nose-shape.tail,width:Math.max(...p.stations.map(s=>s[1]))*2,
    dispose:()=>disposeShowMeshes(group),
  };
}

const STOCK_SHOW_SETUP = Object.freeze({ options: Object.freeze({
  accent:"stock", brakes:"stock", camber:"stock", diameter:"stock", hood:"stock",
  kit:"stock", rim:"stock", tires:"stock", vinyl:"stock", wing:"stock",
}), number:"9" });

// The Cars Viewer renders the same coachwork as a factory build in the shop.
// The road model shares the shop silhouette and lamp shapes but doesn't
// build the canvas vinyl atlases, showroom wheels, or full tessellation.
export function buildMoonlightRoadBody(body, ctx, carWheels) {
  const p=PROFILES.moonlight;
  const styles={paint:ctx.color??p.paint,accent:p.accent,glass:"#243847",lens:"#fff1c8"};
  const options={...STOCK_SHOW_SETUP.options,wing:ctx.wing};
  const paint=ctx.finish && ctx.finish !== "stock"
    ? new THREE.MeshPhysicalMaterial({color:styles.paint,side:THREE.DoubleSide,...roadFinishSettings(ctx.finish,p.accent)})
    : color(styles.paint,{roughness:.52,metalness:.13});
  const accent=color(p.accent),chrome=color("#c6d0d3"),trim=color("#20272e");
  const rubber=color("#141923"),glass=color(styles.glass,{roughness:.27,metalness:.16});
  const shape={body,paint,accent,chrome,trim,rubber,glass};
  makeBody(shape,p,options,{side:paint,roof:paint,hood:paint,deck:paint},true);
    const facet=(group,material,coords,map,_maxSpan,flip)=>polygon(group,material,coords,map,.188,flip);
  ctx.lights=addSignature(shape,p,options,styles,null,{add,ink,color,trimLine:roadLine,surface,polygon:facet,steps});
  ctx.lights(false);
  afterMarket(shape,p,options);
  batch(body);
  body.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  carWheels(body,ctx.wheels,ctx.textures,{rearX:p.axles[0][0],frontX:p.axles[1][0],
    z:.709,r:p.axles[0][1],width:.194,rim:p.rim});
}

export function buildStockShowCar(id, { color = null, lights = true, decal = null, wing = "stock", coating = "stock" } = {}) {
  if (!Object.hasOwn(PROFILES, id)) return null;
  const p = PROFILES[id];
  const canvas = document.createElement("canvas"); canvas.width = 128; canvas.height = 48;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#eadab6"; ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = "#253338"; ctx.font = "bold 22px monospace"; ctx.textAlign = "center";
  ctx.fillText("VICE", 64, 32);
  const plate = new THREE.CanvasTexture(canvas); plate.colorSpace = THREE.SRGBColorSpace;
  const setup={...STOCK_SHOW_SETUP, options:{...STOCK_SHOW_SETUP.options,decal,wing:id===MOONLIGHT.id&&wing===MOONLIGHT_WING[0]?wing:"stock"}};
  const car = buildShowCar(id, setup, {
    paint:typeof color === "string" && color ? color : p.paint,
    accent:p.accent, rim:p.rim, glass:"#182b43", lens:"#fff1c8",
    finish:coating === "stock" ? {metalness:.25,roughness:.43,clearcoat:.48,clearcoatRoughness:.30} : roadFinishSettings(coating,p.accent),
  }, () => {}, plate);
  car.lights(lights);
  return car;
}
