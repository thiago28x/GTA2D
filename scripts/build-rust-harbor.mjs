// Rebuild the authored Rust Harbor map: node scripts/build-rust-harbor.mjs
// JSON stays checked in; neither the client nor the server runs this script.
import { writeFileSync } from "node:fs";
import { HARBOR_ASSETS, RUST_HARBOR_ID } from "../shared/rust-harbor.js";
import { onCustomLand } from "../shared/island-math.js";
import { getRoadTypeSpec } from "../shared/road-network.js";
import { sampleWalkway } from "../shared/island-walks.js";
import { normalizeIslandMap, validateIslandMap } from "../shared/island-map-schema.js";

const polygon = [
  [-288,-24],[-270,-57],[-248,-93],[-218,-126],[-165,-133],
  [-125,-137],[-125,-164],[-113,-189],[-96,-208],[8,-208],[24,-193],[24,-164],[24,-36],[72,-36],[72,-151],
  [174,-151],[174,-110],[220,-110],[220,-147],[257,-138],
  [274,-110],[284,-81],[297,-30],[305,21],[282,58],[248,83],
  [209,116],[208,139],[194,141],[187,120],[160,125],[89,125],[63,123],[59,66],[38,51],[-31,51],[-58,64],
  [-79,95],[-101,112],[-105,134],[-129,137],[-134,122],[-163,130],[-185,129],[-206,125],[-225,114],
  [-243,105],[-257,97],[-270,82],[-281,65],[-286,51],[-294,37],[-299,24],[-295,13],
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
road("north-quay","Northstar Quay","suburb",[[-116,-141],[-78,-141],[-24,-141],[12,-141],[12,-70],[11,-64],[8,-61],[4,-61],[-3,-64]]);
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
for(let i=0;i<5;i++) place("quay","northstar-wall-"+i,-94+i*25,-205,0,1.0);
place("ship","northstar-cargo-ship",-46,-223,0,1.48,38,-.42);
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
for(const [i,x,z] of [[1,68,101],[2,78,106],[3,81,97],[4,95,116],[5,101,109],[6,257,71],[7,268,65],[8,271,55],[9,-282,38],[10,-271,57],[11,-269,23],[12,-271,-39],[13,-260,-60]]) prop(i<6?"bush":"rust-shore-pine","breakwater-scrub-"+i,x,z,.7+i%3*.20,i+30);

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
// Reclaimed freight quays are intentionally square. Natural ground gets
// rounded points, little scalloped coves and a very shallow tidal inlet.
const islets = [
  [[[-463,203],[-449,189],[-428,174],[-405,169],[-374,164],[-344,158],[-301,159],
    [-254,160],[-215,156],[-158,149],[-82,147],[-62,161],[-51,175],[-43,193],
    [-42,220],[-48,250],[-57,267],[-65,282],[-56,301],[-46,317],[-39,346],
    [-37,387],[-42,407],[-47,431],[-55,449],[-77,464],[-111,471],[-151,472],
    [-187,473],[-204,469],[-218,462],[-232,459],[-246,459],[-260,463],[-269,469],
    [-286,476],[-314,479],[-340,477],[-362,470],[-387,468],[-410,462],
    [-432,450],[-451,434],[-466,416],[-475,394],[-478,377],[-470,365],[-461,359],
    [-460,349],[-467,338],[-477,329],[-483,309],[-483,286],[-478,266],[-470,250],
    [-465,241],[-466,231],[-472,222],[-472,212]]],
  [[[24,192],[42,173],[63,158],[102,154],[151,151],[208,154],[268,156],[308,160],
    [353,172],[377,177],[400,184],[421,195],[441,214],[455,231],[463,248],
    [466,269],[460,286],[461,301],[470,315],[478,333],[481,354],[477,374],
    [468,392],[459,407],[444,430],[421,452],[400,464],[379,471],[356,470],
    [338,473],[303,472],[267,468],[249,465],[226,456],[209,452],[191,453],
    [174,460],[157,469],[137,475],[112,475],[87,469],[63,454],[45,438],[31,417],
    [26,396],[21,366],[20,337],[23,303],[28,271],[21,233],[22,213]]],
];
const beachStrokes = [
  {radius:10.3,erase:false,points:[-271,468,-258,464,-245,458,-232,458,-219,463,-206,469,-195,473]},
  {radius:7.4,erase:false,points:[-470,217,-465,231,-465,242,-473,254]},
  {radius:10.2,erase:false,points:[167,465,181,455,195,452,211,452,225,456,238,462]},
  {radius:7.5,erase:false,points:[465,266,461,284,461,300,468,312]},
];
const crossing = {bridgeHeight:3.0,skipSidewalkAtBridge:true,poles:false,lampSpacing:27};
road("harrow-bridge","Union Viaduct","avenue",[[-114,101],[-116,122],[-120,147],[-125,180],[-125,210]],{...crossing,bridgeHeight:2.25});
road("east-bridge","Grayside Bridge","avenue",[[190,107],[199,129],[204,159],[204,211]],{...crossing,bridgeHeight:2.25});
// H-6 shares the existing Span crossing, but carries two lanes in each
// direction all the way from Harrow to the outer power-station boulevard.
road("cinder-bridge","H-6 Harbor Coast Expressway","parkway",
  [[-125,335],[-78,334],[-44,331],[0,327],[41,324],[97,324],[151,324],[204,324],
   [269,322],[333,326],[385,326],[442,326]],
  {...crossing,bridgeHeight:3.0,bridgeStyle:"teal",median:"grass_wide",sidewalk:"none",crosswalks:false,lampSpacing:39});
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
place("crane","cinder-saddle",-96,349,2.74,.84);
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
    const grove = ["rust-black-spruce","rust-blue-spruce","rust-balsam-fir","rust-tamarack"];
    const tree = i%3===0 ? "leafy" : grove[(j+(i%5===0 ? 1 : 0))%grove.length];
    prop(i%4===0?"bush":tree,"south-green-"+j+"-"+i,cx+Math.cos(t)*rr*sx,cz+Math.sin(t)*rr*sz,.75+i%5*.14,j*51+i);
  }
}

for(const [id,model,x,z,rotY] of [
  ["market-coupe","classicMuscle",-313,239,E],["harrow-delivery","cargoVan",-225,269,E],
  ["harrow-wagon","classicMuscle",-280,345,E],["intake-van","cargoVan",-389,383,E],
  ["construction-pickup","pickupTruck",-139,319,N],["cinder-dump","dumpTruck",-102,385,E],
  ["cinder-tow","towTruck",-109,259,0],["grayside-patrol","cargoVan",347,312,E],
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
  [5,"signcinder",-116,310,N,1.07],[6,"signcinder",-86,321,W,.91],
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

// Tiny entrances, not extra land. Each set has a different reason to get out
// of the car: commuting shortcuts, quiet water access, working yards or views.
const walkways = [];
const walk = (id,name,surface,width,points) => walkways.push({id,name,surface,width,points});
walk("canal-towpath","Old canal towpath","boardwalk",2.6,
  [[-214,175],[-196,167],[-174,161],[-151,159],[-140,160],[-132,166]]);
walk("signal-steps","Signal Box Cut","brick",2.1,
  [[-173,166],[-174,175],[-174,194],[-174,203],[-174,209],[-171,216]]);
walk("depot-shortcut","Depot shortcut","concrete",2.15,
  [[-133,176],[-136,183],[-136,191],[-136,197],[-136,203],[-132,208]]);
walk("clock-court","Clock Court walk","brick",2.35,
  [[-169,212],[-165,217],[-163,222],[-163,228],[-163,240],[-164,252],[-160,259],[-156,266]]);
walk("harrow-pocket","Harrow back court","concrete",1.65,
  [[-269,215],[-267,226],[-267,235],[-268,250],[-272,257],[-276,265],[-275,276]]);
walk("assembly-link","Assembly Court connector","brick",2.0,
  [[-301,255],[-307,258],[-318,256],[-332,254],[-341,249],[-345,245],[-352,243],[-363,243],[-371,252],[-379,265]]);
walk("west-overlook","West water overlook","gravel",2.15,
  [[-419,230],[-429,219],[-439,215],[-446,223],[-453,239],[-452,251],[-438,259]]);
walk("morrow-overlook","Morrow visitors’ trail","gravel",2.25,
  [[-411,405],[-424,407],[-430,416],[-421,428],[-400,441],[-375,447],[-355,447],[-348,433]]);
walk("cinder-cut","Cinder crew shortcut","gravel",1.85,
  [[-125,313],[-119,311],[-119,300],[-120,291],[-119,280],[-117,270]]);
walk("cinder-waterside","Scrap Slip footway","concrete",2.30,
  [[-80,233],[-71,227],[-65,210],[-65,192],[-73,179],[-88,169],[-107,168],[-117,181]]);
walk("east-canal","Grayside canal path","boardwalk",2.6,
  [[105,179],[125,171],[144,165],[169,166],[188,170],[196,179]]);
walk("east-shortcut","Birdcage Passage","brick",1.8,
  [[206,264],[212,267],[222,268],[233,269],[243,270],[249,272],[258,282],[269,279]]);
walk("shale-lookout","Shale Point waterside","gravel",2.6,
  [[247,431],[250,441],[266,450],[289,454],[310,456],[335,456],[357,453],[369,445]]);
walk("mill-path","Furnace workers’ shortcut","concrete",2.0,
  [[210,86],[225,91],[233,88],[241,78],[246,66]]);
walk("shift-cut","Night Shift cut-through","brick",2.0,
  [[-215,39],[-207,41],[-201,37],[-192,35],[-180,33]]);

// Sandy shoreline approaches branch off the street rather than dumping people behind fences.
walk("west-pocket-beach","Pocket Beach path","boardwalk",2.15,
  [[-448,240],[-452,235],[-458,234],[-463,235]]);
walk("morrow-sands","Morrow Sands access","boardwalk",2.65,
  [[-245,430],[-241,436],[-236,443],[-231,453]]);
walk("shale-sands","Shale Sands access","boardwalk",2.6,
  [[204,431],[199,436],[195,442],[195,449]]);
walk("reedwalk","Reedwalk salt-marsh deck","boardwalk",2.55,
  [[-437,352],[-443,354],[-452,352],[-457,344],[-461,334],[-464,329]]);
// Three tiny beaches and a rough salt marsh, set back from the commercial quay.
place("beachhut","morrow-sands-hut",-221,449,0,.80,77);
place("beachhut","shale-sands-hut",207,441,0,.75,83);
place("beachhut","west-pocket-hut",-459,251,W,.64,88);
place("marshhut","reedwalk-hide",-453,330,W,.82,41);
for(const [id,x,z,r] of [
  ["morrow", -246,451,0],["shale",185,446,0],["pocket",-461,242,W],
])place("brightshade","beach-umbrellas-"+id,x,z,r,.99,18);
for(const [id,x,z,r,s] of [
 ["morrow",-225,456,.36,.67],["shale",181,451,-.24,.7],["west",-467,247,-.19,.61],
 ["reedwalk",-463,335,.28,.73],["wetland",-472,373,.48,.54],["point",454,280,-.21,.74],
])place("driftwood","driftwood-"+id,x,z,r,s,36);
for(const [id,x,z,r,s] of [
 ["sands",-238,448,E,.7],["shale",201,447,N,.76],["salt", -449,340,E,.84],
 ["pocket",-457,227,W,.70],
])place("bench","shore-bench-"+id,x,z,r,s);
for(const [id,x,z,r,s] of [[1,-239,437,0,.75],[2,199,438,0,.75],[3,-442,354,W,.78]]){
  place("rustgate","shore-marker-"+id,x,z,r,s,id+16);
}
for(const [j,cx,cz,rx,rz] of [[1,-476,331,9,13],[2,-468,343,11,8],[3,-468,356,10,10],
  [4,-475,366,10,5],[5,-471,379,7,10],[6,-460,380,8,10],[7,-455,362,10,6],
  [8,-462,324,9,5],[9,-472,312,5,6],[10,465,303,5,9],[11,458,273,4,7]]){
  for(let i=0;i<7;i++){
    const a=i*2.399963+j*.7, off=Math.sqrt((i+.6)/7);
    const x=cx+Math.cos(a)*rx*off,z=cz+Math.sin(a)*rz*off, e=.74+(i%5)*.12;
    prop("rust-reed","reed-"+j+"-"+i,x,z,e,7500+j*17+i);
    if(!onCustomLand(x,z,.12,{polygon,islets}))objects.at(-1).pos[1]=-.27;
  }
}

// Landmarks visible from the approach, and distinct signs at motorway speeds.
place("water-tower","harrow-water-tower",-305,394,0,1.06,51);
place("express-gantry","west-express-sign",-89,334,E,1.0,21);
place("express-gantry","east-express-sign",69,324,W,1.0,22);
place("express-gantry","plant-express-sign",297,324,E,1.0,23);
place("bill-coast","billboard-coast",-70,321,.72,1.02,6);
place("bill-sands","billboard-sands",112,337,N,.91,8);
place("bill-cargo","billboard-cargo",237,312,N,1.02,9);
place("bill-diner","billboard-main-road",-135,12,0,.90,14);
place("mast","tower-service-light",-315,389,0,.90,22);
place("lotwork","water-tower-pad",-305,394,0,1.05,61);
place("bench","tower-view-bench",-309,407,0,.82);
place("signharrow","water-tower-lot-sign",-299,404,E,.84,69);
walk("water-tower-cut","Water Tower stairs walk","concrete",2.44,
  [[-313,417],[-311,411],[-302,411],[-292,404],[-291,392],[-291,383],[-294,380],[-308,380],[-318,381]]);
// The two mascots belong to very different roadside diners.
place("gator-diner","miss-gator-diner",-194,449,N,1.06,12);
place("panther-diner","velvet-panther-diner",87,186,0,1.06,18);
place("diner-canopy","gator-car-hop",-173,435,E,.89,22);
place("diner-canopy","velvet-car-hop",112,194,0,.89,23);
place("diner-flags","gator-sands-flags",-193,463,0,1.02,16);
place("diner-flags","panther-entrance-flags",73,198,N,.81,19);
place("tidecut","harrow-tide-cut",-199,221,N,.92,11);
place("eels","morrow-eel-shop",-226,437,0,.83,17);
place("run-shoes","birdcage-switchback-shoes",243,244,0,.93,21);
place("souvenir","shale-postcard-boat",183,441,0,.76,29);
for(const [i,k,x,z,r,scale] of [
 [1,"terrace",-198,435,0,1.10],[2,"terrace",-190,458,0,1.03],[3,"terrace",-174,443,E,.88],
 [4,"terrace",86,196,0,1.10],[5,"terrace",105,199,0,.96],[6,"terrace",72,191,E,.87],
 [7,"lotstripe",-170,434,E,.84],[8,"lotstripe",111,194,0,.84],[9,"lotstripe",74,203,0,.70],
 [10,"bistro",-189,460,0,.9],[11,"bistro",-180,455,E,.92],[12,"bistro",76,195,E,.80],
 [13,"planter",-183,435,0,.91],[14,"planter",-182,462,N,.86],[15,"planter",95,201,0,1],
 [16,"planter",101,191,E,.87],[17,"bench",-179,448,W,.76],[18,"bench",69,188,0,.82],
])place(k,"mascot-lot-"+i,x,z,r,scale,31+i);
walk("panther-plaza","Velvet Panther court","brick",2.8,
  [[70,209],[73,205],[76,202],[84,200],[94,200],[105,202],[116,201]]);
walk("gator-beach-cut","Miss Gator’s Beach Cut","boardwalk",2.65,
  [[-222,452],[-214,454],[-211,446],[-210,439],[-200,437],[-187,437],[-181,434]]);
for (const [id,model,x,z,rotY] of [
  ["gator-convertible","redConvertible",-173,437,E],["gator-pickup","pickupTruck",-167,440,E],
  ["panther-muscle","classicMuscle",108,194,0],["panther-coupe","silverLuxurySedan",114,196,0],
])objects.push({id:"rh-vehicle-"+id,source:"added",name:id.replaceAll("-"," "),
  category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY,scale:1});

// The hero route from the viaduct: a workday square, towpath and solid doors
// at ground level. The old clock and signal box are small discoveries on foot.
place("cornerhall","canal-rooms",-151,221,N,.92,86);
place("stepshop","half-light-records",-181,219,N,.74,32);
place("signalbox","canal-signal-box",-184,171,E,.94,15);
place("lookout","clock-four",-160,237,W,1.05,11);
place("payphone","clock-court-payphone",-170,243,E,.90,9);
place("fishhut","off-the-hook",-196,174,N,.97,13);
place("taproom","third-shift",-102,251,W,.81,30);
place("kiosk","herring-rolls",-152,173,N,1.01,5);
place("mural","old-towpath-mural",-162,176,W,.91,16);
place("planter","canal-waiting-garden",-147,179,0,1.17);
place("rooftop","canal-room-tank",-151,221,0,.88,12,11.2);
for(const [id,x,z,r,s] of [
  ["watchers",-202,168,0,1],["north-steps",-168,166,N,.86],["clock-seat",-160,245,W,.85],
  ["depot-seat",-148,203,0,.94],["canal-rooms-seat",-160,215,N,.87],["lookout-seat",-443,229,W,1],
])place("bench","bench-"+id,x,z,r,s);
for(const [id,x,z,r,s] of [
  ["signal-gate",-174,183,N,.91],["station-entry",-193,169,0,.93],["clock-cut",-164,250,0,.89],
])place("rustgate","walk-"+id,x,z,r,s,11);
for(const [id,x,z,r,s] of [
  ["clock-apron",-157,235,E,.75],["canal-parcel",-156,227,0,.91],["signal-verge",-176,188,E,.8],
  ["bait-shop-side",-203,174,0,.80],["canal-entry",-135,175,E,.68],["half-light-load",-193,223,E,.75],
  ["shift-curb",-104,254,E,.84],["bus-turn",-157,201,0,.86],
])place("lotwork","patch-"+id,x,z,r,s);
for(const [i,x,z,r,s] of [[1,-179,163,0,.55],[2,-198,168,0,.62],[3,-154,157,0,.59],
  [4,-133,169,E,.63],[5,-170,200,0,.71],[6,-154,216,0,.65],[7,-107,264,E,.7]])place("bollards","street-bollard-"+i,x,z,r,s);
for(const [i,x,z,r,s] of [[1,-185,224,0,.77],[2,-145,225,E,.72],[3,-110,250,E,.88],
  [4,-150,185,N,.77],[5,-190,173,W,.79]])place("servicebin","street-bin-"+i,x,z,r,s);

// Secondary neighborhoods borrow the same palette, but not the same buildings.
place("fishhut","grayside-bait-locker",151,174,N,.80,27);
place("fishhut","shale-water-kiosk",293,444,0,.86,31);
place("lookout","morrow-wall-clock",-382,397,W,.73,13);
place("stepshop","birdcage-radio",214,258,0,.7,17);
place("taproom","lockhouse-canteen",245,-16,0,.73,37);
place("signalbox","scrap-slip-watch", -56,204,E,.74,59);
place("payphone","morrow-visitors-phone",-402,396,N,.71,10);
place("payphone","asphalt-alley-phone",225,271,0,.74,21);
place("payphone","shale-tank-phone",281,446,E,.74,23);
place("payphone","furnace-service-phone",223,85,N,.76,26);
place("bench","assembly-courtyard-rest",-347,258,W,.82);
place("bench","shale-outlook-bench",289,452,0,.96);
place("bench","birdcage-rest",241,274,E,.75);
place("bench","morrow-visitors-rest",-424,422,W,.87);
place("bench","grayside-outlook",160,167,N,.97);
place("planter","morrow-front-garden",-381,391,0,1.1);
place("planter","east-passage-garden",252,280,0,.87);
place("planter","cinder-field-garden",-95,230,E,.87);
place("planter","harrow-square-garden",-347,253,0,1.12);
place("mural","birdcage-backwall",233,273,N,.75,17);
place("mural","shale-worker-wall",304,447,0,.87,19);
place("rustgate","walk-morrow-cut",-421,411,.45,.83,18);
place("rustgate","walk-birdcage",247,276,W,.86,9);
place("rustgate","walk-shale",284,452,E,.91,12);
place("bollards","quay-ped-bollards",142,165,0,.71);
place("wreck","shale-backwater-shell",311,448,N,.63,36);
place("wreck","cinder-canalside-shell",-74,214,.3,.66,42);
place("rooftop","harrow-tank-west",-339,234,0,.98,14,19.52);
place("rooftop","morrow-water-tank",-411,341,0,.89,13,14.6);
place("rooftop","icewater-roof",197,-27,0,.91,21,8.65);

// Two small higher-end addresses, deliberately bounded by their old freight
// neighbors. Original grades, streets and industrial lots stay in charge.
walk("slip-house-court","Slip House frontage","brick",2.7,
  [[212,181],[218,178],[226,174],[238,172],[248,174],[258,179],[266,186]]);
walk("foundry-court","Foundry Design passage","brick",2.2,
  [[-113,200],[-107,201],[-98,202],[-90,202],[-83,197],[-77,188],[-77,181]]);
place("sliphouse","slip-house",230,185,N,1.0,4);
place("studio","maris-atelier",256,189,N,.94,6);
place("showroom","foundry-design",-97,191,0,1.02,8);
place("art","foundry-sculpture",-108,192,E,.87,12);
place("art","slip-house-sculpture",244,183,0,.78,12);
for(const [id,x,z,r,s] of [
  ["slip-a",223,173,.05,.91],["slip-b",234,173,-.09,1.04],["slip-c",248,179,0,.92],
  ["design-a",-99,206,N,.91],["design-b",-91,207,N,.84],
])place("bistro","terrace-"+id,x,z,r,s);
for(const [id,x,z,r,s] of [
  ["slip-a",224,175,0,1.04],["slip-b",241,178,0,1.08],["maris",254,180,0,.94],
  ["design-a",-103,200,0,1.08],["design-b",-86,200,E,.89],["design-c",-105,185,0,.80],
])place("terrace","stone-"+id,x,z,r,s);
for(const [id,x,z,r,s] of [
  ["slip-a",222,170,.12,.88],["slip-b",234,170,0,.88],["slip-c",246,172,-.16,.81],
  ["design", -96,183,0,.94],
])place("glassrail","rail-"+id,x,z,r,s);
for(const [id,x,z,r,s] of [
  ["slip-a",218,175,.40,.94],["slip-b",238,176,E,.84],["slip-c",253,177,W,.88],
  ["slip-d",266,190,0,.88],["design-a",-107,205,0,.86],["design-b",-87,192,E,.89],
])place("planter","terrace-planter-"+id,x,z,r,s);
for(const [id,x,z,r,s] of [
 ["slip-a",215,171,0,.85],["slip-b",245,175,E,.86],["slip-c",256,175,0,.87],
 ["design", -85,185,E,.79],
])place("bench","court-bench-"+id,x,z,r,s);

// Working and higher-end cars are part of the same usable vehicle registry.
place("lotstripe","slip-house-layby",234,198,0,.83);
place("lotstripe","atelier-layby",259,201,0,.72);
place("lotstripe","design-layby",-103,184,0,.61);
for(const [id,model,x,z,rotY] of [
  ["slip-house-sedan","silverLuxurySedan",235,198,E],["maris-cabrio","redConvertible",257,199,E],
  ["foundry-design-coupe","silverLuxurySedan",-100,180,E],
  ["cinder-hauler","dumpTruck",-101,307,E],["furnace-shift-van","cargoVan",209,51,E],
  ["shale-parts-el-camino","elCamino",362,438,E],
])objects.push({id:"rh-vehicle-"+id,source:"added",name:id.replaceAll("-"," "),
  category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY,scale:1});

// Tinwater: small private plots, shared lane and a few older trailers
// just beyond the original tow yard. None of it is a generic fill grid.
road("tinwater-lane","Tinwater Trailer Court","alley",
  [[-385,220],[-386,208],[-397,203],[-414,202],[-426,204],[-432,209]],
  {poles:false,lampSpacing:28,sidewalk:"none"});
const trailers=[
  ["tinwater-a",-425,192,0,.87],["tinwater-b",-411,190,.05,.87],
  ["tinwater-c",-397,190,N,.90],["tinwater-d",-378,191,-.07,.90],
  ["tinwater-e",-419,213,N,.83],["tinwater-f",-401,217,N,.84],
  ["tow-a",-281,-10,0,.77],["tow-b",-276,18,0,.86],["tow-c",-275,36,E,.78],
];
trailers.forEach(([id,x,z,r,s],i)=>place("trailer-home",id,x,z,r,s,81+i));
place("tinwater-blue","tinwater-laundry",-369,208,0,.86,91);
place("payphone","tinwater-payphone",-392,213,W,.68,15);
place("servicebin","tinwater-bins",-431,215,0,.87,40);
place("kiosk","tinwater-court-mail",-381,203,E,.89,41);
for(const [i,x,z,r,s] of [
 [1,-425,199,0,.88],[2,-412,197,0,.86],[3,-393,198,0,.91],[4,-382,198,0,.95],
 [5,-422,208,0,.82],[6,-406,211,0,.90],[7,-280,-4,0,.68],[8,-271,13,E,.71],
 [9,-269,36,E,.68],
])place("porch-walk","tinwater-driveway-"+i,x,z,r,s,110+i);
for(const [i,x,z,r,s] of [
 [1,-418,187,N,.81],[2,-385,186,0,.74],[3,-410,217,N,.78],[4,-270,25,E,.76],
 [5,-275,-16,0,.69],[6,-371,200,N,.69],
])place("bench","tinwater-bench-"+i,x,z,r,s);
walk("tinwater-cut","Tinwater to the bluff","gravel",1.95,
  [[-422,201],[-427,198],[-432,194],[-438,196],[-443,204],[-446,214]]);
for(const [id,model,x,z,rotY] of [
 ["tinwater-pickup","pickupTruck",-410,196,E],["tinwater-hatch","redHatchback",-416,197,E],
 ["tow-court-wagon","elCamino",-275,26,E],
])objects.push({id:"rh-vehicle-"+id,source:"added",name:id.replaceAll("-"," "),
 category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY,scale:1});

// Lay out small sets of actual parcel edges. Cut breaks where a fence would
// cross a public footway, a junction, a driveway or an occupied structure.
road("northstar-deepwater","Northstar Deepwater Terminal Road","suburb",
  [[12,-141],[12,-169],[9,-183],[-23,-182],[-53,-181],[-84,-181],[-103,-171],[-110,-152],[-116,-141]],
  {sidewalk:"none",poles:false,lampSpacing:32});
function addParcelEdges() {
  const terrain={polygon,islets};
  const lanes=paths.flatMap(r=>r.points.slice(1).map(([x,z],i)=>{
    const [a,b]=r.points[i],dx=x-a,dz=z-b;
    return [a,b,dx,dz,dx*dx+dz*dz,getRoadTypeSpec(r.type).width*.5+(r.sidewalk==="none"?.48:1.07)];
  }));
  const walks=walkways.flatMap(w=>sampleWalkway(w.points,1.05).map(([x,z])=>[x,z,w.width*.5+.92]));
  const buildings=objects.flatMap(o=>{
    const a=HARBOR_ASSETS[o.assetType.slice(9)];
    if(!a||a.flat||a.kind==="wall"||a.kind==="fence")return [];
    return [[o.pos[0],o.pos[2],Math.cos(o.rotY),Math.sin(o.rotY),a.w*o.scale/2+.41,a.d*o.scale/2+.41]];
  });
  const driveways=objects.filter(o=>o.assetType.startsWith("car:")).map(o=>[o.pos[0],o.pos[2]]);
  const order=[
    ["lot-pickets",[[-434,187],[-423,184],[-415,184]]],
    ["lot-pickets",[[-411,183],[-404,182],[-392,183]]],
    ["lot-pickets",[[-389,185],[-386,187],[-372,187],[-371,197]]],
    ["lot-pickets",[[-432,190],[-431,195]]],
    ["lot-pickets",[[-419,185],[-418,194],[-421,198]]],
    ["lot-pickets",[[-404,184],[-404,195]]],
    ["lot-pickets",[[-414,208],[-413,216],[-420,220],[-431,219]]],
    ["lot-pickets",[[-406,213],[-406,222],[-393,224]]],
    ["lot-wire",[[-435,184],[-428,180],[-412,178],[-402,179]]],
    ["lot-wire",[[-278,-22],[-271,-23],[-254,-22]]],
    ["lot-wire",[[-253,-21],[-239,-20],[-229,-22],[-214,-25]]],
    ["lot-pickets",[[-284,16],[-283,23],[-285,36]]],
    ["lot-pickets",[[-269,21],[-269,32],[-267,44]]],
    ["lot-wall",[[-329,401],[-329,416],[-316,419]]],
    ["lot-hedge",[[-317,376],[-313,375],[-299,376]]],
    ["lot-hedge",[[-329,397],[-323,393],[-319,390]]],
    ["lot-hedge",[[-316,415],[-299,415],[-292,411],[-284,407]]],
    ["lot-wall",[[-296,399],[-296,390],[-284,389]]],
    ["lot-wall",[[-347,230],[-328,230],[-317,232]]],
    ["lot-hedge",[[-358,248],[-348,246],[-336,245],[-324,242]]],
    ["lot-pickets",[[-350,275],[-337,274],[-322,274],[-314,272]]],
    ["lot-wall",[[-361,298],[-356,310],[-351,312],[-339,313]]],
    ["lot-hedge",[[-348,315],[-334,318],[-320,325],[-308,328]]],
    ["lot-pickets",[[-282,295],[-272,294],[-257,294],[-246,296]]],
    ["lot-hedge",[[-287,330],[-269,329],[-255,329],[-250,323]]],
    ["lot-wall",[[-205,244],[-187,243],[-174,245]]],
    ["lot-hedge",[[-158,243],[-153,250],[-157,259],[-154,264]]],
    ["lot-wire",[[-430,370],[-425,380],[-416,386],[-403,387]]],
    ["lot-wall",[[-397,393],[-387,395],[-378,397],[-368,404]]],
    ["lot-wire",[[-440,380],[-435,393],[-426,401]]],
    ["lot-hedge",[[-426,435],[-415,440],[-399,445],[-379,451]]],
    ["lot-hedge",[[-223,446],[-218,439],[-213,437]]],
    ["lot-wall",[[-207,457],[-199,464],[-179,462],[-173,453]]],
    ["lot-pickets",[[-212,440],[-212,449],[-211,456]]],
    ["lot-hedge",[[-174,422],[-173,430],[-167,444],[-159,452]]],
    ["lot-wall",[[72,169],[85,169],[101,172]]],
    ["lot-hedge",[[70,178],[68,189],[68,202],[73,206]]],
    ["lot-wall",[[103,179],[112,181],[116,187],[116,192]]],
    ["lot-hedge",[[114,201],[121,203],[136,204],[142,200]]],
    ["lot-pickets",[[120,230],[132,230],[144,234],[151,237]]],
    ["lot-hedge",[[128,252],[139,250],[152,249],[166,250]]],
    ["lot-pickets",[[155,282],[166,282],[181,285],[190,284]]],
    ["lot-pickets",[[218,251],[229,250],[243,251],[257,251]]],
    ["lot-hedge",[[230,290],[244,290],[253,290],[264,290]]],
    ["lot-wire",[[292,305],[304,314],[322,316]]],
    ["lot-wire",[[357,315],[370,316],[389,317],[403,317]]],
    ["lot-wire",[[426,292],[430,301],[431,310],[432,320]]],
    ["lot-wire",[[288,381],[303,383],[318,383],[330,383]]],
    ["lot-wall",[[214,177],[218,179],[220,184]]],
    ["lot-hedge",[[245,190],[249,199],[262,203],[268,197]]],
    ["lot-wire",[[-175,302],[-171,314],[-168,326]]],
    ["lot-wire",[[-104,371],[-99,379],[-95,391]]],
    ["lot-wire",[[-85,214],[-79,215],[-69,220]]],
    ["lot-wire",[[-98,-171],[-86,-169],[-75,-169]]],
    ["lot-wire",[[-28,-171],[-14,-169],[-6,-164],[-5,-156]]],
  ];
  const canFence=(x,z)=>{
    if(!onCustomLand(x,z,.58,terrain) || walks.some(([u,v,w])=>Math.hypot(x-u,z-v)<w) ||
      driveways.some(([u,v])=>Math.hypot(x-u,z-v)<3.15))return false;
    if(buildings.some(([u,v,c,s,w,d])=>Math.abs((x-u)*c-(z-v)*s)<w&&Math.abs((x-u)*s+(z-v)*c)<d))return false;
    for(const [a,b,dx,dz,ll,w] of lanes){
      const t=Math.max(0,Math.min(1,ll?((x-a)*dx+(z-b)*dz)/ll:0));
      if(Math.hypot(x-a-dx*t,z-b-dz*t)<w)return false;
    }
    return true;
  };
  for(const [i,[kind,points]] of order.entries())for(let j=1;j<points.length;j++){
    const [x,z]=points[j-1],[u,v]=points[j],dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
    const count=Math.ceil(len/(HARBOR_ASSETS[kind].w*.96));
    for(let k=0;k<count;k++){
      const a=k/count,b=(k+1)/count, mid=(a+b)/2;
      if([a,(a+mid)/2,mid,(mid+b)/2,b].some(t=>!canFence(x+dx*t,z+dz*t)))continue;
      place(kind,"parcel-edge-"+i+"-"+j+"-"+k,x+dx*mid,z+dz*mid,Math.atan2(-dz,dx),
        (len/count-.10)/HARBOR_ASSETS[kind].w,410+i*37+j+k*7);
    }
  }
}
addParcelEdges();

// Zoned, irregular plantings. Reserve road shoulders, trail space and doors.
// Palette and size are controlled per pocket instead of scattering one tree
// mesh uniformly across the entire island.
const vergeTerrain={polygon,islets};
const walkwayBuffers=walkways.flatMap(w=>sampleWalkway(w.points,1.8).map(([x,z])=>[x,z,w.width*.5+.44]));
const roadsForPlanting=paths.flatMap(r=>r.points.slice(1).map(([x,z],i)=>{
  const [a,b]=r.points[i],dx=x-a,dz=z-b;
  return [a,b,dx,dz,dx*dx+dz*dz,getRoadTypeSpec(r.type).width*.5+(r.sidewalk==="none"?.7:1.95)];
}));
const lotsForPlanting=objects.flatMap(o=>{
  const spec=HARBOR_ASSETS[o.assetType.slice(9)];
  if(!spec||spec.flat)return [];
  const [x,,z]=o.pos;
  return [[x,z,Math.cos(o.rotY),Math.sin(o.rotY),spec.w*o.scale*.5+.85,spec.d*o.scale*.5+.89]];
});
const planted=objects.filter(o=>o.category==="foliage").map(o=>[o.pos[0],o.pos[2],o.assetType==="bush"?.64:1.45]);
function placeGreen(key,x,z,scale,seed) {
  const size=key==="rust-oak"?2.0: key==="rust-poplar"?1.3:key==="rust-scrub"?.75:.4;
  const radius=scale*size;
  if(!onCustomLand(x,z,radius+.25,vergeTerrain))return false;
  if(walkwayBuffers.some(([a,b,w])=>Math.hypot(a-x,b-z)<w+radius*.57))return false;
  for(const [a,b,dx,dz,len,half] of roadsForPlanting){
    const t=Math.max(0,Math.min(1,len?((x-a)*dx+(z-b)*dz)/len:0));
    if(Math.hypot(x-a-dx*t,z-b-dz*t)<half+radius*.65)return false;
  }
  for(const [a,b,c,s,w,d] of lotsForPlanting){
    const dx=x-a,dz=z-b;
    if(Math.abs(c*dx-s*dz)<w+radius && Math.abs(s*dx+c*dz)<d+radius)return false;
  }
  if(planted.some(([a,b,s])=>Math.hypot(a-x,b-z) < s+radius*.76))return false;
  prop(key,"finish-green-"+seed,x,z,scale,seed);
  planted.push([x,z,radius]);
  return true;
}
const pockets=[
  ["oak",-170,176,7,18,9],["poplar",-148,170,5,5,11],["scrub",-177,180,11,24,10],
  ["oak",-168,246,6,13,10],["poplar",-151,253,7,12,13],["scrub",-168,244,12,16,17],
  ["oak",-349,257,8,25,9],["poplar",-263,258,9,12,12],["scrub",-350,255,14,32,9],
  ["oak",-429,233,7,21,13],["scrub",-446,227,14,15,22],
  ["oak",-390,440,14,43,15],["scrub",-344,445,16,45,20],["poplar",-210,439,11,40,13],
  ["scrub",-116,282,17,32,30],["poplar",-80,217,8,13,31],["scrub",-87,195,16,27,24],
  ["oak",154,185,12,49,18],["scrub",170,171,16,49,8],["oak",236,179,7,28,11],["scrub",-92,194,8,14,8],["poplar",246,181,10,34,13],
  ["oak",232,272,9,28,23],["scrub",242,284,12,29,18],["oak",143,339,10,21,18],
  ["scrub",422,341,15,20,22],["tuft",317,299,14,39,20],["scrub",267,446,21,38,16],
  ["oak",306,450,8,42,15],["scrub",388,443,17,32,15],
  ["oak",-183,93,11,19,10],["scrub",-231,89,12,23,18],["tuft",-141,-25,17,31,15],
  ["scrub",-228,-61,19,20,17],["poplar",116,98,7,22,16],["tuft",176,77,17,40,22],
  ["scrub",266,-105,14,14,23],["tuft",-73,-126,16,31,18],
  ["oak",-321,399,22,47,27],["poplar",-291,411,16,29,19],["scrub",-324,412,22,36,14],
  ["tuft",-311,397,18,37,21],["oak",-419,188,12,37,14],["scrub",-402,198,18,33,11],
  ["oak",-433,234,12,19,26],["scrub",-456,357,27,18,30],["oak",-444,365,14,11,23],
  ["tuft",-466,374,22,16,20],["oak",-209,448,12,39,19],["scrub",-204,437,15,35,17],
  ["oak",90,187,12,41,18],["scrub",87,201,20,43,13],["tuft",72,205,16,18,18],
  ["oak",155,414,14,25,21],["scrub",181,433,18,38,19],["poplar",183,291,15,34,13],
  ["oak",143,267,14,25,12],["scrub",240,255,15,26,18],["tuft",255,283,18,21,15],
  ["oak",-274,27,11,15,16],["scrub",-275,13,13,14,31],["tuft",-254,-29,19,23,14],
  ["oak",-118,279,10,16,20],["scrub",-111,349,12,28,18],["scrub",291,408,17,23,29],
  ["poplar",372,407,12,25,21],["tuft",292,307,18,30,21],

];
for(const [j,[style,cx,cz,qty,sx,sz]] of pockets.entries()){
  let count=0;
  for(let i=0;i<qty*3 && count<qty;i++){
    const a=i*2.399963+j*.73, radius=Math.sqrt((i+.65)/(qty*3));
    const scale=.57+(i*13%19)*.046;
    if(placeGreen("rust-"+style,cx+Math.cos(a)*radius*sx,cz+Math.sin(a)*radius*sz,scale,1100+j*150+i))count++;
  }
}

// The new deepwater apron is an extension of Northstar, not a second stranded port.
place("deepwater","deepwater-dispatch",-94,-158,0,.81,14);
place("dockstack","terminal-blue-stack",-81,-194,0,1.01,59);
place("dockstack","terminal-ruby-stack",-53,-195,N,1.04,65);
place("dockstack","terminal-amber-stack",-25,-195,0,1.0,67);
place("dockreefer","terminal-white-reefers",0,-195,0,.91,57);
place("dockreefer","terminal-lower-reefers",-63,-167,N,.98,31);
place("dockstack","terminal-marshalling-stack",-37,-166,0,.88,33);
place("docktanks","terminal-tank-containers",-12,-163,N,.95,31);
place("dockcrates","terminal-flat-rack",-13,-174,N,.83,77);
place("docklift","terminal-stacker",-37,-173,.81,.87,45);
place("docklift","terminal-waterside-stacker",-82,-201,E,.74,58);
place("gantry","deepwater-gantry-west",-72,-201,0,.94,44);
place("gantry","deepwater-gantry-east",-29,-201,0,.99,52);
for (const [i,x,z,r,scale] of [
  [1,-85,-200,0,1.18],[2,-56,-199,0,1.20],[3,-23,-200,0,1.20],[4,9,-196,0,.83],
  [5,-78,-176,0,1.16],[6,-46,-177,0,1.13],[7,-15,-172,0,1.02],[8,-97,-161,E,.82],
  [9,-75,-163,0,1.05],[10,-48,-164,0,1.08],[11,-20,-164,0,.85],
])place("lotwork","deepwater-pad-"+i,x,z,r,scale,23+i);
for (const [i,x,z] of [[1,-98,-198],[2,-65,-187],[3,-39,-188],[4,-8,-189],
  [5,-78,-170],[6,-22,-168]])place("mast","deepwater-yard-light-"+i,x,z,0,1.05);
for (const [i,x,z,r,scale] of [[1,-98,-187,E,.66],[2,-93,-188,E,.66],[3,-69,-175,0,.71],
  [4,-40,-167,0,.78],[5,-4,-165,E,.76]])place("fence","deepwater-short-fence-"+i,x,z,r,scale);
for (const [id,model,x,z,rotY] of [
 ["deepwater-semi","semiTruck",-54,-174,E],["deepwater-yard-van","cargoVan",-87,-171,E],
 ["deepwater-rig","dumpTruck",-24,-172,E],["deepwater-gate-van","cargoVan",-97,-149,E],
])objects.push({id:"rh-vehicle-"+id,source:"added",name:id.replaceAll("-"," "),
 category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY,scale:1});

// Decorative security in the game world. Public streets, adjoining paths,
// and the power station's usable arrival stay on the outside of the fence.
function secureRun(id,points) {
  const panels=[["security-panel",8.8],["security-panel-mid",6],["security-panel-short",4.2]];
  let n=0;
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i],dx=u-x,dz=v-z,distance=Math.hypot(dx,dz);
    let candidate=null;
    for(const [key,w] of panels){
      const pieces=Math.max(1,Math.round(distance/w)),scale=distance/(pieces*w);
      const score=Math.abs(1-scale)+pieces*.018;
      if(!candidate||score<candidate.score)candidate={key,pieces,scale,score};
    }
    for(let j=0;j<candidate.pieces;j++){
      const a=(j+.5)/candidate.pieces;
      place(candidate.key,"security-"+id+"-"+n++,x+a*dx,z+a*dz,Math.atan2(-dz,dx),candidate.scale,19+j);
    }
  }
}
// The fenced rectangle is inside the lookout's walking loop.
secureRun("water-station",[[-307.8,404],[-315.2,404],[-315.2,383.4],[-294.7,383.4],[-294.7,404],[-302.2,404]]);
place("security-gate","water-works-service-gate",-305,404,0,1,29);
place("water-fence-sign","water-works-notice",-311.5,404.26,0,.92,57);

// Grayside has two lots, on opposite sides of H-6. The driveway at the
// north site is left open between the service gates and staffed gatehouse.
secureRun("plant-west",[[326.2,315],[283,315],[283,247],[310,246],[333,241],[358,245],[386,246.5]]);
secureRun("plant-east",[[386,246.5],[409,254],[427,261],[435.3,276],[433.4,303],[428.7,315],[341.2,315]]);
place("security-gate","plant-west-sliding-gate",324,315,0,.79,47);
place("security-gate","plant-east-sliding-gate",343.5,315,0,.82,48);
place("station-fence-sign","plant-north-notice",355,315.38,0,.95,61);

secureRun("plant-south",[[348,339],[379,339],[408,339],[422,342],[420,359.5],[413,363],
  [375,363],[340,363],[339.5,353],[339.5,346]]);
place("security-gate","plant-annex-service-gate-west",341.625,344.25,Math.atan2(7,8.5),.98,52);
place("security-gate","plant-annex-service-gate-east",345.875,340.75,Math.atan2(7,8.5),.98,53);
place("station-fence-sign","plant-south-notice",369,338.6,Math.PI,.90,63);


// Use the existing editor civic kit so these recognizable public anchors
// stay editable with the same tool as the other islands.
function civic(key,id,name,x,z,rotY,scale,seed){
  objects.push({id:"rh-"+id,source:"added",name,category:"building",assetType:"house:"+key,
    seed,pos:[x,0,z],rotY,scale,pad:{mode:"hidden"}});
}
civic("hospital","rust-harbor-hospital","Rust Harbor Hospital",135,192,0,2.05,9002);
civic("policeStation","rust-harbor-police","Rust Harbor Central Police Station",-33,16,N,1.85,9001);
civic("fireStation","rust-harbor-fire","Rust Harbor Fire Station 03",281,23,N,2.05,9003);
place("civic-hospital-sign","hospital-directory",123,199,0,.95,51);
place("civic-police-sign","police-directory",-44,9,N,.94,52);
place("civic-fire-sign","fire-directory",289,11,N,.88,53);
place("lotwork","hospital-entry-apron",136,201,0,.90,41);
place("lotstripe","hospital-visitor-parking",154,193,E,.72,42);
place("lotwork","police-front-apron",-33,11,0,.66,41);
place("lotstripe","police-parking",-48,17,E,.75,43);
place("lotwork","station-03-drive",281,12,E,.70,44);
place("bench","hospital-waiting-bench",145,201,0,.85,21);
place("mast","hospital-forecourt-light",150,195,0,.87,51);
for (const [id,model,x,z,rotY] of [
  ["hospital-ambulance","ambulance",149,200,E],
  ["central-police-cruiser","policeCruiser",-47,15,E],
  ["fire-station-engine","fireTruck",281,9,N],
])objects.push({id:"rh-vehicle-"+id,source:"added",name:id.replaceAll("-"," "),
  category:"car",assetType:"car:"+model,seed:1,pos:[x,.06,z],rotY,scale:1});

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
  terrain:{halfLen:316,halfWidth:140,bridgeExtent:350,polygon,islets,elevationZones,walkways,beachStrokes,marshTint:[-474,351,28,51]},roads:{paths},objects};
const validated=validateIslandMap(draft,RUST_HARBOR_ID);
if(!validated.ok) throw new Error(validated.errors.join("\n"));
const normalized=normalizeIslandMap(draft,RUST_HARBOR_ID);
// Keep a readable structural header, then one authored prop per line:
// avoids shipping hundreds of kilobytes of indentation to browser players.
const rows=normalized.objects.map(entry=>"    "+JSON.stringify(entry)).join(",\n");
const serialized=JSON.stringify({...normalized,objects:[]},null,2)
  .replace('"objects": []','"objects": [\n'+rows+'\n  ]');
writeFileSync(new URL("../data/island-maps/rust-harbor-3.json",import.meta.url),serialized+"\n");
