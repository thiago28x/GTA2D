// Short enough for the companion overhead bubble. The paint menu and
// cinematics cover the world, so cue those beats on approach and departure.
const lines = {
  walk: ["Walk with me. Jake's in the blue house.", "Vem a pé comigo. O Jake mora na casa azul.", "Ven a pie conmigo. Jake vive en la casa azul.", "Vieni a piedi. Jake abita nella casa blu."],
  gossip: ["Jake calls it his lookout. I call it the cuck balcony.", "Jake chama de mirante. Pra mim é a varanda do corno.", "Jake lo llama mirador. Yo, el balcón del cornudo.", "Jake lo chiama belvedere. Per me è il balcone del cornuto."],
  keys: ["He gave me a spare key. To water his cactus.", "Ele me deu uma chave pra regar o cacto dele.", "Me dio una llave para regar su cactus.", "Mi ha dato una chiave per annaffiare il cactus."],
  cactus: ["The cactus died in June. Don't tell him.", "O cacto morreu em junho. Não conta pra ele.", "El cactus murió en junio. No se lo digas.", "Il cactus è morto a giugno. Acqua in bocca."],
  deck: ["Jake's on the upper deck. Give him a wave!", "Jake tá lá em cima na varanda. Dá um tchau!", "Jake está en la terraza de arriba. ¡Salúdalo!", "Jake è sulla terrazza di sopra. Salutalo!"],
  take: ["Jake's upstairs. Grab the yellow Caminbro!", "Jake tá lá em cima. Pega o Caminbro amarelo!", "Jake está arriba. ¡Toma el Caminbro amarillo!", "Jake è di sopra. Prendi il Caminbro giallo!"],
  watch: ["That cuck paid extra for the view.", "O corno ainda pagou a mais pela vista.", "El cornudo pagó extra por las vistas.", "Quel cornuto ha pagato di più per la vista."],
  boarded: ["I'm in! Bye, Jake! Love the seats!", "Entrei! Tchau, Jake! Adorei os bancos!", "¡Ya estoy! ¡Adiós, Jake! ¡Me encantan los asientos!", "Ci sono! Ciao Jake! Bei sedili!"],
  drive: ["Pay ’n Spray. Let's lose the mustard.", "Bora pro Pay ’n Spray tirar essa mostarda.", "Al Pay ’n Spray. Quitemos ese mostaza.", "Al Pay ’n Spray. Via questo giallo senape."],
  horn: ["Honk twice. He thinks that means I miss him.", "Buzina duas vezes. Ele acha que é saudade.", "Toca dos veces. Cree que significa que lo extraño.", "Suona due volte. Crede che mi manchi."],
  color: ["Your pick. Anything but Jake's banana yellow.", "Você escolhe. Menos o amarelo banana do Jake.", "Tú eliges. Menos el amarillo plátano de Jake.", "Scegli tu. Basta col giallo banana di Jake."],
  painted: ["Oh, that's good. Jake would try to buy it.", "Ficou lindo. O Jake ia querer comprar.", "Qué bonito. Jake intentaría comprarlo.", "Che bello. Jake lo comprerebbe."],
  return: ["Back to Travis. Windows down, that paint's fresh!", "Pro trailer do Travis. Abre o vidro, a tinta tá fresca!", "Volvamos con Travis. ¡Baja la ventana, huele a pintura!", "Da Travis. Giù i finestrini, la vernice è fresca!"],
  mirror: ["Jake's still in the mirror. Nope, just a sad palm.", "Olha o Jake no retrovisor! Ah, é uma palmeira triste.", "¡Veo a Jake! Ah, es una palmera triste.", "Vedo Jake! Ah, è una palma triste."],
  park: ["There's the trailer. Park it for Travis.", "Olha o trailer. Estaciona pro Travis.", "Ahí está la caravana. Aparca para Travis.", "Ecco la roulotte. Parcheggia per Travis."],
  handoff: ["Here you go, Travis. One very single Caminbro.", "Pronto, Travis. Um Caminbro recém-solteiro.", "Aquí tienes, Travis. Un Caminbro recién soltero.", "Ecco, Travis. Un Caminbro di nuovo single."],
  out: ["Stretch break? We're taking the Caminbro.", "Pausa pra esticar as pernas? Vamos de Caminbro.", "¿Un descanso? Nos llevamos el Caminbro.", "Una pausa? Prendiamo il Caminbro."],
  back: ["All buckled up. Again.", "Cinto afivelado. De novo.", "Cinturón puesto. Otra vez.", "Cintura allacciata. Di nuovo."],
};

export function createLuanaCarBanter(speech) {
  const said = new Set();
  let next = 0, lastStep = -1, probe = 0;
  function reset() {
    said.clear();
    lastStep = -1;
    next = probe = 0;
  }
  function update(now, run, player, companion, language) {
    if (run.stepIndex < lastStep) reset();
    if (run.stepIndex === 3 && lastStep !== 3) next = probe = 0;
    lastStep = run.stepIndex;
    if (now < probe || now < next || !run.objective) return;
    probe = now + 200;
    const speaker = companion.speaker;
    if (!speaker?.root || (!companion.boarded && Math.hypot(speaker.root.position.x - player.x, speaker.root.position.z - player.z) > 7.5)) return;
    const { x, z, kind } = run.objective;
    const distance = Math.hypot(player.x - x, player.z - z);
    const boarded = companion.boarded;
    let cue;
    switch (lastStep) {
      case 0:
        if (boarded) return;
        if (kind === "take_car") cue = !said.has("take") ? "take" : !said.has("deck") ? "deck" : "watch";
        else if (distance < 28) cue = "deck";
        else cue = !said.has("walk") ? "walk" : !said.has("gossip") ? "gossip" : !said.has("keys") ? "keys" : "cactus";
        break;
      case 1:
      case 2:
        if (!boarded) {
          if (!player.isInVehicle && said.has("boarded")) cue = "out";
        } else if (lastStep === 1 && distance < 44) cue = "color";
        else if (lastStep === 2 && distance < 34) cue = "park";
        else if (said.has("out") && !said.has("back")) cue = "back";
        else if (lastStep === 1) cue = !said.has("boarded") ? "boarded" : !said.has("drive") ? "drive" : "horn";
        else cue = !said.has("painted") ? "painted" : !said.has("return") ? "return" : "mirror";
        break;
      case 3:
        cue = "handoff";
        break;
    }
    if (!cue || said.has(cue)) return;
    const text = lines[cue][{pt:1, es:2, it:3}[language] ?? 0];
    if (speech.companion({npcId:"luana-caminos", kind:"luana_car", text, silent:true})) {
      said.add(cue);
      next = now + 3300;
    }
  }
  return { update, reset };
}
