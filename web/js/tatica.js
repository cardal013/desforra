// Contas sobre peças: valores, trocas e material ganho numa sequência.
import { Chess } from "../lib/chess.js";

export const VALOR_PECA = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

export function posicaoSemContadores(fen) {
  return fen.split(" ").slice(0, 4).join(" ");
}

export function jogarUci(jogo, uci) {
  const jogada = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  if (uci.length > 4) {
    jogada.promotion = uci[4];
  }
  return jogo.move(jogada);
}

export function uciParaSan(fen, uci) {
  const jogo = new Chess(fen);
  return jogarUci(jogo, uci).san;
}

// Quanto ganha quem joga se começar a capturar nesta casa, contando com as respostas.
export function ganhoDaTroca(fen, casa) {
  const jogo = new Chess(fen);
  const capturas = jogo.moves({ verbose: true }).filter((jogada) => jogada.to === casa && jogada.captured);
  if (capturas.length === 0) {
    return 0;
  }
  capturas.sort((a, b) => VALOR_PECA[a.piece] - VALOR_PECA[b.piece]);
  const captura = capturas[0];
  const respostaDoAdversario = ganhoDaTroca(captura.after, casa);
  return Math.max(0, VALOR_PECA[captura.captured] - respostaDoAdversario);
}

// A melhor captura que quem joga tem à disposição (não conta peões).
export function maiorGanhoPorCaptura(fen) {
  const jogo = new Chess(fen);
  const casas = new Set();
  for (const jogada of jogo.moves({ verbose: true })) {
    if (jogada.captured && jogada.captured !== "p") {
      casas.add(jogada.to);
    }
  }
  let maiorGanho = 0;
  for (const casa of casas) {
    maiorGanho = Math.max(maiorGanho, ganhoDaTroca(fen, casa));
  }
  return maiorGanho;
}

// Quanto ganha quem joga se aceitar a melhor peça oferecida, contando com a resposta em qualquer casa:
// comer um cavalo e perder a dama a seguir não é ganhar material (não conta peões).
export function maiorGanhoAoAceitar(fen) {
  const capturas = new Chess(fen).moves({ verbose: true }).filter((jogada) => jogada.captured && jogada.captured !== "p");
  let maiorGanho = 0;
  for (const captura of capturas) {
    const resposta = Math.max(ganhoDaTroca(captura.after, captura.to), maiorGanhoPorCaptura(captura.after));
    maiorGanho = Math.max(maiorGanho, VALOR_PECA[captura.captured] - resposta);
  }
  return maiorGanho;
}

// Material que quem joga ganha ao fim das primeiras jogadas da sequência.
export function materialGanho(fen, sequenciaUci, numeroJogadas) {
  const jogo = new Chess(fen);
  let saldo = 0;
  let sinal = 1;
  for (const uci of sequenciaUci.slice(0, numeroJogadas)) {
    const jogada = jogarUci(jogo, uci);
    if (jogada.captured) {
      saldo += sinal * VALOR_PECA[jogada.captured];
    }
    if (jogada.promotion) {
      saldo += sinal * (VALOR_PECA[jogada.promotion] - 1);
    }
    sinal = -sinal;
  }
  return saldo;
}

// Quantos pontos de material as brancas têm a mais (negativo se forem as pretas).
export function vantagemDeMaterial(fen) {
  let saldo = 0;
  for (const letra of fen.split(" ")[0].replace(/[^pnbrqPNBRQ]/g, "")) {
    const eBranca = letra === letra.toUpperCase();
    saldo += (eBranca ? 1 : -1) * VALOR_PECA[letra.toLowerCase()];
  }
  return saldo;
}

export function contarPecas(fen) {
  return fen.split(" ")[0].replace(/[^nbrqNBRQ]/g, "").length;
}
