// Procura versões novas da app no GitHub e instala-as quando a pessoa aceita.
import { avisar, criar } from "./dom.js";
import { pedir } from "./loja.js";
import { t } from "./idioma.js";

const MS_ENTRE_PROCURAS = 60 * 60_000;
const MS_ENTRE_TENTATIVAS = 500;
const TENTATIVAS_ATE_DESISTIR = 60;
const MAXIMO_DE_NOVIDADES = 6;

const botao = document.getElementById("atualizar-app");
let emCurso = false;
let jaPerguntou = false;
let novidades = [];

export function aAtualizar() {
  return emCurso;
}

async function esperarPeloServidorNovo() {
  for (let i = 0; i < TENTATIVAS_ATE_DESISTIR; i++) {
    await new Promise((resolver) => setTimeout(resolver, MS_ENTRE_TENTATIVAS));
    try {
      const { versao, versao_ao_arrancar: aoArrancar } = await pedir("GET", "/api/vivo");
      if (versao === aoArrancar) {
        return;
      }
    } catch {
      // Entre um servidor e o outro não há resposta.
    }
  }
  throw new Error(t`A app foi atualizada, mas não voltou a arrancar. Fecha a janela e abre-a outra vez.`);
}

function perguntar() {
  const instalar = criar("button", { class: "principal", onclick: atualizar }, t`Atualizar agora`);
  const depois = criar("button", { onclick: () => janela.close() }, t`Depois`);
  const aMais = novidades.length - MAXIMO_DE_NOVIDADES;
  const janela = criar("dialog", { "aria-label": t`Atualização`, onclose: () => janela.remove(), oncancel: (evento) => { if (emCurso) { evento.preventDefault(); } } },
    criar("h1", {}, t`Há uma versão nova da Desforra`),
    criar("ul", { class: "novidades" }, novidades.slice(0, MAXIMO_DE_NOVIDADES).map((novidade) => criar("li", {}, novidade)),
      aMais > 0 ? criar("li", { class: "fraco" }, t`e mais ${aMais}`) : null),
    criar("p", { class: "fraco" }, t`Demora uns segundos. As tuas partidas ficam como estão.`),
    criar("div", { class: "fila" }, instalar, depois));

  async function atualizar() {
    emCurso = true;
    instalar.disabled = true;
    depois.disabled = true;
    instalar.textContent = t`A atualizar…`;
    try {
      await pedir("POST", "/api/atualizar", {});
      await esperarPeloServidorNovo();
      location.reload();
    } catch (erro) {
      emCurso = false;
      janela.close();
      avisar(erro.message, true);
    }
  }

  document.body.append(janela);
  janela.showModal();
}

// Sem internet não há nada a avisar: volta a procurar daí a uma hora.
async function procurar() {
  try {
    ({ novidades } = await pedir("GET", "/api/atualizacao"));
  } catch {
    return;
  }
  botao.hidden = novidades.length === 0;
  const podePerguntar = document.querySelector("dialog[open]") === null;
  if (novidades.length > 0 && !jaPerguntou && podePerguntar) {
    jaPerguntou = true;
    perguntar();
  }
}

export function vigiarAtualizacoes() {
  botao.addEventListener("click", perguntar);
  procurar();
  setInterval(procurar, MS_ENTRE_PROCURAS);
}
