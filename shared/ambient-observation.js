// A moving driver can pass a shop in less time than its walker needs to
// reach a window. Look a bounded distance ahead of ordinary urban traffic;
// don't fill streets for somebody speeding or start scenes in their wake.
export function isAmbientGroundObserver(observer){
  if(observer?.mode!=="vehicle")return true;
  const category=observer.vehicle?.spec?.category;
  return category!=="aircraft"&&category!=="watercraft";
}

export function ambientVehicleForecast(observer){
  const vehicle=observer?.vehicle,speed=observer?.speed;
  if(observer?.mode!=="vehicle"||!Number.isFinite(vehicle?.heading)||
    !isAmbientGroundObserver(observer)||Math.abs(speed)<4.2||Math.abs(speed)>19||!Number.isFinite(speed))return null;
  const sign=Math.sign(speed), dx=Math.sin(vehicle.heading)*sign,dz=Math.cos(vehicle.heading)*sign;
  const metersPerSec=Math.abs(speed),lead=Math.min(52,Math.max(27,metersPerSec*4.1));
  return {dx,dz,metersPerSec,x:observer.x+dx*lead,z:observer.z+dz*lead,radius:34};
}

export function forecastAmbientSite(observer,forecast,site){
  const x=site.x-observer.x,z=site.z-observer.z;
  const along=x*forecast.dx+z*forecast.dz;
  const across=Math.abs(x*forecast.dz-z*forecast.dx);
  if(along<7||along>83||across>28)return null;
  const eta=along/forecast.metersPerSec;
  if(eta>7.8)return null;
  const central=Math.max(0,1-across/34);
  const timing=Math.max(.24,1-Math.abs(4.45-eta)/5.5);
  return {eta,weight:.68+1.22*central*timing};
}
