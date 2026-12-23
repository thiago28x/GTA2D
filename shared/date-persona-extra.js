// Append-only voice banks. The two named companions' unique dialogue stays
// first, with the six reusable profiles filling in the ordinary conversations.
export const EXTRA_PERSONA_BANKS=Object.freeze({
  quiet:{
    party_chat:[
      ["Pretty good day so far. Only one person has asked me to cheer up.","Dia bom até agora. Só uma pessoa pediu pra eu me animar.","Buen día hasta ahora. Solo una persona me dijo que me animara.","Bella giornata, finora. Solo una persona mi ha detto di tirarmi su."],
      ["I like a walk that doesn't need words the whole way.","Gosto de caminhar sem precisar conversar o caminho todo.","Me gusta caminar sin tener que hablar todo el camino.","Mi piace camminare senza dover parlare tutto il tempo."],
    ],
    awkward:[
      ["Hang on. I'm still getting comfortable, and I was enjoying the conversation.","Pera. Ainda tô me acostumando e tava gostando da conversa.","Espera. Todavía estoy entrando en confianza y me gustaba la conversación.","Aspetta. Mi sto ancora ambientando, e la conversazione mi piaceva."],
      ["A little slower, please. You don't have to fill every pause.","Um pouco mais devagar, por favor. Você não precisa preencher toda pausa.","Un poco más despacio, por favor. No tienes que llenar cada pausa.","Un po’ più piano, per favore. Non serve riempire ogni pausa."],
    ],
    ordered_favorite:[
      ["Perfect. A hot coffee and nobody asking me to hurry.","Perfeito. Café quente e ninguém me apressando.","Perfecto. Café caliente y nadie metiéndome prisa.","Perfetto. Caffè caldo e nessuno che mi metta fretta."],
      ["You picked the coffee. I'll find the quiet corner.","Você escolheu o café. Eu procuro o canto mais quieto.","Elegiste el café. Yo busco el rincón tranquilo.","Hai scelto il caffè. Io cerco l’angolo tranquillo."],
    ],
    discover_food:[["Coffee. No syrup, no fireworks, just a decent mug.","Café. Sem xarope, sem fogos, só uma caneca boa.","Café. Sin jarabe ni fuegos artificiales, solo una buena taza.","Caffè. Niente sciroppi né fuochi d’artificio, solo una tazza come si deve."]],
    discover_pastime:[["Ask about my day. Little things tell you more than big stories.","Pergunta do meu dia. As coisinhas dizem mais que as grandes histórias.","Pregúntame por mi día. Las cosas pequeñas dicen más que las grandes historias.","Chiedimi della mia giornata. Le piccole cose dicono più dei grandi racconti."]],
    discover_spot:[["A quiet booth at Seagrape Diner. That's hard to beat.","Uma mesa tranquila no Seagrape Diner. Difícil superar.","Una mesa tranquila en Seagrape Diner. Difícil de superar.","Un tavolo tranquillo al Seagrape Diner. Difficile fare di meglio."]],
  },
  carnival:{
    party_chat:[
      ["My idea of a quiet night is telling the good story first.","Pra mim, noite tranquila é contar a história boa primeiro.","Para mí, una noche tranquila es empezar por la buena historia.","Per me, una serata tranquilla è raccontare per prima la storia bella."],
      ["Tell me there's a jukebox where we're going. I brought opinions.","Me diz que tem uma jukebox pra onde a gente tá indo. Trouxe opiniões.","Dime que adonde vamos hay una rocola. Traigo opiniones.","Dimmi che dove stiamo andando c’è un jukebox. Ho delle opinioni."],
    ],
    awkward:[
      ["Whoa, you skipped the warm-up. Start with a terrible joke.","Opa, você pulou o aquecimento. Começa com uma piada horrível.","Uy, te saltaste el calentamiento. Empieza con un chiste terrible.","Ehi, hai saltato il riscaldamento. Comincia con una battuta terribile."],
      ["Big entrance, wrong act. We're still in the talking part.","Que entrada triunfal pro ato errado. A gente ainda tá na parte da conversa.","Vaya entrada para el acto equivocado. Todavía estamos conversando.","Che entrata per l’atto sbagliato. Siamo ancora alla parte della chiacchierata."],
    ],
    discover_food:[["Rum Runner. The tackier the garnish, the better.","Rum Runner. Quanto mais cafona o enfeite, melhor.","Rum Runner. Cuanto más cursi el adorno, mejor.","Rum Runner. Più pacchiana è la decorazione, meglio è."]],
    discover_pastime:[["Funny stories. Extra credit if everybody in it gets a voice.","Histórias engraçadas. Ponto extra se todo mundo na história tiver uma voz.","Historias graciosas. Puntos extra si haces las voces de todos.","Storie buffe. Punti in più se fai le voci di tutti."]],
    discover_spot:[["I go to the Salty Parrot for one song and get home three encores later.","Vou pro Salty Parrot pra ouvir uma música e volto pra casa três bis depois.","Voy al Salty Parrot por una canción y vuelvo a casa después de tres bises.","Vado al Salty Parrot per una canzone e torno a casa tre bis dopo."]],
  },
  crateDigger:{
    party_chat:[
      ["I heard one good bass line this morning and it's been running my life ever since.","Ouvi uma linha de baixo boa hoje de manhã, e agora ela manda na minha vida.","Oí una buena línea de bajo esta mañana y desde entonces dirige mi vida.","Stamattina ho sentito una linea di basso pazzesca e da allora comanda lei."],
      ["You get one song for the drive home. Make it a weird one.","Você pode escolher uma música pra volta. Escolhe uma esquisita.","Puedes elegir una canción para la vuelta. Que sea rara.","Hai una canzone per il ritorno. Scegline una strana."],
    ],
    awkward:[
      ["Let's not jump to the last track. I was liking the record so far.","Não pula pra última faixa. Eu tava gostando do disco até aqui.","No saltemos a la última canción. Me estaba gustando el disco.","Non saltiamo all’ultima traccia. Fin qui il disco mi stava piacendo."],
      ["That's ahead of the beat. Tell me what you listen to instead.","Isso tá adiantado no ritmo. Me conta o que você ouve.","Eso va adelantado al ritmo. Mejor dime qué escuchas.","Sei in anticipo sul tempo. Piuttosto, dimmi che cosa ascolti."],
    ],
    discover_food:[["Cold beer. The rest of the menu has to work a lot harder.","Cerveja gelada. O resto do cardápio precisa se esforçar bem mais.","Cerveza fría. El resto del menú tiene que esforzarse bastante más.","Birra fredda. Per batterla, il resto del menu deve impegnarsi parecchio."]],
    discover_pastime:[["Music. I want to know which song you never skip.","Música. Quero saber qual música você nunca pula.","Música. Quiero saber qué canción nunca saltas.","Musica. Voglio sapere quale canzone non salti mai."]],
    discover_spot:[["Rusty Anchor. Go for the jukebox; stay if we can still hear each other.","Rusty Anchor. Vai pela jukebox e fica se ainda der pra ouvir a conversa.","Rusty Anchor. Ve por la rocola y quédate si todavía podemos oírnos.","Il Rusty Anchor. Vai per il jukebox e resta se riusciamo ancora a sentirci."]],
  },
  foodie:{
    party_chat:[
      ["Is it suspicious when the bread shows up really fast? I think about these things.","É suspeito quando o pão chega rápido demais? Eu penso nessas coisas.","¿Es sospechoso cuando el pan llega demasiado rápido? Pienso en esas cosas.","È sospetto quando il pane arriva troppo in fretta? A queste cose ci penso."],
      ["I always make time for one thing I can actually stop and taste.","Sempre arrumo tempo pra parar e saborear pelo menos uma coisa.","Siempre me hago tiempo para parar y saborear por lo menos una cosa.","Trovo sempre il tempo di fermarmi e gustare almeno una cosa."],
    ],
    awkward:[
      ["I'm not ready to order that. Let's stick to conversation for now.","Não tô pronta pra pedir isso. Por enquanto, vamos ficar na conversa.","No estoy lista para pedir eso. Por ahora sigamos hablando.","Non sono pronta a ordinare quello. Per ora continuiamo a chiacchierare."],
      ["A little early for that. I don't even know what you snack on at midnight.","Um pouco cedo pra isso. Nem sei o que você belisca à meia-noite.","Un poco pronto para eso. Ni siquiera sé qué comes a medianoche.","È un po’ presto. Non so nemmeno che cosa sgranocchi a mezzanotte."],
    ],
    discover_food:[["Something hot on a plate. A proper meal first.","Algo quente num prato. Primeiro uma refeição de verdade.","Algo caliente en un plato. Primero una comida de verdad.","Qualcosa di caldo nel piatto. Prima un pasto vero."]],
    discover_pastime:[["Food stories. Tell me what you miss eating when you're away from home.","Histórias de comida. Me conta do que você sente falta quando tá longe de casa.","Historias de comida. Dime qué extrañas comer cuando estás lejos de casa.","Storie di cibo. Dimmi che cosa ti manca mangiare quando sei lontano da casa."]],
    discover_spot:[["Gator Gal’s. I like places where you smell the fries from the parking lot.","Gator Gal’s. Gosto de lugar onde dá pra sentir o cheiro da batata frita do estacionamento.","Gator Gal’s. Me gustan los lugares donde las papas fritas se huelen desde el estacionamiento.","Gator Gal’s. Mi piacciono i posti dove senti l’odore delle patatine dal parcheggio."]],
  },
  daydreamer:{
    party_chat:[
      ["I make very detailed plans for afternoons I may never have. It's relaxing.","Faço planos bem detalhados pra tardes que talvez nunca tenha. Me relaxa.","Hago planes detalladísimos para tardes que quizá nunca tenga. Me relaja.","Faccio piani dettagliatissimi per pomeriggi che forse non avrò mai. Mi rilassa."],
      ["I saw a tiny blue porch and daydreamed a whole weekend on it.","Vi uma varandinha azul e imaginei um fim de semana inteiro ali.","Vi un porchecito azul y me imaginé todo un fin de semana ahí.","Ho visto un piccolo portico blu e mi ci sono immaginata per un fine settimana intero."],
    ],
    awkward:[
      ["I'd rather wonder where this goes than decide right now.","Prefiro imaginar aonde isso vai do que decidir agora.","Prefiero imaginar adónde va esto que decidirlo ahora mismo.","Preferisco immaginare dove ci porterà questa cosa, senza deciderlo adesso."],
      ["Let's leave a little room for getting to know each other.","Vamos deixar um espacinho pra gente se conhecer melhor.","Dejemos un poquito de espacio para conocernos.","Lasciamo un po’ di spazio per conoscerci meglio."],
    ],
    discover_food:[["A lime cooler. Something to sip while doing absolutely nothing.","Um refresco de limão. Algo pra tomar devagar sem fazer absolutamente nada.","Un refresco de lima. Algo para tomar con calma sin hacer absolutamente nada.","Una bibita al lime. Qualcosa da sorseggiare mentre non fai assolutamente niente."]],
    discover_pastime:[["Plans for our next day off. The ones we can change halfway through.","Planos pro próximo dia de folga. Daqueles que dá pra mudar no meio.","Planes para el próximo día libre. De esos que podemos cambiar a la mitad.","Programmi per il prossimo giorno libero. Quelli che possiamo cambiare a metà."]],
    discover_spot:[["Glazed. I like watching the morning light move across the tables.","Glazed. Gosto de ver a luz da manhã andar pelas mesas.","Glazed. Me gusta ver cómo la luz de la mañana recorre las mesas.","Glazed. Mi piace guardare la luce del mattino spostarsi sui tavoli."]],
  },
  competitor:{
    party_chat:[
      ["Nobody else knew we were racing to the crosswalk. I still won.","Ninguém sabia que a gente tava correndo até a faixa. Ganhei mesmo assim.","Nadie sabía que estábamos compitiendo hasta el cruce. Igual gané.","Nessuno sapeva che stavamo gareggiando fino alle strisce. Ho vinto lo stesso."],
      ["I bet myself today would turn around. So far I'm ahead.","Apostei comigo mesma que o dia ia melhorar. Por enquanto tô ganhando.","Aposté conmigo misma a que el día iba a mejorar. Por ahora voy ganando.","Ho scommesso con me stessa che la giornata sarebbe migliorata. Per ora sto vincendo."],
    ],
    awkward:[
      ["You went for the finish line before we even agreed on a race. Easy.","Você correu pra chegada antes de a gente combinar a corrida. Calma.","Fuiste por la meta antes de que acordáramos la carrera. Con calma.","Sei partito verso il traguardo prima ancora di metterci d’accordo sulla gara. Piano."],
      ["Nice try, but no. Let's keep it fun for now.","Boa tentativa, mas não. Vamos deixar leve por enquanto.","Buen intento, pero no. Por ahora mantengámoslo divertido.","Bel tentativo, ma no. Per ora restiamo sul divertente."],
    ],
    discover_food:[["Key lime shake. I only race the melting, not the person across from me.","Milk-shake de limão. Só corro contra ele derreter, não contra quem tá comigo.","Batido de lima. Solo compito contra el calor, no contra quien está enfrente.","Frappè al lime. Faccio a gara col caldo, non con la persona che ho davanti."]],
    discover_pastime:[["A funny story with a good ending. I'll try to top it, obviously.","Uma história engraçada com um bom final. Óbvio que vou tentar superar.","Una historia graciosa con un buen final. Voy a intentar superarla, obvio.","Una storia buffa con un bel finale. Poi cercherò di fare di meglio, ovviamente."]],
    discover_spot:[["Snapper Jack. Watching the boats come in beats staring at my phone.","Snapper Jack. Ver os barcos chegando é melhor que ficar no celular.","Snapper Jack. Ver llegar los barcos es mejor que mirar el teléfono.","Snapper Jack. Guardare le barche arrivare è meglio che fissare il telefono."]],
  },
});
