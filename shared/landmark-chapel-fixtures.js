// Reusable Spanish Revival chapel furnishing dimensions; +Z is front.
const item=(label,category,w,d,h,extra={})=>Object.freeze({label,category,w,d,h,solid:true,...extra});
const decorative={solid:false};
const light=(y,radius,color,strength)=>({y,radius,color,strength});
export const CHAPEL_FIXTURES=Object.freeze({
  chapelPew:item("Carved oak church pew with kneeler","Chapel",4.18,.85,.99),
  chapelAltar:item("Carved limestone altar and cloth","Chapel",2.71,1.02,1.08),
  chapelRetablo:item("Gilded Spanish Revival altarpiece","Chapel",5.76,.29,3.15,decorative),
  chapelSanctuarySteps:item("Low sanctuary platform","Chapel",10.84,4.55,.085,decorative),
  chapelLectern:item("Oak lectern and open missal","Chapel",.81,.64,1.19),
  chapelStainedWindow:item("Arched stained-glass window","Architecture",1.34,.17,2.80,{solid:false,
    light:light(1.05,2.42,"#d4b8bb",.49)}),
  chapelRoseWindow:item("Colored glass rose window","Architecture",1.40,.17,1.40,decorative),
  chapelVotiveStand:item("Brass votive candle rack","Chapel",1.40,.53,.98,{light:light(.98,1.80,"#ffc38b",.76)}),
  chapelConfessional:item("Triple carved timber confessional","Chapel",2.45,.93,2.43),
  chapelFont:item("Carved stone holy-water font","Chapel",.60,.60,.82),
  chapelFontTable:item("Ceramic vase and fresh flowers","Chapel",.56,.55,.74),
  chapelStatueNiche:item("Recessed devotional shrine","Chapel",1.34,.50,2.45,{light:light(.86,1.37,"#ffd29a",.61)}),
  chapelHangingLantern:item("Hung wrought-brass chapel lantern","Lighting",.38,.38,.78,{solid:false,
    light:light(.14,3.22,"#ffdcaa",.95)}),
  chapelSacristyCabinet:item("Sacristy linen and vestment cabinet","Chapel",1.50,.62,1.94),
  chapelMissalShelf:item("Liturgical bookstand and shelves","Chapel",.76,.40,1.31),
  chapelArcadeColumn:item("Limestone colonnade pier","Architecture",.46,.46,3.45),
  chapelArcadeArch:item("Spanish Revival round arcade arch","Architecture",3.56,.30,1.48,decorative),
  chapelRunner:item("Terracotta and ochre nave runner","Decor",1.55,9.82,.018,decorative),
  chapelFloralBasin:item("Terracotta urn and olive foliage","Decor",.64,.64,1.35),
});
