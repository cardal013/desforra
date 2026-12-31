import test from "node:test";
import assert from "node:assert/strict";
import { juntarJogada } from "../web/js/tentativas.js";

const jogada = (uci) => ({ uci });
const lidas = (tentativas) => tentativas.map(({ indice, jogadas }) => `${indice}:${jogadas.map(({ uci }) => uci).join(" ")}`);

test("continuar aumenta a tentativa, mudar a meio abre outra e repetir não duplica", () => {
  const tentativas = [];
  const primeira = juntarJogada(tentativas, null, 4, [], jogada("a"));
  juntarJogada(tentativas, primeira, 4, [primeira.jogadas[0]], jogada("b"));
  assert.deepEqual(lidas(tentativas), ["4:a b"]);

  const segunda = juntarJogada(tentativas, primeira, 4, [primeira.jogadas[0]], jogada("c"));
  assert.deepEqual(lidas(tentativas), ["4:a b", "4:a c"]);
  assert.equal(segunda.jogadas[0], primeira.jogadas[0]);

  assert.equal(juntarJogada(tentativas, null, 4, [], jogada("a")), primeira);
  juntarJogada(tentativas, null, 5, [], jogada("a"));
  assert.deepEqual(lidas(tentativas), ["4:a b", "4:a c", "5:a"]);
});
