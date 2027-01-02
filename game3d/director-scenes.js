// Original skit for Map 1. Presentation actors, not changes to the live cast.
export const DIRECTOR_SCENES=Object.freeze({
  "dance-floor-audit":{
    version:1,id:"dance-floor-audit",regionId:"vice-key-1",duration:7.8,hour:23,
    venue:{doorId:"door:added-2-house-badInfluence"},
    camera:{eye:[.05,2.68,5.8],target:[.05,1.12,.6],fov:45},
    actors:[
      {id:"driver",preset:"jason_coastal",x:-.65,z:.73,heading:1.02},
      {id:"guest",preset:"landmark_neon_satin",x:.65,z:.62,heading:-.95},
    ],
    cues:[
      {type:"say",at:.28,actor:"guest",seconds:2.02,text:"You always park that badly?"},
      {type:"emote",at:.28,actor:"guest",seconds:1.8,clip:"sass"},
      {type:"say",at:2.47,actor:"driver",seconds:2.03,text:"Only when someone cute is watching."},
      {type:"emote",at:2.47,actor:"driver",seconds:2.04,clip:"shrug"},
      {type:"say",at:4.68,actor:"guest",seconds:2.4,text:"Then dance with me. I’ll watch from a safe distance."},
      {type:"emote",at:4.68,actor:"guest",seconds:1.8,clip:"chuckle"},
      {type:"emote",at:6.7,actor:"driver",seconds:1.04,clip:"shy"},
    ],
  },
});
