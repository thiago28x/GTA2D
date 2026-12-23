// Numeric editor population fields are full simulation edits, not cheap live
// paint dabs. Commit once when the number is finalized (change / Enter blur).
export function bindPopulationNumber(input,commit){
  input.onchange=()=>commit(input);
  input.oninput=null;
  input.addEventListener("keydown",event=>{
    if(event.key==="Enter"){
      event.preventDefault();event.stopPropagation();
      input.blur();
    }
  });
}
export function populationSettingEdit(normalize,raw,paths,field,value,roadId){
  const prior=normalize(raw,paths);
  const read=settings=>field==="weight"?settings.roads[roadId]??1:settings[field];
  if(!Number.isFinite(value)||!["spacing","limit","weight"].includes(field)||
    (field==="weight"&&(!roadId||!paths.some(p=>p.id===roadId))))return {settings:prior,value:read(prior),changed:false};
  const draft={...prior,roads:{...prior.roads}};
  if(field==="weight")draft.roads[roadId]=value;
  else draft[field]=value;
  const settings=normalize(draft,paths);
  return {settings,value:read(settings),changed:JSON.stringify(prior)!==JSON.stringify(settings)};
}
