import assert from "node:assert/strict";
import { test } from "node:test";
import { assetSearchTerms,assetPaletteEntries,assetPaletteMatches,createLazyAssetButtons } from "./editor-lazy-palette.js";
import { assetSearchTags } from "../shared/asset-search-tags.js";
test("matching searches metadata regardless of DOM and retains aliases, labels, IDs, and whitespace",()=>{
  const items=[{type:"house:abc",label:"Rusty Shop"},{type:"house:def",label:"Blue Bar"}];
  const entries=assetPaletteEntries(items,"Harbor Stores","Commercial");
  assert.deepEqual(assetPaletteMatches(entries,assetSearchTerms("rusty  COMMERCIAL")).map(e=>e.item),[items[0]]);
  assert.deepEqual(assetPaletteMatches(entries,assetSearchTerms("house:def stores")).map(e=>e.item),[items[1]]);
  assert.equal(assetPaletteMatches(entries,assetSearchTerms("   ")),entries);
  assert.deepEqual(assetPaletteMatches(entries,assetSearchTerms("unknown")),[]);
  assert(entries.every(e=>e.button===null));
});
test("curated functional tags make uniquely named venues findable by use and synonym",()=>{
  const barber={type:"house:barberShop",label:"Barber Shop",tags:assetSearchTags("house:barberShop")};
  const customs={type:"house:afterhoursCustoms",label:"Afterhours Customs",tags:assetSearchTags("house:afterhoursCustoms")};
  const entries=assetPaletteEntries([barber,customs],"Shops","Commercial");
  assert.deepEqual(assetPaletteMatches(entries,assetSearchTerms("hair stylist")).map(e=>e.item),[barber]);
  assert.deepEqual(assetPaletteMatches(entries,assetSearchTerms("mod shop")).map(e=>e.item),[customs]);
  assert.deepEqual(assetPaletteMatches(entries,assetSearchTerms("salon")).map(e=>e.item),[barber]);
  assert.deepEqual(assetPaletteMatches(entries,assetSearchTerms("tuning")).map(e=>e.item),[customs]);
});
test("collapsed shelf builds zero buttons; search builds only matches; delegated click uses exact item",()=>{
  const items=Array.from({length:508},(_,i)=>({type:"asset:"+i,label:"Model "+i}));
  const entries=assetPaletteEntries(items,"Props");
  let created=0,selected;
  const grid={children:[],events:{},addEventListener(key,fn){this.events[key]=fn;},get firstElementChild(){return this.children[0]??null;},insertBefore(button,next){button.remove();button.parentElement=this;this.children.splice(next?this.children.indexOf(next):this.children.length,0,button);}};
  grid.ownerDocument={createElement(){created++;return {dataset:{},parentElement:null,closest(){return this;},get nextElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)+1]??null;},remove(){if(this.parentElement){this.parentElement.children.splice(this.parentElement.children.indexOf(this),1);this.parentElement=null;}}};}};
  const view=createLazyAssetButtons(grid,entries,(item,button)=>selected={item,button});
  assert.equal(created,0);
  const matches=assetPaletteMatches(entries,assetSearchTerms("asset:507"));
  assert(view.render(matches));assert.equal(created,1);
  const button=grid.children[0];
  grid.events.click({target:button});assert.equal(selected.item,items[507]);assert.equal(selected.button,button);
  assert(!view.render([...matches]));assert.equal(created,1);
  view.render(assetPaletteMatches(entries,assetSearchTerms("asset:11")));
  assert.equal(button.parentElement,null);
  const before=created;
  view.render(matches);
  assert.equal(grid.children[0],button);assert.equal(created,before);
  view.render([]);assert.equal(grid.children.length,0);
  // Filtering a stale detached target never sends the wrong asset to placement.
  selected=null;grid.events.click({target:button});assert.equal(selected,null);
});
