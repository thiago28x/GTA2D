import {loadRegionMap} from './server/world/map-loader.js'
import {VehicleRegistry} from './server/world/vehicle-registry.js'
import {buildIslandStaticLayout,StaticColliderGrid} from './shared/island-layout.js'
import {REGIONS} from './shared/regions.js'
let region=REGIONS[(process.argv[2]||9)-1],map=loadRegionMap(region.id)
const {colliders,initialParkedVehicles}=buildIslandStaticLayout({map})
const reg=new VehicleRegistry({map,colliderGrid:new StaticColliderGrid(colliders),trafficCount:region.trafficCount,parkedVehicles:initialParkedVehicles,seed:+process.argv[3]||2027})
const cars=[...reg.vehicles.values()].filter(v=>v.trafficData).map(v=>v.trafficData),p=new Map()
let wait=0,speed=0,close=Infinity,travel=0,detail
let stats={}
for(let k=0;k<3600;k++){
reg.step(.05,k,p)
for(let [j,v] of cars.entries()){
wait=Math.max(wait,v.waitTime)
speed+=v.speed
let path=reg.trafficGraph.pathsById[v.pathId]
let name=path.kind==='lane'?path.id.slice(-10):path.type+':'+path.nodeId.slice(-10)
let a=stats[name]??=[0,0,0];a[0]++;a[1]+=v.speed;if(v.speed<.6)a[2]++
if(k)travel=Math.max(travel,Math.hypot(v.x-v.px,v.z-v.pz))
v.px=v.x;v.pz=v.z
for(let u=0;u<j;u++){let w=cars[u],d=(v.x-w.x)**2+(v.z-w.z)**2;if(d<close){close=d;detail=[v,w].map(q=>[q.pathId,q.x,q.z])}}
}}
console.log(cars.length,wait.toFixed(1),(speed/cars.length/3600).toFixed(2),Math.sqrt(close).toFixed(2),travel.toFixed(2),Math.min(...cars.map(v=>v.turnsCompleted)))
if(close<2.35**2)console.log(detail)
if(process.env.DETAIL)for(let [name,[n,s,w]] of Object.entries(stats))console.log(name,(n/3600).toFixed(2),(s/n).toFixed(2),(100*w/n).toFixed(0))
