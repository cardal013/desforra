import { criar, avisar, icone, medalha, numero, sanComFiguras, textoVantagem } from "./dom.js";
import { ICONES, acaoSecundaria, botaoIcone } from "./botoes.js";
import { loja, analisarJa, encontrarPartida, precisaDeAnalise } from "./loja.js";
import { MOTIVOS, MOTIVOS_DE_OUTROS, TIPOS, TIPOS_DE_ERRO, avaliacaoDePosicaoAcabada, avaliarExperiencia, posicoesDaPartida, vitoriaBrancas, vitoriaDe } from "./analise.js";
import { explicarJogada, mostrarExplicacao } from "./explicacao.js";
import { abrirGuardar, trocarFavorita } from "./ecra_partidas.js";
import { listarProblemas } from "./estatisticas.js";
import { nivelNaPartida } from "./nivel.js";
import { MotorDeMates, jogadasDoMate, procurarMate } from "./mate.js";
import { Motor } from "./motor.js";
import { criarBotaoSom } from "./botao_som.js";
import { criarPecasComidas } from "./pecas_comidas.js";
import { tocarJogada } from "./som.js";
import { Tabuleiro } from "./tabuleiro.js";
import { juntarJogada, procurarTentativa } from "./tentativas.js";
import { jogarUci, vantagemDeMaterial } from "./tatica.js";
import { Chess } from "../lib/chess.js";
import { t } from "./idioma.js";

const PROFUNDIDADE_AO_VIVO = 20;
const LINHAS_AO_VIVO = 3;
const PROFUNDIDADE_DO_VEREDICTO = 12;
const MOMENTOS_IMPORTANTES = ["brilhante", "grande", "imprecisao", "erro", "falhada", "grave"];
const FRASES = {
  brilhante: t`Um sacrifício que funciona.`,
  grande: t`Era a única jogada boa.`,
  melhor: t`Era a melhor jogada da posição.`,
  excelente: t`Quase tão boa como a melhor.`,
  boa: t`Serve, mas havia melhor.`,
  livro: t`Jogada conhecida da teoria.`,
  forcada: t`Era a única jogada possível.`,
  imprecisao: t`Perdeu um pouco de vantagem.`,
};
const LARGURA_GRAFICO = 400;
const ALTURA_GRAFICO = 90;
const MS_ENTRE_JOGADAS = 1000;
const AVALIACAO_INICIAL = { cp: 20, mate: null };

// A posição que se guardou em cada partida, enquanto a app está aberta: { indice, variante }.
const posicoesGuardadas = new Map();
// As jogadas experimentadas em cada partida, também só enquanto a app está aberta.
const tentativasPorPartida = new Map();

export function sequenciaEmSan(fen, ucis) {
  const jogo = new Chess(fen);
  const partes = [];
  for (const uci of ucis) {
    const numeroDaJogada = jogo.moveNumber();
    const jogamBrancas = jogo.turn() === "w";
    const jogada = jogarUci(jogo, uci);
    let prefixo = "";
    if (jogamBrancas) {
      prefixo = `${numeroDaJogada}. `;
    } else if (partes.length === 0) {
      prefixo = `${numeroDaJogada}… `;
    }
    partes.push(prefixo + sanComFiguras(jogada.san));
  }
  return partes.join(" ");
}

function textoRelogio(segundos) {
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const restantes = Math.floor(segundos % 60);
  const doisDigitos = (valor) => String(valor).padStart(2, "0");
  return horas > 0 ? `${horas}:${doisDigitos(minutos)}:${doisDigitos(restantes)}` : `${minutos}:${doisDigitos(restantes)}`;
}

export function criarBarraVantagem() {
  const enchimento = criar("i");
  const texto = criar("span");
  const elemento = criar("div", { class: "barra-vantagem" }, enchimento, texto);
  return {
    elemento,
    mostrar(avaliacao, orientacao) {
      const vitoria = vitoriaBrancas(avaliacao);
      const brancasEmBaixo = orientacao === "brancas";
      const brancasNaFrente = vitoria >= 50;
      elemento.classList.toggle("virada", !brancasEmBaixo);
      enchimento.style.height = `${vitoria}%`;
      texto.textContent = textoVantagem(avaliacao).replace(/[+−]/, "");
      texto.classList.toggle("claro", !brancasNaFrente);
      texto.classList.toggle("em-cima", brancasNaFrente !== brancasEmBaixo);
    },
  };
}

export function ecraAnalise(raiz, identificador, jogadaInicial = null) {
  if (encontrarPartida(identificador) === null) {
    const eDeOutro = identificador.startsWith("outro-");
    raiz.append(criar("div", { class: "vazio" }, eDeOutro ? t`As partidas de outras pessoas não ficam guardadas. Procura outra vez em Review Other Games.` : t`Essa partida não existe neste computador.`));
    return () => {};
  }

  let partida = encontrarPartida(identificador);
  const { jogadas, fens } = posicoesDaPartida(partida.pgn);
  let orientacao = partida.cor_minha;
  let indice = 0;
  // Jogadas experimentadas que estão no tabuleiro, fora da partida: { fen, uci }.
  let variante = [];
  // A tentativa a que essas jogadas pertencem; pode ter mais jogadas do que as que se veem.
  let tentativaAtual = null;
  const tentativas = tentativasPorPartida.get(identificador) ?? [];
  tentativasPorPartida.set(identificador, tentativas);
  // Jogada da partida a que se volta depois de ver a melhor, que parte da posição anterior a ela.
  let indiceCorrigido = null;
  let reproducao = null;
  let aExplicar = false;
  // O que o motor já disse de cada posição vista, para comparar o antes e o depois de uma jogada.
  const linhasPorFen = new Map();
  let ultimoVeredicto = "";
  let fechado = false;

  const motor = new Motor();
  const barra = criarBarraVantagem();
  const zonaTabuleiro = criar("div", { class: "tabuleiro" });
  const nomeDeCima = criar("div", { class: "nome-jogador" });
  const nomeDeBaixo = criar("div", { class: "nome-jogador" });
  const cabecalho = criar("header", { class: "cabecalho-revisao" });
  const botaoSom = criarBotaoSom();
  const texto = criar("div", { class: "texto-fala" });
  const botaoVoltar = criar("button", { onclick: () => irPara(indiceCorrigido ?? indice), hidden: true }, t`Voltar à partida`);
  const botaoMate = criar("button", { onclick: verMate, hidden: true, title: t`Ver no tabuleiro as jogadas até ao xeque-mate` });
  const fala = criar("div", { class: "fala" }, texto, criar("div", { class: "acoes-fala" }, botaoMate, botaoVoltar));
  const treinador = criar("div", { class: "treinador treinador-fixo" }, criar("img", { src: "treinador.svg", alt: "", width: 78, height: 84 }), fala);
  const linhasMotor = criar("div", { class: "linhas-motor" });
  const detalhesMotor = criar("details", { class: "detalhes-motor", hidden: true }, criar("summary", {}, t`Linhas do motor`), linhasMotor);
  const listaJogadas = criar("div", { class: "jogadas" });
  const listaTentativas = criar("div", { class: "jogadas tentativas", hidden: true });
  const listas = criar("div", { class: "listas" }, listaJogadas, listaTentativas);
  const grafico = criar("div", { class: "grafico" });
  const resumo = criar("div", { class: "painel resumo" });
  const botaoExplicar = acaoSecundaria(t`Explicar`, ICONES.lampada, alternarExplicacao);
  botaoExplicar.title = t`Explicar por palavras o que cada jogada faz e porque é boa ou má`;
  const botaoProximo = acaoSecundaria(t`Próximo`, ICONES.seta, irParaProximoMomento);
  botaoProximo.title = t`Próximo momento importante`;
  const botaoMelhor = acaoSecundaria(t`Melhor`, ICONES.seta, verMelhorJogada);
  botaoMelhor.title = t`Ver a jogada que devia ter sido feita`;
  const botaoIrParaGuardada = acaoSecundaria(t`Ir para a posição`, ICONES.regressar, irParaPosicaoGuardada);
  botaoIrParaGuardada.disabled = !posicoesGuardadas.has(identificador);
  const botaoReproduzir = botaoIcone(t`Reproduzir`, ICONES.reproduzir, alternarReproducao);

  raiz.append(criar("div", { class: "mesa" },
    criar("div", {},
      nomeDeCima,
      criar("div", { class: "zona-tabuleiro" }, barra.elemento, zonaTabuleiro),
      nomeDeBaixo),
    criar("div", { class: "lado" },
      criar("section", { class: "painel revisao" },
        cabecalho,
        treinador,
        criar("div", { class: "acoes-principais" },
          botaoExplicar,
          botaoMelhor,
          botaoProximo),
        detalhesMotor,
        listas,
        grafico,
        criar("div", { class: "comandos" },
          botaoIcone(t`Início`, ICONES.inicio, () => irPara(0)),
          botaoIcone(t`Jogada anterior`, ICONES.anterior, recuar),
          botaoReproduzir,
          botaoIcone(t`Próxima jogada`, ICONES.seguinte, avancar),
          botaoIcone(t`Fim`, ICONES.fim, () => irPara(jogadas.length))),
        criar("div", { class: "acoes-posicao" },
          acaoSecundaria(t`Guardar posição`, ICONES.guardar, guardarPosicao),
          botaoIrParaGuardada),
        criar("div", { class: "acoes-secundarias" },
          acaoSecundaria(t`Virar`, ICONES.virar, virar),
          acaoSecundaria(t`Partilhar`, ICONES.partilhar, partilhar),
          acaoSecundaria(t`Abrir no Lichess`, ICONES.abrir, abrirNoLichess))),
      resumo)));
  const tabuleiro = new Tabuleiro(zonaTabuleiro, experimentar);

  function fenAtual() {
    return variante.length > 0 ? variante.at(-1).fen : fens[indice];
  }

  function irPara(novoIndice) {
    pararReproducao();
    mudarPara(novoIndice);
  }

  function mudarPara(novoIndice) {
    variante = [];
    tentativaAtual = null;
    indiceCorrigido = null;
    const indiceAntigo = indice;
    indice = Math.max(0, Math.min(jogadas.length, novoIndice));
    if (indice !== indiceAntigo && indice > 0) {
      tocarJogada(jogadas[indice - 1].san, partida.analise?.jogadas[indice - 1].tipo);
    }
    mostrarPosicao();
  }

  function mostrarBotaoReproduzir(nome, desenho) {
    botaoReproduzir.setAttribute("aria-label", nome);
    botaoReproduzir.dataset.dica = nome;
    botaoReproduzir.replaceChildren(icone(desenho));
  }

  function pararReproducao() {
    clearInterval(reproducao);
    reproducao = null;
    mostrarBotaoReproduzir(t`Reproduzir`, ICONES.reproduzir);
  }

  function comecarReproducao() {
    clearInterval(reproducao);
    mostrarBotaoReproduzir(t`Pausa`, ICONES.pausa);
    reproducao = setInterval(reproduzirSeguinte, MS_ENTRE_JOGADAS);
  }

  function alternarReproducao() {
    if (reproducao !== null) {
      pararReproducao();
      return;
    }
    if (!avancarNaTentativa()) {
      const estaNoFim = indice === jogadas.length;
      mudarPara(estaNoFim ? 0 : indice + 1);
    }
    comecarReproducao();
  }

  function reproduzirSeguinte() {
    if (variante.length > 0) {
      if (!avancarNaTentativa()) {
        pararReproducao();
      }
      return;
    }
    if (indice === jogadas.length) {
      pararReproducao();
      return;
    }
    mudarPara(indice + 1);
  }

  async function partilhar() {
    const temLigacao = partida.url !== "";
    try {
      await navigator.clipboard.writeText(temLigacao ? partida.url : partida.pgn);
      avisar(temLigacao ? t`Ligação da partida copiada.` : t`PGN da partida copiado.`);
    } catch {
      avisar(t`O browser não deixou copiar.`, true);
    }
  }

  function recuar() {
    if (variante.length > 0) {
      pararReproducao();
      variante.pop();
      if (variante.length === 0) {
        indiceCorrigido = null;
        tentativaAtual = null;
      }
      mostrarPosicao();
      return;
    }
    irPara(indice - 1);
  }

  function avancar() {
    if (variante.length === 0) {
      irPara(indice + 1);
      return;
    }
    pararReproducao();
    avancarNaTentativa();
  }

  function avancarNaTentativa() {
    const seguinte = variante.length === 0 ? undefined : tentativaAtual?.jogadas[variante.length];
    if (seguinte === undefined) {
      return false;
    }
    tocarJogada(seguinte.san);
    variante.push(seguinte);
    mostrarPosicao();
    return true;
  }

  // As jogadas até ao mate entram na tabela das tentativas e passam sozinhas no tabuleiro.
  async function verMate() {
    const fen = fenAtual();
    pararReproducao();
    botaoMate.disabled = true;
    let motorDoMate = null;
    const ucis = await procurarMate(fen, linhasPorFen.get(fen)?.[0], (posicao) => {
      motorDoMate ??= new MotorDeMates();
      botaoMate.textContent = t`A procurar o mate…`;
      return motorDoMate.procurar(posicao);
    });
    motorDoMate?.fechar();
    botaoMate.disabled = false;
    if (fechado || fen !== fenAtual()) {
      return;
    }
    if (ucis === null) {
      mostrarPosicao();
      avisar(t`Este mate é demasiado longo: não consegui encontrar as jogadas todas.`, true);
      return;
    }
    const doMate = jogadasDoMate(fen, ucis);
    const mate = Math.ceil(ucis.length / 2) * Math.sign(doMate[0].linhaDoMate.mate);
    linhasPorFen.set(fen, [{ ...doMate[0].linhaDoMate, mate, pv: ucis, acabou: false }]);
    const inicio = variante.length;
    let caminho = [...variante];
    for (const jogada of doMate) {
      tentativaAtual = juntarJogada(tentativas, tentativaAtual, indice, caminho, jogada);
      caminho = tentativaAtual.jogadas.slice(0, caminho.length + 1);
      caminho.at(-1).linhaDoMate = jogada.linhaDoMate;
    }
    if (inicio === 0 && tentativaAtual.jogadas.length === ucis.length) {
      tentativaAtual.mateEm = Math.ceil(ucis.length / 2);
    }
    avancarPara(inicio + 1);
    comecarReproducao();
  }

  function avancarPara(quantas) {
    variante = tentativaAtual.jogadas.slice(0, quantas);
    tocarJogada(variante.at(-1).san);
    mostrarPosicao();
  }

  function alternarExplicacao() {
    aExplicar = !aExplicar;
    botaoExplicar.setAttribute("aria-pressed", String(aExplicar));
    mostrarPosicao();
  }

  function haviaMelhor(analisada) {
    return analisada.uci !== analisada.melhor && !["livro", "brilhante", "grande"].includes(analisada.tipo);
  }

  function verMelhorJogada() {
    const { melhor } = partida.analise.jogadas[indice - 1];
    const jogada = jogarUci(new Chess(fens[indice - 1]), melhor);
    pararReproducao();
    indiceCorrigido = indice;
    indice -= 1;
    tocarJogada(jogada.san);
    variante = [{ fen: jogada.after, uci: jogada.lan, san: jogada.san, cor: jogada.color, comida: jogada.captured }];
    tentativaAtual = procurarTentativa(tentativas, indice, variante);
    mostrarPosicao();
  }

  function irParaProximoMomento() {
    const inicio = indiceCorrigido ?? indice;
    const seguintes = partida.analise === null ? [] : partida.analise.jogadas.slice(inicio);
    const distancia = seguintes.findIndex((jogada) => MOMENTOS_IMPORTANTES.includes(jogada.tipo));
    irPara(distancia === -1 ? jogadas.length : inicio + distancia + 1);
  }

  function guardarPosicao() {
    posicoesGuardadas.set(identificador, { indice, variante: [...variante], indiceCorrigido });
    botaoIrParaGuardada.disabled = false;
    avisar(t`Posição guardada.`);
  }

  function irParaPosicaoGuardada() {
    const guardada = posicoesGuardadas.get(identificador);
    pararReproducao();
    indice = guardada.indice;
    variante = [...guardada.variante];
    indiceCorrigido = guardada.indiceCorrigido;
    tentativaAtual = variante.length === 0 ? null : procurarTentativa(tentativas, indice, variante);
    mostrarPosicao();
  }

  function virar() {
    orientacao = orientacao === "brancas" ? "pretas" : "brancas";
    mostrarPosicao();
  }

  function abrirNoLichess() {
    window.open(`https://lichess.org/analysis/standard/${fenAtual().replaceAll(" ", "_")}`, "_blank", "noopener");
  }

  function experimentar(jogada) {
    const eAJogadaDaPartida = variante.length === 0 && indice < jogadas.length && jogadas[indice].lan === jogada.lan;
    if (eAJogadaDaPartida) {
      irPara(indice + 1);
      return;
    }
    pararReproducao();
    tocarJogada(jogada.san);
    const nova = { fen: jogada.after, uci: jogada.lan, san: jogada.san, cor: jogada.color, comida: jogada.captured };
    tentativaAtual = juntarJogada(tentativas, tentativaAtual, indice, variante, nova);
    variante = tentativaAtual.jogadas.slice(0, variante.length + 1);
    mostrarPosicao();
  }

  function pecasComidasPor(cor) {
    const daPartida = jogadas.slice(0, indice).map((jogada) => ({ cor: jogada.color, comida: jogada.captured }));
    return [...daPartida, ...variante].filter((jogada) => jogada.cor === cor && jogada.comida).map((jogada) => jogada.comida);
  }

  function mostrarNomes() {
    const vantagemDasBrancas = vantagemDeMaterial(fenAtual());
    const corDeCima = orientacao === "brancas" ? "pretas" : "brancas";
    for (const [elemento, cor] of [[nomeDeCima, corDeCima], [nomeDeBaixo, orientacao]]) {
      const jogador = partida[cor];
      const relogio = relogioDe(cor);
      const letra = cor === "brancas" ? "w" : "b";
      const vantagem = letra === "w" ? vantagemDasBrancas : -vantagemDasBrancas;
      elemento.replaceChildren(
        criar("i", { class: `cor ${cor}` }), criar("b", {}, jogador.nome),
        criar("span", { class: "fraco" }, jogador.rating === null ? "" : `(${jogador.rating})`),
        criarPecasComidas(pecasComidasPor(letra), letra, vantagem),
        ...(relogio === null ? [] : [criar("span", { class: "relogio" }, textoRelogio(relogio))]));
    }
  }

  function relogioDe(cor) {
    if (partida.analise === null) {
      return null;
    }
    const letra = cor === "brancas" ? "w" : "b";
    const feitas = partida.analise.jogadas.slice(0, indice).filter((jogada) => jogada.cor === letra);
    return feitas.length === 0 ? null : feitas.at(-1).relogio;
  }

  function mostrarPosicao() {
    const analisada = variante.length === 0 && indice > 0 && partida.analise ? partida.analise.jogadas[indice - 1] : null;
    let ultima = null;
    if (variante.length > 0) {
      ultima = variante.at(-1).uci;
    } else if (indice > 0) {
      ultima = jogadas[indice - 1].lan;
    }
    const foiErro = analisada !== null && analisada.perda >= 5;
    tabuleiro.mostrar({
      fen: fenAtual(), orientacao, ultima,
      tipo: analisada ? TIPOS[analisada.tipo] : null,
      seta: foiErro ? analisada.melhor : null,
      setaResposta: foiErro && aExplicar ? respostaNaPartida()[0] : null,
    });
    if (analisada) {
      barra.mostrar(analisada, orientacao);
    }
    detalhesMotor.hidden = !aExplicar;
    treinador.classList.toggle("a-explicar", aExplicar);
    botaoMelhor.disabled = analisada === null || !haviaMelhor(analisada);
    mostrarNomes();
    mostrarComentario(analisada);
    texto.scrollTop = 0;
    mostrarTentativas();
    marcarJogada();
    analisarAoVivo();
  }

  function falar({ titulo, linhas, tipo = null, avaliacao = null }) {
    texto.replaceChildren(
      criar("div", { class: "titulo-fala" },
        tipo === null ? null : medalha(tipo),
        criar("b", {}, titulo),
        avaliacao === null ? null : criar("span", { class: "avaliacao" }, textoVantagem(avaliacao))),
      ...linhas.map((linha) => criar("div", {}, linha)));
    const temMate = Boolean(avaliacao?.mate) && !avaliacao.acabou;
    botaoMate.hidden = !temMate;
    if (temMate) {
      botaoMate.textContent = t`Ver mate em ${Math.abs(avaliacao.mate)} das ${t(avaliacao.mate > 0 ? "brancas" : "pretas")}`;
    }
  }

  function mostrarComentario(analisada) {
    botaoVoltar.hidden = variante.length === 0;
    if (variante.length > 0) {
      ultimoVeredicto = "";
      falar({ titulo: sanComFiguras(variante.at(-1).san), linhas: [t`A avaliar…`] });
      return;
    }
    if (partida.analise === null) {
      mostrarAvanco();
      return;
    }
    if (analisada === null) {
      falar({ titulo: partida.analise.abertura.nome, linhas: [t`Usa as setas do teclado, ou "Próximo" para saltar para os momentos importantes.`] });
      return;
    }

    const tipo = TIPOS[analisada.tipo];
    const linhas = [];
    const oProblemaJaDizTudo = aExplicar && haviaMelhor(analisada);
    if (!oProblemaJaDizTudo) {
      linhas.push(fraseDaJogada(analisada));
    }
    if (aExplicar) {
      linhas.push(...explicarDaPartida(analisada));
    } else if (haviaMelhor(analisada) && MOMENTOS_IMPORTANTES.includes(analisada.tipo)) {
      linhas.push(t`A melhor era ${sanComFiguras(analisada.melhor_san)}.`);
    }
    falar({ titulo: `${sanComFiguras(analisada.san)} · ${tipo.nome}`, linhas, tipo, avaliacao: { ...analisada, acabou: analisada.san.endsWith("#") } });
  }

  function minhaLetra() {
    return partida.cor_minha === "brancas" ? "w" : "b";
  }

  // A última jogada não tem seguinte na análise; aí vale o que o motor disser ao vivo.
  function respostaNaPartida() {
    const seguinte = partida.analise.jogadas[indice];
    return (seguinte ? seguinte.seguimento : linhasPorFen.get(fens[indice])?.[0].pv.slice(0, 6)) ?? [];
  }

  function linhasDaExplicacao({ cor, fenAntes, avaliacaoAntes, avaliacaoDepois, ...resto }) {
    const sinal = cor === "w" ? 1 : -1;
    const explicacao = explicarJogada({
      ...resto, fenAntes, eMinha: cor === minhaLetra(), deOutros: partida.de_outro,
      vitoriaAntes: vitoriaDe(cor, avaliacaoAntes), vitoriaDepois: vitoriaDe(cor, avaliacaoDepois),
      mateAntes: (avaliacaoAntes.mate ?? 0) * sinal, mateDepois: (avaliacaoDepois.mate ?? 0) * sinal,
    });
    const linhas = mostrarExplicacao(explicacao);
    if (resto.sequenciaMelhor[0] !== resto.uci) {
      linhas.push(t`Continuação da melhor: ${sequenciaEmSan(fenAntes, resto.sequenciaMelhor.slice(0, 5))}`);
    }
    return linhas;
  }

  function explicarDaPartida(analisada) {
    const anterior = partida.analise.jogadas[indice - 2];
    return linhasDaExplicacao({
      cor: analisada.cor, fenAntes: fens[indice - 1], uci: analisada.uci,
      anterior: jogadas[indice - 2]?.captured ?? null,
      sequenciaMelhor: analisada.seguimento, sequenciaResposta: respostaNaPartida(),
      avaliacaoAntes: anterior ?? AVALIACAO_INICIAL, avaliacaoDepois: analisada,
    });
  }

  function explicarExperiencia(linhasAntes, linhasDepois) {
    const { uci, cor } = variante.at(-1);
    const jogadaAnterior = variante.length > 1 ? variante.at(-2).comida : jogadas[indice - 1]?.captured;
    return linhasDaExplicacao({
      cor, uci, fenAntes: fenAntesDaExperiencia(), anterior: jogadaAnterior ?? null,
      sequenciaMelhor: linhasAntes[0].pv.slice(0, 6), sequenciaResposta: linhasDepois[0].pv.slice(0, 6),
      avaliacaoAntes: linhasAntes[0], avaliacaoDepois: linhasDepois[0],
    });
  }

  function mostrarVeredicto(linhasDepois) {
    const { uci, san, cor } = variante.at(-1);
    const fenAntes = fenAntesDaExperiencia();
    const linhasAntes = linhasPorFen.get(fenAntes);
    const aindaECedo = linhasDepois[0].profundidade < PROFUNDIDADE_DO_VEREDICTO;
    if (linhasAntes === undefined || aindaECedo) {
      return;
    }
    const eAMelhorDaAnalise = (indiceCorrigido !== null && variante.length === 1) || variante.at(-1).linhaDoMate !== undefined;
    const chave = eAMelhorDaAnalise ? "melhor" : avaliarExperiencia(uci, cor, linhasAntes, linhasDepois);
    const veredicto = `${chave} ${textoVantagem(linhasDepois[0])}`;
    if (veredicto === ultimoVeredicto) {
      return;
    }
    ultimoVeredicto = veredicto;
    const tipo = TIPOS[chave];
    Object.assign(variante.at(-1), { tipo: chave, avaliacao: linhasDepois[0] });
    mostrarTentativas();
    let linhas = chave === "melhor" ? [FRASES.melhor] : [t`Melhor: ${sequenciaEmSan(fenAntes, linhasAntes[0].pv.slice(0, 5))}`];
    if (aExplicar) {
      linhas = explicarExperiencia(linhasAntes, linhasDepois);
    }
    falar({ titulo: `${sanComFiguras(san)} · ${tipo.nome}`, linhas, tipo, avaliacao: linhasDepois[0] });
    tabuleiro.porMedalha(tipo, uci.slice(2, 4));
  }

  function fraseDaJogada(analisada) {
    const temMotivo = TIPOS_DE_ERRO.includes(analisada.tipo) && analisada.motivo;
    if (!temMotivo) {
      return FRASES[analisada.tipo] ?? "";
    }
    if (partida.de_outro) {
      return `${MOTIVOS_DE_OUTROS[analisada.motivo]}.`;
    }
    return analisada.cor === minhaLetra() ? `${MOTIVOS[analisada.motivo]}.` : textoDoAdversario(analisada.motivo);
  }

  function textoDoAdversario(motivo) {
    const textos = {
      mate_permitido: t`O adversário deixou-te dar mate.`,
      mate_falhado: t`O adversário falhou um mate.`,
      peca_sem_defesa: t`O adversário deixou uma peça ao ataque.`,
      tatica_sofrida: t`O adversário não viu uma tática tua.`,
      ganho_falhado: t`O adversário não viu que ganhava material.`,
      peao_perdido: t`O adversário perdeu um peão.`,
      posicional: t`O adversário piorou a posição dele.`,
    };
    return textos[motivo];
  }

  function mostrarAvanco() {
    const estaNaVez = loja.emAnalise === identificador;
    const barraDeAvanco = criar("progress", { max: 1, value: estaNaVez ? loja.avanco : 0 });
    const titulo = estaNaVez ? t`A analisar… ${Math.round(loja.avanco * 100)} %` : t`À espera da vez…`;
    falar({ titulo, linhas: [barraDeAvanco] });
  }

  function fenAntesDaExperiencia() {
    return variante.length > 1 ? variante.at(-2).fen : fens[indice];
  }

  // Sem o antes não há veredicto. Devolve false se entretanto se mudou de posição.
  async function avaliarPosicaoAnterior() {
    const fenAntes = fenAntesDaExperiencia();
    const conhecidas = linhasPorFen.get(fenAntes);
    if (conhecidas !== undefined && conhecidas[0].profundidade >= PROFUNDIDADE_DO_VEREDICTO) {
      return true;
    }
    const linhas = await motor.analisar(fenAntes, { profundidade: PROFUNDIDADE_DO_VEREDICTO, numeroLinhas: LINHAS_AO_VIVO });
    if (linhas === null) {
      return false;
    }
    linhasPorFen.set(fenAntes, linhas);
    return true;
  }

  async function analisarAoVivo() {
    const fen = fenAtual();
    const acabada = avaliacaoDePosicaoAcabada(fen);
    if (acabada !== null) {
      motor.parar();
      barra.mostrar(acabada[0], orientacao);
      linhasMotor.replaceChildren(criar("div", {}, acabada[0].mate === null ? t`Empate` : t`Xeque-mate`));
      if (variante.length > 0) {
        mostrarVeredicto([{ ...acabada[0], profundidade: PROFUNDIDADE_AO_VIVO }]);
      }
      return;
    }
    const linhaDoMate = variante.at(-1)?.linhaDoMate;
    if (linhaDoMate !== undefined && linhasPorFen.has(fenAntesDaExperiencia())) {
      motor.parar();
      mostrarLinhas(fen, [linhaDoMate]);
      return;
    }
    if (variante.length > 0 && !(await avaliarPosicaoAnterior())) {
      return;
    }
    await motor.analisar(fen, {
      profundidade: PROFUNDIDADE_AO_VIVO,
      numeroLinhas: LINHAS_AO_VIVO,
      aoAtualizar: (linhas) => mostrarLinhas(fen, linhas),
    });
  }

  function mostrarLinhas(fen, linhas) {
    if (fen !== fenAtual()) {
      return;
    }
    if (variante.length > 0 || partida.analise === null || indice === 0) {
      barra.mostrar(linhas[0], orientacao);
    }
    const faltavaAResposta = !linhasPorFen.has(fen);
    linhasPorFen.set(fen, linhas);
    if (variante.length > 0) {
      mostrarVeredicto(linhas);
    } else if (faltavaAResposta && aExplicar && partida.analise !== null && indice > 0 && indice === jogadas.length) {
      mostrarComentario(partida.analise.jogadas[indice - 1]);
    }
    const elementos = linhas.map((linha) => {
      const eNegativa = vitoriaBrancas(linha) < 50;
      return criar("div", {}, criar("b", { class: eNegativa ? "negativo" : "" }, textoVantagem(linha)), sequenciaEmSan(fen, linha.pv.slice(0, 8)));
    });
    linhasMotor.replaceChildren(criar("div", { class: "fraco" }, t`Stockfish 19 · profundidade ${linhas[0].profundidade}`), ...elementos);
  }

  function mostrarCabecalho() {
    const botao = (nome, desenho, aoCarregar) => criar("button", { "aria-label": nome, title: nome, onclick: aoCarregar }, icone(desenho));
    const favorita = botao(partida.favorita ? t`Tirar dos favoritos` : t`Pôr nos favoritos`, ICONES.coracao, () => trocarFavorita(identificador));
    favorita.classList.toggle("ligado", partida.favorita);
    const guardar = botao(partida.pasta === "" ? t`Guardar numa pasta` : t`Na pasta ${partida.pasta}`, ICONES.pasta, () => abrirGuardar(identificador));
    guardar.classList.toggle("ligado", partida.pasta !== "");
    cabecalho.replaceChildren(
      botao(t`Voltar às partidas`, ICONES.voltar, () => { location.hash = partida.de_outro ? "#outros" : "#partidas"; }),
      partida.de_outro ? "" : favorita,
      criar("h1", {}, partida.nome || t`Revisão da partida`),
      botaoSom,
      partida.de_outro ? "" : guardar,
      partida.url === "" ? "" : botao(t`Ver no ${partida.origem}`, ICONES.abrir, () => window.open(partida.url, "_blank", "noopener")));
  }

  function botaoDaJogada(i) {
    const { san, color } = jogadas[i];
    const tipo = partida.analise ? partida.analise.jogadas[i].tipo : null;
    const eImportante = MOMENTOS_IMPORTANTES.includes(tipo);
    return criar("button", { "data-indice": i + 1, estilo: { color: eImportante ? TIPOS[tipo].cor : "" }, onclick: () => irPara(i + 1) },
      criar("span", { class: "lugar-medalha" }, eImportante ? medalha(TIPOS[tipo], true) : null),
      criar("span", { class: "san" }, sanComFiguras(san, color)));
  }

  function mostrarLista() {
    listaJogadas.replaceChildren();
    const comecamPretas = jogadas.length > 0 && jogadas[0].color === "b";
    const primeiroNumero = new Chess(fens[0]).moveNumber();
    const desvio = comecamPretas ? 1 : 0;
    const numeroDeLinhas = Math.ceil((jogadas.length + desvio) / 2);
    for (let linha = 0; linha < numeroDeLinhas; linha++) {
      const brancas = linha * 2 - desvio;
      const pretas = brancas + 1;
      listaJogadas.append(criar("div", { class: "linha-jogadas" },
        criar("span", {}, `${primeiroNumero + linha}.`),
        brancas >= 0 ? botaoDaJogada(brancas) : criar("span", {}, "…"),
        pretas < jogadas.length ? botaoDaJogada(pretas) : null));
    }
    const resultado = partida.pgn.match(/\[Result "([^"]+)"\]/);
    if (resultado !== null && resultado[1] !== "*") {
      listaJogadas.append(criar("div", { class: "linha-jogadas" }, criar("span", {}, resultado[1])));
    }
  }

  function irParaTentativa(tentativa, quantas) {
    pararReproducao();
    indiceCorrigido = null;
    indice = tentativa.indice;
    tentativaAtual = tentativa;
    variante = tentativa.jogadas.slice(0, quantas);
    tocarJogada(variante.at(-1).san);
    mostrarPosicao();
  }

  function apagarTentativas(quais) {
    const estavaNumaDelas = quais.includes(tentativaAtual);
    quais.forEach((tentativa) => tentativas.splice(tentativas.indexOf(tentativa), 1));
    if (estavaNumaDelas) {
      irPara(indice);
    } else {
      mostrarTentativas();
    }
  }

  function tituloDaTentativa({ indice: inicio, mateEm }) {
    if (mateEm !== undefined) {
      return t`Mate em ${mateEm}`;
    }
    if (inicio === jogadas.length) {
      return t`Depois do fim`;
    }
    const { san, color } = jogadas[inicio];
    return t`Em vez de ${new Chess(fens[inicio]).moveNumber()}${color === "w" ? "." : "…"} ${sanComFiguras(san, color)}`;
  }

  function botaoDaTentativa(tentativa, i) {
    const { san, cor, tipo } = tentativa.jogadas[i];
    const eAtual = tentativa === tentativaAtual && variante.length === i + 1;
    return criar("button", { class: eAtual ? "atual" : null, onclick: () => irParaTentativa(tentativa, i + 1) },
      criar("span", { class: "san" }, sanComFiguras(san, cor)),
      tipo === undefined ? null : medalha(TIPOS[tipo], true));
  }

  function blocoDaTentativa(tentativa) {
    const primeiroNumero = new Chess(fens[tentativa.indice]).moveNumber();
    const desvio = tentativa.jogadas[0].cor === "b" ? 1 : 0;
    const linhas = [];
    for (let i = -desvio; i < tentativa.jogadas.length; i += 2) {
      linhas.push(criar("div", { class: "linha-jogadas" },
        criar("span", {}, `${primeiroNumero + linhas.length}.`),
        i < 0 ? criar("span", {}, "…") : botaoDaTentativa(tentativa, i),
        i + 1 < tentativa.jogadas.length ? botaoDaTentativa(tentativa, i + 1) : null));
    }
    const { avaliacao } = tentativa.jogadas.at(-1);
    return criar("section", { class: tentativa === tentativaAtual ? "tentativa ativa" : "tentativa" },
      criar("header", {},
        criar("span", {}, tituloDaTentativa(tentativa)),
        avaliacao === undefined ? null : criar("b", { title: t`Avaliação no fim da tentativa` }, textoVantagem(avaliacao)),
        criar("button", { "aria-label": t`Apagar esta tentativa`, title: t`Apagar esta tentativa`, onclick: () => apagarTentativas([tentativa]) }, "×")),
      linhas);
  }

  function mostrarTentativas() {
    const haTentativas = tentativas.length > 0;
    listaTentativas.hidden = !haTentativas;
    listas.classList.toggle("com-tentativas", haTentativas);
    if (!haTentativas) {
      listaTentativas.replaceChildren();
      return;
    }
    const altura = listaTentativas.scrollTop;
    listaTentativas.replaceChildren(
      criar("div", { class: "titulo-tentativas" }, criar("b", {}, t`As tuas tentativas`),
        criar("button", { onclick: () => apagarTentativas([...tentativas]) }, t`Limpar`)),
      ...[...tentativas].reverse().map(blocoDaTentativa));
    listaTentativas.scrollTop = altura;
    // Só a lista se desloca: o scrollIntoView puxava também a página.
    const atual = listaTentativas.querySelector("button.atual");
    if (atual !== null) {
      const topo = atual.getBoundingClientRect().top - listaTentativas.getBoundingClientRect().top;
      const fundo = topo + atual.offsetHeight - listaTentativas.clientHeight;
      listaTentativas.scrollTop += Math.min(topo, 0) + Math.max(fundo, 0);
    }
  }

  function marcarJogada() {
    for (const botao of listaJogadas.querySelectorAll("button")) {
      const eAtual = Number(botao.dataset.indice) === indice;
      botao.classList.toggle("atual", eAtual);
      if (eAtual) {
        const meio = botao.offsetTop - listaJogadas.offsetTop - listaJogadas.clientHeight / 2;
        listaJogadas.scrollTop = meio;
      }
    }
    const cursor = grafico.querySelector(".cursor");
    if (cursor !== null) {
      const x = (indice / jogadas.length) * LARGURA_GRAFICO;
      cursor.setAttribute("x1", x);
      cursor.setAttribute("x2", x);
    }
  }

  function mostrarGrafico() {
    grafico.hidden = partida.analise === null;
    if (partida.analise === null) {
      return;
    }
    const valores = [50, ...partida.analise.jogadas.map(vitoriaBrancas)];
    const pontos = valores.map((valor, i) => `${(i / jogadas.length) * LARGURA_GRAFICO},${ALTURA_GRAFICO * (1 - valor / 100)}`);
    const marcas = partida.analise.jogadas.map((jogada, i) => {
      if (!["brilhante", "grande", ...TIPOS_DE_ERRO].includes(jogada.tipo)) {
        return "";
      }
      const [x, y] = pontos[i + 1].split(",");
      return `<ellipse cx="${x}" cy="${y}" rx="3.5" ry="3.5" fill="${TIPOS[jogada.tipo].cor}" stroke="#262421"/>`;
    });
    // Só entram aqui números, cores e textos da app, por isso é seguro usar innerHTML.
    grafico.innerHTML = `<svg viewBox="0 0 ${LARGURA_GRAFICO} ${ALTURA_GRAFICO}" preserveAspectRatio="none" role="img" aria-label="${t`Vantagem ao longo da partida`}">`
      + `<rect width="100%" height="100%" fill="#403d39"/><polygon points="0,${ALTURA_GRAFICO} ${pontos.join(" ")} ${LARGURA_GRAFICO},${ALTURA_GRAFICO}" fill="#f1f1f0"/>`
      + `<line x1="0" x2="${LARGURA_GRAFICO}" y1="45" y2="45" stroke="#8b8987"/><line class="cursor" y1="0" y2="${ALTURA_GRAFICO}" stroke="#81b64c" stroke-width="2"/>${marcas.join("")}</svg>`;
    const desenho = grafico.firstElementChild;
    const indiceDoRato = (evento) => {
      const area = desenho.getBoundingClientRect();
      return Math.round(((evento.clientX - area.left) / area.width) * jogadas.length);
    };
    desenho.addEventListener("click", (evento) => irPara(indiceDoRato(evento)));
    desenho.addEventListener("pointermove", (evento) => {
      const i = Math.max(1, Math.min(jogadas.length, indiceDoRato(evento)));
      const jogada = partida.analise.jogadas[i - 1];
      grafico.title = `${Math.ceil(i / 2)}${jogada.cor === "w" ? "." : "…"} ${jogada.san}: ${textoVantagem(jogada)} (${TIPOS[jogada.tipo].nome})`;
    });
  }

  function mostrarResumo() {
    const { analise } = partida;
    resumo.hidden = analise === null;
    if (analise === null) {
      return;
    }
    const contar = (tipo, cor) => analise.jogadas.filter((jogada) => jogada.tipo === tipo && jogada.cor === cor).length;
    const linhas = Object.entries(TIPOS).map(([chave, tipo]) => criar("tr", {},
      criar("td", {}, tipo.nome), criar("td", {}, String(contar(chave, "w"))), criar("td", {}, medalha(tipo, true)), criar("td", {}, String(contar(chave, "b")))));
    const caixa = (nome, valor, cor) => {
      const nivel = nivelNaPartida(partida, cor);
      return criar("div", {},
        criar("span", { class: "fraco" }, nome), criar("strong", {}, valor === null ? "–" : numero(valor)),
        nivel === null ? null : criar("span", { class: "nivel", title: t`Jogou como alguém de cerca de ${nivel} (estimativa)` }, t`nível ${nivel}`));
    };
    const falhas = partida.de_outro ? 0 : listarProblemas([partida]).length;
    resumo.replaceChildren(
      criar("p", {}, `${analise.abertura.eco} ${analise.abertura.nome}`),
      criar("div", { class: "precisoes" }, caixa(t`Precisão das brancas`, analise.precisao.brancas, "brancas"), caixa(t`Precisão das pretas`, analise.precisao.pretas, "pretas")),
      falhas === 0 ? "" : criar("button", { class: "principal", onclick: () => { location.hash = `#correct/${partida.id}`; } }, t`Corrigir os erros desta partida (${falhas})`),
      criar("table", { class: "contagem" },
        criar("tr", {}, criar("td"), criar("td", {}, criar("i", { class: "cor", estilo: { display: "inline-block" }, title: t`Brancas` })), criar("td"), criar("td", {}, criar("i", { class: "cor pretas", estilo: { display: "inline-block" }, title: t`Pretas` }))),
        linhas));
  }

  function mostrarTudo() {
    mostrarCabecalho();
    mostrarGrafico();
    mostrarLista();
    mostrarResumo();
    mostrarPosicao();
  }

  const aoMudarPartida = (evento) => {
    if (evento.detail !== null && evento.detail !== identificador) {
      return;
    }
    const versaoMostrada = partida.analise?.versao;
    partida = encontrarPartida(identificador);
    if (partida.analise?.versao !== versaoMostrada) {
      mostrarTudo();
    } else {
      mostrarCabecalho();
    }
  };
  const aoAvancar = () => {
    if (partida.analise === null && variante.length === 0) {
      mostrarAvanco();
    }
  };
  const aoFalhar = (evento) => {
    if (evento.detail === identificador) {
      falar({ titulo: t`A análise falhou`, linhas: [criar("button", { onclick: () => analisarJa(identificador) }, t`Tentar outra vez`)] });
    }
  };
  const aoCarregarTecla = (evento) => {
    const estaAEscrever = ["INPUT", "TEXTAREA", "SELECT"].includes(evento.target.tagName);
    if (estaAEscrever || document.querySelector("dialog[open]")) {
      return;
    }
    const acoes = { ArrowLeft: recuar, ArrowRight: avancar, ArrowUp: () => irPara(0), ArrowDown: () => irPara(jogadas.length), f: virar };
    if (evento.key in acoes) {
      evento.preventDefault();
      acoes[evento.key]();
    }
  };
  loja.eventos.addEventListener("partidas", aoMudarPartida);
  loja.eventos.addEventListener("avanco", aoAvancar);
  loja.eventos.addEventListener("falhou", aoFalhar);
  document.addEventListener("keydown", aoCarregarTecla);

  mostrarTudo();
  if (jogadaInicial !== null) {
    irPara(Number(jogadaInicial));
  }
  if (precisaDeAnalise(partida)) {
    analisarJa(identificador);
  }

  return () => {
    fechado = true;
    pararReproducao();
    loja.eventos.removeEventListener("partidas", aoMudarPartida);
    loja.eventos.removeEventListener("avanco", aoAvancar);
    loja.eventos.removeEventListener("falhou", aoFalhar);
    document.removeEventListener("keydown", aoCarregarTecla);
    motor.fechar();
    tabuleiro.fechar();
  };
}
