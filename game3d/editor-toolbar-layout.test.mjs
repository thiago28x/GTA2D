import assert from "node:assert/strict";
import { test } from "node:test";
import { createEditorToolbarLayout } from "./editor-toolbar-layout.js";
test("stationary toolbar motion uses one layout measurement; resize, explicit UI change and menu width invalidate",()=>{
  const original=globalThis.ResizeObserver;let callback,observed=0,disconnected=false,reads=0,redraw=0;
  globalThis.ResizeObserver=class{constructor(fn){callback=fn;}observe(){observed++;}disconnect(){disconnected=true;}};
  let width=1000,toolW=180,menuH=200;
  const layout=createEditorToolbarLayout({
    canvas:{get clientWidth(){reads++;return width;},get clientHeight(){reads++;return 600;}},
    palette:{get offsetWidth(){reads++;return 236;}},
    right:{get offsetWidth(){reads++;return 288;}},
    topbar:{getBoundingClientRect(){reads++;return {bottom:55};}},
    toolbar:{get offsetWidth(){reads++;return toolW;}},
    menu:{get offsetHeight(){reads++;return menuH;}},
    onResize:()=>redraw++,
  });
  try{
    for(let frame=0;frame<100;frame++){
      const v=layout.viewport();
      assert.deepEqual(v,{width:1000,height:600,minX:242,maxX:706,minY:60});
      assert.equal(layout.toolbarWidth(),180);
      assert.equal(layout.menuHeight(258,528),200);
    }
    assert.equal(reads,7);assert.equal(observed,6);
    const revision=layout.revision;width=900;toolW=200;menuH=220;callback();
    assert.equal(redraw,1);assert.notEqual(layout.revision,revision);
    assert.equal(layout.viewport().maxX,606);
    assert.equal(layout.toolbarWidth(),200);assert.equal(layout.menuHeight(258,528),220);
    assert.equal(reads,14);
    menuH=300;assert.equal(layout.menuHeight(174,528),300);assert.equal(reads,15);
    toolW=230;assert.equal(layout.toolbarWidth(true),230);assert.equal(reads,16);
    layout.invalidate();assert.equal(layout.viewport().width,900);assert.equal(reads,21);
    layout.dispose();assert(disconnected);
  }finally{globalThis.ResizeObserver=original;}
});
