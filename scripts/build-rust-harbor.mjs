// Rebuild the authored Rust Harbor first pass: node scripts/build-rust-harbor.mjs
// JSON stays checked in; neither the client nor the server runs this script.
import { writeFileSync } from "node:fs";
import { HARBOR_ASSETS, RUST_HARBOR_ID } from "../shared/rust-harbor.js";
import { normalizeIslandMap, validateIslandMap } from "../shared/island-map-schema.js";

const polygon = [
  [-288,-24],[-270,-57],[-248,-93],[-218,-126],[-165,-133],
  [-125,-137],[-125,-164],[24,-164],[24,-36],[72,-36],[72,-151],
  [174,-151],[174,-110],[220,-110],[220,-147],[257,-138],
  [274,-110],[284,-81],[297,-30],[305,21],[282,58],[248,83],
  [209,116],[208,139],[194,141],[187,120],[160,125],[89,125],[63,123],[59,66],[38,51],[-31,51],[-58,64],
  [-79,95],[-101,112],[-105,134],[-129,137],[-134,122],[-163,130],[-225,114],[-259,80],[-277,47],[-295,13],
];
const paths = [];
const road = (id,name,type,points,extra={}) => paths.push({id,name,type,points,
  smooth:false, sidewalk:type==="alley"||type==="dirt"?"none":"standard",
  poles:!(type==="alley"||type==="dirt"), lampSpacing:36, treeSpacing:70, ...extra});
road("freightway","Freightway","boulevard",[[-286,4],[-258,4],[-226,0],[-170,0],[-92,0],[-30,0],[48,0],[112,0],[166,0],[224,0],[271,0],[299,-8]],{median:"double_yellow"});
road("west-loop","Union Street","suburb",[[-258,4],[-258,42],[-239,64],[-190,66],[-134,66],[-92,54],[-92,0],[-92,-57]]);
road("shift-row","Shift Row","residential",[[-228,30],[-217,30],[-181,32],[-134,32],[-92,31]]);
road("boiler-st","Boiler Street","suburb",[[-217,-78],[-217,-39],[-226,0],[-217,30],[-217,78],[-203,95],[-159,106],[-114,101],[-92,84],[-92,54]]);
road("worker-alleys","Tin Roof Alley","alley",[[-190,66],[-190,84],[-148,86],[-114,85]]);
road("boiler-cut","Overtime Cut","residential",[[-170,0],[-170,-39],[-151,-55],[-117,-57],[-92,-57],[-48,-62],[-3,-64]]);
road("switchback","Switchback Lane","alley",[[-217,-39],[-170,-39],[-147,-48],[-123,-43],[-113,-26],[-92,-23]]);
road("gate-7","Gate Seven Road","avenue",[[-30,0],[-30,-41],[-24,-74],[-24,-141]]);
road("north-quay","Northstar Quay","suburb",[[-116,-141],[-78,-141],[-24,-141],[12,-141],[12,-55],[-3,-64]]);
road("freight-loop","Manifest Loop","suburb",[[-217,-78],[-174,-96],[-115,-103],[-24,-103],[12,-103]]);
road("spur","Seal Street","alley",[[-115,-103],[-115,-72],[-117,-57]]);
road("red-slip","Red Slip Road","avenue",[[48,0],[76,-15],[95,-36],[112,-62],[112,-105],[112,-134]]);
road("lock-loop","Lockhouse Road","suburb",[[112,-62],[157,-60],[182,-66],[207,-65],[224,-51],[224,0],[224,39],[205,73],[164,85],[128,86],[84,86],[68,61],[68,40],[48,0]]);
road("breaker-quay","Breaker Quay","suburb",[[112,-134],[159,-134],[159,-109],[163,-89],[188,-92],[224,-92],[257,-92],[271,-70],[271,-32],[271,0]]);
road("east-service","Dead Water Service Road","alley",[[157,-60],[166,-29],[166,0],[166,44],[164,85]]);
road("salvage-row","Salvage Mile","avenue",[[-226,0],[-213,-15],[-158,-17],[-102,-14],[-56,-15],[-30,0]]);
road("foundry-cross","Furnace Road","suburb",[[48,0],[28,21],[35,43],[68,40],[110,40],[166,44],[224,39],[257,28],[271,0]]);
road("tank-branch","Tank Farm Road","suburb",[[128,86],[128,112],[157,112],[190,107],[205,73]]);
road("sump","Sump Access","dirt",[[-92,54],[-63,56],[-42,44],[-14,40],[13,41],[35,43]]);
road("little-hook","Little Hook","dirt",[[84,86],[91,110],[74,115]]);

const objects=[];
function place(key,id,x,z,rotY=0,scale=1,seed=1,y=0){
  const spec=HARBOR_ASSETS[key];
  if (!spec) throw new Error("Unknown Rust Harbor asset "+key);
  objects.push({id:"rh-"+id,source:"added",name:spec.name,category:spec.tier??(spec.flat?"flat":"building"),
    assetType:"house:rh-"+key,seed,pos:[x,y,z],rotY,scale,pad:{mode:"hidden"}});
}
function prop(assetType,id,x,z,scale=1,seed=1) {
  objects.push({id:"rh-"+id,source:"added",name:id.replaceAll("-"," "),category:"foliage",assetType,seed,pos:[x,0,z],rotY:seed*.37%6.28,scale});
}
const N=Math.PI, E=Math.PI/2, W=-Math.PI/2;
// NORTHSTAR TERMINAL: long open handling aprons and stacked freight.
place("freight","shed-a",-164,-74,0,1);
place("freight","shed-b",-68,-87,N,0.76);
place("customs","port-customs",-50,-33,0,1);
place("gate","gate-seven",-17,-47,W,0.8);
place("gate","freightway-scale",1,-17,N,1.20);
place("yard","weigh-station-apron",0,-18,0,0.68);
place("fence","weigh-station-fence",1,-27,0,.84);
place("customs","harbor-exchange",-10,23,N,0.76);
place("yard","exchange-apron",-9,25,0,0.86);
for(const [i,x,z,s] of [[1,-104,-122,1.09],[2,-65,-123,1.04],[3,1,-121,.64],[4,-174,-111,.95],[5,-220,-93,.68]]) place("yard","terminal-apron-"+i,x,z,0,s);
place("gantry","northstar-1",-93,-122,0,1);
place("gantry","northstar-2",-55,-120,0,0.89);
for(let i=0;i<6;i++){
  const x=-111+i*12.75, s=i+12;
  place("container","terminal-stack-"+i,x,-132,0,.95,s);
  if(i!==4) place("container","terminal-line-"+i,x+1,-114,0,.89,s+7);
}
for(let i=0;i<5;i++){
  place("container","manifest-stack-"+i,-205+i*13.1,-115,0,.92,32+i);
  if(i>0&&i!==3) place("container","manifest-back-"+i,-205+i*13.1,-122,0,.88,50+i);
}
for(let i=0;i<5;i++) place("quay","northstar-wall-"+i,-111+i*28,-161,0,1.075);
place("ship","northstar-cargo-ship",-40,-177,0,1.02,38,-.42);
place("beacon","red-slip-signal",20,-157,0,.83);
for(const [i,x,z] of [[1,-113,-131],[2,-48,-133],[3,-150,-110],[4,-89,-108]]) place("mast","terminal-lights-"+i,x,z);
// BREAKERS: angled water approaches, red crane and a moored floating scrap barge.
place("drydock","breaker-primary",132,-113,W,0.93);
place("drydock","breaker-warehouse",248,-119,N,.77);
place("jib","red-crane",80,-103,N,.93);
place("jib","quay-crane",238,-137,N,.66);
place("yard","breaker-apron",88,-113,E,1.04);
place("yard","quay-apron",254,-70,0,.9);
for(let i=0;i<4;i++) place("quay","slip-wall-"+i,74,-49-i*27,E,1.025);
for(const [i,x] of [[1,193],[2,214]]) place("quay","breaker-wall-"+i,x,-108,0,.8);
place("barge","red-slip-barge",48,-104,E,1.07,33,-.37);
place("barge","dead-water-barge",200,-128,E,.73,13,-.38);
for(let i=0;i<4;i++) place("container","breaker-cans-"+i,233+i*10,-59,0,.75,67+i);
place("mast","dock-light-a",84,-75);
place("mast","dock-light-b",251,-85);
place("bond","manifest-warehouse",136,-29,W,.90);
place("cold","icewater",194,-27,0,1);
place("surplus","anchor-surplus",244,-25,0,.90);
place("hardstand","bonded-loadout",132,-21,0,.89);
place("hardstand","icewater-loadout",194,-22,0,.94);
place("hardstand","east-inventory",245,-9,0,.71);
place("fence","bonded-fence",143,-41,0,.90);
place("fence","icewater-fence",193,-43,0,1.19);
place("mast","bonded-light",148,-14,0,.80);
place("mast","icewater-light",204,-14,0,.85);
for(let i=0;i<3;i++) place("container","icewater-cans-"+i,183+i*12,-47,0,.79,75+i);
for(let i=0;i<3;i++) place("hardstand","waterfront-marshalling-"+i,-101+i*46,-153,0,.97);
// SALVAGE MILE: privately run businesses and an unofficial night shift.
place("chop","last-stop-main",-146,-31,0,.92);
place("chop","last-stop-bodyshop",-193,-52,E,.68);
place("parts","gasket-and-sons",-182,-26,0,.81);
place("pawn","deadbolt",-72,-35,N,1);
place("club","low-tide",-66,-72,0,.78);
place("gate","salvage-office",-204,-26,0,.81);
for(const [i,x,z,s] of [[1,-145,-31,.87],[2,-191,-52,1],[3,-72,-42,1],[4,-113,-32,.74],[5,-246,-25,.77]]) place("salvage","backlot-"+i,x,z,0,s);
for(const [i,x,z,r,s] of [[1,-105,-32,0,.81],[2,-125,-34,.12,.89],[3,-161,-55,N,.81],[4,-200,-51,E,.94],[5,-200,-62,E,.9],[6,-247,-25,-.06,.9],[7,-237,-28,0,.86],[8,-60,-46,.27,.9],[9,-80,-46,N,.81],[10,-227,-64,.16,.85],[11,-248,-40,.16,.94],[12,-239,-43,N,.9]]) place("wreck","car-shells-"+i,x,z,r,s,i+13);
for(const [i,x,z,r,s] of [[1,-148,-39,0,.72],[2,-162,-31,E,.51],[3,-199,-46,E,.67],[4,-245,-45,0,1.04],[5,-255,-34,E,.94],[6,-239,-19,0,.68],[7,-68,-52,0,1.35],[8,-85,-46,E,.79]]) place("fence","salvage-fence-"+i,x,z,r,s);
place("mast","salvage-work-light",-129,-24);
place("mast","salvage-back-light",-243,-43);
place("surplus","old-tow-stand",-263,-20,0,.77);
place("salvage","old-tow-lot",-255,-28,0,.87);
place("cold","spare-parts-lockup",-242,-66,0,.71);
place("hardstand","spare-parts-apron",-244,-75,0,.74);
place("yard","club-parking",-56,-71,0,.69);
// SHIFT ROW: small houses and walk-ups, corner shops, and a fuel stop.
place("fuel","burnoff-fuel",-242,21,0,1);
place("diner","night-shift",-199,14,0,1);
place("parts","union-parts",-156,15,0,.78);
place("pawn","union-resale",-122,15,0,.70);
place("yard","burnoff-forecourt",-242,31,0,.78);
place("yard","diner-parking",-197,20,0,.57);
for(const [i,x,z,r,s] of [[1,-231,52,0,.83],[2,-196,47,0,1],[3,-164,48,0,.76],[4,-117,47,N,.78],[5,-235,75,N,.9],[6,-151,77,N,1],[7,-133,77,N,.73],[8,-174,92,N,.74]]) place(i===2||i===5||i===8?"loft":"tenement","union-flats-"+i,x,z,r,s);
const rowHouses=[[-242,49],[-233,44],[-207,58],[-182,56],[-147,49],[-135,49],[-106,47],
  [-201,76],[-178,77],[-166,77],[-121,76],[-106,69],[-198,86],[-156,94],[-129,92],[-116,92],
  [-243,40],[-232,84],[-177,115],[-175,45],[-143,59],[-115,69]];
for(let i=0;i<rowHouses.length;i++) {const [x,z]=rowHouses[i];place("duplex","shift-home-"+i,x,z,z>65?N:0,.66+(i%5)*.07,5+i);}
for(const [i,x,z] of [[1,-206,36],[2,-167,37],[3,-191,54],[4,-208,101],[5,-145,95],[6,-124,90],[7,-233,49],[8,-107,92],[9,-181,90],[10,-111,39],[11,-177,110],[12,-224,68],[13,-144,114]]) prop(i%3===0?"poinciana":"leafy","street-tree-"+i,x,z,.79+i%4*.13,i+4);
for(let i=0;i<6;i++) prop("bush","sump-grass-"+i,-76+i*10,58+(i%3)*2,.73+(i%3)*.2,i+10);
// BLACK KETTLE: very large mill lots, tank service roads and rusted tracks.
place("foundry","black-kettle",133,19,0,.99);
place("foundry","rolling-mill",197,19,0,.88);
place("foundry","cinder-mill",246,53,N,.81);
place("stack","black-kettle-stack-a",119,13,0,1.10);
place("stack","black-kettle-stack-b",149,17,0,.88);
place("stack","cinder-stack",257,57,0,.96);
place("customs","foundry-office",83,18,0,.75);
for(const [i,x,z,s] of [[1,130,20,1.5],[2,192,21,1.29],[3,247,52,1.01],[4,141,60,1.1],[5,191,59,.92],[6,151,101,1.07],[7,116,100,.75]]) place("yard","mill-apron-"+i,x,z,0,s);
for(const [i,x,z,s] of [[1,132,57,1],[2,151,57,1.08],[3,138,73,.83],[4,153,73,.71],[5,182,59,.91],[6,199,55,.80],[7,174,71,.85],[8,145,100,.89],[9,162,99,.70],[10,176,97,.90],[11,114,99,.70]]) place("tank","tank-farm-"+i,x,z,0,s,i);
for(let i=0;i<6;i++) place("rail","spur-rail-"+i,87+i*27,32,0,1.039);
for(let i=0;i<4;i++) place("rail","siding-rail-"+i,114+i*25.5,35.5,0,.98);
for(const [i,x,z,r,s] of [[1,134,47,0,1.28],[2,156,61,E,.96],[3,183,72,0,.53],[4,187,48,0,1.19],[5,146,93,0,1.05],[6,113,94,0,.72]]) place("fence","mill-fence-"+i,x,z,r,s);
for(const [i,x,z] of [[1,114,49],[2,176,53],[3,153,81],[4,229,49],[5,280,-61]]) place("mast","mill-lights-"+i,x,z,0,.92);
place("beacon","little-hook-signal",80,120,0,.72);
for(const [i,x,z] of [[1,68,101],[2,78,106],[3,81,97],[4,95,116],[5,101,109],[6,257,71],[7,268,65],[8,271,55],[9,-282,38],[10,-271,57],[11,-269,23],[12,-271,-39],[13,-260,-60]]) prop(i<6?"bush":"leafy","breakwater-scrub-"+i,x,z,.7+i%3*.20,i+30);

// Hand-placed working vehicles. These use normal vehicle-registry spawns,
// not decorative shell meshes; they can be driven in the usual way.
for(const [id, model, x, z, rotY] of [
  ["fuel-runner","pickupTruck",-248,36,E],["fuel-coupe","classicMuscle",-235,38,N],
  ["diner-shift","classicMuscle",-194,22,E],["union-delivery","cargoVan",-152,23,N],
  ["union-pickup","pickupTruck",-161,58,E],["flats-van","cargoVan",-166,90,E],
  ["yard-tow","towTruck",-132,-27,E],["salvage-pickup","pickupTruck",-181,-56,N],
  ["parts-coupe","classicMuscle",-175,-24,N],["low-tide-coupe","classicMuscle",-56,-68,E],
  ["quay-semi","semiTruck",-100,-126,E],["terminal-van","cargoVan",-5,-123,E],
  ["terminal-pickup","pickupTruck",-153,-111,E],["breaker-van","cargoVan",97,-113,N],
  ["breaker-service","towTruck",249,-76,E],["customs-van","cargoVan",-41,-23,E],
  ["mill-dump","dumpTruck",112,31,E],["mill-van","cargoVan",191,33,E],
  ["tank-service","pickupTruck",140,79,E],["exchange-van","cargoVan",-21,23,E],["gate-trailer","cargoVan",11,-17,N],["site-service","cargoVan",262,45,N],
]) {
  objects.push({id:"rh-vehicle-"+id,source:"added",name:id.replaceAll("-"," "),
    category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY,scale:1});
}

// A channel separates the original working port from two new boroughs.
// Keep the shoreline angular: filled docks on the east, older erosion on the west.
const islets = [
  [[[-463,203],[-428,174],[-344,158],[-254,160],[-158,149],[-82,147],[-42,184],
    [-42,246],[-65,282],[-42,318],[-38,397],[-55,449],[-111,471],[-384,471],
    [-441,441],[-471,397],[-478,282]]],
  [[[24,192],[63,158],[151,151],[268,156],[353,172],[421,195],[463,244],[480,342],
    [459,407],[421,452],[366,469],[111,469],[63,454],[31,417],[20,337],
    [28,271],[21,233]]],
];
const crossing = {bridgeHeight:3.0,skipSidewalkAtBridge:true,poles:false,lampSpacing:27};
road("harrow-bridge","Union Viaduct","avenue",[[-114,101],[-116,122],[-120,147],[-125,180],[-125,210]],{...crossing,bridgeHeight:2.25});
road("east-bridge","Grayside Bridge","avenue",[[190,107],[199,129],[204,159],[204,211]],{...crossing,bridgeHeight:2.25});
road("cinder-bridge","Span Street","avenue",[[-125,335],[-78,334],[-44,331],[0,327],[41,324],[97,324]],crossing);
road("harrow-main","Harrow Avenue","avenue",[[-125,210],[-125,267],[-125,335],[-134,382],[-156,423]]);
road("west-avenue","Blakely Avenue","avenue",[[-125,210],[-235,210],[-301,213],[-385,220],[-424,244],[-435,289]]);
road("west-belt","Morrow Belt","suburb",[[-435,289],[-434,361],[-407,410],[-356,428],[-253,429],[-156,423]]);
road("west-spine","Chalk Street","suburb",[[-435,289],[-385,285],[-300,282],[-237,277],[-125,267]]);
road("estate-yards","Courtyard Drive","residential",[[-301,213],[-300,282],[-300,338],[-318,376],[-356,428]]);
road("estate-west","Assembly Street","residential",[[-385,220],[-385,285],[-369,326],[-340,338],[-300,338],[-239,339],[-191,339],[-125,335]]);
road("estate-east","Juniper Walk","residential",[[-235,210],[-237,277],[-239,339],[-230,376],[-253,429]]);
road("cinder-service","Falsework Street","alley",[[-191,339],[-186,294],[-185,272]]);
road("cinder-low","Cinder Slip Road","suburb",[[-125,210],[-90,211],[-77,224],[-80,250],[-94,267],[-125,267]]);
road("morrow-entry","Morrow Approach","residential",[[-407,410],[-389,390],[-375,383]]);
road("grayside-blvd","Grayside Boulevard","avenue",[[67,214],[97,209],[204,211],[270,213],[330,230],[389,237],[427,249],[442,270],[442,326],[425,372],[398,398],[337,419],[285,429],[204,429],[151,420],[97,404],[74,381],[70,355],[97,324],[102,276],[97,209]]);
road("east-borough","Ash Water Avenue","avenue",[[97,324],[151,324],[204,324],[269,322],[333,326],[385,326],[442,326]]);
road("electric-ave","Electric Avenue","suburb",[[204,211],[204,266],[204,324],[203,371],[204,429]]);
road("east-cut","Birdcage Road","suburb",[[270,213],[269,272],[269,322],[275,370],[285,429]]);
road("east-north","High Bridge Row","residential",[[102,276],[145,272],[204,266],[269,272]]);
road("east-south","Shale Avenue","residential",[[74,381],[120,373],[161,369],[203,371],[275,370],[332,375],[375,371],[425,372]]);
road("station-entry","Grayside Station Approach","suburb",[[333,326],[333,306],[339,289]]);
road("station-outer","Salt Line Road","residential",[[389,237],[381,204],[346,198],[318,194],[302,183]]);
road("hook-road","Shale Point Road","suburb",[[337,419],[353,447],[389,438],[412,419],[398,398]]);

// Harrow Ward: pinwheels of panel blocks around little courts, not endless rows.
const estate = [
  ["panel",-404,253,0,0.80],["highrise",-398,267,0,.78],["panel",-338,234,0,1.08],
  ["panel",-330,265,N,.96],["highrise",-356,254,E,.83],["panel",-280,241,E,.84],
  ["panel",-253,244,W,1.03],["highrise",-267,265,0,.58],["panel",-452,316,E,.72],
  ["panel",-337,303,0,1.07],["highrise",-315,320,0,.76],
  ["panel",-272,304,0,.84],["panel",-268,323,N,.86],["highrise",-221,304,E,.93],
  ["panel",-278,376,E,.87],["panel",-259,399,N,.70],["highrise",-280,407,0,.83],
  ["panel",-208,399,0,.79],["panel",-189,381,E,.78],["highrise",-146,365,E,.78],
  ["panel",-144,242,E,.66],["panel",-181,231,0,.88],["highrise",-210,245,0,.84],
];
estate.forEach(([key,x,z,rot,scale],i)=>place(key,"harrow-block-"+i,x,z,rot,scale,73+i));
for (const [i,x,z,s] of [[1,-339,251,.70],[2,-267,286,.74],[3,-349,321,.63],[4,-259,366,.58],[5,-205,358,.65],[6,-160,226,.68]]) {
  place("playcourt","yards-court-"+i,x,z,0,s,21+i);
}
for(const [i,x,z,k,s] of [[1,-310,249,"market",.77],[2,-228,253,"diner",.74],[3,-321,289,"pawn",.70],
  [4,-357,348,"market",.80],[5,-247,352,"parts",.77],[6,-415,278,"diner",.82],[7,-213,413,"fuel",.77],
  [8,-171,259,"market",.78],[9,-111,238,"loft",.76],[10,-106,225,"pawn",.78]]) {
  place(k,"harrow-shop-"+i,x,z,0,s);
}
for(const [i,x,z,s] of [[1,-370,244,.50],[2,-245,263,.49],[3,-335,320,.70],[4,-281,349,.53],
  [5,-209,389,.51],[6,-161,389,.69],[7,-180,247,.60],[8,-119,247,.77]]) {
  place("yard","harrow-parking-"+i,x,z,0,s);
}

// Morrow, an old county complex with separate cell wings and a civic forecourt.
place("intake","morrow-intake",-380,370,0,1.04);
place("prison","morrow-east-wing",-384,341,E,.78);
place("prison","morrow-west-wing",-411,341,W,.90);
place("prison","morrow-north-wing",-395,314,0,.57);
place("playcourt","morrow-exercise-yard",-395,343,E,.78);
place("hardstand","morrow-forecourt",-389,384,0,.66);
place("gate","morrow-guardhouse",-405,379,0,.89);
for(const [i,x,z] of [[1,-423,365],[2,-419,310],[3,-367,311],[4,-367,352]]) place("watch","morrow-lookout-"+i,x,z);
for(const [i,x,z,r,s] of [[1,-410,304,0,1.07],[2,-391,307,0,.83],[3,-419,320,E,1.02],[4,-419,346,E,1.05],
  [5,-417,368,E,.72],[6,-376,330,E,.92],[7,-367,344,E,.64],[8,-410,375,0,.60],
  [9,-399,378,0,.68],[10,-367,364,E,.8]]) place("wall","morrow-wall-"+i,x,z,r,s);

// Cinder Exchange: staggered shells, hoardings and temporary work yards.
for(const [i,x,z,r,s] of [[1,-157,293,.09,.98],[2,-105,293,E,.76],[3,-101,361,N,.97],[4,-174,356,E,.70],[5,-94,383,0,.59]]) {
  place("frame","cinder-frame-"+i,x,z,r,s,15+i);
  place("hardstand","cinder-apron-"+i,x,z,r,.78+i*.034);
}
place("crane","cinder-orange",-174,317,.20,1.07);
place("crane","cinder-saddle",-96,344,2.74,.84);
for(const [i,x,z,r,s] of [[1,-181,320,E,1.12],[2,-157,315,0,1.25],[3,-96,315,0,.87],
  [4,-90,370,E,1.25],[5,-102,396,0,1.15],[6,-157,365,0,.68]]) place("fence","cinder-hoarding-"+i,x,z,r,s);
for(const [i,x,z,r,s] of [[1,-197,319,E,.75],[2,-151,321,0,.79],[3,-82,303,E,.7],[4,-90,373,0,.7],
  [5,-110,380,E,.64],[6,-163,361,0,.60]]) place("container","cinder-site-box-"+i,x,z,r,s,60+i);

// Grayside's skyline is readable across the bay. It's an exterior-only landmark.
place("cooling","grayside-tower-a",413,280,0,.90);
place("cooling","grayside-tower-b",406,349,0,.66);
place("reactor","grayside-dome-a",359,255,0,.96);
place("reactor","grayside-dome-b",365,290,0,1.05);
place("powerhall","grayside-main-hall",306,267,N,.93);
place("powerhall","grayside-water-hall",362,347,0,.71);
place("switchgear","grayside-yard-a",307,294,0,1.04);
place("switchgear","grayside-yard-b",406,307,0,.70);
place("gate","grayside-security",342,305,0,1.13);
for(const [i,x,z,rot,s] of [[1,360,256,E,1.17],[2,373,284,0,1.30],[3,418,277,E,1.40],
  [4,307,279,0,1.12],[5,307,307,0,1.05],[6,379,313,0,1.12],[7,355,347,0,1.37],
  [8,395,349,0,1.01]]) place("hardstand","grayside-apron-"+i,x,z,rot,s);
for(const [i,x,z,rot,s] of [[1,300,248,0,1.36],[2,322,245,0,1.34],[3,357,310,0,1.12],
  [4,381,310,0,1.63],[5,417,314,0,1.50],[6,430,294,E,1.75],[7,284,281,E,.71]]) place("fence","grayside-fence-"+i,x,z,rot,s);
for(const [i,x,z] of [[1,294,249],[2,430,310],[3,380,313],[4,378,249],[5,339,337],[6,396,340]]) place("mast","grayside-light-"+i,x,z);

// An ordinary neighborhood and a freight/service strip keep Grayside a place to drive through.
for(const [i,x,z,k,r,s] of [[1,122,231,"fuel",0,.85],[2,181,240,"market",0,.87],
  [3,225,238,"diner",0,1],[4,156,244,"loft",0,1.01],[5,180,295,"parts",0,.93],
  [6,224,306,"pawn",0,.91],[7,168,350,"club",0,.87],[8,181,391,"market",0,1],
  [9,118,390,"surplus",0,.78],[10,139,394,"chop",0,.89],[11,251,401,"cold",0,.89],
  [12,251,345,"bond",0,.79],[13,306,395,"foundry",0,.8],[14,335,397,"drydock",0,.62],
  [15,374,424,"freight",.25,.62],[16,232,347,"tenement",0,.95],[17,296,349,"customs",0,1.03],
  [18,134,300,"tenement",0,1.08],[19,236,281,"loft",0,.99],[20,257,232,"loft",E,.93],
  [21,251,299,"loft",E,1.06],[22,316,349,"surplus",0,.79]]) place(k,"east-address-"+i,x,z,r,s);
for(const [i,x,z] of [[1,128,263],[2,151,260],[3,179,261],[4,219,258],[5,230,259],[6,245,256],
  [7,121,284],[8,150,287],[9,167,286],[10,179,284],[11,120,311],[12,163,309],[13,229,293],
  [14,220,282],[15,133,346],[16,142,354],[17,180,340],[18,187,354],[19,101,350],[20,109,364],
  [21,157,388],[22,168,404],[23,187,412],[24,225,395],[25,237,386],[26,221,409],[27,254,417]]) {
  place("duplex","east-home-"+i,x,z,i%3===0?N:0,.67+i%5*.08,32+i);
}
for(const [i,x,z,s] of [[1,122,243,.56],[2,134,409,.74],[3,246,410,.87],[4,304,406,.99],
  [5,381,396,.76],[6,369,429,.90],[7,318,433,.79],[8,335,354,.74]]) place("yard","east-freight-apron-"+i,x,z,0,s);
for(const [i,x,z,s] of [[1,307,436,.78],[2,319,434,.76],[3,323,444,.76],[4,338,442,.8],
  [5,397,383,.65],[6,395,420,.72]]) place("tank","shale-tank-"+i,x,z,0,s);
for(const [i,x,z,r,s] of [[1,302,451,0,.9],[2,327,451,0,.91],[3,238,448,0,.96],[4,267,453,0,.91],
  [5,393,453,0,.95],[6,430,420,E,.92]]) place("quay","shale-wall-"+i,x,z,r,s);
place("barge","shale-barge",324,482,0,.91,46,-.37);
place("beacon","shale-light",441,419,0,.9);
for(const [i,x,z] of [[1,126,420],[2,248,393],[3,377,414],[4,402,348],[5,321,395],[6,306,442]]) place("mast","shale-yard-light-"+i,x,z);
for(const [i,x,z] of [[1,290,383],[2,314,384],[3,322,411],[4,354,431],[5,380,388],[6,399,377]]) place("container","shale-freight-cans-"+i,x,z,i%2?E:0,.79,26+i);

// Clusters leave the road shoulders and sight lines deliberately open.
for (const [j,cx,cz,n,sx,sz] of [[1,-334,186,14,43,11],[2,-280,181,10,31,10],[3,-177,186,15,22,12],
  [4,-454,284,14,7,52],[5,-427,416,15,15,10],[6,-307,450,23,39,12],[7,-196,451,19,38,10],
  [8,-92,426,13,18,27],[9,72,250,15,12,30],[10,102,186,13,30,12],[11,252,185,10,37,12],
  [12,449,339,12,8,21],[13,193,449,18,38,11],[14,263,448,12,21,11],[15,104,429,12,22,11],
  [16,-263,383,4,8,7],[17,-322,249,3,4,6],[18,181,321,4,6,6]]) {
  for(let i=0;i<n;i++) {
    const t=i*2.399963, rr=Math.sqrt((i+.5)/n);
    prop(i%4===0?"bush":"leafy","south-green-"+j+"-"+i,cx+Math.cos(t)*rr*sx,cz+Math.sin(t)*rr*sz,.75+i%5*.14,j*51+i);
  }
}

for(const [id,model,x,z,rotY] of [
  ["market-coupe","classicMuscle",-310,257,E],["harrow-delivery","cargoVan",-225,269,E],
  ["harrow-wagon","classicMuscle",-280,345,E],["intake-van","cargoVan",-389,383,E],
  ["construction-pickup","pickupTruck",-139,319,N],["cinder-dump","dumpTruck",-102,385,E],
  ["cinder-tow","towTruck",-109,259,0],["grayside-patrol","cargoVan",347,317,E],
  ["east-pickup","pickupTruck",117,250,E],["grayside-coupe","classicMuscle",226,246,E],
  ["shale-semi","semiTruck",369,452,E],["east-flatbed","towTruck",140,409,E],
  ["east-resident","classicMuscle",175,412,E],["shale-shuttle","cargoVan",369,450,E],
]) objects.push({id:"rh-vehicle-"+id,source:"added",name:id.replaceAll("-"," "),
    category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY,scale:1});

// The street pass: use each landmark to orient the player from the chase camera.
// Walks and parking markings fill in the large empty blocks without moving traffic lanes.
for(const [i,k,x,z,r,s] of [
  [1,"signharrow",-136,171,N,1.14],[2,"signharrow",-115,195,E,.84],
  [3,"signmorrow",-427,388,N,1.12],[4,"signmorrow",-398,392,0,.87],
  [5,"signcinder",-116,310,N,1.07],[6,"signcinder",-86,327,W,.91],
  [7,"signgrayside",192,170,N,1.12],[8,"signgrayside",341,315,0,.95],
  [9,"signgrayside",221,198,0,.91],
])place(k,"district-marker-"+i,x,z,r,s);

place("depot","harrow-depot",-154,190,0,1.07);
place("laundry","last-wash",-225,231,N,1.02);
place("grocer","juniper-grocery",-211,289,E,.84);
place("kiosk","union-press",-140,199,0,1.09);
place("kiosk","morrow-press",-403,391,0,1.0);
place("kiosk","shale-press",108,398,0,.96);
place("mural","shift-change",-176,218,0,1.0);
place("mural","assembly-yard-mural",-325,315,0,.75);
for(const [i,x,z,r,s] of [[1,-145,201,0,.88],[2,-290,223,E,1],
  [3,-311,310,E,.89],[4,-231,317,E,.83],[5,-421,272,0,.86],[6,193,282,E,.9],
  [7,155,335,0,1],[8,110,229,0,.86]])place("shelter","harrow-stop-"+i,x,z,r,s,i);

for(const [i,k,x,z,r,s] of [
 [1,"lotstripe",-164,199,0,.95],[2,"lotstripe",-362,241,0,.95],[3,"lotstripe",-246,267,E,.89],
 [4,"lotstripe",-327,322,0,.76],[5,"lotstripe",-206,355,0,.78],[6,"lotstripe",-162,382,E,.99],
 [7,"lotstripe",-392,382,0,.94],[8,"lotstripe",146,336,0,.86],[9,"lotstripe",180,249,0,1],
 [10,"lotstripe",240,381,0,.94],[11,"lotstripe",371,396,0,1],[12,"lotstripe",131,413,0,.90],
 [13,"lotwalk",-143,188,E,.94],[14,"lotwalk",-164,212,0,.89],[15,"lotwalk",-158,231,E,.91],
 [16,"lotwalk",-351,251,W,.96],[17,"lotwalk",-341,257,0,.82],[18,"lotwalk",-275,270,E,.95],
 [19,"lotwalk",-318,306,E,1.01],[20,"lotwalk",-278,347,0,.95],[21,"lotwalk",-256,355,E,.89],
 [22,"lotwalk",-202,367,0,.83],[23,"lotwalk",151,266,0,.99],[24,"lotwalk",147,282,0,1.15],
 [25,"lotwalk",185,350,E,1.22],[26,"lotwalk",223,388,E,.79],[27,"lotwalk",231,414,0,.95],
 [28,"lotwork",-160,318,E,1.01],[29,"lotwork",-107,306,0,1],[30,"lotwork",-152,340,E,.76],
 [31,"lotwork",-95,394,0,.92],[32,"lotwork",307,313,0,1.16],[33,"lotwork",403,359,0,1.1],
 [34,"lotwork",352,445,0,.94],[35,"lotwork",322,420,0,.84],
])place(k,"street-surface-"+i,x,z,r,s);
for(const [i,x,z,r,s] of [[1,-152,310,0,1.12],[2,-97,315,0,.92],[3,-82,355,E,1.14],
  [4,-151,350,0,.84],[5,-87,387,E,1.05],[6,349,309,0,.89],[7,-396,383,0,.65]]) {
  place("hoarding","hoarding-"+i,x,z,r,s,12+i);
}
for(const [i,x,z,r,s] of [[1,-159,308,0,1.18],[2,-150,307,.18,1],[3,-99,306,E,.98],
  [4,-106,380,E,1.03],[5,-163,345,0,.94],[6,304,309,E,1.10],[7,313,309,N,.89],
  [8,355,359,0,.92],[9,368,358,0,.86],[10,325,412,W,.74],[11,368,391,E,.92],[12,319,415,0,.76]]) {
  place("pallets","loading-crates-"+i,x,z,r,s,37+i);
}

// Two short concrete esplanades make the grade change visible above the channel.
for(const [i,x,z,r,s] of [[1,-197,160,.08,1.00],[2,-173,154,.08,.96],[3,-149,152,0,.83],
  [4,-105,152,0,.83],[5,-85,155,-.63,.82],[6,145,155,0,.97],[7,170,156,0,.99],
  [8,193,158,0,.62],[9,229,161,0,1],[10,254,162,-.03,.90],[11,280,165,-.12,.98],
  [12,-441,202,.64,.87],[13,-424,189,.38,.89],[14,-408,181,.29,.79]]) {
  place("boardwalk","stone-water-edge-"+i,x,z,r,s);
}
for(const [i,x,z,r,s] of [[1,-179,178,0,.92],[2,-144,175,0,.77],[3,182,173,0,.91],
  [4,230,174,0,.85],[5,-113,191,E,.70],[6,-416,190,.35,.65]]) {
  place("lotwalk","canal-walk-"+i,x,z,r,s);
}
for(const [j,cx,cz,n,sx,sz] of [[1,-153,217,4,10,4],[2,-345,245,4,7,5],[3,-346,274,5,17,3],
  [4,-273,255,3,4,3],[5,-344,348,5,8,6],[6,-256,388,4,9,3],[7,-214,366,4,9,4],
  [8,-412,289,3,6,2],[9,146,277,3,9,3],[10,180,337,3,9,3],[11,220,382,4,4,9],
  [12,405,392,4,8,3],[13,236,178,4,10,4],[14,-177,172,3,8,5],[15,-161,191,3,4,14]]) {
  for(let i=0;i<n;i++){
    const t=i*2.399963, rr=Math.sqrt((i+.5)/n);
    prop(i%3===0?"bush":"leafy","street-pocket-"+j+"-"+i,cx+Math.cos(t)*rr*sx,cz+Math.sin(t)*rr*sz,.50+i%4*.17,401+j*13+i);
  }
}

// Grade inland neighborhoods without moving streets or lifting the terminal.
// Bounds are [west, north, east, south] at full height, with eased shoulders.
const elevationZones = [
  {bounds:[-217,42,-116,83],height:5.8,feather:67},
  {bounds:[-183,-41,-118,-22],height:2.7,feather:41},
  {bounds:[106,42,201,74],height:4.1,feather:57},
  {bounds:[-19,15,29,25],height:2.0,feather:35},
  {bounds:[-330,274,-238,388],height:9.2,feather:110},
  {bounds:[-410,302,-376,378],height:5.0,feather:61},
  {bounds:[-169,290,-124,369],height:7.2,feather:82},
  {bounds:[146,280,253,380],height:8.5,feather:110},
  {bounds:[297,260,352,306],height:5.8,feather:69},
];
const draft = {version:2,regionId:RUST_HARBOR_ID,name:"Rust Harbor",mapScale:1.3,
  terrain:{halfLen:316,halfWidth:140,bridgeExtent:350,polygon,islets,elevationZones},roads:{paths},objects};
const validated=validateIslandMap(draft,RUST_HARBOR_ID);
if(!validated.ok) throw new Error(validated.errors.join("\n"));
writeFileSync(new URL("../data/island-maps/rust-harbor-3.json",import.meta.url),
  JSON.stringify(normalizeIslandMap(draft,RUST_HARBOR_ID),null,2)+"\n");
