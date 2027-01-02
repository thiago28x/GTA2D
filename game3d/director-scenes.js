import { NPC_PRESETS_BY_ID } from "../npcs3d/presets.js";

// The player stand-in keeps the normal character rig and stock Hawaiian
// fabric. This wardrobe is only registered in the disposable Scene Director.
export const DIRECTOR_PLAYER_PRESET="capture_blue_hawaiian";
export const DIRECTOR_PLAYER_LOOK=Object.freeze({
  ...NPC_PRESETS_BY_ID.jason_coastal,
  id:DIRECTOR_PLAYER_PRESET,name:"Blue Hawaiian Player",
  topStyle:"hawaiian",topColor:"#39b5cf",patternColor:"#145176",undershirtColor:"#39b5cf",
  bottomStyle:"pants",bottomColor:"#3f618c",hair:"parted",hairColor:"#3f2b24",beard:"none",
});

// Original skit for Map 1. Presentation actors, not changes to the live cast.
export const DIRECTOR_SCENES=Object.freeze({
  "dance-floor-audit":{
    version:1,id:"dance-floor-audit",regionId:"vice-key-1",duration:10.5,hour:23,
    venue:{doorId:"door:added-2-house-badInfluence"},
    camera:{eye:[.05,2.68,5.8],target:[.05,1.12,.6],fov:45},
    actors:[
      {id:"driver",preset:DIRECTOR_PLAYER_PRESET,x:-.65,z:.73,heading:1.02},
      {id:"guest",preset:"miami_glam",x:.65,z:.62,heading:-.95},
    ],
    cues:[
      {type:"say",at:.10,actor:"guest",seconds:2.20,text:"You the hot idiot in the fire lane?"},
      {type:"emote",at:.10,actor:"guest",seconds:2.20,clip:"sass"},
      {type:"say",at:2.40,actor:"driver",seconds:1.58,text:"Depends. Are you flirting?"},
      {type:"emote",at:2.40,actor:"driver",seconds:1.75,clip:"shrug"},
      {type:"say",at:4.08,actor:"guest",seconds:2.46,text:"Obviously. One dance, then my place."},
      {type:"emote",at:4.12,actor:"guest",seconds:2.13,clip:"kiss"},
      {type:"say",at:6.66,actor:"driver",seconds:1.12,text:"Your place?"},
      {type:"say",at:7.90,actor:"guest",seconds:2.48,text:"The impound lot, babe."},
      {type:"emote",at:7.97,actor:"guest",seconds:1.86,clip:"chuckle"},
      {type:"emote",at:8.24,actor:"driver",seconds:2.20,clip:"facepalm"},
    ],
  },
});
