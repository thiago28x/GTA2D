// Local VO-style barks. No LLM, relationship gain or inventory effects.
export const HOME_DIALOGUE = Object.freeze({
  home_nap:[["Wake me in a bit.","Me acorda daqui a pouco.","Despiértame en un rato.","Svegliami tra un po’."]],
  home_wardrobe:[["Let’s see what’s in here.","Deixa eu ver o que tem aqui.","A ver qué hay aquí.","Vediamo cosa c’è qui."]],
  home_wash:[["A splash of cold water sounds good.","Uma água fria no rosto vai cair bem.","Me vendrá bien un poco de agua fría.","Ci vuole un po’ d’acqua fresca."]],
  home_arrive:[
    ["Hey. I brought myself and absolutely no gossip.","Oi. Só trouxe a mim mesma e fofoca nenhuma.","Hola. Vine sola y sin nada de chisme.","Ciao. Sono venuta da sola e senza alcun pettegolezzo."],
    ["I like it here. The whole island feels quieter from your place.","Gosto daqui. A ilha inteira parece mais tranquila na sua casa.","Me gusta aquí. Desde tu casa, toda la isla se siente más tranquila.","Mi piace qui. Da casa tua tutta l’isola sembra più tranquilla."],
    ["You said make myself at home. I am choosing to take that literally.","Você disse pra eu ficar à vontade. Vou levar ao pé da letra.","Dijiste que me sintiera como en casa. Pienso tomarlo al pie de la letra.","Hai detto di fare come a casa mia. Lo prendo alla lettera."],
    ["The drive over was nice. This part's better.","A vinda foi gostosa. Aqui tá melhor ainda.","El viaje estuvo bien. Esta parte está mejor.","Il viaggio è stato bello. Qui è ancora meglio."],
  ],
  home_fridge:[
    ["How do you have three kinds of hot sauce and no ice?","Como você tem três tipos de molho de pimenta e nada de gelo?","¿Cómo tienes tres tipos de salsa picante y nada de hielo?","Come fai ad avere tre salse piccanti e niente ghiaccio?"],
    ["I found the good shelf. Your secrets are safe with me.","Achei a prateleira boa. Seus segredos estão a salvo comigo.","Encontré el estante bueno. Tus secretos están a salvo conmigo.","Ho trovato il ripiano buono. I tuoi segreti sono al sicuro."],
    ["Opening this again will not make new snacks appear. I have checked.","Abrir de novo não faz aparecer comida nova. Já testei.","Abrirla otra vez no hace aparecer más comida. Ya lo comprobé.","Riaprirlo non fa apparire altri spuntini. Ho controllato."],
  ],
  home_cook:[
    ["If it smells good, it was intentional.","Se ficar cheirando bem, foi de propósito.","Si huele bien, fue a propósito.","Se ha un buon odore, era tutto voluto."],
    ["Don't judge it until I've turned the stove off.","Não julga antes de eu desligar o fogão.","No juzgues hasta que apague la estufa.","Non giudicare prima che spenga il fornello."],
    ["This burner has two settings: off and felony.","Essa boca só tem duas regulagens: desligado e caso de polícia.","Este quemador tiene dos modos: apagado y delito.","Questo fornello ha due modalità: spento e reato."],
  ],
  home_prep:[
    ["You're getting the good pieces. Don't read too much into it.","Vou separar os melhores pedaços pra você. Não vai se achando.","Te tocan los mejores pedazos. Tampoco te hagas ilusiones.","A te toccano i pezzi migliori. Non montarti la testa."],
    ["A recipe this good should not need a witness.","Uma receita tão boa não devia precisar de testemunha.","Una receta tan buena no debería necesitar testigos.","Una ricetta così buona non dovrebbe avere bisogno di testimoni."],
    ["No stove, no smoke alarm drama. Look at us growing as people.","Sem fogão, sem drama com o alarme de fumaça. Olha a gente amadurecendo.","Sin estufa, sin líos con la alarma de humo. Mira qué maduros.","Niente fornelli, niente scenate col rilevatore di fumo. Come siamo maturi."],
  ],
  home_read:[
    ["I only meant to read one page.","Era pra eu ler só uma página.","Solo iba a leer una página.","Volevo leggere una pagina sola."],
    ["The detective did it. I'm on page two.","Foi o detetive. Tô na segunda página.","Fue el detective. Voy por la página dos.","È stato il detective. Sono a pagina due."],
  ],
  home_watch:[
    ["I was deeply invested until the news anchor disappeared into static.","Eu tava vidrada até o âncora sumir na estática.","Estaba enganchadísima hasta que el presentador se perdió en la estática.","Ero presissima finché il conduttore è sparito nel fruscio."],
    ["This channel again? All right, it’s growing on me.","Esse canal de novo? Tá, tô começando a gostar.","¿Otra vez este canal? Bueno, ya le estoy agarrando el gusto.","Ancora questo canale? Va bene, comincia a piacermi."],
    ["Sit a minute? You don't have to be doing something all the time.","Senta um minuto? Você não precisa fazer alguma coisa o tempo todo.","¿Te sientas un minuto? No tienes que estar haciendo algo todo el tiempo.","Ti siedi un minuto? Non devi sempre fare qualcosa."],
  ],
  home_tv_off:[
    ["Honestly? I only wanted the weather map.","Sinceramente? Só queria ver o mapa do tempo.","¿La verdad? Solo quería ver el mapa del tiempo.","Sinceramente? Volevo solo vedere la mappa del meteo."],
    ["There goes the mayor's twelve-minute apology.","Lá se vão os doze minutos de desculpas do prefeito.","Adiós a los doce minutos de disculpas del alcalde.","Addio ai dodici minuti di scuse del sindaco."],
    ["The quiet looks good on us.","O sossego combina com a gente.","Nos sienta bien el silencio.","Il silenzio ci dona."],
  ],
  home_moment_robot:[
    ["My audition to be replaced by a toaster.", "Meu teste pra ser substituída por uma torradeira.", "Mi audición para que me sustituya una tostadora.", "Il mio provino per farmi sostituire da un tostapane."],
    ["If anybody asks, I was rebooting.", "Se alguém perguntar, eu tava reiniciando.", "Si alguien pregunta, me estaba reiniciando.", "Se qualcuno chiede, mi stavo riavviando."],
  ],
  home_moment_guitar:[
    ["That solo was for an audience of one. Don't encourage me.", "Esse solo foi pra uma pessoa só. Não me dá corda.", "Ese solo era para una sola persona. No me animes.", "Quell'assolo era per una persona sola. Non incoraggiarmi."],
    ["The band is on an indefinite imaginary hiatus.", "A banda tá num hiato imaginário por tempo indeterminado.", "La banda se tomó un descanso imaginario indefinido.", "La band si è presa una pausa immaginaria a tempo indeterminato."],
  ],
  home_moment_flex:[
    ["I can carry every grocery bag in one trip. Probably.", "Eu carrego todas as sacolas numa viagem só. Provavelmente.", "Puedo cargar todas las bolsas de una vez. Probablemente.", "Porto tutte le buste in un viaggio solo. Probabilmente."],
    ["Those furniture instructions said two people. I took that personally.", "O manual do móvel dizia duas pessoas. Levei pro lado pessoal.", "Las instrucciones del mueble decían dos personas. Me lo tomé a lo personal.", "Le istruzioni del mobile dicevano due persone. L'ho presa sul personale."],
  ],
  home_moment_sass:[
    ["I'm practicing looking innocent. How bad is it?", "Tô praticando uma cara de inocente. Tá tão ruim assim?", "Estoy practicando mi cara de inocente. ¿Tan mal me sale?", "Mi sto esercitando a sembrare innocente. Va così male?"],
  ],
  home_moment_rehearsal:[
    ["Sorry. I just remembered the worst encore I've ever seen.", "Foi mal. Lembrei do pior bis que já vi na vida.", "Perdón. Acabo de acordarme del peor bis que he visto.", "Scusa. Mi è tornato in mente il peggior bis che abbia mai visto."],
  ],
  home_moment_clap:[
    ["A round of applause for whoever figured out those furniture instructions.", "Uma salva de palmas pra quem conseguiu entender o manual desse móvel.", "Un aplauso para quien entendió las instrucciones del mueble.", "Un applauso a chi ha capito le istruzioni del mobile."],
  ],
  home_notice_seat:[
    ["Good. I thought we'd both be on our feet all night.", "Ainda bem. Achei que a gente fosse ficar de pé a noite toda.", "Qué bien. Pensé que íbamos a estar los dos de pie toda la noche.", "Meno male. Pensavo che saremmo rimasti in piedi tutta la notte."],
    ["My favorite part of coming over is when there's no plan.", "Minha parte favorita de vir aqui é quando não tem plano nenhum.", "Mi parte favorita de venir es cuando no hay ningún plan.", "La cosa che preferisco delle visite è quando non c'è nessun programma."],
    ["Comfy? That's your whole assignment for tonight.", "Tá confortável? Essa é sua missão de hoje.", "¿Estás a gusto? Esa es toda tu misión de hoy.", "Stai comodo? È tutta la tua missione di stasera."],
  ],
  home_notice_seat_space:[
    ["Could you leave me a little room to get up?", "Me dá um espacinho pra levantar?", "¿Me dejas un poquito de sitio para levantarme?", "Mi lasci un po' di spazio per alzarmi?"],
  ],
  home_notice_lamplight:[
    ["Do you mind if I keep this lamp on? It's my favorite kind of quiet.", "Tudo bem se eu deixar essa luz acesa? É o tipo de sossego que eu gosto.", "¿Te importa si dejo esta lámpara encendida? Es el tipo de calma que me gusta.", "Ti dispiace se lascio accesa questa lampada? È il mio tipo di quiete."],
    ["This lamp makes everything look like a good idea.", "Essa luz faz qualquer coisa parecer uma boa ideia.", "Con esta lámpara todo parece una buena idea.", "Con questa lampada tutto sembra una buona idea."],
  ],
  home_notice_boats:[
    ["These boats have better pictures than anybody in my phone.", "Esses barcos têm fotos melhores que qualquer pessoa no meu celular.", "Estos barcos tienen mejores fotos que nadie en mi teléfono.", "Queste barche hanno foto migliori di chiunque nel mio telefono."],
    ["I love that the boats get their own family photo wall.", "Adoro que os barcos têm uma parede de fotos de família só pra eles.", "Me encanta que los barcos tengan su propia pared de fotos familiares.", "Mi piace che le barche abbiano una parete di foto di famiglia tutta loro."],
  ],
  home_notice_entry:[
    ["This is a dangerously convincing place to not leave yet.", "Esse banquinho é um argumento perigoso pra ficar mais um pouco.", "Este banco es un argumento peligroso para quedarme un rato más.", "Questa panca è un argomento pericolosamente convincente per restare ancora."],
    ["I'm just sitting here while I forget what I came to say.", "Vou sentar aqui enquanto esqueço o que vim dizer.", "Me siento aquí mientras se me olvida lo que venía a decir.", "Mi siedo qui mentre dimentico quello che ero venuta a dire."],
  ],
  home_mirror:[
    ["Hair: fine. Eyeliner: still dangerous.","Cabelo: ok. Delineado: ainda perigoso.","Pelo: bien. Delineado: sigue siendo peligroso.","Capelli: a posto. Eyeliner: ancora pericoloso."],
    ["This mirror is kinder than the one in my bathroom.","Esse espelho é mais gentil que o do meu banheiro.","Este espejo es más amable que el de mi baño.","Questo specchio è più gentile di quello del mio bagno."],
  ],
  home_laundry:[
    ["How does one sock always escape a locked machine?","Como é que uma meia sempre foge de uma máquina fechada?","¿Cómo se escapa siempre un calcetín de una máquina cerrada?","Com’è che un calzino scappa sempre da una macchina chiusa?"],
    ["Hear that? The dryer has a grudge.","Ouviu isso? A secadora guarda rancor.","¿Oíste eso? La secadora guarda rencor.","Sentito? L’asciugatrice porta rancore."],
  ],
  home_art:[
    ["That’s a good corner. I could lose a whole afternoon in that light.","Que canto bom. Eu passaria a tarde toda nessa luz.","Qué buen rincón. Podría perder toda la tarde con esa luz.","Che bell’angolo. Con questa luce ci passerei il pomeriggio."],
    ["Did you hang this straight or are we agreeing not to look closely?","Você pendurou isso reto ou a gente combinou de não olhar de perto?","¿Lo colgaste derecho o quedamos en no mirar de cerca?","L’hai appeso dritto o abbiamo deciso di non guardare da vicino?"],
  ],
  home_bench:[
    ["I came to hang out, not alphabetize your wrenches. And yet.","Vim pra ficar de boa, não organizar suas chaves por ordem alfabética. E olha só.","Vine a pasar el rato, no a ordenar tus llaves alfabéticamente. Y aquí estoy.","Sono venuta per stare con te, non per mettere in ordine alfabetico le chiavi inglesi. Eppure."],
    ["You’ve got a proper workbench. I respect that.","Você tem uma bancada de verdade. Respeito.","Tienes un banco de trabajo de verdad. Mis respetos.","Hai un vero banco da lavoro. Rispetto."],
  ],
  home_relax:[
    ["Oh wow. This couch has a little me-shaped dent already.","Nossa. Esse sofá já tem um buraquinho do meu tamanho.","Anda. Este sofá ya tiene un huequito de mi tamaño.","Caspita. Questo divano ha già un incavo a forma di me."],
    ["The couch squeaked. That's between me and the couch.","O sofá rangeu. Isso fica entre mim e o sofá.","El sofá crujió. Eso queda entre el sofá y yo.","Il divano ha scricchiolato. Resta tra me e lui."],
    ["I think my shoulders finally got the memo.","Acho que meus ombros finalmente entenderam que é pra relaxar.","Creo que por fin les llegó el aviso a mis hombros.","Credo che finalmente le mie spalle abbiano capito."],
  ],
  home_water:[
    ["Hey, leaf. Blink twice if they forget to water you.","Oi, folhinha. Pisca duas vezes se esquecem de te regar.","Hola, hojita. Parpadea dos veces si se olvidan de regarte.","Ehi, fogliolina. Batti due volte le palpebre se si scordano di annaffiarti."],
    ["You and I are keeping this one alive. Secret pact.","Eu e você vamos manter essa viva. Pacto secreto.","Tú y yo vamos a mantener viva a esta. Pacto secreto.","Io e te la teniamo in vita. Patto segreto."],
  ],
  home_wipe:[
    ["I didn't see that ring from your cup. Neither did you.","Não vi essa marca do seu copo. Você também não.","Yo no vi el cerco de tu vaso. Tú tampoco.","Non ho visto l’alone del tuo bicchiere. Neanche tu."],
    ["I bet this was hiding a whole second table.","Aposto que tinha uma segunda mesa escondida aqui.","Seguro que aquí debajo había otra mesa entera.","Scommetto che qui sotto c’era un secondo tavolo intero."],
  ],
  home_request_relax:[
    ["Okay. You, me, and a world-class amount of nothing.","Tá. Eu, você e uma dose monumental de coisa nenhuma.","Vale. Tú, yo y una cantidad monumental de nada.","Va bene. Io, te e una quantità monumentale di niente."],
    ["A bit of quiet with you sounds nice.","Um pouquinho de sossego com você parece bom.","Un ratito tranquilo contigo suena bien.","Un po’ di pace con te non mi dispiace."],
    ["But if the couch eats my keys, I'm making you negotiate.","Mas, se o sofá engolir minhas chaves, é você que negocia.","Pero si el sofá se traga mis llaves, tú negocias.","Ma se il divano si mangia le chiavi, tratti tu."],
  ],
  home_request_watch:[
    ["Pick something with a scandal. No, bigger than that.","Escolhe algo com escândalo. Não, um maior.","Pon algo con escándalo. No, uno más grande.","Metti qualcosa con uno scandalo. No, uno più grosso."],
    ["I'll try the good chair. You work the remote.","Vou experimentar a cadeira boa. Você cuida do controle.","Yo pruebo la silla buena. Tú encárgate del control.","Io provo la sedia buona. Tu pensa al telecomando."],
    ["Local news first. I like playing 'did we pass that today?'","Notícia local primeiro. Adoro brincar de ‘a gente passou ali hoje?’","Noticias locales primero. Me gusta jugar a «¿pasamos por ahí hoy?».","Prima le notizie locali. Mi piace giocare a «oggi siamo passati lì?»."],
  ],
  home_request_cook:[
    ["I'll improvise. If I name it first, you can't say it's wrong.","Vou improvisar. Se eu batizar primeiro, você não pode dizer que tá errado.","Voy a improvisar. Si le pongo nombre primero, no puedes decir que salió mal.","Improvviso. Se gli do prima un nome, non puoi dire che è sbagliato."],
    ["Sure. Just promise not to supervise from six centimeters away.","Claro. Só promete não fiscalizar a seis centímetros de distância.","Claro. Solo promete no supervisar a seis centímetros de distancia.","Certo. Prometti solo di non sorvegliarmi da sei centimetri."],
    ["Fine, but our alibi is that the pan started it.","Tá, mas nosso álibi é que a frigideira começou.","Vale, pero nuestra coartada es que empezó la sartén.","Ok, ma il nostro alibi è che ha cominciato la padella."],
  ],
  home_request_prep:[
    ["I can throw a snack together with what’s on the counter.","Dá pra improvisar um lanche com o que tem na bancada.","Puedo improvisar algo de picar con lo que hay en la encimera.","Posso improvvisare uno spuntino con quello che c'è sul piano."],
    ["I’m making it look fancy. That's at least half of cooking.","Vou caprichar na aparência. Isso já é metade de cozinhar.","Lo voy a dejar bonito. Eso ya es la mitad de cocinar.","Lo faccio sembrare elegante. È almeno metà del lavoro."],
  ],
  home_request_look:[
    ["Show me the thing you're weirdly proud of.","Me mostra a coisa da qual você tem um orgulho meio estranho.","Enséñame de qué cosa tienes un orgullo un poco raro.","Fammi vedere la cosa di cui vai stranamente fiera."],
    ["Okay, I want to know what's in this corner.","Tá, quero ver o que tem nesse cantinho.","Vale, quiero ver qué hay en este rinconcito.","Va bene, voglio vedere che cosa c’è in quest’angolino."],
    ["I'll behave like a respectful museum visitor. For a minute.","Vou me comportar como numa visita a um museu. Por um minuto.","Me portaré como en un museo. Durante un minuto.","Mi comporterò come al museo. Per un minuto."],
  ],
  home_request_tidy:[
    ["Only the little stuff. I'm a guest, not a whole cleaning crew.","Só as coisinhas. Sou visita, não equipe de limpeza.","Solo lo pequeño. Soy una invitada, no un equipo de limpieza.","Solo le cose piccole. Sono un’ospite, non un’impresa di pulizie."],
    ["All right, but you get one of these spots, too.","Tá bom, mas você pega um desses cantinhos também.","Vale, pero tú te encargas de uno de estos rincones también.","D’accordo, ma uno di questi angoli tocca anche a te."],
    ["Okay. Let's make it look like nothing ever happened here.","Tá. Vamos deixar com cara de que nunca aconteceu nada aqui.","Vale. Dejemos esto como si aquí nunca hubiera pasado nada.","Ok. Facciamo sembrare che qui non sia mai successo niente."],
  ],
  home_request_cancel:[
    ["Let's leave that one for later. No rush.","Deixa isso pra depois. Sem pressa.","Dejemos eso para luego. Sin prisa.","Lasciamolo per dopo. Senza fretta."],
    ["I'll wait till there's a bit more room.","Vou esperar abrir mais um espacinho.","Esperaré a que haya un poco más de espacio.","Aspetto che ci sia un po’ più di spazio."],
  ],
  home_exit_wait:[
    ["I’ll head out when there’s room by the door.","Vou sair assim que der pra passar pela porta.","Me voy cuando haya sitio junto a la puerta.","Esco quando c’è spazio vicino alla porta."],
    ["No rush. I’m just waiting for a little space to pass.","Sem pressa. Só tô esperando um espacinho pra passar.","Sin prisa. Solo espero un poco de espacio para pasar.","Nessuna fretta. Aspetto solo un po’ di spazio per passare."],
  ],
  home_goodbye:[
    ["I should go. I had a really good time doing practically nothing.","Tenho que ir. Foi muito bom não fazer quase nada.","Me tengo que ir. Me la pasé genial sin hacer casi nada.","Devo andare. Mi sono divertita un sacco a non fare quasi niente."],
    ["I'll take the long way home. See you soon?","Vou pelo caminho mais longo. Até logo?","Voy a volver por el camino largo. ¿Nos vemos pronto?","Torno per la strada più lunga. Ci vediamo presto?"],
    ["I'm off. Don't let the couch have my spot.","Tô indo. Não deixa o sofá tomar meu lugar.","Ya me voy. Que el sofá no se quede con mi sitio.","Vado. Non lasciare che il divano si prenda il mio posto."],
  ],
});
export const HOME_PERSONA_DIALOGUE = Object.freeze({
  foodie:{home_request_cook:[["Deal. I was already planning two options in my head.","Fechado. Eu já tava pensando em duas opções.","Trato. Ya se me habían ocurrido dos opciones.","Affare fatto. Avevo già in mente due idee."]],home_cook:[["I can make dinner on one burner. Watch and learn.","Faço jantar com uma boca só. Olha e aprende.","Puedo hacer la cena con un quemador. Mira y aprende.","Faccio la cena con un solo fornello. Guarda e impara."]]},
  carnival:{home_fridge:[["Ten seconds in here and I'm already raiding the fridge. Personal best.","Dez segundos aqui e já tô atacando a geladeira. Recorde pessoal.","Diez segundos aquí y ya estoy saqueando la nevera. Récord personal.","Dieci secondi qui e sto già saccheggiando il frigo. Record personale."]]},
  crateDigger:{home_watch:[["We could put an old music video on instead. I know a good one.","Podíamos botar um clipe antigo. Conheço um bom.","Podríamos poner un videoclip viejo. Conozco uno bueno.","Potremmo mettere un vecchio videoclip. Ne conosco uno bello."]]},
  quiet:{home_request_relax:[["I don't need a big night. This is good.","Não preciso de uma noite daquelas. Assim tá bom.","No necesito una noche de locura. Esto está bien.","Non mi serve una serata folle. Mi piace così."]],home_read:[["This is nice. There should be more plans that come with a book.","Isso é bom. Devia ter mais programas que vêm com um livro.","Esto está bien. Debería haber más planes que incluyan un libro.","Che bello. Dovrebbero esserci più programmi con un libro."]]},
  daydreamer:{home_request_look:[["Let's pick the best spot to spend a rainy afternoon.","Vamos achar o melhor canto pra passar uma tarde de chuva.","Busquemos el mejor rincón para una tarde de lluvia.","Cerchiamo l’angolo migliore per un pomeriggio di pioggia."]],home_arrive:[["I saw the lights on from the street. Made me smile.","Vi as luzes acesas da rua. Fiquei sorrindo.","Vi las luces encendidas desde la calle. Me sacaron una sonrisa.","Ho visto le luci accese dalla strada. Mi è venuto da sorridere."]]},
  competitor:{home_laundry:[["I bet I can fold that faster than you can unfold it.","Aposto que dobro isso mais rápido do que você desdobra.","Apuesto a que puedo doblar eso más rápido de lo que tú lo desdoblas.","Scommetto che lo piego più in fretta di quanto tu riesca a spiegarlo."]]},
});
