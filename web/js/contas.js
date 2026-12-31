// Contas pesadas da análise, fora da janela para ela não prender.
import { construirAnalise, posicoesComSacrificio, posicoesDaPartida } from "./analise.js";

const CONTAS = {
  sacrificios: ({ pgn, avaliacoes }) => posicoesComSacrificio(posicoesDaPartida(pgn).jogadas, avaliacoes),
  analise: ({ partida, avaliacoes, livro }) => construirAnalise(partida, avaliacoes, livro),
};

self.onmessage = ({ data: { conta, dados } }) => {
  try {
    self.postMessage({ resultado: CONTAS[conta](dados) });
  } catch (erro) {
    self.postMessage({ erro: erro.message });
  }
};
