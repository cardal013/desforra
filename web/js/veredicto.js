// A nota e a explicação de jogadas feitas no tabuleiro, fora de uma partida importada.
import { PROFUNDIDADE, PROFUNDIDADE_DOS_SACRIFICIOS, avaliacaoDePosicaoAcabada, vitoriaDe } from "./analise.js";
import { criar, medalha, textoVantagem } from "./dom.js";
import { explicarJogada, mostrarExplicacao } from "./explicacao.js";
import { Motor } from "./motor.js";

const JOGADAS_A_VER = 6;

export function explicarComLinhas({ fenAntes, uci, cor, anterior }, antes, depois) {
  const sinal = cor === "w" ? 1 : -1;
  return mostrarExplicacao(explicarJogada({
    fenAntes, uci, anterior, eMinha: false, deOutros: true,
    sequenciaMelhor: antes[0].pv.slice(0, JOGADAS_A_VER), sequenciaResposta: depois[0].pv.slice(0, JOGADAS_A_VER),
    vitoriaAntes: vitoriaDe(cor, antes[0]), vitoriaDepois: vitoriaDe(cor, depois[0]),
    mateAntes: (antes[0].mate ?? 0) * sinal, mateDepois: (depois[0].mate ?? 0) * sinal,
  }));
}

export function mostrarFala(elemento, { titulo, linhas, tipo = null, avaliacao = null }) {
  elemento.replaceChildren(
    criar("div", { class: "titulo-fala" },
      tipo === null ? null : medalha(tipo),
      criar("b", {}, titulo),
      avaliacao === null ? null : criar("span", { class: "avaliacao" }, textoVantagem(avaliacao))),
    ...linhas.map((linha) => criar("div", {}, linha)));
  elemento.scrollTop = 0;
}

// Analisa um jogo à medida que cresce, com as regras das partidas. As posições já vistas não se repetem.
export class AnalisadorDeJogo {
  constructor() {
    this.motor = new Motor();
    this.contas = new Worker("js/contas.js", { type: "module" });
    this.vistas = new Map();
    this.confirmadas = new Set();
    this.pedido = 0;
    this.livro = null;
    this.ultimaConta = Promise.resolve();
  }

  linhasDe(fen) {
    return this.vistas.get(fen) ?? null;
  }

  fazerConta(conta, dados) {
    return new Promise((resolver, recusar) => {
      this.contas.onmessage = ({ data }) => (data.erro === undefined ? resolver(data.resultado) : recusar(new Error(data.erro)));
      this.contas.postMessage({ conta, dados });
    });
  }

  async ver(fen, profundidade) {
    const linhas = avaliacaoDePosicaoAcabada(fen) ?? await this.motor.analisar(fen, { profundidade, numeroLinhas: 2 });
    if (linhas !== null) {
      this.vistas.set(fen, linhas);
    }
    return linhas !== null;
  }

  // Devolve null se entretanto se pediu outra análise. aoVer é chamada a cada posição avaliada.
  async analisar(pgn, fens, aoVer) {
    this.pedido += 1;
    const pedido = this.pedido;
    const mudou = () => pedido !== this.pedido;
    this.livro ??= await (await fetch("lib/aberturas.json")).json();
    for (const fen of fens) {
      if (mudou() || (!this.vistas.has(fen) && !(await this.ver(fen, PROFUNDIDADE)))) {
        return null;
      }
      if (!mudou()) {
        aoVer();
      }
    }
    if (mudou() || fens.length < 2) {
      return null;
    }
    const avaliacoes = () => fens.map((fen) => this.vistas.get(fen));
    // As contas respondem por ordem e uma de cada vez, por isso só se pede outra depois da anterior acabar.
    const indices = await this.contaSeguinte("sacrificios", { pgn, avaliacoes: avaliacoes() });
    for (const fen of indices.map((indice) => fens[indice]).filter((outro) => !this.confirmadas.has(outro))) {
      if (mudou() || !(await this.ver(fen, PROFUNDIDADE_DOS_SACRIFICIOS))) {
        return null;
      }
      this.confirmadas.add(fen);
    }
    const analise = mudou() ? null : await this.contaSeguinte("analise", { partida: { pgn, controlo: "" }, avaliacoes: avaliacoes(), livro: this.livro });
    return mudou() ? null : analise;
  }

  contaSeguinte(conta, dados) {
    this.ultimaConta = this.ultimaConta.catch(() => null).then(() => this.fazerConta(conta, dados));
    return this.ultimaConta;
  }

  parar() {
    this.pedido += 1;
    this.motor.parar();
  }

  fechar() {
    this.pedido += 1;
    this.motor.fechar();
    this.contas.terminate();
  }
}
