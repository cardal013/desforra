// Regras de uma posição montada à mão, em que se mexem as duas cores sem haver turnos.
import { Chess } from "../lib/chess.js";
import { posicaoComVezDoAdversario } from "./analise.js";
import { t } from "./idioma.js";

const COLUNAS = "abcdefgh";
const MAXIMO_DE_PECAS_POR_COR = 16;
const NOME_DA_COR = { w: t`brancas`, b: t`pretas` };

// pecas: { e4: "wP" }
export function fenDasPecas(pecas) {
  const linhas = [];
  for (let linha = 8; linha >= 1; linha--) {
    const casas = [...COLUNAS].map((coluna) => pecas[coluna + linha] ?? "").map((peca) => (peca[0] === "b" ? peca[1].toLowerCase() : peca[1] ?? "1"));
    linhas.push(casas.join("").replace(/1+/g, (vazias) => vazias.length));
  }
  const estaEm = (casa, peca) => pecas[casa] === peca;
  const roques = [
    estaEm("e1", "wK") && estaEm("h1", "wR") ? "K" : "", estaEm("e1", "wK") && estaEm("a1", "wR") ? "Q" : "",
    estaEm("e8", "bK") && estaEm("h8", "bR") ? "k" : "", estaEm("e8", "bK") && estaEm("a8", "bR") ? "q" : "",
  ].join("");
  return `${linhas.join("/")} w ${roques || "-"} - 0 1`;
}

export function pecasDoFen(fen) {
  const pecas = {};
  for (const peca of new Chess(fen, { skipValidation: true }).board().flat()) {
    if (peca !== null) {
      pecas[peca.square] = peca.color + peca.type.toUpperCase();
    }
  }
  return pecas;
}

export function rodarPecas(pecas) {
  const rodar = (casa) => COLUNAS[7 - COLUNAS.indexOf(casa[0])] + (9 - Number(casa[1]));
  return Object.fromEntries(Object.entries(pecas).map(([casa, peca]) => [rodar(casa), peca]));
}

export function reiEmXeque(fen, cor) {
  const jogo = new Chess(fen, { skipValidation: true });
  const [rei] = jogo.findPiece({ type: "k", color: cor });
  return jogo.isAttacked(rei, cor === "w" ? "b" : "w");
}

// Porque é que o motor não consegue analisar estas peças, ou null se estiver tudo bem.
export function problemaDasPecas(pecas) {
  for (const cor of ["w", "b"]) {
    const daCor = Object.values(pecas).filter((peca) => peca[0] === cor);
    const reis = daCor.filter((peca) => peca[1] === "K").length;
    if (reis !== 1) {
      return reis === 0 ? t`Falta o rei das ${NOME_DA_COR[cor]}.` : t`As ${NOME_DA_COR[cor]} têm ${reis} reis.`;
    }
    if (daCor.length > MAXIMO_DE_PECAS_POR_COR) {
      return t`As ${NOME_DA_COR[cor]} têm mais de 16 peças.`;
    }
  }
  if (Object.entries(pecas).some(([casa, peca]) => peca[1] === "P" && "18".includes(casa[1]))) {
    return t`Há um peão na primeira ou na última linha.`;
  }
  const fen = fenDasPecas(pecas);
  return reiEmXeque(fen, "w") && reiEmXeque(fen, "b") ? t`Os dois reis estão em xeque ao mesmo tempo.` : null;
}

// A mesma posição com essa cor a jogar, ou null se não puder: com o outro rei em xeque, é ele que responde.
export function comVezDe(fen, cor) {
  if (reiEmXeque(fen, cor === "w" ? "b" : "w")) {
    return null;
  }
  return fen.split(" ")[1] === cor ? fen : posicaoComVezDoAdversario(fen);
}
