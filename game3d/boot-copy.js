import { overrideTranslationRows } from "../shared/translation-overrides.js";
import { makeUiTranslator } from "../shared/ui-locale.js";

// Keep the initial error copy independent of the main UI/mission graph.
export const BOOT_FAILURE_COPY = [
  "Could not load the game. Please refresh and try again.",
  "Não deu pra carregar o jogo. Atualize a página e tente de novo.",
  "No se pudo cargar el juego. Recarga la página y vuelve a intentarlo.",
  "Impossibile caricare il gioco. Aggiorna la pagina e riprova.",
];

export const BOOT_COPY = [
  BOOT_FAILURE_COPY,
  ["Tap for fullscreen","Toque para tela cheia","Toca para pantalla completa","Tocca per lo schermo intero"],
  ["Retry fullscreen","Tentar tela cheia de novo","Reintentar pantalla completa","Riprova lo schermo intero"],
  ["Starting up...","Iniciando…","Iniciando…","Avvio in corso..."],
  ["Authenticating...","Verificando acesso…","Verificando acceso…","Autenticazione in corso..."],
  ["Loading game modules...","Carregando os módulos do jogo…","Cargando los módulos del juego…","Caricamento dei moduli di gioco..."],
  ["Entering the city...","Entrando na cidade…","Entrando a la ciudad…","Entrando in città..."],
  ["Welcome to Turbo Vice","Boas-vindas a Turbo Vice","Te damos la bienvenida a Turbo Vice","Benvenuto a Turbo Vice"],
  ["Turbo Vice - Map: ${name}","Turbo Vice - Mapa: ${name}","Turbo Vice - Mapa: ${name}","Turbo Vice - Mappa: ${name}"],
  ["Restoring your position...","Restaurando sua posição…","Restaurando tu posición…","Ripristino della tua posizione..."],
  ["Starting renderer...","Iniciando os gráficos…","Iniciando el motor gráfico…","Avvio del renderer..."],
  ["Loading ${name}...","Carregando ${name}…","Cargando ${name}…","Caricamento ${name}..."],
  ["Building ${name}...","Montando ${name}…","Preparando ${name}…","Costruzione ${name}..."],
  ["Populating the city...","Povoando a cidade…","Poblando la ciudad…","Popolamento della città..."],
  ["Spawning your character...","Colocando seu personagem na cidade…","Preparando a tu personaje…","Creazione del tuo personaggio..."],
  ["Waking the locals...","Acordando os moradores…","Despertando a los vecinos…","Risveglio degli abitanti..."],
  ["This playtest is open in another tab.","Este teste já está aberto em outra aba.","Esta prueba ya está abierta en otra pestaña.","Questo playtest è aperto in un'altra scheda."],
  ["Refresh to reconnect the local playtest.","Atualize a página pra reconectar ao teste local.","Recarga la página para reconectar con la prueba local.","Aggiorna per riconnetterti al playtest locale."],
  ["Could not rejoin the local playtest. Refresh to try again.","Não deu pra voltar ao teste local. Atualize pra tentar de novo.","No se pudo volver a la prueba local. Recarga para volver a intentarlo.","Impossibile rientrare nel playtest locale. Aggiorna per riprovare."],
  ["Retry","Tentar de novo","Reintentar","Riprova"],
  ["Back to lobby","Voltar ao lobby","Volver al lobby","Torna alla lobby"],
  ["Ready","Pronto","Listo","Pronto"],
];

const translate = makeUiTranslator(overrideTranslationRows("game", BOOT_COPY));
export function bootText(source, values = {}, locale) {
  return translate(source, locale).replace(/\$\{(\w+)\}/g, (full, key) => values[key] ?? full);
}
