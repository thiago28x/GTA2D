// District paint chooses a road-populate pool. Protected sites are a
// separate no-build mask; they are not competing land-use districts.
export const ZONE_CELL_SIZE = 8;
export const MAX_ZONE_CELLS = 20000;
export const ZONE_TYPES = Object.freeze([
  { id:"commercial-budget", label:"Budget Commercial", color:"#e8a34b", mode:"commerce", pools:["shops","marina"] },
  { id:"commercial-premium", label:"High-End Commercial", color:"#d6538f", mode:"commerce", pools:["hotels","commercial"] },
  { id:"housing-budget", label:"Poors", color:"#63b779", mode:"residential", pools:["trailer","stilt"] },
  { id:"housing-middle", label:"Middle Class", color:"#36c6c2", mode:"residential", pools:["family"] },
  { id:"housing-rich", label:"Rich Housing", color:"#5f9edf", mode:"residential", pools:["rich"] },
  { id:"industry", label:"Industrial", color:"#ab85e5", mode:"employment", pools:[] },
  { id:"farm", label:"Farm", color:"#c2ce63", mode:"agriculture", pools:[] },
]);
export const PROTECTED_ZONE_TYPES=Object.freeze([
  {id:"civic",label:"Civic campus",color:"#dddace",mode:"reserved"},
  {id:"greenbelt",label:"Preserve",color:"#96988b",mode:"reserved"},
  {id:"industrial",label:"Working yard",color:"#b4aa96",mode:"reserved"},
]);
const PROTECTED_BY_ID=Object.fromEntries(PROTECTED_ZONE_TYPES.map(z=>[z.id,z]));
const LEGACY=Object.freeze({
  rich:"housing-rich",family:"housing-middle",stilt:"housing-budget",trailer:"housing-budget",
  hotels:"commercial-premium",commercial:"commercial-premium",shops:"commercial-budget",marina:"commercial-budget",
});
export const ZONE_BY_ID=Object.freeze(Object.fromEntries([...ZONE_TYPES,...PROTECTED_ZONE_TYPES].map(z=>[z.id,z])));
export function emptyZones(){return {cell:ZONE_CELL_SIZE,cells:{},protected:{}};}
export function zoneCellKey(cx,cz){return `${cx},${cz}`;}
function cleanKey(key){
  const m=/^(-?\d+),(-?\d+)$/.exec(key);
  if(!m)return null;
  const x=Number(m[1]),z=Number(m[2]);
  return Math.abs(x)<=200&&Math.abs(z)<=200?zoneCellKey(x,z):null;
}
export function normalizeZones(raw){
  if(!raw||typeof raw!=="object")return null;
  const out=emptyZones();
  const cell=Number(raw.cell);
  out.cell=Number.isFinite(cell)&&cell>=2&&cell<=32?cell:ZONE_CELL_SIZE;
  let count=0;
  // Legacy reserves were stored in cells. Migrate them without changing
  // their protection or mistaking them for a paintable district.
  for(const [key,id] of Object.entries(raw.protected??{})){
    const k=cleanKey(key);
    if(k&&Object.hasOwn(PROTECTED_BY_ID,id)&&count<MAX_ZONE_CELLS){out.protected[k]=id;count++;}
  }
  for(const [key,rawId] of Object.entries(raw.cells??{})){
    if(count>=MAX_ZONE_CELLS)break;
    const k=cleanKey(key);
    if(!k||out.protected[k])continue;
    const id=Object.hasOwn(LEGACY,rawId)?LEGACY[rawId]:rawId;
    if(!Object.hasOwn(ZONE_BY_ID,id))continue;
    if(Object.hasOwn(PROTECTED_BY_ID,id))out.protected[k]=id;else out.cells[k]=id;
    count++;
  }
  return count?out:null;
}

function coord(zones,x,z){
  const cell=zones?.cell||ZONE_CELL_SIZE;
  return zoneCellKey(Math.floor(x/cell),Math.floor(z/cell));
}
export function zoneAt(zones,x,z){
  const key=coord(zones,x,z);
  return zones?.protected?.[key]??zones?.cells?.[key]??null;
}
export function districtAt(zones,x,z){return zones?.cells?.[coord(zones,x,z)]??null;}
export function protectionAt(zones,x,z){return zones?.protected?.[coord(zones,x,z)]??null;}
export function isProtectedZone(id){return !!id&&Object.hasOwn(PROTECTED_BY_ID,id);}

// Brush changes districts only. Erasing a district never removes the
// separate protection mask; only protection tools can change that mask.
export function paintZoneCells(zones,x,z,radius,zoneId,onChanged){
  if(!zones||![x,z,radius].every(Number.isFinite)||radius<0)return 0;
  const id=Object.hasOwn(LEGACY,zoneId)?LEGACY[zoneId]:zoneId;
  if(id!==null&&(!Object.hasOwn(ZONE_BY_ID,id)||isProtectedZone(id)))return 0;
  zones.cells??={};
  const cell=zones.cell||ZONE_CELL_SIZE;
  const minCx=Math.floor((x-radius)/cell),maxCx=Math.floor((x+radius)/cell);
  const minCz=Math.floor((z-radius)/cell),maxCz=Math.floor((z+radius)/cell);
  let changed=0;
  for(let cx=minCx;cx<=maxCx;cx++)for(let cz=minCz;cz<=maxCz;cz++){
    const key=zoneCellKey(cx,cz);
    if(zones.protected?.[key]||Math.hypot((cx+.5)*cell-x,(cz+.5)*cell-z)>radius)continue;
    if(id!==null){
      if(zones.cells[key]!==id){zones.cells[key]=id;changed++;onChanged?.(key);}
    }else if(Object.hasOwn(zones.cells,key)){delete zones.cells[key];changed++;onChanged?.(key);}
  }
  return changed;
}
export const zoneCellCount=zones=>Object.keys(zones?.cells??{}).length;
export const protectedCellCount=zones=>Object.keys(zones?.protected??{}).length;
