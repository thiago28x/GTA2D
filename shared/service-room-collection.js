import {serviceRoom,serviceProp as p,zone,segment as wall} from './service-room-layout.js';
const q=Math.PI/2,pi=Math.PI;
const lights=(w,d)=>[-w*.28,w*.28].map(x=>p('wallSconce',x,-d/2+.12,0,{y:2.25,w:.22,d:.18,h:.37,color:'#ffe7b5'}));
export const collectionMuseumRoom=serviceRoom({
  furnitureLayoutId:'collectionMuseum',
  label:'Aster Coast Museum',width:11.7,depth:8.8,wallHeight:3.3,entryWidth:2.1,style:'gallery',previewElevation:.9,
  exterior:{presetKey:'collectionMuseum',siteId:'vk-collection-museum'},
  palette:{wall:'#efe3ca',trim:'#ba9e73',accent:'#2e7477',floor:'#c3b8a3',wood:'#76523b',textile:'#527d7b'},
  zones:[zone(-2.92,0,5.70,8.55,'tile','#d4cab5'),zone(2.92,0,5.70,8.55,'wood','#aa977b')],
  props:[
    p('serviceCounter',-3,-2.30,0,{editId:'heritage-counter',editAnchors:[[0,-.89],[0,.90]],w:2.25,d:.70,h:1.05,color:'#53776e'}),
    p('serviceCounter',3,-2.30,0,{editId:'research-counter',editAnchors:[[0,-.89],[0,.90]],w:2.25,d:.70,h:1.05,color:'#557988'}),
    p('collectionDisplay',-4.99,.15,q,{editId:'shell-display',w:2.32,d:.72,h:1.16,variant:'shells'}),
    p('collectionDisplay',-2.42,1.0,0,{editId:'treasure-display',w:1.92,d:.75,h:1.15,variant:'treasures'}),
    p('collectionDisplay',4.99,.15,-q,{editId:'research-display',w:2.32,d:.74,h:1.15,variant:'research'}),
    p('collectionDisplay',2.42,1.0,0,{editId:'fish-display',w:1.92,d:.75,h:1.15,variant:'fish'}),
    p('collectionPanel',-2.96,-4.28,0,{y:1.30,w:3.2,d:.09,h:1.05,variant:'heritage'}),
    p('collectionPanel',2.96,-4.28,0,{y:1.30,w:3.2,d:.09,h:1.05,variant:'wildlife'}),
    p('entryBench',-.98,-4.00,0,{editId:'rear-bench',w:1.36,d:.42}),
    p('collectionPanel',-5.72,2.1,q,{y:1.3,w:1.7,d:.06,h:.72,variant:'heritage'}),
    p('collectionPanel',5.72,2.1,-q,{y:1.3,w:1.7,d:.06,h:.72,variant:'wildlife'}),
    p('entryBench',-3.18,4.0,pi,{editId:'south-west-bench',w:2.2,d:.45}),p('entryBench',3.18,4.0,pi,{editId:'south-east-bench',w:2.2,d:.45}),
    p('plant',-5.35,3.72,0,{editId:'south-west-plant',w:.55,d:.55,h:1.03}),p('plant',5.35,3.72,0,{editId:'south-east-plant',w:.55,d:.55,h:1.03}),
    p('plant',-5.35,-3.92,0,{editId:'north-west-plant',w:.55,d:.55,h:1.03}),p('plant',5.35,-3.92,0,{editId:'north-east-plant',w:.55,d:.55,h:1.03}),
    p('wallSconce',-5.72,-1.90,q,{y:2.25}),p('wallSconce',5.72,-1.90,-q,{y:2.25}),...lights(11.7,8.8),
  ],
  signs:[
    {text:'ISLAND HISTORY',x:-3,z:-4.25,y:2.88,w:3.2,h:.35},
    {text:'WILDLIFE RESEARCH',x:3,z:-4.25,y:2.88,w:3.4,h:.35},
    {text:'SHELLS',x:-5.69,z:.15,y:2.03,heading:q,w:1.50,h:.26},
    {text:'FIELD COLLECTION',x:5.69,z:.15,y:2.03,heading:-q,w:2.10,h:.26},
  ],
  regions:[{editId:'heritage-counter',label:'Heritage curator',x:-3,z:-1.40},{editId:'research-counter',label:'Wildlife researcher',x:3,z:-1.40},{label:'Artifacts',x:-2.2,z:2.0},{label:'Fish & birds',x:2.2,z:2.0}],
});
// The street entrance and service counter keep their existing poses.
const pw=-3.35,pe=5.075,pn=-6.08,ps=-3.48,pawnFloorStart=-2.7;
const pawnDoorX=-1.45,pawnDoorW=1.57,pawnDoorH=2.31;
const pawnDoorL=pawnDoorX-pawnDoorW/2,pawnDoorR=pawnDoorX+pawnDoorW/2;
const pawnGate='pawn-stockroom-entry',pawnRear='pawn-stockroom-back';
const pawnWall=(x1,z1,x2,z2,side,cutawayGroup)=>wall(x1,z1,x2,z2,{
  side,height:2.85,finish:'service',annexWall:true,cutawayGroup,
});
export const pawnShopRoom=serviceRoom({
  furnitureLayoutId:'pawnShop',
  label:'Definitely Yours — Pawn & Trade',width:10.15,depth:5.4,wallHeight:2.85,entryX:3.45,entryWidth:2.2,style:'retail',
  exterior:{presetKey:'definitelyYours',siteId:'vk-collection-pawn'},
  palette:{wall:'#e6c8a2',trim:'#b5895b',accent:'#406f6a',floor:'#96867c',wood:'#79533c',textile:'#946761'},
  floorExtensions:[
    {minX:pw,maxX:pe,minZ:ps,maxZ:pawnFloorStart,baseFinish:'wood'},
    {minX:pw,maxX:pe,minZ:pn,maxZ:ps,baseFinish:'concrete'},
  ],
  perimeter:[
    wall(-pe,pawnFloorStart,pw,pawnFloorStart,{side:'rear'}),
    wall(pw,ps,pw,pawnFloorStart,{side:'left',annexWall:true,height:2.85,finish:'teal'}),
    wall(-pe,pawnFloorStart,-pe,2.7,{side:'left'}),wall(pe,pawnFloorStart,pe,2.7,{side:'right'}),
    wall(pe,ps,pe,pawnFloorStart,{side:'right',annexWall:true,height:2.85,finish:'teal'}),
    wall(-pe,2.7,2.35,2.7,{side:'front'}),wall(2.35,2.7,4.55,2.7,{threshold:true}),
    wall(4.55,2.7,pe,2.7,{side:'front'}),
    pawnWall(pw,pn,pe,pn,'rear',pawnRear),
    pawnWall(pw,pn,pw,ps,'left','pawn-stockroom-left'),
    pawnWall(pe,pn,pe,ps,'right','pawn-stockroom-right'),
  ],
  partitions:[
    wall(pw,ps,pawnDoorL,ps,{height:2.85,finish:'teal',cutawayGroup:pawnGate}),
    wall(pawnDoorR,ps,pe,ps,{height:2.85,finish:'teal',cutawayGroup:pawnGate}),
    wall(pawnDoorL,ps,pawnDoorR,ps,{height:.54,elevation:pawnDoorH,finish:'teal',collision:false,cutawayGroup:pawnGate}),
  ],
  swingDoors:[{x:pawnDoorX,z:ps,w:pawnDoorW,h:pawnDoorH,color:'#466660',trim:'#566765',cutawayGroup:pawnGate}],
  roomFocus:{farCamera:8.6,portalCuts:[
    {x1:pawnDoorL,z1:ps,x2:pawnDoorR,z2:ps,bottom:0,top:pawnDoorH,cutawayGroup:pawnGate},
  ],rooms:[
    {id:'pawn-storage',level:'ground',minX:pw,maxX:pe,minZ:pn,maxZ:ps,followDistance:4.55},
  ]},
  zones:[
    zone(-2.45,.15,4.9,5.05,'tile','#d1b68f'),zone(2.47,.15,4.9,5.05,'wood','#a28c76'),
    zone((pw+pe)/2,(ps+pawnFloorStart)/2,pe-pw,pawnFloorStart-ps,'wood','#a28c76'),
    zone((pw+pe)/2,(pn+ps)/2,pe-pw,ps-pn,'concrete','#7b7670'),
  ],
  props:[
    p('serviceCounter',-1.45,-1.52,0,{editId:'counter',editAnchors:[[0,-.85],[0,.90]],w:2.72,d:.7,h:1.07,color:'#6b8b80'}),
    p('collectionDisplay',-3.66,-1.65,0,{editId:'front-jewelry',w:1.57,d:.72,h:1.12,variant:'jewelry'}),
    p('collectionDisplay',-3.94,1.7,0,{editId:'front-treasures',w:1.55,d:.70,h:1.10,variant:'treasures'}),
    p('bookshelf',-4.72,.1,q,{editId:'left-bookcase',w:1.55,d:.37,h:1.81}),p('mediaConsole',-1.2,2.19,pi,{editId:'window-console',w:1.18,d:.44,h:1.22}),
    p('steelShelf',4.70,-.25,-q,{editId:'right-rack',w:1.72,d:.42,h:1.78,color:'#73827a',variant:'parts'}),
    p('fileCabinet',-2.95,-4.13,q,{editId:'stock-drawers',w:.54,d:.58,h:1.3,color:'#758781'}),
    p('collectionPanel',-2.78,-3.37,0,{y:1.30,w:.89,d:.05,h:.65,variant:'heritage',cutawayGroup:pawnGate}),
    p('plant',4.62,-2.19,0,{editId:'plant',w:.42,d:.42,h:.87}),
    p('mediaConsole',1.0,-2.23,0,{editId:'rear-console',w:1.15,d:.44,h:1.13}),
    p('bookshelf',2.22,-2.30,0,{editId:'rear-bookcase',w:.92,d:.42,h:1.75}),
    p('collectionPanel',.95,-3.37,0,{y:1.50,w:1.35,d:.05,h:.52,variant:'heritage',cutawayGroup:pawnGate}),
    p('wallSconce',-2.83,-3.36,0,{y:2.25,w:.22,d:.18,h:.37,color:'#ffe7b5',cutawayGroup:pawnGate}),
    p('wallSconce',1.52,-3.36,0,{y:2.25,w:.22,d:.18,h:.37,color:'#ffe7b5',cutawayGroup:pawnGate}),
    p('steelShelf',-.03,-5.74,0,{editId:'stock-rack-left',w:1.92,d:.52,h:1.84,color:'#666f69',variant:'pawnStock'}),
    p('pawnSafe',1.87,-5.56,0,{editId:'stock-safe',color:'#465552'}),
    p('steelShelf',3.84,-5.74,0,{editId:'stock-rack-right',w:2.16,d:.52,h:1.81,color:'#6d746b',variant:'pawnStock',stockOffset:1}),
    p('collectionDisplay',-2.95,-5.28,q,{editId:'stock-jewelry',w:1.30,d:.58,h:1.08,variant:'jewelry'}),
    p('serviceStrip',.00,-5.94,0,{y:2.35,w:1.28,cutawayGroup:pawnRear}),
    p('serviceStrip',3.84,-5.94,0,{y:2.35,w:1.28,cutawayGroup:pawnRear}),
  ],
  signs:[{text:'PAWN & TRADE',x:.90,z:-3.36,y:2.49,w:2.65,h:.31,cutawayGroup:pawnGate},{text:'JEWELRY • COINS',x:-4.93,z:.28,y:2.23,heading:q,w:2.40,h:.27},
    {text:'STOCKROOM',x:pawnDoorX,z:-3.36,y:2.57,w:1.35,h:.23,cutawayGroup:pawnGate},
  ],
  regions:[
    {editId:'counter',label:'Valuables',x:-1.45,z:-.62},
    {editId:'stock-rack-left',label:'Back-stock shelf',x:-.03,z:-5.00},
    {editId:'stock-safe',label:'Safe',x:1.87,z:-4.60},
    {editId:'stock-rack-right',label:'Back-stock shelf',x:3.84,z:-5.00},
  ],
});
export const outfittersRoom=serviceRoom({
  furnitureLayoutId:'outfitters',
  label:'Laurel Bay Outfitters',width:8.3,depth:6.2,wallHeight:2.8,entryX:-1.50,entryWidth:1.7,style:'retail',
  exterior:{presetKey:'viceLaurelBoutique'},
  palette:{wall:'#f0dce0',trim:'#b49eae',accent:'#6f547d',floor:'#c7b7b4',wood:'#ab8f86',textile:'#d68ca5'},
  zones:[zone(0,0,7.96,5.86,'wood','#c8ae9f'),zone(1.8,-2.09,3.9,1.72,'tile','#ddcfd0')],
  props:[
    p('serviceCounter',1.55,-1.92,0,{editId:'counter',editAnchors:[[0,-.48],[0,.87]],w:2.05,d:.58,h:1.04,color:'#87718d'}),
    p('clothesRack',-3.64,.15,q,{editId:'beach-rack',w:2.65,d:.65,h:1.70,variant:'beach'}),
    p('clothesRack',3.52,.18,-q,{editId:'east-dress-rack',w:2.65,d:.65,h:1.70,variant:'dress'}),
    p('clothesRack',-2.04,-2.60,0,{editId:'north-dress-rack',w:2.45,d:.72,h:1.74,variant:'dress'}),
    p('clothesMannequin',-.10,.91,0,{editId:'middle-mannequin',color:'#ad5078'}),
    p('clothesMannequin',1.0,2.34,pi,{editId:'entry-mannequin',color:'#649a9d'}),
    p('collectionMirror',-4.01,2.0,q,{y:.16,w:1.45,d:.10,h:2.04}),
    p('plant',3.52,-2.64,0,{editId:'plant',w:.43,d:.43,h:.9}),...lights(8.3,6.2),
  ],
  signs:[{text:'LAUREL BAY',x:1.55,z:-2.99,y:2.38,w:2.75,h:.34},{text:'DRESSES',x:4.04,z:.2,y:2.34,heading:-q,w:1.58,h:.27},{text:'COASTAL WEAR',x:-4.04,z:.2,y:2.34,heading:q,w:2.30,h:.27}],
  regions:[{editId:'counter',label:'Clothing counter',x:1.55,z:-1.05}],
});
// Keep the public shop's coordinates (including its cashier and doorway).
// The back-left staff passage leads to a separate, walk-in cooler.
const dayboatBack=-2.9, dayboatWest=-3.75, dayboatEast=1.30, coldBack=-5.86;
const coldDoor=[-3.46,-1.97], coldFront='dayboat-cooler-entry', coldRear='dayboat-cooler-back';
const coldStrip=(x,w)=>p('serviceStrip',x,-5.72,0,{
  y:2.27,w,color:'#aac7d5',variant:'coldStock',cutawayGroup:coldRear,
  light:{y:.08,radius:2.35,strength:.47,color:'#aac7d5'},
});
const coolerWall=(x1,z1,x2,z2,side,cutawayGroup)=>wall(x1,z1,x2,z2,{
  side,height:2.65,finish:'coldRoom',annexWall:true,cutawayGroup,
});
export const fishMarketRoom=serviceRoom({
  furnitureLayoutId:'fishMarket',
  label:'Dayboat Fish Market',width:7.5,depth:5.8,wallHeight:2.65,entryX:-1.5,entryWidth:1.65,style:'retail',
  exterior:{presetKey:'viceNetMarket'},
  palette:{wall:'#e6e4cd',trim:'#708e83',accent:'#397f7b',floor:'#a6b0aa',wood:'#a58c67',textile:'#c8c18e'},
  floorExtensions:[{minX:dayboatWest,maxX:dayboatEast,minZ:coldBack,maxZ:dayboatBack,baseFinish:'concrete'}],
  perimeter:[
    wall(dayboatWest,dayboatBack,dayboatWest,2.9,{side:'left'}),
    wall(3.75,dayboatBack,3.75,2.9,{side:'right'}),
    wall(dayboatWest,2.9,-2.325,2.9,{side:'front'}),
    wall(-2.325,2.9,-.675,2.9,{threshold:true}),
    wall(-.675,2.9,3.75,2.9,{side:'front'}),
    wall(dayboatEast,dayboatBack,3.75,dayboatBack,{side:'rear'}),
    coolerWall(dayboatWest,coldBack,dayboatEast,coldBack,'rear',coldRear),
    coolerWall(dayboatWest,coldBack,dayboatWest,dayboatBack,'left','dayboat-cooler-left'),
    coolerWall(dayboatEast,coldBack,dayboatEast,dayboatBack,'right','dayboat-cooler-right'),
  ],
  partitions:[
    wall(dayboatWest,dayboatBack,coldDoor[0],dayboatBack,{height:2.65,finish:'coldRoom',cutawayGroup:coldFront}),
    wall(coldDoor[1],dayboatBack,coldDoor[1]+.12,dayboatBack,{height:2.65,finish:'coldRoom',cutawayGroup:coldFront}),
    wall(coldDoor[1]+.12,dayboatBack,dayboatEast,dayboatBack,{height:2.65,finish:'teal',cutawayGroup:coldFront}),
    wall(coldDoor[0],dayboatBack,coldDoor[1],dayboatBack,{
      height:.40,elevation:2.25,finish:'coldRoom',collision:false,cutawayGroup:coldFront,
    }),
  ],
  roomFocus:{farCamera:8.6,rooms:[
    {id:'cold-storage',level:'ground',minX:dayboatWest,maxX:dayboatEast,minZ:coldBack,maxZ:dayboatBack,followDistance:4.45},
  ]},
  zones:[
    zone(0,0,7.15,5.45,'tile','#b3c2b8'),
    zone(-1.225,-4.38,5.05,2.96,'concrete','#687b85'),
  ],
  props:[
    p('serviceCounter',-1.1,-1.56,0,{editId:'counter',editAnchors:[[0,-.60],[0,.80]],w:2.28,d:.68,h:1.02,color:'#79a69d'}),
    p('collectionDisplay',1.8,-1.55,0,{editId:'fish-display',w:2.8,d:.86,h:1.12,variant:'fish'}),
    p('coldCabinet',3.22,-2.35,0,{editId:'cooler',w:.84,d:.72,h:2.1}),
    // Leave a full walk-around between these trays and the cashier's corner.
    p('fishCrates',-3.31,-.18,q,{editId:'fish-trays-north',w:.83,d:.62,h:.66}),p('fishCrates',-3.31,.94,q,{editId:'fish-trays-south',w:.83,d:.62,h:.66}),
    p('steelShelf',3.35,.75,-q,{editId:'shop-rack',w:1.42,d:.44,h:1.72,color:'#78948a'}),
    p('utilitySink',.63,-2.48,0,{editId:'sink',w:.75,d:.48,h:1.22}),
    p('plant',3.20,2.33,0,{editId:'plant',w:.47,d:.47,h:.85}),
    p('entryBench',-3.10,2.38,pi,{editId:'entry-bench',w:.94,d:.34}),
    p('collectionPanel',3.61,0,-q,{y:1.78,w:1.42,d:.06,h:.62,variant:'wildlife'}),...lights(7.5,5.8),
    p('steelShelf',-2.47,-5.49,0,{editId:'cold-rack-west',w:1.92,d:.52,h:1.76,color:'#607781',variant:'coldStock'}),
    p('steelShelf',-.20,-5.49,0,{editId:'cold-rack-east',w:1.95,d:.52,h:1.64,color:'#586d75',variant:'coldStock',stockOffset:1}),
    p('fishCrates',.81,-4.45,-q,{editId:'cold-fish-trays',w:.90,d:.65,h:.64,color:'#557981'}),
    p('plasticTotes',-.17,-3.30,pi,{editId:'cold-totes',w:.78,d:.52,h:.68,color:'#547986'}),
    p('floorDrain',-1.19,-4.39,0,{w:.43,d:.31,color:'#364e56'}),
    coldStrip(-2.48,1.28),coldStrip(.09,1.10),
    p('wallVent',-1.30,-5.74,0,{y:2.00,w:.64,h:.38,color:'#52646e',cutawayGroup:coldRear}),
  ],
  signs:[
    {text:'DAYBOAT FISH',x:-.60,z:-2.78,y:2.31,w:2.40,h:.30,cutawayGroup:coldFront},
    {text:'FRESH CATCH',x:2.34,z:-2.77,y:2.3,w:1.78,h:.28},
    {text:'COLD ROOM',x:(coldDoor[0]+coldDoor[1])/2,z:-2.79,y:2.43,w:1.25,h:.22,color:'#cfebef',cutawayGroup:coldFront},
  ],
  regions:[
    {editId:'counter',label:'Fish counter',x:-1.1,z:-.76},
    {editId:'cold-rack-west',label:'Cold storage: west rack',x:-2.47,z:-4.74},
    {editId:'cold-rack-east',label:'Cold storage: east rack',x:-.20,z:-4.74},
  ],
});
