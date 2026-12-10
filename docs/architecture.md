DOCUMENTO TÉCNICO DE HANDOFF — PROJETO: RETRO URBAN SANDBOX (CORE ENGINE & MAP EDITOR)
1. Visão Geral e Escopo da Fase 1 (MVP Técnico)
Construir a arquitetura base de um jogo urbano retrô/estilizado com foco em veículos, física arcade divertida e missões, rodando no navegador.

Premissa Visual: Mundo híbrido 2.5D — o terreno e a malha viária (ruas, curvas, cruzamentos, calçadas) existem em 3D, enquanto construções (casas, prédios), vegetação e props são sprites/billboards 2D em pixel art ancorados espacialmente no solo 3D, renderizados por uma câmera ortográfica inclinada com estética retrô nítida.

Regra de Escopo (CRÍTICO): NÃO implementar multiplayer, WebSockets, autenticação ou loja nesta fase. Toda a arquitetura deve ser desacoplada (estado lógico separado da renderização) para permitir expansão futura para multiplayer/MMO leve sem refatorar o core.

Propriedade Intelectual: Não utilizar nomes, marcas ou assets protegidos (ex.: não usar "GTA", "Vice City", etc.). Utilizar nomenclaturas originais.

2. Stack Tecnológica Base
Linguagem: TypeScript (strict mode) para garantir contratos claros entre dados do mapa, entidades, física e renderização.

Build Tool: Vite (inicialização instantânea e HMR rápido).

Engine 3D / Renderização: Three.js (THREE.OrthographicCamera com ângulo fixo inclinado + WebGLRenderer com antialias: false e renderização em baixa resolução interna escalonada via CSS image-rendering: pixelated para estética pixel art autêntica).

Física Veicular: Física arcade 2D/planar customizada no plano (X, Z) (sem motor de física 3D pesado como Cannon/Ammo nesta etapa, garantindo alta performance, determinismo e facilidade de sincronização futura).

Persistência de Mapas: JSON estruturado exportável/importável diretamente pelo Editor de Mapas embutido.

3. Arquitetura de Pastas e Separação de Responsabilidades
O agente deve manter separação estrita entre Dados, Simulação, Renderização e Ferramentas (Editor):

Plaintext
/src
  /core          # Loop principal, clock, input manager, event bus
  /world         # Modelo de dados do mapa (JSON), grafo viário, terreno e colisores
  /simulation    # Física arcade de carros, tráfego simples e sistema de missões
  /render        # Cena Three.js, câmera ortográfica, shaders/iluminação, sprites 2D ancorados
  /editor        # Editor visual de estradas 3D e posicionamento/ancoragem de prédios 2D
  /assets-pipe   # Scripts offline (Node/Python) para padronizar sprites do rd-flow / Nano Banana 3
  /ui            # HUD mínima (modo jogo vs. modo editor, minimapa, status de missão)
4. Especificação Técnica dos Subsistemas
4.1. Sistema de Câmera e Renderização Híbrida (3D Ground + 2D Sprites)
Câmera: THREE.OrthographicCamera posicionada em ângulo isométrico/oblíquo fixo (ex.: rotação Y de 45° e inclinação X de ~35°–45°).

Pixel Perfection & Anti-Shimmering: Renderizar a cena em um WebGLRenderTarget de baixa resolução (ex.: 480x270 ou 640x360) com filtro NearestFilter e projetar na tela cheia, arredondando o deslocamento da câmera à grade de texels para evitar cintilação (shimmering) nas bordas dos sprites durante o movimento.

Iluminação: Luz direcional fixa simulando o sol (com sombras projetadas no plano do chão 3D) + luz ambiente com leve matiz frio/arroxeado nas sombras.

4.2. Editor de Mapa 3D das Estradas e Ancoragem de Prédios 2D (Prioridade #1)
O sistema deve possuir um modo alternável (F1 ou botão na UI) entre Modo Editor e Modo Teste (Dirigir):

Malha Viária 3D (Splines / Nós):

Permitir clicar no plano 3D para adicionar nós (waypoints) e gerar trechos de estrada contínuos (retas, curvas suaves via CatmullRomCurve3 ou segmentos modulares com largura configurável, calçadas e faixas).

Cada segmento de estrada gera automaticamente:

A geometria visual 3D do asfalto e meio-fio;

Os metadados de navegação/colisão (limites da pista e faixas de tráfego).

Ancoragem de Prédios e Props 2D:

Construções e árvores são renderizadas como planos verticais ou inclinados (THREE.Mesh / THREE.Sprite com alphaTest: 0.5 e textura NearestFilter).

Regra de Ancoragem (Pivot): O ponto (0.5, 0.0) (centro da base inferior) da textura 2D deve coincidir exatamente com a coordenada (X, 0, Z) do solo 3D.

Colisão Desacoplada: Cada prédio ancorado possui um footprint retangular (width, depth, rotationY) no chão 3D independente da altura visual do telhado, permitindo que o carro passe visualmente atrás do topo de um prédio sem colidir no ar.

Oclusão Inteligente: Quando o veículo do jogador entra na zona traseira de um prédio alto (comparando posição projetada e profundidade), reduzir suavemente a opacidade (opacity: 0.4) apenas daquele prédio.

Exportação/Importação: Botões para baixar map.json e carregar map.json instantaneamente.

4.3. Pipeline de Arte Automatizado (rd-flow local / Nano Banana 3)
Para evitar intervenção artística manual constante, criar um script utilitário (/assets-pipe/process-sprites.mjs ou .py) que prepara imagens brutas geradas por IA antes de entrarem no jogo:

Entrada: Sprites gerados localmente via rd-flow (64×64 ou múltiplos) ou via Nano Banana 3 (para construções maiores/variações arquitetônicas).

Etapas Automáticas do Script:

Remoção/padronização de fundo para transparência alfa pura;

Corte automático de bordas vazias (auto-trim) preservando a linha de base inferior para ancoragem exata no chão 3D;

Quantização opcional de cores para uma paleta unificada (garantindo coesão visual entre assets vindos do rd-flow e do Nano Banana 3);

Geração automática de um arquivo manifest.json listando cada asset (id, category, file, pixelWidth, pixelHeight, defaultFootprint).

5. Contrato de Dados do Mapa (map.json — Exemplo Base)
JSON
{
  "version": "1.0",
  "ground": { "size": 1000, "theme": "coastal_suburb" },
  "roads": [
    {
      "id": "road_1",
      "width": 14,
      "points": [[0, 0], [80, 0], [120, 40], [120, 120]],
      "closed": false
    }
  ],
  "buildings": [
    {
      "id": "bldg_01",
      "assetId": "beach_house_01",
      "position": [24, 0, -18],
      "scale": 1.0,
      "collider": { "w": 12, "d": 10 }
    }
  ],
  "missions": [
    {
      "id": "mission_delivery_01",
      "type": "timed_delivery",
      "start": [5, 0, 5],
      "target": [118, 0, 115],
      "timeLimitSec": 45
    }
  ]
}
6. Ordem de Execução Recomendada para o Agente (Marcos)
Marco 1 — Setup & Câmera Híbrida: Inicializar projeto Vite + TypeScript + Three.js com câmera ortográfica inclinada, chão 3D texturizado pixelado e render target de baixa resolução sem cintilação.

Marco 2 — Editor de Estradas 3D & Ancoragem 2D: Implementar ferramenta de clique/arraste para criar estradas 3D no chão, posicionar sprites 2D placeholder ancorados pela base, ativar oclusão transparente e salvar/carregar map.json.

Marco 3 — Pipeline de Sprites (rd-flow / Nano Banana 3): Criar script de normalização/trim/manifesto para importar as primeiras casas, prédios, palmeiras e veículos sem ajuste manual.

Marco 4 — Veículo Arcade & Loop de Missão: Implementar física planar de carro (aceleração, esterçamento, drift leve, colisão com footprints) e o primeiro loop de missão cronometrada com pontuação local.

7. Diretrizes de Conduta para o Agente Executor
Priorizar arquitetura modular e arquivos curtos (máx. ~200–300 linhas por módulo) para facilitar manutenção.

Não adicionar dependências externas desnecessárias.

Garantir que toda lógica de simulação (simulation/) rode em passo de tempo fixo (fixedDeltaTime) e sem acoplamento direto com objetos do Three.js, preparando o terreno para futura sincronização de rede.