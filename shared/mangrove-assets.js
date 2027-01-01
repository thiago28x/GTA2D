// Approximate local footprints used by the editor, client and room physics.
// As on the rest of the map, +Z is the public-facing side of each model.
export const MANGROVE_BAY_ID="mangrove-bay-2";
export const BAY_FOLIAGE=Object.freeze({
  "bay-cypress":"Bald cypress",
  "bay-black-mangrove":"Black mangrove",
  "bay-buttonwood":"Silver buttonwood",
  "bay-sea-grape":"Sea grape",
  "bay-gumbo-limbo":"Gumbo limbo",
  "bay-palmetto":"Saw palmetto",
  "bay-cattails":"Cattail stand",
  "bay-hibiscus":"Red hibiscus",
});
export const MANGROVE_ASSETS=Object.freeze({
  bait:{name:"Mudlark Bait & Ice",kind:"fishshop",w:10.2,d:6.6,h:4.9,color:"#6e9b8d",sign:"MUDLARK / BAIT & ICE",signStyle:"mudlark",band:"#965f48"},
  coop:{name:"Lowbank Fishermen's Co-op",kind:"netshed",w:13.2,d:8.1,h:5.6,color:"#a58060",sign:"LOWBANK / FISHERMEN’S CO-OP",band:"#526f6e"},
  outboard:{name:"Gull & Son Outboard Repair",kind:"netshed",w:10.9,d:7.8,h:5.3,color:"#648590",sign:"GULL & SON / OUTBOARD REPAIR",band:"#a07057"},
  chowder:{name:"Last Ferry Galley",kind:"fishshop",w:11.3,d:7.5,h:5.2,color:"#d3a178",sign:"LAST FERRY / FISH SANDWICHES",band:"#66807b"},
  storefront:{name:"Ebb Tide Sundries",kind:"fishshop",w:8.9,d:6.1,h:4.7,color:"#af886e",sign:"EBB TIDE / SUNDRIES & COFFEE",band:"#4c776b"},
  waterline:{name:"Waterline Oyster Room",kind:"fishshop",w:10.4,d:6.6,h:5.15,color:"#d6cab2",sign:"WATERLINE / OYSTER ROOM",band:"#476f73",premium:true},
  tideglass:{name:"Tideglass Trading",kind:"fishshop",w:8.65,d:6.25,h:5.02,color:"#bad2bc",sign:"TIDEGLASS / SAILCLOTH & GOODS",band:"#496875",premium:true},
  laundry:{name:"Lowbank Wash House",kind:"fishshop",w:8.3,d:5.7,h:4.72,color:"#bb927d",sign:"LOWBANK / WASH HOUSE",band:"#81554e"},
  supply:{name:"Cove Buckets & Rope",kind:"netshed",w:8.75,d:6.05,h:4.97,color:"#aa8a64",sign:"COVE SUPPLY / ROPE • OIL • NETS",band:"#506f61"},
  gallery:{name:"Pelican Glass Gallery",kind:"fishshop",w:8.1,d:4.8,h:5.0,color:"#dac7be",sign:"PELICAN GLASS / GALLERY",band:"#976179",premium:true},
  couture:{name:"Lagoon Atelier",kind:"fishshop",w:7.2,d:4.6,h:4.85,color:"#b9c9b7",sign:"LAGOON ATELIER / COASTAL GOODS",band:"#5f807c",premium:true},
  mender:{name:"Lowbank Net Mender",kind:"fishshop",w:4.7,d:3.25,h:3.9,color:"#a18864",band:"#485951",compactShop:"mender"},
  weaver:{name:"Cove Sailcloth",kind:"fishshop",w:5.1,d:3.5,h:4,color:"#8ca599",band:"#6b5242",compactShop:"weaver"},
  bindery:{name:"Reed & Paper",kind:"fishshop",w:5.3,d:3.7,h:4.15,color:"#d1b78e",band:"#4d6a73",compactShop:"bindery"},
  ridge:{name:"Hammock Ridge Veranda Home",kind:"bayhome",w:9.8,d:7.3,h:5.0,color:"#c8b69a",band:"#81a097",premium:true},
  pocket:{name:"Lowbank Pocket Cottage",kind:"bayhome",w:4.15,d:2.75,h:3.45,color:"#b4a183",band:"#6a8078",compactHome:true},
  stilt:{name:"Lowbank Raised Cottage",kind:"bayhome",w:8.7,d:6.6,h:4.2,color:"#b2a186"},
  home:{name:"Hammock Ridge Porch House",kind:"bayhome",w:9.3,d:6.7,h:4.7,color:"#a4936d"},
  net:{name:"Open Fish Net Drying Rack",kind:"nets",w:5.8,d:2.5,h:2.9,color:"#806c54",flat:true},
  crate:{name:"Lowbank Gear & Fish Totes",kind:"gear",w:3,d:2.2,h:1.3,color:"#998260",flat:true},
  marker:{name:"Fishing Landing Direction Sign",kind:"marker",w:2.4,d:1.1,h:3.3,color:"#47756f",sign:"DOCK ROW / PUBLIC LANDING"},
  covemarker:{name:"Cove Market Direction Sign",kind:"marker",w:2.4,d:1.1,h:3.3,color:"#a47256",sign:"COVE MARKET / LOCAL SHOPS"},
  trailmark:{name:"Lowbank Boardwalk Sign",kind:"marker",w:2.3,d:1.0,h:2.9,color:"#69764f",sign:"LOWBANK WALK / PLEASE STAY ON DECK"},
  sand:{name:"Fishing Yard Gravel",kind:"gravel",w:12.8,d:7.2,h:.1,color:"#9a8f72",flat:true},
  rail:{name:"Split Timber Landing Rail",kind:"splitrail",w:5.7,d:.4,h:1.15,color:"#856e53"},
  ramp:{name:"Public Ramp Approach",kind:"gravel",w:5.8,d:9.1,h:.1,color:"#8e8971",flat:true},
});
export function getMangroveAsset(type){
 return typeof type==="string"&&type.startsWith("house:mb-")?MANGROVE_ASSETS[type.slice(9)]??null:null;
}
