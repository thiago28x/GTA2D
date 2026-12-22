// Clean but well-used gear for the upstairs fishing cottage. These fixtures
// use the same batched primitive interface as the living-room catalog.
const pine=0x9d7650, deep=0x4d635d, aqua=0x548a93, cream=0xe7d5ae, gray=0xaeb5a4;

export function buildJakeProp(type,b,{w,d,h}) {
  const B=(x,y,z,w,h,d,c,o)=>b.box(w,h,d,x,y,z,c,o);
  const C=(x,y,z,r,h,r0,c,o)=>b.cyl(r,r0,h,x,y,z,c,o);
  switch(type){
    case "tackleRack": {
      B(0,.26,-.09,w,.50,.12,pine);
      B(0,.13,.008,w,.076,d,deep);
      B(0,.51,.016,w,.051,d,0xbf9a69);
      B(0,h*.75,-.125,w,.08,.042,pine);
      for(let i=0;i<4;i++){
        const x=(-.34+i*.225)*w,l=h*(.62+(i%3)*.066), tilt=(i-1.5)*.021;
        B(x,.55+l*.44,-.082,.019,l*.86,.021,i%2===0?aqua:deep,{rotZ:tilt});
        B(x,.50,-.077,.038,.26,.034,0x82603b);
        C(x,.644,-.04,.047,.053,.05,gray,{rotX:Math.PI/2});
        for(let j=0;j<4;j++)B(x+tilt*(.45-j*.05),.78+j*.24,-.059,.033,.015,.027,gray);
      }
      B(.035,.21,.058,w*.49,.12,.125,0x587667);
      B(.035,.274,.061,w*.47,.016,.13,gray);
      B(.035,.216,.126,.085,.040,.018,cream);
      break;
    }
    case "boatingBoard": {
      const t=d/2;
      B(0,h/2,0,w,h,d,pine);
      B(0,h*.5,t,w*.91,h*.89,.025,0x9b875f);
      B(-w*.11,h*.52,t+.018,w*.51,h*.72,.015,cream,{rotZ:.042});
      // The tide trace and a little calendar grid.
      for(let j=0;j<4;j++)B(-w*.11,h*(.36+j*.106),t+.031,w*.43,.009,.011,0xb8ab8b);
      for(let i=0;i<8;i++){
        const xx=-w*.31+i*w*.054;
        B(xx,h*(.53+Math.sin(i*1.07)*.148),t+.038,w*.065,.023,.013,aqua,{rotZ:Math.cos(i*1.07)*.62});
      }
      B(-w*.13,h*.855,t+.048,.037,.025,.022,0xa54c39);
      for(const [x,y,a] of [[.28,.63,-.15],[.30,.26,.07]]){
        B(x*w,y*h,t+.021,w*.244,h*.275,.019,0xf9edcf,{rotZ:a});
        B(x*w,y*h+h*.024,t+.034,w*.186,h*.188,.014,0x749eaa,{rotZ:a});
        B(x*w,y*h+h*.008,t+.043,w*.109,h*.058,.012,0x5d7661,{rotZ:a});
        B(x*w,y*h+.08,t+.048,.022,.018,.019,0x915944);
      }
      break;
    }
    case "dockCrate": {
      B(0,h*.22,0,w,h*.44,d,0x775b3e);
      for(const side of [-1,1]){
        for(const y of [.06,.16])B(0,y,side*d*.47,w*.94,.047,.026,pine);
        B(side*w*.465,.163,0,.042,.27,d,deep);
      }
      B(-.033,h*.48,.014,w*.65,h*.14,d*.70,0xb97349,{rotY:.12});
      for(const side of [-1,1])B(side*w*.15,h*.58,.014,w*.19,h*.14,d*.63,0xcd814e,{rotY:.12});
      B(0,h*.611,.004,w*.56,.022,d*.12,deep,{rotY:.12});
      break;
    }
    case "boxFan": {
      B(0,h*.49,0,w*.97,h*.90,d*.85,aqua);
      B(0,h*.51,d*.47,w*.83,h*.76,.040,0x354b49);
      C(0,h*.50,d*.51,w*.315,.035,w*.315,0x658789,{rotX:q});
      for(let i=0;i<5;i++){
        const u=i*2*Math.PI/5;
        B(Math.cos(u)*w*.141,h*.50+Math.sin(u)*h*.142,d*.545,w*.29,h*.122,.019,gray,{rotZ:u+.19});
      }
      for(let i=0;i<8;i++)B((-3.5+i)*w*.106,h*.51,d*.58,.016,h*.74,.020,0x83a5a1);
      B(w*.30,h*.985,-.01,.045,.037,.039,cream);
      break;
    }
    default: return false;
  }
  return true;
}
const q=Math.PI/2;

// The house is a salt-weathered sheet-metal shell on timber framing, not a
// drywall room. Keep rib depth shallow so the cutaway and collision agree.
export function buildJakeLining(b,{length,y0,y1,face,inward,outer,seed,region}) {
  const height=y1-y0;
  const pitch=outer?.132:.205;
  const count=Math.max(1,Math.round(length/pitch)), step=length/count;
  const hashed=(i,j)=> {
    const n=Math.imul(i+1,1597334677)^Math.imul(j+1,3812015801)^seed;
    return ((n^(n>>>13))>>>0)/4294967295;
  };
  const normals=region==="galley"
    ? ["#829896","#8c9a92","#75908e","#9a9c8c"]
    : ["#527781","#668b8c","#60828a","#739391"];
  const patchStart=Math.floor(count*(region==="galley"?.62:.20));
  const patchSize=Math.max(2,Math.round(count*(region==="galley"?.27:.16)));
  for(let i=0;i<count;i++){
    const x=-length/2+(i+.5)*step;
    const patch=height>.95&&i>=patchStart&&i<patchStart+patchSize;
    const main=outer?normals[Math.floor(hashed(Math.floor(i/4),4)*normals.length)]
      : ["#88816a","#8e846a","#9a8e73","#857d67"][Math.floor(hashed(i,11)*4)];
    b.box(step+.006,height,.018,x,(y0+y1)/2,face,main,{sampleVertices:true});
    if(patch&&outer) {
      // A sheet replaced with salvaged zinc, not a heavy rust wash.
      const patchHeight=region==="galley"?height*.81:height*.51;
      const bottom=y1-patchHeight-.08;
      b.box(step+.006,patchHeight,.021,x,bottom+patchHeight/2,face+inward*.011,
        i%4===0?"#929a8c":"#85928b",{sampleVertices:true});
      b.box(step+.007,.024,.017,x,bottom,face+inward*.041,"#68726a");
      if(i===patchStart||i===patchStart+patchSize-1)
        b.box(.021,patchHeight,.017,x+(i===patchStart?-1:1)*step*.47,bottom+patchHeight/2,face+inward*.038,"#64736f");
    }
    const ridge=face+inward*(patch&&outer?.028:.016);
    if(outer){
      b.box(step*.20,height,.023,x-step*.31,(y0+y1)/2,ridge,"#355b65",{sampleVertices:true});
      b.box(step*.29,height,.022,x-step*.06,(y0+y1)/2,ridge+inward*.013,
        patch?"#a6aaa0":"#8fa9a4",{sampleVertices:true});
    }else {
      b.box(.014,height,.013,x-step*.49,(y0+y1)/2,ridge,"#6b6657");
    }
    // Small drips under a few fixings, bright screw heads over them.
    if(height>.95&&outer&&i%5===1){
      const drip=.054+hashed(i,8)*.144;
      b.box(.020,drip,.011,x,y1-.13-drip*.5,ridge+inward*.023,hashed(i,2)>.48?"#84664d":"#566b65");
      b.box(.021,.020,.012,x,y1-.123,ridge+inward*.027,"#4b524b");
    }
  }
  // Exposed rough-sawn sill tie and a few studs interrupt the sheet rhythm.
  b.box(length,.073,.044,0,y0+.039,face+inward*.025,"#6c5947",{sampleVertices:true});
  if(height>.95&&outer){
    const studs=Math.max(1,Math.round(length/1.28));
    for(let i=0;i<=studs;i++){
      const x=(i/studs-.5)*Math.max(.05,length-.13);
      b.box(.070,height,.048,x,(y0+y1)/2,face+inward*.040,"#78624e",{sampleVertices:true});
      b.box(.020,height-.03,.014,x+.021,(y0+y1)/2,face+inward*.069,"#9d8667");
    }
    b.box(length,.069,.075,0,y1-.053,face+inward*.035,"#6c5947",{sampleVertices:true});
  }
}
