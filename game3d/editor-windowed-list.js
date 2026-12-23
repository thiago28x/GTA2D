// Fixed-height, bounded DOM for authoring lists. The data itself stays intact;
// only visible rows + overscan (and an actively focused row) are mounted.
// A keyboard can move through all results, not just the mounted buttons.
export function listWindow(count,scrollTop,height,rowHeight=34,overscan=5){
  const maxScroll=Math.max(0,count*rowHeight-Math.max(0,height));
  const scroll=Math.min(maxScroll,Math.max(0,scrollTop));
  const start=Math.max(0,Math.floor(scroll/rowHeight)-overscan);
  const end=Math.min(count,Math.ceil((scroll+Math.max(height,rowHeight))/rowHeight)+overscan);
  return {start,end,scroll};
}
export function listKeyIndex(key,index,count,pageSize){
  if(count<=0)return -1;
  switch(key){
    case "ArrowDown":return Math.min(count-1,index+1);
    case "ArrowUp":return Math.max(0,index-1);
    case "Home":return 0;
    case "End":return count-1;
    case "PageDown":return Math.min(count-1,index+Math.max(1,pageSize));
    case "PageUp":return Math.max(0,index-Math.max(1,pageSize));
    default:return -1;
  }
}
const setText=(node,value)=>{const next=String(value??"");if(node.textContent!==next)node.textContent=next;};
export function createEditorWindowedList(host,{key,label,meta,selected,onClick,onDoubleClick,empty="",rowHeight=34,badge=false}){
  const doc=host.ownerDocument, content=doc.createElement("div"), emptyNode=doc.createElement("div");
  content.className="windowed-list-content";content.style.position="relative";
  emptyNode.className="windowed-list-empty";emptyNode.textContent=empty;
  host.classList.add("windowed-list-host");
  host.replaceChildren(content,emptyNode);
  const mounted=new Map();
  let items=[],indices=new Map(),activeKey=null,frame=0;
  const selectedRow=(item)=>Boolean(selected?.(item));
  function makeRow(id){
    const button=doc.createElement("button"), name=doc.createElement("span"), detail=doc.createElement("span");
    button.type="button";button.className="item";button.dataset.id=id;
    button.style.position="absolute";button.style.left="0";button.style.right="0";button.style.height=rowHeight+"px";
    if(badge)detail.className="badge";
    button.append(name,detail);
    const row={button,name,detail};mounted.set(id,row);
    return row;
  }
  function render(){
    frame=0;
    const viewport=host.clientHeight;
    const {start,end,scroll}=listWindow(items.length,host.scrollTop,viewport,rowHeight);
    if(host.scrollTop!==scroll&&viewport>0)host.scrollTop=scroll;
    const ids=new Set(), wanted=[];
    for(let index=start;index<end;index++)wanted.push(index);
    const focused=doc.activeElement;
    const focusedId=focused?.parentElement===content?focused.dataset.id:null;
    const focusedIndex=indices.get(focusedId);
    if(focusedIndex!==undefined&&(focusedIndex<start||focusedIndex>=end))wanted.push(focusedIndex);
    // If the old roving row scrolled away, tab returns to the visible section.
    if(focusedIndex===undefined && (!indices.has(activeKey)||indices.get(activeKey)<start||indices.get(activeKey)>=end))
      activeKey=items[start]?String(key(items[start])):null;
    for(const index of wanted){
      const item=items[index],id=String(key(item));ids.add(id);
      const row=mounted.get(id)??makeRow(id);
      row.button.style.top=index*rowHeight+"px";
      row.button.tabIndex=id===activeKey?0:-1;
      row.button.classList.toggle("selected",selectedRow(item));
      setText(row.name,label(item));setText(row.detail,meta(item));
      const title=label(item)+" · "+meta(item);
      if(row.button.title!==title)row.button.title=title;
      if(row.button.parentElement!==content)content.append(row.button);
    }
    for(const [id,row] of mounted)if(!ids.has(id)){row.button.remove();mounted.delete(id);}
    // Preserve natural DOM traversal order for screen readers after scrolling.
    let next=content.firstElementChild;
    for(const index of wanted.sort((a,b)=>a-b)){
      const button=mounted.get(String(key(items[index]))).button;
      if(button===next)next=next.nextElementSibling;
      else content.insertBefore(button,next);
    }
  }
  function queue(){
    if(frame)return;
    frame=requestAnimationFrame(render);
  }
  function setItems(next,{resetScroll=false}={}){
    if(resetScroll){
      const focused=doc.activeElement;
      if(focused?.parentElement===content)focused.blur?.();
      activeKey=null;
    }
    items=next;indices=new Map(items.map((item,i)=>[String(key(item)),i]));
    const height=items.length*rowHeight+"px";
    if(content.style.height!==height)content.style.height=height;
    emptyNode.hidden=items.length>0;
    content.hidden=!items.length;
    if(resetScroll)host.scrollTop=0;
    if(frame)cancelAnimationFrame(frame);
    render();
  }
  function eventItem(event){
    const row=event.target.closest?.("button[data-id]");
    if(!row||row.parentElement!==content)return null;
    const index=indices.get(row.dataset.id);
    return index===undefined?null:items[index];
  }
  content.addEventListener("click",e=>{const item=eventItem(e);if(item!==null)onClick?.(item,e);});
  content.addEventListener("dblclick",e=>{const item=eventItem(e);if(item!==null)onDoubleClick?.(item,e);});
  content.addEventListener("focusin",e=>{const item=eventItem(e);if(item===null)return;activeKey=String(key(item));for(const [id,row] of mounted)row.button.tabIndex=id===activeKey?0:-1;});
  content.addEventListener("keydown",e=>{
    const item=eventItem(e);if(item===null||e.altKey||e.ctrlKey||e.metaKey)return;
    const index=listKeyIndex(e.key,indices.get(String(key(item))),items.length,Math.floor(host.clientHeight/rowHeight));
    if(index<0)return;
    e.preventDefault();e.stopPropagation();
    const top=index*rowHeight;
    if(top<host.scrollTop)host.scrollTop=top;
    if(top+rowHeight>host.scrollTop+host.clientHeight)host.scrollTop=top+rowHeight-host.clientHeight;
    activeKey=String(key(items[index]));
    if(frame)cancelAnimationFrame(frame);render();
    mounted.get(activeKey)?.button.focus({preventScroll:true});
  });
  host.addEventListener("scroll",queue,{passive:true});
  const resize=new ResizeObserver(queue);resize.observe(host);
  return {
    setItems,
    refreshSelection(){for(const [id,row] of mounted){const index=indices.get(id);if(index!==undefined)row.button.classList.toggle("selected",selectedRow(items[index]));}},
    dispose(){resize.disconnect();if(frame)cancelAnimationFrame(frame);mounted.clear();}
  };
}
