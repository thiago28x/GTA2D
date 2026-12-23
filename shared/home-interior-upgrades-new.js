// Furnishing and room divisions on the ground floor. +Z is the front.
const q = Math.PI/2, pi = Math.PI;
const room = (role,l,r,b,f,finish='wood') => ({
  role,x:(l+r)/2,z:(b+f)/2,w:r-l,d:f-b,finish,
});

export const homeUpgradesNew = {
  jacaranda_ranch: {
    // The twin garage occupies the east edge of the original living volume.
    // Recover that area and make a private rear bedroom/bath/store wing.
    rearExtension:2.60,
    dividers:[
      [-6.955,-4.80,-3.4,-4.80,1.35,.78],
      [-3.4,-5.50,-1.0,-5.50,1.25,.48],
      [-1.0,-5.50,2.695,-5.50,1.25,.28],
    ],
    solidDividers:[
      [-3.4,-7.96,-3.4,-4.80],[-1.0,-7.96,-1.0,-5.50],
    ],
    rooms:[
      room('bedroom1',-6.925,-2.175,-2.37,2.27,'carpet'),
      room('bedroom2',-6.955,-3.4,-7.96,-4.80,'carpet'),
      room('bathroom',-3.4,-1.0,-7.96,-5.50,'tile'),
      room('storage',-1.0,2.695,-7.96,-5.50),
      room('kitchen',-6.955,-2.175,-4.80,-2.37),
      room('living',-2.175,1.545,-4.80,.44),
    ],
    props:[
      ['kitchenRun',-6.57,-3.54,q,1.87,.57],['fridge',-5.69,-2.78,pi,.62,.60],
      ['diningSet',-5.38,-3.80,0,1.05,.96],['wallSconce',-6.87,-3.55,q],
      ['rug',.16,-1.05,0,2.45,2.25,'#8886a3'],
      ['sofa',.30,-2.10,0,1.82,.72],['coffeeTable',.30,-.93,0,.76,.44],
      ['mediaConsole',.70,.12,pi,1.03,.34],['floorLamp',1.14,-4.32],
      ['artwork',1.44,-.7,-q,.76],
      ['bed',-5.49,1.05,pi,1.44,1.79],['nightstand',-6.38,1.84],
      ['tableLamp',-6.38,1.84,0,0,0,'#ffdb9a',.49],
      ['wardrobe',-5.23,-2.00,0,1.22,.58],
      ['artwork',-5.34,2.19,pi,.85],['rug',-4.75,.55,0,2.17,1.61,'#a194a7'],
      ['bed',-6.06,-6.92,0,1.21,1.78],['nightstand',-6.64,-7.61],
      ['tableLamp',-6.64,-7.61,0,0,0,'#ffdb9a',.49],
      ['dresser',-3.72,-6.81,-q,.94,.42],['rug',-4.58,-5.89,0,1.38,1.32,'#9d98a8'],
      
      ['shower',-2.89,-7.44,0,.83,.85],['vanity',-1.56,-7.61,0,.65,.46],
      ['toilet',-1.39,-6.83,-q,.41,.55],['wallSconce',-1.57,-7.86],
      ['storageShelf',-.06,-7.62,0,1.32,.40],['storageShelf',1.68,-7.62,0,1.18,.40],['utilityLamp',.85,-7.83],
    ],
    plants:[
      ['parlorPalm',-2.60,1.92,0,.48,.48,'#a3784f'],
      ['snakePlant',2.27,-6.30,0,.31,.31,'#a47859'],
    ],
  },

  cypress_screen_court: {
    // Keep the existing main rectangle and the screened porch. Divide the
    // rear into compact rooms; the entire front stays an open circulation zone.
    tilePatch:null, portalOffsets:{lanai:.53,garage:.65},
    dividers:[
      [-2.515,-2.65,.5,-2.65,1.28,.72],
      [.5,-2.65,3.45,-2.65,1.32,.52],
      [3.45,-2.65,5.4,-2.65,1.22,.49],
      [5.4,-2.65,6.935,-2.65,1.18,.50],
    ],
    solidDividers:[
      [.5,-5.785,.5,-2.65],[3.45,-5.785,3.45,-2.65],
      [5.4,-5.785,5.4,-2.65],
    ],
    rooms:[
      room('bedroom1',-2.515,.5,-5.785,-2.65,'carpet'),
      room('bedroom2',.5,3.45,-5.785,-2.65,'carpet'),
      room('bathroom',3.45,5.4,-5.785,-2.65,'tile'),
      room('storage',5.4,6.935,-5.785,-2.65),
      room('living',-2.265,1.4,-2.65,-.135),
      room('kitchen',1.4,6.935,-2.65,-.135),
    ],
    props:[
      ['bed',-1.51,-4.93,0,1.22,1.52],['nightstand',-2.18,-5.42,0,.36,.34],
      ['tableLamp',-2.18,-5.42,0,0,0,'#f9d7a2',.49],
      ['dresser',.14,-4.60,-q,.91,.35],
      ['rug',-.31,-3.62,0,.94,1.28,'#90a295'],
      ['bed',1.45,-4.95,0,1.14,1.47],
      ['nightstand',.84,-5.44,0,.36,.30],['tableLamp',.84,-5.44,0,0,0,'#f9d7a2',.49],
      ['wardrobe',3.10,-3.56,-q,1.08,.52],
      ['rug',2.16,-3.64,0,1.12,1.35,'#89a0a0'],
      ['shower',3.95,-5.28,0,.79,.82],['toilet',4.98,-4.96,0,.41,.54],
      ['vanity',5.08,-4.05,-q,.65,.40],['wallSconce',5.30,-4.05,-q],
      ['storageShelf',6.16,-5.48,0,1.14,.40],['utilityLamp',6.16,-5.64],
      ['kitchenRun',6.57,-1.10,-q,1.28,.57],['fridge',5.82,-.54,pi,.59,.60],
      ['wallSconce',6.85,-1.10,-q],
      ['sofa',-1.19,-.55,pi,1.57,.66],['rug',-1.13,-1.46,0,1.92,1.26,'#7d9477'],
      ['mediaConsole',-1.52,-2.38,0,.76,.26],['floorLamp',-2.02,-.45],
      ['artwork',-1.51,-2.72,0,.72],
      ['patioSet',.40,2.55,0,1.56,1.48],['rug',.40,2.55,0,2.37,2.16,'#8ba189'],
      ['floorLamp',2.68,1.38],
    ],
    plants:[
      ['snakePlant',3.26,-.43,0,.34,.34,'#a27050'],
      ['plant',-1.65,3.57],['plant',2.49,3.57],
    ],
  },

  kingfisher_split: {
    // The original hinge becomes a single bedroom and entry hall. Keep the
    // two-bay garage and the tall right-hand volume in their original outlines.
    openWing:true,
    dividers:[
      [-1.67,-2.10,.75,-2.10,1.28,.51],
      [.75,-1.74,2.65,-1.74,1.23,.50],
      [2.65,-1.74,4.15,-1.74,1.16,.50],
      [4.15,-.8,6.41,-.8,1.30,.55],
    ],
    solidDividers:[
      [.75,-4.13,.75,-2.10],
      [2.65,-4.13,2.65,-1.74],[4.15,-4.13,4.15,-.8],
    ],
    rooms:[
      room('bedroom1',-1.67,.75,-4.58,-2.10,'carpet'),
      room('bedroom2',4.15,6.41,-4.13,-.8,'carpet'),
      room('bathroom',.75,2.65,-4.13,-1.74,'tile'),
      room('storage',2.65,4.15,-4.13,-1.74),
      room('living',.63,4.35,-1.74,2.33),
      room('kitchen',4.35,6.41,-.8,2.33),
    ],
    props:[
      ['bed',-.44,-3.86,q,1.15,1.53],['nightstand',.38,-4.27,0,.36,.32],
      ['tableLamp',.38,-4.27,0,0,0,'#f6d3a1',.49],
      ['rug',-.44,-2.89,0,1.37,.98,'#977c68'],
      ['bed',5.28,-3.43,q,1.17,1.75],['nightstand',6.07,-2.54,0,.37,.32],
      ['tableLamp',6.07,-2.54,0,0,0,'#f6d3a1',.49],
      ['wardrobe',4.50,-2.04,q,1.08,.52],['rug',5.62,-2.08,0,1.10,1.37,'#90a49b'],
      
      ['shower',1.24,-3.63,0,.79,.82],['toilet',2.28,-3.65,0,.41,.55],
      ['vanity',2.31,-2.72,-q,.60,.38],['wallSconce',2.57,-2.72,-q],
      ['storageShelf',3.40,-3.83,0,1.10,.40],['utilityLamp',3.40,-4.00],
      ['kitchenRun',6.04,.49,-q,1.82,.57],['fridge',6.04,1.77,-q,.63,.61],
      ['wallSconce',6.31,.47,-q],
      ['sofa',3.52,1.32,-q,1.56,.68],['coffeeTable',2.37,1.40,q,.75,.42],
      ['rug',2.53,1.29,0,2.38,1.83,'#829d8a'],['mediaConsole',.96,1.63,q,1.01,.35],
      ['floorLamp',3.55,2.10],['artwork',2.55,2.24,pi,.80],
    ],
    plants:[
      ['snakePlant',4.26,2.00,0,.34,.34,'#a27050'],
      ['parlorPalm',.94,2.01,0,.40,.40,'#9b7954'],
    ],
  },
};
