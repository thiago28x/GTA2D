export const FOLIAGE_BRUSH_TYPES=Object.freeze(["palm","leafy","poinciana","cluster","bush","grass"]);

// Uniform area sampling for a brush dab. Callers own the clearance policy.
export function sampleFoliageBrush(x,z,radius,{random=Math.random,snap=n=>n,palette=FOLIAGE_BRUSH_TYPES}={}){
 const angle=random()*Math.PI*2,distance=Math.sqrt(random())*radius;
 return {x:snap(x+Math.cos(angle)*distance),z:snap(z+Math.sin(angle)*distance),
   type:palette[Math.floor(random()*palette.length)],seed:1+Math.floor(random()*100000),rotY:random()*Math.PI*2};
}

// Region IDs identify the source palette, independent of the map being painted.
const palm = id => "foliage:palm-" + id;
export const REGION_TREE_BRUSHES = Object.freeze({
  "vice-key-1": [palm("vk-coconut"), palm("windward-arc"), palm("poolside-pop"), "leafy", "poinciana"],
  "mangrove-bay-2": ["mangrove-tree", "bay-black-mangrove", "bay-cypress", "bay-buttonwood", "bay-sea-grape", "bay-gumbo-limbo"],
  "rust-harbor-3": ["rust-shore-pine", "rust-black-spruce", "rust-blue-spruce", "rust-balsam-fir", "rust-tamarack", "rust-oak", "rust-poplar"],
  "pelican-strip-4": [palm("windward-surf"), palm("windward-low-lean"), palm("vk-coconut"), "bay-sea-grape"],
  "coral-heights-5": ["poinciana", "bay-gumbo-limbo", "leafy", "bay-buttonwood", palm("poolside-pop")],
  "neon-marina-6": [palm("paper-lagoon"), palm("windward-arc"), palm("retro-sunset"), "bay-buttonwood"],
  "sunset-blvd-7": [palm("retro-sunset"), palm("windward-s-bend"), "poinciana", "leafy"],
  "starlight-isle-8": [palm("poolside-pop"), palm("paper-lagoon"), palm("vk-coconut"), "poinciana"],
  "emerald-keys-9": ["mangrove-tree", "bay-sea-grape", "bay-black-mangrove", palm("windward-surf"), palm("windward-low-lean")],
  "miami-core-10": ["leafy", "bay-gumbo-limbo", "poinciana", palm("vk-coconut"), palm("retro-sunset")],
});
