import { encodeMessage, PLAYER_MODE, S2C } from "./protocol.js";

export const AMBIENT_LIFE_LINE_EVENT = "ambient_life_line";
export const AMBIENT_LIFE_HEARING = 7.5;
const LOCALE={en:0,pt:1,es:2,it:3};
const lines={
  // Sunbathers don't yell across the beach. Other activities can sometimes
  // be overheard when you're walking close enough to hear one person.
  sunblock:[
    ["I go from porcelain to parking cone.", "Eu passo de porcelana a cone de trânsito.", "Paso de porcelana a cono de tráfico.", "Passo da porcellana a cono stradale."],
    ["Okay. One cheek done. Other cheek gets the good stuff.", "Pronto, uma bochecha. A outra ganha o protetor bom.", "Listo, un cachete. Al otro le toca el protector bueno.", "Pronta una guancia. All'altra tocca la crema buona."],
  ],
  swat:[
    ["That's my third blood donation today.", "Essa é minha terceira doação de sangue hoje.", "Ya es mi tercera donación de sangre del día.", "È la terza volta che dono il sangue oggi."],
    ["Hey. Take a number.", "Ei. Pega uma senha.", "Eh. Ponte en fila.", "Ehi. Prendi il numeretto."],
  ],
  lunchbox:[
    ["One pickle. Someone packed a dare.", "Um picles. Isso é marmita ou desafio?", "Un pepinillo. Esto es un reto, no un almuerzo.", "Un cetriolino. Più che un pranzo, è una sfida."],
    ["Whoever took the sandwich left the note that says 'Enjoy!'.", "Quem pegou o sanduíche deixou o bilhete: ‘Bom apetite!’", "Quien se llevó el sándwich dejó la nota de «¡Buen provecho!».", "Chi ha preso il panino ha lasciato il biglietto ‘Buon appetito!’."],
  ],
  "haggle.fashion":[
    ["Is the price for both flip-flops or do I pick a foot?", "Esse preço é pros dois chinelos ou tenho que escolher o pé?", "¿El precio es por las dos chanclas o tengo que elegir un pie?", "Il prezzo è per entrambe le infradito o devo scegliere un piede?"],
    ["It's not a sale if the discount costs more.", "Não é promoção se o desconto custa mais caro.", "No es una oferta si con el descuento sale más caro.", "Non è un'offerta se con lo sconto costa di più."],
  ],
  "haggle.bait":[
    ["Does the big bait come with a promise or just a bigger price?", "A isca grande vem com garantia ou só custa mais?", "¿El cebo grande trae garantía o solo cuesta más?", "L'esca grossa ha la garanzia o solo il prezzo più alto?"],
    ["Two for one? I caught nothing on the last two.", "Dois pelo preço de um? Com os últimos dois não peguei nada.", "¿Dos por uno? Con los últimos dos no pesqué nada.", "Due per uno? Con gli ultimi due non ho preso niente."],
  ],
  "haggle.pawn":[
    ["It says 'rare'. So does the price I was hoping for.", "Tá escrito ‘raro’. Raro mesmo é achar o preço que eu queria.", "Pone «raro». Raro sería encontrar el precio que yo quería.", "C'è scritto ‘raro’. Raro è il prezzo che speravo di trovare."],
    ["They want more for the box than what's inside it.", "Querem mais pela caixa do que pelo que tá dentro.", "Piden más por la caja que por lo que hay dentro.", "Vogliono più per la scatola che per quello che c'è dentro."],
  ],
  stretch:[
    ["If my knees pop, that counts as applause.","Se meu joelho estalar, conta como aplauso.","Si me crujen las rodillas, cuenta como aplauso.","Se mi scricchiolano le ginocchia, vale come applauso."],
    ["One more stretch. Then absolutely nothing.","Só mais um alongamento. Depois, absolutamente nada.","Un estiramiento más. Luego, absolutamente nada.","Un altro allungamento. Poi, assolutamente niente."],
  ],
  seasnap:[
    ["The ocean looks better without my thumb in it.","O mar fica mais bonito sem meu dedo na foto.","El mar sale mejor sin mi dedo en la foto.","Il mare viene meglio senza il mio pollice nella foto."],
    ["Hold still, ocean.","Fica quietinho, mar.","No te muevas, mar.","Stai fermo, mare."],
  ],
  shop:[
    ["I only came to look. Tell my wallet that.","Eu só vim olhar. Fala isso pra minha carteira.","Solo vine a mirar. Díselo a mi cartera.","Sono qui solo per guardare. Dillo al mio portafoglio."],
    ["Is that in the window or is it my reflection?","Isso tá na vitrine ou é meu reflexo?","¿Eso está en el escaparate o es mi reflejo?","È in vetrina o è il mio riflesso?"],
  ],
  snack:[
    ["It's mostly ice. I respect the hustle.","É quase só gelo. Respeito o golpe.","Es casi todo hielo. Respeto el negocio.","È quasi tutto ghiaccio. Apprezzo il mestiere."],
    ["I need five minutes and a little treat.","Preciso de cinco minutos e um lanchinho.","Necesito cinco minutos y un antojito.","Mi servono cinque minuti e uno sfizio."],
  ],
  gossip:[
    ["I won't say who. But it rhymes with Glen.","Não vou dizer quem. Mas rima com Mário.","No diré quién. Pero rima con Mario.","Non dico chi. Ma fa rima con Mario."],
    ["That seagull knows what it did.","Aquela gaivota sabe o que fez.","Esa gaviota sabe lo que hizo.","Quel gabbiano sa benissimo cos'ha fatto."],
  ],
  danceoff:[
    ["Your moves are a public safety issue.","Seus passos são um risco à segurança pública.","Tus pasos son un riesgo para la seguridad pública.","I tuoi passi sono un pericolo pubblico."],
    ["Don't laugh. This is the easy part.","Não ri. Essa é a parte fácil.","No te rías. Esta es la parte fácil.","Non ridere. Questa è la parte facile."],
  ],
  fish:[
    ["The fish here are union. They take breaks.","Os peixes daqui têm sindicato. Fazem intervalo.","Los peces de aquí están sindicados. Se toman descansos.","I pesci qui sono sindacalizzati. Fanno le pause."],
    ["I caught something. It's the same leaf.","Peguei alguma coisa. É a mesma folha.","Piqué algo. Es la misma hoja.","Ho preso qualcosa. È la stessa foglia."],
  ],
  birdwatch:[
    ["Egret. Sandpiper. Ah. Plastic bag.","Garça. Maçarico. Ah. Sacola plástica.","Garceta. Playero. Ah. Una bolsa de plástico.","Garzetta. Piovanello. Ah. Un sacchetto di plastica."],
    ["That heron has better posture than I do.","Aquela garça tem uma postura melhor que a minha.","Esa garza tiene mejor postura que yo.","Quell'airone ha una postura migliore della mia."],
  ],
  netmend:[
    ["It wasn't the knot. It was the quality of the fish.","Não foi o nó. Foi a qualidade dos peixes.","No fue el nudo. Fue la calidad del pescado.","Non era il nodo. Era la qualità dei pesci."],
    ["One good knot saves a bad morning.","Um bom nó salva uma manhã ruim.","Un buen nudo salva una mala mañana.","Un buon nodo salva una brutta mattinata."],
  ],
  baitcheck:[
    ["Bait for me, snack for the fish.","Isca pra mim, lanche pro peixe.","Carnada para mí, merienda para el pez.","Esca per me, merenda per il pesce."],
    ["Learned my lesson. Lid goes back on.","Aprendi a lição. Tem que tampar de novo.","Aprendí la lección. Hay que volver a taparlo.","Ho imparato la lezione. Il coperchio va rimesso."],
  ],
  clipboard:[
    ["One, two, three. Who moved number four?","Um, dois, três. Quem mexeu no número quatro?","Uno, dos, tres. ¿Quién movió el número cuatro?","Uno, due, tre. Chi ha spostato il numero quattro?"],
    ["If I write it down, it's officially somebody else's problem.","Se eu anotar, oficialmente vira problema dos outros.","Si lo anoto, oficialmente es problema de otro.","Se lo metto per iscritto, è ufficialmente un problema di qualcun altro."],
  ],
  inspect:[
    ["Hmm. Structural rust. The expensive kind.","Hmm. Ferrugem estrutural. Aquela cara.","Mmm. Óxido estructural. Del caro.","Mmh. Ruggine strutturale. Quella costosa."],
    ["Somebody labeled this 'probably fine'.","Alguém etiquetou isso como 'deve estar bom'.","Alguien le puso 'probablemente esté bien'.","Qualcuno ha scritto 'probabilmente va bene'."],
  ],
  breaktime:[
    ["I don't work through coffee, and coffee doesn't work through me.","Não trabalho durante o café, e o café não trabalha por mim.","No trabajo durante el café y el café no trabaja por mí.","Non lavoro durante il caffè, e il caffè non lavora per me."],
    ["At least the coffee's stronger than the forklift.","Pelo menos o café é mais forte que a empilhadeira.","Por lo menos el café es más fuerte que la carretilla.","Almeno il caffè è più forte del muletto."],
  ],
  grumble:[
    ["If you loved the night shift so much, you'd take it.","Se gosta tanto do turno da noite, faz você.","Si tanto te gusta el turno de noche, hazlo tú.","Se il turno di notte ti piace tanto, fallo tu."],
    ["The vending machine ate my dinner. We're not speaking.","A máquina comeu meu jantar. A gente não se fala.","La máquina se tragó mi cena. No nos hablamos.","Il distributore mi ha mangiato la cena. Non ci parliamo."],
  ],
  benchchat:[
    ["First one back has to talk to the foreman.","Quem voltar primeiro vai ter que falar com o encarregado.","El primero que vuelva habla con el encargado.","Chi torna per primo parla con il caposquadra."],
    ["Is the clock on break too?","O relógio também tá no intervalo?","¿El reloj también está de descanso?","Anche l'orologio è in pausa?"],
  ],
  doze:[
    ["I was checking the inside of my eyelids.","Eu tava conferindo a parte de dentro das pálpebras.","Estaba revisando mis párpados por dentro.","Stavo controllando l'interno delle palpebre."],
    ["The bench and I have an arrangement.","Eu e o banco temos um acordo.","El banco y yo tenemos un trato.","Io e la panchina abbiamo un accordo."],
  ],
  lantern:[
    ["The mosquitoes told their friends I was coming.","Os mosquitos avisaram os amigos que eu vinha.","Los mosquitos avisaron a sus amigos de que venía.","Le zanzare hanno avvisato gli amici che arrivavo."],
    ["Two eyes out there. Probably a very small boat.","Tem dois olhos ali. Deve ser um barquinho bem pequeno.","Hay dos ojitos ahí. Será un barquito diminuto.","Laggiù ci sono due occhietti. Sarà una barchetta minuscola."],
  ],
  nightshift:[
    ["I'll check it again when the seagulls clock in.","Eu confiro de novo quando as gaivotas baterem o ponto.","Lo reviso otra vez cuando fichen las gaviotas.","Ricontrollo quando timbrano i gabbiani."],
    ["Pretty sure this flashlight is my supervisor.","Acho que essa lanterna é minha chefe.","Creo que esta linterna es mi supervisora.","Mi sa che la mia capa è questa torcia."],
  ],
  coinflip:[
    ["Heads, you get the coffee. Tails, I supervise.","Cara, você busca o café. Coroa, eu supervisiono.","Cara, tú traes el café. Cruz, yo superviso.","Testa, vai a prendere il caffè. Croce, supervisiono io."],
    ["I swear I had that catch in rehearsal.","Juro que no ensaio eu peguei.","Juro que en el ensayo la atrapé.","Giuro che alle prove l'ho presa."],
  ],
  lookwater:[
    ["I could get used to this view.","Dá pra se acostumar com essa vista.","Podría acostumbrarme a esta vista.","Potrei abituarmi a questa vista."],
    ["There goes my plan to be productive.","Lá se foi meu plano de ser produtivo.","Ahí va mi plan de ser productivo.","Addio al mio piano di essere produttivo."],
  ],
};

export function ambientLineText(id, index, language="en") {
  if(!Object.hasOwn(lines,id)||!Number.isInteger(index))return null;
  return lines[id][index]?.[LOCALE[language]??0]??null;
}

export function createAmbientLifeChatter(room) {
  const lastByPlayer=new WeakMap();
  return (actor,id,_kind,random,retailTheme)=>{
    if(id==="haggle"||id==="pricecheck")id="haggle."+retailTheme;
    if(!Object.hasOwn(lines,id)||!room.grid)return true;
    const now=room.tickCount,ticks=Math.round((room.tickRate||20)*31);
    const listeners=[];
    for(const playerId of room.grid.queryRadius(actor.x,actor.z,AMBIENT_LIFE_HEARING)){
      const p=room.players.get(playerId), status=p?.missions?.runner?.run?.status;
      if(!p?.sendFn||p.mode!==PLAYER_MODE.ON_FOOT||p.interior||p.pendingRespawn||p.storyFreeze||
        p.law?.stars||status==="active"||status==="reward_pending"||room.companions?.suppressStreetTalk(p)||
        (room.police?.visible&&!room.police.visible(p,actor))||
        now-(lastByPlayer.get(p)??-Infinity)<ticks)continue;
      listeners.push(p);
    }
    if(!listeners.length)return false; // The reach window is still open.
    if(random()>.39)return true; // Roll once when someone could actually hear.
    const index=Math.floor(random()*lines[id].length);
    const wire=encodeMessage({type:S2C.PLAYER_EVENT,event:AMBIENT_LIFE_LINE_EVENT,
      npcId:actor.id,presetId:actor.presetId,activity:id,index});
    for(const p of listeners){
      try {p.sendFn(wire);lastByPlayer.set(p,now);} catch {}
    }
    return true;
  };
}
