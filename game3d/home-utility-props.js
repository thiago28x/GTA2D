// Reusable low-poly home fixtures. Local +Z is the furniture's front and Y=0
// is the mounting surface. Plans own placement, rotation and collision.
const enamel = "#e1ddcb", shadow = "#292d30", silver = "#a7adb0",
  steel = "#637178", bronze = "#8b684e", rubber = "#353636";

const split = (n, callback) => { for (let i = 0; i < n; i++) callback(i); };

function kitchenRun(b, {w,d,h,color,palette}) {
  const {box:q,cyl:c} = b;
  const body=color ?? palette.accent, rail=palette.trim, top="#ded7be";
  const t=h * .62, front=d*.5;
  const drawers=Math.max(2,Math.round(w/.58)), unit=w/drawers;
  q(w*.995,t*.87,d*.94,0,t*.44,-.02*d,body);
  q(w*.96,t*.10,d*.87,0,t*.055,-.04*d,shadow);
  q(w,t*.085,d,0,t*.93,0,top);
  q(w,t*.24,d*.13,0,t*1.06,-d*.43,rail);
  split(drawers,i=>{
    const x=unit*(i+.5)-w*.5;
    q(unit*.93,t*.77,d*.04,x,t*.47,front*.96,body);
    q(unit*.77,t*.54,d*.05,x,t*.42,front*.991,rail);
    q(unit*.69,t*.47,d*.055,x,t*.42,front*.993,body);
    q(unit*.33,.027,.037,x,t*.76,front*.99,bronze);
  });
  // Left prep spot, stainless sink, four black stovetop burners at right.
  const sinkX=-w*.11, hobX=w*.31, basinW=Math.min(.55,w*.26);
  q(basinW,.015,d*.60,sinkX,t*.975,0,silver);
  q(basinW*.82,.015,d*.46,sinkX,t*.985,.018,steel);
  q(.024,t*.16,.028,sinkX,t*1.052,-d*.29,steel);
  q(.026,.029,d*.20,sinkX,t*1.12,-d*.20,silver);
  q(Math.min(w*.28,.57),.028,d*.64,hobX,t*.981,.035,shadow);
  for(const i of [-1,1]) for(const j of [-1,1]) {
    c(d*.095,d*.095,.013,hobX+i*Math.min(w*.057,.128),t*1.006,.035+j*d*.145,steel);
    c(d*.063,d*.063,.016,hobX+i*Math.min(w*.057,.128),t*1.02,.035+j*d*.145,shadow);
  }
  q(Math.min(w*.145,.31),.025,d*.38,-w*.36,t*.997,.045,palette.wood,{rotY:-.08});
  q(.066,.08,.067,-w*.38,t*1.036,-d*.072,"#b97855");
  q(.045,.10,.047,-w*.42,t*1.05,-d*.2,"#7b8873");
  // Two shallow high cabinets float over counter at back; amber undercabinet tasklight.
  const upper=h*.24;
  if (h>1.18) {
    split(drawers,i=>{
      const x=unit*(i+.5)-w*.5;
      q(unit*.97,upper,d*.42,x,h-upper*.52,-d*.25,body);
      q(unit*.77,upper*.76,d*.04,x,h-upper*.54,-d*.025,rail);
      q(unit*.67,upper*.62,d*.043,x,h-upper*.54,-d*.024,body);
      q(unit*.28,.023,.029,x,h-upper*.79,.004,bronze);
    });
    q(w*.46,.022,.06,-w*.20,h-upper-.016,-d*.21,"#ffd398",{glow:.65});
  }
}

function fridge(b, {w,d,h,color,palette}) {
  const {box:q}=b, body=color ?? enamel;
  q(w*.982,h*.96,d*.96,0,h*.5,-d*.02,body);
  q(w*.95,h*.028,d*.85,0,h*.014,-d*.04,shadow);
  q(w*.95,h*.665,d*.072,0,h*.367,d*.462,body);
  q(w*.95,h*.258,d*.072,0,h*.834,d*.462,body);
  q(w*.92,.018,d*.015,0,h*.707,d*.495,steel);
  q(w*.048,h*.21,d*.022,-w*.35,h*.515,d*.5,steel);
  q(w*.048,h*.115,d*.022,-w*.35,h*.836,d*.5,steel);
  q(w*.22,h*.117,.014,w*.17,h*.533,d*.505,"#e9d499",{rotZ:.10});
  q(w*.098,h*.085,.017,w*.27,h*.405,d*.51,palette.accent,{rotZ:-.10});
  q(.031,.028,.023,w*.18,h*.588,d*.515,"#bc624b");
  q(.026,.025,.019,w*.266,h*.448,d*.521,"#7da8a6");
}

function vanity(b,{w,d,h:height,color,palette}) {
  const h=height*.66;
  const {box:q,cyl:c}=b, body=color ?? palette.wood;
  q(w*.94,h*.89,d*.91,0,h*.454,-d*.02,body);
  q(w,h*.083,d,0,h*.947,0,enamel);
  q(w*.97,h*.06,d*.13,0,h*.98,-d*.445,steel);
  for(const s of [-1,1]){
    q(w*.444,h*.62,.018,s*w*.232,h*.429,d*.45,palette.trim);
    q(w*.373,h*.53,.019,s*w*.232,h*.429,d*.47,body);
    q(w*.042,h*.10,.023,s*w*.095,h*.50,d*.49,bronze);
  }
  c(w*.211,w*.205,.019,0,h*.996,.024,silver);
  c(w*.159,w*.16,.021,0,h*1.006,.024,steel);
  q(.024,h*.117,.028,0,h*1.042,-d*.30,steel);
  q(.026,.028,d*.21,0,h*1.101,-d*.213,silver);
  q(w*.85,height*.29,.034,0,height*.853,-d*.465,body);
  q(w*.74,height*.235,.024,0,height*.853,-d*.436,"#8da3a7");
  q(w*.67,.026,.013,0,height*.931,-d*.415,"#c0ceca");
}

function toilet(b,{w,d,h}) {
  const {box:q,cyl:c,sphere:s}=b;
  c(w*.19,w*.23,h*.34,0,h*.178,d*.065,enamel);
  s(w*.47,h*.24,d*.32,0,h*.379,d*.133,enamel);
  s(w*.467,h*.061,d*.321,0,h*.545,d*.135,"#c9c8b9");
  s(w*.377,h*.025,d*.255,0,h*.594,d*.135,"#e8e1d0");
  q(w*.89,h*.43,d*.285,0,h*.733,-d*.315,enamel);
  q(w*.91,h*.06,d*.303,0,h*.97,-d*.305,"#eee7d6");
  q(w*.18,.026,.038,-w*.24,h*.86,-d*.159,steel);
}

function shower(b,{w,d,h,color,palette}) {
  const {box:q,cyl:c}=b, trim=color ?? palette.accent;
  q(w,.075,d,0,.037,-.003,enamel);
  const z=-d*.461, wallW=w*.455;
  q(w,h*.94,.046,0,h*.48,z,"#b8bdb0");
  q(.049,h*.94,d*.88,-w*.472,h*.48,-d*.022,"#b8bdb0");
  q(.05,.12,d*.87,w*.47,.071,-d*.022,palette.trim);
  q(w*.92,.12,.046,0,.071,d*.461,palette.trim);
  // Tile seam lines stay legible in the 2px render.
  split(5,i=>q(w*.965,.019,.009,0,h*(.184+i*.151),z+.026,"#898f87"));
  split(4,i=>q(.009,.019,d*.868,-w*.444,h*(.225+i*.186),-.015,"#898f87"));
  for(const x of [-wallW,-wallW*.49,0,wallW*.49,wallW]) q(.018,h*.94,.010,x,h*.48,z+.027,"#979f93");
  q(w*.995,.027,.024,0,h*.94,d*.399,steel);
  // Curtain gathered to the left. The rest remains visually open.
  split(7,i=>q(w*.067,h*.69,.047,-w*.453+w*i*.056,h*.573,d*.392+(i%2)*.017,i%3 ? trim : palette.trim));
  q(.026,h*.14,.025,w*.24,h*.824,z+.06,steel);
  q(.029,.031,.162,w*.24,h*.88,z+.109,steel);
  c(.068,.048,.045,w*.24,h*.865,z+.195,silver,{rotX:-.28});
  c(.035,.035,.028,w*.229,h*.46,z+.038,bronze,{rotX:Math.PI/2});
  q(w*.14,.034,.099,w*.32,h*.39,z+.072,enamel);
}

function workbench(b,{w,d,h,color,palette}) {
  const {box:q,cyl:c}=b, wood=color ?? palette.wood;
  const z=-d*.44, t=h*.58;
  for(const x of [-w*.453,w*.453]) for(const dz of [-d*.39,d*.39]) q(.063,t,.063,x,t*.5,dz,steel);
  q(w*.91,.048,d*.84,0,t*.18,0,wood);
  q(w,.075,d,0,t,0,wood);
  q(w*.95,.032,d*.90,0,t+.052,0,"#56473e");
  q(w*.98,h*.345,.034,0,h*.825,z,"#bb9566");
  const cols=Math.max(4,Math.floor(w/.135));
  split(cols,i=>split(3,j=>q(.025,.024,.015,(i-(cols-1)/2)*(w*.89/cols),h*(.716+j*.105),z+.024,"#614b35")));
  const handles=["#a95344","#d9ad53","#475d64","#72958b"];
  split(4,i=>{
    const x=w*(-.34+i*.216), a=i%2 ? -.13:.2;
    q(.046,h*.133,.031,x,h*.814,z+.044,handles[i],{rotZ:a});
    q(.091,.032,.031,x-.006,h*.883,z+.044,silver,{rotZ:a+.12});
  });
  q(w*.22,.10,d*.39,-w*.27,t+.106,-d*.045,"#a55543");
  q(w*.22,.021,d*.37,-w*.27,t+.159,-d*.042,"#c97757");
  q(w*.059,.029,d*.108,-w*.27,t+.183,-d*.038,rubber);
  c(.049,.049,.101,w*.30,t+.104,-d*.10,"#d6b482");
  c(.046,.046,.011,w*.30,t+.159,-d*.1,steel);
  q(w*.115,t*.13,d*.4,w*.29,t*.25,.008,"#6c7d77");
}

function garageRack(b,{w,d,h,color}) {
  const {box:q,cyl:c}=b, body=color ?? steel;
  for(const x of [-w*.46,w*.46]) for(const z of [-d*.445,d*.445]) q(.044,h,.048,x,h*.50,z,body);
  for(const y of [.12,.45,.76,.98]) {
    q(w,.046,d,0,h*y,0,body);
    q(w*.92,.026,d*.89,0,h*y+.025,0,"#b19c75");
  }
  for(let i=0;i<2;i++) {
    const x=w*(-.24+i*.46);
    q(w*.32,h*.161,d*.78,x,h*.21,0,"#997954");
    q(w*.36,.037,d*.82,x,h*.298,0,"#b89a73");
    q(w*.19,.059,.011,x,h*.227,d*.395,"#dfc7a0");
  }
  c(w*.13,w*.112,h*.147,-w*.27,h*.535,0,"#8c9e91");
  c(w*.132,w*.132,.021,-w*.27,h*.619,0,steel);
  q(w*.26,h*.117,d*.49,w*.22,h*.527,-d*.09,"#a55841");
  q(w*.13,.019,d*.16,w*.22,h*.59,-d*.09,shadow);
  for(let i=0;i<3;i++) {
    const x=w*(-.25+i*.245), tint=["#a7b8a2","#d7ac5e","#b9785d"][i];
    c(w*.075,w*.072,h*.124,x,h*.834,-d*.065,tint);
    c(w*.078,w*.076,.024,x,h*.906,-d*.065,enamel);
  }
}

function toolChest(b,{w,d,h,color}) {
  const {box:q,cyl:c}=b, red=color ?? "#a8473f";
  q(w*.963,h*.738,d*.90,0,h*.538,-d*.023,red);
  q(w,.052,d,0,h*.96,0,rubber);
  for(const y of [.28,.45,.62,.79]){
    q(w*.91,h*.119,.029,0,h*y,d*.450,red);
    q(w*.58,.027,.041,0,h*(y+.036),d*.480,silver);
    q(w*.9,.019,.013,0,h*(y-.063),d*.462,"#5b2f2e");
  }
  for(const x of [-w*.33,w*.33]) for(const z of [-d*.31,d*.31]) {
    q(.035,h*.145,.048,x,h*.126,z,steel);
    c(h*.078,h*.078,.034,x,h*.082,z,rubber,{rotZ:Math.PI/2});
  }
}

function utilityLamp(b,{w,d,h,color}) {
  b.box(w,h*.44,d,0,h*.78,0,color ?? "#41565c");
  b.box(w*.93,h*.26,d*.91,0,h*.43,0,"#d4c7a5");
  b.box(w*.87,h*.16,d*.72,0,h*.28,0,"#fce3b9",{glow:1});
  for(const s of [-1,1]) b.box(w*.06,h*.79,d*.94,s*w*.462,h*.52,0,steel);
}

function washerDryer(b,{w,d,h,color,palette}) {
  const {box:q,cyl:c}=b, unit=w*.477;
  for(const side of [-1,1]) {
    const x=side*w*.251;
    q(unit,h*.94,d*.96,x,h*.49,-d*.013,color ?? enamel);
    q(unit,h*.167,d*.077,x,h*.889,d*.462,"#a5a393");
    q(unit*.67,h*.07,.013,x-unit*.11,h*.891,d*.499,shadow);
    c(h*.047,h*.047,.029,x+unit*.3,h*.885,d*.507,steel,{rotX:Math.PI/2});
    c(unit*.413,unit*.413,.046,x,h*.42,d*.466,steel,{rotX:Math.PI/2});
    c(unit*.353,unit*.353,.049,x,h*.42,d*.478,shadow,{rotX:Math.PI/2});
    c(unit*.30,unit*.30,.051,x,h*.42,d*.485,side>0 ? "#687f85" : "#77847d",{rotX:Math.PI/2});
    q(unit*.20,.035,.028,x+unit*.24,h*.52,d*.51,silver);
  }
  q(w*.33,.051,d*.40,-w*.255,h*.983,-d*.145,palette.textile);
  q(w*.265,.036,d*.355,-w*.245,h*1.021,-d*.187,"#d7b39d");
  q(.085,.145,.078,w*.35,h*1.036,-d*.19,palette.accent);
}

const UTILITY_PROPS = Object.freeze({
  kitchenRun, fridge, vanity, toilet, shower, workbench, garageRack, toolChest,
  utilityLamp, washerDryer,
});

export function buildHomeUtilityProp(type, b, p) {
  if (!Object.hasOwn(UTILITY_PROPS,type)) return false;
  UTILITY_PROPS[type](b,p);
  return true;
}
