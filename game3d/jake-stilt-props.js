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
