import test from "node:test";
import assert from "node:assert/strict";
import { explicarJogada, efeitosDaJogada } from "../web/js/explicacao.js";
import { jogarUci } from "../web/js/tatica.js";
import { Chess } from "../web/lib/chess.js";

const efeitos = (fen, uci) => efeitosDaJogada(jogarUci(new Chess(fen), uci));
const texto = (dados) => explicarJogada(dados).map((linha) => `${linha.titulo}: ${linha.texto}`).join("\n");

test("diz que peça ficou por salvar e quanto custou", () => {
  const explicacao = texto({
    fenAntes: "r1b1r1k1/ppp2ppp/3b1q2/n3p3/2B1P3/4BN2/PPP2PPP/R2Q1RK1 w - - 0 11", uci: "f3g5", eMinha: true,
    sequenciaMelhor: ["c4b5", "a5c6", "c2c3"], sequenciaResposta: ["a5c4"], vitoriaAntes: 50, vitoriaDepois: 10,
  });
  assert.match(explicacao, /Problema: Ele responde .*xc4, que come o bispo de c4/);
  assert.match(explicacao, /O bispo já estava atacado e ficou por salvar/);
  assert.match(explicacao, /Melhor: bispo de c4 para b5 \(.*b5\)\. Assim ataca a torre de e8/);
  assert.match(explicacao, /perdes 3 pontos de material/);
  assert.match(explicacao, /50% → 10%/);
});

test("avisa do mate, mesmo sem saber a resposta", () => {
  const dados = {
    fenAntes: "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3", uci: "g8f6", eMinha: true,
    sequenciaMelhor: ["g7g6"], vitoriaAntes: 47, vitoriaDepois: 0, mateDepois: -1,
  };
  assert.match(texto({ ...dados, sequenciaResposta: ["h5f7"] }), /Levas mate já na jogada seguinte, a começar por .*xf7#/);
  assert.match(texto({ ...dados, sequenciaResposta: [] }), /Levas mate já na jogada seguinte\./);
});

test("numa partida de outras pessoas não trata ninguém por tu", () => {
  const explicacao = texto({
    fenAntes: "r1b1r1k1/ppp2ppp/3b1q2/n3p3/2B1P3/4BN2/PPP2PPP/R2Q1RK1 w - - 0 11", uci: "f3g5", eMinha: true, deOutros: true,
    sequenciaMelhor: ["c4b5", "a5c6", "c2c3"], sequenciaResposta: ["a5c4"], vitoriaAntes: 50, vitoriaDepois: 10,
  });
  assert.match(explicacao, /Problema: A resposta é .*xc4/);
  assert.match(explicacao, /Contas: perde 3 pontos/);
  assert.match(explicacao, /vitória de quem jogou/);
});

test("a melhor jogada não tem problema nenhum", () => {
  const explicacao = texto({
    fenAntes: "r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3", uci: "e5d4", eMinha: true,
    sequenciaMelhor: ["e5d4"], sequenciaResposta: ["f3d4"], vitoriaAntes: 47, vitoriaDepois: 47,
  });
  assert.doesNotMatch(explicacao, /Problema|Contas/);
});

test("reconhece cravadas, ataques duplos, trocas e roque", () => {
  assert.ok(efeitos("rnbqkb1r/pppp1ppp/5n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R b KQkq - 0 5", "f8b4").includes("crava o cavalo de c3 ao rei"));
  assert.deepEqual(efeitos("r1b1kb1r/ppppqppp/7n/8/2BpP3/2NP4/PPP2PPP/R1BQK2R w KQkq - 0 7", "c3d5"), ["ataca ao mesmo tempo a dama de e7 e o peão de c7", "tira o cavalo do ataque"]);
  assert.equal(efeitos("r1bqkbnr/ppp2ppp/2n5/4p3/4P3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 5", "d1d8")[0], "troca as damas");
  assert.equal(efeitos("r1bq1rk1/ppp2pbp/5p2/3P4/3Q4/2N5/PPP2PPP/2KR1B1R b - - 1 10", "f6f5")[0], "abre caminho ao bispo de g7, que passa a atacar a dama de d4");
  assert.doesNotThrow(() => efeitos("r3kbnr/pp2nppp/3p4/2pPp3/4P3/4BN2/PqP2PPP/R2Q1RK1 b kq - 1 11", "e8c8"));
});
