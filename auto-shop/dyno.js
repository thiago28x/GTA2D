// Shop-only estimates, never used by the live game. Native vehicle values are
// the starting point; the same setup powers every comparison and test run.
const level={stock:0,street:1,sport:2,race:3};
const gripTire={stock:[1,1,1],sport:[1.12,1.08,1.12],track:[1.15,1.21,1.19],
  drag:[1.31,.91,1.01],drift:[.76,.75,.76],white:[.97,.96,.99]};
const suspensionGrip={stock:1,sport:1.05,track:1.11,slam:.91,lift:.96};
const camberGrip={stock:1,sport:1.03,track:1.035,show:.86};
const wingGrip={stock:1,duck:1.035,gt:1.095,twin:1.15,"moonlight-gt":1};
const aeroGrip={stock:1,street:1.018,wide:1.045,track:1.09};
const mph=mps=>mps*2.236936;
const DT=.025;
const QUARTER=402.336;

export function tune(car,setup){
  const p=setup.options,b=car.base;
  const en=level[p.engine], boost=level[p.turbo], gear=level[p.gearbox], brake=level[p.brakes], armor=level[p.armor];
  const tire=gripTire[p.tires], mass=b.mass+[0,.07,.155,.285][armor]+(p.diameter==="plus4"?.025:0);
  const weight=b.mass/mass, wing=wingGrip[p.wing], aero=aeroGrip[p.kit];
  return {
    mass, armor:[1,1.25,1.55,2][armor], hp:Math.round(b.maxHp*[1,1.25,1.55,2][armor]),
    top:(car.roadSpeed/2.236936)*[1,1.035,1.07,1.12][en]*[1,1.025,1.054,1.087][boost]
      *[1,.961,1.01,1.065][gear]*(1-.105*(wing-1))*(1-.036*(aero-1)),
    motor:b.accel*.52*car.launch*[1,1.12,1.26,1.44][en]*weight*[1,1.14,1.10,.99][gear],
    boost:[0,.16,.29,.44][boost], spool:[5,7,11,21][boost], gear,
    grip:Math.max(.65,car.grip/100)*tire[0],
    braking:b.brakeDecel*.26*[1,1.13,1.29,1.48][brake]*tire[2]*Math.sqrt(weight)
      *(p.camber==="show"?.94:1),
    corner:car.grip/100*tire[1]*suspensionGrip[p.suspension]*camberGrip[p.camber]*wing*aero
      *Math.sqrt(weight)*(p.diameter==="plus4"?.98:1),
  };
}

export function dyno(car,setup){
  const spec=tune(car,setup), trace=[{t:0,speed:0,distance:0,gear:1}];
  let t=0,v=0,x=0,t60=null,quarter=null,lastGear=1,shift=0;
  while(t<42 && x<QUARTER){
    const rel=v/spec.top, gear=Math.min(6,Math.floor(rel*6.3)+1);
    if(gear!==lastGear){ shift=[.22,.19,.12,.075][spec.gear]; lastGear=gear; }
    const spool=1-Math.exp(-(((v+1)/spec.spool)**2));
    const drive=spec.motor*(1+spec.boost*spool)*(1-.34*rel);
    const traction=spec.grip*(8.5+2.6*rel);
    const usable=drive / Math.pow(1 + (drive / traction)**4, .25);
    const accel=usable*(1-Math.pow(rel,3.4))*(shift>0?.22:1);
    const next=Math.min(spec.top,v+accel*DT);
    const step=(next+v)*DT*.5;
    if(t60===null && mph(next)>=60) t60=t+DT*(26.8224-v)/(next-v);
    if(x+step>=QUARTER)quarter=t+DT*(QUARTER-x)/step;
    v=next; x+=step; t+=DT; shift-=DT;
    if(Math.round(t/DT)%4===0 || quarter)trace.push({t,speed:mph(v),distance:Math.min(x,QUARTER),gear});
  }
  const braking=26.8224**2/(2*spec.braking);
  return {top:Math.round(mph(spec.top)), t60, quarter, trap:mph(v), braking, grip:Math.round(spec.corner*100),
    hp:spec.hp, mass:Math.round(spec.mass*1000), trace};
}
