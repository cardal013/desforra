import test from "node:test";
import assert from "node:assert/strict";
import { nivelJogado } from "../web/js/nivel.js";

test("jogar como é normal dá o próprio rating, e jogar melhor dá mais", () => {
  const nivelNormal = nivelJogado(66.6, 400, 30);
  assert.ok(Math.abs(nivelNormal - 400) <= 100);
  assert.ok(nivelJogado(80, 400, 30) > nivelNormal);
  assert.ok(nivelJogado(58, 400, 30) < nivelNormal);
  assert.ok(nivelJogado(50, 400, 30) < nivelJogado(58, 400, 30));
});

test("o nível tem limites e não se inventa quando faltam dados", () => {
  assert.equal(nivelJogado(5, 400, 30), 100);
  assert.equal(nivelJogado(100, 3200, 30), 3000);
  assert.equal(nivelJogado(80, null, 30), null);
  assert.equal(nivelJogado(null, 400, 30), null);
  assert.equal(nivelJogado(95, 400, 6), null);
});
