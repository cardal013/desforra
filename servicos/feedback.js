// Worker da Cloudflare que recebe o feedback da app e o publica como "issue" no GitHub.
// Precisa do segredo CHAVE_DO_GITHUB: uma chave só deste repositório, com a permissão "Issues: Read and write".
const REPOSITORIO = "cardal013/desforra";
const TIPOS = ["Melhoria", "Erro", "Dúvida"];
const TAMANHOS = { titulo: 100, texto: 4000, nome: 40, versao: 40, sistema: 60 };
const TAMANHO_MAXIMO_DO_PEDIDO = 20_000;
const MAXIMO_POR_HORA = 20;
const MS_ENTRE_ENVIOS = 30_000;

// Chega para travar quem carrega muitas vezes seguidas; o limite por hora é que protege o repositório.
const ultimoEnvioDe = new Map();

function responder(dados, codigo = 200) {
  return new Response(JSON.stringify(dados), {
    status: codigo,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

// O espaço invisível depois do @ impede que se chamem pessoas do GitHub por aqui.
function limpar(valor, tamanho) {
  return String(valor ?? "").trim().slice(0, tamanho).replaceAll("@", "@\u200b");
}

export function lerPedido(dados) {
  const campos = Object.fromEntries(Object.entries(TAMANHOS).map(([campo, tamanho]) => [campo, limpar(dados?.[campo], tamanho)]));
  if (!TIPOS.includes(dados?.tipo) || campos.titulo === "" || campos.texto === "") {
    return null;
  }
  const deQuem = campos.nome === "" ? "Anónimo" : campos.nome.replace(/\s+/g, " ");
  return {
    title: `[${dados.tipo}] ${campos.titulo.replace(/\s+/g, " ")}`,
    body: `${campos.texto}\n\n---\nDe: ${deQuem}\nDesforra ${campos.versao} · ${campos.sistema}`,
  };
}

function falarComOGithub(caminho, chave, opcoes = {}) {
  return fetch(`https://api.github.com/repos/${REPOSITORIO}/${caminho}`, {
    ...opcoes,
    headers: {
      Authorization: `Bearer ${chave}`, Accept: "application/vnd.github+json",
      "User-Agent": "desforra-feedback", "X-GitHub-Api-Version": "2022-11-28",
    },
  });
}

async function quantosNaUltimaHora(chave) {
  const resposta = await falarComOGithub(`issues?state=all&sort=created&direction=desc&per_page=${MAXIMO_POR_HORA}`, chave);
  if (!resposta.ok) {
    throw new Error(`leitura: ${resposta.status}`);
  }
  const haUmaHora = Date.now() - 3_600_000;
  return (await resposta.json()).filter((pedido) => Date.parse(pedido.created_at) > haUmaHora).length;
}

export default {
  async fetch(pedido, { CHAVE_DO_GITHUB: chave }) {
    if (pedido.method === "OPTIONS") {
      return responder({});
    }
    if (pedido.method !== "POST") {
      return responder({ erro: "Aqui só se envia feedback, a partir da Desforra." }, 405);
    }
    const quem = pedido.headers.get("CF-Connecting-IP") ?? "";
    if (Date.now() - (ultimoEnvioDe.get(quem) ?? 0) < MS_ENTRE_ENVIOS) {
      return responder({ erro: "Acabaste de enviar um. Espera meio minuto." }, 429);
    }
    const corpo = await pedido.text();
    let issue = null;
    if (corpo.length <= TAMANHO_MAXIMO_DO_PEDIDO) {
      try {
        issue = lerPedido(JSON.parse(corpo));
      } catch {
        issue = null;
      }
    }
    if (issue === null) {
      return responder({ erro: "Falta o título ou o texto." }, 400);
    }
    try {
      if (await quantosNaUltimaHora(chave) >= MAXIMO_POR_HORA) {
        return responder({ erro: "Chegou muito feedback na última hora. Tenta mais logo." }, 429);
      }
      const resposta = await falarComOGithub("issues", chave, { method: "POST", body: JSON.stringify(issue) });
      if (!resposta.ok) {
        throw new Error(`escrita: ${resposta.status}`);
      }
      ultimoEnvioDe.set(quem, Date.now());
      return responder({ endereco: (await resposta.json()).html_url });
    } catch (erro) {
      console.error(erro.message);
      return responder({ erro: "O GitHub não aceitou o feedback. Tenta daqui a bocado." }, 502);
    }
  },
};
