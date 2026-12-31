// As jogadas até ao xeque-mate, a partir de uma posição em que o motor já o encontrou.
import { Motor } from "./motor.js";
import { jogarUci } from "./tatica.js";
import { Chess } from "../lib/chess.js";

const PROFUNDIDADE_CERTA = 20;
const PROFUNDIDADE_MAXIMA = 40;
const MS_POR_PROCURA = 8000;
const MS_AO_TODO = 20000;

// Os mates longos só aparecem a grande profundidade: procura-se até haver um, ou até passar o tempo.
export class MotorDeMates {
  constructor() {
    this.motor = new Motor();
    this.fim = performance.now() + MS_AO_TODO;
  }

  async procurar(fen) {
    const tempo = Math.min(MS_POR_PROCURA, this.fim - performance.now());
    if (tempo <= 0) {
      return null;
    }
    let melhor = null;
    const limite = setTimeout(() => this.motor.parar(), tempo);
    await this.motor.analisar(fen, {
      profundidade: PROFUNDIDADE_MAXIMA,
      numeroLinhas: 1,
      aoAtualizar: ([linha]) => {
        melhor = linha;
        if (linha.mate && linha.profundidade >= PROFUNDIDADE_CERTA) {
          this.motor.parar();
        }
      },
    });
    clearTimeout(limite);
    return melhor;
  }

  fechar() {
    this.motor.fechar();
  }
}

/*
  A linha do motor pode vir cortada antes do mate; nesse caso continua-se a partir de onde parou.
  procurar(fen) devolve a melhor linha do motor. O resultado é null se não se chegar ao mate.
*/
export async function procurarMate(fen, conhecida, procurar) {
  const jogo = new Chess(fen);
  const ucis = [];
  let linha = conhecida;
  while (!jogo.isCheckmate()) {
    const serve = linha?.mate && linha.pv.length > 0;
    if (!serve) {
      linha = await procurar(jogo.fen());
    }
    if (!linha?.mate || linha.pv.length === 0) {
      return null;
    }
    for (const uci of linha.pv) {
      jogarUci(jogo, uci);
      ucis.push(uci);
    }
    linha = null;
  }
  return ucis;
}

// Cada jogada leva a avaliação da posição a que chega, para o mate contar para trás sem voltar ao motor.
export function jogadasDoMate(fen, ucis) {
  const jogo = new Chess(fen);
  const quemPerdeJogaNoFim = ucis.length % 2 === 0;
  const ganhamBrancas = (jogo.turn() === "w") !== quemPerdeJogaNoFim;
  return ucis.map((uci, i) => {
    const seguintes = ucis.slice(i + 1);
    const jogada = jogarUci(jogo, uci);
    const mate = Math.max(1, Math.ceil(seguintes.length / 2)) * (ganhamBrancas ? 1 : -1);
    return {
      fen: jogada.after, uci: jogada.lan, san: jogada.san, cor: jogada.color, comida: jogada.captured,
      linhaDoMate: { numero: 1, profundidade: PROFUNDIDADE_CERTA, cp: null, mate, pv: seguintes, acabou: seguintes.length === 0 },
    };
  });
}
