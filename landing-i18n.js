// Landing page translations: English (default, in the HTML), Português
// (Brasil) and Español. Language pick order: ?lang= override, saved choice
// (footer switcher), then the browser's language list, with the server's
// Accept-Language as a cross-check — a pt/es signal from either source wins
// over a default-English navigator (in-app WebViews report en-US even on
// pt-BR phones). Anything else falls back to English.
// Static copy is tagged with data-i18n="key" in landing.html; dynamic
// strings in the page script go through TurboI18n.t(key, englishFallback).
(function () {
  var STRINGS = {
    pt: {
      docTitle: "Turbo Vice — Grátis. Online. Rápido.",
      metaDesc: "Turbo Vice é um sandbox costeiro gratuito e online. Sem download, sem telas de carregamento, sem animações lentas. Clique, dirija, cause o caos em Turbo Coast.",
      heroAlt: "Gameplay de Turbo Vice: cidade costeira em pixel art, ruas, casas e carros",
      navLogout: "Sair",
      navChangeCharacter: "Mudar personagem",
      navLogin: "Entrar",
      navFeatures: "💡 Pedidos de recursos",
      navPlay: "▶ Jogar grátis",
      heroTagline: "A Miami melhorada, um sandbox que respeita seu tempo. Sem instalação de 200 GB. Clique. Dirija. Cause o caos.",
      heroPlay: "▶ Jogar grátis agora",
      heroSolo: "Jogar solo",
      heroCreate: "Criar conta",
      castTitle: "Conheça os locais",
      castSub: "Um elenco completo de personagens de paródia — mais algumas lendas bem familiares que se aposentaram na costa.",
      jakeRole: "O andarilho",
      jakeBio: "Conserta barcos, quebra leis, nessa ordem. Só quer uma vida tranquila.",
      luanaRole: "A estrategista",
      luanaBio: "Acabou de sair, já planejando o próximo golpe. Confie nela. Quase sempre.",
      redbanRole: "Rei dos barcos",
      redbanBio: "Lenda queimada de sol do aluguel de barcos. Cada crime é uma dedução no imposto.",
      carlRole: "Rádio da conspiração",
      carlBio: "Radialista paranoico. O governo, os jacarés e a ex dele estão todos ouvindo.",
      bobbyRole: "Magnata da música",
      bobbyBio: "Magnata ostentação que chama todo mundo de 'família' — bem antes de mandar a conta.",
      dreRole: "Produtor de hits",
      dreBio: "Jovem produtor atrás de hits virais e investidores bem questionáveis.",
      biaRole: "Rapper influencer",
      biaBio: "Tudo é conteúdo, inclusive os crimes.",
      roxieRole: "Rima & crime",
      roxieBio: "Parceira da Bia na rima e no crime. Desafio de dança ou fuga? Ela topa.",
      raulRole: "Chefe assaltante de banco",
      raulBio: "Veterano elegante de assaltos a banco. Todo trabalho é 'o último' — dessa vez é sério.",
      wantedKicker: "O crime compensa. Se você escapar.",
      wantedTitle: "Mais Procurados",
      wantedSub: "Todo crime rende pontos — mas eles só contam se você despistar a polícia. Guarde sua sequência, suba de Ladrãozinho a Rei do Crime e coloque seu nome no cartaz.",
      posterTitle: "★ Mais Procurados ★",
      posterSub: "Top 10 criminosos de Turbo Coast",
      posterLoading: "Carregando o cartaz…",
      posterFoot: "Recompensa: moral · Vivo ou morto (vivo paga mais)",
      wantedEmpty: "Nenhuma recompensa ainda — seja o primeiro nome no cartaz.",
      colCriminal: "Criminoso",
      colLevel: "Nível",
      colPoints: "Pontos",
      colCash: "Grana",
      colKills: "Mortes",
      colJobs: "Trabalhos",
      featKicker: "O que tem no jogo",
      featTitle: "Uma costa inteira pra destruir",
      featSub: "Uma cidade tropical numa ilha: rodovia principal cheia de comércios, casas nas ruas de trás, um parque de trailers, o centro, um porto e uma marina do outro lado da água.",
      card1Title: "Direção arcade",
      card1Body: "Física feita pra diversão, não pra tédio. Drift nas curvas, freio de mão, suspensão que quica. De carro de trânsito caindo aos pedaços a hipercarro — e sim, um hidroavião.",
      card2Title: "Online com amigos",
      card2Body: "Caia na mesma cidade que seus amigos, corra pela rodovia, roube os carros um do outro, comecem uma perseguição policial juntos. Sem lobbies que demoram uma eternidade.",
      card3Title: "Sistema de procurado",
      card3Body: "Roube um carro, soque uma testemunha, ganhe suas estrelas. A polícia escala de tentativas de prisão até uma caçada implacável de 6 estrelas. Despiste eles e as estrelas somem piscando.",
      card4Title: "Danos & explosões",
      card4Body: "Carros soltam fumaça, perdem força, pegam fogo e detonam — e causam reação em cadeia nos carros ao lado. Estacionamento aqui é basicamente fogos de artifício esperando pra acontecer.",
      card5Title: "Missões de história",
      card5Body: "Conheça o Redban, persiga um caminhão de sorvete fugitivo pelo dinheiro do aluguel e jogue carga de um hidroavião sobre a marina. Curtas, engraçadas, direto ao ponto.",
      card6Title: "Cidade viva",
      card6Body: "Trânsito que segue as faixas e vira nas esquinas, moradores nas calçadas que se jogam pra fora do seu caminho e um ciclo completo de dia e noite com pores do sol neon.",
      faqKicker: "Perguntas",
      faqTitle: "Antes que você pergunte",
      faq1Q: "É grátis mesmo?",
      faq1A: "Sim. Turbo Vice roda grátis no seu navegador. A conta é opcional e só salva seu progresso.",
      faq2Q: "Preciso baixar alguma coisa?",
      faq2A: "Não. Clique em jogar e você está em Turbo Coast em segundos. Esse é o ponto inteiro do jogo.",
      faq3Q: "Posso jogar com amigos?",
      faq3A: "Sim — é online. Compartilhe o link, se encontrem na rodovia principal e tentem não pegar 6 estrelas no primeiro minuto.",
      faq4Q: "Quais são os controles?",
      faq4A: "WASD ou setas pra dirigir, espaço pra frear. Um botão te coloca dentro de qualquer carro. Sem manual.",
      finalTitle: "Seu carro está esperando.",
      finalSub: "Grátis. Online. Rápido. Te vejo na costa.",
      finalPlay: "▶ Jogar grátis agora",
      footer: "Turbo Vice — um jogo de paródia independente. Sem afiliação com a Rockstar Games ou a Take-Two Interactive.<br>Feito rápido, de propósito. 🌴",
      authClose: "Fechar",
      authWelcome: "Bem-vindo de volta",
      authJoin: "Entre pro Turbo Vice",
      authHintLogin: "Entre pra salvar sua grana, seus carros e seu caos.",
      authHintSignup: "Conta grátis. Salve progresso, grana e sua garagem.",
      tabLogin: "Entrar",
      tabSignup: "Cadastrar",
      authNameLabel: "Nome de piloto",
      authNamePlaceholder: "ex. JakeDuval99",
      authEmailLabel: "E-mail",
      authEmailPlaceholder: "voce@email.com",
      authPasswordLabel: "Senha",
      authSubmitLogin: "Entrar",
      authSubmitSignup: "Criar conta grátis",
      authOr: "ou",
      pleaseWait: "Aguarde...",
      accountBanned: "Conta banida",
      somethingWrong: "Algo deu errado",
      cannotReach: "Não foi possível falar com o servidor.",
      signingGoogle: "Entrando com o Google...",
      googleFailed: "Falha no login com Google",
      ranks: {
        "Petty Thug": "Ladrãozinho",
        "Street Punk": "Punk de Rua",
        "Hustler": "Trambiqueiro",
        "Enforcer": "Capanga",
        "Made Man": "Mafioso",
        "Capo": "Capo",
        "Kingpin": "Rei do Crime"
      }
    },
    es: {
      docTitle: "Turbo Vice — Gratis. Online. Rápido.",
      metaDesc: "Turbo Vice es un sandbox costero gratuito y online. Sin descarga, sin pantallas de carga, sin animaciones lentas. Haz clic, maneja, causa caos en Turbo Coast.",
      heroAlt: "Gameplay de Turbo Vice: pueblo costero en pixel art, calles, casas y autos",
      navLogout: "Salir",
      navChangeCharacter: "Cambiar personaje",
      navLogin: "Iniciar sesión",
      navFeatures: "💡 Solicitudes",
      navPlay: "▶ Jugar gratis",
      heroTagline: "El Miami mejorado, un sandbox que respeta tu tiempo. Sin instalación de 200 GB. Haz clic. Maneja. Causa caos.",
      heroPlay: "▶ Jugar gratis ahora",
      heroSolo: "Jugar solo",
      heroCreate: "Crear cuenta",
      castTitle: "Conoce a los locales",
      castSub: "Un elenco completo de personajes de parodia — más algunas leyendas muy familiares que se jubilaron en la costa.",
      jakeRole: "El vagabundo",
      jakeBio: "Arregla barcos, rompe leyes, en ese orden. Solo quiere una vida tranquila.",
      luanaRole: "La estratega",
      luanaBio: "Recién salida, ya planeando el próximo golpe. Confía en ella. Casi siempre.",
      redbanRole: "Rey de los barcos",
      redbanBio: "Leyenda quemada por el sol del alquiler de barcos. Cada delito es una deducción de impuestos.",
      carlRole: "Radio de la conspiración",
      carlBio: "Locutor paranoico. El gobierno, los caimanes y su ex están escuchando.",
      bobbyRole: "Magnate de la música",
      bobbyBio: "Magnate ostentoso que llama 'familia' a todo el mundo — justo antes de pasarles la factura.",
      dreRole: "Productor de hits",
      dreBio: "Joven productor tras hits virales e inversionistas muy cuestionables.",
      biaRole: "Rapera influencer",
      biaBio: "Todo es contenido, incluidos los delitos.",
      roxieRole: "Rima & crimen",
      roxieBio: "Socia de Bia en la rima y el crimen. ¿Desafío de baile o fuga? Ella se apunta.",
      raulRole: "Jefe asaltante de bancos",
      raulBio: "Veterano elegante de asaltos bancarios. Cada trabajo es 'el último' — esta vez va en serio.",
      wantedKicker: "El crimen paga. Si escapas.",
      wantedTitle: "Más Buscados",
      wantedSub: "Cada crimen da puntos — pero solo cuentan si pierdes a la policía. Guarda tu racha, sube de Ladronzuelo a Rey del Crimen y pon tu nombre en el cartel.",
      posterTitle: "★ Más Buscados ★",
      posterSub: "Top 10 criminales de Turbo Coast",
      posterLoading: "Cargando el cartel…",
      posterFoot: "Recompensa: presumir · Vivo o muerto (vivo paga más)",
      wantedEmpty: "Aún no hay recompensas — sé el primer nombre en el cartel.",
      colCriminal: "Criminal",
      colLevel: "Nivel",
      colPoints: "Puntos",
      colCash: "Dinero",
      colKills: "Muertes",
      colJobs: "Trabajos",
      featKicker: "Qué hay en el juego",
      featTitle: "Toda una costa para destrozar",
      featSub: "Un pueblo tropical en una isla: autopista principal llena de negocios, casas en calles traseras, un parque de tráilers, el centro, un puerto y una marina al otro lado del agua.",
      card1Title: "Manejo arcade",
      card1Body: "Física hecha para divertirse, no para aburrirse. Derrapa en las curvas, freno de mano, suspensión que rebota. De autos de tránsito destartalados a un hiperauto — y sí, un hidroavión.",
      card2Title: "Online con amigos",
      card2Body: "Cae en el mismo pueblo que tus amigos, corre por la autopista, róbense los autos, empiecen juntos una persecución policial. Sin lobbies que tardan una eternidad.",
      card3Title: "Sistema de buscado",
      card3Body: "Roba un auto, golpea a un testigo, gana tus estrellas. La policía escala de intentos de arresto a una cacería implacable de 6 estrellas. Piérdelos y las estrellas desaparecen parpadeando.",
      card4Title: "Daños & explosiones",
      card4Body: "Los autos echan humo, pierden fuerza, se prenden fuego y detonan — y causan reacción en cadena en los autos de al lado. Los estacionamientos son básicamente fuegos artificiales esperando pasar.",
      card5Title: "Misiones de historia",
      card5Body: "Conoce a Redban, persigue un camión de helados fugitivo por el dinero del alquiler y lanza carga desde un hidroavión sobre la marina. Cortas, divertidas, directas al grano.",
      card6Title: "Pueblo vivo",
      card6Body: "Tráfico que sigue los carriles y gira en las esquinas, vecinos en las aceras que se lanzan fuera de tu camino y un ciclo completo de día y noche con atardeceres de neón.",
      faqKicker: "Preguntas",
      faqTitle: "Antes de que preguntes",
      faq1Q: "¿De verdad es gratis?",
      faq1A: "Sí. Turbo Vice corre gratis en tu navegador. La cuenta es opcional y solo guarda tu progreso.",
      faq2Q: "¿Tengo que descargar algo?",
      faq2A: "No. Haz clic en jugar y estás en Turbo Coast en segundos. Ese es todo el punto del juego.",
      faq3Q: "¿Puedo jugar con amigos?",
      faq3A: "Sí — es online. Comparte el enlace, encuéntrense en la autopista principal e intenten no llegar a 6 estrellas en el primer minuto.",
      faq4Q: "¿Cuáles son los controles?",
      faq4A: "WASD o flechas para manejar, espacio para frenar. Un botón te mete en cualquier auto. Sin manual.",
      finalTitle: "Tu auto te está esperando.",
      finalSub: "Gratis. Online. Rápido. Nos vemos en la costa.",
      finalPlay: "▶ Jugar gratis ahora",
      footer: "Turbo Vice — un juego de parodia independiente. Sin afiliación con Rockstar Games ni Take-Two Interactive.<br>Hecho rápido, a propósito. 🌴",
      authClose: "Cerrar",
      authWelcome: "Bienvenido de vuelta",
      authJoin: "Únete a Turbo Vice",
      authHintLogin: "Inicia sesión para guardar tu dinero, tus autos y tu caos.",
      authHintSignup: "Cuenta gratis. Guarda progreso, dinero y tu garaje.",
      tabLogin: "Iniciar sesión",
      tabSignup: "Registrarse",
      authNameLabel: "Nombre de piloto",
      authNamePlaceholder: "ej. JakeDuval99",
      authEmailLabel: "Correo",
      authEmailPlaceholder: "tu@email.com",
      authPasswordLabel: "Contraseña",
      authSubmitLogin: "Iniciar sesión",
      authSubmitSignup: "Crear cuenta gratis",
      authOr: "o",
      pleaseWait: "Espera...",
      accountBanned: "Cuenta baneada",
      somethingWrong: "Algo salió mal",
      cannotReach: "No se pudo contactar el servidor.",
      signingGoogle: "Iniciando sesión con Google...",
      googleFailed: "Falló el inicio con Google",
      ranks: {
        "Petty Thug": "Ladronzuelo",
        "Street Punk": "Punk Callejero",
        "Hustler": "Buscavidas",
        "Enforcer": "Matón",
        "Made Man": "Mafioso",
        "Capo": "Capo",
        "Kingpin": "Rey del Crimen"
      }
    }
  };

  function normalize(code) {
    if (!code) return null;
    var c = String(code).toLowerCase();
    if (c.indexOf("pt") === 0) return "pt";
    if (c.indexOf("es") === 0) return "es";
    if (c.indexOf("en") === 0) return "en";
    return null;
  }

  // v2 key: the old "turboViceLang" key could hold a stale "en" from a
  // one-off switcher click, which then overrode browser detection forever.
  var SAVED_KEY = "turboViceLang.v2";

  function detect() {
    try {
      var q = new URLSearchParams(location.search).get("lang");
      if (normalize(q)) return normalize(q);
    } catch (e) { /* ignore */ }
    try {
      var saved = localStorage.getItem(SAVED_KEY);
      if (normalize(saved)) return normalize(saved);
    } catch (e) { /* ignore */ }
    var langs = navigator.languages && navigator.languages.length
      ? navigator.languages : [navigator.language];
    var navHit = null;
    for (var i = 0; i < langs.length; i++) {
      navHit = normalize(langs[i]);
      if (navHit) break;
    }
    var serverHit = normalize(window.__GAME_CONFIG__ && window.__GAME_CONFIG__.lang);
    if (navHit && navHit !== "en") return navHit;
    if (serverHit && serverHit !== "en") return serverHit;
    return navHit || serverHit || "en";
  }

  var lang = detect();
  var dict = STRINGS[lang] || null;

  function t(key, fallback) {
    return (dict && dict[key]) || fallback;
  }

  function apply() {
    document.documentElement.lang = lang === "pt" ? "pt-BR" : lang;
    if (!dict) return; // English is already in the HTML.
    if (dict.docTitle) document.title = dict.docTitle;
    var meta = document.querySelector('meta[name="description"]');
    if (meta && dict.metaDesc) meta.setAttribute("content", dict.metaDesc);
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n")];
      if (v) el.textContent = v;
    });
    document.querySelectorAll("[data-i18n-html]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-html")];
      if (v) el.innerHTML = v;
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-placeholder")];
      if (v) el.setAttribute("placeholder", v);
    });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-aria")];
      if (v) el.setAttribute("aria-label", v);
    });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-alt")];
      if (v) el.setAttribute("alt", v);
    });
  }

  window.TurboI18n = {
    lang: lang,
    locale: lang === "pt" ? "pt-BR" : lang === "es" ? "es" : "en-US",
    t: t,
    rank: function (title) {
      return (dict && dict.ranks && dict.ranks[title]) || title;
    },
    setLang: function (code) {
      var next = normalize(code);
      if (!next) return;
      try { localStorage.setItem(SAVED_KEY, next); } catch (e) { /* ignore */ }
      var url = new URL(location.href);
      url.searchParams.delete("lang");
      location.href = url.toString();
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();
