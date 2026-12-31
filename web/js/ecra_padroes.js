import { criar, numero } from "./dom.js";
import { loja } from "./loja.js";
import { MOTIVOS } from "./analise.js";
import { calcularPadroes } from "./estatisticas.js";
import { NOME_RITMO } from "./ecra_partidas.js";

const NOME_FASE = { abertura: "Abertura", meio: "Meio-jogo", final: "Final" };
const NOME_USO_TEMPO = { normal: "Com calma", apressada: "Em 3 s ou menos", apuro: "Quase sem tempo" };
const JOGADAS_MINIMAS_PARA_COMPARAR = 30;
const PARTIDAS_MINIMAS_PARA_CONFIAR = 10;
let ritmoEscolhido = "";

function graficoDeBarras(titulo, explicacao, linhas) {
  const maximo = Math.max(...linhas.map((linha) => linha.valor), 1);
  return criar("section", { class: "painel" }, criar("h2", {}, titulo), criar("p", { class: "fraco" }, explicacao),
    linhas.map((linha) => criar("div", { class: "barra", title: linha.detalhe },
      criar("span", {}, linha.nome),
      criar("div", { class: "trilho" }, criar("i", { estilo: { width: `${(100 * linha.valor) / maximo}%` } })),
      criar("b", {}, linha.texto))));
}

function linhasDeTaxa(grupos, nomes) {
  return grupos.map((grupo) => ({
    nome: nomes[grupo.chave],
    valor: grupo.taxa ?? 0,
    texto: grupo.taxa === null ? "–" : numero(grupo.taxa),
    detalhe: `${grupo.erros} erros em ${grupo.jogadas} jogadas`,
  }));
}

function maiorTaxa(grupos) {
  const comparaveis = grupos.filter((grupo) => grupo.jogadas >= JOGADAS_MINIMAS_PARA_COMPARAR);
  if (comparaveis.length < 2) {
    return null;
  }
  return comparaveis.reduce((pior, grupo) => (grupo.taxa > pior.taxa ? grupo : pior));
}

function resumo(padroes) {
  if (padroes.numeroErros === 0) {
    return "Ainda não encontrei erros teus nestas partidas.";
  }
  const percentagem = (motivo) => Math.round((100 * motivo.quantos) / padroes.numeroErros);
  const frases = [];
  // Os erros posicionais são vagos, por isso o resumo destaca primeiro um erro concreto.
  const concreto = padroes.motivos.find((motivo) => motivo.chave !== "posicional");
  if (concreto.quantos > 0) {
    frases.push(`O erro concreto que mais repetes: ${MOTIVOS[concreto.chave].toLowerCase()} (${percentagem(concreto)} % dos teus erros).`);
  }
  const posicional = padroes.motivos.find((motivo) => motivo.chave === "posicional");
  if (posicional.quantos > concreto.quantos) {
    frases.push(`A maior parte (${percentagem(posicional)} %) são jogadas que pioram a posição sem perder material.`);
  }
  const piorFase = maiorTaxa(padroes.fases);
  if (piorFase !== null) {
    frases.push(`Erras mais em: ${NOME_FASE[piorFase.chave].toLowerCase()}.`);
  }
  if (padroes.numeroPartidas < PARTIDAS_MINIMAS_PARA_CONFIAR) {
    frases.push(`São só ${padroes.numeroPartidas} partidas, por isso ainda pode ser acaso.`);
  }
  return frases.join(" ");
}

function temRelogios(padroes) {
  return padroes.ritmos.some((ritmo) => ritmo.jogadas > 0);
}

function mosaico(nome, valor) {
  return criar("div", { class: "painel" }, criar("span", { class: "fraco" }, nome), criar("strong", {}, valor));
}

export function ecraPadroes(raiz) {
  const conteudo = criar("div");
  const escolhaRitmo = criar("select", { "aria-label": "Ritmo", onchange: () => { ritmoEscolhido = escolhaRitmo.value; desenhar(); } },
    criar("option", { value: "" }, "Todos os ritmos"),
    Object.entries(NOME_RITMO).map(([valor, texto]) => criar("option", { value: valor }, texto)));
  escolhaRitmo.value = ritmoEscolhido;
  raiz.append(criar("h1", {}, "Padrões"), criar("div", { class: "fila filtros" }, escolhaRitmo), conteudo);

  function desenhar() {
    const escolhidas = loja.partidas.filter((partida) => ritmoEscolhido === "" || partida.ritmo === ritmoEscolhido);
    const padroes = calcularPadroes(escolhidas);
    if (padroes === null) {
      conteudo.replaceChildren(criar("div", { class: "vazio" }, "Ainda não há partidas analisadas."));
      return;
    }
    const motivos = padroes.motivos.map((motivo) => ({
      nome: MOTIVOS[motivo.chave], valor: motivo.quantos, texto: String(motivo.quantos), detalhe: `${motivo.quantos} de ${padroes.numeroErros} erros`,
    }));
    conteudo.replaceChildren(
      criar("div", { class: "painel destaque" }, resumo(padroes)),
      criar("div", { class: "mosaicos" },
        mosaico("Partidas analisadas", String(padroes.numeroPartidas)),
        mosaico("Precisão média", `${numero(padroes.precisaoMedia)} %`),
        mosaico("Vitórias", `${numero(padroes.percentagemVitorias, 0)} %`),
        mosaico("Erros graves por partida", numero(padroes.gravesPorPartida))),
      criar("div", { class: "graficos" },
        graficoDeBarras("Que erros fazes", "Número de erros de cada tipo", motivos),
        graficoDeBarras("Em que fase erras", "Erros por cada 100 jogadas", linhasDeTaxa(padroes.fases, NOME_FASE)),
        temRelogios(padroes) ? graficoDeBarras("O tempo tem culpa?", "Erros por cada 100 jogadas, fora da teoria", linhasDeTaxa(padroes.ritmos, NOME_USO_TEMPO)) : null),
      tabelaAberturas(padroes.aberturas));
  }

  function tabelaAberturas(aberturas) {
    const linhas = aberturas.slice(0, 15).map((abertura) => criar("tr", {},
      criar("td", {}, criar("i", { class: `cor ${abertura.cor}`, estilo: { display: "inline-block", marginRight: "8px" }, title: `De ${abertura.cor}` }), abertura.nome),
      criar("td", { class: "numero" }, String(abertura.partidas)),
      criar("td", { class: "numero" }, `${numero(abertura.percentagem, 0)} %`),
      criar("td", { class: "numero" }, `${numero(abertura.precisao)} %`)));
    return criar("section", { class: "painel" }, criar("h2", {}, "As tuas aberturas"),
      criar("table", { class: "tabela" },
        criar("tr", {}, criar("th", {}, "Abertura"), criar("th", { class: "numero" }, "Partidas"), criar("th", { class: "numero", title: "Vitória vale 1, empate vale meio" }, "Pontos"), criar("th", { class: "numero" }, "Precisão")),
        linhas));
  }

  desenhar();
  loja.eventos.addEventListener("partidas", desenhar);
  return () => loja.eventos.removeEventListener("partidas", desenhar);
}
