import test from "node:test";
import assert from "node:assert/strict";
import { variacoesDeRating } from "../web/js/ecra_partidas.js";

function partida(id, data, ritmo, rating, origem = "chess.com") {
  return { id, data, ritmo, origem, cor_minha: "pretas", brancas: { rating: 900 }, pretas: { rating } };
}

test("a variação do rating compara com a partida anterior do mesmo ritmo", () => {
  const partidas = [
    partida("c", 30, "blitz", 392), partida("bullet", 25, "bullet", 475), partida("pgn", 22, "blitz", 1500, "pgn"),
    partida("b", 20, "blitz", 400), partida("sem", 15, "blitz", null), partida("a", 10, "blitz", 391),
  ];
  assert.deepEqual([...variacoesDeRating(partidas)], [["b", 9], ["c", -8]]);
  assert.equal(partidas[0].id, "c");
});
