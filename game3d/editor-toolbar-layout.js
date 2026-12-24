// Sidebar and contextual toolbar dimensions change on edits/resizes, not on
// every map pointer move. Cache layout reads until ResizeObserver or a known
// control visibility change invalidates them.
export function createEditorToolbarLayout({canvas,palette,right,topbar,toolbar,menu,onResize}){
  let revision=0,viewport=null,toolbarWidth=null,menuMeasurement=null;
  const invalidate=()=>{revision++;viewport=null;toolbarWidth=null;menuMeasurement=null;};
  const observer=new ResizeObserver(()=>{invalidate();onResize?.();});
  for(const node of [canvas,palette,right,topbar,toolbar,menu])observer.observe(node);
  return {
    get revision(){return revision;},
    invalidate,
    viewport(){
      if(!viewport){
        const width=canvas.clientWidth;
        viewport={width,height:canvas.clientHeight,minX:palette.offsetWidth+6,
          maxX:width-right.offsetWidth-6,minY:topbar.getBoundingClientRect().bottom+5};
      }
      return viewport;
    },
    toolbarWidth(force=false){if(force||toolbarWidth===null)toolbarWidth=toolbar.offsetWidth;return toolbarWidth;},
    menuHeight(width,maxHeight){
      if(!menuMeasurement||menuMeasurement.width!==width||menuMeasurement.maxHeight!==maxHeight)
        menuMeasurement={width,maxHeight,value:menu.offsetHeight};
      return menuMeasurement.value;
    },
    dispose(){observer.disconnect();}
  };
}
