import assert from "node:assert/strict";
import { test } from "node:test";
import { createObjectBrowserFilter,createEditorObjectBrowser } from "./editor-object-browser.js";
import { assetSearchTags } from "../shared/asset-search-tags.js";
import { createEditorAssetBrowser } from "./editor-asset-browser.js";

test("object browser filters all authored records by mode, category, source, name and ID with live renamed record cache",()=>{
  const flower={id:"obj-1",name:"Yellow flower",category:"foliage",source:"default"};
  const prop={id:"obj-2",name:"Blue bench",category:"prop",source:"added"};
  const deleted={id:"obj-3",name:"Blue tree",category:"foliage",deleted:true,source:"added"};
  const records=[flower,prop,deleted],filter=createObjectBrowserFilter({isFoliageEditable:r=>r.category==="foliage"});
  const match=(mode,category,query)=>filter(records,{mode,category,query}).matching;
  assert.deepEqual(match("objects","",""),[flower,prop]);
  assert.deepEqual(match("objects","added",""),[prop]);
  assert.deepEqual(match("objects","prop"," OBJ-2 "),[prop]);
  assert.deepEqual(match("foliage","prop","yellow"),[flower]);
  assert.deepEqual(match("foliage","added","blue"),[]);
  assert.deepEqual(match("objects","","blue"),[prop]);
  prop.name="Green bench";assert.deepEqual(match("objects","","blue"),[]);
  assert.deepEqual(match("objects","","green"),[prop]);
  assert.notEqual(filter(records,{mode:"objects",category:"",query:"green"}).key,filter(records,{mode:"foliage",category:"",query:"green"}).key);
});

test("object browser search matches catalog tags and generic label behind unique names, and refreshes on assetType change",()=>{
  const catalog=new Map([
    ["house:barberShop",{label:"Barber Shop",tags:assetSearchTags("house:barberShop")}],
    ["house:afterhoursCustoms",{label:"Afterhours Customs",tags:assetSearchTags("house:afterhoursCustoms")}],
  ]);
  const searchForRecord=r=>{
    const def=catalog.get(r.assetType);
    return `${r.assetType??""} ${def?.label??""} ${(def?.tags??[]).join(" ")}`;
  };
  const barber={id:"vk-lot-34",name:"Citrus Clippers",category:"building",assetType:"house:barberShop"};
  const customs={id:"vk-afterhours-1",name:"Afterhours Customs",category:"building",assetType:"house:afterhoursCustoms"};
  const filter=createObjectBrowserFilter({isFoliageEditable:()=>false,searchForRecord});
  const match=query=>filter([barber,customs],{mode:"objects",query}).matching;
  assert.deepEqual(match("hair stylist"),[barber]);
  assert.deepEqual(match("salon"),[barber]);
  assert.deepEqual(match("mod shop"),[customs]);
  assert.deepEqual(match("tuning"),[customs]);
  assert.deepEqual(match("citrus barber"),[barber]);
  assert.deepEqual(match("citrus clippers"),[barber]);
  assert.deepEqual(match("house:barbershop"),[barber]);
  // Live assetType edits invalidate the cached search text.
  barber.assetType="house:afterhoursCustoms";
  assert.deepEqual(match("barber"),[]);
  assert.deepEqual(match("mod shop"),[barber,customs]);
});

function fakeDocument(){
  const doc={activeElement:null};
  class Element{
    constructor(tag){this.tag=tag;this.ownerDocument=doc;this.children=[];this.parentElement=null;this.dataset={};this.events={};this.attributes={};this.value="";this.scrollTop=0;this.clientHeight=420;this.style={};this.hidden=false;this.textContent="";this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,v)=>v?this.classes.add(x):this.classes.delete(x)};}
    get firstElementChild(){return this.children[0]??null;}
    get nextElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)+1]??null;}
    replaceChildren(...kids){for(const child of [...this.children])child.remove();this.append(...kids);}
    appendChild(kid){this.append(kid);return kid;}
    append(...kids){for(const kid of kids)this.insertBefore(kid,null);}
    insertBefore(child,next){child.remove();child.parentElement=this;this.children.splice(next?this.children.indexOf(next):this.children.length,0,child);}
    remove(){if(this.parentElement){this.parentElement.children.splice(this.parentElement.children.indexOf(this),1);this.parentElement=null;}}
    addEventListener(type,fn){this.events[type]=fn;}
    setAttribute(name,value){this.attributes[name]=String(value);}
    closest(){return this.tag==="button"?this:this.parentElement?.closest();}
    focus(){doc.activeElement=this;this.parentElement?.dispatch("focusin",{target:this});}
    blur(){if(doc.activeElement===this)doc.activeElement=null;}
    dispatch(key,event={}){this.events[key]?.({target:this,currentTarget:this,stopPropagation(){},...event});}
  }
  doc.createElement=tag=>new Element(tag);
  return doc;
}
test("asset controller restores authored folds, filters shelves and forwards original asset; rapid typing coalesces",()=>{
  const saved={raf:globalThis.requestAnimationFrame,caf:globalThis.cancelAnimationFrame};
  let scheduled,frames=0,lastChoice;
  globalThis.requestAnimationFrame=fn=>{scheduled=fn;return ++frames;};
  globalThis.cancelAnimationFrame=()=>{scheduled=null;};
  try{
    const doc=fakeDocument(),make=tag=>doc.createElement(tag);
    const palette=make("div"),foliagePalette=make("div"),shelvesRoot=make("div"),searchInput=make("input"),
      resultsLabel=make("div"),emptyLabel=make("div"),scroll=make("div");
    const house={id:"a",type:"house:rose",label:"Rose Cottage"},other={id:"b",type:"prop:blue",label:"Blue Bench"},plant={id:"p",type:"foliage:palm",label:"Palm"};
    const controller=createEditorAssetBrowser({palette,foliagePalette,shelvesRoot,searchInput,resultsLabel,emptyLabel,scroll,
      shelves:[["all","All","x"],["homes","Homes","h"],["props","Props","p"]],
      groups:[{label:"Houses",items:[house],shelf:"homes",search:"Residential"},{label:"Furniture",items:[other],shelf:"props"}],
      foliageGroups:[{label:"Palms",items:[plant],open:true}],onChoose:(item,button)=>lastChoice={item,button}});
    assert.equal(resultsLabel.textContent,"2 assets");assert.equal(palette.children[0].children[1].children.length,0);
    assert.equal(foliagePalette.children[0].children[1].children.length,1);
    const homes=palette.children[0],props=palette.children[1];
    homes.open=true;homes.dispatch("toggle");const homeButton=homes.children[1].children[0];
    homes.children[1].dispatch("click",{target:homeButton});assert.equal(lastChoice.item,house);
    controller.setActiveButton(homeButton);assert(homeButton.classes.has("active"));
    searchInput.value="b";searchInput.dispatch("input");searchInput.value="blue";searchInput.dispatch("input");
    assert.equal(frames,1);scheduled();
    assert(homes.hidden);assert(props.open);assert.equal(resultsLabel.textContent,"1 asset");
    const propButton=props.children[1].children[0];controller.setActiveButton(propButton);
    assert(!homeButton.classes.has("active"));assert(propButton.classes.has("active"));
    let stopped=false;searchInput.dispatch("keydown",{key:"Escape",stopPropagation(){stopped=true;}});
    assert(stopped);assert.equal(searchInput.value,"");assert(homes.open);assert(!props.open);assert.equal(resultsLabel.textContent,"2 assets");
    scroll.scrollTop=99;shelvesRoot.children[2].dispatch("click");
    assert(homes.hidden);assert(!props.hidden);assert.equal(scroll.scrollTop,0);assert.equal(resultsLabel.textContent,"1 asset");
    assert.equal(shelvesRoot.children[2].attributes["aria-pressed"],"true");
  }finally{globalThis.requestAnimationFrame=saved.raf;globalThis.cancelAnimationFrame=saved.caf;}
});

test("object browser adapter owns controls and uses current records and selection after map/filter changes",()=>{
  const saved=globalThis.ResizeObserver;globalThis.ResizeObserver=class{observe(){}disconnect(){}};
  try{
    const doc=fakeDocument(),make=tag=>doc.createElement(tag),list=make("div"),count=make("span"),search=make("input"),category=make("select");
    const a={id:"a",category:"building",name:"Cafe",source:"default"},b={id:"b",category:"foliage",name:"Palm",source:"added"};
    let records=[a,b],mode="objects",selected=null,clicked,focused;
    const browser=createEditorObjectBrowser({list,count,search,category,readRecords:()=>records,readMode:()=>mode,
      isFoliageEditable:r=>r.category==="foliage",recordLabel:r=>r.name,recordCategory:r=>r.category,selected:r=>r===selected,
      onSelect:(rec,additive)=>clicked={rec,additive},onFocus:rec=>focused=rec});
    browser.refresh();assert.equal(count.textContent,"2");
    const content=list.firstElementChild,row=content.children[0];
    content.dispatch("click",{target:row,shiftKey:true});assert.equal(clicked.rec,a);assert(clicked.additive);
    content.dispatch("dblclick",{target:row});assert.equal(focused,a);
    selected=a;browser.selectionChanged();assert(row.classes.has("selected"));
    search.value="palm";search.dispatch("input");assert.equal(count.textContent,"1");
    const newer={...b,name:"Palm II"};records=[newer];browser.refresh();
    const palmRow=content.children[0];content.dispatch("click",{target:palmRow,shiftKey:false});assert.equal(clicked.rec,newer);
    search.value="";category.value="building";category.dispatch("change");assert.equal(count.textContent,"0");
    mode="foliage";browser.refresh();assert.equal(count.textContent,"1");
  }finally{globalThis.ResizeObserver=saved;}
});

test("same-map refresh keeps scroll, map switch resets old viewport and focused record scope",()=>{
  const saved=globalThis.ResizeObserver;globalThis.ResizeObserver=class{observe(){}disconnect(){}};
  try{
    const doc=fakeDocument(),make=tag=>doc.createElement(tag),list=make("div"),count=make("span"),search=make("input"),category=make("select");
    const records=Array.from({length:200},(_,i)=>({id:"object-"+i,category:"building",name:"House "+i}));
    let map="one";
    const browser=createEditorObjectBrowser({list,count,search,category,readRecords:()=>records,readMode:()=>"objects",readScope:()=>map,
      isFoliageEditable:()=>false,recordLabel:r=>r.name,recordCategory:r=>r.category,selected:()=>false,onSelect(){},onFocus(){}});
    browser.refresh();
    list.scrollTop=1200;browser.refresh();
    assert.equal(list.scrollTop,1200);
    const row=list.firstElementChild.firstElementChild;row.focus();assert.equal(doc.activeElement,row);
    map="two";browser.refresh();
    assert.equal(list.scrollTop,0);assert.equal(doc.activeElement,null);
    assert.equal(list.firstElementChild.firstElementChild.dataset.id,"object-0");
    assert.equal(list.firstElementChild.firstElementChild.tabIndex,0);
  }finally{globalThis.ResizeObserver=saved;}
});
