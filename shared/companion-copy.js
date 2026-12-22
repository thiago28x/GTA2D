// Stable event + speaker + index IDs. Append alternatives rather than renumbering.
const kandy = {
  invite: [
    ["Nice ride. Got room for one more?","Carrão. Tem lugar pra mais uma?","Bonito auto. ¿Hay sitio para una más?"],
    ["You driving anywhere without a flashing light?","Tá indo pra algum lugar sem luz piscando?","¿Vas a algún sitio sin luces intermitentes?"],
    ["A quiet ride sounds fantastic right now.","Uma volta tranquila cairia muito bem agora.","Una vuelta tranquila me vendría de maravilla."],
    ["Is that seat taken or just full of receipts?","Esse banco tá ocupado ou só cheio de recibos?","¿Ese asiento está ocupado o lleno de recibos?"],
    ["I'd rather hear a radio than another car horn.","Prefiro ouvir um rádio a mais uma buzina.","Prefiero oír la radio que otra bocina."],
    ["Tell me you know a nicer road than this one.","Me diz que você conhece uma rua melhor que essa.","Dime que conoces una calle mejor que esta."],
  ],
  board: [
    ["Hold still a second. I'm getting in.","Para um segundinho. Tô entrando.","No te muevas un segundo. Ya subo."],
    ["Easy on the brakes. These heels are a liability.","Pé leve no freio. Esses saltos são um perigo.","Con cuidado al frenar. Estos tacones son un peligro."],
    ["I'll keep my bag on my lap.","Vou deixar a bolsa no colo.","Llevaré el bolso en el regazo."],
    ["One second. Let me get the door.","Um segundinho. Deixa eu abrir a porta.","Un segundo. Déjame abrir la puerta."],
    ["Wait till I'm seated before you impress me.","Espera eu sentar antes de tentar me impressionar.","Espera a que me siente antes de impresionarme."],
    ["Okay. No demolition derbies, please.","Beleza. Sem corrida de bate-bate, por favor.","Vale. Nada de carreras de demolición, por favor."],
  ],
  riding: [
    ["Now this is better than the sidewalk.","Isso aqui é melhor que a calçada.","Esto se está mejor que en la acera."],
    ["You can keep the radio low.","Pode deixar o rádio baixinho.","Puedes dejar la radio bajita."],
    ["Take the waterfront if we have time.","Vai pela orla, se der tempo.","Ve por la costa si tenemos tiempo."],
    ["This seat's nicer than it looked.","Esse banco é melhor do que parecia.","Este asiento es más cómodo de lo que parecía."],
    ["We don't have to be anywhere in a hurry.","A gente não precisa chegar correndo em lugar nenhum.","No tenemos prisa por llegar a ningún lado."],
    ["I forgot what it felt like to sit down.","Eu já tinha esquecido como era sentar um pouco.","Ya se me había olvidado lo que era sentarse un rato."],
  ],
  smooth: [
    ["Look at you. Not a single curb.","Olha só. Não subiu em nenhuma calçada.","Mira nada más. No te subiste ni a una acera."],
    ["That's a nice change from the last cab I took.","Bem diferente do último táxi que eu peguei.","Qué diferencia con el último taxi que tomé."],
    ["See? Turns don't have to be a surprise.","Viu? Curva não precisa ser surpresa.","¿Ves? Las curvas no tienen por qué ser una sorpresa."],
    ["Keep driving like that. I can actually relax.","Continua assim. Até consigo relaxar.","Sigue así. Hasta puedo relajarme."],
    ["I love this stretch when the lights come on.","Adoro esse trecho quando as luzes acendem.","Me encanta este tramo cuando se encienden las luces."],
    ["Didn't even have to grab the door handle.","Nem precisei agarrar a maçaneta.","Ni siquiera tuve que agarrarme a la manija."],
  ],
  bump: [
    ["The curb isn't a shortcut.","A calçada não é atalho.","La acera no es un atajo."],
    ["My earrings just changed sides.","Meus brincos acabaram de trocar de lado.","Mis aretes acaban de cambiar de lado."],
    ["I hope that noise came from the car.","Espero que esse barulho tenha sido do carro.","Espero que ese ruido haya sido del auto."],
    ["You know the brake is the other pedal?","Você sabe que o freio é o outro pedal, né?","¿Sabes que el freno es el otro pedal?"],
    ["Slow down. I'd like to finish the ride in one piece.","Vai mais devagar. Quero terminar a volta inteira.","Baja la velocidad. Quiero terminar el paseo de una pieza."],
    ["I was about to compliment your driving.","Eu tava quase elogiando sua direção.","Estaba a punto de elogiar tu forma de manejar."],
  ],
  drop_request: [
    ["Whenever it's safe, you can let me out near here.","Quando der pra parar com segurança, pode me deixar por aqui.","Cuando puedas parar sin peligro, déjame por aquí."],
    ["I should get back soon. A clear curb will do.","Tenho que voltar logo. Uma calçada livre serve.","Debería volver pronto. Una acera despejada sirve."],
    ["Can you find a quiet spot to pull over?","Você consegue achar um canto tranquilo pra parar?","¿Puedes buscar un lugar tranquilo donde parar?"],
    ["Somewhere well lit would be perfect.","Um lugar bem iluminado seria perfeito.","Un sitio bien iluminado sería perfecto."],
    ["Let me out somewhere I can actually open the door.","Me deixa num lugar onde eu consiga abrir a porta.","Déjame donde pueda abrir la puerta de verdad."],
    ["I'm nearly there. No need to stop in the road.","Já tô quase lá. Não precisa parar no meio da rua.","Ya casi llegué. No hace falta parar en plena calle."],
  ],
  goodbye: [
    ["Thanks for the ride. See you around.","Valeu pela carona. A gente se vê.","Gracias por traerme. Nos vemos."],
    ["Thanks for a night that didn't end in a police chase.","Valeu por uma noite sem perseguição policial.","Gracias por una noche sin persecución policial."],
    ["You got me here in one piece. Full marks.","Cheguei inteira. Nota dez.","Llegué de una pieza. Sobresaliente."],
    ["I could get used to this kind of company.","Eu podia me acostumar com essa companhia.","Podría acostumbrarme a esta compañía."],
    ["I'll see you another night, okay?","Te vejo outra noite, tá?","Nos vemos otra noche, ¿sí?"],
    ["Drive safe after I get out, too.","Continua dirigindo com cuidado depois que eu sair.","Sigue manejando con cuidado cuando me baje."],
  ],
  warm: [
    ["You actually listen. That's rare around here.","Você escuta de verdade. Isso é raro por aqui.","De verdad sabes escuchar. Eso es raro por aquí."],
    ["I needed a normal conversation. Thanks.","Tava precisando de uma conversa normal. Valeu.","Necesitaba una conversación normal. Gracias."],
    ["Now that's a question I don't hear every night.","Essa é uma pergunta que não ouço toda noite.","Esa sí es una pregunta que no oigo todas las noches."],
    ["You remembered that? That's sweet.","Você lembrou? Que carinho.","¿Te acordaste? Qué detalle."],
    ["I've talked about that with maybe two people.","Acho que só falei disso com umas duas pessoas.","Creo que solo he hablado de eso con dos personas."],
    ["Stay a minute. I'm enjoying this.","Fica mais um pouquinho. Tô gostando.","Quédate un minuto. Me está gustando."],
  ],
};
const peaches = {
  invite: [
    ["Tell me that radio works.","Me diz que esse rádio funciona.","Dime que esa radio funciona."],
    ["I'm bored. Pick a direction.","Tô entediada. Escolhe um rumo.","Estoy aburrida. Elige un rumbo."],
    ["You've got wheels and I've got excellent suggestions.","Você tem carro e eu tenho ideias excelentes.","Tú tienes auto y yo tengo ideas excelentes."],
    ["I like the paint. Is the passenger seat as good?","Gostei da pintura. O banco do carona é tão bom quanto?","Me gusta el color. ¿El asiento del copiloto es igual de bueno?"],
    ["If you're going past the beach, take me with you.","Se for passar pela praia, me leva junto.","Si vas a pasar por la playa, llévame contigo."],
    ["Are we taking a lap or starting a parade?","A gente vai dar uma volta ou começar um desfile?","¿Damos una vuelta o armamos un desfile?"],
  ],
  board: [
    ["Shotgun. And I pick the radio.","Vou na frente. E eu escolho a rádio.","Voy de copiloto. Y yo elijo la emisora."],
    ["I'm in, but no sad songs.","Tô dentro, mas nada de música triste.","Me apunto, pero nada de canciones tristes."],
    ["Scoot that stuff off the seat for me.","Tira essas coisas do banco pra mim.","Quita esas cosas del asiento, ¿sí?"],
    ["Give me a second. This skirt wasn't made for climbing.","Me dá um segundo. Essa saia não foi feita pra escalar.","Dame un segundo. Esta falda no está hecha para trepar."],
    ["Door's on this side, right?","A porta é desse lado, né?","La puerta está de este lado, ¿no?"],
    ["All right. Surprise me with a good route.","Tá certo. Me surpreende com um caminho legal.","Muy bien. Sorpréndeme con una buena ruta."],
  ],
  riding: [
    ["Better. Now turn it up a little.","Melhorou. Agora aumenta um pouquinho.","Mejor. Ahora sube un poquito el volumen."],
    ["If we find a good view, we're stopping.","Se aparecer uma vista boa, a gente para.","Si vemos un buen paisaje, paramos."],
    ["That's a lot of dashboard for one car.","É painel demais pra um carro só.","Vaya tablero para un solo auto."],
    ["I can see the whole block from here.","Dá pra ver o quarteirão inteiro daqui.","Desde aquí se ve toda la cuadra."],
    ["I told you a drive was a good idea.","Eu disse que dar uma volta era uma boa ideia.","Te dije que dar una vuelta era buena idea."],
    ["Let's see where this road goes.","Vamos ver onde essa rua acaba.","Veamos adónde lleva esta calle."],
  ],
  smooth: [
    ["You're making this look easy.","Você até faz parecer fácil.","Haces que parezca fácil."],
    ["Good corner. Do that one again someday.","Boa curva. Faz essa de novo um dia.","Buena curva. Repítela algún día."],
    ["Okay, the scenic route was worth it.","Tá, valeu a pena ir pelo caminho bonito.","Bueno, valió la pena ir por el camino bonito."],
    ["Nobody passed us on foot. That's progress.","Ninguém passou a gente a pé. Já é alguma coisa.","Nadie nos adelantó a pie. Eso es progreso."],
    ["This is almost like being in a music video.","Isso tá quase parecendo um clipe.","Esto parece casi un videoclip."],
    ["Take the next turn slow. I want to see the lights.","Vai devagar na próxima curva. Quero ver as luzes.","Toma la próxima curva despacio. Quiero ver las luces."],
  ],
  bump: [
    ["I said shotgun, not crash test dummy!","Eu disse que ia de carona, não que era boneca de teste!","¡Dije que iba de copiloto, no que era un maniquí de pruebas!"],
    ["Was that a shortcut through somebody's bumper?","Foi um atalho pelo para-choque de alguém?","¿Ese atajo pasaba por el parachoques de alguien?"],
    ["Hold up. My lipstick just landed in my purse.","Pera. Meu batom acabou de cair na bolsa.","Espera. Mi pintalabios acaba de caer en el bolso."],
    ["Did the street hit us first?","A rua bateu na gente primeiro?","¿La calle nos pegó primero?"],
    ["You're not supposed to remix the suspension.","Não era pra remixar a suspensão.","No hacía falta remezclar la suspensión."],
    ["A little less action movie, please.","Um pouco menos de filme de ação, por favor.","Un poco menos de película de acción, por favor."],
  ],
  drop_request: [
    ["Leave me near the lights, not in the middle of traffic.","Me deixa perto das luzes, não no meio do trânsito.","Déjame cerca de las luces, no en medio del tráfico."],
    ["My feet are ready for the ground again.","Meus pés já tão prontos pra pisar no chão de novo.","Mis pies ya quieren volver a pisar tierra."],
    ["Find me a curb that doesn't come with a horn solo.","Acha uma calçada sem solo de buzina, por favor.","Busca una acera que no venga con solo de bocina."],
    ["Pull over somewhere we won't be the evening news.","Para num lugar onde a gente não vire notícia.","Para donde no salgamos en las noticias."],
    ["I think this is my stop. Park when you can.","Acho que é aqui. Para quando der.","Creo que aquí me bajo. Estaciona cuando puedas."],
    ["Anywhere safe around here works for me.","Qualquer lugar seguro por aqui serve.","Cualquier lugar seguro por aquí me sirve."],
  ],
  goodbye: [
    ["See you around. Keep that station on.","A gente se vê. Deixa nessa rádio.","Nos vemos. Deja puesta esa emisora."],
    ["Same time next time? No promises about my dance moves.","Mesmo horário da próxima vez? Não prometo nada sobre meus passos de dança.","¿A la misma hora la próxima vez? No prometo nada sobre mis pasos de baile."],
    ["That was more fun than waiting on the corner.","Foi mais divertido que ficar esperando na esquina.","Fue más divertido que esperar en la esquina."],
    ["Next time I want the route with the good lights.","Da próxima vez quero o caminho com as luzes bonitas.","La próxima vez quiero la ruta con las luces bonitas."],
    ["Okay, you've been promoted to decent company.","Tá, você foi promovido a boa companhia.","Bueno, te ascendí a buena compañía."],
    ["Thanks for the lift. Don't let the radio miss me.","Valeu pela carona. Não deixa o rádio sentir saudade.","Gracias por traerme. Que la radio no me eche de menos."],
  ],
  warm: [
    ["Okay, you got me. That was funny.","Tá bom, me pegou. Essa foi boa.","Bueno, me hiciste reír. Esa estuvo buena."],
    ["You make very questionable stories sound believable.","Você faz umas histórias bem duvidosas parecerem verdade.","Haces que historias muy dudosas suenen creíbles."],
    ["Tell that one again when we have an audience.","Conta essa de novo quando tiver plateia.","Cuenta esa otra vez cuando tengamos público."],
    ["Wait, the best part was the look on your face.","Pera, a melhor parte foi a sua cara.","Espera, lo mejor fue tu cara."],
    ["A good story and a good ride? Getting spoiled here.","História boa e carona boa? Tô ficando mal-acostumada.","¿Buena historia y buen paseo? Me estás malacostumbrando."],
    ["That's the first time I've laughed like that all night.","Foi a primeira vez que ri assim hoje à noite.","Es la primera vez que me río así en toda la noche."],
  ],
};

const shared = {
  decline: [
    ["Not tonight, hon. Maybe another time.","Hoje não, amor. Quem sabe outro dia.","Hoy no, cariño. Quizá otro día."],
    ["Let's leave it for later, okay?","Vamos deixar pra depois, tá?","Dejémoslo para más tarde, ¿sí?"],
    ["Not right now. Don't wait up.","Agora não. Não precisa me esperar.","Ahora no. No me esperes."],
  ],
  unsafe: [
    ["Find a clear spot first. I can wait.","Acha um lugar livre primeiro. Posso esperar.","Busca un sitio despejado primero. Puedo esperar."],
    ["Not here. Give the traffic some room.","Aqui não. Dá um espaço pro trânsito.","Aquí no. Deja espacio para el tráfico."],
    ["I'm not opening the door into that.","Não vou abrir a porta em cima disso.","No voy a abrir la puerta contra eso."],
  ],
  meetup: [
    ["I'll meet you inside. Don't let them give away our table.","Te encontro lá dentro. Não deixa darem nossa mesa.","Te veo dentro. Que no le den nuestra mesa a nadie."],
    ["See you at the counter in a minute.","Te vejo no balcão daqui a pouco.","Nos vemos en la barra en un minuto."],
    ["Park somewhere sensible. I'll head in.","Estaciona num lugar decente. Vou entrando.","Estaciona en un sitio razonable. Voy entrando."],
  ],
  diner: [
    ["Finally, somebody who takes me somewhere with chairs.","Finalmente alguém que me leva a um lugar com cadeiras.","Por fin alguien que me lleva a un sitio con sillas."],
    ["You order. I'll watch for a free table.","Você pede. Eu fico de olho numa mesa livre.","Tú pide. Yo busco una mesa libre."],
    ["This place smells like somebody knows what they're doing.","O cheiro daqui é de quem sabe cozinhar.","Aquí huele a que alguien sabe cocinar."],
  ],
  bar: [
    ["This place sounds better when we're not standing outside.","A música aqui é melhor sem ficar do lado de fora.","La música suena mejor aquí dentro."],
    ["Get us something cold. I'll be over here.","Pede algo gelado pra gente. Vou ficar aqui.","Pide algo frío para los dos. Estaré por aquí."],
    ["We picked the good side of the jukebox.","A gente escolheu o lado bom da jukebox.","Elegimos el lado bueno de la rocola."],
  ],
  ordered: [
    ["Look at us, almost respectable.","Olha a gente, quase respeitável.","Míranos, casi respetables."],
    ["Good choice. Come over when you're ready.","Boa escolha. Vem pra cá quando quiser.","Buena elección. Ven cuando quieras."],
    ["They got the order? Come tell me how your day went.","Anotaram o pedido? Vem me contar como foi seu dia.","¿Ya tomaron el pedido? Ven a contarme cómo te fue el día."],
  ],
  neutral: [
    ["Fair enough. Tell me something else.","Justo. Me conta outra coisa.","Está bien. Cuéntame otra cosa."],
    ["I can see that. Let's enjoy the table for a bit.","Entendo. Vamos curtir a mesa mais um pouco.","Ya veo. Disfrutemos de la mesa un rato."],
    ["Well, that's not what I expected to hear.","Bom, não era isso que eu esperava ouvir.","Bueno, no esperaba oír eso."],
  ],
  awkward: [
    ["Wow. Let's pretend you didn't say that.","Nossa. Vamos fingir que você não disse isso.","Vaya. Hagamos como si no hubieras dicho eso."],
    ["We can blame that one on the music.","A gente pode botar a culpa na música.","Podemos echarle la culpa a la música."],
    ["Easy. I came out to have a good time.","Calma. Eu saí pra me divertir.","Con calma. Salí a pasarlo bien."],
  ],
  meal: [
    ["Hot food, no sirens. We're moving up in the world.","Comida quente, sem sirenes. A gente tá subindo na vida.","Comida caliente, sin sirenas. Estamos progresando."],
    ["Take a minute. It's nice to sit somewhere without a seatbelt.","Aproveita. É bom sentar num lugar sem cinto de segurança.","Tómate un minuto. Da gusto sentarse sin cinturón de seguridad."],
    ["Okay, the counter person knows exactly what they're doing.","Tá, o pessoal do balcão sabe mesmo o que faz.","Bueno, aquí sí saben lo que hacen."],
  ],
  dance: [
    ["Come on. Two left feet are still two feet.","Anda. Dois pés esquerdos ainda são dois pés.","Vamos. Dos pies izquierdos siguen siendo dos pies."],
    ["Keep up. I'll make the first step easy.","Vem comigo. Vou facilitar o primeiro passo.","Sígueme. Te voy a poner fácil el primer paso."],
    ["Don't worry about looking cool. Nobody else does.","Não se preocupa em parecer descolado. Ninguém aqui parece.","No te preocupes por verte genial. Aquí nadie lo consigue."],
  ],
  chat: [
    ["The floor's crowded. Stay here and tell me a story.","A pista tá lotada. Fica aqui e me conta uma história.","La pista está llena. Quédate y cuéntame una historia."],
    ["I can hear you better over here anyway.","Aliás, aqui eu consigo te ouvir melhor.","De todos modos, aquí te oigo mejor."],
    ["Let's sit this song out. The next one might be better.","Vamos pular essa música. Talvez a próxima seja melhor.","Saltémonos esta canción. A lo mejor la siguiente es mejor."],
  ],
  after_activity: [
    ["Not bad. Nobody called an ambulance.","Nada mal. Ninguém chamou a ambulância.","Nada mal. Nadie llamó a una ambulancia."],
    ["That was a good way to spend a minute.","Foi um bom jeito de passar o tempo.","Fue una buena forma de pasar el rato."],
    ["We should do something like that again.","A gente devia fazer algo assim de novo.","Deberíamos hacer algo así otra vez."],
  ],
  finish_diner: [
    ["That was actually nice. Let's do it again sometime.","Foi bem gostoso, de verdade. Vamos repetir qualquer dia.","La verdad, estuvo muy bien. Repitamos algún día."],
    ["Good food and nobody honking. I'll take it.","Comida boa e ninguém buzinando. Já tá ótimo.","Buena comida y nadie tocando la bocina. Me apunto."],
    ["I'll remember that table next time.","Vou lembrar daquela mesa da próxima vez.","Me acordaré de esa mesa la próxima vez."],
  ],
  finish_bar: [
    ["Next time I'm picking the music.","Da próxima vez eu escolho a música.","La próxima vez elijo yo la música."],
    ["We didn't embarrass ourselves. Much.","A gente não passou vergonha. Não muita.","No hicimos el ridículo. No demasiado."],
    ["I'm leaving before the playlist goes downhill.","Vou embora antes que a playlist piore.","Me voy antes de que empeore la lista de música."],
  ],
  broke: [
    ["Coffee's fine. I'm not here for a five-star review.","Um café tá ótimo. Não vim fazer avaliação de cinco estrelas.","Un café está bien. No vine a poner una reseña de cinco estrellas."],
    ["We can order something cheaper. No big deal.","A gente pode pedir algo mais barato. De boa.","Podemos pedir algo más barato. No pasa nada."],
    ["Save the fancy order for another night.","Deixa o pedido chique pra outra noite.","Deja el pedido elegante para otra noche."],
  ],
  cancel: [
    ["No worries. Catch you another time.","Sem problema. A gente se vê outra hora.","No pasa nada. Nos vemos otro día."],
    ["Let's call it a night.","Vamos encerrar por hoje.","Dejémoslo por hoy."],
    ["I can find my way from here.","Daqui eu sei voltar.","Desde aquí sé volver."],
  ],
  first_ride: [
    ["Hey, I remember you. Thanks for the lift last time.","Ei, lembro de você. Valeu pela carona da outra vez.","Oye, me acuerdo de ti. Gracias por llevarme la otra vez."],
    ["Back for another lap? I remember that car.","Voltou pra dar outra volta? Eu lembro desse carro.","¿Volviste para otra vuelta? Me acuerdo de ese auto."],
    ["You got me home safely last time. That's worth something.","Você me deixou em segurança da outra vez. Isso vale alguma coisa.","La última vez me dejaste a salvo. Eso vale algo."],
  ],
  diner_date: [
    ["Back for the good coffee? I remember.","Voltou pelo café bom? Eu lembro.","¿Volviste por el buen café? Me acuerdo."],
    ["I still think about that quiet table.","Ainda lembro daquela mesa tranquila.","Todavía pienso en esa mesa tranquila."],
    ["Diner again? We could get the same table.","Lanchonete de novo? Dá pra pegar a mesma mesa.","¿Al restaurante otra vez? Podemos buscar la misma mesa."],
  ],
  bar_date: [
    ["Last time you danced like a shopping cart. Round two?","Da última vez você dançou igual a um carrinho de supermercado. Bora pra segunda rodada?","La última vez bailaste como un carrito de supermercado. ¿Vamos por la segunda ronda?"],
    ["You owe me one decent jukebox pick.","Você tá me devendo uma escolha boa na jukebox.","Me debes una buena canción en la rocola."],
    ["We made it through last time. Think we can top it?","A gente sobreviveu da outra vez. Será que dá pra superar?","La otra vez sobrevivimos. ¿Crees que podemos superarlo?"],
  ],
};

const libraries = {"companion:kandy":kandy,"companion:peaches":peaches,shared};
const keyFor = (speaker,kind) => Object.hasOwn(libraries[speaker] ?? {},kind) ? speaker : "shared";
export const COMPANION_LINES=Object.fromEntries(
  Object.entries(libraries).flatMap(([speaker,banks]) => Object.entries(banks)
    .flatMap(([kind,lines])=>lines.map((line,index)=>[speaker+"/"+kind+"/"+index,line]))));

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
