/* ============================================================
   main.js — bootstrap: monta as fatias, liga os controles e inicia o loop
   ============================================================ */
(function (GTB) {
  "use strict";

  function boot() {
    GTB.sprites.rebuild();
    GTB.input.init();
    GTB.render.init();
    requestAnimationFrame(GTB.render.frame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window.GTB = window.GTB || {});
