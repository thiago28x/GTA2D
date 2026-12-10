/* ============================================================
   sprites.js — as 7 fatias 2D do carro, desenhadas pixel a pixel

   Grade 28×56. Frente do carro = topo (y pequeno). Traseira = y grande.
   Cada fatia é um canvas transparente; o "3D" vem do empilhamento com
   deslocamento vertical feito em render.js.
   ============================================================ */
(function (GTB) {
  "use strict";

  var W = GTB.W, H = GTB.H;
  var shade = GTB.util.shade, layer = GTB.util.layer,
      R = GTB.util.R, body = GTB.util.body;

  function buildLayers() {
    var paintHex = GTB.state.paintHex;
    var P = {
      base: paintHex,
      light: shade(paintHex, 1.28),
      dark: shade(paintHex, 0.66),
      darker: shade(paintHex, 0.42)
    };
    var TIRE = "#141519", CHASSIS = "#202128", CHROME = "#d7dee9",
        TRIM = "#26262c", GLASS = "#5fbcd8", GLASS_L = "#a5e3f2",
        TAN = "#dcb87f", TAN_D = "#b28c4f", TAN_L = "#f0d9a4",
        FLOOR = "#241d18", DASH = "#33302c", LIGHT = "#ffe9a8", TAIL = "#8f1626";
    var layers = [];
    var l, x;

    /* Fatia 1 — base: chassi + rodas (a "sombra sólida" do carro) */
    l = layer(); x = l[1];
    body(x, 2, 3, 24, 50, CHASSIS);
    R(x, 0, 10, 6, 10, CHASSIS); R(x, 22, 10, 6, 10, CHASSIS);
    R(x, 0, 37, 6, 10, CHASSIS); R(x, 22, 37, 6, 10, CHASSIS);
    layers.push(l[0]);

    /* Fatia 2 — pneus + parte baixa da carroceria */
    l = layer(); x = l[1];
    body(x, 3, 4, 22, 48, P.darker);
    R(x, 1, 11, 5, 8, TIRE); R(x, 22, 11, 5, 8, TIRE);
    R(x, 1, 38, 5, 8, TIRE); R(x, 22, 38, 5, 8, TIRE);
    R(x, 2, 11, 1, 8, "#26272e"); R(x, 25, 11, 1, 8, "#26272e");
    R(x, 2, 38, 1, 8, "#26272e"); R(x, 25, 38, 1, 8, "#26272e");
    layers.push(l[0]);

    /* Fatia 3 — carroceria principal + para-choques */
    l = layer(); x = l[1];
    body(x, 3, 4, 22, 48, P.base);
    R(x, 5, 4, 18, 1, P.dark); R(x, 5, 51, 18, 1, P.dark);
    R(x, 3, 6, 1, 44, P.dark); R(x, 24, 6, 1, 44, P.dark);
    R(x, 8, 4, 12, 1, CHROME); R(x, 8, 51, 12, 1, CHROME);
    R(x, 3, 20, 1, 16, P.dark); R(x, 24, 20, 1, 16, P.dark);
    layers.push(l[0]);

    /* Fatia 4 — capô, porta-malas, grade e faróis */
    l = layer(); x = l[1];
    body(x, 4, 5, 20, 46, P.base);
    R(x, 10, 5, 8, 2, TRIM);                          // grade
    R(x, 5, 6, 3, 2, LIGHT); R(x, 20, 6, 3, 2, LIGHT); // faróis
    R(x, 6, 6, 1, 1, "#ffffff"); R(x, 21, 6, 1, 1, "#ffffff");
    R(x, 9, 8, 1, 12, P.dark); R(x, 18, 8, 1, 12, P.dark);  // vincos do capô
    R(x, 10, 8, 8, 12, P.light);                          // brilho do capô
    R(x, 10, 43, 8, 6, P.light);                          // brilho do porta-malas
    R(x, 9, 43, 1, 6, P.dark); R(x, 18, 43, 1, 6, P.dark);
    R(x, 5, 49, 3, 2, TAIL); R(x, 20, 49, 3, 2, TAIL);      // lanternas
    layers.push(l[0]);

    /* Fatia 5 — abertura da cabine, assoalho, painel, base do para-brisa */
    l = layer(); x = l[1];
    R(x, 5, 6, 18, 16, P.base);                   // capô (continua)
    R(x, 10, 8, 8, 12, P.light);
    R(x, 5, 40, 18, 10, P.base);                  // tampa traseira
    R(x, 10, 43, 8, 5, P.light);
    R(x, 5, 23, 18, 16, FLOOR);                   // assoalho da cabine
    R(x, 4, 23, 1, 16, P.base); R(x, 23, 23, 1, 16, P.base); // topo das portas
    R(x, 6, 22, 16, 2, "#2e6d82");                // base do para-brisa
    R(x, 7, 25, 14, 2, DASH);                     // painel
    layers.push(l[0]);

    /* Fatia 6 — bancos de couro, console, volante, vidro */
    l = layer(); x = l[1];
    R(x, 6, 21, 16, 2, GLASS);                    // para-brisa subindo
    R(x, 6, 21, 16, 1, GLASS_L);
    R(x, 8, 26, 3, 2, "#1d1a17");                 // volante
    R(x, 7, 28, 6, 7, TAN); R(x, 15, 28, 6, 7, TAN);      // bancos dianteiros
    R(x, 9, 30, 2, 4, TAN_D); R(x, 17, 30, 2, 4, TAN_D);
    R(x, 13, 27, 2, 8, "#2c2724");                // console central
    R(x, 7, 36, 14, 3, TAN);                      // banco traseiro
    R(x, 7, 37, 14, 1, TAN_D);
    layers.push(l[0]);

    /* Fatia 7 — topo: encostos de cabeça, moldura do vidro, espelhos */
    l = layer(); x = l[1];
    R(x, 6, 20, 16, 1, P.dark);                   // moldura superior do para-brisa
    R(x, 3, 22, 2, 2, TRIM); R(x, 23, 22, 2, 2, TRIM);    // retrovisores
    R(x, 8, 28, 4, 2, TAN_L); R(x, 16, 28, 4, 2, TAN_L);  // encostos dianteiros
    R(x, 8, 36, 4, 1, TAN_L); R(x, 16, 36, 4, 1, TAN_L);  // encostos traseiros
    R(x, 13, 7, 2, 2, CHROME);                    // enfeite do capô
    layers.push(l[0]);

    return layers;
  }

  // Reconstrói as fatias após trocar a pintura e as coloca em state.layers.
  function rebuild() {
    GTB.state.layers = buildLayers();
  }

  GTB.sprites = { buildLayers: buildLayers, rebuild: rebuild };
})(window.GTB = window.GTB || {});
