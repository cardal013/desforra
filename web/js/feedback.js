// O feedback vai para um Worker (servicos/feedback.js), que o publica no GitHub sem a pessoa precisar de conta.
import { t } from "./idioma.js";

const ENDERECO_DO_ENVIO = "https://desforra-feedback.afonso-cardal.workers.dev/";
const ENDERECO_DA_LISTA = "https://api.github.com/repos/cardal013/desforra/issues?state=all&per_page=30";

export const TIPOS_DE_FEEDBACK = ["Melhoria", "Erro", "Dúvida"];

export async function enviarFeedback(feedback) {
  let resposta;
  try {
    resposta = await fetch(ENDERECO_DO_ENVIO, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(feedback) });
  } catch {
    throw new Error(t`Não consegui enviar. Vê a ligação à internet.`);
  }
  const dados = await resposta.json();
  if (!resposta.ok) {
    throw new Error(t(dados.erro));
  }
}

// O que vem da app traz o nome no fim do texto, porque no GitHub aparecem todos com o mesmo autor.
export function lerPedido({ title, body, user, created_at: criadoEm, state, html_url: endereco }) {
  const nomeNaApp = body?.match(/\n---\r?\nDe: (.+?)\r?\nDesforra .*$/)?.[1];
  return { titulo: title, autor: nomeNaApp ?? user.login, endereco, data_s: Date.parse(criadoEm) / 1000, resolvido: state === "closed" };
}

export async function lerFeedback() {
  const resposta = await fetch(ENDERECO_DA_LISTA, { cache: "no-store" });
  if (!resposta.ok) {
    throw new Error(t`Não consegui ler o feedback que já existe. Tenta daqui a bocado.`);
  }
  const pedidos = await resposta.json();
  return pedidos.filter((pedido) => pedido.pull_request === undefined).map(lerPedido);
}
