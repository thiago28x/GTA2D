// Pure metadata shared by the NPC viewer, room validation and renderers.
const clip=(id,label,duration,seated=false)=>Object.freeze({id,label,duration,seated});
export const NPC_EMOTES=Object.freeze([
  clip("shrug","Dar de ombros",2.2,true),
  clip("facepalm","Mão na cara",2.6,true),
  clip("clap","Palmas sarcásticas",3.3,true),
  clip("robot","Dança do robô",3.2),
  clip("guitar","Guitarra imaginária",3.4),
  clip("flex","Mostrar os bíceps",2.6),
  clip("victory","Pulos de vitória",2.4),
  clip("tantrum","Bater o pé",3),
  clip("sass","Mãos na cintura",2.7,true),
  clip("bow","Reverência dramática",3),
  clip("wave","Acenar",1.8,true),
  clip("chuckle","Rir",1.9,true),
  clip("shy","Sorriso tímido",2.3,true),
  clip("kiss","Mandar um beijo",2.2,true),
  clip("cheer","Torcer",1.9,true),
]);
export const NPC_EMOTE_BY_ID=Object.freeze(Object.fromEntries(NPC_EMOTES.map(c=>[c.id,c])));
