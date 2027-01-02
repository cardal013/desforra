import { criar, icone, numero, sanComFiguras } from "./dom.js";
import { ICONES } from "./botoes.js";
import { loja } from "./loja.js";
import { TEMAS } from "./estatisticas.js";
import { contasDoRating, diaDeHoje, diasComPartidas, partidasComRating, resumirDia } from "./resumo.js";
import { LETRA_RESULTADO, NOME_RITMO, variacoesDeRating } from "./ecra_partidas.js";
import { regiao, t } from "./idioma.js";

const MS_POR_DIA = 24 * 3600 * 1000;

const TREINOS = {
  fechar: {
    titulo: t`Fechar os jogos ganhos`,
    porque: (quantos) => (quantos === 1 ? t`Tiveste 1 jogo ganho que fugiu.` : t`Tiveste ${quantos} jogos ganhos que fugiram.`),
    conselho: t`Quando estiveres a ganhar, antes de largar a peça pergunta: que xeques e capturas tem ele depois disto?`,
  },
  relogio: {
    titulo: t`O relógio`,
    porque: (quantos) => (quantos === 1 ? t`Perdeste 1 partida no tempo.` : t`Perdeste ${quantos} partidas no tempo.`),
    conselho: t`Gasta menos nas jogadas calmas. A 5 minutos, tenta chegar à jogada 25 com 1:30.`,
  },
  calma: {
    titulo: t`Jogar com calma`,
    porque: (quantos) => (quantos === 1
      ? t`Em 1 partida que não ganhaste erraste em 5 segundos ou menos, com tempo de sobra.`
      : t`Em ${quantos} partidas que não ganhaste erraste em 5 segundos ou menos, com tempo de sobra.`),
    conselho: t`Se ainda tens tempo, olha para o tabuleiro todo antes de jogar.`,
  },
};

function treinoDoDia({ chave, quantos, tema }) {
  if (chave !== "tema") {
    const { titulo, porque, conselho } = TREINOS[chave];
    return { titulo, porque: porque(quantos), conselho };
  }
  return {
    titulo: TEMAS[tema].nome,
    porque: quantos === 1 ? t`Foi o erro que mais repetiste: 1 vez.` : t`Foi o erro que mais repetiste: ${quantos} vezes.`,
    conselho: t`Faz os puzzles de hoje no Correct yourself.`,
  };
}

function nomeDoDia(dia) {
  const agora = Date.now();
  if (dia === diaDeHoje(agora)) {
    return t`Hoje`;
  }
  if (dia === diaDeHoje(agora - MS_POR_DIA)) {
    return t`Ontem`;
  }
  return new Date(`${dia}T12:00`).toLocaleDateString(regiao(), { weekday: "long", day: "numeric", month: "long" });
}

function mosaico(nome, valor, detalhe = null) {
  return criar("div", { class: "painel" }, criar("span", { class: "fraco" }, nome), criar("strong", {}, valor), detalhe);
}

export function adversarioDe(partida) {
  return partida[partida.cor_minha === "brancas" ? "pretas" : "brancas"];
}

function numeroDaJogada({ jogada, indice }) {
  return `${Math.floor(indice / 2) + 1}${jogada.cor === "w" ? "." : "..."} ${sanComFiguras(jogada.san)}`;
}

function oQueAconteceu(jogo) {
  if (jogo.noTempo) {
    return t`Acabou-se o tempo com o jogo ganho.`;
  }
  const { jogada } = jogo;
  let demora = "";
  if (jogada.gasto !== null) {
    demora = jogada.gasto < 1 ? t` em menos de 1 s` : t` em ${numero(jogada.gasto, 0)} s`;
  }
  return t`Tinhas ${jogada.vantagem_antes} % e jogaste ${numeroDaJogada(jogo)}${demora}. A melhor era ${sanComFiguras(jogada.melhor_san)}.`;
}

function linhaDaPartida(partida, texto, destino) {
  return criar("a", { class: "linha-resumo", href: destino },
    criar("span", { class: `resultado ${partida.resultado}`, title: t(partida.motivo) }, LETRA_RESULTADO[partida.resultado]),
    criar("b", {}, adversarioDe(partida).nome),
    criar("span", { class: "fraco" }, texto));
}

function linkDoMomento({ partida, indice }) {
  return `#analise/${partida.id}/${indice + 1}`;
}

function comSinal(valor) {
  const arredondado = Math.round(valor * 10) / 10;
  const sinal = arredondado > 0 ? "+" : arredondado < 0 ? "−" : "±";
  return sinal + numero(Math.abs(arredondado), Number.isInteger(arredondado) ? 0 : 1);
}

function mosaicosDeRating(partidas) {
  const variacoes = variacoesDeRating(loja.partidas);
  const ritmos = [...new Set(partidas.map((partida) => partida.ritmo))];
  return ritmos.map((ritmo) => {
    const doRitmo = partidas.filter((partida) => partida.ritmo === ritmo && variacoes.has(partida.id));
    if (doRitmo.length === 0) {
      return null;
    }
    const { total, porPartida, porVitoria, porDerrota } = contasDoRating(doRitmo, variacoes);
    const classe = total > 0 ? "subiu" : total < 0 ? "desceu" : "";
    const medias = [porVitoria === null ? null : t`${comSinal(porVitoria)} por W`, porDerrota === null ? null : t`${comSinal(porDerrota)} por L`];
    return mosaico(t`Rating ${NOME_RITMO[ritmo] ?? ""}`, String(doRitmo[0][doRitmo[0].cor_minha].rating),
      criar("div", { class: "medias-rating" },
        criar("span", { class: `variacao ${classe}` }, t`${comSinal(total)} no dia · ${comSinal(porPartida)} por partida`),
        criar("span", { class: "fraco", title: t`Média de pontos em cada vitória e em cada derrota` }, medias.filter((media) => media !== null).join(" · "))));
  });
}

function seccao(titulo, explicacao, linhas) {
  return linhas.length === 0 ? null : criar("section", { class: "painel" }, criar("h2", {}, titulo),
    explicacao === null ? null : criar("p", { class: "fraco" }, explicacao), linhas);
}

export function partidasDoResumo() {
  return partidasComRating(loja.partidas, variacoesDeRating(loja.partidas));
}

export function ecraResumo(raiz) {
  let diaEscolhido = null;
  const conteudo = criar("div", { class: "resumo-dia" });
  const titulo = criar("h2", {});
  const botaoAntes = criar("button", { "aria-label": t`Dia anterior`, title: t`Dia anterior`, onclick: () => mudarDia(1) }, icone(ICONES.anterior));
  const botaoDepois = criar("button", { "aria-label": t`Dia seguinte`, title: t`Dia seguinte`, onclick: () => mudarDia(-1) }, icone(ICONES.seguinte));
  const navegacao = criar("div", { class: "escolha-dia" }, botaoAntes, titulo, botaoDepois);
  raiz.append(criar("div", { class: "titulo-partidas" }, criar("h1", {}, t`Resumo do dia`), navegacao), conteudo);

  function mudarDia(passo) {
    const dias = diasComPartidas(partidasDoResumo());
    diaEscolhido = dias[dias.indexOf(diaEscolhido ?? dias[0]) + passo];
    desenhar();
  }

  function desenhar() {
    const dias = diasComPartidas(partidasDoResumo());
    navegacao.hidden = dias.length === 0;
    if (dias.length === 0) {
      conteudo.replaceChildren(criar("div", { class: "vazio" }, t`Ainda não há partidas com rating.`));
      return;
    }
    const dia = diaEscolhido ?? dias[0];
    const posicao = dias.indexOf(dia);
    botaoAntes.disabled = posicao === dias.length - 1;
    botaoDepois.disabled = posicao === 0;
    titulo.textContent = nomeDoDia(dia);

    const resumo = resumirDia(partidasDoResumo(), dia);
    const treino = resumo.treino === null ? null : treinoDoDia(resumo.treino);
    const aindaNaoJogou = diaEscolhido === null && dia !== diaDeHoje(Date.now());
    conteudo.replaceChildren(...[
      aindaNaoJogou ? criar("p", { class: "fraco" }, t`Hoje ainda não há partidas com rating. Este é o último dia em que jogaste.`) : null,
      resumo.porAnalisar === 0 ? null : criar("p", { class: "fraco" }, t`${resumo.porAnalisar === 1 ? t`Falta analisar 1 partida` : t`Falta analisar ${resumo.porAnalisar} partidas`}. O resumo completa-se sozinho.`),
      treino === null ? null : criar("section", { class: "painel destaque" },
        criar("span", { class: "fraco" }, t`A treinar`),
        criar("h2", {}, treino.titulo),
        criar("p", {}, `${treino.porque} ${treino.conselho}`)),
      criar("div", { class: "mosaicos" },
        mosaico(t`Partidas`, String(resumo.partidas.length), criar("span", { class: "fraco" }, `${resumo.vitorias} W · ${resumo.empates} D · ${resumo.derrotas} L`)),
        mosaicosDeRating(resumo.partidas),
        mosaico(t`Precisão média`, resumo.precisao === null ? "–" : `${numero(resumo.precisao)} %`),
        mosaico(t`Derrotas no tempo`, String(resumo.derrotasNoTempo)),
        mosaico(t`Erros à pressa`, String(resumo.errosAPressa), criar("span", { class: "fraco" }, t`5 s ou menos, com tempo`))),
      seccao(t`Jogos ganhos que fugiram`, t`Chegaste a ter 85 % de hipóteses ou mais. Carrega para ver a jogada.`,
        resumo.fugiram.map((jogo) => linhaDaPartida(jogo.partida, oQueAconteceu(jogo), linkDoMomento(jogo)))),
      seccao(t`Brilhantes`, null, resumo.brilhantes.map((momento) => linhaDaPartida(momento.partida, numeroDaJogada(momento), linkDoMomento(momento)))),
      seccao(t`Todas as partidas do dia`, null, resumo.partidas.map((partida) => {
        const precisao = partida.analise?.precisao[partida.cor_minha] ?? null;
        const texto = [t(partida.motivo), precisao === null ? t`por analisar` : t`precisão ${numero(precisao)} %`].join(" · ");
        return linhaDaPartida(partida, texto, `#analise/${partida.id}`);
      })),
    ].filter((parte) => parte !== null));
  }

  desenhar();
  loja.eventos.addEventListener("partidas", desenhar);
  return () => loja.eventos.removeEventListener("partidas", desenhar);
}
