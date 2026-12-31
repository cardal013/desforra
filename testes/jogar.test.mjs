import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../web/lib/chess.js";
import { textoDoEstado } from "../web/js/ecra_jogar.js";

function jogadasDe(texto) {
  const jogo = new Chess();
  texto.split(" ").filter(Boolean).forEach((san) => jogo.move(san));
  return jogo.history({ verbose: true });
}

test("o estado do jogo diz quem joga e como acabou", () => {
  assert.equal(textoDoEstado([]), "Jogam as brancas.");
  assert.equal(textoDoEstado(jogadasDe("e4 e5 Qh5 Nc6 Qxf7+")), "Xeque! Jogam as pretas.");
  assert.equal(textoDoEstado(jogadasDe("f3 e5 g4 Qh4#")), "Xeque-mate! Ganham as pretas.");
  assert.match(textoDoEstado(jogadasDe("Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8")), /três vezes/);
});
