import test from "node:test";
import assert from "node:assert/strict";
import { comVezDe, fenDasPecas, pecasDoFen, problemaDasPecas, rodarPecas } from "../web/js/posicao_livre.js";
import { lerTabuleiro } from "../web/js/ler_tabuleiro.js";

const INICIO = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

test("as peças passam a FEN e voltam iguais", () => {
  assert.equal(fenDasPecas(pecasDoFen(INICIO)), INICIO);
  const reis = { e1: "wK", a1: "wR", g8: "bK" };
  assert.equal(fenDasPecas(reis), "6k1/8/8/8/8/8/8/R3K3 w Q - 0 1");
  assert.deepEqual(rodarPecas(reis), { d8: "wK", h8: "wR", b1: "bK" });
});

test("diz o que impede a análise", () => {
  assert.equal(problemaDasPecas(pecasDoFen(INICIO)), null);
  assert.match(problemaDasPecas({ e1: "wK" }), /Falta o rei das pretas/);
  assert.match(problemaDasPecas({ e1: "wK", a1: "wK", e8: "bK" }), /2 reis/);
  assert.match(problemaDasPecas({ e1: "wK", e8: "bK", a8: "wP" }), /peão/);
  assert.match(problemaDasPecas({ e1: "wK", e2: "bK" }), /xeque ao mesmo tempo/);
});

test("as duas cores podem jogar, menos quando o outro rei está em xeque", () => {
  assert.equal(comVezDe(INICIO, "w"), INICIO);
  assert.match(comVezDe(INICIO, "b"), / b KQkq - /);
  const pretasEmXeque = "4k3/8/8/8/8/8/8/K3R3 w - - 0 1";
  assert.equal(comVezDe(pretasEmXeque, "w"), null);
  assert.match(comVezDe(pretasEmXeque, "b"), / b /);
});

test("numa imagem sem tabuleiro não inventa nenhum", () => {
  const imagem = { width: 200, height: 160, data: new Uint8ClampedArray(200 * 160 * 4).fill(90) };
  assert.equal(lerTabuleiro(imagem, []), null);
});
