// Local VO-style barks. No LLM, relationship gain or inventory effects.
export const HOME_DIALOGUE = Object.freeze({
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
  home_read:[
    ["I only meant to read one page.","Era pra eu ler só uma página.","Solo iba a leer una página.","Volevo leggere una pagina sola."],
    ["The detective did it. I'm on page two.","Foi o detetive. Tô na segunda página.","Fue el detective. Voy por la página dos.","È stato il detective. Sono a pagina due."],
  ],
  home_watch:[
    ["I was deeply invested until the news anchor disappeared into static.","Eu tava vidrada até o âncora sumir na estática.","Estaba enganchadísima hasta que el presentador se perdió en la estática.","Ero presissima finché il conduttore è sparito nel fruscio."],
    ["This channel again? All right, it’s growing on me.","Esse canal de novo? Tá, tô começando a gostar.","¿Otra vez este canal? Bueno, ya le estoy agarrando el gusto.","Ancora questo canale? Va bene, comincia a piacermi."],
    ["Sit a minute? You don't have to be doing something all the time.","Senta um minuto? Você não precisa fazer alguma coisa o tempo todo.","¿Te sientas un minuto? No tienes que estar haciendo algo todo el tiempo.","Ti siedi un minuto? Non devi sempre fare qualcosa."],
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
  home_goodbye:[
    ["I should go. I had a really good time doing practically nothing.","Tenho que ir. Foi muito bom não fazer quase nada.","Me tengo que ir. Me la pasé genial sin hacer casi nada.","Devo andare. Mi sono divertita un sacco a non fare quasi niente."],
    ["I'll take the long way home. See you soon?","Vou pelo caminho mais longo. Até logo?","Voy a volver por el camino largo. ¿Nos vemos pronto?","Torno per la strada più lunga. Ci vediamo presto?"],
    ["I'm off. Don't let the couch have my spot.","Tô indo. Não deixa o sofá tomar meu lugar.","Ya me voy. Que el sofá no se quede con mi sitio.","Vado. Non lasciare che il divano si prenda il mio posto."],
  ],
});
export const HOME_PERSONA_DIALOGUE = Object.freeze({
  foodie:{home_cook:[["I can make dinner on one burner. Watch and learn.","Faço jantar com uma boca só. Olha e aprende.","Puedo hacer la cena con un quemador. Mira y aprende.","Faccio la cena con un solo fornello. Guarda e impara."]]},
  carnival:{home_fridge:[["Ten seconds in here and I'm already raiding the fridge. Personal best.","Dez segundos aqui e já tô atacando a geladeira. Recorde pessoal.","Diez segundos aquí y ya estoy saqueando la nevera. Récord personal.","Dieci secondi qui e sto già saccheggiando il frigo. Record personale."]]},
  crateDigger:{home_watch:[["We could put an old music video on instead. I know a good one.","Podíamos botar um clipe antigo. Conheço um bom.","Podríamos poner un videoclip viejo. Conozco uno bueno.","Potremmo mettere un vecchio videoclip. Ne conosco uno bello."]]},
  quiet:{home_read:[["This is nice. There should be more plans that come with a book.","Isso é bom. Devia ter mais programas que vêm com um livro.","Esto está bien. Debería haber más planes que incluyan un libro.","Che bello. Dovrebbero esserci più programmi con un libro."]]},
  daydreamer:{home_arrive:[["I saw the lights on from the street. Made me smile.","Vi as luzes acesas da rua. Fiquei sorrindo.","Vi las luces encendidas desde la calle. Me sacaron una sonrisa.","Ho visto le luci accese dalla strada. Mi è venuto da sorridere."]]},
  competitor:{home_laundry:[["I bet I can fold that faster than you can unfold it.","Aposto que dobro isso mais rápido do que você desdobra.","Apuesto a que puedo doblar eso más rápido de lo que tú lo desdoblas.","Scommetto che lo piego più in fretta di quanto tu riesca a spiegarlo."]]},
});
