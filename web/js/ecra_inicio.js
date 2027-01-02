// Início: a última partida, o que há para treinar e o resumo de hoje.
import { Chessground } from "../lib/chessground.js";
import { posicoesDaPartida } from "./analise.js";
import { PASTAS } from "./aberturas_estudo.js";
import { ICONES } from "./botoes.js";
import { criar, icone, numero } from "./dom.js";
import { contarPorFazer } from "./ecra_correct.js";
import { perguntarUtilizador } from "./ecra_definicoes.js";
import { NOME_RITMO } from "./ecra_partidas.js";
import { adversarioDe, partidasDoResumo } from "./ecra_resumo.js";
import { ultimaAberturaEstudada } from "./ecra_study.js";
import { habitoEntrePartidas, letraDaCor } from "./estatisticas.js";
import { loja } from "./loja.js";
import { diaDeHoje, resumirDia } from "./resumo.js";
import { t } from "./idioma.js";

const ICONE_ALVO = "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12h.01";
const ICONE_LIVRO = "M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14";

function tituloDaPartida(partida) {
  const { nome } = adversarioDe(partida);
  const foiMate = partida.motivo === "xeque-mate";
  if (partida.resultado === "vitoria") {
    return foiMate ? t`Ganhaste ao ${nome} com mate` : t`Ganhaste ao ${nome}`;
  }
  if (partida.resultado === "derrota") {
    return foiMate ? t`O ${nome} deu-te mate` : t`Perdeste com o ${nome}`;
  }
  return partida.resultado === "empate" ? t`Empataste com o ${nome}` : t`Partida contra ${nome}`;
}

function textoDaPrecisao(partida) {
  const precisao = partida.analise?.precisao[partida.cor_minha] ?? null;
  if (precisao === null) {
    return t`Por analisar`;
  }
  const minha = letraDaCor(partida.cor_minha);
  const brilhantes = partida.analise.jogadas.filter((jogada) => jogada.cor === minha && jogada.tipo === "brilhante").length;
  if (brilhantes === 0) {
    return t`Precisão ${numero(precisao)} %`;
  }
  return brilhantes === 1 ? t`Precisão ${numero(precisao)} %, com uma brilhante` : t`Precisão ${numero(precisao)} %, com ${brilhantes} brilhantes`;
}

function textoDoRating(partidas) {
  const ultima = partidas.find((partida) => partida[partida.cor_minha].rating !== null);
  if (ultima === undefined) {
    return "";
  }
  const { rating } = ultima[ultima.cor_minha];
  const mesmas = partidas.filter((partida) => partida.ritmo === ultima.ritmo && partida.origem === ultima.origem);
  const maximo = Math.max(...mesmas.map((partida) => partida[partida.cor_minha].rating));
  const ritmo = NOME_RITMO[ultima.ritmo] ?? "";
  return rating === maximo ? t`${ritmo} ${rating}, o mais alto das tuas partidas` : `${ritmo} ${rating}`;
}

function cartaoUltima(partida, zonaTabuleiro) {
  const abertura = partida.analise?.abertura?.nome;
  const cor = t`De ${t(partida.cor_minha)}`;
  return criar("section", { class: "painel ultima-partida" }, zonaTabuleiro,
    criar("div", {},
      criar("p", { class: "fraco" }, t`Última partida`),
      criar("h2", {}, tituloDaPartida(partida)),
      criar("p", { class: "fraco" }, [abertura, cor].filter((parte) => parte).join(" · ")),
      criar("p", { class: "fraco" }, textoDaPrecisao(partida)),
      criar("a", { class: "botao-principal", href: `#analise/${partida.id}` }, t`Rever partida`, icone(ICONES.seta))));
}

function mostrarPosicaoFinal(zona, partida) {
  const { jogadas, fens } = posicoesDaPartida(partida.pgn);
  const ultima = jogadas.at(-1);
  return Chessground(zona, {
    fen: fens.at(-1),
    orientation: partida.cor_minha === "brancas" ? "white" : "black",
    lastMove: ultima === undefined ? undefined : [ultima.from, ultima.to],
    viewOnly: true,
    coordinates: false,
  });
}

function cartao(destino, desenho, titulo, detalhe) {
  return criar("a", { class: "painel cartao-inicio", href: destino }, icone(desenho), criar("h2", {}, titulo), criar("span", { class: "fraco" }, detalhe));
}

function cartaoPuzzles() {
  const quantos = contarPorFazer();
  if (quantos === 0) {
    return cartao("#correct", ICONE_ALVO, t`Sem puzzles por fazer hoje`, t`Podes treinar mais`);
  }
  return cartao("#correct", ICONE_ALVO, quantos === 1 ? t`1 puzzle para hoje` : t`${quantos} puzzles para hoje`, t`Tirados dos teus erros`);
}

function cartaoStudy() {
  const abertura = ultimaAberturaEstudada();
  if (abertura === null) {
    return cartao("#study", ICONE_LIVRO, t`Estudar uma abertura`, t`No Study`);
  }
  const pasta = PASTAS.find(({ id }) => id === abertura.pasta);
  const nome = pasta === undefined ? t(abertura.nome) : `${t(pasta.nome)}: ${t(abertura.nome)}`;
  return cartao(`#study/${abertura.id}`, ICONE_LIVRO, t`Continuar o Study`, nome);
}

function cartaoDeHoje(partidas) {
  const { vitorias, empates, derrotas } = resumirDia(partidas, diaDeHoje(Date.now()));
  const jogou = vitorias + empates + derrotas > 0;
  const parte = (classe, quantas) => criar("i", { class: classe, estilo: { flexGrow: quantas } });
  return criar("a", { class: "painel cartao-inicio", href: "#resumo" },
    criar("span", { class: "fraco" }, t`Resumo de hoje`),
    criar("h2", {}, jogou ? `${vitorias} W, ${empates} D, ${derrotas} L` : t`Ainda sem partidas com rating`),
    criar("div", { class: "barra-resultados" }, parte("vitorias", vitorias), parte("empates", empates), parte("derrotas", derrotas)));
}

function textoDoHabito(partidas) {
  const habito = habitoEntrePartidas(partidas);
  if (habito === null) {
    return "";
  }
  return habito.depoisDe === "vitoria"
    ? t`Depois de ganhares, baixas para ${habito.pontos} % dos pontos. Para um minuto antes da próxima.`
    : t`Depois de perderes, baixas para ${habito.pontos} % dos pontos. Para um minuto antes da próxima.`;
}

function semPartidas() {
  return criar("section", { class: "painel vazio" },
    criar("p", {}, t`Ainda não tens partidas aqui.`),
    criar("button", { class: "principal", onclick: perguntarUtilizador }, t`Ir buscar as minhas partidas`));
}

export function ecraInicio(raiz) {
  const conteudo = criar("div", { class: "inicio" });
  raiz.append(conteudo);
  let miniatura = null;

  function fecharMiniatura() {
    miniatura?.destroy();
    miniatura = null;
  }

  function desenhar() {
    fecharMiniatura();
    const comRating = partidasDoResumo();
    const ultima = loja.partidas[0];
    const utilizador = loja.definicoes.utilizador_chesscom || loja.definicoes.utilizador_lichess;
    const zonaTabuleiro = criar("div", { class: "tabuleiro" });
    conteudo.replaceChildren(
      criar("header", {}, criar("h1", {}, utilizador === "" ? t`Olá` : t`Olá, ${utilizador}`), criar("p", { class: "fraco" }, textoDoRating(comRating))),
      ultima === undefined ? semPartidas() : cartaoUltima(ultima, zonaTabuleiro),
      criar("div", { class: "cartoes-inicio" }, cartaoPuzzles(), cartaoStudy(), cartaoDeHoje(comRating)),
      criar("p", { class: "fraco" }, textoDoHabito(comRating)));
    if (ultima !== undefined) {
      miniatura = mostrarPosicaoFinal(zonaTabuleiro, ultima);
    }
  }

  desenhar();
  loja.eventos.addEventListener("partidas", desenhar);
  return () => {
    loja.eventos.removeEventListener("partidas", desenhar);
    fecharMiniatura();
  };
}
