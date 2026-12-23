import * as THREE from "three";

// Small real 3D lamp stacks, rather than the shared gameplay texture. The same
// optical surfaces also handle the shop's colour selector and Lights switch.
export function addSignature(shape,p,o,styles,plate,tools) {
  const {body,paint,trim,accent,rubber,glass,chrome,tail,nose,deck,side,section,breadth,glassStart,glassEnd}=shape;
  const {add,ink,color,trimLine,surface,polygon,steps,road=false}=tools;
  const sides=[-1,1], sockets=[], shutters=[];
  const lamp=(on,off,rear=false)=>{
    const m=ink(on);sockets.push({m,on,off,rear});return m;
  };
  const beam=lamp(styles.lens,"#7b90a3"), tailLight=lamp("#ff2a39","#8e192a",true), hot=lamp("#ff7666","#bc3742",true);
  const amber=ink("#ffa436"), reverse=road?ink("#929da6"):null, ruby=color("#ae1127",{metalness:.31,roughness:.32});
  const optic=color("#647b90",{metalness:.48,roughness:.23}), darkGlass=color("#151e28",{roughness:.2,metalness:.24});
  const black=ink("#080c13"),silver=ink("#b5c4cc");
  const box=(m,w,h,d,x,y,z,parent=body)=>add(parent,new THREE.BoxGeometry(w,h,d),m,[x,y,z]);
  const path=(m,pts,r=.008,loop=false)=>trimLine(body,m,pts,r,loop);
  const face=(dir,u,y,d=.009)=>{
    const x=dir>0?nose:tail;
    const px=p.family==="moonlight"?shape.longitudinal(x,u,y):x-dir*p.radius*Math.abs(u)**3.5;
    return [px+dir*d,y,u*shape.endWidth(x,y)];
  };
  // Horizontal spans are normalized to the actual width of the end cap.
  const panel=(dir,m,a,b,lo,hi,d=.009)=>surface(body,m,steps(a,b,Math.max(2,Math.ceil(Math.abs(a-b)*12))),[lo,hi],(u,y)=>face(dir,u,y,d),undefined,(b-a)*dir>0);
  const facet=(dir,m,pts,d=.012)=>polygon(body,m,pts,(u,y)=>face(dir,u,y,d),undefined,dir>0);
  const stripe=(dir,m,a,b,y,r=.009,d=.02)=>path(m,steps(a,b,16).map(u=>face(dir,u,y,d)),r);
  const sideLine=(s,m,pts,r=.008,d=.012)=>path(m,pts.map(([x,y])=>side(x,y,s,d)),r);
  const sidePanel=(s,m,pts,d=.012)=>polygon(body,m,pts,(x,y)=>side(x,y,s,d),undefined,s<0);
  const hoodLine=(s,m,pts,r=.007)=>path(m,pts.map(([x,u])=>deck(x,s*u,.009)),r);
  const deckStrip=(m,x,a,b,r=.009)=>path(m,steps(a,b,16).map(u=>deck(x,u,.012)),r);
  const louvres=(x0,x1,half,n)=>{
    surface(body,trim,steps(x0,x1,10),steps(-half,half,8),(x,t)=>deck(x,t,.018),undefined,true);
    for(const x of steps(x0+.024,x1-.024,n-1))path(rubber,steps(-half,half,10).map(u=>deck(x,u,.034)),.014);
  };
  // Local +X is the optical axis. Tip the whole bezel, lens and projector set
  // together so the lamps sit in the raked deck rather than facing the floor.
  function pod(pos,tilt=0,dir=1,parent=body){
    const g=new THREE.Group();g.position.set(...pos);g.rotation.order="YZX";
    g.rotation.y=dir>0?0:Math.PI;g.rotation.z=tilt;parent.add(g);
    const disc=(m,w,h,depth,dy=0,dz=0)=>{
      const disc=add(g,new THREE.CircleGeometry(1,road?12:26),m,[depth,dy,dz]);
      disc.scale.set(w,h,1);disc.rotation.y=Math.PI/2;return disc;
    };
    const ring=(m,w,h,depth,t=.008)=>{
      const r=add(g,new THREE.TorusGeometry(w,t,road?4:6,road?12:30),m,[depth,0,0]);
      r.rotation.y=Math.PI/2;r.scale.y=h/w;return r;
    };
    const mount=(m,w,h,deep)=>{
      const shell=add(g,new THREE.SphereGeometry(1,road?10:20,road?6:12),m,[-deep*.32,0,0]);
      shell.scale.set(deep,h,w);return shell;
    };
    return {g,ring,disc,mount};
  }
  function round(dir,u,y,r,m,d=.019){
    const a=pod(face(dir,u,y,d),0,dir);
    a.disc(trim,r*1.19,r*1.19,0);a.ring(chrome,r*1.056,r*1.056,.007,.007);
    a.disc(m,r,r,.01);a.ring(m===tailLight?hot:silver,r*.77,r*.77,.013,.004);
    return a;
  }
  function tube(u,y,r){
    const unit=pod(face(-1,u,y,.045),0,-1);
    unit.disc(black,r,r,0);unit.ring(chrome,r,r,.003,.009);
    unit.ring(trim,r*.77,r*.77,.005,.007);
    const pipe=add(body,new THREE.CylinderGeometry(r+.005,r+.005,.109,road?10:20,1,true),chrome,[tail+.003,y,u*breadth(tail)]);
    pipe.rotation.z=Math.PI/2;
  }
  function flip(s,x,z,w,h,count){
    const y=deck(x,z/breadth(x))[1]-.005;
    const g=new THREE.Group();g.position.set(x,y,s*z);body.add(g);
    const hatch=new THREE.Group();hatch.position.set(x,y,s*z);body.add(hatch);
    box(trim,.208,h,w,0,h/2,0,g);
    const cap=box(paint,.252,.021,w+.019,-.008,h-.004,0,g);cap.rotation.z=.086;
    box(rubber,.023,h*.845,w*.946,.109,h*.48,0,g);
    if(count===1){
      box(beam,.018,h*.624,w*.78,.126,h*.493,0,g);
      for(const off of [-.27,-.135,0,.135,.27])box(silver,.005,h*.61,.004,.138,h*.49,w*off,g);
    } else for(const i of [-1,1]){
      const a=pod([.132,h*.47,i*w*.218],0,1,g),r=Math.min(w*.182,h*.326);
      a.disc(beam,r,r,.006);a.ring(chrome,r,r,.011,.005);
    }
    const z0=z/breadth(x),dw=w/2/breadth(x);
    const frame=[[x-.115,z0-dw],[x+.123,z0-dw],[x+.123,z0+dw],[x-.115,z0+dw]];
    trimLine(hatch,trim,frame.map(([xx,zz])=>{const [a,b,c]=deck(xx,s*zz,.012);return[a-x,b-y,c-s*z];}),.006,true);
    g.userData.animatedVisibility=hatch.userData.animatedVisibility=true;
    shutters.push([g,hatch]);
  }
  const bumper=(dir,m,y,depth=.029)=>stripe(dir,m,-.975,.975,y,depth,.025);
  const rearDiffuser=()=>{
    panel(-1,trim,-.79,.79,p.lip+.005,p.lip+.096,.017);
    for(const u of [-.44,-.29,.29,.44])box(rubber,.16,.086,.018,tail+.027,p.lip+.042,u);
  };

  switch(p.family){
    case "nine":{
      // Raised, raked fender eyes: projector, four separate running-light points
      // and their black annular surround. A wide full-width blade over twin pipes.
      for(const s of sides){
        const x=1.493,u=.748*s;
        const [px,py,pz]=deck(x,u);
        const lens=pod([px+.005,py+.013,pz],.803);
        lens.mount(paint,.142,.179,.082);
        lens.disc(trim,.126,.153,.052);lens.ring(trim,.123,.153,.054,.01);
        lens.disc(darkGlass,.11,.137,.055);lens.ring(optic,.114,.138,.059,.0055);
        lens.disc(optic,.054,.062,.063);lens.disc(beam,.039,.047,.067);
        for(const sy of sides)for(const sz of sides){
          const bar=box(beam,.013,.019,.044,.069,sy*.07,sz*.061,lens.g);bar.rotation.x=sz*sy*.13;
        }
        hoodLine(s,trim,[[.785,.615],[1.045,.555],[1.358,.512],[1.574,.496]],.0045);
        surface(body,rubber,steps(1.294,1.376,5),[.071*s,.378*s],(k,t)=>deck(k,t,.009),undefined,s>0);
        facet(1,trim,[[s*.49,.14],[s*.576,.304],[s*.942,.334],[s*.968,.141]],.021);
        panel(1,rubber,s*.649,s*.893,.197,.284,.029);
        stripe(1,silver,s*.6,s*.88,.312,.006,.034);
        const rail=[[-.965,.549],[-.894,.57],[-.736,.574],[-.627,.569],[-.483,.56],[-.32,.554]];
        path(trim,rail.map(([a,y])=>face(-1,s*a,y,.014)),.036);
        path(tailLight,rail.map(([a,y])=>face(-1,s*a,y,.048)),.017);
        path(hot,rail.slice(1,5).map(([a,y])=>face(-1,s*a,y+.003,.057)),.005);
        stripe(-1,ruby,.773*s,.959*s,.322,.012,.026);
        tube(s*.103,.193,.052);
      }
      facet(1,rubber,[[-.515,.158],[-.427,.287],[.427,.287],[.515,.158]],.029);
      stripe(1,trim,-.525,.525,.16,.014,.037);
      bumper(1,trim,.126,.023);
      panel(-1,trim,-.364,.364,.52,.589,.026);
      stripe(-1,tailLight,-.35,.35,.554,.012,.048);
      rearDiffuser();louvres(-1.725,-1.504,.512,5);
      break;
    }
    case "rosa":{
      for(const s of sides){
        flip(s,1.432,.481,.299,.151,2);
        // The Testarossa's inlet grows toward the rear. Five horizontal blades
        // physically stand off the flank and terminate before the rear arch.
        const mouth=[[-.723,.298],[-.723,.612],[-.451,.587],[.393,.528],[.455,.421],[-.18,.343]];
        sidePanel(s,rubber,mouth,.019);
        for(let j=0;j<5;j++){
          const y=.321+j*.064;
          const finish=.199+.291*Math.sin(j*Math.PI/5);
          const span=steps(-.729,finish,10);
          surface(body,paint,span,[0,1],(x,q)=>side(x,THREE.MathUtils.lerp(y,.438+j*.024,(x+.729)/(finish+.729))+.018*q,s,.043-.009*q),undefined,s<0);
          sideLine(s,paint,span.map(x=>[x,THREE.MathUtils.lerp(y,.438+j*.024,(x+.729)/(finish+.729))+.009]),.009,.039);
        }
        sideLine(s,trim,[[.524,.422],[.639,.419]],.008);
        sideLine(s,ruby,[[-1.746,.464],[-1.565,.47]],.013);
        sideLine(s,amber,[[1.442,.385],[1.627,.374]],.013);
        hoodLine(s,trim,[[.817,.55],[1.363,.46],[1.623,.438]],.004);
        panel(1,trim,.517*s,.976*s,.188,.332,.024);
        panel(1,optic,.54*s,.932*s,.197,.26,.028);
        panel(1,amber,.54*s,.936*s,.281,.317,.029);
        stripe(1,silver,.554*s,.918*s,.235,.012,.035);
        panel(-1,ruby,s*.483,s*.98,.412,.574,.039);
        panel(-1,tailLight,s*.677,s*.951,.417,.569,.045);
        panel(-1,amber,s*.536,s*.653,.42,.556,.044);
        panel(-1,chrome,s*.451,s*.542,.421,.554,.043);
        tube(.578*s,.209,.037);tube(.687*s,.209,.037);
      }
      panel(1,rubber,-.511,.511,.163,.328,.018);
      for(const v of [.198,.244,.286])stripe(1,trim,-.51,.51,v,.006,.03);
      bumper(1,paint,.36,.02);bumper(1,trim,.136,.024);
      panel(-1,black,-.989,.989,.394,.591,.02);
      for(const y of steps(.397,.591,6))stripe(-1,trim,-.988,.988,y,.008,.061);
      bumper(-1,trim,.387,.013);
      louvres(-1.654,-1.139,.573,11);
      break;
    }
    case "skyline":{
      // The inner pair of tail rings is deliberately smaller than the outer pair.
      // Both sit inside a body-colour tail panel above the small reversing lights.
      panel(1,trim,-.426,.426,.449,.565,.017);
      for(const y of [.467,.505,.543])stripe(1,rubber,-.414,.414,y,.007,.027);
      panel(1,ruby,-.055,.055,.492,.537,.034);
      panel(1,trim,-.575,.575,.199,.388,.013);
      panel(1,optic,-.528,.528,.221,.351,.024);
      for(const y of steps(.224,.353,6))stripe(1,rubber,-.525,.525,y,.004,.035);
      for(const s of sides){
        panel(1,darkGlass,s*.453,s*.97,.432,.575,.017);
        stripe(1,chrome,.465*s,.969*s,.576,.007,.026);
        for(const u of [.583,.778]){
          const lamp=round(1,u*s,.506,.048,beam,.031);
          lamp.disc(beam,.021,.021,.015);
        }
        panel(1,amber,.895*s,.968*s,.456,.548,.035);
        panel(1,rubber,.629*s,.94*s,.203,.341,.015);
        stripe(1,trim,.656*s,.924*s,.269,.01,.03);
        hoodLine(s,trim,[[.817,.7],[1.217,.623],[1.66,.493],[1.779,.439]],.005);
        if(o.hood==="stock")surface(body,trim,steps(1.033,1.193,5),[s*.274,s*.427],(x,t)=>deck(x,t,.011),undefined,s>0);
        sideLine(s,amber,[[1.373,.541],[1.441,.539]],.012);
        sideLine(s,trim,[[.699,.266],[.627,.294],[.595,.427]],.012);
        sideLine(s,paint,[[-.775,.24],[-.658,.275],[.317,.268],[.763,.213]],.02,.029);
        for(const [u,r] of [[.724,.11],[.391,.081]]){
          const lamp=round(-1,u*s,.554,r,tailLight,.02);
          lamp.disc(ruby,r*.632,r*.632,.015);
          lamp.ring(hot,r*.582,r*.582,.018,.006);
          lamp.disc(u>.5?darkGlass:optic,r*.36,r*.36,.021);
        }
        panel(-1,trim,.337*s,.648*s,.321,.387,.013);
        panel(-1,reverse??chrome,.349*s,.464*s,.332,.376,.025);
        panel(-1,amber,.47*s,.633*s,.333,.376,.025);
        stripe(-1,ruby,.778*s,.933*s,.304,.013);
      }
      bumper(1,trim,.165,.022);bumper(-1,paint,.423,.016);
      rearDiffuser();tube(.694,.211,.063);
      break;
    }
    case "gulf":{
      // Ribbed grille with a red surround and fixed main and driving lamps.
      const red=ink("#df2436");
      panel(1,black,-.975,.975,.385,.623,.012);
      for(const y of [.43,.478,.526,.574])stripe(1,trim,-.94,.94,y,.012,.022);
      for(const y of [.398,.611])stripe(1,red,-.949,.949,y,.006,.029);
      const badge=pod(face(1,0,.505,.04));
      badge.disc(trim,.061,.061,0);
      badge.ring(optic,.054,.054,.006,.005);
      panel(-1,trim,-.98,.98,.397,.628,.014);
      for(const dir of sides){
        panel(dir,trim,-.995,.995,.218,.36,.029);
        for(const s of sides){
          const corner=(v,y)=>v?side(dir>0?nose:tail,y,s,.009):face(dir,s*.995,y,.029);
          surface(body,trim,[0,1],[.218,.36],corner);
          for(const y of [.218,.358]){
            path(trim,[face(dir,s*.975,y,.025),corner(1,y)],.019);
          }
        }
        bumper(dir,trim,.358,.026);
        bumper(dir,rubber,.218,.019);
      }
      panel(1,black,-.55,.55,.155,.218,.016);
      for(const s of sides){
        path(red,[.398,.611].map(y=>face(1,.949*s,y,.029)),.006);
        round(1,.776*s,.504,.088,beam,.047);
        round(1,.427*s,.504,.068,beam,.042);
        panel(1,black,.648*s,.933*s,.255,.337,.035);
        panel(1,amber,.666*s,.915*s,.265,.327,.04);
        panel(-1,ruby,.35*s,.961*s,.423,.605,.025);
        panel(-1,tailLight,.367*s,.941*s,.44,.509,.032);
        panel(-1,silver,.367*s,.529*s,.52,.591,.032);
        panel(-1,amber,.713*s,.941*s,.52,.591,.032);
        hoodLine(s,trim,steps(glassEnd+.025,nose-.035,12).map(x=>[x,.71]),.004);
        const [rear,front]=p.axles;
        const a=rear[0]+rear[1]+.065,b=front[0]-front[1]-.065;
        surface(body,trim,steps(a,b,16),[.346,.397],(x,y)=>side(x,y,s,.012));
        sideLine(s,optic,steps(a,b,16).map(x=>[x,.39]),.004,.016);
        sidePanel(s,amber,[[b-.075,.529],[b-.012,.529],[b-.012,.566],[b-.075,.566]]);
        for(const [start,end] of [[tail,rear[0]-rear[1]-.065],[front[0]+front[1]+.065,nose]]){
          surface(body,trim,steps(start,end,8),[.218,.36],(x,y)=>side(x,y,s,.009));
        }
      }
      tube(.618,.185,.039);
      break;
    }
    case "tofu":{
      panel(1,trim,-.988,.988,.342,.459,.016);
      panel(1,rubber,-.516,.516,.365,.434,.028);
      for(const y of [.379,.404,.428])stripe(1,optic,-.512,.512,y,.004,.036);
      panel(1,trim,-.978,.978,.147,.27,.016);
      panel(1,rubber,-.463,.463,.165,.252,.023);
      bumper(1,trim,.296,.034);bumper(1,paint,.326,.018);
      panel(-1,trim,-.995,.995,.413,.633,.017);
      panel(-1,darkGlass,-.382,.382,.434,.591,.026);
      for(const s of sides){
        flip(s,1.349,.481,.279,.149,1);
        hoodLine(s,trim,[[.712,.53],[1.272,.507],[1.562,.483]],.005);
        panel(1,amber,.716*s,.953*s,.363,.436,.029);
        panel(1,silver,.572*s,.706*s,.366,.435,.032);
        round(1,s*.595,.219,.049,amber,.036);
        panel(-1,ruby,.345*s,.953*s,.461,.607,.027);
        panel(-1,tailLight,.371*s,.762*s,.508,.589,.035);
        panel(-1,amber,.772*s,.946*s,.503,.592,.037);
        panel(-1,silver,.383*s,.507*s,.464,.499,.036);
        for(const u of [.545,.767,.928])panel(-1,trim,s*(u-.009),s*(u+.009),.501,.592,.043);
        stripe(-1,trim,.341*s,.966*s,.499,.006,.046);
        sideLine(s,amber,[[1.579,.398],[1.669,.396]],.016);
        sideLine(s,ruby,[[-1.665,.547],[-1.549,.557]],.023);
        sideLine(s,trim,[[-1.676,.413],[-1.297,.419],[-.724,.421],[.723,.412],[1.331,.413],[1.659,.411]],.009);
      }
      bumper(-1,trim,.303,.057);bumper(-1,chrome,.368,.009);
      bumper(-1,trim,.712,.027);panel(-1,trim,-.966,.966,.162,.291);
      tube(.618,.185,.039);
      break;
    }
    case "muscle":{
      // Chrome surrounds, inset grille, separate round sealed beams and parking lamps.
      panel(1,rubber,-.987,.987,.39,.607,.019);
      panel(-1,trim,-.987,.987,.443,.603,.016);
      for(const y of [.403,.439,.476,.513,.552,.589])stripe(1,trim,-.635,.635,y,.009,.028);
      for(const u of steps(-.559,.559,12))path(trim,[face(1,u,.399,.033),face(1,u,.602,.033)],.005);
      panel(1,chrome,-.071,.071,.479,.534,.047);
      panel(1,ruby,-.045,.045,.489,.523,.051);
      for(const s of sides){
        const a=round(1,.802*s,.501,.086,beam,.034);
        a.ring(chrome,.101,.101,.017,.009);
        a.disc(beam,.055,.055,.019);
        round(1,.678*s,.256,.042,amber,.028);
        hoodLine(s,trim,[[.582,.653],[1.18,.688],[1.654,.69],[1.886,.685]],.005);
        if(o.hood==="stock"){
          surface(body,trim,steps(.812,1.107,7),[s*.151,s*.327],(x,t)=>deck(x,t,.012),undefined,s>0);
          for(const x of steps(.82,1.073,5))deckStrip(chrome,x,s*.146,s*.334,.006);
        }
        sideLine(s,chrome,[[-.779,.276],[-.217,.261],[.339,.265],[.793,.282]],.009,.018);
        sideLine(s,amber,[[1.488,.385],[1.606,.383]],.014);
        sideLine(s,ruby,[[-1.78,.392],[-1.663,.393]],.014);
        panel(-1,chrome,.295*s,.939*s,.464,.589,.024);
        for(let i=0;i<3;i++){
          const u=.306+.21*i;
          panel(-1,ruby,u*s,(u+.194)*s,.47,.579,.031);
          panel(-1,i===0?optic:tailLight,(u+.012)*s,(u+.182)*s,.488,.56,.038);
          stripe(-1,i===0?silver:hot,(u+.013)*s,(u+.178)*s,.539,.005,.044);
        }
        tube(.566*s,.21,.042);
      }
      for(const y of [.39,.61])bumper(1,chrome,y,.014);
      bumper(1,chrome,.352,.028);bumper(1,rubber,.172,.021);
      panel(1,rubber,-.373,.373,.225,.294);
      bumper(-1,chrome,.407,.029);
      stripe(-1,chrome,-.954,.954,.612,.008,.029);
      break;
    }
    case "countash":{
      // A narrow smoked bridge opens into the two taller light housings.
      const housing=[[0,.041],[.29,.041],[.437,.085],[.68,.081],[.83,.075],[.974,.062]];
      const spans=[...housing.slice(1).reverse().map(([u,h])=>[-u,h]),...housing];
      surface(body,darkGlass,spans,[-1,1],([u,h],v)=>face(-1,u,.52+v*h,.012),()=>[0,0]);
      const core=lamp("#ff8539","#ec3440",true);
      const hex=[[-1,0],[-.55,1],[.55,1],[1,0],[.55,-1],[-.55,-1],[-1,0]];
      function rearRing(center){
        // Bevel both edges of the red lens around a brighter, hollow hexagon.
        const ring=(m,outer,inner)=>surface(body,m,hex,[outer,inner],
          ([u,v],[w,h,d])=>face(-1,center+u*w,.52+v*h,d),()=>[0,0]);
        const rim=[.1,.044,.015], shoulder=[.092,.039,.021];
        const lip=[.074,.028,.021], inside=[.065,.023,.015];
        ring(tailLight,rim,shoulder);
        ring(core,shoulder,lip);
        ring(tailLight,lip,inside);
      }
      // Wedge: black triangular ducts in the doors and a second inlet above
      // each shoulder. The upper box rises off the deck behind the side glass.
      for(const s of sides){
        flip(s,1.372,.516,.289,.132,2);
        hoodLine(s,trim,[[1.074,.539],[1.395,.464],[1.671,.405]],.005);
        panel(1,trim,s*.472,s*.979,.205,.316,.012);
        panel(1,optic,s*.5,s*.956,.218,.306,.02);
        panel(1,silver,s*.517,s*.764,.23,.294,.029);
        panel(1,amber,s*.781,s*.952,.229,.294,.031);
        panel(1,rubber,s*.573,s*.895,.131,.194,.035);
        sidePanel(s,trim,[[-.636,.624],[-.421,.587],[.08,.513],[-.38,.426],[-.665,.392]],.02);
        sidePanel(s,black,[[-.624,.608],[-.497,.572],[-.535,.436],[-.637,.413]],.033);
        sideLine(s,paint,[[-.681,.38],[-.48,.405],[-.107,.468],[.118,.516]],.016,.03);
        const boxX=-.868,z=s*.639;
        box(trim,.554,.127,.199,boxX,.738,z);
        const cover=box(paint,.571,.033,.236,boxX,.818,z);cover.rotation.z=.065;
        for(const u of [.557,.72])box(paint,.536,.155,.028,boxX,.752,s*u);
        for(const x of steps(-1.13,-.659,6))box(trim,.025,.095,.017,x,.759,s*.741);
        sideLine(s,amber,[[1.47,.349],[1.59,.34]],.013);
        sideLine(s,ruby,[[-1.64,.488],[-1.51,.502]],.017);
        for(const u of [.405,.63,.855])rearRing(s*u);
        if(road)panel(-1,reverse,s*.18,s*.28,.24,.278,.025);
        panel(-1,rubber,s*.333,s*.79,.192,.296,.019);
        tube(.474*s,.225,.038);tube(.607*s,.225,.038);
        sideLine(s,trim,[[-.669,.214],[-.618,.264],[.585,.217],[.74,.232]],.019,.028);
      }
      louvres(-1.589,-1.23,.523,8);
      bumper(1,trim,.119,.021);bumper(1,paint,.199,.016);
      stripe(1,trim,-.684,.684,.16,.021,.021);
      panel(-1,rubber,-.372,.372,.162,.256,.015);
      stripe(-1,trim,-.744,.744,.154,.023);
      break;
    }
    case "comet":{
      // 720-inspired eye sockets: a teardrop void below a curved light brow.
      for(const s of sides){
        const eye=(q,t,d=0)=>{
          const x=1.38+q*.409;
          const center=.854-.272*q;
          const spread=.035+.167*Math.sin(q*Math.PI)**.71;
          return deck(x,s*(center+t*spread),d);
        };
        const qs=steps(0,1,22);
        surface(body,black,qs,steps(-1,1,9),(q,t)=>eye(q,t,.016),undefined,s>0);
        path(trim,qs.map(q=>eye(q,.96,.021)),.013);
        path(beam,qs.slice(1,-2).map(q=>eye(q,-.823,.03)),.012);
        path(beam,qs.slice(11,-2).map(q=>eye(q,.826,.03)),.008);
        const lens=pod(eye(.622,.009,.03),.716);
        lens.mount(darkGlass,.06,.067,.036);
        lens.ring(optic,.06,.064,.024,.007);lens.disc(beam,.039,.044,.034);
        hoodLine(s,trim,[[.882,.633],[1.17,.569],[1.37,.456],[1.733,.275]],.0055);
        facet(1,black,[[.129*s,.17],[.491*s,.294],[.868*s,.323],[.98*s,.23],[.873*s,.148],[.371*s,.122]],.021);
        stripe(1,trim,s*.411,s*.918,.192,.011,.032);
        const inlet=[[-.75,.601],[-.594,.602],[-.235,.53],[.183,.409],[.563,.238],[-.025,.254],[-.435,.31],[-.721,.411]];
        sidePanel(s,trim,inlet,.023);
        sidePanel(s,black,[[-.717,.564],[-.594,.565],[-.243,.467],[-.517,.373],[-.674,.41]],.038);
        sideLine(s,paint,[[-.743,.567],[-.508,.522],[-.213,.46],[.081,.371],[.464,.235]],.026,.046);
        sideLine(s,trim,[[-.698,.251],[-.304,.239],[.056,.242],[.518,.209]],.024,.034);
        sideLine(s,ruby,[[-1.726,.555],[-1.613,.557]],.009);
        const arc=[[.29,.51],[.45,.523],[.669,.549],[.824,.548],[.96,.512]];
        path(black,arc.map(([u,y])=>face(-1,u*s,y,.016)),.034);
        path(tailLight,arc.map(([u,y])=>face(-1,u*s,y,.05)),.011);
        path(hot,arc.slice(1).map(([u,y])=>face(-1,u*s,y+.002,.058)),.003);
        facet(-1,black,[[s*.329,.365],[s*.336,.488],[s*.876,.512],[s*.884,.407],[s*.741,.37]],.017);
        tube(.243*s,.466,.062);
        facet(-1,rubber,[[s*.289,.13],[s*.35,.244],[s*.591,.282],[s*.889,.24],[s*.921,.153]],.022);
      }
      panel(-1,trim,-.362,.362,.392,.543,.015);
      stripe(-1,trim,-.296,.296,.557,.012,.023);
      bumper(1,trim,.123,.021);rearDiffuser();
      break;
    }
    case "chirp":{
      // A continuous horseshoe rim, not a circular decal. Each of the eight
      // projector blocks follows the rake and curvature of its own headlamp.
      const grill=[[-.212,.131],[-.263,.207],[-.275,.31],[-.238,.383],[-.145,.432],[0,.449],[.145,.432],[.238,.383],[.275,.31],[.263,.207],[.212,.131]];
      facet(1,black,grill,.027);
      path(chrome,grill.map(([u,y])=>face(1,u,y,.039)),.015,true);
      for(const u of steps(-.195,.195,7))path(trim,[face(1,u,.16,.034),face(1,u,.414-Math.abs(u)*.216,.034)],.004);
      const badge=pod(face(1,0,.368,.042));badge.disc(ruby,.037,.017,.005);
      for(const s of sides){
        facet(1,black,[[s*.309,.213],[s*.414,.302],[s*.956,.337],[s*.95,.216],[s*.433,.165]],.023);
        stripe(1,trim,.412*s,.928*s,.235,.009,.031);
        panel(1,darkGlass,.351*s,.957*s,.35,.456,.02);
        for(const u of [.437,.57,.704,.837]){
          const p0=face(1,u*s,.405,.041);
          const outer=box(beam,.025,.058,.064,...p0);
          outer.rotation.y=-s*u**2*.51;
          const core=box(darkGlass,.009,.031,.04,p0[0]+.017,p0[1],p0[2]+s*u**2*.009);
          core.rotation.y=outer.rotation.y;
        }
        hoodLine(s,trim,[[.746,.532],[1.116,.456],[1.454,.376],[1.726,.309]],.006);
        // Wrap the inlet around the rear of the side glass, descending into the sill.
        const upper=[.196,.043,-.131,-.34,-.525,-.708,-.838].map(x=>shape.windowPoint(x,1,s,.026));
        const lower=[[-.976,.738],[-1.002,.676],[-.93,.605],[-.844,.498],[-.755,.361],[-.657,.262],[-.53,.221],[-.19,.204],[.19,.189],[.641,.173]];
        sidePanel(s,accent,[[-.987,.68],[-.807,.711],[-.18,.624],[-.35,.533],[-.415,.38],[-.339,.25],[-.081,.198],[-.643,.25],[-.827,.496]],.022);
        sidePanel(s,black,[[-.816,.628],[-.555,.605],[-.334,.565],[-.575,.479],[-.617,.313],[-.733,.402]],.034);
        path(chrome,[...upper,...lower.map(([x,y])=>side(x,y,s,.049))],.0195);
        sideLine(s,chrome,[[.689,.222],[.572,.234],[.125,.235],[-.198,.245]],.009,.016);
        sideLine(s,ruby,[[-1.75,.503],[-1.614,.512]],.011);
        stripe(-1,ruby,s*.612,s*.884,.258,.01);
        panel(-1,rubber,s*.312,s*.871,.292,.456,.02);
        tube(s*.105,.18,.053);
      }
      bumper(1,trim,.127,.021);
      panel(-1,trim,-.974,.974,.371,.545,.015);
      stripe(-1,tailLight,-.985,.985,.503,.013,.031);
      stripe(-1,hot,-.842,.842,.506,.004,.04);
      rearDiffuser();louvres(-1.741,-1.544,.391,5);
      break;
    }
    case "moonlight":{
      // The lamps spread almost horizontally along the front shoulders.
      // All the optics follow the same shell; no raised pods or hood bulges.
      const intake=[[-.59,.178],[-.62,.212],[-.58,.295],[-.482,.311],
        [.482,.311],[.58,.295],[.62,.212],[.59,.178]];
      facet(1,trim,intake,.018);
      facet(1,rubber,[[-.517,.198],[-.553,.220],[-.516,.286],[.516,.286],[.553,.220],[.517,.198]],.026);
      for(const y of [.222,.246,.270])stripe(1,optic,-.478,.478,y,.004,.029);

      const bar=[[-.967,.510],[-.926,.549],[-.795,.578],[-.628,.590],[.628,.590],
        [.795,.578],[.926,.549],[.967,.510],[.801,.478],[-.801,.478]];
      facet(-1,trim,bar,.015);
      facet(-1,ruby,[[-.939,.512],[-.868,.552],[-.737,.574],[.737,.574],
        [.868,.552],[.939,.512],[.775,.492],[-.775,.492]],.022);
      panel(-1,tailLight,-.553,.553,.503,.562,.027);
      stripe(-1,hot,-.535,.535,.552,.004,.034);
      for(const s of sides){
        const lens=(m,xy,lift)=>polygon(body,m,xy.map(([x,u])=>[x,u*s]),(x,u)=>deck(x,u,lift),undefined,true);
        lens(trim,[[1.934,.412],[1.876,.428],[1.776,.568],[1.678,.77],[1.628,.923],
          [1.693,.975],[1.803,.914],[1.907,.747],[1.951,.518]],.009);
        lens(optic,[[1.926,.437],[1.858,.471],[1.762,.624],[1.673,.88],[1.7,.934],
          [1.809,.881],[1.892,.712],[1.939,.528]],.014);
        lens(beam,[[1.903,.483],[1.839,.532],[1.781,.624],[1.797,.719],
          [1.877,.64],[1.924,.528]],.019);
        lens(silver,[[1.807,.655],[1.752,.723],[1.704,.861],[1.735,.891],
          [1.804,.82],[1.846,.734]],.018);
        lens(amber,[[1.737,.818],[1.687,.856],[1.678,.898],[1.704,.931],[1.757,.899]],.020);
        facet(1,darkGlass,[[s*.682,.203],[s*.700,.274],[s*.837,.270],[s*.886,.239],[s*.846,.202]],.025);
        panel(1,optic,s*.754,s*.823,.225,.251,.030);
        sidePanel(s,ruby,[[-1.84,.517],[-1.738,.522],[-1.671,.548],[-1.763,.570],[-1.886,.562]],.011);
        facet(-1,tailLight,[[s*.572,.5],[s*.572,.568],[s*.752,.572],[s*.865,.548],[s*.92,.515],[s*.777,.498]],.034);
        facet(-1,hot,[[s*.645,.509],[s*.645,.552],[s*.719,.554],[s*.745,.514]],.04);
        panel(-1,silver,s*.551,s*.591,.509,.561,.038);
        sideLine(s,paint,[[-.773,.226],[-.336,.219],[.155,.219],[.699,.230]],.008,.012);
      }
      tube(.538,.188,.039);
      break;
    }
    case "endurance":{
      // Recessed twin lamps under each swept racing cover. The clear protective
      // lens has its own lip, independent of both the beam colour and body paint.
      for(const s of sides){
        const [x,y,z]=deck(1.485,.765*s);
        const lamp=pod([x,y+.006,z],1.008);
        lamp.mount(paint,.143,.183,.071);
        lamp.disc(darkGlass,.137,.179,.045);lamp.ring(chrome,.138,.179,.047,.006);
        for(const [dy,dz,r] of [[.027,-.039,.071],[-.044,.061,.047]]){
          lamp.disc(optic,r+.011,r+.012,.052,dy,dz*s);
          lamp.disc(beam,r-.009,r-.008,.055,dy,dz*s);
        }
        lamp.ring(optic,.128,.162,.058,.005);
        hoodLine(s,trim,[[.794,.646],[.936,.591],[1.334,.509],[1.559,.469],[1.637,.381]],.005);
        if(o.hood==="stock"){
          const vent=steps(.899,1.098,7);
          surface(body,trim,vent,[.304,.504],(x,t)=>deck(x,s*t,.011),undefined,s>0);
          for(const k of steps(.92,1.085,3))deckStrip(black,k,s*.308,s*.504,.007);
        }
        panel(1,trim,s*.645,s*.962,.137,.284,.028);
        round(1,s*.774,.21,.044,beam,.04);
        panel(1,amber,s*.86,s*.942,.185,.25,.046);
        sidePanel(s,rubber,[[-.697,.517],[-.403,.441],[-.281,.392],[-.547,.346],[-.684,.28]],.019);
        sideLine(s,paint,[[-.689,.54],[-.384,.446],[-.249,.39],[-.54,.328],[-.682,.252]],.012,.032);
        sideLine(s,trim,[[-.619,.218],[.219,.22],[.698,.239]],.01);
        sideLine(s,amber,[[1.502,.33],[1.578,.323]],.012);
        const unit=round(-1,s*.747,.476,.083,tailLight,.018);
        unit.disc(ruby,.056,.056,.017);unit.disc(amber,.032,.032,.021);
        panel(-1,trim,.584*s,.908*s,.221,.336,.012);
        for(const v of steps(.615,.869,6))panel(-1,optic,s*v,s*(v+.008),.229,.321,.024);
        tube(.111*s,.474,.053);
        for(const x of steps(-1.586,-1.316,5))deckStrip(trim,x,.314*s,.667*s,.015);
      }
      if(o.vinyl==="stock"){
        panel(1,accent,-.2,.2,.269,.337,.01);
        panel(-1,accent,-.20,.20,.534,.626,.01);
      }
      facet(1,black,[[-.49,.134],[-.592,.276],[.592,.276],[.49,.134]],.021);
      panel(-1,trim,-.392,.392,.391,.553,.016);
      stripe(-1,trim,-.937,.937,.148,.024,.02);bumper(1,trim,.111,.016);
      break;
    }
    case "impaled":{
      // Full-width brightwork and six sealed rear bulbs, set low beneath the
      // concave chrome eyebrow of the trunk. The whitewalls sit on wire wheels.
      const enamel=color("#6c152a",{metalness:.42,roughness:.22});
      panel(1,trim,-.989,.989,.374,.596,.02);
      for(const y of steps(.392,.581,7))stripe(1,chrome,-.536,.536,y,.007,.036);
      for(const y of [.375,.597])bumper(1,chrome,y,.013);
      bumper(1,chrome,.307,.049);bumper(1,trim,.268,.009);
      panel(-1,chrome,-.969,.969,.374,.614,.016);
      panel(-1,enamel,-.93,.93,.407,.578,.023);
      for(const s of sides){
        for(const u of [.632,.846]){
          const light=round(1,u*s,.486,.067,beam,.039);
          light.ring(chrome,.081,.081,.015,.009);
          light.disc(beam,.043,.043,.02);
        }
        panel(1,amber,.591*s,.805*s,.198,.253,.028);
        panel(1,chrome,.244*s,.286*s,.248,.417,.074);
        hoodLine(s,chrome,[[.673,.774],[1.193,.762],[1.657,.731],[2.012,.702]],.007);
        const xs=steps(-2.044,2.021,40);
        const sweep=xs.map(x=>[x,.528+.066*Math.max(0,-x-1)+.031*Math.max(0,x-.62)]);
        sideLine(s,chrome,sweep,.013,.018);
        sideLine(s,accent,sweep.map(([x,y])=>[x,y+.026]),.006,.013);
        sideLine(s,chrome,[[-.917,.259],[-.693,.212],[.591,.21],[.86,.243]],.011);
        sideLine(s,chrome,[[-2.049,.323],[-1.981,.326],[-1.877,.338]],.034);
        sideLine(s,chrome,[[1.875,.336],[1.949,.31],[2.04,.31]],.034);
        for(const u of [.356,.586,.81]){
          const light=round(-1,s*u,.491,.059,tailLight,.034);
          light.ring(chrome,.068,.068,.02,.008);
          light.disc(ruby,.035,.035,.022);
          light.disc(hot,.02,.02,.024);
        }
        panel(-1,reverse??chrome,s*.384,s*.435,.24,.391,.079);
        tube(.67*s,.19,.032);
      }
      panel(1,accent,-.081,.081,.459,.509,.051);
      bumper(-1,chrome,.334,.048);bumper(-1,chrome,.62,.012);
      stripe(-1,trim,-.946,.946,.285,.009,.045);
      stripe(-1,chrome,-.15,.15,.487,.008,.041);
      break;
    }
  }
  const plateMaterial=new THREE.MeshBasicMaterial({map:plate,color:plate?"#ffffff":"#d9d6b9",toneMapped:false});
  const plateX=tail-(p.family==="impaled"?.096:.047);
  const mount=add(body,new THREE.PlaneGeometry(.352,.139),plateMaterial,[plateX,p.plate,0]);
  mount.rotation.y=-Math.PI/2;
  box(trim,.021,.16,.375,plateX+.016,p.plate,0);
  return (enabled, braking=false,signals=null)=>{
    if(road&&signals){amber.color.set(signals.blink?"#ffe2a4":"#ffa436");reverse?.color.set(signals.reverse?"#fff7e0":"#929da6");}
    for(const {m,on,off,rear} of sockets)m.color.set(enabled || (rear && braking) ? on : off);
    for(const [raised,closed] of shutters){raised.visible=enabled;closed.visible=!enabled;}
  };
}
