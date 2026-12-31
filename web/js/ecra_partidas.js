import { criar, avisar, icone, numero, textoData } from "./dom.js";
import { abrirMenuPartida } from "./menu_partida.js";
import { nivelNaPartida } from "./nivel.js";
import { loja, alterarPartida, encontrarPartida, importarDoAdversario, importarPartidas, pedir, carregarTudo } from "./loja.js";

const PARTIDAS_POR_PAGINA = 60;
const SEGUNDOS_DE_ATRASO_A_AVISAR = 120;
const ICONE_ATUALIZAR = "M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7";
export const ICONE_LUPA = "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5";
export const LETRA_RESULTADO = { vitoria: "W", derrota: "L", empate: "D", desconhecido: "?" };
export const NOME_RITMO = { bullet: "Bullet", blitz: "Blitz", rapid: "Rápidas", daily: "Diárias", classical: "Clássicas", ultraBullet: "UltraBullet" };

const filtros = { texto: "", mostrar: "todas", resultado: "", ritmo: "" };
let mesesPedidos = 2;

export function listarPastas() {
  const pastas = new Set(loja.partidas.map((partida) => partida.pasta).filter((pasta) => pasta !== ""));
  return [...pastas].sort((a, b) => a.localeCompare(b, "pt"));
}

function estaGuardada(partida) {
  return partida.favorita || partida.pasta !== "";
}

// Sem maiúsculas nem acentos, para "jose" encontrar "José".
export function simplificar(texto) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function passaNosFiltros(partida) {
  const nomeAbertura = partida.analise ? partida.analise.abertura.nome : "";
  const textoDaPartida = simplificar(`${partida.nome} ${partida.brancas.nome} ${partida.pretas.nome} ${nomeAbertura} ${partida.pasta}`);
  if (!textoDaPartida.includes(simplificar(filtros.texto))) {
    return false;
  }
  if (filtros.resultado !== "" && partida.resultado !== filtros.resultado) {
    return false;
  }
  if (filtros.ritmo !== "" && partida.ritmo !== filtros.ritmo) {
    return false;
  }
  if (filtros.mostrar === "favoritas") {
    return partida.favorita;
  }
  if (filtros.mostrar === "guardadas") {
    return estaGuardada(partida);
  }
  if (filtros.mostrar.startsWith("pasta:")) {
    return partida.pasta === filtros.mostrar.slice("pasta:".length);
  }
  return true;
}

export async function trocarFavorita(identificador) {
  const partida = encontrarPartida(identificador);
  try {
    await alterarPartida(identificador, { favorita: !partida.favorita });
  } catch (erro) {
    avisar(erro.message, true);
  }
}

export function abrirGuardar(identificador) {
  const partida = encontrarPartida(identificador);
  const campo = criar("input", { list: "pastas", value: partida.pasta, placeholder: "Ex.: Para rever", maxlength: 60 });
  const janela = criar("dialog", {},
    criar("form", { method: "dialog", onsubmit: guardar },
      criar("h2", {}, "Guardar partida"),
      criar("label", {}, "Pasta (escolhe uma ou escreve o nome de uma nova)", campo),
      criar("datalist", { id: "pastas" }, listarPastas().map((pasta) => criar("option", { value: pasta }))),
      criar("div", { class: "fila" },
        criar("button", { class: "principal" }, "Guardar"),
        criar("button", { type: "button", onclick: () => janela.close() }, "Cancelar"),
        partida.pasta === "" ? null : criar("button", { type: "button", onclick: tirar }, "Tirar da pasta"))));

  async function mudarPasta(pasta) {
    try {
      await alterarPartida(identificador, { pasta });
      avisar(pasta === "" ? "Partida tirada da pasta." : `Guardada em "${pasta}".`);
    } catch (erro) {
      avisar(erro.message, true);
    }
  }
  function guardar() {
    mudarPasta(campo.value.trim() || "Guardadas");
  }
  function tirar() {
    janela.close();
    mudarPasta("");
  }
  janela.addEventListener("close", () => janela.remove());
  document.body.append(janela);
  janela.showModal();
}

function abrirPgn() {
  const texto = criar("textarea", { rows: 9, required: true, placeholder: "Cola aqui o PGN" });
  const cor = criar("select", {}, criar("option", { value: "brancas" }, "Joguei de brancas"), criar("option", { value: "pretas" }, "Joguei de pretas"));
  const janela = criar("dialog", {},
    criar("form", { onsubmit: juntar },
      criar("h2", {}, "Juntar partida por PGN"),
      criar("label", {}, "PGN", texto),
      criar("label", {}, "A tua cor", cor),
      criar("div", { class: "fila" },
        criar("button", { class: "principal" }, "Juntar e analisar"),
        criar("button", { type: "button", onclick: () => janela.close() }, "Cancelar"))));

  async function juntar(evento) {
    evento.preventDefault();
    try {
      const { posicoesDaPartida } = await import("./analise.js");
      let temJogadas = false;
      try {
        temJogadas = posicoesDaPartida(texto.value).jogadas.length > 0;
      } catch {
        temJogadas = false;
      }
      if (!temJogadas) {
        throw new Error("Esse PGN não se consegue ler. Confirma que copiaste a partida toda.");
      }
      const partida = await pedir("POST", "/api/pgn", { pgn: texto.value, cor_minha: cor.value });
      await carregarTudo();
      janela.close();
      location.hash = `#analise/${partida.id}`;
    } catch (erro) {
      avisar(erro.message, true);
    }
  }
  janela.addEventListener("close", () => janela.remove());
  document.body.append(janela);
  janela.showModal();
}

function abrirFaltaUma() {
  const campo = criar("input", { required: true, placeholder: "Ex.: MDKing23", maxlength: 40, spellcheck: "false", autocomplete: "off" });
  const botao = criar("button", { class: "principal" }, "Ir buscar");
  const janela = criar("dialog", {},
    criar("form", { onsubmit: buscar },
      criar("h2", {}, "Falta uma partida?"),
      criar("p", { class: "fraco" }, "A tua lista no chess.com pode atrasar-se meia hora. A do adversário costuma ter logo a partida."),
      criar("label", {}, "Contra quem jogaste", campo),
      criar("div", { class: "fila" }, botao, criar("button", { type: "button", onclick: () => janela.close() }, "Cancelar"))));

  async function buscar(evento) {
    evento.preventDefault();
    const nome = campo.value.trim();
    botao.disabled = true;
    try {
      const { novas, encontradas } = await importarDoAdversario(nome);
      if (novas.length > 0) {
        avisar(novas.length === 1 ? `Já cá está a partida contra ${nome}.` : `${novas.length} partidas novas contra ${nome}.`);
        janela.close();
      } else {
        avisar(encontradas > 0 ? `As partidas contra ${nome} que o chess.com mostra já cá estavam.` : `Não encontrei partidas tuas contra ${nome} neste mês.`, true);
      }
    } catch (erro) {
      avisar(erro.message, true);
    }
    botao.disabled = false;
  }
  janela.addEventListener("close", () => janela.remove());
  document.body.append(janela);
  janela.showModal();
}

// O rating guardado é o de depois da partida; a diferença sai da partida anterior do mesmo ritmo.
export function variacoesDeRating(partidas) {
  const variacoes = new Map();
  const ultimoRating = {};
  const comRating = partidas.filter((partida) => partida.origem === "chess.com" && partida[partida.cor_minha].rating !== null);
  for (const partida of comRating.sort((a, b) => a.data - b.data)) {
    const { rating } = partida[partida.cor_minha];
    if (partida.ritmo in ultimoRating) {
      variacoes.set(partida.id, rating - ultimoRating[partida.ritmo]);
    }
    ultimoRating[partida.ritmo] = rating;
  }
  return variacoes;
}

function textoVariacao(variacao, titulo) {
  if (variacao === undefined) {
    return null;
  }
  const sinal = variacao > 0 ? "+" : variacao < 0 ? "−" : "±";
  const classe = variacao > 0 ? "subiu" : variacao < 0 ? "desceu" : "";
  return criar("span", { class: `variacao ${classe}`, title: titulo }, `${sinal}${Math.abs(variacao)}`);
}

function linhaJogador(partida, cor, variacao) {
  const jogador = partida[cor];
  const souEu = cor === partida.cor_minha;
  const tituloDoRating = souEu ? "O teu rating depois da partida" : "Rating do adversário";
  return criar("div", { class: "jogador-linha" },
    criar("i", { class: `cor ${cor}` }),
    criar("b", {}, jogador.nome),
    jogador.rating === null ? null : criar("span", { class: `rating ${souEu ? "meu" : ""}`, title: partida.de_outro ? "Rating depois da partida" : tituloDoRating }, String(jogador.rating)),
    souEu ? textoVariacao(variacao, partida.de_outro ? "Mudança no rating" : "Mudança no teu rating") : null);
}

// Precisão e nível de cada jogador, nas mesmas linhas dos nomes.
function linhaJogo(partida, cor) {
  const precisao = partida.analise.precisao[cor];
  const nivel = nivelNaPartida(partida, cor);
  let quem = cor === partida.cor_minha ? "Jogaste" : "O adversário jogou";
  if (partida.de_outro) {
    quem = "Jogou";
  }
  return criar("div", { class: `jogo-linha ${cor === partida.cor_minha ? "" : "fraco"}` },
    criar("span", { title: "Precisão" }, precisao === null ? "–" : `${numero(precisao)} %`),
    nivel === null ? null : criar("span", { class: "nivel", title: `${quem} como alguém de cerca de ${nivel} (estimativa)` }, `nível ${nivel}`));
}

export function cartaoPartida(partida, variacao) {
  const { analise } = partida;
  const abrir = () => { location.hash = `#analise/${partida.id}`; };
  const semAbrir = (acao) => (evento) => {
    evento.stopPropagation();
    acao(partida.id);
  };
  let jogo;
  if (loja.emAnalise === partida.id || analise === null) {
    jogo = criar("span", { class: "fraco" }, loja.emAnalise === partida.id ? "A analisar…" : partida.de_outro ? "Clica para analisar" : "Por analisar");
  } else {
    jogo = [linhaJogo(partida, "brancas"), linhaJogo(partida, "pretas")];
  }

  return criar("div", { class: partida.de_outro ? "partida de-outro" : "partida", tabindex: 0, role: "link", onclick: abrir, oncontextmenu: partida.de_outro ? null : (evento) => abrirMenuPartida(evento, partida.id), onkeydown: (evento) => { if (evento.key === "Enter" && evento.target === evento.currentTarget) { abrir(); } } },
    criar("span", { class: `resultado ${partida.resultado}`, title: partida.motivo }, LETRA_RESULTADO[partida.resultado]),
    criar("div", {}, partida.nome === "" ? null : criar("div", { class: "nome-partida" }, partida.nome), linhaJogador(partida, "brancas", variacao), linhaJogador(partida, "pretas", variacao)),
    criar("div", { class: "abertura fraco" }, analise ? analise.abertura.nome : ""),
    criar("div", { class: "jogo" }, jogo),
    criar("div", { class: "data fraco" }, textoData(partida.data), criar("br"), NOME_RITMO[partida.ritmo] ?? ""),
    partida.de_outro ? null : criar("div", { class: "fila" },
      partida.pasta === "" ? null : criar("span", { class: "etiqueta-pasta" }, partida.pasta),
      criar("button", { class: `icone ${partida.favorita ? "ligado" : ""}`, "aria-label": "Favorita", "aria-pressed": String(partida.favorita), title: "Favorita", onclick: semAbrir(trocarFavorita) }, partida.favorita ? "★" : "☆"),
      criar("button", { onclick: semAbrir(abrirGuardar) }, "Guardar")));
}

function escolha(nome, opcoes, aoMudar) {
  const caixa = criar("select", { "aria-label": nome, onchange: aoMudar });
  for (const [valor, texto] of opcoes) {
    caixa.append(criar("option", { value: valor }, texto));
  }
  return caixa;
}

function horaDe(segundos) {
  return new Date(segundos * 1000).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
}

export function textoPorChegar(porChegar) {
  return `O chess.com ainda não mostra a partida que acabaste às ${horaDe(porChegar)}. Entra sozinha quando aparecer, ou já, se carregares em "Falta uma?".`;
}

// O chess.com repete respostas antigas durante uns minutos, por isso diz-se até quando a lista vai.
function semNovidades(vistasAte, porChegar) {
  if (porChegar > 0) {
    return textoPorChegar(porChegar);
  }
  const estaAtrasada = vistasAte > 0 && Date.now() / 1000 - vistasAte > SEGUNDOS_DE_ATRASO_A_AVISAR;
  if (!estaAtrasada) {
    return "Não há partidas novas.";
  }
  return `Nada de novo. O chess.com só está a mostrar partidas até às ${horaDe(vistasAte)}. Se te falta alguma, carrega em "Falta uma?".`;
}

export function ecraPartidas(raiz) {
  let limite = PARTIDAS_POR_PAGINA;
  const lista = criar("div", { class: "lista" });
  const contagem = criar("span", { class: "fraco" });

  const pesquisa = criar("input", { type: "search", placeholder: "Procurar por jogador ou nome guardado", value: filtros.texto, "aria-label": "Pesquisar" });
  pesquisa.addEventListener("input", () => { filtros.texto = pesquisa.value; desenhar(); });
  const mostrar = escolha("Mostrar", [], () => { filtros.mostrar = mostrar.value; desenhar(); });
  const resultado = escolha("Resultado", [["", "Todos os resultados"], ["vitoria", "Vitórias"], ["derrota", "Derrotas"], ["empate", "Empates"]], () => { filtros.resultado = resultado.value; desenhar(); });
  const ritmo = escolha("Ritmo", [["", "Todos os ritmos"], ...Object.entries(NOME_RITMO)], () => { filtros.ritmo = ritmo.value; desenhar(); });
  resultado.value = filtros.resultado;
  ritmo.value = filtros.ritmo;

  const botaoAtualizar = criar("button", {
    class: "botao-atualizar", title: "Procurar partidas novas", onclick: () => procurar(mesesPedidos, botaoAtualizar),
  }, icone(ICONE_ATUALIZAR), "Atualizar");
  const botaoAntigas = criar("button", { onclick: () => { mesesPedidos = Math.min(24, mesesPedidos + 3); procurar(mesesPedidos, botaoAntigas); } }, "Ir buscar mais antigas");

  async function procurar(meses, botao) {
    botao.disabled = true;
    try {
      const { novas, vistas_ate: vistasAte, por_chegar: porChegar } = await importarPartidas(meses);
      avisar(novas.length === 0 ? semNovidades(vistasAte, porChegar) : novas.length === 1 ? "1 partida nova." : `${novas.length} partidas novas.`);
    } catch (erro) {
      avisar(erro.message, true);
    }
    botao.disabled = false;
  }

  function desenhar() {
    const opcoes = [["todas", "Todas as partidas"], ["favoritas", "★ Favoritas"], ["guardadas", "Guardadas"], ...listarPastas().map((pasta) => [`pasta:${pasta}`, `Pasta: ${pasta}`])];
    mostrar.replaceChildren(...opcoes.map(([valor, texto]) => criar("option", { value: valor }, texto)));
    if (!opcoes.some(([valor]) => valor === filtros.mostrar)) {
      filtros.mostrar = "todas";
    }
    mostrar.value = filtros.mostrar;

    const visiveis = loja.partidas.filter(passaNosFiltros);
    contagem.textContent = `${visiveis.length} ${visiveis.length === 1 ? "partida" : "partidas"}`;
    const variacoes = variacoesDeRating(loja.partidas);
    lista.replaceChildren(...visiveis.slice(0, limite).map((partida) => cartaoPartida(partida, variacoes.get(partida.id))));
    if (visiveis.length > limite) {
      lista.append(criar("button", { onclick: () => { limite += PARTIDAS_POR_PAGINA; desenhar(); } }, "Mostrar mais"));
    }
    if (visiveis.length === 0) {
      const texto = loja.partidas.length === 0 ? "Ainda não há partidas. Carrega em \"Atualizar\"." : "Nenhuma partida com estes filtros.";
      lista.append(criar("div", { class: "vazio" }, texto));
    }
  }

  raiz.append(
    criar("div", { class: "titulo-partidas" }, criar("h1", {}, "Partidas"), criar("div", { class: "fila" }, criar("button", { onclick: abrirFaltaUma }, "Falta uma?"), botaoAtualizar)),
    criar("label", { class: "lupa" }, icone(ICONE_LUPA), pesquisa),
    criar("div", { class: "fila filtros" }, mostrar, resultado, ritmo, criar("button", { onclick: abrirPgn }, "Colar PGN")),
    criar("div", { class: "fila filtros" }, contagem, botaoAntigas),
    lista);
  desenhar();

  let emAnaliseDesenhada = loja.emAnalise;
  const aoAvancar = () => {
    if (loja.emAnalise !== emAnaliseDesenhada) {
      emAnaliseDesenhada = loja.emAnalise;
      desenhar();
    }
  };
  loja.eventos.addEventListener("partidas", desenhar);
  loja.eventos.addEventListener("avanco", aoAvancar);
  return () => {
    loja.eventos.removeEventListener("partidas", desenhar);
    loja.eventos.removeEventListener("avanco", aoAvancar);
  };
}
