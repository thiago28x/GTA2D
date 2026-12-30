// Search the catalog metadata independently from the expensive DOM buttons.
export function assetSearchTerms(query){
  return String(query??"").trim().toLowerCase().split(/\s+/).filter(Boolean);
}
export function assetPaletteEntries(items,name,aliases=""){
  return items.map((item,index)=>({item,index,search:`${item.label} ${item.type} ${name} ${aliases} ${(item.tags??[]).join(" ")}`.toLowerCase(),button:null}));
}
export function assetPaletteMatches(entries,terms){
  return terms.length?entries.filter(entry=>terms.every(term=>entry.search.includes(term))):entries;
}
export function createLazyAssetButtons(grid,entries,onChoose){
  const doc=grid.ownerDocument;
  let visible=[];
  grid.addEventListener("click",event=>{
    const button=event.target.closest?.("button[data-asset-index]");
    if(!button||button.parentElement!==grid)return;
    const entry=entries[Number(button.dataset.assetIndex)];
    if(entry?.button===button)onChoose(entry.item,button);
  });
  return {
    render(matches){
      if(matches.length===visible.length&&matches.every((entry,i)=>entry===visible[i]))return false;
      visible=matches;
      const buttons=[];
      for(const entry of matches){
        if(!entry.button){
          const button=doc.createElement("button");
          button.type="button";button.textContent=entry.item.label;button.title=`Place: ${entry.item.label}`;
          button.dataset.assetIndex=String(entry.index);entry.button=button;
        }
        buttons.push(entry.button);
      }
      const keep=new Set(buttons);
      for(const child of [...grid.children])if(!keep.has(child))child.remove();
      let next=grid.firstElementChild;
      for(const button of buttons){
        if(button===next)next=next.nextElementSibling;
        else grid.insertBefore(button,next);
      }
      return true;
    },
  };
}
