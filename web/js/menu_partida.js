// O menu do botão direito numa partida da lista.
import { avisar, criar } from "./dom.js";
import { alterarPartida, encontrarPartida } from "./loja.js";
import { abrirGuardar, trocarFavorita } from "./ecra_partidas.js";

const MARGEM = 8;

async function mudar(identificador, mudancas, mensagem) {
  try {
    await alterarPartida(identificador, mudancas);
    avisar(mensagem);
  } catch (erro) {
    avisar(erro.message, true);
  }
}

async function copiar(texto, mensagem) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar(mensagem);
  } catch {
    avisar("O browser não deixou copiar.", true);
  }
}

function abrirMudarNome(identificador) {
  const partida = encontrarPartida(identificador);
  const campo = criar("input", { value: partida.nome, maxlength: 80, placeholder: "Ex.: O meu primeiro brilhante" });
  const guardar = () => {
    const nome = campo.value.trim();
    mudar(identificador, { nome }, nome === "" ? "Nome tirado." : "Nome mudado.");
  };
  const janela = criar("dialog", { onclose: () => janela.remove() },
    criar("form", { method: "dialog", onsubmit: guardar },
      criar("h2", {}, "Mudar o nome da partida"),
      criar("label", {}, "Nome (vazio volta a mostrar só os jogadores)", campo),
      criar("div", { class: "fila" },
        criar("button", { class: "principal" }, "Guardar"),
        criar("button", { type: "button", onclick: () => janela.close() }, "Cancelar"))));
  document.body.append(janela);
  janela.showModal();
  campo.select();
}

function opcoesDaPartida(partida) {
  const { id } = partida;
  const opcoes = [
    ["Abrir análise", () => { location.hash = `#analise/${id}`; }],
    ["Mudar nome…", () => abrirMudarNome(id)],
    [partida.favorita ? "Tirar dos favoritos" : "Pôr nos favoritos", () => trocarFavorita(id)],
    [partida.pasta === "" ? "Guardar numa pasta…" : "Mudar de pasta…", () => abrirGuardar(id)],
  ];
  if (partida.pasta !== "") {
    opcoes.push([`Tirar da pasta "${partida.pasta}"`, () => mudar(id, { pasta: "" }, "Partida tirada da pasta.")]);
  }
  if (partida.url !== "") {
    opcoes.push(["Copiar link", () => copiar(partida.url, "Link copiado.")]);
  }
  opcoes.push(["Copiar PGN", () => copiar(partida.pgn, "PGN copiado.")]);
  return opcoes;
}

export function abrirMenuPartida(evento, identificador) {
  evento.preventDefault();
  const partida = encontrarPartida(identificador);
  const menu = criar("dialog", { class: "menu-partida", "aria-label": "Opções da partida" });
  for (const [texto, acao] of opcoesDaPartida(partida)) {
    menu.append(criar("button", { onclick: () => { menu.close(); acao(); } }, texto));
  }
  const fecharSeForFora = (clique) => {
    if (clique.target === menu) {
      clique.preventDefault();
      menu.close();
    }
  };
  menu.addEventListener("click", fecharSeForFora);
  menu.addEventListener("contextmenu", (clique) => { clique.preventDefault(); menu.close(); });
  menu.addEventListener("close", () => menu.remove());
  menu.addEventListener("keydown", (tecla) => {
    const passo = { ArrowDown: 1, ArrowUp: -1 }[tecla.key];
    if (passo !== undefined) {
      tecla.preventDefault();
      const botoes = [...menu.children];
      const seguinte = botoes.indexOf(document.activeElement) + passo;
      botoes[(seguinte + botoes.length) % botoes.length].focus();
    }
  });

  document.body.append(menu);
  menu.showModal();
  menu.style.left = `${Math.min(evento.clientX, innerWidth - menu.offsetWidth - MARGEM)}px`;
  menu.style.top = `${Math.min(evento.clientY, innerHeight - menu.offsetHeight - MARGEM)}px`;
}
