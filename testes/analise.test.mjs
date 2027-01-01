import test from "node:test";
import assert from "node:assert/strict";
import { ganhoDaTroca, maiorGanhoPorCaptura, materialGanho, vantagemDeMaterial } from "../web/js/tatica.js";
import { construirAnalise, posicoesComSacrificio, posicoesDaPartida, precisaoDaJogada, vitoriaBrancas, avaliacaoDePosicaoAcabada } from "../web/js/analise.js";
import { lerLinhaInfo } from "../web/js/motor.js";
import { diaDe, progressoSeguinte, calcularPadroes, listarProblemas } from "../web/js/estatisticas.js";

test("a probabilidade de vitória é simétrica e o mate vale tudo", () => {
  assert.equal(vitoriaBrancas({ cp: 0, mate: null }), 50);
  assert.equal(vitoriaBrancas({ cp: null, mate: -3 }), 0);
  const soma = vitoriaBrancas({ cp: 150, mate: null }) + vitoriaBrancas({ cp: -150, mate: null });
  assert.ok(Math.abs(soma - 100) < 1e-9);
  assert.ok(precisaoDaJogada(0) > 99.9);
});

test("a troca conta com a recaptura", () => {
  assert.equal(ganhoDaTroca("4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1", "d5"), 3);
  assert.equal(ganhoDaTroca("4k3/8/2p5/3n4/8/8/8/3QK3 w - - 0 1", "d5"), 0);
  assert.equal(maiorGanhoPorCaptura("4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1"), 9);
  assert.equal(materialGanho("4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1", ["e4d5"], 6), 3);
});

test("a avaliação do motor passa para o lado das brancas", () => {
  const linha = lerLinhaInfo("info depth 14 seldepth 20 multipv 2 score cp 35 nodes 1 pv e7e5 g1f3", false);
  assert.deepEqual(linha, { numero: 2, profundidade: 14, cp: -35, mate: null, pv: ["e7e5", "g1f3"] });
  assert.equal(lerLinhaInfo("info depth 14 score cp 35 lowerbound pv e7e5", true), null);
});

const partida = {
  pgn: `[Result "1-0"]\n\n1. e4 {[%clk 0:03:00]} e5 {[%clk 0:03:00]} 2. Qh5 {[%clk 0:02:58]} Nc6 {[%clk 0:02:55]} 3. Bc4 {[%clk 0:02:57]} Nf6 {[%clk 0:02:54]} 4. Qxf7# {[%clk 0:02:56]} 1-0`,
  controlo: "180", cor_minha: "pretas", resultado: "derrota", treino: {},
};

function analisarMatePastor() {
  const { fens } = posicoesDaPartida(partida.pgn);
  const cp = (valor, ...pv) => [{ cp: valor, mate: null, pv }];
  const avaliacoes = [
    cp(20, "e2e4"), cp(20, "e7e5"), cp(20, "g1f3"), cp(-20, "b8c6"), cp(-20, "g1f3"), cp(-30, "g7g6"),
    [{ cp: null, mate: 1, pv: ["h5f7"] }], avaliacaoDePosicaoAcabada(fens[7]),
  ];
  return construirAnalise(partida, avaliacoes, {});
}

test("o mate do pastor: Cf6 é erro grave por deixar dar mate", () => {
  const analise = analisarMatePastor();
  assert.equal(analise.jogadas[5].tipo, "grave");
  assert.equal(analise.jogadas[5].motivo, "mate_permitido");
  assert.equal(analise.jogadas[5].ritmo, "apressada");
  assert.equal(analise.jogadas[6].tipo, "melhor");
  assert.ok(analise.precisao.brancas > analise.precisao.pretas);
});

test("os padrões e os problemas saem dos meus erros", () => {
  const analisada = { ...partida, analise: analisarMatePastor() };
  const padroes = calcularPadroes([analisada]);
  assert.equal(padroes.numeroErros, 1);
  assert.equal(padroes.motivos[0].chave, "mate_permitido");
  assert.equal(listarProblemas([analisada])[0].indice, 5);
});

test("a repetição afasta-se quando acerto e volta ao início quando falho", () => {
  const dia = 24 * 3600 * 1000;
  const primeira = progressoSeguinte(null, true, 0);
  assert.equal(primeira.proxima_em, dia);
  const segunda = progressoSeguinte(primeira, true, 0);
  assert.equal(segunda.proxima_em, 3 * dia);
  assert.deepEqual(progressoSeguinte(segunda, false, 0), { nivel: 0, visto_em: 0, proxima_em: dia, dias: [diaDe(0)] });
});

test("dar um cavalo e recuperar quase todo o material não chega a ser brilhante", () => {
  const pgn = `[FEN "2kr2nr/ppp2ppp/1bn1q3/4P3/1P1P1P2/2P3P1/P6P/RNBQKB1R b KQ - 0 11"]\n[SetUp "1"]\n\n11... Nxd4 *`;
  const avaliacoes = [
    [{ cp: 12, mate: null, pv: ["c6d4"] }, { cp: 140, mate: null, pv: ["g8e7"] }],
    [{ cp: 25, mate: null, pv: ["f1g2"] }],
  ];
  const analise = construirAnalise({ pgn, controlo: "" }, avaliacoes, {});
  assert.notEqual(analise.jogadas[0].tipo, "brilhante");
});

test("deixar um cavalo ao ataque enquanto se ataca a dama não é brilhante", () => {
  const pgn = `[FEN "r1bqkb1r/pppp1ppp/2n4n/4p2Q/2BPP3/8/PPP2PPP/RNB1K1NR b KQkq - 0 4"]\n[SetUp "1"]\n\n4... g6 *`;
  const avaliacoes = [
    [{ cp: -1, mate: null, pv: ["g7g6"] }, { cp: 111, mate: null, pv: ["d8f6"] }],
    [{ cp: -18, mate: null, pv: ["h5d1"] }],
  ];
  const analise = construirAnalise({ pgn, controlo: "" }, avaliacoes, {});
  assert.equal(analise.jogadas[0].tipo, "grande");
});

test("fugir com uma peça para outra casa onde a podem comer não é brilhante", () => {
  const pgn = `[FEN "r1r3k1/1pp3p1/p1n1qb1p/1N2p3/2P5/3P1N2/PP3PPP/R2QR1K1 w - - 0 20"]\n[SetUp "1"]\n\n20. Nbd4 *`;
  const avaliacoes = [
    [{ cp: 18, mate: null, pv: ["b5c3"] }, { cp: 2, mate: null, pv: ["b5d4"] }],
    [{ cp: -7, mate: null, pv: ["c6d4"] }],
  ];
  assert.notEqual(construirAnalise({ pgn, controlo: "" }, avaliacoes, {}).jogadas[0].tipo, "brilhante");
});

test("dar um bispo para ganhar a dama a quem o comer é brilhante", () => {
  const pgn = `[FEN "3r2k1/4qp2/p6p/6p1/P2b4/3Q4/4BPPP/5RK1 b - - 1 29"]\n[SetUp "1"]\n\n29... Bxf2+ *`;
  const avaliacoes = [
    [{ cp: -606, mate: null, pv: ["d4f2"] }, { cp: -24, mate: null, pv: ["a6a5"] }],
    [{ cp: -575, mate: null, pv: ["g1f2"] }],
  ];
  assert.equal(construirAnalise({ pgn, controlo: "" }, avaliacoes, {}).jogadas[0].tipo, "brilhante");
});

test("dar um bispo por peões só é brilhante se for a única jogada boa e deixar em vantagem", () => {
  const pgn = `[FEN "r6r/2pq1pk1/pp2b1p1/n1p1p3/2P1P3/PP1P3P/3BBPPK/1R1Q1R2 b - - 3 23"]\n[SetUp "1"]\n\n23... Bxh3 *`;
  const tipo = (cp, segunda) => {
    const antes = [{ cp, mate: null, pv: ["e6h3"] }, { cp: segunda, mate: null, pv: ["a5c6"] }];
    const depois = [{ cp, mate: null, pv: ["f1h1"] }];
    return construirAnalise({ pgn, controlo: "" }, [antes, depois], {}).jogadas[0].tipo;
  };
  assert.equal(tipo(-148, -23), "brilhante");
  assert.equal(tipo(-148, -90), "melhor");
  assert.notEqual(tipo(0, 140), "brilhante");
});

test("deixar o cavalo ao ataque para fazer a melhor jogada é brilhante, mas só se for a melhor", () => {
  const pgn = `[FEN "r2qkbnr/ppp1pppp/8/1N1p1b2/3P1B2/4PN2/PP2KPPP/n2Q1B1R b kq - 1 7"]\n[SetUp "1"]\n\n7... Rc8 *`;
  const linhas = [{ cp: -495, mate: null, pv: ["a8c8"] }, { cp: -348, mate: null, pv: ["e7e5"] }];
  const depois = [{ cp: -480, mate: null, pv: ["b5a7"] }];
  const tipo = (antes) => construirAnalise({ pgn, controlo: "" }, [antes, depois], {}).jogadas[0].tipo;
  assert.equal(tipo(linhas), "brilhante");
  assert.notEqual(tipo([...linhas].reverse()), "brilhante");
});

test("procurar sacrifícios aguenta posições em xeque", () => {
  const pgn = "1. e4 e5 2. Nf3 d6 3. Bb5+ Bd7 4. Bxd7+ Qxd7 *";
  const { jogadas, fens } = posicoesDaPartida(pgn);
  const avaliacoes = fens.map(() => [{ cp: 0, mate: null, pv: [] }]);
  assert.deepEqual(posicoesComSacrificio(jogadas, avaliacoes), []);
});

test("um sacrifício é confirmado antes e depois da jogada", () => {
  const pgn = "1. e4 e5 2. Nf3 Nc6 3. Nxe5 *";
  const { jogadas, fens } = posicoesDaPartida(pgn);
  const avaliacoes = fens.map(() => [{ cp: 0, mate: null, pv: [] }]);
  assert.deepEqual(posicoesComSacrificio(jogadas, avaliacoes), [4, 5]);
});

test("a vantagem de material conta para o lado das brancas", () => {
  assert.equal(vantagemDeMaterial("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"), 0);
  assert.equal(vantagemDeMaterial("4k3/8/8/8/8/8/P7/R3K3 w - - 0 1"), 6);
  assert.equal(vantagemDeMaterial("3qk3/8/8/8/8/8/P7/R3K3 w - - 0 1"), -3);
});
