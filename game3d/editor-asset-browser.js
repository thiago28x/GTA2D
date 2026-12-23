import { assetSearchTerms, assetPaletteEntries, assetPaletteMatches, createLazyAssetButtons } from "./editor-lazy-palette.js";

/** Own asset UI state (shelves, folds, query, active button). Placement is
 * delegated unchanged to the editor; this controller never builds a mesh. */
export function createEditorAssetBrowser({palette,foliagePalette,shelvesRoot,searchInput,resultsLabel,emptyLabel,scroll,
  shelves,groups,foliageGroups,onChoose}){
  const doc=palette.ownerDocument;
  const searchableGroups=[];
  const iconByShelf=new Map(shelves.map(([id,,icon])=>[id,icon]));
  let activeShelf="all",wasSearching=false,searchFrame=0,activeButton=null;
  function addGroup(body,{label,items,open=false,shelf="",search=""},searchable){
    if(!items.length)return;
    const details=doc.createElement("details");
    details.open=open;
    const summary=doc.createElement("summary");
    summary.textContent=label;
    if(shelf){
      details.className="editor-fold";details.dataset.tone=shelf;summary.dataset.icon=iconByShelf.get(shelf);
    }
    const count=doc.createElement("span");
    count.className="editor-count";count.textContent=items.length;summary.append(count);
    const grid=doc.createElement("div");grid.className="grid";
    const entries=assetPaletteEntries(items,label,search),renderer=createLazyAssetButtons(grid,entries,onChoose);
    const group={details,entries,matches:entries,count,shelf,wasOpen:open};
    group.renderVisible=()=>{if(details.open&&!details.hidden)renderer.render(group.matches);};
    details.addEventListener("toggle",group.renderVisible);
    details.append(summary,grid);body.appendChild(details);
    if(searchable)searchableGroups.push(group);
    group.renderVisible();
  }
  for(const group of foliageGroups)addGroup(foliagePalette,group,false);
  for(const group of groups)addGroup(palette,group,true);
  for(const [key,label,icon] of shelves){
    const button=doc.createElement("button");
    button.type="button";button.textContent=label;
    button.dataset.shelf=key;button.dataset.tone=key;button.dataset.icon=icon;
    button.setAttribute("aria-pressed",String(key===activeShelf));
    button.addEventListener("click",()=>{
      activeShelf=key;
      for(const sibling of shelvesRoot.children)sibling.setAttribute("aria-pressed",String(sibling===button));
      filter();scroll.scrollTop=0;
    });
    shelvesRoot.append(button);
  }
  function filter(){
    if(searchFrame)cancelAnimationFrame(searchFrame);
    searchFrame=0;
    const terms=assetSearchTerms(searchInput.value),searching=terms.length>0;
    let matches=0;
    for(const group of searchableGroups){
      const {details,entries,count,shelf}=group;
      group.matches=assetPaletteMatches(entries,terms);
      const n=group.matches.length;
      if(searching&&!wasSearching)group.wasOpen=details.open;
      if(searching)details.open=n>0;
      else if(wasSearching)details.open=group.wasOpen;
      details.hidden=(activeShelf!=="all"&&shelf!==activeShelf)||n===0;
      if(count.textContent!==String(n))count.textContent=n;
      if(!details.hidden)matches+=n;
      group.renderVisible();
    }
    wasSearching=searching;
    resultsLabel.textContent=matches.toLocaleString()+(matches===1?" asset":" assets");
    emptyLabel.hidden=matches>0;
  }
  filter();
  searchInput.addEventListener("input",()=>{
    if(!searchFrame)searchFrame=requestAnimationFrame(filter);
  });
  searchInput.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&event.currentTarget.value){
      event.currentTarget.value="";filter();event.stopPropagation();
    }
  });
  return {
    setActiveButton(button){
      if(activeButton===button)return;
      activeButton?.classList.remove("active");activeButton=button;
      activeButton?.classList.add("active");
    }
  };
}
