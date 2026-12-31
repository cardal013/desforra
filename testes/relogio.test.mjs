import test from "node:test";
import assert from "node:assert/strict";
import { construirAnalise, posicoesDaPartida } from "../web/js/analise.js";
import { Chess } from "../web/lib/chess.js";

test("o tempo gasto conta com o incremento e o apuro com o relógio antes da jogada", () => {
  const relogios = ["0:01:02", "0:01:01.5", "0:01:00", "0:00:09", "0:00:59", "0:00:08"];
  const jogadas = ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"];
  const pgn = jogadas.map((san, i) => `${i % 2 === 0 ? `${i / 2 + 1}. ` : `${(i + 1) / 2}... `}${san} {[%clk ${relogios[i]}]}`).join(" ") + " *";
  const { fens } = posicoesDaPartida(pgn);
  const avaliacoes = fens.map((fen) => [{ cp: 0, mate: null, pv: [new Chess(fen).moves({ verbose: true })[0].lan] }]);
  const analise = construirAnalise({ pgn, controlo: "60+2" }, avaliacoes, {});
  assert.deepEqual(analise.jogadas.map((jogada) => jogada.gasto), [0, 0.5, 4, 54.5, 3, 3]);
  assert.deepEqual(analise.jogadas.map((jogada) => jogada.ritmo), ["apressada", "apressada", "normal", "normal", "apressada", "apuro"]);
});
