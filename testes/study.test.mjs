import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABERTURAS, PASTAS } from "../web/js/aberturas_estudo.js";
import { jogadasDaAbertura, textoDaJogada } from "../web/js/ecra_study.js";
import { diasSeguidos, escolherSessao, feitosNoDia, listarProblemas, objetivoDoProblema, progressoSeguinte } from "../web/js/estatisticas.js";
import { posicaoSemContadores } from "../web/js/tatica.js";

const livro = JSON.parse(readFileSync(new URL("../web/lib/aberturas.json", import.meta.url)));

test("as aberturas do Study são legais, explicadas e a capa está na teoria", () => {
  assert.equal(new Set(ABERTURAS.map(({ id }) => id)).size, ABERTURAS.length);
  for (const abertura of ABERTURAS) {
    const jogadas = jogadasDaAbertura(abertura);
    assert.ok(abertura.jogadas.every(([, texto]) => texto.length > 0), abertura.nome);
    assert.notEqual(livro[posicaoSemContadores(jogadas[abertura.capa - 1].after)], undefined, abertura.nome);
  }
  for (const { id, capa, grupos } of PASTAS) {
    const daPasta = ABERTURAS.filter(({ pasta }) => pasta === id);
    assert.ok(daPasta.some((abertura) => abertura.id === capa));
    assert.deepEqual(new Set(daPasta.map(({ grupo }) => grupo)), new Set(grupos));
    assert.equal(ABERTURAS.some((abertura) => abertura.id === id), false);
  }
  assert.ok(ABERTURAS.every(({ pasta }) => pasta === undefined || PASTAS.some(({ id }) => id === pasta)));
  assert.match(textoDaJogada(3, "e5"), /^2… e5$/);
});

test("os puzzles juntam os erros dos dois lados e o objetivo depende da posição", () => {
  const jogada = (cor, tipo, vantagem_antes) => ({ cor, tipo, vantagem_antes });
  const partida = {
    cor_minha: "brancas", treino: {},
    analise: { jogadas: [jogada("w", "erro", 50), jogada("b", "grave", 70), jogada("w", "boa", 60), jogada("b", "erro", 3)] },
  };
  assert.deepEqual(listarProblemas([partida]).map(({ indice }) => indice), [0, 1]);
  assert.equal(objetivoDoProblema(90).minimo, 80);
  assert.equal(objetivoDoProblema(10).minimo, 6);
});

const DIA = 24 * 3600 * 1000;
const agora = new Date(2026, 11, 27, 12).getTime();

test("a sessão junta repetições e erros claros, primeiro os meus", () => {
  const partida = (id, dias, jogadas, treino = {}) => ({ id, cor_minha: "brancas", data: (agora - dias * DIA) / 1000, treino, analise: { jogadas } });
  const erro = (cor, motivo, perda) => ({ cor, tipo: "grave", motivo, perda, vantagem_antes: 60 });
  const problemas = listarProblemas([
    partida("nova", 0, [erro("w", "ganho_falhado", 30), erro("b", "ganho_falhado", 35), erro("w", "posicional", 50), erro("w", "peao_perdido", 11)]),
    partida("velha", 30, [erro("w", "peca_sem_defesa", 30), erro("w", "peca_sem_defesa", 20)], { 1: progressoSeguinte(null, false, agora - 2 * DIA) }),
  ]);
  const nomes = (lista) => lista.map(({ partida: { id }, indice }) => `${id}${indice}`);
  assert.deepEqual(nomes(escolherSessao(problemas, agora)), ["velha1", "nova0", "nova1", "velha0"]);
  assert.deepEqual(nomes(escolherSessao(problemas, agora, { tema: "ganhos", quantos: 1 })), ["nova0"]);
});

test("a série de dias não se perde ao repetir um puzzle nem por ainda não ter treinado hoje", () => {
  const primeira = progressoSeguinte(null, false, agora - 2 * DIA);
  const repetido = { progresso: progressoSeguinte(primeira, true, agora - DIA) };
  assert.equal(diasSeguidos([repetido], agora), 2);
  assert.equal(feitosNoDia([repetido], agora), 0);
  assert.equal(diasSeguidos([repetido], agora + 2 * DIA), 0);
});
