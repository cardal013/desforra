import { criar, avisar } from "./dom.js";
import { loja, importarPartidas, pedir } from "./loja.js";
import { IDIOMAS, idiomaAtual, t } from "./idioma.js";

const MESES_A_IR_BUSCAR = 2;

// A app volta a abrir na língua nova, porque os textos são escolhidos ao arrancar.
function criarEscolhaDeIdioma() {
  const escolha = criar("select", { onchange: mudar }, Object.entries(IDIOMAS).map(([codigo, nome]) => criar("option", { value: codigo }, nome)));
  escolha.value = idiomaAtual();

  async function mudar() {
    try {
      await pedir("POST", "/api/definicoes", { idioma: escolha.value });
      location.reload();
    } catch (erro) {
      escolha.value = idiomaAtual();
      avisar(erro.message, true);
    }
  }
  return criar("label", {}, t`Língua`, escolha);
}

// Serve as Definições e a pergunta da primeira vez. aoGuardar corre assim que o nome é aceite.
function criarFormulario(textoDoBotao, aoGuardar, ...extras) {
  const chesscom = criar("input", { value: loja.definicoes.utilizador_chesscom, autocomplete: "off", spellcheck: "false", maxlength: 40 });
  const lichess = criar("input", { value: loja.definicoes.utilizador_lichess, autocomplete: "off", spellcheck: "false", maxlength: 40 });
  const botao = criar("button", { class: "principal" }, textoDoBotao);
  const erroNoNome = criar("p", { class: "erro-no-nome", role: "alert", hidden: true });

  async function guardar(evento) {
    evento.preventDefault();
    erroNoNome.hidden = true;
    if (chesscom.value.trim() === "" && lichess.value.trim() === "") {
      erroNoNome.textContent = t`Escreve pelo menos um dos nomes.`;
      erroNoNome.hidden = false;
      return;
    }
    botao.disabled = true;
    botao.textContent = t`A confirmar o nome…`;
    try {
      loja.definicoes = await pedir("POST", "/api/definicoes", { utilizador_chesscom: chesscom.value, utilizador_lichess: lichess.value });
      aoGuardar();
      irBuscarPartidas();
    } catch (erro) {
      erroNoNome.textContent = erro.message;
      erroNoNome.hidden = false;
    }
    botao.disabled = false;
    botao.textContent = textoDoBotao;
  }

  const formulario = criar("form", { class: "definicoes", onsubmit: guardar },
    criar("label", {}, t`O teu nome de utilizador no chess.com`, chesscom),
    criar("label", {}, t`O teu nome de utilizador no Lichess (se tiveres)`, lichess),
    criar("p", { class: "fraco", estilo: { margin: 0 } }, t`Não é preciso palavra-passe: as partidas são públicas.`),
    erroNoNome,
    criar("div", { class: "fila" }, botao, extras));
  return { formulario, chesscom };
}

async function irBuscarPartidas() {
  avisar(t`A ir buscar as tuas partidas…`);
  try {
    const { novas } = await importarPartidas(MESES_A_IR_BUSCAR);
    avisar(novas.length === 0 ? t`Não há partidas novas.` : t`${novas.length} partidas novas. Estão a ser analisadas, da mais recente para a mais antiga.`);
  } catch (erro) {
    avisar(erro.message, true);
  }
}

export function ecraDefinicoes(raiz) {
  const { formulario, chesscom } = criarFormulario(t`Guardar e ir buscar partidas`, () => { location.hash = "#partidas"; });
  formulario.classList.add("painel");
  formulario.prepend(criarEscolhaDeIdioma());
  raiz.append(criar("h1", {}, t`Definições`), formulario);
  chesscom.focus();
  return () => {};
}

// Na primeira vez, a app pergunta de quem são as partidas. Resolve quando a janela se fecha.
export function perguntarUtilizador() {
  return new Promise((resolver) => {
    const janela = criar("dialog", { "aria-label": t`Bem-vindo à Desforra`, onclose: () => { janela.remove(); resolver(); } });
    const { formulario, chesscom } = criarFormulario(t`Começar`, () => janela.close(),
      criar("button", { type: "button", onclick: () => janela.close() }, t`Agora não`));
    janela.append(criar("h1", {}, t`Quem és tu no chess.com?`),
      criar("p", {}, t`A Desforra vai buscar as tuas partidas, analisa-as e mostra-te onde podes melhorar.`), formulario);
    formulario.prepend(criarEscolhaDeIdioma());
    document.body.append(janela);
    janela.showModal();
    chesscom.focus();
  });
}
