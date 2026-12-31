// Escolhe a língua antes de carregar a app, porque há textos que ficam fixos ao carregar os ficheiros.
import { idiomaDoBrowser, t, usarIdioma } from "./idioma.js";

async function lerIdioma() {
  const definicoes = await (await fetch("/api/definicoes")).json();
  if (definicoes.idioma !== "") {
    return definicoes.idioma;
  }
  // Quem já usava a app antes de haver línguas usava-a em português.
  const jaUsavaAApp = definicoes.utilizador_chesscom !== "" || definicoes.utilizador_lichess !== "";
  const idioma = jaUsavaAApp ? "pt" : idiomaDoBrowser(navigator.languages);
  await fetch("/api/definicoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idioma }) });
  return idioma;
}

function traduzirMenu() {
  const textos = document.createTreeWalker(document.getElementById("menu"), NodeFilter.SHOW_TEXT);
  while (textos.nextNode()) {
    const { data } = textos.currentNode;
    if (data.trim() !== "") {
      textos.currentNode.data = data.replace(data.trim(), t(data.trim()));
    }
  }
}

try {
  const idioma = await lerIdioma();
  if (idioma !== "pt") {
    usarIdioma(idioma, await (await fetch(`idiomas/${idioma}.json`)).json());
    document.documentElement.lang = idioma;
    traduzirMenu();
  }
} catch {
  // Sem servidor ou sem o ficheiro da língua, a app abre em português e mostra ela o erro.
}
await import("./app.js");
