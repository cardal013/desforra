// Onde quem usa a app diz o que está mal e o que gostava de ver.
import { avisar, criar, textoData } from "./dom.js";
import { TIPOS_DE_FEEDBACK, enviarFeedback, lerFeedback } from "./feedback.js";
import { loja, pedir } from "./loja.js";
import { t } from "./idioma.js";

// O valor enviado é sempre o português, que é o que o Worker aceita.
const NOME_DO_TIPO = { Melhoria: "Melhoria", Erro: "Erro na app", Dúvida: "Dúvida" };

export function ecraFeedback(raiz) {
  const tipo = criar("select", {}, TIPOS_DE_FEEDBACK.map((nome) => criar("option", { value: nome }, t(NOME_DO_TIPO[nome]))));
  const titulo = criar("input", { required: true, maxlength: 100, autocomplete: "off", placeholder: t`Em poucas palavras` });
  const texto = criar("textarea", { required: true, maxlength: 4000, rows: 8, placeholder: t`O que mudavas? Se for um erro, o que fizeste e o que aconteceu?` });
  const nome = criar("input", { maxlength: 40, autocomplete: "off", spellcheck: "false", placeholder: t`Se ficar vazio, aparece como Anónimo`, value: loja.definicoes.utilizador_chesscom });
  const botao = criar("button", { class: "principal" }, t`Enviar`);
  const lista = criar("div", { class: "lista" }, criar("div", { class: "fraco" }, t`A ler…`));
  const sobre = pedir("GET", "/api/sobre").catch(() => ({ versao: "?", sistema: "?" }));

  async function enviar(evento) {
    evento.preventDefault();
    botao.disabled = true;
    botao.textContent = t`A enviar…`;
    try {
      const { versao, sistema } = await sobre;
      await enviarFeedback({ tipo: tipo.value, titulo: titulo.value, texto: texto.value, nome: nome.value, versao, sistema });
      titulo.value = "";
      texto.value = "";
      avisar(t`Obrigado! O teu feedback foi enviado.`);
      mostrarLista();
    } catch (erro) {
      avisar(erro.message, true);
    }
    botao.disabled = false;
    botao.textContent = t`Enviar`;
  }

  async function mostrarLista() {
    try {
      const pedidos = await lerFeedback();
      lista.replaceChildren(...pedidos.map((pedido) => criar("a", { class: "feedback-dado", href: pedido.endereco, target: "_blank", rel: "noopener" },
        criar("b", {}, pedido.titulo),
        criar("span", { class: "fraco" }, `${pedido.autor} · ${textoData(pedido.data_s)}${pedido.resolvido ? t` · resolvido` : ""}`))));
      if (pedidos.length === 0) {
        lista.append(criar("div", { class: "fraco" }, t`Ainda ninguém escreveu. Podes ser a primeira pessoa.`));
      }
    } catch (erro) {
      lista.replaceChildren(criar("div", { class: "fraco" }, erro.message));
    }
  }

  raiz.append(criar("h1", {}, t`Feedback`),
    criar("div", { class: "colunas-feedback" },
      criar("form", { class: "painel definicoes", onsubmit: enviar },
        criar("label", {}, t`O que é`, tipo),
        criar("label", {}, t`Título`, titulo),
        criar("label", {}, t`Conta tudo`, texto),
        criar("label", {}, t`O teu nome (opcional)`, nome),
        criar("p", { class: "fraco", estilo: { margin: 0 } }, t`Não precisas de conta. O feedback é público e leva a versão da app e do sistema: não escrevas dados pessoais.`),
        botao),
      criar("section", { class: "painel" }, criar("h2", {}, t`O que já disseram`), lista)));
  mostrarLista();
  return () => {};
}
