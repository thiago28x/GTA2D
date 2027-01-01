import * as THREE from "three";
import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { HIVE_OFFSET } from "../shared/honey-finds.js";
import { createPickupGlints } from "./pickup-glint.js";

export function createGroundFindModels({part,shell,box,dark,palette}) {
  const cylinder=new THREE.CylinderGeometry(1,1,1,12);
  const hex=new THREE.CylinderGeometry(1,1,1,6);
  const shard=new THREE.OctahedronGeometry(1);
  const ring=new THREE.TorusGeometry(1,.19,5,14);
  const materials={
    ceramic:new THREE.MeshLambertMaterial({color:"#e7dfc6"}),
    steel:new THREE.MeshLambertMaterial({color:"#9caeb6"}),
    edge:new THREE.MeshLambertMaterial({color:"#d8e1d8"}),
    bronze:new THREE.MeshLambertMaterial({color:"#8b5a26"}),
    honey:new THREE.MeshLambertMaterial({color:"#e6a231"}),
    ink:new THREE.MeshLambertMaterial({color:"#396b77"}),
    coral:new THREE.MeshLambertMaterial({color:"#e6ae72"}),
    hiveFiber:new THREE.MeshLambertMaterial({color:"#b69a68"}),
    bark:new THREE.MeshLambertMaterial({color:"#70462c"}),
    hiveBand:new THREE.MeshLambertMaterial({color:"#997944"}),
  };
  const c=materials;
  const glints = createPickupGlints();
  function create(id, source){
    const item=Object.hasOwn(COLLECTING_ITEMS,id) ? COLLECTING_ITEMS[id] : null;
    if (!item?.model || item.retired || item.previewOnly) return null;
    const model=item.model;
    const mesh=new THREE.Group();
    let branch, stem;
    const {main,legs:shade,accent,belly}=palette(id);
    const add=(geo,material,pos,scale)=>part(mesh,geo,material,pos,scale);
    const disc=(mat,y,r,h)=>add(cylinder,mat,[0,y,0],[r,h,r]);
    const bar=(mat,x,y,z,sx,sy,sz)=>add(box,mat,[x,y,z],[sx,sy,sz]);
    if (source?.sourceKind === "treeHive") {
      mesh.name = "Hanging wild beehive";
      // The dark opening and stacked papery bands read even at game scale.
      add(shell,c.hiveFiber,[0,.31,0],[.255,.31,.22]);
      for (const [y,r] of [[.11,.19],[.20,.241],[.30,.26],[.40,.247],[.50,.205]]) {
        add(cylinder,c.hiveBand,[0,y,0],[r,.048,r*.87]);
        add(cylinder,c.hiveFiber,[0,y+.033,0],[r*.985,.026,r*.85]);
      }
      // Local -Z points toward the trunk. Overlap its axis and the neck
      // so neither tree yaw nor sparse crowns can leave the hive suspended.
      const rise=.19;
      branch=bar(c.bark,0,.77-rise/2,-HIVE_OFFSET/2,.112,.115,Math.hypot(HIVE_OFFSET,rise)+.16);
      branch.name = "Hive support";
      branch.rotation.x=-Math.atan2(rise,HIVE_OFFSET);
      stem=bar(c.hiveBand,0,.665,0,.075,.27,.073);
      stem.rotation.z=.10;
      add(shell,dark,[0,.174,.197],[.058,.045,.032]);
    } else if (source?.sourceKind === "apiary") {
      // A placed box already has its full permanent model in the world.
      // The harvest view supplies only its ready glint.
      mesh.name = "Beehive harvest";
    } else if(model==="sparkPlug"){
      const rod=(geo,mat,x,r,len)=>{const p=add(geo,mat,[x,.075,0],[r,len,r]);p.rotation.z=Math.PI/2;return p;};
      rod(cylinder,c.ceramic,-.07,.061,.24);
      for(let i=0;i<4;i++)rod(cylinder,c.ceramic,-.15+i*.045,.079,.022);
      rod(hex,c.steel,.095,.096,.09);
      rod(cylinder,c.steel,.20,.053,.15);
      for(let i=0;i<4;i++)rod(cylinder,c.edge,.15+i*.027,.063,.012);
      rod(cylinder,c.steel,-.22,.031,.05);
      bar(c.steel,.294,.085,0,.048,.09,.045);
    }else if(model==="hubcap"){
      disc(shade,.027,.23,.045);disc(c.steel,.05,.207,.024);disc(c.edge,.066,.176,.016);
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        const p=bar(dark,Math.sin(a)*.115,.082,Math.cos(a)*.115,.061,.009,.102);
        p.rotation.y=a;
      }
      disc(c.steel,.09,.065,.036);disc(c.edge,.114,.032,.012);
    }else if(model==="chromeTrim"){
      bar(shade,0,.025,0,.51,.048,.075);
      bar(c.edge,0,.055,0,.50,.025,.048);
      bar(c.steel,0,.070,0,.45,.01,.028);
      for(const side of [-1,1])bar(dark,side*.20,.026,.057,.052,.044,.045);
    }else if(model==="seaGlass"){
      const p=add(shard,main,[0,.071,0],[.21,.1,.14]);p.rotation.y=.38;p.rotation.z=.18;
      add(shard,accent,[.10,.032,.08],[.10,.046,.073]);
    }else if(model==="conch"){
      // Piled tapered whorls and a contrasting flared shell mouth.
      for(let i=0;i<4;i++){
        const size=1-i*.19;
        const p=add(shell,i%2?accent:main,[.115-i*.086,.085*size,-.018+i*.026],[.12*size,.09*size,.10*size]);
        p.rotation.y=.35+i*.2;
      }
      const lip=add(shell,belly,[.13,.058,.105],[.125,.054,.09]);lip.rotation.y=.55;
      add(shell,shade,[.14,.087,.12],[.074,.025,.05]);
      for(let i=0;i<3;i++)add(shell,main,[.075-i*.077,.13-i*.018,-.055+i*.015],[.022,.038,.024]);
    }else if(model==="scallop" || model==="cockle"){
      // A scallop has a broad fan and a tiny hinge; cockles have a thick,
      // round profile with short raised ribs across their dome.
      const scallop=model==="scallop";
      const ribCount=scallop?9:7;
      add(shell,shade,[0,.035,scallop?.04:0],[scallop?.19:.19,.04,scallop?.155:.165]);
      for(let i=0;i<ribCount;i++){
        const a=(i-(ribCount-1)/2)*Math.PI/(ribCount+1), r=scallop?.094:.062;
        const x=Math.sin(a)*r,z=Math.cos(a)*r;
        const rib=add(shell,i%2===0?main:accent,[x,.055,z-.025],[scallop?.055:.05,scallop?.034:.075,scallop?.145:.142]);
        rib.rotation.y=a;
      }
      bar(scallop?accent:shade,0,.047,-.108,.09,.045,.052);
      if(item.variant==="prickly")for(let i=-2;i<=2;i++)add(shard,accent,[i*.055,.112,.055],[.016,.028,.021]);
    }else if(model==="olive" || model==="cowrie"){
      const olive=model==="olive";
      add(shell,main,[0,.076,0],[olive?.108:.128,.078,olive?.202:.153]);
      const seam=bar(shade,0,.122,.008,.017,.014,olive?.30:.21);
      seam.rotation.y=.22;
      if(olive){
        for(let i=0;i<4;i++){
          const band=bar(accent,0,.111,-.09+i*.06,.155,.013,.023);
          band.rotation.y=(i%2?.27:-.27);
        }
        add(shell,accent,[0,.07,-.168],[.074,.072,.082]);
      }else{
        for(const side of [-1,1])for(let i=0;i<5;i++)bar(belly,side*.046,.124,-.081+i*.04,.031,.012,.012);
        add(shell,accent,[.07,.121,-.066],[.025,.015,.025]);
      }
    }else if(model==="whelk" || model==="queenConch"){
      // Long tapered spindle, flared aperture and raised whorl tips.
      const queen=model==="queenConch";
      for(let i=0;i<5;i++){
        const r=.13*(1-i*.15);
        const p=add(shell,i%2?accent:main,[.10-i*.079,.065+i*.006,-.025],[r,r*.67,r*.86]);
        p.rotation.y=i*.65;
        for(let j=0;j<3;j++)add(shard,main,[.10-i*.079,.122-i*.012,-.07+j*.048],[.018,.027,.014]);
      }
      add(shell,queen?accent:belly,[.105,.039,.105],[queen?.205:.12,.043,queen?.17:.095]);
      add(shell,shade,[.126,.068,.12],[queen?.108:.075,.022,.052]);
      add(shard,accent,[-.225,.045,-.025],[.075,.044,.036]);
    }else if(model==="sandDollar"){
      disc(shade,.019,.162,.037);disc(main,.04,.152,.023);
      for(let i=0;i<5;i++){
        const a=i*Math.PI*2/5;
        const petal=add(shell,accent,[Math.sin(a)*.055,.057,Math.cos(a)*.055],[.018,.012,.046]);petal.rotation.y=a;
      }
      disc(belly,.058,.018,.01);
    }else if(model==="nautilus"){
      // The broad round spiral and alternating chamber stripes are a very
      // different silhouette from the pointed whelk and conch.
      add(shell,main,[0,.088,0],[.186,.088,.174]);
      for(let i=0;i<9;i++){
        const a=i*.66,r=.022+i*.014;
        const p=add(shell,i%2?shade:belly,[Math.cos(a)*r,.16-i*.005,Math.sin(a)*r],[.032+i*.003,.019,.047+i*.005]);
        p.rotation.y=-a;
      }
      add(shell,belly,[.133,.047,.069],[.105,.035,.092]);
      add(shell,shade,[.156,.083,.086],[.069,.014,.054]);
    }else if(model==="pearl"){
      add(shell,c.ceramic,[0,.038,0],[.18,.044,.15]);
      const upper=add(shell,c.ceramic,[0,.075,-.105],[.18,.05,.13]);upper.rotation.x=-.45;
      add(shell,shade,[0,.05,.04],[.13,.028,.09]);
      add(shell,main,[0,.108,.04],[.068,.068,.068]);
      add(shell,c.edge,[-.028,.157,.045],[.019,.014,.019]);
    }else if(model==="postcard"){
      bar(c.ceramic,0,.012,0,.40,.023,.27);
      bar(c.ink,-.065,.027,0,.235,.009,.208);
      bar(c.coral,-.065,.033,.054,.213,.009,.067);
      add(cylinder,c.coral,[-.112,.036,-.05],[.043,.01,.043]);
      bar(c.coral,.151,.034,-.083,.06,.012,.062);
      for(let i=0;i<3;i++)bar(shade,.123,.027,.012+i*.04,.087,.006,.009);
    }else if(model==="record"){
      bar(shade,.02,.014,-.018,.34,.025,.34);
      disc(dark,.044,.167,.016);disc(c.steel,.053,.128,.003);disc(dark,.056,.125,.008);
      disc(c.coral,.063,.058,.007);disc(shade,.069,.012,.006);
    }else if(model==="doubloon"){
      disc(shade,.019,.14,.033);disc(main,.041,.128,.021);disc(accent,.055,.105,.011);
      bar(c.bronze,0,.065,0,.025,.009,.117);bar(c.bronze,0,.065,0,.087,.009,.026);
      for(let i=0;i<8;i++){const a=i*Math.PI/4;add(cylinder,c.bronze,[.106*Math.cos(a),.064,.106*Math.sin(a)],[.009,.006,.009]);}
    }else if(model==="medallion"){
      disc(shade,.022,.13,.04);disc(main,.052,.113,.023);
      const loop=add(ring,main,[0,.029,-.144],[.037,.037,.037]);loop.rotation.x=-Math.PI/2;
      bar(accent,0,.071,0,.025,.012,.14);bar(accent,0,.071,.03,.09,.012,.024);
    }else if(model==="ingot"){
      bar(shade,0,.04,0,.30,.08,.145);
      bar(main,0,.087,0,.278,.025,.129);
      bar(accent,0,.103,0,.227,.011,.096);
      for(let i=0;i<3;i++)bar(shade,-.075+i*.075,.112,0,.041,.006,.013);
    }else if(model==="compass"){
      disc(shade,.033,.14,.062);disc(main,.075,.128,.022);
      disc(c.ceramic,.09,.102,.012);
      const needle=bar(c.ink,0,.104,0,.022,.013,.159);needle.rotation.y=.54;
      bar(accent,0,.106,0,.108,.012,.014).rotation.y=.54;
      disc(c.bronze,.115,.02,.012);
    }else if(model==="ring"||model==="gemRing"||model==="bracelet"||model==="pendant"||model==="bearing"){
      const r=model==="bracelet"?.162:model==="bearing"?.125:.095;
      const material=model==="bearing"?c.steel:main;
      const body=add(ring,material,[0,.051,0],[r,r,model==="bearing"?.20:r]);body.rotation.x=-Math.PI/2;
      if(model==="gemRing")add(shard,accent,[0,.104,-r],[.048,.053,.047]);
      if(model==="pendant")add(shell,belly,[0,.075,-.115],[.058,.058,.058]);
      if(model==="bracelet")for(let i=0;i<8;i++){const a=i*Math.PI/4;add(shell,accent,[r*Math.cos(a),.078,r*Math.sin(a)],[.028,.018,.028]);}
      if(model==="bearing")for(let i=0;i<8;i++){const a=i*Math.PI/4;add(shell,c.edge,[.102*Math.cos(a),.09,.102*Math.sin(a)],[.023,.022,.023]);}
    }else if(model==="watch"){
      bar(shade,0,.029,0,.081,.035,.38);disc(main,.063,.115,.047);
      disc(c.ceramic,.096,.088,.011);
      bar(dark,0,.107,-.023,.015,.008,.058).rotation.y=.39;
      bar(dark,.028,.109,0,.047,.009,.012);
      for(const side of [-1,1])for(let i=0;i<3;i++)bar(accent,0,.05,side*(.12+i*.027),.071,.008,.013);
    }else if(model==="brakePad"){
      bar(shade,0,.038,0,.32,.061,.155);bar(main,0,.079,0,.265,.024,.138);
      for(const side of [-1,1])bar(c.steel,side*.159,.035,0,.054,.044,.069);
      bar(c.edge,0,.096,0,.012,.006,.127);
    }else if(model==="oilFilter"){
      disc(shade,.051,.115,.099);disc(main,.117,.11,.075);disc(c.steel,.157,.105,.022);
      disc(dark,.172,.043,.009);for(let j=0;j<6;j++){const a=j*Math.PI/3;add(cylinder,c.steel,[.074*Math.cos(a),.172,.074*Math.sin(a)],[.013,.012,.013]);}
    }else if(model==="alternator"){
      const body=add(cylinder,c.steel,[0,.12,0],[.13,.27,.13]);body.rotation.z=Math.PI/2;
      const wheel=add(cylinder,shade,[.17,.12,0],[.088,.065,.088]);wheel.rotation.z=Math.PI/2;
      for(let i=0;i<6;i++){const a=i*Math.PI/3;bar(dark,0,.12+.123*Math.sin(a),.123*Math.cos(a),.155,.025,.037).rotation.x=a;}
      bar(main,-.02,.03,0,.21,.046,.21);
    }else if(model==="catalyticConverter"){
      // Recognizable oval metal canister with a pipe extending at either end.
      // All variants share the same small static stockroom prop geometry.
      const pipe=(mat,x,r,length)=>{const p=add(cylinder,mat,[x,.107,0],[r,length,r]);p.rotation.z=Math.PI/2;return p;};
      pipe(c.steel,-.31,.045,.20);pipe(c.steel,.31,.045,.20);
      const casing=add(cylinder,main,[0,.107,0],[.104,.37,.128]);casing.rotation.z=Math.PI/2;
      for(const side of [-1,1]){
        const taper=add(shell,shade,[side*.176,.107,0],[.087,.094,.109]);taper.rotation.y=.12*side;
        pipe(c.edge,side*.09,.11,.021);
        pipe(c.steel,side*.373,.055,.03);
      }
      bar(accent,0,.208,0,.19,.012,.067);
    }else if(model==="flamingo"){
      const rod=(mat,a,b,r)=>{
        const v=new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
        const pos=a.map((n,i)=>(n+b[i])/2);
        const p=add(cylinder,mat,pos,[r,v.length(),r]);
        p.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());
      };
      // A small metallic yard ornament (~65cm), not a life-sized hovering bird.
      rod(c.bronze,[-.035,.01,0],[-.035,.29,0],.014);
      rod(c.bronze,[.055,.29,0],[.10,.145,.015],.012);
      rod(c.bronze,[.10,.145,.015],[.015,.16,.015],.012);
      add(shell,main,[-.045,.32,0],[.16,.092,.076]);
      add(shell,shade,[-.12,.36,.015],[.10,.065,.053]);
      rod(main,[.07,.335,0],[.17,.43,0],.034);
      rod(main,[.17,.43,0],[.125,.54,0],.028);
      rod(main,[.125,.54,0],[.20,.59,0],.024);
      add(shell,main,[.22,.59,0],[.067,.054,.048]);
      bar(dark,.285,.568,0,.075,.032,.034).rotation.z=-.34;
      add(shell,dark,[.242,.607,.039],[.009,.009,.009]);
      add(shell,dark,[.242,.607,-.039],[.009,.009,.009]);
    }else if(model==="foldedDress"){
      bar(shade,0,.047,0,.32,.09,.39);bar(main,0,.091,.045,.31,.035,.28);
      for(let i=0;i<4;i++)bar(accent,-.11+i*.073,.113,.08,.033,.015,.25);
      bar(main,0,.115,-.10,.23,.042,.12);bar(c.ceramic,.11,.141,-.09,.07,.011,.06);
    }else return null;
    // Compute terrain alignment before adding the cosmetic glint.
    const bounds = source?.sourceKind ? null : new THREE.Box3().setFromObject(mesh,true);
    const groundOffset = bounds ? .008 - bounds.min.y : 0;
    const sparkle = glints.attach(mesh, bounds ? bounds.max.y+.06 : source.sourceKind==="treeHive" ? .28 : .13);
    if (source?.sourceKind === "treeHive") sparkle.position.z = .24;
    let placed=false;
    const rig = {mesh,animate(pose,time,ground,distance,available){
      if (!placed) {
        mesh.position.set(pose.x, source?.y ?? (ground(pose.x,pose.z)+groundOffset), pose.z);
        mesh.rotation.y=pose.heading;
        placed=true;
      }
      glints.update(sparkle,pose.x,pose.z,time,distance,available);
    }};
    if (branch) {
      rig.detach = () => { branch.visible=stem.visible=false; };
      rig.land = () => {
        // Break open on impact, leaving the actual collectible on the ground.
        mesh.clear();
        mesh.name = "Fallen honeycomb";
        for (const [x,z] of [[-.12,.06],[.12,.06],[0,-.145]]) {
          add(hex,c.honey,[x,.071,z],[.14,.14,.14]);
          add(hex,c.bronze,[x,.142,z],[.088,.009,.088]);
        }
        sparkle.position.set(0,.23,0);
        mesh.add(sparkle);
      };
    }
    return rig;
  }
  return {create,dispose(){cylinder.dispose();hex.dispose();shard.dispose();ring.dispose();glints.dispose();for(const m of Object.values(materials))m.dispose();}};
}