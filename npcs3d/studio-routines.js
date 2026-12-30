import { ambientBenchPose, BENCH_SETTLE_SECONDS, HARBOR_BENCH_SEAT, PICNIC_BENCH_SEAT } from "../shared/ambient-bench.js";
import { ambientTowelPlacement, ambientTowelPose, TOWEL_SETTLE_SECONDS } from "../shared/ambient-towel.js";
import { createBeachUmbrellaSet } from "../buildings3d/street-props.js";
import { HARBOR_ASSETS } from "../shared/rust-harbor.js";
import { createPicnicTable } from "../buildings3d/props.js";
import { buildHarborAsset } from "../buildings3d/archetypes/rustHarbor.js";
import { applyAmbientLifePose, clearAmbientLifePose } from "../game3d/ambient-life-pose.js";
import { applyInteriorBrowse, createBrowseSample, interiorBrowseProfile } from "../game3d/ambient-interior-browse.js";
import { AMBIENT_ACTIVITY_BY_POSE } from "../shared/ambient-life-activities.js";
import { currentLanguage, makeUiTranslator } from "../shared/ui-locale.js";

const translate=makeUiTranslator([
  ["World routines (visual preview)","Rotinas do mundo (prévia visual)","Rutinas del mundo (vista previa)","Routine del mondo (anteprima)"],
  ["Sunbathe","Tomar sol","Tomar el sol","Prendere il sole"],
  ["Rest on an umbrella towel","Descansar na toalha do guarda-sol","Descansar en la toalla de la sombrilla","Riposare sul telo sotto l'ombrellone"],
  ["Stretch","Alongar","Estirarse","Fare stretching"],
  ["Retake the selfie","Refazer a selfie","Repetir el selfi","Rifare il selfie"],
  ["Apply sunscreen","Passar protetor solar","Ponerse protector solar","Mettersi la crema solare"],
  ["Swat a mosquito","Espantar um mosquito","Espantar un mosquito","Scacciare una zanzara"],
  ["Check a lunchbox","Abrir a marmita","Abrir la fiambrera","Aprire il portapranzo"],
  ["Window-shop","Olhar a vitrine","Mirar escaparates","Guardare le vetrine"],
  ["Compare prices outside","Comparar preços na calçada","Comparar precios en la acera","Confrontare i prezzi sul marciapiede"],
  ["Double-check a price","Conferir o preço de novo","Volver a mirar un precio","Ricontrollare il prezzo"],
  ["React to the price","Reagir ao preço","Reaccionar al precio","Reagire al prezzo"],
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
  ["Doze on a bench","Cochilar no banco","Dormitar en un banco","Appisolarsi sulla panchina"],
  ["Bench coffee break","Tomar café no banco","Tomar café en el banco","Bere un caffè sulla panchina"],
  ["Picnic drink","Beber no piquenique","Beber en el pícnic","Bere al picnic"],
  ["Bench chat (left seat)","Papo no banco (esquerda)","Charla en el banco (izquierda)","Chiacchiere in panchina (sinistra)"],
  ["Bench chat (right seat)","Papo no banco (direita)","Charla en el banco (derecha)","Chiacchiere in panchina (destra)"],
  ["Night inspection","Inspeção noturna","Inspección nocturna","Ispezione notturna"],
  ["Hold up a lantern","Erguer a lanterna","Alzar un farol","Alzare la lanterna"],
  ["Flip a coin","Jogar cara ou coroa","Lanzar una moneda","Lanciare una moneta"],
  ["Watch the coin toss","Ver o cara ou coroa","Mirar cómo cae la moneda","Guardare il lancio della moneta"],
  ["Look out at the water","Olhar para a água","Mirar el agua","Guardare l'acqua"],
  ["Read a grocery label","Ler o rótulo no mercado","Leer una etiqueta en el súper","Leggere un'etichetta al supermercato"],
]);
const labels={
  sunbathe:"Sunbathe","sunbathe.towel":"Rest on an umbrella towel",stretch:"Stretch",seasnap:"Retake the selfie",sunblock:"Apply sunscreen",
  swat:"Swat a mosquito",lunchbox:"Check a lunchbox",shop:"Window-shop","shop.exit":"Leave with a shopping bag",snack:"Sip a drink",
  pricecheck:"Double-check a price",haggle:"Compare prices outside","haggle.consider":"React to the price",
  gossip:"Tell a story","gossip.listen":"Listen to gossip",danceoff:"Dance-off",fish:"Fish from shore",
  birdwatch:"Birdwatch",netmend:"Mend a net",baitcheck:"Check bait",clipboard:"Check the clipboard",
  inspect:"Inspect equipment",breaktime:"Take a break",grumble:"Grumble about work","grumble.listen":"Listen to the complaint",
  doze:"Nod off","doze.seated":"Doze on a bench","breaktime.seated":"Bench coffee break","snack.seated":"Picnic drink","benchchat.left":"Bench chat (left seat)","benchchat.right":"Bench chat (right seat)",nightshift:"Night inspection",lantern:"Hold up a lantern",coinflip:"Flip a coin",
  "coinflip.watch":"Watch the coin toss",lookwater:"Look out at the water",
};
const clips=new Map(Object.keys(AMBIENT_ACTIVITY_BY_POSE).filter(pose=>pose!=="life:benchchat").map(pose=>[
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
  preview.fixture?.removeFromParent();
  preview.fixture?.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});
  entry.routinePreview=null;
}

export function applyStudioRoutine(entry,clip,elapsed){
  if(entry.routinePreview?.id!==clip.id){
    clearStudioRoutine(entry);
    entry.routinePreview={id:clip.id,built:entry.npc,sample:clip.previewRoutine==="grocery"?
      createBrowseSample(entry.npc,interiorBrowseProfile("grocery")):null};
    if(ambientTowelPose(clip.id)){
      const scale=1.02,built=entry.npc,s=built.group.scale.x;
      const station=ambientTowelPlacement({assetType:"beach:beachUmbrellaSet",pos:[0,0,0],scale},{terrain:{}});
      const fixture=createBeachUmbrellaSet(2),c=Math.cos(station.heading),a=Math.sin(station.heading);
      fixture.rotation.y=-station.heading;
      fixture.position.set((-station.seat.x*c+station.seat.z*a)/s,0,(-station.seat.x*a-station.seat.z*c)/s);
      fixture.scale.setScalar(scale/s);
      built.group.add(fixture);
      entry.routinePreview.fixture=fixture;
      entry.routinePreview.fixtureY=built.group.position.y+station.height;
    }else if(ambientBenchPose(clip.id)){
      const picnic=clip.id==="life:snack.seated",scale=picnic?.91:.84;
      const bench=picnic?createPicnicTable():buildHarborAsset(HARBOR_ASSETS.bench,1);
      const slat=picnic?PICNIC_BENCH_SEAT:HARBOR_BENCH_SEAT;
      const offset=clip.id==="life:benchchat.right"?-.58:.64;
      bench.position.x=(picnic?.20:offset)*scale/entry.npc.group.scale.x;
      if(picnic)bench.position.z=-slat.side*scale/entry.npc.group.scale.z;
      bench.scale.setScalar(scale/entry.npc.group.scale.x);
      entry.npc.group.add(bench);
      entry.routinePreview.fixture=bench;
      entry.routinePreview.fixtureY=(slat.centerY+slat.thickness*.5)*scale+entry.npc.group.position.y;
      entry.routinePreview.benchEdge=slat.depth*.5*scale;
    }
  }
  if(clip.previewRoutine==="grocery"){
    entry.npc.setPose("idle",elapsed);
    applyInteriorBrowse(entry.npc.parts,entry.routinePreview.sample,elapsed,0,false);
  }else{
    const remaining=clip.duration-elapsed;
    const settle=ambientTowelPose(clip.id)?TOWEL_SETTLE_SECONDS:ambientBenchPose(clip.id)?BENCH_SETTLE_SECONDS:.6;
    applyAmbientLifePose(entry.routinePreview,{pose:clip.id,animPhase:remaining>settle?elapsed:-Math.max(.01,remaining),previewWaterY:0},undefined,entry.routinePreview.fixtureY,entry.routinePreview.benchEdge);
  }
}
