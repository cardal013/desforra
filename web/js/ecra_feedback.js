// Onde quem usa a app diz o que está mal e o que gostava de ver.
import { avisar, criar, textoData } from "./dom.js";
import { TIPOS_DE_FEEDBACK, enviarFeedback, lerFeedback } from "./feedback.js";
import { loja, pedir } from "./loja.js";

export function ecraFeedback(raiz) {
  const tipo = criar("select", {}, TIPOS_DE_FEEDBACK.map((nome) => criar("option", {}, nome)));
  const titulo = criar("input", { required: true, maxlength: 100, autocomplete: "off", placeholder: "Em poucas palavras" });
  const texto = criar("textarea", { required: true, maxlength: 4000, rows: 8, placeholder: "O que mudavas? Se for um erro, o que fizeste e o que aconteceu?" });
  const nome = criar("input", { maxlength: 40, autocomplete: "off", spellcheck: "false", placeholder: "Se ficar vazio, aparece como Anónimo", value: loja.definicoes.utilizador_chesscom });
  const botao = criar("button", { class: "principal" }, "Enviar");
  const lista = criar("div", { class: "lista" }, criar("div", { class: "fraco" }, "A ler…"));
  const sobre = pedir("GET", "/api/sobre").catch(() => ({ versao: "?", sistema: "?" }));

  async function enviar(evento) {
    evento.preventDefault();
    botao.disabled = true;
    botao.textContent = "A enviar…";
    try {
      const { versao, sistema } = await sobre;
      await enviarFeedback({ tipo: tipo.value, titulo: titulo.value, texto: texto.value, nome: nome.value, versao, sistema });
      titulo.value = "";
      texto.value = "";
      avisar("Obrigado! O teu feedback foi enviado.");
      mostrarLista();
    } catch (erro) {
      avisar(erro.message, true);
    }
    botao.disabled = false;
    botao.textContent = "Enviar";
  }

  async function mostrarLista() {
    try {
      const pedidos = await lerFeedback();
      lista.replaceChildren(...pedidos.map((pedido) => criar("a", { class: "feedback-dado", href: pedido.endereco, target: "_blank", rel: "noopener" },
        criar("b", {}, pedido.titulo),
        criar("span", { class: "fraco" }, `${pedido.autor} · ${textoData(pedido.data_s)}${pedido.resolvido ? " · resolvido" : ""}`))));
      if (pedidos.length === 0) {
        lista.append(criar("div", { class: "fraco" }, "Ainda ninguém escreveu. Podes ser a primeira pessoa."));
      }
    } catch (erro) {
      lista.replaceChildren(criar("div", { class: "fraco" }, erro.message));
    }
  }

  raiz.append(criar("h1", {}, "Feedback"),
    criar("div", { class: "colunas-feedback" },
      criar("form", { class: "painel definicoes", onsubmit: enviar },
        criar("label", {}, "O que é", tipo),
        criar("label", {}, "Título", titulo),
        criar("label", {}, "Conta tudo", texto),
        criar("label", {}, "O teu nome (opcional)", nome),
        criar("p", { class: "fraco", estilo: { margin: 0 } }, "Não precisas de conta. O feedback é público e leva a versão da app e do sistema: não escrevas dados pessoais."),
        botao),
      criar("section", { class: "painel" }, criar("h2", {}, "O que já disseram"), lista)));
  mostrarLista();
  return () => {};
}
