/* ============================================================
   config.js — constantes e configuração inicial
   ============================================================ */
(function (GTB) {
  "use strict";

  // Tamanho de cada fatia, em pixels da grade original.
  GTB.W = 28;
  GTB.H = 56;

  GTB.PAINTS = [
    { name: "Vermelho", hex: "#d92b2b" },
    { name: "Azul",     hex: "#2b59d9" },
    { name: "Verde",    hex: "#1faa59" },
    { name: "Amarelo",  hex: "#f0b400" },
    { name: "Roxo",     hex: "#7c3aed" },
    { name: "Preto",    hex: "#33363e" },
    { name: "Branco",   hex: "#e3e4e0" }
  ];

  // Valores iniciais do estado. Também usados como referência pelo reset.
  GTB.DEFAULTS = {
    angle: 35,
    gap: 2,
    zoom: 1,
    speed: 1,
    camAngle: 0,
    orbitSpeed: 1,
    tilt: 1,
    carX: 0,
    carY: 0,
    carVel: 0
  };

  GTB.REDUCE_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
})(window.GTB = window.GTB || {});
