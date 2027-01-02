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

test("deixar um cavalo ao ataque enquanto se ataca a dama não é brilhante", () => {
  const pgn = `[FEN "r1bqkb1r/pppp1ppp/2n4n/4p2Q/2BPP3/8/PPP2PPP/RNB1K1NR b KQkq - 0 4"]\n[SetUp "1"]\n\n4... g6 *`;
  const avaliacoes = [
    [{ cp: -1, mate: null, pv: ["g7g6"] }, { cp: 111, mate: null, pv: ["d8f6"] }],
    [{ cp: -18, mate: null, pv: ["h5d1"] }],
  ];
  const analise = construirAnalise({ pgn, controlo: "" }, avaliacoes, {});
  assert.equal(analise.jogadas[0].tipo, "grande");
});

// Partidas em que o chess.com deu uma brilhante.
const BRILHANTES_DO_CHESS_COM = [
  ["dar um bispo por peões", "r6r/2pq1pk1/pp2b1p1/n1p1p3/2P1P3/PP1P3P/3BBPPK/1R1Q1R2 b - - 3 23", "23... Bxh3", "e6h3", [-148, -23], -145],
  ["dar um cavalo por peões", "2kr2nr/ppp2ppp/1bn1q3/4P3/1P1P1P2/2P3P1/P6P/RNBQKB1R b KQ - 0 11", "11... Nxd4", "c6d4", [46, 77], 31],
  ["fugir para uma casa onde a peça também se perde", "r1r3k1/1pp3p1/p1npqb1p/1N2p3/2P5/3P1N2/PP3PPP/R2QR1K1 w - - 0 20", "20. Nbd4", "b5c3", [12, -7], 5],
  ["comer um peão com o bispo ao ataque", "1k1r1r2/ppp3p1/4B2p/4p1q1/3bP3/2PP4/PP3P1P/R2Q1R1K b - - 0 16", "16... Rxf2", "d4f2", [-149, -123], -142],
];
for (const [nome, fen, lance, melhor, [primeira, segunda], depois] of BRILHANTES_DO_CHESS_COM) {
  test(`${nome} é brilhante: ${lance}`, () => {
    const pgn = `[FEN "${fen}"]\n[SetUp "1"]\n\n${lance} *`;
    const avaliacoes = [
      [{ cp: primeira, mate: null, pv: [melhor] }, { cp: segunda, mate: null, pv: ["a1a1"] }],
      [{ cp: depois, mate: null, pv: [] }],
    ];
    assert.deepEqual(posicoesComSacrificio(posicoesDaPartida(pgn).jogadas, avaliacoes), [0, 1]);
    assert.equal(construirAnalise({ pgn, controlo: "" }, avaliacoes, {}).jogadas[0].tipo, "brilhante");
  });
}

test("com o jogo ganho, dar a dama só é brilhante se levar a mate", () => {
  const pgn = `[FEN "7r/4kp2/1r1p1q1p/8/8/K7/P1P2PPP/R3R3 b - - 5 27"]\n[SetUp "1"]\n\n27... Qe6 *`;
  const antes = [{ cp: null, mate: -3, pv: ["e7d7"] }, { cp: null, mate: -3, pv: ["f6e6"] }];
  const tipo = (depois) => construirAnalise({ pgn, controlo: "" }, [antes, [{ pv: ["e1e6"], ...depois }]], {}).jogadas[0].tipo;
  assert.equal(tipo({ cp: null, mate: -2 }), "brilhante");
  assert.notEqual(tipo({ cp: -1500, mate: null }), "brilhante");
});

test("dar um bispo para ganhar a dama a quem o comer é brilhante", () => {
  const pgn = `[FEN "3r2k1/4qp2/p6p/6p1/P2b4/3Q4/4BPPP/5RK1 b - - 1 29"]\n[SetUp "1"]\n\n29... Bxf2+ *`;
  const avaliacoes = [
    [{ cp: -606, mate: null, pv: ["d4f2"] }, { cp: -24, mate: null, pv: ["a6a5"] }],
    [{ cp: -575, mate: null, pv: ["g1f2"] }],
  ];
  assert.equal(construirAnalise({ pgn, controlo: "" }, avaliacoes, {}).jogadas[0].tipo, "brilhante");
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
