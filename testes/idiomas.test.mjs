import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { IDIOMAS, idiomaDoBrowser, t, usarIdioma } from "../web/js/idioma.js";
import { textosDaApp } from "./textos_da_app.mjs";

const lerIdioma = (codigo) => JSON.parse(readFileSync(new URL(`../web/idiomas/${codigo}.json`, import.meta.url), "utf8"));
const valores = (texto) => [...texto.matchAll(/\{\d\}/g)].map(String).sort().join();
const textos = textosDaApp();

for (const codigo of Object.keys(IDIOMAS).filter((outro) => outro !== "pt")) {
  test(`o idioma ${codigo} tem todos os textos, com os mesmos valores`, () => {
    const traducoes = lerIdioma(codigo);
    assert.deepEqual(textos.filter((texto) => !(texto in traducoes)), []);
    assert.deepEqual(Object.keys(traducoes).filter((texto) => !textos.includes(texto)), []);
    assert.deepEqual(textos.filter((texto) => valores(texto) !== valores(traducoes[texto])), []);
  });
}

test("a língua do browser só conta se a app a tiver", () => {
  assert.equal(idiomaDoBrowser(["de-DE", "fr-CA", "en"]), "fr");
  assert.equal(idiomaDoBrowser(["pt-BR"]), "pt");
  assert.equal(idiomaDoBrowser(["ja"]), "en");
});

test("explica uma jogada em inglês, com os valores no sítio", async () => {
  usarIdioma("en", lerIdioma("en"));
  const { explicarJogada } = await import("../web/js/explicacao.js");
  const texto = explicarJogada({
    fenAntes: "r1b1r1k1/ppp2ppp/3b1q2/n3p3/2B1P3/4BN2/PPP2PPP/R2Q1RK1 w - - 0 11", uci: "f3g5", eMinha: true,
    sequenciaMelhor: ["c4b5", "a5c6", "c2c3"], sequenciaResposta: ["a5c4"], vitoriaAntes: 50, vitoriaDepois: 10,
  }).map((linha) => `${linha.titulo}: ${linha.texto}`).join("\n");
  assert.match(texto, /Problem: The reply is .*xc4, which captures the bishop on c4/);
  assert.match(texto, /Best: bishop from c4 to b5/);
  assert.match(texto, /you lose 3 points of material/);
  assert.equal(t("Sem tradução nenhuma {0}", 3), "Sem tradução nenhuma 3");
});
