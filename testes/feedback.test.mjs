import assert from "node:assert/strict";
import test from "node:test";
import servico, { lerPedido as lerNoServico } from "../servicos/feedback.js";
import { lerPedido as lerNaApp } from "../web/js/feedback.js";

const FEEDBACK = { tipo: "Erro", titulo: " Não\nabre ", texto: "Chamem o @joao", nome: "Rita", versao: "abc", sistema: "Windows 11" };
const enviar = (quem, corpo) => servico.fetch(
  new Request("https://exemplo.dev/", { method: "POST", headers: { "CF-Connecting-IP": quem }, body: corpo }), { CHAVE_DO_GITHUB: "chave" });

function fingirGithub(t, existentes = []) {
  const criados = [];
  t.mock.method(globalThis, "fetch", async (endereco, opcoes = {}) => {
    if (opcoes.method !== "POST") {
      return new Response(JSON.stringify(existentes));
    }
    criados.push(JSON.parse(opcoes.body));
    return new Response(JSON.stringify({ html_url: "https://github.com/x/1" }), { status: 201 });
  });
  return criados;
}

test("o feedback chega ao GitHub sem chamar ninguém", async (t) => {
  const criados = fingirGithub(t);
  assert.equal((await enviar("1", JSON.stringify(FEEDBACK))).status, 200);
  assert.deepEqual(criados, [{ title: "[Erro] Não abre", body: "Chamem o @\u200bjoao\n\n---\nDe: Rita\nDesforra abc · Windows 11" }]);
});

test("não deixa enviar seguidos, nem muitos na mesma hora", async (t) => {
  fingirGithub(t);
  await enviar("2", JSON.stringify(FEEDBACK));
  assert.equal((await enviar("2", JSON.stringify(FEEDBACK))).status, 429);
  t.mock.restoreAll();
  const criados = fingirGithub(t, Array(20).fill({ created_at: new Date().toISOString() }));
  assert.equal((await enviar("3", JSON.stringify(FEEDBACK))).status, 429);
  assert.equal(criados.length, 0);
});

test("um pedido estragado é recusado", async (t) => {
  const criados = fingirGithub(t);
  for (const corpo of ["{", "null", "{}", JSON.stringify({ ...FEEDBACK, tipo: "Outro" }), JSON.stringify({ ...FEEDBACK, texto: " " })]) {
    assert.equal((await enviar("4", corpo)).status, 400);
  }
  assert.equal(criados.length, 0);
});

test("a lista mostra o nome de quem escreveu", () => {
  const { title, body } = lerNoServico(FEEDBACK);
  const doGithub = { title, body, user: { login: "dono" }, created_at: "2026-12-31T10:00:00Z", state: "open", html_url: "" };
  assert.equal(lerNaApp(doGithub).autor, "Rita");
  assert.equal(lerNaApp({ ...doGithub, body: null }).autor, "dono");
});
