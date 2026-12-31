// Junta todos os textos que a app mostra, para os testes confirmarem que cada língua os tem.
import { readFileSync, readdirSync } from "node:fs";
import { ABERTURAS, PASTAS } from "../web/js/aberturas_estudo.js";

const RAIZ = new URL("../", import.meta.url);
const ler = (caminho) => readFileSync(new URL(caminho, RAIZ), "utf8");
const FORA_DO_CODIGO = ["brancas", "pretas", "Melhoria", "Erro na app", "Dúvida"];

// Lê um texto t`…` a partir da plica e devolve a chave, com {0}, {1}… no lugar dos valores.
function lerModelo(codigo, inicio) {
  let chave = "";
  let valores = 0;
  let i = inicio;
  while (codigo[i] !== "`") {
    if (codigo.startsWith("${", i)) {
      i = fimDoValor(codigo, i + 2);
      chave += `{${valores}}`;
      valores += 1;
    } else {
      chave += codigo[i];
      i += 1;
    }
  }
  return { chave, fim: i + 1 };
}

function fimDoValor(codigo, inicio) {
  let i = inicio;
  while (codigo[i] !== "}") {
    if (codigo[i] === "`") {
      i = lerModelo(codigo, i + 1).fim;
    } else if (codigo[i] === "{") {
      i = fimDoValor(codigo, i + 1);
    } else {
      i += 1;
    }
  }
  return i + 1;
}

function textosDoJavascript() {
  const ficheiros = readdirSync(new URL("web/js/", RAIZ)).filter((nome) => nome !== "idioma.js");
  return ficheiros.flatMap((nome) => {
    const codigo = ler(`web/js/${nome}`);
    return [...codigo.matchAll(/(?<![\w$])t`/g)].map(({ index }) => lerModelo(codigo, index + 2).chave);
  });
}

function textosDoStudy() {
  return [
    ...PASTAS.flatMap(({ nome, ideia, grupos }) => [nome, ideia, ...grupos]),
    ...ABERTURAS.flatMap(({ nome, ideia, jogadas }) => [nome, ideia, ...jogadas.map(([, texto]) => texto)]),
  ];
}

function textosDoServidor() {
  const erros = [...ler("servidor.py").matchAll(/(?:ErroParaMostrar\(\s*|"erro": )((?:"(?:[^"\\]|\\.)*"\s*)+|'[^']*')/g)];
  const juntos = erros.map(([, texto]) => (texto.startsWith("'") ? texto.slice(1, -1)
    : [...texto.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(([, parte]) => parte.replaceAll('\\"', '"')).join("")));
  const motivos = ler("partidas.py").match(/\nMOTIVOS = \{([^}]+)\}/)[1];
  return [...juntos, ...[...motivos.matchAll(/: "([^"]+)"/g)].map(([, motivo]) => motivo)];
}

function textosDoWorker() {
  return [...ler("servicos/feedback.js").matchAll(/erro: "([^"]+)"/g)].map(([, texto]) => texto);
}

function textosDoMenu() {
  const menu = ler("web/index.html").match(/<nav[\s\S]+<\/nav>/)[0];
  return menu.split(/<[^>]+>/).map((texto) => texto.trim()).filter((texto) => texto !== "" && texto !== "Desforra");
}

export function textosDaApp() {
  return [...new Set([...FORA_DO_CODIGO, ...textosDoJavascript(), ...textosDoServidor(), ...textosDoWorker(), ...textosDoMenu(), ...textosDoStudy()])];
}
