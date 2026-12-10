# GTB — sprite stacking

Demo de um carro conversível montado com 7 fatias 2D empilhadas. Sem 3D, sem modelos e sem dependências.

## Rodar

Abra `index.html` para jogar (só o mapa, tela cheia). Abra `debugger.html` para a interface completa de depuração. Não precisa de servidor, build nem `npm install` — os módulos são scripts clássicos carregados em ordem.

## Estrutura

```
index.html          modo jogo: canvas em tela cheia, sem UI
debugger.html       modo depuração: painel, sliders, fatias e exportação
css/
  base.css          tokens de cor, reset, tipografia, layout responsivo
  game.css          canvas em tela cheia, fundo pontilhado, sem barras/scroll
  stage.css         palco, canvas, dica de interação, badge de ângulo (debug)
  controls.css      painel, botões, sliders, paleta de pintura (debug)
  strips.css        galeria das 7 fatias isoladas (checkerboard, debug)
js/
  config.js         constantes (W, H, PAINTS, DEFAULTS, reduced-motion)
  utils.js          shade, layer, R, body, download, norm360
  state.js          único objeto com estado mutável (GTB.state)
  sprites.js        desenho pixel a pixel das 7 fatias do carro
  map.js            chão de bússola, mini mapa, casas e árvores
  physics.js        aceleração, freio, direção e limites do mundo (WASD)
  render.js         empilhamento, órbita, loop, HUD e resize do canvas
  input.js          painel, ponteiro, teclado e exportação de PNG
  main.js           bootstrap: reconstrói fatias, liga controles, inicia o loop
```

## Convenções

- Cada arquivo JS é uma IIFE que recebe `window.GTB` (namespace único). Nada vaza para o global além de `GTB`.
- Estado mutável vive **somente** em `GTB.state`. Módulos leem/escrevem através dele.
- A UI é opcional: `input.js` e `render.js` verificam se cada elemento existe antes de usá-lo. Por isso o mesmo código serve `index.html` (sem UI) e `debugger.html` (com UI).
- `body.game` ativa o modo tela cheia em `render.js`: o canvas acompanha o viewport com `devicePixelRatio`; no debugger ele permanece 680×680.
- WASD dirige, setas ← → giram, arrastar ↔ gira e arrastar ↕ muda a altura da câmera — em ambos os modos.
- A ordem dos `<script>` é a ordem de dependência. Ao adicionar um módulo, coloque-o depois daqueles que ele usa (em **ambos** os HTML).
- Para adicionar uma nova fatia ao carro, basta acrescentar um `layers.push(...)` em `sprites.js`.
- Para migrar a ESM (com servidor/Vite), troque os `<script>` por `type="module"` e substitua `GTB.x` por imports/exports.
