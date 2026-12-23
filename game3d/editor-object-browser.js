import { createEditorWindowedList } from "./editor-windowed-list.js";

// Browser filtering uses authored record metadata only. It has no knowledge
// of Three, placement/history, editable scene layers, or map save state.
export function createObjectBrowserFilter({isFoliageEditable}){
  const searchText=new WeakMap();
  return (records,{mode,category="",query=""})=>{
    const q=query.trim().toLowerCase(),cat=mode==="foliage"?"":category;
    const matching=[];
    for(const rec of records){
      if(rec.deleted)continue;
      if(mode==="foliage"&&!isFoliageEditable(rec))continue;
      if(cat==="added"&&rec.source==="default")continue;
      if(cat&&cat!=="added"&&rec.category!==cat)continue;
      if(q){
        let cached=searchText.get(rec);
        if(cached?.name!==rec.name||cached?.id!==rec.id){
          cached={name:rec.name,id:rec.id,text:`${rec.name} ${rec.id}`.toLowerCase()};
          searchText.set(rec,cached);
        }
        if(!cached.text.includes(q))continue;
      }
      matching.push(rec);
    }
    return {matching,key:JSON.stringify([mode,cat,q])};
  };
}

export function createEditorObjectBrowser({list,count,search,category,readRecords,readMode,readScope=()=>null,isFoliageEditable,
  recordLabel,recordCategory,selected,onSelect,onFocus}){
  const filter=createObjectBrowserFilter({isFoliageEditable});
  let view,previousKey="";
  function refresh(){
    view??=createEditorWindowedList(list,{
      key:rec=>rec.id,label:recordLabel,meta:recordCategory,selected,
      onClick:(rec,e)=>onSelect(rec,e.shiftKey),
      onDoubleClick:rec=>onFocus(rec),
      empty:"No objects match."
    });
    const {matching,key}=filter(readRecords(),{mode:readMode(),category:category.value,query:search.value});
    const scopedKey=JSON.stringify([readScope(),key]);
    view.setItems(matching,{resetScroll:previousKey!==scopedKey});previousKey=scopedKey;
    const display=matching.length.toLocaleString();
    if(count.textContent!==display)count.textContent=display;
  }
  search.addEventListener("input",refresh);
  category.addEventListener("change",refresh);
  return {refresh,selectionChanged(){view?.refreshSelection();}};
}
