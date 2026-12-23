import assert from "node:assert/strict";
import { test } from "node:test";
import { listWindow,listKeyIndex,createEditorWindowedList } from "./editor-windowed-list.js";
test("window count stays bounded at every 34px scroll position including bottom and shrink",()=>{
  const count=2232,height=420,row=34;
  let max=0;
  for(let top=0;top<count*row;top+=17){
    const {start,end,scroll}=listWindow(count,top,height,row);
    assert(start>=0&&end<=count&&end>=start);
    assert(start*row<=scroll);
    assert(end*row>=Math.min(count*row,scroll+height));
    max=Math.max(max,end-start);
  }
  assert(max<=24);
  assert.deepEqual(listWindow(2,999,420),{start:0,end:2,scroll:0});
  assert.deepEqual(listWindow(0,100,420),{start:0,end:0,scroll:0});
});
test("keyboard reaches all rows with one roving tab stop",()=>{
  assert.equal(listKeyIndex("End",0,2232,12),2231);
  assert.equal(listKeyIndex("ArrowDown",2231,2232,12),2231);
  assert.equal(listKeyIndex("ArrowUp",2231,2232,12),2230);
  assert.equal(listKeyIndex("Home",2230,2232,12),0);
  assert.equal(listKeyIndex("PageDown",0,2232,12),12);
  assert.equal(listKeyIndex("PageUp",12,2232,12),0);
  assert.equal(listKeyIndex("Enter",0,2232,12),-1);
  assert.equal(listKeyIndex("Home",0,0,12),-1);
});
function fakeDocument(){
  const doc={activeElement:null};
  class Element{
    constructor(tag){this.tag=tag;this.ownerDocument=doc;this.children=[];this.parentElement=null;this.style={};this.dataset={};this.events={};this.clientHeight=420;this.scrollTop=0;this.textContent="";this.classes=new Set();this.classList={add:x=>this.classes.add(x),toggle:(x,v)=>v?this.classes.add(x):this.classes.delete(x)};}
    get firstElementChild(){return this.children[0]??null;}
    get nextElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)+1]??null;}
    append(...children){for(const child of children)this.insertBefore(child,null);}
    insertBefore(child,next){child.remove();child.parentElement=this;this.children.splice(next?this.children.indexOf(next):this.children.length,0,child);}
    remove(){if(this.parentElement){this.parentElement.children.splice(this.parentElement.children.indexOf(this),1);this.parentElement=null;}}
    replaceChildren(...children){for(const child of [...this.children])child.remove();this.append(...children);}
    addEventListener(key,fn){this.events[key]=fn;}
    closest(){return this.tag==="button"?this:this.parentElement?.closest();}
    focus(){doc.activeElement=this;this.parentElement?.events.focusin?.({target:this});}
    dispatch(key,event={}){this.events[key]?.({target:this,preventDefault(){},stopPropagation(){},...event});}
  }
  doc.createElement=tag=>new Element(tag);
  return doc;
}
test("large actual-size index creates only visible DOM, preserves focus and resolves latest record",()=>{
  const orig={raf:globalThis.requestAnimationFrame,caf:globalThis.cancelAnimationFrame,resize:globalThis.ResizeObserver};
  let scheduled, selected=new Set(),clicked=null;
  globalThis.requestAnimationFrame=fn=>{scheduled=fn;return 1;};
  globalThis.cancelAnimationFrame=()=>{scheduled=null;};
  globalThis.ResizeObserver=class{observe(){} disconnect(){}};
  try{
    const doc=fakeDocument(),host=doc.createElement("div");
    const rows=Array.from({length:2232},(_,i)=>({id:"object-"+i,name:"Tree "+i,category:"Foliage"}));
    const view=createEditorWindowedList(host,{key:r=>r.id,label:r=>r.name,meta:r=>r.category,selected:r=>selected.has(r.id),onClick:r=>clicked=r,empty:"None"});
    view.setItems(rows);
    const content=host.firstElementChild;
    assert(content.children.length<=24);
    const first=content.children[0];first.focus();
    selected.add(rows[0].id);view.refreshSelection();assert(first.classes.has("selected"));
    const replacement={...rows[0],name:"Renamed tree"};
    view.setItems([replacement,...rows.slice(1)]);
    assert.equal(content.children[0],first);
    content.dispatch("click",{target:first});assert.equal(clicked,replacement);
    content.dispatch("keydown",{key:"End",target:first});
    assert.equal(doc.activeElement.dataset.id,rows.at(-1).id);
    assert(host.scrollTop>70000);
    assert(content.children.length<=25);
    assert(content.children.some(r=>r.dataset.id===rows.at(-1).id));
    host.dispatch("scroll");host.dispatch("scroll");assert(scheduled);scheduled();
    assert(content.children.length<=25);
    view.setItems([],{resetScroll:true});
    assert.equal(content.children.length,0);assert.equal(host.children[1].hidden,false);
    view.dispose();
  }finally{
    globalThis.requestAnimationFrame=orig.raf;globalThis.cancelAnimationFrame=orig.caf;globalThis.ResizeObserver=orig.resize;
  }
});
