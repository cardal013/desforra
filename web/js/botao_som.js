import { criar, icone } from "./dom.js";
import { somLigado, trocarSom } from "./som.js";
import { t } from "./idioma.js";

const ICONES = {
  som: "M4 9v6h4l6 5V4L8 9zM17.5 9a4 4 0 0 1 0 6",
  semSom: "M4 9v6h4l6 5V4L8 9zM17 9.5l5 5M22 9.5l-5 5",
};

export function criarBotaoSom() {
  const botao = criar("button", { class: "botao-som", onclick: carregar });

  function mostrar() {
    const nome = somLigado() ? t`Desligar o som` : t`Ligar o som`;
    botao.setAttribute("aria-label", nome);
    botao.title = nome;
    botao.replaceChildren(icone(somLigado() ? ICONES.som : ICONES.semSom));
  }
  function carregar() {
    trocarSom();
    mostrar();
    // Sem isto o botão fica selecionado, e a barra de espaço ou o Enter voltavam a ligar o som.
    botao.blur();
  }
  mostrar();
  return botao;
}
