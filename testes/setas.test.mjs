import test from "node:test";
import assert from "node:assert/strict";
import { completarSetas, pontosDaSeta, prepararSetaAtual } from "../web/js/setas.js";

const temPonto = (pontos, x, y) => pontos.some((ponto) => ponto[0] === x && ponto[1] === y);

test("a seta do cavalo anda duas casas e depois dobra", () => {
  const pontos = pontosDaSeta("g1", "f3", "white");
  assert.equal(pontos.length, 9);
  assert.ok(temPonto(pontos, -100, -200));
  assert.ok(temPonto(pontos, 11, -211));
});

test("o cavalo que anda mais para o lado dobra no fim", () => {
  const pontos = pontosDaSeta("g1", "e2", "white");
  assert.ok(temPonto(pontos, -200, -100));
  assert.ok(temPonto(pontos, -211, 11));
});

test("com o tabuleiro virado, a seta vira também", () => {
  assert.ok(temPonto(pontosDaSeta("g8", "f6", "black"), 100, -200));
});

test("as outras setas são a direito", () => {
  const pontos = pontosDaSeta("e2", "e4", "white");
  assert.equal(pontos.length, 7);
  assert.ok(temPonto(pontos, 0, -200));
});

test("sem destino é um círculo; com destino passa a seta", () => {
  const atual = { orig: "g1", brush: "green" };
  prepararSetaAtual(atual, "white");
  assert.equal(atual.brush, "circulo-green");
  assert.equal(atual.customSvg, undefined);
  atual.dest = "f3";
  assert.equal(atual.brush, "seta-green");
  const guardada = { orig: "g1", dest: "f3", brush: atual.brush };
  completarSetas([guardada], "white");
  assert.deepEqual(guardada.customSvg, atual.customSvg);
});
