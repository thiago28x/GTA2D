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
      docTitle: "Turbo Vice — Péssimas ideias, ótimas fugas",
      metaDesc: "Turbo Vice é um sandbox de crime grátis no navegador. Conheça o bando de Vice Key, roube um carro pra fuga e tome péssimas decisões com os amigos.",
      heroAlt: "Gameplay de Turbo Vice: cidade costeira em pixel art, ruas, casas e carros",
      navLogout: "Sair",
      navChangeCharacter: "Mudar personagem",
      navLogin: "Entrar",
      navFeatures: "💡 Pedidos de recursos",
      navPlay: "▶ Jogar grátis",
      heroTagline: "Luana dá as ordens. Travis passa de carro pelo trailer. Jake paga a conta. Um sandbox de crime grátis no navegador, com péssimas ideias e ótimas fugas.",
      heroPlay: "▶ Jogar grátis agora",
      heroSolo: "Jogar solo",
      heroCreate: "Criar conta",
      castTitle: "Conheça os locais",
      castSub: "Luana manda no bando. Travis mora com ela. Jake chama de relacionamento aberto porque “o trouxa que paga o trailer” não cabe na bio.",
      jakeRole: "O corno que banca tudo",
      jakeBio: "Namorado da Luana no papel e patrocinador do Travis sem querer. Conserta barco, paga boleto e chama isso de “trabalhar a confiança”.",
      luanaRole: "Chefe do bando e do Jake",
      luanaBio: "Manda no bando, mora com o Travis e ainda faz o Jake pagar a conta. Se ela disser “confia”, dá uma olhada se o seu carro ainda tá lá fora.",
      travisRole: "Terror do parque de trailers",
      travisBio: "Mora com a Luana. Enfiou o Corsa fumacento dela no próprio trailer. Diz que economizou na demolição; a nota vai pro Jake.",
      redbanRole: "Rei dos barcos",
      redbanBio: "Aluga barco, passa serviço e chama pacote suspeito de “material náutico” sem nem piscar.",
      carlRole: "Rádio da conspiração",
      carlBio: "Acha que os jacarés estão ouvindo. Pela primeira vez, acertou: são a única audiência dele.",
      bobbyRole: "Magnata da música",
      bobbyBio: "Te chama de família, põe seu nome na lista e depois cobra a entrada.",
      dreRole: "Produtor de hits",
      dreBio: "Precisa de um hit viral e de um investidor que não pergunte de onde veio a grana.",
      biaRole: "Rapper influencer",
      biaBio: "A polícia chama de prova. Bia chama de calendário de conteúdo.",
      roxieRole: "Rima & crime",
      roxieBio: "Parceira da Bia nas rimas e no crime. Sabe todos os passos de dança e exatamente uma rota de fuga.",
      raulRole: "Chefe assaltante de banco",
      raulBio: "Já se aposentou de assaltar banco sete vezes. Em todas, ficou entediado antes do almoço.",
      wantedKicker: "Saia na capa. Não na ficha policial.",
      wantedTitle: "Mais Procurados",
      wantedSub: "Crime rende pontos, mas eles só contam se você despistar a polícia. Suba de Ladrãozinho a Rei do Crime ou vire a piada do plantão.",
      posterTitle: "★ Mais Procurados ★",
      posterSub: "Top 10 criminosos de Turbo Coast",
      posterLoading: "Carregando o cartaz…",
      posterFoot: "Recompensa: direito de se gabar. Jake se ofereceu pra pagar.",
      wantedEmpty: "Nenhuma recompensa ainda — seja o primeiro nome no cartaz.",
      colCriminal: "Criminoso",
      colLevel: "Nível",
      colPoints: "Pontos",
      colCash: "Grana",
      colKills: "Mortes",
      colJobs: "Trabalhos",
      featKicker: "Péssimas ideias, já jogáveis",
      featTitle: "Uma costa inteira pra piorar",
      featSub: "Vice Key tem um parque de trailers, uma marina e gente demais achando que você tá à toa pra fazer favor.",
      card1Title: "Direção arcade",
      card1Body: "Bota um caindo aos pedaços de lado e repete a péssima ideia num supercarro. Freio de mão não é personalidade, mas quebra o galho.",
      card2Title: "Online com amigos",
      card2Body: "Encontre seus amigos online, corra pela costa e descubra quem diz “eu sei um atalho” bem antes de todo mundo virar procurado.",
      card3Title: "Sistema de procurado",
      card3Body: "Roube um carro e ganhe estrelas. A polícia aumenta a pressão até você despistar. Pelo visto, “foi mal” não é defesa.",
      card4Title: "Danos & explosões",
      card4Body: "A fumaça é um aviso. O fogo é outro. O estacionamento explodindo é como os vizinhos descobrem que você ignorou os dois.",
      card5Title: "Missões de história",
      card5Body: "Travis arrebenta o Corsa, então você pega o Caminbro do Jake, troca a cor e entrega pro Travis. Aí o Redban manda mensagem. Parabéns: você é a pessoa responsável do bando.",
      card6Title: "Cidade viva",
      card6Body: "Trânsito, pedestres e pôr do sol neon. Dá pra ter um dia perfeitamente normal aqui se você desligar o celular e fugir do elenco inteiro.",
      faqKicker: "Perguntas",
      faqTitle: "Perguntas que seu advogado faria",
      faq1Q: "É grátis mesmo?",
      faq1A: "Sim. Jogar no navegador é grátis. Crie uma conta pra salvar o progresso online. A conta do trailer continua com o Jake.",
      faq2Q: "Preciso baixar alguma coisa?",
      faq2A: "Sem instalação. Abra o jogo no navegador. A única coisa que você leva pra casa é um álibi meia-boca.",
      faq3Q: "Posso jogar com amigos?",
      faq3A: "Sim. Compartilhe o link e se encontrem online. Se alguém quiser dirigir, pergunta se o nome da pessoa é Travis.",
      faq4Q: "Quais são os controles?",
      faq4A: "WASD ou setas pra dirigir, Espaço pra frear e F pra entrar ou sair do carro. Travis esqueceu do Espaço. Não seja o Travis.",
      finalTitle: "Seu carro de fuga tá esperando.",
      finalSub: "Grátis no navegador. Se alguém perguntar, você tava com o Jake.",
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
      authNamePlaceholder: "ex. TurboDriver99",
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
      docTitle: "Turbo Vice — Malas ideas, grandes huidas",
      metaDesc: "Turbo Vice es un sandbox criminal gratis en el navegador. Conoce a la banda de Vice Key, roba un auto para escapar y toma malas decisiones con tus amigos.",
      heroAlt: "Gameplay de Turbo Vice: pueblo costero en pixel art, calles, casas y autos",
      navLogout: "Salir",
      navChangeCharacter: "Cambiar personaje",
      navLogin: "Iniciar sesión",
      navFeatures: "💡 Solicitudes",
      navPlay: "▶ Jugar gratis",
      heroTagline: "Luana da las órdenes. Travis atraviesa el tráiler con el auto. Jake paga la cuenta. Un sandbox criminal gratis en el navegador, con malas ideas y grandes huidas.",
      heroPlay: "▶ Jugar gratis ahora",
      heroSolo: "Jugar solo",
      heroCreate: "Crear cuenta",
      castTitle: "Conoce a los locales",
      castSub: "Luana manda en la banda. Travis vive con ella. Jake lo llama relación abierta porque «el tonto que paga el tráiler» no le cabe en la bio.",
      jakeRole: "El cornudo que paga todo",
      jakeBio: "Novio de Luana en el papel y patrocinador de Travis por accidente. Arregla lanchas, paga las cuentas y le dice «trabajar la confianza».",
      luanaRole: "Jefa de la banda y de Jake",
      luanaBio: "Manda en la banda, vive con Travis y todavía hace que Jake pague la cuenta. Si te dice «confía en mí», revisa si tu auto sigue afuera.",
      travisRole: "El terror del parque de tráileres",
      travisBio: "Vive con Luana. Estrelló el Corsa humeante de ella contra su propio tráiler. Dice que ahorró en demolición; la factura le llega a Jake.",
      redbanRole: "Rey de los barcos",
      redbanBio: "Alquila lanchas, da encargos y le dice «suministros náuticos» a un paquete sospechoso sin pestañear.",
      carlRole: "Radio de la conspiración",
      carlBio: "Cree que los caimanes lo escuchan. Por una vez tiene razón: son su único público.",
      bobbyRole: "Magnate de la música",
      bobbyBio: "Te dice que eres de la familia, te pone en la lista y luego te cobra la entrada.",
      dreRole: "Productor de hits",
      dreBio: "Necesita un éxito viral y un inversionista que no pregunte de dónde salió el dinero.",
      biaRole: "Rapera influencer",
      biaBio: "La policía le dice evidencia. Bia le dice calendario de contenidos.",
      roxieRole: "Rima & crimen",
      roxieBio: "Compañera de Bia en la rima y el crimen. Se sabe todos los pasos de baile y exactamente una ruta de escape.",
      raulRole: "Jefe asaltante de bancos",
      raulBio: "Se jubiló de robar bancos siete veces. Las siete se aburrió antes del almuerzo.",
      wantedKicker: "Sal en portada. No en el registro de detenidos.",
      wantedTitle: "Más Buscados",
      wantedSub: "El crimen da puntos, pero solo cuentan si te quitas a la policía de encima. Pasa de Ladronzuelo a Rey del Crimen o conviértete en el chiste de la comisaría.",
      posterTitle: "★ Más Buscados ★",
      posterSub: "Top 10 criminales de Turbo Coast",
      posterLoading: "Cargando el cartel…",
      posterFoot: "Recompensa: el derecho a presumir. Jake se ofreció a pagar.",
      wantedEmpty: "Aún no hay recompensas — sé el primer nombre en el cartel.",
      colCriminal: "Criminal",
      colLevel: "Nivel",
      colPoints: "Puntos",
      colCash: "Dinero",
      colKills: "Muertes",
      colJobs: "Trabajos",
      featKicker: "Malas ideas, listas para jugar",
      featTitle: "Toda una costa que puedes empeorar",
      featSub: "Vice Key tiene un parque de tráileres, una marina y demasiada gente convencida de que tienes tiempo para sus encargos.",
      card1Title: "Manejo arcade",
      card1Body: "Pon de lado un auto destartalado y repite la mala decisión en un superdeportivo. El freno de mano no es una personalidad, pero sirve mientras consigues una.",
      card2Title: "Online con amigos",
      card2Body: "Reúnete con tus amigos en línea, corre por la costa y averigua quién dice «me sé un atajo» justo antes de que la policía los busque a todos.",
      card3Title: "Sistema de buscado",
      card3Body: "Roba un auto y gana estrellas. La policía sube la presión hasta que la pierdas. Resulta que «perdón, fue sin querer» no es una defensa.",
      card4Title: "Daños & explosiones",
      card4Body: "El humo es un aviso. El fuego es otro. Cuando explota el estacionamiento, los vecinos se enteran de que ignoraste los dos.",
      card5Title: "Misiones de historia",
      card5Body: "Travis destroza el Corsa, así que te llevas el Caminbro de Jake, le cambias el color y se lo entregas a Travis. Entonces escribe Redban. Felicidades: eres la persona responsable del grupo.",
      card6Title: "Pueblo vivo",
      card6Body: "Tráfico, peatones y atardeceres de neón. Puedes tener un día perfectamente normal si apagas el celular y esquivas a todo el elenco.",
      faqKicker: "Preguntas",
      faqTitle: "Preguntas que haría tu abogado",
      faq1Q: "¿De verdad es gratis?",
      faq1A: "Sí. Jugar en el navegador es gratis. Crea una cuenta para guardar tu progreso en línea. La factura del tráiler sigue siendo de Jake.",
      faq2Q: "¿Tengo que descargar algo?",
      faq2A: "Sin instalación. Abre el juego en tu navegador. Lo único que te llevas a casa es una coartada dudosa.",
      faq3Q: "¿Puedo jugar con amigos?",
      faq3A: "Sí. Comparte el enlace y reúnanse en línea. Si alguien quiere manejar, pregúntale si se llama Travis.",
      faq4Q: "¿Cuáles son los controles?",
      faq4A: "WASD o flechas para manejar, Espacio para frenar y F para entrar o salir del auto. Travis olvidó lo de Espacio. No seas Travis.",
      finalTitle: "Tu auto de escape está esperando.",
      finalSub: "Gratis en el navegador. Si alguien pregunta, estabas con Jake.",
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
      authNamePlaceholder: "ej. TurboDriver99",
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
