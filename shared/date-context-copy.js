// Four slots per authored line: EN, PT-BR, ES (LATAM), IT. Stable bank
// sizes keep existing line IDs intact; add new variants at the end.
export const DATE_CONTEXT_BANKS=Object.freeze({
  party_high_five:[
    ["Up top!","Toca aqui!","¡Choca esos cinco!","Batti il cinque!"],
    ["Okay. Give me five!","Tá. Toca aqui!","¡Bueno, choca esos cinco!","Dai, batti il cinque!"],
  ],
  high_five_seated:[
    ["Let's stand up for that.","Vamos levantar pra fazer isso.","Pongámonos de pie para eso.","Alziamoci per farlo."],
    ["In a minute. I'm comfy right here.","Daqui a pouco. Tô bem sentada aqui.","En un ratito. Estoy cómoda aquí.","Tra un attimo. Qui sto comoda."],
  ],
  high_five_space:[
    ["Let's find a spot with a little more room.","Vamos achar um canto com um pouquinho mais de espaço.","Busquemos un lugar con un poquito más de espacio.","Troviamo un posto con un po’ più di spazio."],
    ["Not here. Way too much stuff in the way.","Aqui não. Tem coisa demais no caminho.","Aquí no. Hay demasiadas cosas en medio.","Qui no. Ci sono troppe cose in mezzo."],
  ],
  high_five_near:[
    ["Come a little closer. I can't reach that far.","Chega um pouquinho mais perto. Não alcanço daí.","Acércate un poquito. No llego tan lejos.","Avvicinati un pochino. Da qui non ci arrivo."],
    ["Here, a little closer. My arm doesn't go that far.","Aqui, um pouquinho mais perto. Meu braço não chega tão longe.","Aquí, un poquito más cerca. Mi brazo no llega tan lejos.","Vieni un po’ più vicino. Il mio braccio non arriva fin laggiù."],
  ],
  reunion_ride:[
    ["Hey, I know this passenger door now.","Oi, já conheço essa porta do passageiro.","Ey, ya conozco esta puerta del copiloto.","Ehi, ormai conosco questa portiera."],
    ["Round two? Let me pick the radio this time.","Outra volta? Dessa vez eu escolho a rádio.","¿Segunda vuelta? Esta vez elijo la radio.","Secondo giro? Stavolta scelgo io la radio."],
    ["Turns out I wouldn't mind another lap with you.","Descobri que toparia mais uma volta com você.","Resulta que sí me daría otra vuelta contigo.","Mi sa che un altro giro con te lo farei volentieri."],
  ],
  reunion_coffee:[
    ["Look who it is. I still owe you first pick of the booth.","Olha só quem chegou. Ainda te devo a primeira escolha da mesa.","Mira quién llegó. Todavía te debo elegir la mesa primero.","Guarda chi si vede. Ti devo ancora la prima scelta del tavolo."],
    ["Next time we get coffee, remind me to wait before that first sip.","Da próxima vez que a gente tomar café, me lembra de esperar antes do primeiro gole.","La próxima vez que tomemos café, recuérdame esperar antes del primer sorbo.","La prossima volta che prendiamo un caffè, ricordami di aspettare prima del primo sorso."],
  ],
  reunion_meal:[
    ["I caught myself thinking about that meal again. And not just the food.","Me peguei pensando naquela refeição de novo. E não só na comida.","Me descubrí pensando otra vez en aquella comida. Y no solo en lo que comimos.","Mi sono ritrovata a ripensare a quel pranzo. E non solo al cibo."],
    ["I liked grabbing a bite with you. No need to make a big deal out of the next one either.","Gostei de comer com você. Da próxima vez também não precisa fazer cerimônia.","Me gustó comer contigo. La próxima vez tampoco hay que hacer una gran cosa.","Mi è piaciuto mangiare con te. Anche la prossima volta non serve fare le cose in grande."],
  ],
  reunion_sip:[
    ["That drink we had was nice. The company helped.","A bebida da outra vez tava boa. A companhia ajudou.","Estaba buena la bebida de la otra vez. La compañía ayudó.","Era buono il drink dell’altra volta. La compagnia ha aiutato."],
    ["I liked that we took our time over a drink. No rush today either.","Gostei de tomar aquela bebida sem pressa. Hoje também não precisa correr.","Me gustó tomarnos esa bebida con calma. Hoy tampoco hay prisa.","Mi è piaciuto bere qualcosa senza fretta. Anche oggi non c’è bisogno di correre."],
  ],
  reunion_toast:[
    ["Remember that toast? Let's see what deserves one today.","Lembra daquele brinde? Vamos ver o que merece um hoje.","¿Te acuerdas de aquel brindis? A ver qué merece uno hoy.","Ti ricordi quel brindisi? Vediamo che cosa ne merita uno oggi."],
    ["I'm glad we raised a glass last time. Good to see you again.","Ainda bem que a gente brindou da última vez. Bom te ver de novo.","Me alegra que brindáramos la otra vez. Qué bueno verte de nuevo.","Sono contenta che abbiamo brindato l’altra volta. Mi fa piacere rivederti."],
  ],
  reunion_dance:[
    ["I still have that beat in my head. You know the one.","Ainda tô com aquele ritmo na cabeça. Você sabe qual.","Todavía tengo ese ritmo en la cabeza. Tú sabes cuál.","Ho ancora quel ritmo in testa. Sai quale."],
    ["Now I know what happens when someone puts on a good song around you.","Agora já sei o que acontece quando alguém coloca uma música boa perto de você.","Ya sé qué pasa cuando ponen una buena canción cerca de ti.","Adesso so che cosa succede quando mettono una bella canzone vicino a te."],
  ],
  reunion_browse:[
    ["Remember when we went in just to look? I'd do that again.","Lembra quando a gente entrou só pra olhar? Faria de novo.","¿Te acuerdas de cuando entramos solo a mirar? Lo haría otra vez.","Ti ricordi quando siamo entrati solo per curiosare? Lo rifarei."],
    ["Hey, my favorite person to waste a perfectly good afternoon with.","Oi, minha companhia favorita pra gastar uma tarde à toa.","Hola, mi compañía favorita para perder una tarde a gusto.","Ehi, la mia compagnia preferita per passare un pomeriggio senza programmi."],
  ],
  ordered_hot:[
    ["Two hot ones. Good. Gives us an excuse to sit a while.","Dois quentinhos. Boa. Agora a gente tem desculpa pra ficar sentado um pouco.","Dos calientitos. Bien. Ya tenemos excusa para quedarnos un rato.","Due caldi. Bene. Abbiamo una scusa per restare seduti un po’."],
    ["I'll grab the table. You remind me this stuff comes out hot.","Eu pego a mesa. Você me lembra que isso chega pelando.","Yo busco la mesa. Tú recuérdame que esto llega hirviendo.","Io cerco il tavolo. Tu ricordami che arriva bollente."],
  ],
  ordered_cold:[
    ["Two cold ones sounds right. Let's sit before they warm up.","Dois gelados, boa. Vamos sentar antes que esquentem.","Dos fríos, perfecto. Sentémonos antes de que se calienten.","Due freddi, perfetto. Sediamoci prima che si scaldino."],
    ["Perfect. A seat and a cold drink were pretty high on my list.","Perfeito. Um lugar pra sentar e uma bebida gelada estavam no topo da minha lista.","Perfecto. Sentarme con algo frío estaba bastante arriba en mi lista.","Perfetto. Un posto a sedere e qualcosa di fresco erano in cima alla mia lista."],
  ],
  ordered_food:[
    ["Something to eat, a seat, and nobody asking me to hurry. That's my kind of order.","Algo pra comer, um lugar pra sentar e ninguém me apressando. É o meu tipo de pedido.","Algo para comer, un asiento y nadie metiéndome prisa. Así me gusta pedir.","Qualcosa da mangiare, un posto a sedere e nessuno che mi metta fretta. Ecco l’ordine che fa per me."],
    ["Good call. I was starting to read the menu like a ransom note.","Boa. Eu já tava lendo o cardápio como se fosse bilhete de resgate.","Buena elección. Ya estaba leyendo el menú como si fuera una nota de rescate.","Ottima scelta. Stavo iniziando a leggere il menu come una richiesta di riscatto."],
  ],
  drink_together:[
    ["Okay, first sip. No reviews till the second.","Pronto, primeiro gole. Nada de dar nota até o segundo.","Bueno, primer sorbo. Nada de dar nota hasta el segundo.","Va bene, primo sorso. Niente recensioni fino al secondo."],
    ["Let's actually taste it before we start talking over it.","Vamos sentir o gosto antes de voltar a falar sem parar.","Probémoslo antes de ponernos a hablar sin parar.","Assaggiamolo prima di ricominciare a parlare a raffica."],
    ["I needed to sit down with something cold more than I realized.","Eu precisava mais do que imaginava sentar e beber algo gelado.","Necesitaba sentarme con algo frío más de lo que creía.","Avevo più bisogno del previsto di sedermi con qualcosa di fresco."],
  ],
  meal_donut:[
    ["The first bite is the one that gets sugar everywhere. Worth it.","A primeira mordida espalha açúcar pra todo lado. Vale a pena.","El primer bocado es el que deja azúcar por todos lados. Vale la pena.","Il primo morso sparge zucchero dappertutto. Ne vale la pena."],
    ["I'm not calling this breakfast, but I'm not not calling it breakfast.","Não vou chamar isso de café da manhã. Também não vou dizer que não é.","No voy a decir que es el desayuno. Tampoco voy a decir que no lo es.","Non lo chiamerò colazione. Ma non dirò nemmeno che non lo è."],
  ],
  meal_fish:[
    ["I'll try a bite before I decide what to do with the lemon.","Vou experimentar antes de decidir se espremo o limão.","Lo voy a probar antes de decidir si le pongo limón.","Assaggio prima di decidere se spremerci il limone."],
    ["This is why I get the fish when they've got it.","É por isso que eu peço peixe quando tem.","Por esto pido pescado cuando hay.","È per questo che prendo il pesce quando c’è."],
  ],
  meal_together:[
    ["Tell me what you think after the first bite. Faces count as reviews.","Me diz o que achou depois da primeira mordida. Careta vale como avaliação.","Dime qué te pareció después del primer bocado. Las caras cuentan como reseñas.","Dimmi che ne pensi dopo il primo morso. Anche le smorfie valgono come recensioni."],
    ["I like a meal nobody expects you to photograph before you eat it.","Gosto de comer sem ninguém esperando que eu tire foto antes.","Me gusta una comida que nadie espera que fotografíes antes de probarla.","Mi piace un piatto che nessuno si aspetta che fotografi prima di mangiarlo."],
  ],
  browse_boards:[
    ["That one looks fast standing still. Think that's a good sign?","Aquela parece rápida até parada. Será que é bom sinal?","Esa parece rápida hasta quieta. ¿Será buena señal?","Quella sembra veloce anche da ferma. Sarà un buon segno?"],
    ["I pick the board I can spot from the beach. The waves can judge me later.","Eu escolho a prancha que dá pra ver da areia. As ondas que me julguem depois.","Elijo la tabla que se vea desde la orilla. Que las olas me juzguen después.","Scelgo quella che riesco a vedere dalla spiaggia. Le onde mi giudicheranno dopo."],
  ],
  browse_colors:[
    ["I'd pick the color that wouldn't disappear in a pile of beach towels.","Eu escolheria a cor que não some no meio das toalhas de praia.","Yo elegiría el color que no se pierde entre las toallas de playa.","Sceglierei il colore che non sparisce in mezzo ai teli da mare."],
    ["I was going to pretend I hadn't already picked the loudest color.","Eu ia fingir que ainda não tinha escolhido a cor mais chamativa.","Iba a fingir que todavía no había elegido el color más llamativo.","Stavo per fingere di non aver già scelto il colore più appariscente."],
  ],
  browse_day_off:[
    ["One rule for the day off: leave a bit of it unplanned.","Uma regra pro dia de folga: deixa uma parte sem plano.","Una regla para el día libre: deja una parte sin planear.","Una regola per il giorno libero: lascia qualcosa senza programmi."],
    ["Can the itinerary just say ‘somewhere near water’ and leave it at that?","O roteiro pode ser só ‘algum lugar perto da água’ e pronto?","¿El plan puede ser solo «algún lugar cerca del agua» y ya?","Il programma può dire solo «da qualche parte vicino all’acqua» e basta?"],
  ],
  browse_snack:[
    ["One salty thing, one sweet thing. Now the real argument is what counts as one.","Uma coisa salgada, uma doce. Agora só falta decidir o que conta como uma.","Algo salado, algo dulce. Ahora toca discutir qué cuenta como uno.","Una cosa salata e una dolce. Ora la vera discussione è che cosa conta come una."],
    ["The best snack is the one you have to share because the bag won't close again.","O melhor petisco é o que você tem que dividir porque o pacote não fecha mais.","El mejor antojo es el que tienes que compartir porque la bolsa ya no cierra.","Lo snack migliore è quello che devi dividere perché il sacchetto non si richiude."],
  ],
  browse_picnic:[
    ["Somewhere with shade, and nothing that melts before we get there.","Um lugar com sombra, e nada que derreta antes de chegar.","Un lugar con sombra y nada que se derrita antes de llegar.","Un posto all’ombra e niente che si sciolga prima di arrivare."],
    ["If we're planning a picnic, I'm in charge of keeping the seagulls out.","Se é pra planejar um piquenique, eu fico encarregada de espantar as gaivotas.","Si vamos a planear un pícnic, yo me encargo de ahuyentar a las gaviotas.","Se organizziamo un picnic, mi occupo io di tenere lontani i gabbiani."],
  ],
  social_robot:[
    ["Do I reboot you, or was that the good part?","Te reinicio ou essa era a parte boa?","¿Te reinicio o esa era la parte buena?","Ti riavvio o era quella la parte bella?"],
    ["You even did the little pause like the batteries were dying.","Até aquela paradinha de pilha acabando você fez.","Hasta hiciste esa pausita como si se te acabaran las pilas.","Hai fatto persino quella pausa da batterie scariche."],
  ],
  social_guitar:[
    ["Impossible solo. Man, that imaginary amp is working hard.","Solo impossível. Nossa, esse amplificador imaginário tá trabalhando pesado.","Solo imposible. Ese amplificador imaginario sí que está trabajando.","Assolo impossibile. Quel tuo amplificatore immaginario si sta dando da fare."],
    ["I would've thrown a tip if I could see the guitar case.","Eu teria dado uma gorjeta se desse pra ver a capa da guitarra.","Habría dejado propina si hubiera visto el estuche de la guitarra.","Avrei lasciato una mancia, se avessi visto la custodia della chitarra."],
  ],
  social_flex:[
    ["Thank goodness. I was worried you'd make me carry all the grocery bags.","Ainda bem. Eu tava achando que ia carregar todas as compras.","Menos mal. Pensé que me ibas a hacer cargar todas las bolsas.","Meno male. Temevo che avresti fatto portare a me tutte le borse della spesa."],
    ["Very convincing. Now can you open a jar without making that face?","Bem convincente. Agora abre um pote sem fazer essa cara?","Muy convincente. Ahora, ¿puedes abrir un frasco sin poner esa cara?","Molto convincente. Ora riesci ad aprire un barattolo senza fare quella faccia?"],
  ],
  social_victory:[
    ["What did we win? I'll celebrate anyway.","O que a gente ganhou? Vou comemorar mesmo assim.","¿Qué ganamos? Igual voy a festejar.","Che cosa abbiamo vinto? Festeggio lo stesso."],
    ["That was at least two victories. What happened?","Aí foram pelo menos duas vitórias. O que rolou?","Esas fueron por lo menos dos victorias. ¿Qué pasó?","Quelle erano almeno due vittorie. Che è successo?"],
  ],
  social_bow:[
    ["One more bow and I'll start looking for the curtain.","Mais uma reverência e vou procurar a cortina.","Otra reverencia y voy a buscar el telón.","Un altro inchino e mi metto a cercare il sipario."],
    ["I'd clap, but I don't want to encourage an encore.","Eu bateria palmas, mas não quero incentivar um bis.","Aplaudiría, pero no quiero que te animes a hacer un bis.","Applaudirei, ma non vorrei incoraggiare un bis."],
  ],
  social_tantrum:[
    ["If there was a prize for making a scene, you'd have to share it with me.","Se tivesse prêmio por fazer cena, você ia ter que dividir comigo.","Si dieran un premio por hacer una escena, tendrías que compartirlo conmigo.","Se dessero un premio per fare scenate, dovresti dividerlo con me."],
    ["Let me know if the ground apologizes.","Me avisa se o chão pedir desculpa.","Avísame si el piso te pide perdón.","Fammi sapere se il pavimento ti chiede scusa."],
  ],
  social_clap:[
    ["That applause had a whole opinion attached.","Essas palmas vieram carregadas de opinião.","Esos aplausos venían con toda una opinión.","Quell’applauso aveva tutto un pensiero dietro."],
    ["Careful. At that speed I can hear every judgment.","Cuidado. Nessa velocidade dá pra ouvir cada julgamento.","Cuidado. A esa velocidad se oye cada juicio.","Attenzione. A quella velocità sento ogni giudizio."],
  ],
  social_facepalm:[
    ["Fair. I would cover my face, too.","Justo. Eu também esconderia a cara.","Justo. Yo también me taparía la cara.","Ci sta. Mi coprirei la faccia anch’io."],
    ["Anything you want to add from behind the palm?","Quer dizer mais alguma coisa aí de trás da mão?","¿Algo más que quieras decir detrás de esa mano?","Hai altro da aggiungere da dietro quella mano?"],
  ],
  social_shrug:[
    ["That's a lot of uncertainty for two shoulders.","É muita incerteza pra dois ombros.","Demasiada incertidumbre para dos hombros.","Un bel po’ di incertezza per due spalle."],
    ["Message received: absolutely no idea.","Recado recebido: não faz a menor ideia.","Mensaje recibido: ni la menor idea.","Messaggio ricevuto: non ne hai la più pallida idea."],
  ],
  social_sass:[
    ["You looked ready to tell somebody their parking was terrible.","Você tava com cara de quem ia reclamar de como alguém estacionou.","Tenías cara de querer regañar a alguien por cómo se estacionó.","Sembrava che stessi per dire a qualcuno che ha parcheggiato malissimo."],
    ["Hold that pose. I want to borrow it the next time somebody cuts in line.","Segura essa pose. Vou copiar da próxima vez que alguém furar a fila.","Mantén esa pose. La voy a copiar la próxima vez que alguien se meta en la fila.","Tieni la posa. La prossima volta che qualcuno salta la fila, la copio."],
  ],
});

// A variant changes only the line; the cue still drives portrait and voice.
export function contextualDateBank(cue,{reunion,servingKind,browse,gesture}={}) {
  let kind;
  if(reunion && (cue==="board" || cue==="invite"))kind="reunion_"+reunion;
  else if(cue==="ordered"){
    if(servingKind==="coffee")kind="ordered_hot";
    else if(["donut","fish","meal"].includes(servingKind))kind="ordered_food";
    else if(servingKind)kind="ordered_cold";
  } else if(cue==="date_browse" && browse)kind="browse_"+browse;
  else if((cue==="social_perform" || cue==="party_joke") && gesture)kind="social_"+gesture;
  else if(cue==="chat" && servingKind)kind="drink_together";
  else if(cue==="meal"){
    kind=servingKind==="donut"?"meal_donut":servingKind==="fish"?"meal_fish":"meal_together";
  }
  return kind && Object.hasOwn(DATE_CONTEXT_BANKS,kind)?kind:null;
}
