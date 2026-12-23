import { makeUiTranslator } from "../shared/ui-locale.js";

export const populationPanelText=makeUiTranslator([
  ["Density is saved to the map. Lane availability updates when the preview resumes.","A densidade é salva no mapa. A disponibilidade das vias é atualizada quando a prévia voltar.","La densidad se guarda en el mapa. La disponibilidad de carriles se actualiza al reanudar la vista previa.","La densità viene salvata nella mappa. La disponibilità delle corsie si aggiorna alla ripresa dell’anteprima."],
  ["Select a road to adjust its density.","Selecione uma via para ajustar sua densidade.","Selecciona una vía para ajustar su densidad.","Seleziona una strada per regolarne la densità."],
  ["Preview paused · density edits still save","Prévia pausada · alterações de densidade continuam sendo salvas","Vista previa pausada · los cambios de densidad se siguen guardando","Anteprima sospesa · le modifiche alla densità vengono comunque salvate"],
  ["Preparing population preview…","Preparando prévia de população…","Preparando vista previa de población…","Preparazione dell’anteprima della popolazione…"],
]);
const t=populationPanelText;

// Population authoring fields can be edited independently of the expensive
// optional running simulation. Reuse the same controller for cars and people.
export function createPopulationFields(prefix,normalize,{doc=globalThis.document,statsId=prefix+"Stats"}={}){
  const $=suffix=>doc.getElementById(prefix+suffix);
  let roadSignature="";
  function setNumber(input,value){
    if(doc.activeElement!==input&&input.value!==String(value))input.value=value;
  }
  function sync(map,settings=normalize(map[prefix==="traffic"?"traffic":"pedestrians"],map.roads?.paths??[])){
    const paths=map.roads?.paths??[],road=$("Road");
    const choices=paths.map(r=>[r.id,(r.name||r.id)+(settings.roads[r.id]!=null?" · "+settings.roads[r.id]+"×":"")]);
    const stamp=JSON.stringify(choices);
    if(stamp!==roadSignature){
      roadSignature=stamp;
      const previous=road.value;
      road.replaceChildren(new Option("All roads",""));
      for(const [id,label] of choices)road.add(new Option(label,id));
      if(choices.some(([id])=>id===previous))road.value=previous;
    }
    setNumber($("Spacing"),settings.spacing);setNumber($("Limit"),settings.limit);
    return {settings,paths,roadId:road.value};
  }
  function authoringHint(state,paused){
    const {settings,paths,roadId}=state;
    const valid=Boolean(roadId&&paths.some(r=>r.id===roadId));
    $("Weight").disabled=!valid;
    setNumber($("Weight"),valid?settings.roads[roadId]??1:1);
    $("Hint").textContent=valid
      ?t("Density is saved to the map. Lane availability updates when the preview resumes.")
      :t("Select a road to adjust its density.");
    doc.getElementById(statsId).textContent=t(paused?"Preview paused · density edits still save":"Preparing population preview…");
  }
  return {sync,authoringHint};
}
