// Sons das peças, em web/sons/: gravações de peças reais e, no brilhante, um arpejo de sinos.
const CHAVE_SOM = "desforra-som";
const MS_PARA_ACORDAR_AS_COLUNAS = 120;
const SEGUNDOS_ENTRE_TOQUES = 0.13;
const SEGUNDOS_ATE_AO_ARPEJO = 0.04;
const SONS = ["jogada", "captura", "xeque", "brilhante"];

let contexto = null;
let carregamento = null;

export function somLigado() {
  return localStorage.getItem(CHAVE_SOM) !== "desligado";
}

export function trocarSom() {
  localStorage.setItem(CHAVE_SOM, somLigado() ? "desligado" : "ligado");
}

async function carregarSons() {
  const sons = {};
  for (const nome of SONS) {
    const resposta = await fetch(`sons/${nome}.wav`);
    sons[nome] = await contexto.decodeAudioData(await resposta.arrayBuffer());
  }
  return sons;
}

// O browser só deixa tocar depois de um clique ou tecla. As colunas demoram um pouco a acordar
// e comiam o início do primeiro toque, por isso espera-se por elas.
export async function prepararSom() {
  contexto ??= new AudioContext();
  carregamento ??= carregarSons();
  if (contexto.state !== "running") {
    await contexto.resume();
    await new Promise((continuar) => setTimeout(continuar, MS_PARA_ACORDAR_AS_COLUNAS));
  }
  return carregamento;
}

export function sonsDaJogada(san) {
  if (san.endsWith("+") || san.endsWith("#")) {
    return ["xeque"];
  }
  if (san.startsWith("O-O")) {
    return ["jogada", "jogada"];
  }
  return san.includes("x") ? ["captura"] : ["jogada"];
}

function tocar(som, atraso) {
  const toque = contexto.createBufferSource();
  toque.buffer = som;
  toque.connect(contexto.destination);
  toque.start(contexto.currentTime + atraso);
}

export async function tocarJogada(san, tipo = null) {
  if (!somLigado()) {
    return;
  }
  const sons = await prepararSom();
  if (!somLigado()) {
    return;
  }
  sonsDaJogada(san).forEach((nome, posicao) => tocar(sons[nome], posicao * SEGUNDOS_ENTRE_TOQUES));
  if (tipo === "brilhante") {
    tocar(sons.brilhante, SEGUNDOS_ATE_AO_ARPEJO);
  }
}
