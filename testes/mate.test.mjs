import assert from "node:assert/strict";
import test from "node:test";
import { jogadasDoMate, procurarMate } from "../web/js/mate.js";

// Mate em 2 das brancas com duas torres: 1. Ra7 Kg8 2. Rb8#
const FEN = "7k/8/8/8/8/8/R7/1R5K w - - 0 1";
const LINHA = ["a2a7", "h8g8", "b1b8"];
const semMotor = () => assert.fail("não era preciso o motor");

test("a linha completa serve sem voltar ao motor", async () => {
  assert.deepEqual(await procurarMate(FEN, { mate: 2, pv: LINHA }, semMotor), LINHA);
});

test("uma linha cortada continua de onde parou", async () => {
  const pedidos = [];
  const procurar = async (fen) => {
    pedidos.push(fen);
    return { mate: 1, pv: LINHA.slice(1) };
  };
  assert.deepEqual(await procurarMate(FEN, { mate: 2, pv: LINHA.slice(0, 1) }, procurar), LINHA);
  assert.equal(pedidos.length, 1);
  assert.match(pedidos[0], /^7k\/R7/);
});

test("sem mate não inventa jogadas", async () => {
  assert.equal(await procurarMate(FEN, undefined, async () => ({ mate: null, cp: 500, pv: ["a2a7"] })), null);
});

test("o mate conta para trás e é sempre da mesma cor", () => {
  const jogadas = jogadasDoMate(FEN, LINHA);
  assert.deepEqual(jogadas.map((jogada) => jogada.san), ["Ra7", "Kg8", "Rb8#"]);
  assert.deepEqual(jogadas.map((jogada) => jogada.linhaDoMate.mate), [1, 1, 1]);
  assert.deepEqual(jogadas.map((jogada) => jogada.linhaDoMate.acabou), [false, false, true]);
});

test("quando joga primeiro quem perde, o mate é da outra cor", () => {
  const depoisDeRa7 = "7k/R7/8/8/8/8/8/1R5K b - - 1 1";
  assert.deepEqual(jogadasDoMate(depoisDeRa7, LINHA.slice(1)).map((jogada) => jogada.linhaDoMate.mate), [1, 1]);
});
