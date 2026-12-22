// Stable event + speaker + index IDs. Append alternatives rather than renumbering.
const kandy = {
  invite: [
    ["Nice ride. Got room for one more?","Carrão. Tem lugar pra mais uma?","Bonito auto. ¿Hay sitio para una más?","Bella macchina. C'è posto per un'altra?"],
    ["You driving anywhere without a flashing light?","Tá indo pra algum lugar sem luz piscando?","¿Vas a algún sitio sin luces intermitentes?","Stai andando da qualche parte senza luci lampeggianti?"],
    ["A quiet ride sounds fantastic right now.","Uma volta tranquila cairia muito bem agora.","Una vuelta tranquila me vendría de maravilla.","Un giro tranquillo sarebbe fantastico adesso."],
    ["Is that seat taken or just full of receipts?","Esse banco tá ocupado ou só cheio de recibos?","¿Ese asiento está ocupado o lleno de recibos?","Quel sedile è occupato o solo pieno di scontrini?"],
    ["I'd rather hear a radio than another car horn.","Prefiro ouvir um rádio a mais uma buzina.","Prefiero oír la radio que otra bocina.","Preferisco sentire la radio che un altro clacson."],
    ["Tell me you know a nicer road than this one.","Me diz que você conhece uma rua melhor que essa.","Dime que conoces una calle mejor que esta.","Dimmi che conosci una strada più bella di questa."],
  ],
  board: [
    ["Hold still a second. I'm getting in.","Para um segundinho. Tô entrando.","No te muevas un segundo. Ya subo.","Fermo un secondo. Sto salendo."],
    ["Easy on the brakes. These heels are a liability.","Pé leve no freio. Esses saltos são um perigo.","Con cuidado al frenar. Estos tacones son un peligro.","Piano con i freni. Questi tacchi sono un pericolo."],
    ["I'll keep my bag on my lap.","Vou deixar a bolsa no colo.","Llevaré el bolso en el regazo.","Terrò la borsa sulle ginocchia."],
    ["One second. Let me get the door.","Um segundinho. Deixa eu abrir a porta.","Un segundo. Déjame abrir la puerta.","Un secondo. Fammi aprire la portiera."],
    ["Wait till I'm seated before you impress me.","Espera eu sentar antes de tentar me impressionar.","Espera a que me siente antes de impresionarme.","Aspetta che mi sieda prima di impressionarmi."],
    ["Okay. No demolition derbies, please.","Beleza. Sem corrida de bate-bate, por favor.","Vale. Nada de carreras de demolición, por favor.","Ok. Niente derby di demolizione, per favore."],
  ],
  riding: [
    ["Now this is better than the sidewalk.","Isso aqui é melhor que a calçada.","Esto se está mejor que en la acera.","Ecco, così è meglio del marciapiede."],
    ["You can keep the radio low.","Pode deixar o rádio baixinho.","Puedes dejar la radio bajita.","Puoi tenere la radio bassa."],
    ["Take the waterfront if we have time.","Vai pela orla, se der tempo.","Ve por la costa si tenemos tiempo.","Passa dal lungomare, se abbiamo tempo."],
    ["This seat's nicer than it looked.","Esse banco é melhor do que parecia.","Este asiento es más cómodo de lo que parecía.","Questo sedile è più comodo di quanto sembrasse."],
    ["We don't have to be anywhere in a hurry.","A gente não precisa chegar correndo em lugar nenhum.","No tenemos prisa por llegar a ningún lado.","Non dobbiamo arrivare da nessuna parte in fretta."],
    ["I forgot what it felt like to sit down.","Eu já tinha esquecido como era sentar um pouco.","Ya se me había olvidado lo que era sentarse un rato.","Avevo dimenticato com'era sedersi un po'."],
  ],
  smooth: [
    ["Look at you. Not a single curb.","Olha só. Não subiu em nenhuma calçada.","Mira nada más. No te subiste ni a una acera.","Guardati. Neanche un marciapiede."],
    ["That's a nice change from the last cab I took.","Bem diferente do último táxi que eu peguei.","Qué diferencia con el último taxi que tomé.","Che differenza rispetto all'ultimo taxi che ho preso."],
    ["See? Turns don't have to be a surprise.","Viu? Curva não precisa ser surpresa.","¿Ves? Las curvas no tienen por qué ser una sorpresa.","Visto? Le curve non devono essere una sorpresa."],
    ["Keep driving like that. I can actually relax.","Continua assim. Até consigo relaxar.","Sigue así. Hasta puedo relajarme.","Continua a guidare così. Posso davvero rilassarmi."],
    ["I love this stretch when the lights come on.","Adoro esse trecho quando as luzes acendem.","Me encanta este tramo cuando se encienden las luces.","Adoro questo tratto quando si accendono le luci."],
    ["Didn't even have to grab the door handle.","Nem precisei agarrar a maçaneta.","Ni siquiera tuve que agarrarme a la manija.","Non ho nemmeno dovuto aggrapparmi alla maniglia."],
  ],
  bump: [
    ["The curb isn't a shortcut.","A calçada não é atalho.","La acera no es un atajo.","Il marciapiede non è una scorciatoia."],
    ["My earrings just changed sides.","Meus brincos acabaram de trocar de lado.","Mis aretes acaban de cambiar de lado.","I miei orecchini hanno appena cambiato lato."],
    ["I hope that noise came from the car.","Espero que esse barulho tenha sido do carro.","Espero que ese ruido haya sido del auto.","Spero che quel rumore venisse dalla macchina."],
    ["You know the brake is the other pedal?","Você sabe que o freio é o outro pedal, né?","¿Sabes que el freno es el otro pedal?","Lo sai che il freno è l'altro pedale, vero?"],
    ["Slow down. I'd like to finish the ride in one piece.","Vai mais devagar. Quero terminar a volta inteira.","Baja la velocidad. Quiero terminar el paseo de una pieza.","Rallenta. Vorrei finire il giro tutta intera."],
    ["I was about to compliment your driving.","Eu tava quase elogiando sua direção.","Estaba a punto de elogiar tu forma de manejar.","Stavo per farti un complimento per come guidi."],
  ],
  drop_request: [
    ["Whenever it's safe, you can let me out near here.","Quando der pra parar com segurança, pode me deixar por aqui.","Cuando puedas parar sin peligro, déjame por aquí.","Quando puoi fermarti in sicurezza, puoi lasciarmi qui vicino."],
    ["I should get back soon. A clear curb will do.","Tenho que voltar logo. Uma calçada livre serve.","Debería volver pronto. Una acera despejada sirve.","Dovrei tornare presto. Un marciapiede libero andrà bene."],
    ["Can you find a quiet spot to pull over?","Você consegue achar um canto tranquilo pra parar?","¿Puedes buscar un lugar tranquilo donde parar?","Riesci a trovare un posto tranquillo per accostare?"],
    ["Somewhere well lit would be perfect.","Um lugar bem iluminado seria perfeito.","Un sitio bien iluminado sería perfecto.","Un posto ben illuminato sarebbe perfetto."],
    ["Let me out somewhere I can actually open the door.","Me deixa num lugar onde eu consiga abrir a porta.","Déjame donde pueda abrir la puerta de verdad.","Lasciami dove riesco davvero ad aprire la portiera."],
    ["I'm nearly there. No need to stop in the road.","Já tô quase lá. Não precisa parar no meio da rua.","Ya casi llegué. No hace falta parar en plena calle.","Ci sono quasi. Non serve fermarsi in mezzo alla strada."],
  ],
  goodbye: [
    ["Thanks for the ride. See you around.","Valeu pela carona. A gente se vê.","Gracias por traerme. Nos vemos.","Grazie per il passaggio. Ci vediamo in giro."],
    ["Thanks for a night that didn't end in a police chase.","Valeu por uma noite sem perseguição policial.","Gracias por una noche sin persecución policial.","Grazie per una serata che non è finita con un inseguimento della polizia."],
    ["You got me here in one piece. Full marks.","Cheguei inteira. Nota dez.","Llegué de una pieza. Sobresaliente.","Mi hai portata qui tutta intera. Voto pieno."],
    ["I could get used to this kind of company.","Eu podia me acostumar com essa companhia.","Podría acostumbrarme a esta compañía.","Potrei abituarmi a questo tipo di compagnia."],
    ["I'll see you another night, okay?","Te vejo outra noite, tá?","Nos vemos otra noche, ¿sí?","Ci vediamo un'altra sera, ok?"],
    ["Drive safe after I get out, too.","Continua dirigindo com cuidado depois que eu sair.","Sigue manejando con cuidado cuando me baje.","Guida piano anche dopo che scendo, eh."],
  ],
  warm: [
    ["You actually listen. That's rare around here.","Você escuta de verdade. Isso é raro por aqui.","De verdad sabes escuchar. Eso es raro por aquí.","Tu ascolti davvero. È raro da queste parti."],
    ["I needed a normal conversation. Thanks.","Tava precisando de uma conversa normal. Valeu.","Necesitaba una conversación normal. Gracias.","Avevo bisogno di una conversazione normale. Grazie."],
    ["Now that's a question I don't hear every night.","Essa é uma pergunta que não ouço toda noite.","Esa sí es una pregunta que no oigo todas las noches.","Questa è una domanda che non sento ogni sera."],
    ["You remembered that? That's sweet.","Você lembrou? Que carinho.","¿Te acordaste? Qué detalle.","Te lo sei ricordato? Che dolce."],
    ["I've talked about that with maybe two people.","Acho que só falei disso com umas duas pessoas.","Creo que solo he hablado de eso con dos personas.","Ne avrò parlato con forse due persone."],
    ["Stay a minute. I'm enjoying this.","Fica mais um pouquinho. Tô gostando.","Quédate un minuto. Me está gustando.","Resta un minuto. Mi sto divertendo."],
  ],
};
const peaches = {
  invite: [
    ["Tell me that radio works.","Me diz que esse rádio funciona.","Dime que esa radio funciona.","Dimmi che quella radio funziona."],
    ["I'm bored. Pick a direction.","Tô entediada. Escolhe um rumo.","Estoy aburrida. Elige un rumbo.","Mi annoio. Scegli una direzione."],
    ["You've got wheels and I've got excellent suggestions.","Você tem carro e eu tenho ideias excelentes.","Tú tienes auto y yo tengo ideas excelentes.","Tu hai le ruote e io ho suggerimenti eccellenti."],
    ["I like the paint. Is the passenger seat as good?","Gostei da pintura. O banco do carona é tão bom quanto?","Me gusta el color. ¿El asiento del copiloto es igual de bueno?","Mi piace il colore. Il sedile del passeggero è altrettanto bello?"],
    ["If you're going past the beach, take me with you.","Se for passar pela praia, me leva junto.","Si vas a pasar por la playa, llévame contigo.","Se passi dalla spiaggia, portami con te."],
    ["Are we taking a lap or starting a parade?","A gente vai dar uma volta ou começar um desfile?","¿Damos una vuelta o armamos un desfile?","Facciamo un giro o iniziamo una parata?"],
  ],
  board: [
    ["Shotgun. And I pick the radio.","Vou na frente. E eu escolho a rádio.","Voy de copiloto. Y yo elijo la emisora.","Davanti io. E scelgo io la radio."],
    ["I'm in, but no sad songs.","Tô dentro, mas nada de música triste.","Me apunto, pero nada de canciones tristes.","Ci sto, ma niente canzoni tristi."],
    ["Scoot that stuff off the seat for me.","Tira essas coisas do banco pra mim.","Quita esas cosas del asiento, ¿sí?","Togli quella roba dal sedile per me."],
    ["Give me a second. This skirt wasn't made for climbing.","Me dá um segundo. Essa saia não foi feita pra escalar.","Dame un segundo. Esta falda no está hecha para trepar.","Dammi un secondo. Questa gonna non è fatta per arrampicarsi."],
    ["Door's on this side, right?","A porta é desse lado, né?","La puerta está de este lado, ¿no?","La portiera è da questo lato, vero?"],
    ["All right. Surprise me with a good route.","Tá certo. Me surpreende com um caminho legal.","Muy bien. Sorpréndeme con una buena ruta.","Va bene. Sorprendimi con un bel percorso."],
  ],
  riding: [
    ["Better. Now turn it up a little.","Melhorou. Agora aumenta um pouquinho.","Mejor. Ahora sube un poquito el volumen.","Meglio. Ora alza un po' il volume."],
    ["If we find a good view, we're stopping.","Se aparecer uma vista boa, a gente para.","Si vemos un buen paisaje, paramos.","Se troviamo una bella vista, ci fermiamo."],
    ["That's a lot of dashboard for one car.","É painel demais pra um carro só.","Vaya tablero para un solo auto.","È un cruscotto enorme per una sola macchina."],
    ["I can see the whole block from here.","Dá pra ver o quarteirão inteiro daqui.","Desde aquí se ve toda la cuadra.","Da qui vedo tutto l'isolato."],
    ["I told you a drive was a good idea.","Eu disse que dar uma volta era uma boa ideia.","Te dije que dar una vuelta era buena idea.","Te l'avevo detto che un giro era una buona idea."],
    ["Let's see where this road goes.","Vamos ver onde essa rua acaba.","Veamos adónde lleva esta calle.","Vediamo dove porta questa strada."],
  ],
  smooth: [
    ["You're making this look easy.","Você até faz parecer fácil.","Haces que parezca fácil.","Lo fai sembrare facile."],
    ["Good corner. Do that one again someday.","Boa curva. Faz essa de novo um dia.","Buena curva. Repítela algún día.","Bella curva. Rifalla qualche volta."],
    ["Okay, the scenic route was worth it.","Tá, valeu a pena ir pelo caminho bonito.","Bueno, valió la pena ir por el camino bonito.","Ok, la strada panoramica ne è valsa la pena."],
    ["Nobody passed us on foot. That's progress.","Ninguém passou a gente a pé. Já é alguma coisa.","Nadie nos adelantó a pie. Eso es progreso.","Nessuno ci ha superati a piedi. È già un progresso."],
    ["This is almost like being in a music video.","Isso tá quase parecendo um clipe.","Esto parece casi un videoclip.","Sembra quasi di essere in un video musicale."],
    ["Take the next turn slow. I want to see the lights.","Vai devagar na próxima curva. Quero ver as luzes.","Toma la próxima curva despacio. Quiero ver las luces.","Fai la prossima curva piano. Voglio vedere le luci."],
  ],
  bump: [
    ["I said shotgun, not crash test dummy!","Eu disse que ia de carona, não que era boneca de teste!","¡Dije que iba de copiloto, no que era un maniquí de pruebas!","Ho detto davanti, non manichino per crash test!"],
    ["Was that a shortcut through somebody's bumper?","Foi um atalho pelo para-choque de alguém?","¿Ese atajo pasaba por el parachoques de alguien?","Era una scorciatoia attraverso il paraurti di qualcuno?"],
    ["Hold up. My lipstick just landed in my purse.","Pera. Meu batom acabou de cair na bolsa.","Espera. Mi pintalabios acaba de caer en el bolso.","Aspetta. Il mio rossetto è appena finito nella borsa."],
    ["Did the street hit us first?","A rua bateu na gente primeiro?","¿La calle nos pegó primero?","Ci ha colpiti prima la strada?"],
    ["You're not supposed to remix the suspension.","Não era pra remixar a suspensão.","No hacía falta remezclar la suspensión.","Non dovevi remixare le sospensioni."],
    ["A little less action movie, please.","Um pouco menos de filme de ação, por favor.","Un poco menos de película de acción, por favor.","Un po' meno film d'azione, per favore."],
  ],
  drop_request: [
    ["Leave me near the lights, not in the middle of traffic.","Me deixa perto das luzes, não no meio do trânsito.","Déjame cerca de las luces, no en medio del tráfico.","Lasciami vicino alle luci, non in mezzo al traffico."],
    ["My feet are ready for the ground again.","Meus pés já tão prontos pra pisar no chão de novo.","Mis pies ya quieren volver a pisar tierra.","I miei piedi sono pronti a toccare di nuovo terra."],
    ["Find me a curb that doesn't come with a horn solo.","Acha uma calçada sem solo de buzina, por favor.","Busca una acera que no venga con solo de bocina.","Trovami un marciapiede senza assolo di clacson."],
    ["Pull over somewhere we won't be the evening news.","Para num lugar onde a gente não vire notícia.","Para donde no salgamos en las noticias.","Accosta da qualche parte dove non finiremo al telegiornale."],
    ["I think this is my stop. Park when you can.","Acho que é aqui. Para quando der.","Creo que aquí me bajo. Estaciona cuando puedas.","Credo che questa sia la mia fermata. Parcheggia quando puoi."],
    ["Anywhere safe around here works for me.","Qualquer lugar seguro por aqui serve.","Cualquier lugar seguro por aquí me sirve.","Qualsiasi posto sicuro qui vicino va bene per me."],
  ],
  goodbye: [
    ["See you around. Keep that station on.","A gente se vê. Deixa nessa rádio.","Nos vemos. Deja puesta esa emisora.","Ci vediamo in giro. Lascia quella stazione."],
    ["Same time next time? No promises about my dance moves.","Mesmo horário da próxima vez? Não prometo nada sobre meus passos de dança.","¿A la misma hora la próxima vez? No prometo nada sobre mis pasos de baile.","Stessa ora la prossima volta? Nessuna promessa sulle mie mosse di ballo."],
    ["That was more fun than waiting on the corner.","Foi mais divertido que ficar esperando na esquina.","Fue más divertido que esperar en la esquina.","È stato più divertente che aspettare all'angolo."],
    ["Next time I want the route with the good lights.","Da próxima vez quero o caminho com as luzes bonitas.","La próxima vez quiero la ruta con las luces bonitas.","La prossima volta voglio il percorso con le belle luci."],
    ["Okay, you've been promoted to decent company.","Tá, você foi promovido a boa companhia.","Bueno, te ascendí a buena compañía.","Ok, sei stato promosso a compagnia decente."],
    ["Thanks for the lift. Don't let the radio miss me.","Valeu pela carona. Não deixa o rádio sentir saudade.","Gracias por traerme. Que la radio no me eche de menos.","Grazie per il passaggio. Non lasciare che la radio senta la mia mancanza."],
  ],
  warm: [
    ["Okay, you got me. That was funny.","Tá bom, me pegou. Essa foi boa.","Bueno, me hiciste reír. Esa estuvo buena.","Ok, mi hai beccata. Questa era divertente."],
    ["You make very questionable stories sound believable.","Você faz umas histórias bem duvidosas parecerem verdade.","Haces que historias muy dudosas suenen creíbles.","Fai sembrare credibili storie molto dubbie."],
    ["Tell that one again when we have an audience.","Conta essa de novo quando tiver plateia.","Cuenta esa otra vez cuando tengamos público.","Raccontala di nuovo quando avremo un pubblico."],
    ["Wait, the best part was the look on your face.","Pera, a melhor parte foi a sua cara.","Espera, lo mejor fue tu cara.","Aspetta, la parte migliore era la tua faccia."],
    ["A good story and a good ride? Getting spoiled here.","História boa e carona boa? Tô ficando mal-acostumada.","¿Buena historia y buen paseo? Me estás malacostumbrando.","Una bella storia e un bel giro? Mi stai viziando."],
    ["That's the first time I've laughed like that all night.","Foi a primeira vez que ri assim hoje à noite.","Es la primera vez que me río así en toda la noche.","È la prima volta che rido così tutta la sera."],
  ],
};

const shared = {
  party_chat: [
    ["I'm with you. What's the plan?","Tô com você. Qual é o plano?","Estoy contigo. ¿Cuál es el plan?","Sono con te. Qual è il piano?"],
    ["Where are we going next?","Pra onde a gente vai agora?","¿Adónde vamos ahora?","Dove andiamo adesso?"],
    ["I don't mind hanging out a little longer.","Eu topo ficar mais um pouco.","No me importa quedarme un rato más.","Mi va di restare ancora un po'."],
  ],
  party_follow: [
    ["Lead the way.","Vai na frente.","Tú guía.","Fai strada."],
    ["Okay, I'm coming.","Tá bom, tô indo.","Vale, ya voy.","Va bene, arrivo."],
  ],
  party_wait: [
    ["I'll wait here.","Vou esperar aqui.","Te espero aquí.","Ti aspetto qui."],
    ["Sure. Come back for me when you're ready.","Claro. Volta quando tiver tudo pronto.","Claro. Vuelve cuando estés listo.","Certo. Torna quando sei pronto."],
  ],
  party_activity: [
    ["Sounds good. Let's go together.","Boa. Vamos juntos.","Suena bien. Vamos juntos.","Mi va. Andiamo insieme."],
    ["I'm in. You pick the tune on the way.","Eu topo. Você escolhe a música no caminho.","Me apunto. Tú eliges la música de camino.","Ci sto. Scegli tu la musica per il viaggio."],
  ],
  decline: [
    ["Not tonight, hon. Maybe another time.","Hoje não, amor. Quem sabe outro dia.","Hoy no, cariño. Quizá otro día.","Stasera no, tesoro. Magari un'altra volta."],
    ["Let's leave it for later, okay?","Vamos deixar pra depois, tá?","Dejémoslo para más tarde, ¿sí?","Lasciamo stare per dopo, ok?"],
    ["Not right now. Don't wait up.","Agora não. Não precisa me esperar.","Ahora no. No me esperes.","Non ora. Non stare ad aspettarmi."],
  ],
  unsafe: [
    ["Find a clear spot first. I can wait.","Acha um lugar livre primeiro. Posso esperar.","Busca un sitio despejado primero. Puedo esperar.","Trova prima un posto libero. Posso aspettare."],
    ["Not here. Give the traffic some room.","Aqui não. Dá um espaço pro trânsito.","Aquí no. Deja espacio para el tráfico.","Non qui. Lascia un po' di spazio al traffico."],
    ["I'm not opening the door into that.","Não vou abrir a porta em cima disso.","No voy a abrir la puerta contra eso.","Non apro la portiera contro quella roba."],
  ],
  meetup: [
    ["I'll meet you inside. Don't let them give away our table.","Te encontro lá dentro. Não deixa darem nossa mesa.","Te veo dentro. Que no le den nuestra mesa a nadie.","Ci vediamo dentro. Non lasciare che diano via il nostro tavolo."],
    ["See you at the counter in a minute.","Te vejo no balcão daqui a pouco.","Nos vemos en la barra en un minuto.","Ci vediamo al bancone tra un minuto."],
    ["Park somewhere sensible. I'll head in.","Estaciona num lugar decente. Vou entrando.","Estaciona en un sitio razonable. Voy entrando.","Parcheggia da qualche parte sensata. Io entro."],
  ],
  diner: [
    ["Finally, somebody who takes me somewhere with chairs.","Finalmente alguém que me leva a um lugar com cadeiras.","Por fin alguien que me lleva a un sitio con sillas.","Finalmente qualcuno che mi porta in un posto con le sedie."],
    ["You order. I'll watch for a free table.","Você pede. Eu fico de olho numa mesa livre.","Tú pide. Yo busco una mesa libre.","Ordina tu. Io cerco un tavolo libero."],
    ["This place smells like somebody knows what they're doing.","O cheiro daqui é de quem sabe cozinhar.","Aquí huele a que alguien sabe cocinar.","Questo posto profuma di chi sa cucinare."],
  ],
  bar: [
    ["This place sounds better when we're not standing outside.","A música aqui é melhor sem ficar do lado de fora.","La música suena mejor aquí dentro.","La musica qui dentro è meglio che stare fuori."],
    ["Get us something cold. I'll be over here.","Pede algo gelado pra gente. Vou ficar aqui.","Pide algo frío para los dos. Estaré por aquí.","Prendici qualcosa di freddo. Io sarò qui."],
    ["We picked the good side of the jukebox.","A gente escolheu o lado bom da jukebox.","Elegimos el lado bueno de la rocola.","Abbiamo scelto il lato buono del jukebox."],
  ],
  ordered: [
    ["Look at us, almost respectable.","Olha a gente, quase respeitável.","Míranos, casi respetables.","Guardaci, quasi rispettabili."],
    ["Good choice. Come over when you're ready.","Boa escolha. Vem pra cá quando quiser.","Buena elección. Ven cuando quieras.","Buona scelta. Vieni qui quando sei pronto."],
    ["They got the order? Come tell me how your day went.","Anotaram o pedido? Vem me contar como foi seu dia.","¿Ya tomaron el pedido? Ven a contarme cómo te fue el día.","Hanno preso l'ordine? Vieni a raccontarmi com'è andata la tua giornata."],
  ],
  neutral: [
    ["Fair enough. Tell me something else.","Justo. Me conta outra coisa.","Está bien. Cuéntame otra cosa.","Va bene. Raccontami qualcos'altro."],
    ["I can see that. Let's enjoy the table for a bit.","Entendo. Vamos curtir a mesa mais um pouco.","Ya veo. Disfrutemos de la mesa un rato.","Capisco. Godiamoci il tavolo per un po'."],
    ["Well, that's not what I expected to hear.","Bom, não era isso que eu esperava ouvir.","Bueno, no esperaba oír eso.","Beh, non è quello che mi aspettavo di sentire."],
  ],
  awkward: [
    ["Wow. Let's pretend you didn't say that.","Nossa. Vamos fingir que você não disse isso.","Vaya. Hagamos como si no hubieras dicho eso.","Wow. Facciamo finta che tu non l'abbia detto."],
    ["We can blame that one on the music.","A gente pode botar a culpa na música.","Podemos echarle la culpa a la música.","Possiamo dare la colpa alla musica."],
    ["Easy. I came out to have a good time.","Calma. Eu saí pra me divertir.","Con calma. Salí a pasarlo bien.","Piano. Sono uscita per divertirmi."],
  ],
  meal: [
    ["Hot food, no sirens. We're moving up in the world.","Comida quente, sem sirenes. A gente tá subindo na vida.","Comida caliente, sin sirenas. Estamos progresando.","Cibo caldo, niente sirene. Stiamo migliorando, eh."],
    ["Take a minute. It's nice to sit somewhere without a seatbelt.","Aproveita. É bom sentar num lugar sem cinto de segurança.","Tómate un minuto. Da gusto sentarse sin cinturón de seguridad.","Prenditi un minuto. È bello sedersi senza cintura di sicurezza."],
    ["Okay, the counter person knows exactly what they're doing.","Tá, o pessoal do balcão sabe mesmo o que faz.","Bueno, aquí sí saben lo que hacen.","Ok, chi sta al bancone sa esattamente cosa sta facendo."],
  ],
  dance: [
    ["Come on. Two left feet are still two feet.","Anda. Dois pés esquerdos ainda são dois pés.","Vamos. Dos pies izquierdos siguen siendo dos pies.","Dai. Due piedi sinistri sono sempre due piedi."],
    ["Keep up. I'll make the first step easy.","Vem comigo. Vou facilitar o primeiro passo.","Sígueme. Te voy a poner fácil el primer paso.","Stai al passo. Ti rendo facile il primo passo."],
    ["Don't worry about looking cool. Nobody else does.","Não se preocupa em parecer descolado. Ninguém aqui parece.","No te preocupes por verte genial. Aquí nadie lo consigue.","Non preoccuparti di sembrare figo. Nessun altro ci riesce."],
  ],
  chat: [
    ["The floor's crowded. Stay here and tell me a story.","A pista tá lotada. Fica aqui e me conta uma história.","La pista está llena. Quédate y cuéntame una historia.","La pista è affollata. Resta qui e raccontami una storia."],
    ["I can hear you better over here anyway.","Aliás, aqui eu consigo te ouvir melhor.","De todos modos, aquí te oigo mejor.","Comunque qui ti sento meglio."],
    ["Let's sit this song out. The next one might be better.","Vamos pular essa música. Talvez a próxima seja melhor.","Saltémonos esta canción. A lo mejor la siguiente es mejor.","Saltiamo questa canzone. La prossima potrebbe essere migliore."],
  ],
  after_activity: [
    ["Not bad. Nobody called an ambulance.","Nada mal. Ninguém chamou a ambulância.","Nada mal. Nadie llamó a una ambulancia.","Non male. Nessuno ha chiamato un'ambulanza."],
    ["That was a good way to spend a minute.","Foi um bom jeito de passar o tempo.","Fue una buena forma de pasar el rato.","È stato un bel modo di passare il tempo."],
    ["We should do something like that again.","A gente devia fazer algo assim de novo.","Deberíamos hacer algo así otra vez.","Dovremmo rifare qualcosa del genere."],
  ],
  finish_diner: [
    ["That was actually nice. Let's do it again sometime.","Foi bem gostoso, de verdade. Vamos repetir qualquer dia.","La verdad, estuvo muy bien. Repitamos algún día.","È stato davvero bello. Rifacciamolo qualche volta."],
    ["Good food and nobody honking. I'll take it.","Comida boa e ninguém buzinando. Já tá ótimo.","Buena comida y nadie tocando la bocina. Me apunto.","Buon cibo e nessuno che suona il clacson. Mi va benissimo."],
    ["I'll remember that table next time.","Vou lembrar daquela mesa da próxima vez.","Me acordaré de esa mesa la próxima vez.","Mi ricorderò di quel tavolo la prossima volta."],
  ],
  finish_bar: [
    ["Next time I'm picking the music.","Da próxima vez eu escolho a música.","La próxima vez elijo yo la música.","La prossima volta scelgo io la musica."],
    ["We didn't embarrass ourselves. Much.","A gente não passou vergonha. Não muita.","No hicimos el ridículo. No demasiado.","Non ci siamo messi in imbarazzo. Non troppo."],
    ["I'm leaving before the playlist goes downhill.","Vou embora antes que a playlist piore.","Me voy antes de que empeore la lista de música.","Me ne vado prima che la playlist peggiori."],
  ],
  broke: [
    ["Coffee's fine. I'm not here for a five-star review.","Um café tá ótimo. Não vim fazer avaliação de cinco estrelas.","Un café está bien. No vine a poner una reseña de cinco estrellas.","Un caffè va bene. Non sono qui per una recensione a cinque stelle."],
    ["We can order something cheaper. No big deal.","A gente pode pedir algo mais barato. De boa.","Podemos pedir algo más barato. No pasa nada.","Possiamo ordinare qualcosa di più economico. Nessun problema."],
    ["Save the fancy order for another night.","Deixa o pedido chique pra outra noite.","Deja el pedido elegante para otra noche.","Conserva l'ordine elegante per un'altra sera."],
  ],
  cancel: [
    ["No worries. Catch you another time.","Sem problema. A gente se vê outra hora.","No pasa nada. Nos vemos otro día.","Nessun problema. Ci vediamo un'altra volta."],
    ["Let's call it a night.","Vamos encerrar por hoje.","Dejémoslo por hoy.","Chiudiamola qui per stasera."],
    ["I can find my way from here.","Daqui eu sei voltar.","Desde aquí sé volver.","Da qui so tornare da sola."],
  ],
  first_ride: [
    ["Hey, I remember you. Thanks for the lift last time.","Ei, lembro de você. Valeu pela carona da outra vez.","Oye, me acuerdo de ti. Gracias por llevarme la otra vez.","Ehi, mi ricordo di te. Grazie per il passaggio l'ultima volta."],
    ["Back for another lap? I remember that car.","Voltou pra dar outra volta? Eu lembro desse carro.","¿Volviste para otra vuelta? Me acuerdo de ese auto.","Tornato per un altro giro? Mi ricordo di quella macchina."],
    ["You got me home safely last time. That's worth something.","Você me deixou em segurança da outra vez. Isso vale alguma coisa.","La última vez me dejaste a salvo. Eso vale algo.","L'ultima volta mi hai portata a casa sana e salva. Conta qualcosa."],
  ],
  diner_date: [
    ["Back for the good coffee? I remember.","Voltou pelo café bom? Eu lembro.","¿Volviste por el buen café? Me acuerdo.","Tornato per il buon caffè? Mi ricordo."],
    ["I still think about that quiet table.","Ainda lembro daquela mesa tranquila.","Todavía pienso en esa mesa tranquila.","Penso ancora a quel tavolo tranquillo."],
    ["Diner again? We could get the same table.","Lanchonete de novo? Dá pra pegar a mesma mesa.","¿Al restaurante otra vez? Podemos buscar la misma mesa.","Di nuovo al diner? Potremmo prendere lo stesso tavolo."],
  ],
  bar_date: [
    ["Last time you danced like a shopping cart. Round two?","Da última vez você dançou igual a um carrinho de supermercado. Bora pra segunda rodada?","La última vez bailaste como un carrito de supermercado. ¿Vamos por la segunda ronda?","L'ultima volta ballavi come un carrello della spesa. Secondo round?"],
    ["You owe me one decent jukebox pick.","Você tá me devendo uma escolha boa na jukebox.","Me debes una buena canción en la rocola.","Mi devi una scelta decente al jukebox."],
    ["We made it through last time. Think we can top it?","A gente sobreviveu da outra vez. Será que dá pra superar?","La otra vez sobrevivimos. ¿Crees que podemos superarlo?","Ce l'abbiamo fatta l'ultima volta. Pensi che possiamo superarla?"],
  ],
};

// The named contacts keep their own personalities. Street contacts can
// shuffle all 12 localized variants of each everyday ride line.
const street = Object.fromEntries(Object.entries(kandy).map(([kind,lines])=>
  [kind,[...lines,...(peaches[kind] ?? [])]]));
const civilian = {
  invite: [
    ["Hey! Going anywhere fun?","Oi! Tá indo pra algum lugar legal?","¡Hola! ¿Vas a algún sitio divertido?","Ehi! Vai da qualche parte di bello?"],
    ["I could use a break. Want to go for a drive?","Tô precisando de uma pausa. Bora dar uma volta?","Me vendría bien una pausa. ¿Damos una vuelta?","Mi farebbe bene una pausa. Facciamo un giro?"],
    ["You've got good timing. I was just looking for something to do.","Chegou na hora certa. Eu tava procurando o que fazer.","Llegas justo a tiempo. Buscaba algo que hacer.","Arrivi al momento giusto. Cercavo qualcosa da fare."],
  ],
  board: [
    ["Sure! Let me hop in.","Claro! Deixa eu entrar.","¡Claro! Déjame subir.","Certo! Fammi salire."],
    ["Okay, let me grab the door.","Beleza, vou abrir a porta.","Vale, voy a abrir la puerta.","Ok, apro la portiera."],
  ],
  riding: [
    ["Nice. Put something good on the radio.","Boa. Coloca uma música legal.","Bien. Pon algo bueno en la radio.","Bene. Metti qualcosa di bello alla radio."],
    ["Let's take the scenic way.","Vamos pelo caminho mais bonito.","Vamos por la ruta bonita.","Prendiamo la strada panoramica."],
  ],
  goodbye: [
    ["That was fun. See you around!","Foi divertido. A gente se vê!","Me divertí. ¡Nos vemos!","È stato divertente. Ci vediamo!"],
    ["Thanks for the company!","Valeu pela companhia!","¡Gracias por la compañía!","Grazie della compagnia!"],
  ],
  decline: [
    ["Not this time, but thanks for asking.","Dessa vez não, mas valeu pelo convite.","Esta vez no, pero gracias por preguntar.","Non stavolta, ma grazie dell'invito."],
    ["Maybe another time.","Quem sabe outra hora.","Quizá en otro momento.","Magari un'altra volta."],
  ],
  cancel: [
    ["No worries. See you around.","De boa. A gente se vê.","No pasa nada. Nos vemos.","Nessun problema. Ci vediamo."],
  ],
  broke: [
    ["We can get something cheaper. I'm here for the company.","A gente pode pedir algo mais barato. Tô aqui pela companhia.","Podemos pedir algo más barato. Vine por la compañía.","Possiamo prendere qualcosa di più economico. Sono qui per la compagnia."],
  ],
  warm: [
    ["You're easy to talk to.","É fácil conversar com você.","Da gusto hablar contigo.","È facile parlare con te."],
    ["Okay, that actually made me laugh.","Tá, essa me fez rir de verdade.","Vale, eso sí me hizo reír.","Ok, questa mi ha fatto ridere davvero."],
  ],
  smooth:street.smooth,
  bump:street.bump,
};
const libraries = {"companion:kandy":kandy,"companion:peaches":peaches,street,civilian,shared};
const keyFor = (speaker,kind) => {
  if (Object.hasOwn(libraries[speaker] ?? {},kind)) return speaker;
  if (speaker?.startsWith("companion:civilian:")) return Object.hasOwn(civilian,kind) ? "civilian" : "shared";
  return speaker?.startsWith("companion:street:") && Object.hasOwn(street,kind) ? "street" : "shared";
};
export const COMPANION_LINES=Object.fromEntries(
  Object.entries(libraries).flatMap(([speaker,banks]) => Object.entries(banks)
    .flatMap(([kind,lines])=>lines.map((line,index)=>[speaker+"/"+kind+"/"+index,line]))));

const APPROACH = {
  accept: civilian.invite,
  beater: [
    ["I'll pass on that car. Want to try another?","Nesse carro eu passo. Quer tentar outro?","En ese auto paso. ¿Probamos con otro?","Con quell'auto passo. Ne proviamo un'altra?"],
    ["Not in that one, thanks.","Nesse aí não, valeu.","En ese no, gracias.","Su quella no, grazie."],
  ],
  bike: [
    ["I'd rather go in a car, thanks.","Prefiro ir de carro, valeu.","Prefiero ir en auto, gracias.","Preferisco andare in auto, grazie."],
  ],
  police: [
    ["I'm not getting in a police car.","Não vou entrar num carro de polícia.","No voy a subir a un patrullero.","Non salgo su un'auto della polizia."],
  ],
  service: [
    ["Not in a van, bus or work vehicle. Let's take a regular car.","Em van, ônibus ou veículo de trabalho, não. Vamos de carro comum.","En una furgoneta, un autobús o un vehículo de trabajo, no. Vamos en un auto normal.","Non in furgone, autobus o mezzo da lavoro. Prendiamo un'auto normale."],
  ],
  unusable: [
    ["That doesn't look safe to drive. Let's take another car.","Isso não parece seguro pra dirigir. Vamos de outro carro.","Eso no parece seguro para manejar. Vamos en otro auto.","Non sembra sicura da guidare. Prendiamo un'altra auto."],
  ],
  unsupported_car: [
    ["Got a car with a seat for me?","Tem um carro com lugar pra mim?","¿Tienes un auto con sitio para mí?","Hai un'auto con un posto per me?"],
  ],
};
const approachBanks = Object.fromEntries(Object.entries(APPROACH).map(([key,rows])=>[key,rows.map(row=>row[0])]));
export const CIVILIAN_APPROACH_COPY = Object.values(APPROACH).flat();
export function civilianApproachBank(verdict, reason) {
  return verdict === "accept" ? approachBanks.accept : approachBanks[reason] ?? approachBanks.beater;
}

export function pickCompanionLine(speaker, kind, bags, rng=Math.random) {
  const source=keyFor(speaker,kind);
  const lines=libraries[source][kind];
  if(!lines?.length) return null;
  const key=speaker+"/"+kind;
  let state=bags.get(key);
  if(!state || !state.remaining.length) {
    const next=lines.map((_,i)=>i);
    for(let i=next.length-1;i>0;i--) {
      const j=Math.floor(rng()*(i+1));
      [next[i],next[j]]=[next[j],next[i]];
    }
    if(next.length>1 && next.at(-1)===state?.last) [next[0],next[next.length-1]]=[next.at(-1),next[0]];
    state={remaining:next,last:state?.last};
    bags.set(key,state);
  }
  state.last=state.remaining.pop();
  return source+"/"+kind+"/"+state.last;
}
