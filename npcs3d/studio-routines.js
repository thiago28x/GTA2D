import { applyAmbientLifePose, clearAmbientLifePose } from "../game3d/ambient-life-pose.js";
import { applyInteriorBrowse, createBrowseSample } from "../game3d/ambient-interior-browse.js";
import { AMBIENT_ACTIVITY_BY_POSE } from "../shared/ambient-life-activities.js";
import { currentLanguage, makeUiTranslator } from "../shared/ui-locale.js";

const translate=makeUiTranslator([
  ["World routines (visual preview)","Rotinas do mundo (prévia visual)","Rutinas del mundo (vista previa)","Routine del mondo (anteprima)"],
  ["Sunbathe","Tomar sol","Tomar el sol","Prendere il sole"],
  ["Stretch","Alongar","Estirarse","Fare stretching"],
  ["Retake the selfie","Refazer a selfie","Repetir el selfi","Rifare il selfie"],
  ["Window-shop","Olhar a vitrine","Mirar escaparates","Guardare le vetrine"],
  ["Leave with a shopping bag","Sair com a sacola","Salir con la bolsa","Andarsene con la borsa"],
  ["Sip a drink","Beber um gole","Dar un sorbo","Sorseggiare"],
  ["Tell a story","Contar uma história","Contar una historia","Raccontare una storia"],
  ["Listen to gossip","Ouvir a fofoca","Escuchar el chisme","Ascoltare i pettegolezzi"],
  ["Dance-off","Disputar na dança","Duelo de baile","Sfida di ballo"],
  ["Fish from shore","Pescar da margem","Pescar desde la orilla","Pescare dalla riva"],
  ["Birdwatch","Observar pássaros","Observar aves","Osservare gli uccelli"],
  ["Mend a net","Consertar a rede","Remendar una red","Rammendare una rete"],
  ["Check bait","Conferir a isca","Revisar el cebo","Controllare l'esca"],
  ["Check the clipboard","Conferir a prancheta","Revisar la tablilla","Controllare le note"],
  ["Inspect equipment","Inspecionar equipamento","Inspeccionar el equipo","Controllare l'attrezzatura"],
  ["Take a break","Fazer uma pausa","Tomar un descanso","Fare una pausa"],
  ["Grumble about work","Reclamar do trabalho","Quejarse del trabajo","Brontolare per il lavoro"],
  ["Listen to the complaint","Ouvir a reclamação","Escuchar la queja","Ascoltare il lamento"],
  ["Nod off","Cochilar","Dar una cabezada","Appisolarsi"],
  ["Night inspection","Inspeção noturna","Inspección nocturna","Ispezione notturna"],
  ["Hold up a lantern","Erguer a lanterna","Alzar un farol","Alzare la lanterna"],
  ["Flip a coin","Jogar cara ou coroa","Lanzar una moneda","Lanciare una moneta"],
  ["Watch the coin toss","Ver o cara ou coroa","Mirar cómo cae la moneda","Guardare il lancio della moneta"],
  ["Look out at the water","Olhar para a água","Mirar el agua","Guardare l'acqua"],
  ["Read a grocery label","Ler o rótulo no mercado","Leer una etiqueta en el súper","Leggere un'etichetta al supermercato"],
]);
const labels={
  sunbathe:"Sunbathe",stretch:"Stretch",seasnap:"Retake the selfie",shop:"Window-shop","shop.exit":"Leave with a shopping bag",snack:"Sip a drink",
  gossip:"Tell a story","gossip.listen":"Listen to gossip",danceoff:"Dance-off",fish:"Fish from shore",
  birdwatch:"Birdwatch",netmend:"Mend a net",baitcheck:"Check bait",clipboard:"Check the clipboard",
  inspect:"Inspect equipment",breaktime:"Take a break",grumble:"Grumble about work","grumble.listen":"Listen to the complaint",
  doze:"Nod off",nightshift:"Night inspection",lantern:"Hold up a lantern",coinflip:"Flip a coin",
  "coinflip.watch":"Watch the coin toss",lookwater:"Look out at the water",
};
const clips=new Map(Object.keys(AMBIENT_ACTIVITY_BY_POSE).map(pose=>[
  pose,{id:pose,previewRoutine:"outdoor",source:labels[pose.slice(5)]??pose,duration:9.25},
]));
clips.set("public:grocery",{id:"public:grocery",previewRoutine:"grocery",source:"Read a grocery label",duration:11});
export const studioRoutineClip=id=>clips.get(id)??null;

export function addStudioRoutineOptions(select,language=currentLanguage()){
  const group=select.ownerDocument.createElement("optgroup");
  group.label=translate("World routines (visual preview)",language);
  for(const {id,source} of clips.values()){
    const option=select.ownerDocument.createElement("option");
    option.value=id;
    option.textContent=translate(source,language);
    group.appendChild(option);
  }
  select.appendChild(group);
}

export function clearStudioRoutine(entry){
  const preview=entry.routinePreview;
  if(!preview)return;
  clearAmbientLifePose(preview);
  preview.sample?.removeFromParent();
  preview.sample?.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});
  entry.routinePreview=null;
}

export function applyStudioRoutine(entry,clip,elapsed){
  if(entry.routinePreview?.id!==clip.id){
    clearStudioRoutine(entry);
    entry.routinePreview={id:clip.id,built:entry.npc,sample:clip.previewRoutine==="grocery"?
      createBrowseSample(entry.npc,"grocery",0):null};
  }
  if(clip.previewRoutine==="grocery"){
    entry.npc.setPose("idle",elapsed);
    applyInteriorBrowse(entry.npc.parts,entry.routinePreview.sample,elapsed,0,false);
  }else{
    const remaining=clip.duration-elapsed;
    applyAmbientLifePose(entry.routinePreview,{pose:clip.id,animPhase:remaining>.6?elapsed:-Math.max(.01,remaining),previewWaterY:0});
  }
}
