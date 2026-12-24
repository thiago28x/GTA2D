// Field guide data is shared by the authoritative habitat service and the
// renderer. Species are color/size variations of three small bird meshes,
// rather than dozens of unique models. Size is a world-scale multiplier;
// smaller shorebirds and songbirds should read well below player knee height.
export const PHOTO_RANGE=17, PHOTO_HALF_ANGLE=Math.PI*.34;
export const FISH_RANGE=2.0, FISH_CAST_MS=3700, FISH_WINDOW_MS=8500, FISH_COOLDOWN_MS=6500;
const bird=(name,habitat,hours,shape,size,body,wing,head,beak,rarity="common")=>Object.freeze({name,habitat,hours,shape,size,body,wing,head,beak,rarity});
export const COLLECTION_BIRDS=Object.freeze({
  "laughing-gull":bird("Laughing Gull","coast",[5,20],"gull",.52,"#ebedf0","#a1a9ac","#343337","#d85b45"),
  "ring-billed-gull":bird("Ring-billed Gull","coast",[6,19],"gull",.56,"#f0ece6","#b9c0cb","#f9f5e9","#f2c84c"),
  "royal-tern":bird("Royal Tern","coast",[7,18],"gull",.46,"#dce4e8","#b8c8d5","#41434b","#ed9142","uncommon"),
  "brown-pelican":bird("Brown Pelican","coast",[6,18],"gull",.90,"#8e8980","#675b56","#d6c7a2","#d19a54"),
  "black-skimmer":bird("Black Skimmer","coast",[16,22],"gull",.52,"#f5e9d9","#26282d","#2b2d32","#de6539","rare"),
  "sanderling":bird("Sanderling","coast",[5,19],"wader",.20,"#ece3d4","#a79980","#d9cabb","#52525a"),
  "great-egret":bird("Great Egret","wetland",[5,20],"wader",.72,"#f4f0df","#e8e6df","#f6f3e9","#eeb747"),
  "great-blue-heron":bird("Great Blue Heron","wetland",[5,10],"wader",.82,"#849ca8","#6e8294","#d2d8d2","#d9b66a","uncommon"),
  "little-blue-heron":bird("Little Blue Heron","wetland",[10,18],"wader",.49,"#627f94","#546782","#8b748d","#c2a578"),
  "white-ibis":bird("White Ibis","wetland",[6,18],"wader",.50,"#f6eee2","#efeee3","#f6eee2","#e99072"),
  "roseate-spoonbill":bird("Roseate Spoonbill","wetland",[6,10],"wader",.64,"#edb4cb","#e27ba3","#f3ddcd","#c5bab9","rare"),
  "yellow-crowned-night-heron":bird("Yellow-crowned Night Heron","wetland",[19,5],"wader",.49,"#7c8585","#656e77","#e5c88b","#d1ab64","rare"),
  "northern-cardinal":bird("Northern Cardinal","grove",[6,19],"songbird",.19,"#c44549","#a32d37","#d94b47","#edab48"),
  "blue-jay":bird("Blue Jay","grove",[6,16],"songbird",.24,"#739bcc","#4875a9","#7da5d8","#454950"),
  "painted-bunting":bird("Painted Bunting","grove",[7,12],"songbird",.16,"#a9b75c","#729951","#5079ba","#af9b83","rare"),
  "northern-mockingbird":bird("Northern Mockingbird","grove",[5,20],"songbird",.22,"#b5b2a6","#787776","#bcb7af","#55534e"),
  "red-bellied-woodpecker":bird("Red-bellied Woodpecker","grove",[8,16],"songbird",.23,"#d6c7a6","#484d53","#d34f45","#66645d","uncommon"),
  "eastern-screech-owl":bird("Eastern Screech Owl","grove",[20,5],"songbird",.26,"#ad9c7f","#877860","#cabda5","#c5a15a","rare"),
});
const fish=(name,habitat,color,rarity="common")=>Object.freeze({name,habitat,color,rarity});
export const COLLECTION_FISH=Object.freeze({
  "snook":fish("Common Snook","pier","#9aaba5"),
  "mangrove-snapper":fish("Mangrove Snapper","pier","#c98a76"),
  "sheepshead":fish("Sheepshead","pier","#aeafac"),
  "spanish-mackerel":fish("Spanish Mackerel","pier","#819da8","uncommon"),
  "tarpon":fish("Atlantic Tarpon","pier","#c3c6c3","rare"),
  "pompano":fish("Florida Pompano","shore","#d4c394"),
  "whiting":fish("Southern Kingfish","shore","#b6ac94"),
  "red-drum":fish("Red Drum","shore","#ae876a"),
  "spotted-seatrout":fish("Spotted Seatrout","shore","#acc0ac","uncommon"),
  "bonefish":fish("Bonefish","shore","#c8d0bb","rare"),
  "mojarra":fish("Silver Jenny","backwater","#a4bdb8"),
  "mullet":fish("Striped Mullet","backwater","#8d9da5"),
  "ladyfish":fish("Ladyfish","backwater","#c4c2ba","uncommon"),
  "flounder":fish("Southern Flounder","backwater","#a68f70","uncommon"),
  "juvenile-goliath-grouper":fish("Juvenile Goliath Grouper","backwater","#8d8468","rare"),
});
const en=name=>Object.freeze({en:name,"pt-BR":name,es:name,it:name});
const sink=(id,price,xp=0,kind="sale")=>Object.freeze({id,price,xp,kind});
function photo(id,b){
  const name=b.name+" photograph", rarity=b.rarity;
  const sourceLabel={coast:"Coast and beaches",wetland:"Wetland margins",grove:"Parks and wooded areas"}[b.habitat]+" · Phone camera";
  return Object.freeze({label:name,labels:en(name),family:"wildlife",subtype:"birdPhoto",speciesId:id,icon:"📷",price:null,model:null,spawn:null,worldSpawn:null,
    rarity,color:b.body,sourceLabel,inventory:Object.freeze({kind:"stack",max:1}),buyFrom:[],sellTo:["researcher"],favorites:[],uses:["research"],
    sinks:Object.freeze([sink("researcher",rarity==="rare"?85:rarity==="uncommon"?38:15,rarity==="rare"?60:rarity==="uncommon"?30:12,"donation")])});
}
function fishItem(id,f){
  const sourceLabel={pier:"Fishing from a pier",shore:"Beach and coastal fishing",backwater:"Fishing in sheltered waters"}[f.habitat];
  const rare=f.rarity==="rare", uncommon=f.rarity==="uncommon";
  return Object.freeze({label:f.name,labels:en(f.name),family:"wildlife",subtype:"fish",speciesId:id,icon:"🐟",price:null,model:null,spawn:null,worldSpawn:null,
    rarity:f.rarity,color:f.color,sourceLabel,inventory:Object.freeze({kind:"stack",max:rare?3:8}),buyFrom:[],sellTo:["fishMarket",...(rare||uncommon?["researcher"]:[])],favorites:[],uses:["sell","cook","research"],
    sinks:Object.freeze([sink("fishMarket",rare?70:uncommon?28:10),Object.freeze({id:"cook",price:0,xp:0,kind:"recipe",output:"grilledFish",inputQty:1}),...(rare||uncommon?[sink("researcher",rare?90:40,rare?55:20,"donation")]:[])])});
}
export const WILDLIFE_COLLECTION_ITEMS=Object.freeze(Object.fromEntries([
  ...Object.entries(COLLECTION_BIRDS).map(([id,b])=>["birdPhoto-"+id,photo(id,b)]),
  ...Object.entries(COLLECTION_FISH).map(([id,f])=>["fish-"+id,fishItem(id,f)]),
]));
