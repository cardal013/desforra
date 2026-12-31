// As partidas em memória, os pedidos ao servidor e a fila de análises.
import { Motor, avaliarPosicoes } from "./motor.js";
import {
  PROFUNDIDADE, PROFUNDIDADE_DOS_SACRIFICIOS, VERSAO_ANALISE,
  avaliacaoDePosicaoAcabada, posicoesDaPartida,
} from "./analise.js";
import { avisar } from "./dom.js";
import { t } from "./idioma.js";

const MAXIMO_DE_MOTORES = 4;
const PARTE_DA_PRIMEIRA_PASSAGEM = 0.7;

export const loja = {
  partidas: [],
  // As de outras pessoas, por identificador. Só existem enquanto a app está aberta.
  deOutros: new Map(),
  definicoes: null,
  eventos: new EventTarget(),
  emAnalise: null,
  avanco: 0,
};

let livro = null;
let motores = [];
let contas = null;
let fila = [];
const A_TROCAR = "";
let prioritaria = null;
let interrompida = false;
const falhadas = new Set();

export async function pedir(metodo, caminho, corpo = null) {
  const opcoes = { method: metodo };
  if (corpo !== null) {
    opcoes.body = JSON.stringify(corpo);
    opcoes.headers = { "Content-Type": "application/json" };
  }
  let resposta;
  try {
    resposta = await fetch(caminho, opcoes);
  } catch {
    throw new Error(t`O servidor está desligado. Abre a Desforra outra vez pelo atalho.`);
  }
  const dados = await resposta.json();
  if (!resposta.ok) {
    throw new Error(t(dados.erro, ...(dados.valores ?? [])));
  }
  return dados;
}

function anunciar(nome, detalhe = null) {
  loja.eventos.dispatchEvent(new CustomEvent(nome, { detail: detalhe }));
}

export function encontrarPartida(identificador) {
  return loja.partidas.find((partida) => partida.id === identificador) ?? loja.deOutros.get(identificador) ?? null;
}

export async function carregarTudo() {
  loja.definicoes = await pedir("GET", "/api/definicoes");
  loja.partidas = await pedir("GET", "/api/partidas");
  anunciar("partidas");
}

export async function alterarPartida(identificador, mudancas) {
  if (loja.deOutros.has(identificador)) {
    const mudada = { ...loja.deOutros.get(identificador), ...mudancas };
    loja.deOutros.set(identificador, mudada);
    anunciar("partidas", identificador);
    return mudada;
  }
  const alterada = await pedir("PATCH", `/api/partidas/${identificador}`, mudancas);
  const indice = loja.partidas.findIndex((partida) => partida.id === identificador);
  loja.partidas[indice] = alterada;
  anunciar("partidas", identificador);
  return alterada;
}

export async function importarPartidas(meses, sozinha = false) {
  const resultado = await pedir("POST", "/api/importar", { meses, sozinha });
  if (resultado.novas.length > 0 || resultado.completadas > 0) {
    await carregarTudo();
  }
  analisarEmFalta();
  return resultado;
}

export async function importarDoAdversario(nome) {
  const resultado = await pedir("POST", "/api/adversario", { nome });
  if (resultado.novas.length > 0 || resultado.completadas > 0) {
    await carregarTudo();
  }
  analisarEmFalta();
  return resultado;
}

// Não entram na fila: cada uma só é analisada quando se abre.
export async function procurarDeOutro(nome, antesDe = "") {
  const resultado = await pedir("POST", "/api/outros", { nome, antes_de: antesDe });
  const identificadores = resultado.partidas.map((partida) => {
    const id = `outro-${nome.toLowerCase()}-${partida.id}`;
    if (!loja.deOutros.has(id)) {
      loja.deOutros.set(id, { ...partida, id, de_outro: true });
    }
    return id;
  });
  return { identificadores, antesDe: resultado.antes_de, haMais: resultado.ha_mais };
}

export function precisaDeAnalise(partida) {
  return partida.analise === null || partida.analise.versao < VERSAO_ANALISE;
}

// As partidas vêm da mais recente para a mais antiga, e a fila fica pela mesma ordem.
export function analisarEmFalta() {
  for (const partida of loja.partidas) {
    if (precisaDeAnalise(partida) && !falhadas.has(partida.id)) {
      porNaFila(partida.id);
    }
  }
  anunciar("avanco");
}

// A partida que está aberta não espera: a que estiver a meio volta para a fila.
export function analisarJa(identificador) {
  prioritaria = identificador;
  porNaFila(identificador);
  const haOutraAMeio = loja.emAnalise !== null && loja.emAnalise !== identificador;
  if (haOutraAMeio) {
    interrompida = true;
    motores.forEach((motor) => motor.parar());
  }
}

function porNaFila(identificador) {
  if (loja.emAnalise === identificador) {
    return;
  }
  if (!fila.includes(identificador)) {
    fila.push(identificador);
  }
  const dataDe = (outro) => (outro === prioritaria ? Infinity : encontrarPartida(outro).data);
  fila.sort((a, b) => dataDe(b) - dataDe(a));
  if (loja.emAnalise === null) {
    esvaziarFila();
  }
}

export function quantasFaltam() {
  return fila.length + (loja.emAnalise === null ? 0 : 1);
}

function ligarMotores() {
  const processadores = navigator.hardwareConcurrency || 4;
  const quantos = Math.max(1, Math.min(MAXIMO_DE_MOTORES, Math.floor(processadores / 3)));
  for (let i = 0; i < quantos; i++) {
    motores.push(new Motor());
  }
}

function fazerConta(conta, dados) {
  return new Promise((resolver, recusar) => {
    contas.onmessage = ({ data }) => (data.erro === undefined ? resolver(data.resultado) : recusar(new Error(data.erro)));
    contas.onerror = () => recusar(new Error(t`as contas da análise falharam.`));
    contas.postMessage({ conta, dados });
  });
}

async function esvaziarFila() {
  ligarMotores();
  contas = new Worker("js/contas.js", { type: "module" });
  while (fila.length > 0) {
    const identificador = fila.shift();
    loja.emAnalise = identificador;
    loja.avanco = 0;
    interrompida = false;
    anunciar("avanco");
    try {
      await analisarPartida(encontrarPartida(identificador));
    } catch (erro) {
      if (interrompida) {
        loja.emAnalise = A_TROCAR;
        porNaFila(identificador);
        continue;
      }
      falhadas.add(identificador);
      avisar(t`Não consegui analisar uma partida: ${erro.message}`, true);
      anunciar("falhou", identificador);
    }
  }
  loja.emAnalise = null;
  motores.forEach((motor) => motor.fechar());
  motores = [];
  contas.terminate();
  anunciar("avanco");
}

function mostrarAvanco(avanco) {
  loja.avanco = avanco;
  anunciar("avanco");
}

function pararSeInterrompida() {
  if (interrompida) {
    throw new Error(t`análise interrompida`);
  }
}

async function confirmarSacrificios(pgn, fens, avaliacoes) {
  const indices = await fazerConta("sacrificios", { pgn, avaliacoes });
  pararSeInterrompida();
  const opcoes = { profundidade: PROFUNDIDADE_DOS_SACRIFICIOS, numeroLinhas: 2 };
  const confirmadas = await avaliarPosicoes(indices.map((indice) => fens[indice]), motores, opcoes, (avanco) => {
    mostrarAvanco(PARTE_DA_PRIMEIRA_PASSAGEM + avanco * (1 - PARTE_DA_PRIMEIRA_PASSAGEM));
  });
  pararSeInterrompida();
  indices.forEach((indice, posicao) => {
    avaliacoes[indice] = confirmadas[posicao];
  });
}

async function analisarPartida(partida) {
  if (livro === null) {
    livro = await (await fetch("lib/aberturas.json")).json();
  }
  const { fens } = posicoesDaPartida(partida.pgn);
  if (fens.length < 2) {
    throw new Error(t`a partida não tem jogadas.`);
  }
  const acabada = avaliacaoDePosicaoAcabada(fens.at(-1));
  const fensParaMotor = acabada === null ? fens : fens.slice(0, -1);
  const opcoes = { profundidade: PROFUNDIDADE, numeroLinhas: 2 };
  const avaliacoes = await avaliarPosicoes(fensParaMotor, motores, opcoes, (avanco) => {
    mostrarAvanco(avanco * PARTE_DA_PRIMEIRA_PASSAGEM);
  });
  if (acabada !== null) {
    avaliacoes.push(acabada);
  }
  pararSeInterrompida();
  await confirmarSacrificios(partida.pgn, fens, avaliacoes);
  await alterarPartida(partida.id, { analise: await fazerConta("analise", { partida, avaliacoes, livro }) });
}
