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
      portraitJake: "Retrato de Jake Driftwood com camisa rosa estampada, contra um pôr do sol rosa-neon",
      portraitLuana: "Retrato de Luana Carrera com cabelo escuro ondulado e blusa vermelha, contra um pôr do sol tropical",
      portraitTravis: "Retrato de Travis Hazmat em estilo de quadrinhos",
      portraitRedban: "Retrato de Redban Sunburn, de barba grisalha e chapéu de palha, apontando para a câmera",
      portraitCarl: "Retrato de Carl Tinfoil, assustado, de boné camuflado e camiseta tie-dye",
      portraitBobby: "Retrato de Bobby Coldchain, de jaqueta roxa e correntes douradas, ajeitando a gola",
      portraitDre: "Retrato de Dre Kingpin com tranças, braços cruzados e óculos escuros sobre a cabeça",
      portraitBia: "Retrato de Bia Gloss com cabelos pretos e top rosa de paetês, com a mão no cabelo",
      portraitRoxie: "Retrato de Roxie Glitter com cabelo ondulado, joias douradas e top verde-água",
      portraitRaul: "Retrato de Raul Blaze de terno preto, ajustando as abotoaduras",
      navLogout: "Sair",
      navChangeCharacter: "Mudar personagem",
      navShowroom: "Vitrine",
      seasonalEntryTitle: "Coleção de Natal 2026",
      seasonalEntryPrice: "Carros de edição limitada · a partir de {n} HEAT",
      authShowroomHint: "Você voltará à vitrine após entrar.",
      authPaymentHint: "Entre para ver seu comprovante de pagamento.",
      authShowroomBack: "Voltar à vitrine",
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
      storageRequired: "Permita o armazenamento do navegador para entrar.",
      signingGoogle: "Entrando com o Google...",
      googleFailed: "Falha no login com Google",
      gallery: "Capturas de tela de Turbo Vice",
      carousel: "carrossel",
      heroPrevious: "Captura anterior",
      heroNext: "Próxima captura",
      heroChoose: "Escolha uma captura de tela",
      heroCaption1: "Fuga ao pôr do sol · Ponte costeira",
      heroCaption2: "Pay 'n Spray · Sem perguntas",
      heroCaption3: "Vice Key · Voo pela costa",
      heroCaption4: "Casa de palafita do Jake · Turno da noite",
      heroThumb1: "Ver captura 1: Fuga ao pôr do sol",
      heroThumb2: "Ver captura 2: Pay 'n Spray",
      heroThumb3: "Ver captura 3: Voo pela costa",
      heroThumb4: "Ver captura 4: Casa de palafita do Jake",
      heroShot1: "Um Linguini Countash vermelho cruza a ponte costeira ao pôr do sol, com a roda-gigante ao fundo",
      heroShot2: "Um Linguini Countash rosa em frente à garagem iluminada da Pay 'n Spray à noite",
      heroShot3: "Um hidroavião sobrevoa a cidade costeira, suas ruas e a roda-gigante do píer",
      heroShot4: "Cena noturna do lado de fora da casa de palafita de Jake Driftwood",
      language: "Idioma",
      authError_invalid_email: "E-mail inválido.",
      authError_invalid_password: "A senha precisa ter de 8 a 128 caracteres.",
      authError_invalid_username: "Use de 3 a 20 letras, números ou _ no nome de usuário.",
      authError_reserved_username: "Esse nome pertence a um personagem da história. Escolha outro.",
      authError_username_taken: "Esse nome de usuário já está em uso.",
      authError_signup_failed: "Não foi possível criar a conta. Confira os dados e tente novamente.",
      authError_invalid_credentials: "E-mail ou senha inválidos.",
      authError_google_auth_disabled: "O login com Google não está disponível.",
      authError_email_not_verified: "Verifique seu e-mail do Google para vincular esta conta.",
      authError_rate_limited: "Muitas tentativas. Tente novamente daqui a pouco.",
      testUser: "Criar usuário de teste",
      creatingTest: "Criando usuário de teste {name}…",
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
      portraitJake: "Retrato de Jake Driftwood con una camisa rosa estampada y un atardecer rosa neón al fondo",
      portraitLuana: "Retrato de Luana Carrera con pelo oscuro y ondulado y camiseta roja, con un atardecer tropical al fondo",
      portraitTravis: "Retrato de Travis Hazmat al estilo de cómic",
      portraitRedban: "Retrato de Redban Sunburn con barba canosa y sombrero de paja, señalando a cámara",
      portraitCarl: "Retrato de Carl Tinfoil, alarmado, con gorra de camuflaje y camiseta multicolor",
      portraitBobby: "Retrato de Bobby Coldchain con chaqueta morada y cadenas doradas, ajustándose el cuello",
      portraitDre: "Retrato de Dre Kingpin con trenzas, brazos cruzados y gafas de sol sobre la cabeza",
      portraitBia: "Retrato de Bia Gloss con pelo negro y top rosa de lentejuelas, con una mano en el pelo",
      portraitRoxie: "Retrato de Roxie Glitter con pelo ondulado, joyas doradas y top verde agua",
      portraitRaul: "Retrato de Raul Blaze con traje negro, ajustándose los gemelos",
      navLogout: "Salir",
      navChangeCharacter: "Cambiar personaje",
      navShowroom: "Exposición",
      seasonalEntryTitle: "Colección de Navidad 2026",
      seasonalEntryPrice: "Autos de edición limitada · desde {n} HEAT",
      authShowroomHint: "Volverás a la exposición al iniciar sesión.",
      authPaymentHint: "Inicia sesión para ver tu recibo de pago.",
      authShowroomBack: "Volver a la exposición",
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
      storageRequired: "Permite el almacenamiento del navegador para iniciar sesión.",
      signingGoogle: "Iniciando sesión con Google...",
      googleFailed: "Falló el inicio con Google",
      gallery: "Capturas de Turbo Vice",
      carousel: "carrusel",
      heroPrevious: "Captura anterior",
      heroNext: "Siguiente captura",
      heroChoose: "Elige una captura",
      heroCaption1: "Huida al atardecer · Puente costero",
      heroCaption2: "Pay 'n Spray · Sin preguntas",
      heroCaption3: "Vice Key · Vuelo sobre la costa",
      heroCaption4: "Casa sobre pilotes de Jake · Turno de noche",
      heroThumb1: "Ver captura 1: Huida al atardecer",
      heroThumb2: "Ver captura 2: Pay 'n Spray",
      heroThumb3: "Ver captura 3: Vuelo sobre la costa",
      heroThumb4: "Ver captura 4: Casa sobre pilotes de Jake",
      heroShot1: "Un Linguini Countash rojo cruza el puente costero al atardecer, con la noria al fondo",
      heroShot2: "Un Linguini Countash rosa frente al taller iluminado de Pay 'n Spray de noche",
      heroShot3: "Un hidroavión vuela sobre la ciudad costera, sus calles y la noria del muelle",
      heroShot4: "Escena nocturna frente a la casa sobre pilotes de Jake Driftwood",
      language: "Idioma",
      authError_invalid_email: "Correo electrónico no válido.",
      authError_invalid_password: "La contraseña debe tener entre 8 y 128 caracteres.",
      authError_invalid_username: "Usa de 3 a 20 letras, números o _ en el nombre de usuario.",
      authError_reserved_username: "Ese nombre pertenece a un personaje de la historia. Elige otro.",
      authError_username_taken: "Ese nombre de usuario ya está en uso.",
      authError_signup_failed: "No se pudo crear la cuenta. Revisa los datos e inténtalo de nuevo.",
      authError_invalid_credentials: "Correo o contraseña incorrectos.",
      authError_google_auth_disabled: "El inicio de sesión con Google no está disponible.",
      authError_email_not_verified: "Verifica tu correo de Google para vincular esta cuenta.",
      authError_rate_limited: "Demasiados intentos. Vuelve a intentarlo en un momento.",
      testUser: "Crear usuario de prueba",
      creatingTest: "Creando el usuario de prueba {name}…",
      ranks: {
        "Petty Thug": "Ladronzuelo",
        "Street Punk": "Punk Callejero",
        "Hustler": "Buscavidas",
        "Enforcer": "Matón",
        "Made Man": "Mafioso",
        "Capo": "Capo",
        "Kingpin": "Rey del Crimen"
      }
    },
    it: {
      docTitle: "Turbo Vice — Pessime idee, grandi fughe",
      metaDesc: "Turbo Vice è un sandbox criminale gratuito nel browser. Conosci la banda di Vice Key, ruba un'auto per la fuga e prendi pessime decisioni con i tuoi amici.",
      heroAlt: "Gameplay di Turbo Vice: cittadina costiera in pixel art, strade, case e auto",
      portraitJake: "Ritratto di Jake Driftwood con una camicia rosa a fantasia, davanti a un tramonto rosa neon",
      portraitLuana: "Ritratto di Luana Carrera con capelli scuri e mossi e top rosso, davanti a un tramonto tropicale",
      portraitTravis: "Ritratto di Travis Hazmat in stile fumetto",
      portraitRedban: "Ritratto di Redban Sunburn con barba grigia e cappello di paglia, che indica la telecamera",
      portraitCarl: "Ritratto di Carl Tinfoil, spaventato, con cappellino mimetico e maglietta tie-dye",
      portraitBobby: "Ritratto di Bobby Coldchain con giacca viola e catene d'oro, mentre si sistema il colletto",
      portraitDre: "Ritratto di Dre Kingpin con treccine, braccia incrociate e occhiali da sole sulla testa",
      portraitBia: "Ritratto di Bia Gloss con capelli neri e top rosa di paillettes, con una mano tra i capelli",
      portraitRoxie: "Ritratto di Roxie Glitter con capelli mossi, gioielli d'oro e top verde acqua",
      portraitRaul: "Ritratto di Raul Blaze in abito nero, mentre si sistema i gemelli",
      navLogout: "Esci",
      navChangeCharacter: "Cambia personaggio",
      navShowroom: "Showroom",
      seasonalEntryTitle: "Collezione Natale 2026",
      seasonalEntryPrice: "Auto in edizione limitata · da {n} HEAT",
      authShowroomHint: "Tornerai allo showroom dopo l’accesso.",
      authPaymentHint: "Accedi per vedere la ricevuta del pagamento.",
      authShowroomBack: "Torna allo showroom",
      navLogin: "Accedi",
      navFeatures: "💡 Richieste di funzionalità",
      navPlay: "▶ Gioca gratis",
      heroTagline: "Luana dà gli ordini. Travis attraversa la roulotte in auto. Jake paga il conto. Un sandbox criminale gratuito nel browser, con pessime idee e grandi fughe.",
      heroPlay: "▶ Gioca gratis ora",
      heroSolo: "Gioca da solo",
      heroCreate: "Crea un account",
      castTitle: "Conosci i locali",
      castSub: "Luana comanda la banda. Travis vive con lei. Jake la chiama relazione aperta perché «il fesso che paga la roulotte» non entra nella bio.",
      jakeRole: "Il cornuto che paga tutto",
      jakeBio: "Fidanzato di Luana sulla carta e sponsor involontario di Travis. Ripara barche, paga le bollette e lo chiama «lavorare sulla fiducia».",
      luanaRole: "Capo della banda e di Jake",
      luanaBio: "Comanda la banda, vive con Travis e fa comunque pagare il conto a Jake. Se ti dice «fidati», controlla se la tua auto è ancora fuori.",
      travisRole: "Il terrore del campo roulotte",
      travisBio: "Vive con Luana. Ha schiantato la sua Corsa fumante contro la propria roulotte. Dice di aver risparmiato sulla demolizione; la fattura arriva a Jake.",
      redbanRole: "Re delle barche",
      redbanBio: "Noleggia barche, affida incarichi e chiama un pacco sospetto «materiale nautico» senza battere ciglio.",
      carlRole: "Radio della cospirazione",
      carlBio: "Crede che gli alligatori lo stiano ascoltando. Per una volta ha ragione: sono il suo unico pubblico.",
      bobbyRole: "Magnate della musica",
      bobbyBio: "Ti chiama famiglia, ti mette in lista e poi ti fa pagare l'ingresso.",
      dreRole: "Produttore di hit",
      dreBio: "Gli servono un successo virale e un investitore che non chieda da dove vengono i soldi.",
      biaRole: "Rapper influencer",
      biaBio: "La polizia la chiama prova. Bia la chiama calendario dei contenuti.",
      roxieRole: "Rima & crimine",
      roxieBio: "Compagna di Bia nelle rime e nel crimine. Conosce tutti i passi di danza ed esattamente una via di fuga.",
      raulRole: "Capo rapinatore di banche",
      raulBio: "Si è ritirato dalle rapine in banca sette volte. Tutte e sette si è annoiato prima di pranzo.",
      wantedKicker: "Finisci in copertina. Non nel registro degli arresti.",
      wantedTitle: "Più Ricercati",
      wantedSub: "Il crimine fa guadagnare punti, ma contano solo se semini la polizia. Passa da Piccolo delinquente a Re del Crimine, oppure diventa la barzelletta della centrale.",
      posterTitle: "★ Più Ricercati ★",
      posterSub: "I 10 criminali più ricercati di Turbo Coast",
      posterLoading: "Caricamento del manifesto…",
      posterFoot: "Ricompensa: il diritto di vantarsi. Jake si è offerto di pagare.",
      wantedEmpty: "Ancora nessuna taglia — sii il primo nome sul manifesto.",
      colCriminal: "Criminale",
      colLevel: "Livello",
      colPoints: "Punti",
      colCash: "Soldi",
      colKills: "Uccisioni",
      colJobs: "Lavori",
      featKicker: "Pessime idee, già giocabili",
      featTitle: "Un'intera costa da peggiorare",
      featSub: "Vice Key ha un campo roulotte, un porto turistico e fin troppa gente convinta che tu abbia tempo per i loro favori.",
      card1Title: "Guida arcade",
      card1Body: "Metti di traverso un rottame e ripeti la pessima idea su una supercar. Il freno a mano non è una personalità, ma ti salva mentre ne cerchi una.",
      card2Title: "Online con gli amici",
      card2Body: "Incontra i tuoi amici online, corri lungo la costa e scopri chi dice «conosco una scorciatoia» proprio prima che la polizia vi cerchi tutti.",
      card3Title: "Sistema dei ricercati",
      card3Body: "Ruba un'auto e guadagna stelle. La polizia aumenta la pressione finché non la semini. A quanto pare «scusa, non volevo» non è una difesa.",
      card4Title: "Danni & esplosioni",
      card4Body: "Il fumo è un avvertimento. Il fuoco è il secondo. Il parcheggio che esplode è il modo in cui i vicini scoprono che li hai ignorati entrambi.",
      card5Title: "Missioni della storia",
      card5Body: "Travis distrugge la Corsa, così prendi la Caminbro di Jake, le cambi colore e la consegni a Travis. Poi scrive Redban. Congratulazioni: sei la persona responsabile del gruppo.",
      card6Title: "Cittadina viva",
      card6Body: "Traffico, pedoni e tramonti neon. Puoi passare una giornata perfettamente normale, se spegni il telefono ed eviti l'intero cast.",
      faqKicker: "Domande",
      faqTitle: "Domande che farebbe il tuo avvocato",
      faq1Q: "È davvero gratis?",
      faq1A: "Sì. Giocare nel browser è gratis. Crea un account per salvare i progressi online. La fattura della roulotte resta a Jake.",
      faq2Q: "Devo scaricare qualcosa?",
      faq2A: "Nessuna installazione. Apri il gioco nel browser. L'unica cosa che ti porti a casa è un alibi discutibile.",
      faq3Q: "Posso giocare con gli amici?",
      faq3A: "Sì. Condividi il link e incontratevi online. Se qualcuno vuole guidare, chiedigli se si chiama Travis.",
      faq4Q: "Quali sono i comandi?",
      faq4A: "WASD o frecce per guidare, Spazio per frenare e F per salire o scendere dall'auto. Travis si è dimenticato dello Spazio. Non essere Travis.",
      finalTitle: "La tua auto per la fuga ti sta aspettando.",
      finalSub: "Gratis nel browser. Se qualcuno chiede, eri con Jake.",
      finalPlay: "▶ Gioca gratis ora",
      footer: "Turbo Vice — un gioco parodia indipendente. Nessuna affiliazione con Rockstar Games o Take-Two Interactive.<br>Fatto in fretta, di proposito. 🌴",
      authClose: "Chiudi",
      authWelcome: "Bentornato",
      authJoin: "Entra in Turbo Vice",
      authHintLogin: "Accedi per salvare i tuoi soldi, le tue auto e il tuo caos.",
      authHintSignup: "Account gratuito. Salva progressi, soldi e il tuo garage.",
      tabLogin: "Accedi",
      tabSignup: "Registrati",
      authNameLabel: "Nome da pilota",
      authNamePlaceholder: "es. TurboDriver99",
      authEmailLabel: "Email",
      authEmailPlaceholder: "tu@email.com",
      authPasswordLabel: "Password",
      authSubmitLogin: "Accedi",
      authSubmitSignup: "Crea un account gratuito",
      authOr: "oppure",
      pleaseWait: "Attendi...",
      accountBanned: "Account bannato",
      somethingWrong: "Qualcosa è andato storto",
      cannotReach: "Impossibile contattare il server.",
      storageRequired: "Consenti l’archiviazione del browser per accedere.",
      signingGoogle: "Accesso con Google...",
      googleFailed: "Accesso con Google fallito",
      gallery: "Screenshot di Turbo Vice",
      carousel: "carosello",
      heroPrevious: "Screenshot precedente",
      heroNext: "Screenshot successivo",
      heroChoose: "Scegli uno screenshot",
      heroCaption1: "Fuga al tramonto · Ponte costiero",
      heroCaption2: "Pay 'n Spray · Niente domande",
      heroCaption3: "Vice Key · Volo sulla costa",
      heroCaption4: "Casa su palafitte di Jake · Turno di notte",
      heroThumb1: "Vedi screenshot 1: Fuga al tramonto",
      heroThumb2: "Vedi screenshot 2: Pay 'n Spray",
      heroThumb3: "Vedi screenshot 3: Volo sulla costa",
      heroThumb4: "Vedi screenshot 4: Casa su palafitte di Jake",
      heroShot1: "Una Linguini Countash rossa attraversa il ponte costiero al tramonto, con la ruota panoramica sullo sfondo",
      heroShot2: "Una Linguini Countash rosa davanti all'officina illuminata della Pay 'n Spray di notte",
      heroShot3: "Un idrovolante sorvola la cittadina costiera, le sue strade e la ruota panoramica del molo",
      heroShot4: "Scena notturna davanti alla casa su palafitte di Jake Driftwood",
      language: "Lingua",
      authError_invalid_email: "Email non valida.",
      authError_invalid_password: "La password deve avere da 8 a 128 caratteri.",
      authError_invalid_username: "Usa da 3 a 20 lettere, numeri o _ nel nome utente.",
      authError_reserved_username: "Quel nome appartiene a un personaggio della storia. Scegline un altro.",
      authError_username_taken: "Quel nome utente è già in uso.",
      authError_signup_failed: "Impossibile creare l'account. Controlla i dati e riprova.",
      authError_invalid_credentials: "Email o password errati.",
      authError_google_auth_disabled: "L'accesso con Google non è disponibile.",
      authError_email_not_verified: "Verifica la tua email Google per collegare questo account.",
      authError_rate_limited: "Troppi tentativi. Riprova tra poco.",
      testUser: "Crea utente di test",
      creatingTest: "Creazione dell'utente di test {name}…",
      ranks: {
        "Petty Thug": "Piccolo delinquente",
        "Street Punk": "Punk di strada",
        "Hustler": "Faccendiere",
        "Enforcer": "Sgherro",
        "Made Man": "Uomo d'onore",
        "Capo": "Capo",
        "Kingpin": "Re del Crimine"
      }
    }
  };

  function normalize(code) {
    if (!code) return null;
    var c = String(code).toLowerCase();
    if (c.indexOf("pt") === 0) return "pt";
    if (c.indexOf("es") === 0) return "es";
    if (c.indexOf("it") === 0) return "it";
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
    document.querySelectorAll("[data-i18n-roledescription]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-roledescription")];
      if (v) el.setAttribute("aria-roledescription", v);
    });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-alt")];
      if (v) el.setAttribute("alt", v);
    });
  }

  window.TurboI18n = {
    lang: lang,
    locale: lang === "pt" ? "pt-BR" : lang === "es" ? "es" : lang === "it" ? "it-IT" : "en-US",
    t: t,
    rank: function (title) {
      return (dict && dict.ranks && dict.ranks[title]) || title;
    },
    setLang: function (code) {
      var next = normalize(code);
      if (!next) return;
      try { localStorage.setItem(SAVED_KEY, next); } catch (e) { /* ignore */ }
      var url = new URL(location.href);
      url.searchParams.set("lang", next === "pt" ? "pt-BR" : next);
      location.href = url.toString();
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();
