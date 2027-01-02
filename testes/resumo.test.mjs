import test from "node:test";
import assert from "node:assert/strict";
import { habitoEntrePartidas } from "../web/js/estatisticas.js";
import { contasDoRating, diaDaPartida, diasComPartidas, errosAPressa, jogoQueFugiu, partidasComRating, resumirDia } from "../web/js/resumo.js";

const segundos = (texto) => new Date(texto).getTime() / 1000;

function jogada(cor, cp, extra = {}) {
  return { cor, cp, mate: null, san: "e4", tipo: "boa", motivo: null, perda: 0, vantagem_antes: 50, gasto: 8, relogio: 200, ...extra };
}

function partida(extra = {}, jogadas = [jogada("w", 0), jogada("b", 0)]) {
  return {
    id: "a", cor_minha: "brancas", resultado: "derrota", motivo: "xeque-mate", controlo: "300", data: segundos("2026-12-27T20:00"),
    analise: { jogadas, precisao: { brancas: 70, pretas: 60 } }, ...extra,
  };
}

test("depois da meia-noite ainda é o mesmo dia de jogo, até às 5h", () => {
  assert.equal(diaDaPartida({ data: segundos("2026-12-28T00:30") }), "2026-12-27");
  assert.equal(diaDaPartida({ data: segundos("2026-12-28T05:01") }), "2026-12-28");
  assert.deepEqual(diasComPartidas([{ data: segundos("2026-12-27T20:00") }, { data: segundos("2026-12-28T00:30") }, { data: segundos("2026-12-28T15:00") }]), ["2026-12-28", "2026-12-27"]);
});

test("um jogo ganho que se perde aponta a jogada que mais custou", () => {
  const perdida = partida({}, [jogada("w", 900), jogada("b", 900), jogada("w", -900, { san: "Qf8+", tipo: "grave", perda: 90, vantagem_antes: 96 }), jogada("b", -900)]);
  const jogo = jogoQueFugiu(perdida);
  assert.equal(jogo.jogada.san, "Qf8+");
  assert.equal(jogo.indice, 2);
  assert.equal(jogoQueFugiu({ ...perdida, resultado: "vitoria" }), null);
  assert.equal(jogoQueFugiu(partida()), null);
});

test("perder no tempo com o jogo ganho é culpa do relógio, não da jogada", () => {
  const jogo = jogoQueFugiu(partida({ motivo: "tempo" }, [jogada("w", 900), jogada("b", 900)]));
  assert.equal(jogo.noTempo, true);
});

test("só conta à pressa quem errou depressa e ainda tinha tempo", () => {
  const erro = { tipo: "erro", perda: 15 };
  const uma = partida({}, [jogada("w", 0, { ...erro, gasto: 2 }), jogada("b", 0, { ...erro, gasto: 2 }), jogada("w", 0, { ...erro, gasto: 2, relogio: 20 }), jogada("w", 0, { ...erro, gasto: 30 })]);
  assert.equal(errosAPressa(uma).length, 1);
});

test("o resumo aguenta partidas por analisar e escolhe só um treino", () => {
  const resumo = resumirDia([partida({ analise: null, motivo: "tempo" }), partida({ id: "b", resultado: "vitoria" })], "2026-12-27");
  assert.equal(resumo.porAnalisar, 1);
  assert.deepEqual([resumo.vitorias, resumo.derrotas], [1, 1]);
  assert.equal(resumo.treino.chave, "relogio");
  assert.equal(resumirDia([partida({ resultado: "vitoria" })], "2026-12-27").treino, null);
});

test("o resumo só leva partidas com rating, e pelo rating quando ainda não se sabe", () => {
  const partidas = [
    { id: "conta", origem: "chess.com", conta_para_rating: true }, { id: "amigavel", origem: "chess.com", conta_para_rating: false },
    { id: "mexeu", origem: "chess.com", conta_para_rating: null }, { id: "parado", origem: "chess.com", conta_para_rating: null },
    { id: "colada", origem: "pgn", conta_para_rating: null },
  ];
  const variacoes = new Map([["conta", 0], ["amigavel", 0], ["mexeu", -8], ["parado", 0]]);
  assert.deepEqual(partidasComRating(partidas, variacoes).map(({ id }) => id), ["conta", "mexeu"]);
});

test("as médias do rating são por partida, por vitória e por derrota", () => {
  const partidas = [["a", "vitoria"], ["b", "vitoria"], ["c", "vitoria"], ["d", "derrota"], ["primeira", "vitoria"]].map(([id, resultado]) => ({ id, resultado }));
  const variacoes = new Map([["a", 8], ["b", 9], ["c", 7], ["d", -8]]);
  assert.deepEqual(contasDoRating(partidas, variacoes), { total: 16, porPartida: 4, porVitoria: 8, porDerrota: -8 });
  assert.equal(contasDoRating(partidas.slice(0, 1), variacoes).porDerrota, null);
});

test("o hábito entre partidas só conta as seguidas e precisa de muitas", () => {
  const seguidas = (resultados) => resultados.map((resultado, i) => ({ resultado, data: i * 600 }));
  const perdeDepoisDeGanhar = Array.from({ length: 44 }, (_, i) => (i % 2 === 0 ? "vitoria" : "derrota"));
  assert.deepEqual(habitoEntrePartidas(seguidas(perdeDepoisDeGanhar)), { depoisDe: "vitoria", pontos: 0 });
  assert.equal(habitoEntrePartidas(seguidas(perdeDepoisDeGanhar.slice(0, 20))), null);
  assert.equal(habitoEntrePartidas(perdeDepoisDeGanhar.map((resultado, i) => ({ resultado, data: i * 7200 }))), null);
});
