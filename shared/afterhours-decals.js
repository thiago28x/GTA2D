// Original 1-pixel brush sprites. A dot is transparent; every other cell
// is a hand-placed swatch, like the shop emblems in Salty Parrot.
export const NO_AFTERHOURS_DECAL = Object.freeze({id:"stock",label:"No pixel decal",price:0,desc:"Keep the existing paint and livery."});

const designs = [
  {
    id:"sunset-break", label:"Sunset Break", description:"A turquoise breaker under a peach sun.", premium:false,
    colors:{"#":"#25203e",o:"#d96c5e",y:"#ffae63",l:"#ffe19b",d:"#186279",t:"#23afa5",c:"#5ef1cf",w:"#eff6cc"},
    rows:[
      ".......######.........",
      ".....##llllll##.......",
      "....#llloyyylyl#......",
      "...#llyyyyyyyylo#.....",
      "...#yyyyyooooooo#.....",
      "....#########ooo#.....",
      "..........#cc###......",
      ".........#cwwcc##.....",
      "........#cwtddcct#....",
      ".......#twtd#d#tct#...",
      "...####ctct#..#dctt###",
      ".##cwwccctd####ddtcct#",
      "#tccctttdddtccctddtd#.",
      "##ddtt#####ttddddd##..",
      "..####.....########...",
    ],
  },
  {
    id:"salty-parrot", label:"Salty Parrot", description:"The tiki bar’s scarlet macaw, inked for your doors.", premium:true,
    colors:{"#":"#24203b",r:"#f75152",s:"#b02f57",w:"#fff0c9",y:"#ffca58",o:"#df7c3d",g:"#47c886",t:"#168d91",b:"#3960b4"},
    rows:[
      ".........######....",
      "........#wrrrrr#...",
      ".......#rrrwwrrr#..",
      "......#rrrw#w#yy##.",
      "......#rrrwww#yyo#.",
      "......#srssrw#yo#..",
      ".....#rrrsgsr###...",
      "....#rtgggrrrs#....",
      "...#btgttgrrss#....",
      "..#bbttttyrrs#.....",
      "..#bbbtttysr#......",
      ".#bbbb#ss###.......",
      ".#bbt#syyy#........",
      ".#bt#s#####........",
      "#bb##..............",
      "###................",
    ],
  },
  {
    id:"vice-flamingo", label:"Vice Flamingo", description:"Hot pink feathers and a bent lawn-ornament leg.", premium:true,
    colors:{"#":"#301c45",h:"#ffe1dc",p:"#f978a5",r:"#ea427e",m:"#ae2868",y:"#ffd09a",a:"#52d4b3"},
    rows:[
      "...........######...",
      "..........#hppppr##.",
      ".........#hpr#pp#yy#",
      ".........#ppprrr##y#",
      ".........#rr####..##",
      "........#pr#........",
      ".......#pr#.........",
      "......#rp#..........",
      ".####.#pr#####......",
      "#mmpp#pphhpprm##....",
      ".#rphhphpppprrrm#...",
      "..#rppppprrrmmm#....",
      "...###mmmmmm###.....",
      "......#y#y##........",
      "......#y##y#........",
      "......#y#.#y#.......",
      ".....##y##y#........",
      "...#ayy###y###a#....",
    ],
  },
  {
    id:"swamp-bite", label:"Swamp Bite", description:"A gold-eyed gator with a mean grin.", premium:true,
    colors:{"#":"#25243c",d:"#286257",g:"#47945c",l:"#7cca62",y:"#f2ce6b",w:"#ffefc1",m:"#582e4e",p:"#f17379"},
    rows:[
      "......###.###.###........",
      "....##ld###dg##d##.......",
      "...#ggdglllllgggll###....",
      "..#ggdllg##gllgggglgg#...",
      ".#gdgllgg#y#gggllllggg##.",
      "#ddgglggggggddggggggldg##",
      "#gldddgglggggggdd#gd#ldg#",
      "#ddddldggddgdgg############",
      ".##dddggg##www#www#ww#w#..",
      "...##ddgg#m#wm##w###w##...",
      ".....##dg#mppppmmmmm#.....",
      ".......#dd##mww##w##......",
      "........##gg########......",
      "..........########........",
    ],
  },
  {
    id:"cherry-double", label:"Cherry Double", description:"Two glossy soda-shop cherries on green stems.", premium:true,
    colors:{"#":"#2c2342",r:"#e64655",m:"#a63060",d:"#782a54",p:"#fd777c",w:"#ffd0ac",g:"#5dbd70",l:"#ace486"},
    rows:[
      "..........#######....",
      ".........#lgggglg#...",
      ".........#gglgg#.....",
      "........#g####g#.....",
      ".......#g#....#g#....",
      "......#g#......#g#...",
      ".....#g#.......#g#...",
      ".....#g#........#g#..",
      "...###g##......##g##.",
      "..#wppprr#....#pprrr#",
      ".#wpprrrrm#..#wprrrm#",
      ".#pprrrrmm#..#prrrmm#",
      ".#prrrrmmm#..#rrrmd#.",
      "..#mrrmmmd#...#mmd#..",
      "...#mmmdd#.....###...",
      "....#####............",
    ],
  },
];

export const AFTERHOURS_DECALS = Object.freeze(designs.map(design=>Object.freeze({
  ...design, colors:Object.freeze(design.colors), rows:Object.freeze(design.rows),
})));

const byId = new Map(AFTERHOURS_DECALS.map(decal => [decal.id,decal]));
export const getAfterhoursDecal = id => byId.get(id) ?? null;

// These are the cars available through the live dealership. The offline lab
// can preview the whole set on every supported showroom car.
export const supportsLiveAfterhoursDecal = modelId =>
  ["redHatchback", "classicMuscle", "r34Skyline"].includes(modelId);

export function installedAfterhoursDecal(upgrades) {
  if (typeof upgrades?.decal !== "string" || !upgrades.decal.startsWith("decal:")) return null;
  const decal = getAfterhoursDecal(upgrades.decal.slice("decal:".length));
  // Preview-only artwork has no unlock or install path until entitlement exists.
  return decal && !decal.premium ? decal.id : null;
}
