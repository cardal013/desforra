// Ajudas para criar elementos. O texto entra sempre como texto, nunca como HTML.
import { regiao, t } from "./idioma.js";

export function criar(etiqueta, atributos = {}, ...filhos) {
  const elemento = document.createElement(etiqueta);
  for (const [nome, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) {
      continue;
    }
    if (nome.startsWith("on")) {
      elemento.addEventListener(nome.slice(2), valor);
    } else if (nome === "estilo") {
      Object.assign(elemento.style, valor);
    } else {
      elemento.setAttribute(nome, valor === true ? "" : valor);
    }
  }
  elemento.append(...filhos.flat().filter((filho) => filho !== null && filho !== undefined));
  return elemento;
}

export function avisar(texto, eErro = false) {
  const aviso = criar("div", { class: eErro ? "erro" : "" }, texto);
  document.getElementById("avisos").append(aviso);
  setTimeout(() => aviso.remove(), eErro ? 9000 : 4500);
}

export function medalha(tipo, pequena = false) {
  return criar("span", {
    class: pequena ? "medalha pequena" : "medalha",
    estilo: { background: tipo.cor, color: tipo.letraEscura ? "#262421" : "#fff" },
    title: tipo.nome,
  }, tipo.simbolo);
}

const FIGURAS_CHEIAS = { K: "♚", Q: "♛", R: "♜", B: "♝", N: "♞" };
const FIGURAS_VAZIAS = { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘" };

export function sanComFiguras(san, cor = "w") {
  const figuras = cor === "w" ? FIGURAS_CHEIAS : FIGURAS_VAZIAS;
  return san.replace(/[KQRBN]/g, (letra) => figuras[letra] + "\uFE0E");
}

export function textoVantagem(avaliacao) {
  if (avaliacao.mate !== null && avaliacao.mate !== undefined) {
    if (avaliacao.acabou) {
      return t`Mate`;
    }
    return `M${Math.abs(avaliacao.mate)}`;
  }
  const peoes = avaliacao.cp / 100;
  return (peoes > 0 ? "+" : "") + peoes.toFixed(1).replace("-", "−");
}

export function textoData(data_s) {
  return new Date(data_s * 1000).toLocaleDateString(regiao(), { day: "2-digit", month: "short", year: "numeric" });
}

export function numero(valor, casas = 1) {
  return valor.toLocaleString(regiao(), { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

const ESPACO_SVG = "http://www.w3.org/2000/svg";

export function icone(caminho) {
  const desenho = document.createElementNS(ESPACO_SVG, "svg");
  desenho.setAttribute("viewBox", "0 0 24 24");
  desenho.setAttribute("aria-hidden", "true");
  const traco = document.createElementNS(ESPACO_SVG, "path");
  traco.setAttribute("d", caminho);
  desenho.append(traco);
  return desenho;
}
