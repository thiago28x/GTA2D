/* ============================================================
   state.js — único lugar com estado mutável compartilhado
   ============================================================ */
(function (GTB) {
  "use strict";

  var D = GTB.DEFAULTS;

  GTB.state = {
    // Cena / câmera
    angle: D.angle,          // graus — direção do carro
    gap: D.gap,              // px de deslocamento por fatia (na grade original)
    zoom: D.zoom,
    speed: D.speed,
    spinning: !GTB.REDUCE_MOTION,

    camAngle: D.camAngle,    // graus — onde a câmera está na órbita
    orbitSpeed: D.orbitSpeed,
    tilt: D.tilt,            // 1 = de cima, 0.45 = baixa
    orbiting: !GTB.REDUCE_MOTION,

    mapOn: true,             // mini mapa de contexto sob o carro

    // Mundo / direção
    carX: D.carX,
    carY: D.carY,            // posição do carro no mundo
    carVel: D.carVel,        // velocidade atual (unidades de mundo / frame)
    keys: {},                // teclas pressionadas (WASD)

    // Sprites
    paintHex: GTB.PAINTS[0].hex,
    layers: []               // as 7 fatias, preenchidas por sprites.rebuild()
  };
})(window.GTB = window.GTB || {});
