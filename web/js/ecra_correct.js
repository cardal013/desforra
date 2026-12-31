// Correct yourself: poucos puzzles por dia, tirados dos erros das partidas, com a explicação de cada um.
import { criar, avisar, icone, medalha, sanComFiguras, textoData } from "./dom.js";
import { ICONES } from "./botoes.js";
import { loja, alterarPartida, encontrarPartida } from "./loja.js";
import { PROFUNDIDADE, TIPOS, avaliacaoDePosicaoAcabada, posicoesDaPartida, vitoriaDe } from "./analise.js";
import {
  PUZZLES_POR_DIA, TEMAS, diasSeguidos, eErroMeu, escolherSessao, feitosNoDia, listarProblemas, objetivoDoProblema,
  problemaEstaPorFazer, problemasClaros, progressoSeguinte,
} from "./estatisticas.js";
import { explicarJogada, mostrarExplicacao } from "./explicacao.js";
import { Motor } from "./motor.js";
import { criarBotaoSom } from "./botao_som.js";
import { tocarJogada } from "./som.js";
import { Tabuleiro } from "./tabuleiro.js";
import { jogarUci } from "./tatica.js";
import { Chess } from "../lib/chess.js";
import { t } from "./idioma.js";

const MS_ANTES_DA_RESPOSTA = 450;
// Tempo que uma jogada que não chega fica no tabuleiro antes de voltar atrás.
const MS_ATE_VOLTAR_ATRAS = 1000;
// Até esta diferença de hipóteses, a jogada vale tanto como a melhor.
const DIFERENCA_SEM_IMPORTANCIA = 3;
const MS_ENTRE_JOGADAS = 1000;
const MAXIMO_DE_JOGADAS_NUM_MATE = 6;
const PARTIDAS_RECENTES = 5;
const NOME_PECA = { p: t`um peão`, n: t`um cavalo`, b: t`um bispo`, r: t`uma torre`, q: t`a dama`, k: t`o rei` };

const PERGUNTAS = {
  ganho_falhado: t`Há material para ganhar. Encontra a jogada.`,
  peca_sem_defesa: t`Na partida perdeu-se aqui uma peça. Joga melhor.`,
  tatica_sofrida: t`O adversário tem uma tática preparada. Encontra uma jogada segura.`,
  mate_permitido: t`Na partida deixou-se aqui dar mate. Evita-o.`,
  peao_perdido: t`Na partida perdeu-se aqui um peão. Joga melhor.`,
  posicional: t`Na partida piorou-se aqui a posição. Encontra uma jogada melhor.`,
};
const LICOES = {
  ganho_falhado: t`antes de jogar, vê todas as capturas e todos os xeques que tens.`,
  peca_sem_defesa: t`antes de largar a peça, vê se alguma das tuas fica ao ataque e sem defesa.`,
  tatica_sofrida: t`depois de escolheres a jogada, pergunta que xeque ou captura te faz ele a seguir.`,
  mate_permitido: t`antes de atacar, vê se o teu rei tem para onde fugir.`,
  mate_falhado: t`com o rei dele exposto, vê todos os xeques antes de qualquer outra jogada.`,
  peao_perdido: t`conta quem ataca e quem defende cada peão antes de mexer.`,
  posicional: t`se não há nada para comer nem para salvar, melhora a tua peça pior.`,
};
const RESULTADOS = {
  primeira: { nome: t`À primeira`, tipo: TIPOS.melhor },
  ajuda: { nome: t`Com ajuda`, tipo: TIPOS.imprecisao },
  solucao: { nome: t`Viste a solução`, tipo: TIPOS.erro },
};

export function contarPorFazer() {
  const agora = Date.now();
  const problemas = listarProblemas(loja.partidas);
  const faltam = Math.max(0, PUZZLES_POR_DIA - feitosNoDia(problemas, agora));
  return faltam === 0 ? 0 : escolherSessao(problemas, agora, { quantos: faltam }).length;
}

function plural(quantos, singular, varios) {
  return `${quantos} ${quantos === 1 ? singular : varios}`;
}

function barraDeProgresso(feitos, total) {
  return criar("div", { class: "trilho-progresso" }, criar("i", { estilo: { width: `${total === 0 ? 0 : (100 * feitos) / total}%` } }));
}

export function ecraCorrect(raiz, identificador) {
  let fecharParte = () => {};
  const abrir = (parte, ...dados) => {
    fecharParte();
    raiz.replaceChildren();
    fecharParte = parte(raiz, ...dados);
  };
  const irParaInicio = () => {
    if (identificador) {
      location.hash = "#correct";
    } else {
      abrir(mostrarInicio, comecar);
    }
  };
  const comecar = (nome, problemas, continuar = null) => abrir(mostrarSessao, { nome, problemas, continuar, sair: irParaInicio });

  if (identificador) {
    const partida = encontrarPartida(identificador);
    const problemas = partida === null ? [] : listarProblemas([partida]);
    if (problemas.length === 0) {
      raiz.append(criar("h1", {}, t`Correct yourself`), criar("div", { class: "vazio" }, t`Esta partida não tem erros para corrigir.`));
    } else {
      comecar(partida.nome || t`${partida.brancas.nome} contra ${partida.pretas.nome}`, problemas);
    }
  } else {
    irParaInicio();
  }
  return () => fecharParte();
}

function mostrarInicio(raiz, comecar) {
  const conteudo = criar("div", { class: "inicio-correct" });
  raiz.append(criar("div", { class: "fila" }, criar("h1", {}, t`Correct yourself`), criarBotaoSom()), conteudo);

  function comecarSessao(nome, tema, quantos) {
    const escolher = (numero) => escolherSessao(listarProblemas(loja.partidas), Date.now(), { tema, quantos: numero });
    const continuar = () => {
      const seguintes = escolher(PUZZLES_POR_DIA);
      if (seguintes.length === 0) {
        avisar(t`Não há mais puzzles destes por agora.`);
        return;
      }
      comecar(nome, seguintes, continuar);
    };
    comecar(nome, escolher(quantos), continuar);
  }

  function cartaoDeHoje(problemas, agora) {
    const feitos = feitosNoDia(problemas, agora);
    const faltam = Math.max(0, PUZZLES_POR_DIA - feitos);
    const disponiveis = escolherSessao(problemas, agora, { quantos: faltam || PUZZLES_POR_DIA }).length;
    const acabou = faltam === 0;
    const seguidos = diasSeguidos(problemas, agora);
    let texto = t`Posições das tuas partidas onde um erro saiu caro. São uns 5 minutos.`;
    if (acabou) {
      texto = t`Já está por hoje. Os que falhaste voltam amanhã.`;
    } else if (disponiveis === 0) {
      texto = t`Não há puzzles agora. Aparecem mais quando houver partidas novas analisadas.`;
    }
    const nomeDoBotao = acabou ? t`Fazer mais ${disponiveis}` : feitos > 0 ? t`Continuar (${plural(disponiveis, t`falta`, t`faltam`)})` : t`Começar`;
    return criar("section", { class: "painel cartao-hoje" },
      criar("div", {},
        criar("h2", {}, acabou ? t`Feito por hoje` : t`Os teus ${PUZZLES_POR_DIA} de hoje`),
        criar("p", {}, texto),
        criar("div", { class: "pontos" }, Array.from({ length: PUZZLES_POR_DIA }, (_, i) => criar("i", { class: i < feitos ? "feito" : "" }))),
        criar("p", { class: "fraco" }, seguidos === 0 ? t`Começa hoje a tua série de dias.` : t`${plural(seguidos, t`dia seguido`, t`dias seguidos`)} a treinar.`)),
      disponiveis === 0 ? null : criar("button", {
        class: acabou ? "" : "principal", onclick: () => comecarSessao(t`Treino de hoje`, null, acabou ? PUZZLES_POR_DIA : faltam),
      }, nomeDoBotao));
  }

  function cartaoDeTema(chave, problemas, agora) {
    const doTema = problemasClaros(problemas, chave);
    const resolvidos = doTema.filter(({ progresso }) => progresso !== null && progresso.nivel > 0).length;
    const meus = doTema.filter(eErroMeu).length;
    const haPorFazer = doTema.some((problema) => problemaEstaPorFazer(problema, agora));
    return criar("button", {
      class: "cartao-tema", disabled: !haPorFazer, onclick: () => comecarSessao(TEMAS[chave].nome, chave, PUZZLES_POR_DIA),
    },
    criar("b", {}, TEMAS[chave].nome),
    criar("span", { class: "fraco" }, t`${plural(meus, t`erro teu`, t`erros teus`)} e ${doTema.length - meus} de adversários`),
    barraDeProgresso(resolvidos, doTema.length),
    criar("span", { class: "fraco" }, t`${resolvidos} de ${doTema.length} resolvidos`));
  }

  function linhaDePartida(partida) {
    const problemas = listarProblemas([partida]);
    const resolvidos = problemas.filter(({ progresso }) => progresso !== null && progresso.nivel > 0).length;
    const adversario = partida[partida.cor_minha === "brancas" ? "pretas" : "brancas"].nome;
    const letra = { vitoria: "W", derrota: "L", empate: "D" }[partida.resultado] ?? "–";
    return criar("a", { class: "linha-partida", href: `#correct/${partida.id}` },
      criar("span", { class: `resultado ${partida.resultado}` }, letra),
      criar("b", {}, partida.nome || t`Contra ${adversario}`),
      criar("span", { class: "fraco" }, textoData(partida.data)),
      criar("span", {}, t`${resolvidos} de ${problemas.length} corrigidos`));
  }

  function desenhar() {
    const agora = Date.now();
    const problemas = listarProblemas(loja.partidas);
    if (problemas.length === 0) {
      conteudo.replaceChildren(criar("div", { class: "vazio" }, t`Ainda não há erros para treinar. Aparecem aqui quando houver partidas analisadas.`));
      return;
    }
    const temas = Object.keys(TEMAS).filter((chave) => problemasClaros(problemas, chave).length > 0);
    const recentes = loja.partidas.filter((partida) => listarProblemas([partida]).length > 0).slice(0, PARTIDAS_RECENTES);
    conteudo.replaceChildren(
      cartaoDeHoje(problemas, agora),
      criar("section", {}, criar("h2", {}, t`Treinar um tipo de erro`), criar("div", { class: "temas" }, temas.map((chave) => cartaoDeTema(chave, problemas, agora)))),
      criar("section", {}, criar("h2", {}, t`Corrigir uma partida recente`), criar("div", { class: "lista" }, recentes.map(linhaDePartida))));
  }

  desenhar();
  loja.eventos.addEventListener("partidas", desenhar);
  return () => loja.eventos.removeEventListener("partidas", desenhar);
}

function mostrarSessao(raiz, { nome, problemas, continuar, sair }) {
  let posicao = 0;
  let problema = null;
  let cor = "";
  let fens = [];
  let fen = "";
  let ultima = null;
  // A melhor sequência conhecida a partir da posição atual.
  let sequencia = [];
  let feitas = 0;
  let pistas = 0;
  let precisouDeAjuda = false;
  let continuacao = null;
  // Onde estava o tabuleiro antes da última jogada, para se tentar de novo só esse passo.
  let passo = null;
  // Uma jogada que já resolve o puzzle, mas não é a melhor: { fen, uci, resultado }.
  let boa = null;
  // Muda sempre que o tabuleiro recomeça, para ignorar respostas atrasadas do motor.
  let tentativa = 0;
  const resultados = [];
  const motor = new Motor();

  const zonaTabuleiro = criar("div", { class: "tabuleiro" });
  const pontos = criar("div", { class: "pontos" });
  const contagem = criar("span", { class: "fraco" });
  const texto = criar("div", { class: "texto-fala", "aria-live": "polite" });
  // Três lugares fixos: um segundo clique nunca apanha um botão diferente a meio de uma resposta.
  const botaoPista = criar("button", { onclick: darPista });
  const botaoSolucao = criar("button", { onclick: verSolucao }, t`Ver solução`);
  const botaoContinuacao = criar("button", { onclick: verContinuacao }, t`Continuação`);
  const botaoFicaAssim = criar("button", { class: "principal", onclick: aceitarBoa }, t`Fica assim`);
  const botaoSeguinte = criar("button", { class: "principal", onclick: seguir });
  const botoes = criar("div", { class: "botoes-puzzle" });
  const origem = criar("div", { class: "fraco origem-puzzle" });
  const botaoSair = criar("button", { "aria-label": t`Sair do treino`, title: t`Sair do treino`, onclick: sair }, icone(ICONES.voltar));
  const mesa = criar("div", { class: "mesa" }, zonaTabuleiro, criar("div", { class: "lado" },
    criar("section", { class: "painel puzzle" },
      criar("header", { class: "cabecalho-revisao" }, botaoSair, criar("h1", {}, nome), criarBotaoSom()),
      criar("div", { class: "fila avanco-puzzles" }, pontos, contagem),
      criar("div", { class: "treinador" }, criar("img", { src: "treinador.svg", alt: "", width: 78, height: 84 }), criar("div", { class: "fala" }, texto)),
      origem,
      botoes)));
  raiz.append(mesa);
  const tabuleiro = new Tabuleiro(zonaTabuleiro, responder);

  const eMate = () => problema.jogada.motivo === "mate_falhado";

  function falar(titulo, linhas, tipo = null) {
    texto.replaceChildren(
      criar("div", { class: "titulo-fala" }, tipo === null ? criar("i", { class: `cor ${cor}` }) : medalha(tipo), criar("b", {}, titulo)),
      ...linhas.map((linha) => criar("div", {}, linha)));
    texto.scrollTop = 0;
  }

  function mostrar(opcoes = {}) {
    tabuleiro.mostrar({ fen, orientacao: cor, ultima, podeJogar: false, ...opcoes });
  }

  function mostrarAvanco() {
    pontos.replaceChildren(...problemas.map((_, i) => criar("i", { class: resultados[i] ?? (i === posicao ? "atual" : "") })));
    contagem.textContent = t`Puzzle ${posicao + 1} de ${problemas.length}`;
  }

  function mateInicial() {
    return Math.abs(problema.partida.analise.jogadas[problema.indice - 1].mate);
  }

  function abrirProblema() {
    pararContinuacao();
    problema = problemas[posicao];
    cor = problema.jogada.cor === "w" ? "brancas" : "pretas";
    ({ fens } = posicoesDaPartida(problema.partida.pgn));
    precisouDeAjuda = false;
    pistas = 0;
    boa = null;
    origem.textContent = "";
    mostrarAvanco();
    comecarTentativa();
  }

  function comecarTentativa() {
    tentativa += 1;
    fen = fens[problema.indice];
    ultima = problema.indice > 0 ? problema.partida.analise.jogadas[problema.indice - 1].uci : null;
    sequencia = problema.jogada.seguimento;
    feitas = 0;
    mostrar({ podeJogar: true });
    const pergunta = eMate() ? t`Tens mate em ${mateInicial()}. Encontra-o.` : PERGUNTAS[problema.jogada.motivo];
    falar(t`Jogas de ${t(cor)}`, [pergunta]);
    mostrarBotoesDeAjuda();
  }

  // Mostra a jogada um instante e devolve o tabuleiro ao passo onde ela foi feita, com o comentário à vista.
  function voltarAtras(opcoes) {
    tentativa += 1;
    const pedida = tentativa;
    mostrar(opcoes);
    ({ fen, ultima, sequencia, feitas } = passo);
    mostrarBotoesDeAjuda();
    setTimeout(() => {
      if (pedida === tentativa) {
        mostrar({ podeJogar: true });
      }
    }, MS_ATE_VOLTAR_ATRAS);
  }

  function mostrarBotoesDeAjuda() {
    botaoPista.textContent = pistas === 0 ? t`Pista` : t`Outra pista`;
    botaoPista.disabled = pistas === 2;
    botaoSolucao.disabled = false;
    botaoFicaAssim.disabled = false;
    botaoSeguinte.textContent = textoDoSeguinte();
    botaoSeguinte.disabled = true;
    botoes.replaceChildren(botaoPista, botaoSolucao, boa === null ? botaoSeguinte : botaoFicaAssim);
  }

  function textoDoSeguinte() {
    return posicao === problemas.length - 1 ? t`Resultado` : t`Seguinte`;
  }

  function seguir() {
    if (posicao === problemas.length - 1) {
      mostrarFim();
    } else {
      posicao += 1;
      abrirProblema();
    }
  }

  function darPista() {
    if (sequencia.length === 0) {
      return;
    }
    precisouDeAjuda = true;
    pistas += 1;
    tentativa += 1;
    mostrar({ podeJogar: true });
    const [melhor] = sequencia;
    const peca = new Chess(fen).get(melhor.slice(0, 2)).type;
    if (pistas === 1) {
      falar(t`Pista`, [t`Mexe ${NOME_PECA[peca]}.`]);
    } else {
      falar(t`Pista`, [t`É ${NOME_PECA[peca]}, em ${melhor.slice(0, 2)}. Para onde vai?`]);
      tabuleiro.chao.setAutoShapes([{ orig: melhor.slice(0, 2), brush: "green" }]);
    }
    mostrarBotoesDeAjuda();
  }

  function cumpre(jogada, linhas) {
    if (feitas === 1 && jogada.lan === problema.jogada.uci) {
      return false;
    }
    if (jogada.lan === sequencia[0]) {
      return true;
    }
    if (eMate()) {
      const sinal = jogada.color === "w" ? 1 : -1;
      return (linhas[0].mate ?? 0) * sinal > 0;
    }
    return vitoriaDe(jogada.color, linhas[0]) >= objetivoDoProblema(problema.jogada.vantagem_antes).minimo;
  }

  function explicar(uci, resposta, depois) {
    const { jogada, partida, indice } = problema;
    const sinal = jogada.cor === "w" ? 1 : -1;
    const antes = indice > 0 ? partida.analise.jogadas[indice - 1] : { mate: null };
    return explicarJogada({
      fenAntes: fens[indice], uci, eMinha: true,
      anterior: indice > 0 ? new Chess(fens[indice - 1]).get(antes.uci.slice(2, 4))?.type ?? null : null,
      sequenciaMelhor: jogada.seguimento, sequenciaResposta: resposta.slice(0, 6),
      vitoriaAntes: jogada.vantagem_antes, vitoriaDepois: vitoriaDe(jogada.cor, depois),
      mateAntes: (antes.mate ?? 0) * sinal, mateDepois: (depois.mate ?? 0) * sinal,
    });
  }

  function falhar(jogada, linhas) {
    precisouDeAjuda = true;
    const resposta = linhas[0].pv;
    let explicacao = [];
    // Depois da primeira jogada só os mates continuam, e aí o que falhou foi o próprio mate.
    if (!eMate()) {
      explicacao = explicar(jogada.lan, resposta, linhas[0]).filter(({ titulo, eConta }) => titulo === t`Problema` || eConta);
    }
    const semProblema = eMate() ? t`O rei dele escapa: já não há mate.` : t`Ficas com ${Math.round(vitoriaDe(jogada.color, linhas[0]))}% de hipóteses. Há melhor.`;
    const linhasDaFala = explicacao.length === 0 ? [semProblema] : mostrarExplicacao(explicacao);
    const foiAMesma = feitas === 1 && jogada.lan === problema.jogada.uci;
    falar(t`${sanComFiguras(jogada.san)} não chega`, [...(foiAMesma ? [t`Foi o que se jogou na partida.`] : []), ...linhasDaFala, t`Tenta outra vez.`], TIPOS.erro);
    voltarAtras({ tipo: TIPOS.erro, setaResposta: resposta[0] ?? null });
  }

  function eTaoBoaComoAMelhor(jogada, linhas) {
    return eMate() || jogada.lan === problema.jogada.melhor
      || problema.jogada.vantagem_antes - vitoriaDe(jogada.color, linhas[0]) <= DIFERENCA_SEM_IMPORTANCIA;
  }

  function pedirMelhor(jogada) {
    boa ??= { fen, uci: jogada.lan, resultado: precisouDeAjuda ? "ajuda" : "primeira" };
    falar(t`${sanComFiguras(jogada.san)} é boa, mas há melhor`, [t`Já resolve o puzzle. Procura a melhor, ou fica assim.`], TIPOS.boa);
    voltarAtras({ tipo: TIPOS.boa });
  }

  function aceitarBoa() {
    fen = boa.fen;
    ultima = boa.uci;
    mostrar({ tipo: TIPOS.boa });
    acabarProblema(boa.resultado, t`Boa jogada`, boa.uci);
  }

  async function registar(acertou) {
    const progresso = progressoSeguinte(problema.progresso, acertou, Date.now());
    try {
      await alterarPartida(problema.partida.id, { treino: { [problema.indice]: progresso } });
    } catch (erro) {
      avisar(erro.message, true);
    }
  }

  function oQueSePassouNaPartida() {
    const { jogada, partida, indice } = problema;
    const oQueSeJogou = eErroMeu(problema) ? t`jogaste ${sanComFiguras(jogada.san)}` : t`o adversário jogou ${sanComFiguras(jogada.san)}`;
    const resposta = partida.analise.jogadas[indice + 1]?.seguimento ?? [];
    const erro = explicar(jogada.uci, resposta, jogada).find(({ titulo }) => titulo === t`Problema`);
    // As explicações falam sempre para quem resolve, que aqui faz de adversário.
    const consequencia = erro === undefined || !eErroMeu(problema) ? "" : ` ${erro.texto}`;
    return { titulo: t`Na partida`, texto: `${oQueSeJogou}.${consequencia}` };
  }

  function acabarProblema(resultado, titulo, uciJogada) {
    tentativa += 1;
    motor.parar();
    resultados[posicao] = resultado;
    mostrarAvanco();
    registar(resultado === "primeira");
    const { jogada, partida, indice } = problema;
    const solucao = explicar(jogada.melhor, jogada.seguimento.slice(1), indice > 0 ? partida.analise.jogadas[indice - 1] : jogada);
    const efeito = solucao.find(({ titulo: nomeDaLinha }) => nomeDaLinha === t`O que faz`);
    const linhas = [];
    if (uciJogada !== jogada.melhor && !eMate()) {
      linhas.push({ titulo: t`Ainda melhor`, texto: `${sanComFiguras(jogada.melhor_san)}${efeito === undefined ? "." : `: ${efeito.texto}`}` });
    } else if (efeito !== undefined) {
      linhas.push({ titulo: t`Porquê`, texto: `${sanComFiguras(jogada.melhor_san)} ${efeito.texto}` });
    }
    linhas.push(oQueSePassouNaPartida(), { titulo: t`Para a próxima`, texto: LICOES[jogada.motivo] });
    if (resultado !== "primeira") {
      linhas.push({ titulo: "", texto: t`Volta a aparecer amanhã.` });
    }
    falar(titulo, mostrarExplicacao(linhas), resultado === "solucao" ? TIPOS.livro : TIPOS.melhor);

    origem.replaceChildren(t`${partida.brancas.nome} contra ${partida.pretas.nome}, ${textoData(partida.data)}, jogada ${Math.floor(indice / 2) + 1}. `,
      criar("a", { href: `#analise/${partida.id}` }, t`Ver a partida`));
    botaoPista.disabled = true;
    botaoSeguinte.disabled = false;
    botoes.replaceChildren(botaoPista, botaoContinuacao, botaoSeguinte);
    botaoSeguinte.focus();
  }

  function verSolucao() {
    pararContinuacao();
    const { jogada, indice } = problema;
    const solucao = jogarUci(new Chess(fens[indice]), jogada.melhor);
    fen = solucao.after;
    ultima = solucao.lan;
    mostrar({ tipo: TIPOS.melhor });
    tocarJogada(solucao.san);
    acabarProblema("solucao", t`A melhor era ${sanComFiguras(solucao.san)}`, jogada.melhor);
  }

  function pararContinuacao() {
    clearInterval(continuacao);
    continuacao = null;
  }

  // Passa no tabuleiro a melhor jogada e o que vinha a seguir.
  function verContinuacao() {
    pararContinuacao();
    const jogo = new Chess(fens[problema.indice]);
    const porJogar = [...problema.jogada.seguimento];
    const avancar = () => {
      const uci = porJogar.shift();
      if (uci === undefined) {
        pararContinuacao();
        return;
      }
      const jogada = jogarUci(jogo, uci);
      fen = jogada.after;
      ultima = jogada.lan;
      mostrar();
      tocarJogada(jogada.san);
    };
    fen = fens[problema.indice];
    ultima = null;
    mostrar();
    continuacao = setInterval(avancar, MS_ENTRE_JOGADAS);
  }

  function passar(jogada) {
    const resultado = boa?.resultado ?? (precisouDeAjuda ? "ajuda" : "primeira");
    mostrar({ tipo: TIPOS.melhor });
    acabarProblema(resultado, resultado === "primeira" && boa === null ? t`À primeira!` : t`Conseguiste`, eMate() ? null : jogada.lan);
  }

  async function responder(jogada) {
    const pedida = tentativa;
    tocarJogada(jogada.san);
    passo = { fen, ultima, sequencia, feitas };
    feitas += 1;
    fen = jogada.after;
    ultima = jogada.lan;
    mostrar();
    falar(t`A verificar…`, []);
    for (const botao of botoes.children) {
      botao.disabled = true;
    }

    const acabada = avaliacaoDePosicaoAcabada(fen);
    const linhas = acabada ?? await motor.analisar(fen, { profundidade: PROFUNDIDADE, numeroLinhas: 1 });
    if (linhas === null || pedida !== tentativa) {
      return;
    }
    if (!cumpre(jogada, linhas)) {
      falhar(jogada, linhas);
      return;
    }
    if (!eTaoBoaComoAMelhor(jogada, linhas)) {
      pedirMelhor(jogada);
      return;
    }
    const faltaDarMate = eMate() && acabada === null && feitas < MAXIMO_DE_JOGADAS_NUM_MATE;
    if (!faltaDarMate) {
      passar(jogada);
      return;
    }

    await new Promise((seguir) => setTimeout(seguir, MS_ANTES_DA_RESPOSTA));
    if (pedida !== tentativa) {
      return;
    }
    const resposta = jogarUci(new Chess(fen), linhas[0].pv[0]);
    fen = resposta.after;
    ultima = resposta.lan;
    sequencia = linhas[0].pv.slice(1);
    pistas = 0;
    tocarJogada(resposta.san);
    mostrar({ podeJogar: true });
    falar(t`${sanComFiguras(jogada.san)} é boa`, [t`Ele respondeu ${sanComFiguras(resposta.san)}. Continua até ao mate.`], TIPOS.melhor);
    mostrarBotoesDeAjuda();
  }

  function mostrarFim() {
    pararContinuacao();
    const certos = resultados.filter((resultado) => resultado === "primeira").length;
    const porTreinar = problemas.filter((_, i) => resultados[i] !== "primeira").map(({ jogada }) => jogada.motivo);
    const licoes = [...new Set(porTreinar)].map((motivo) => LICOES[motivo]);
    const maisUns = continuar === null ? null : criar("button", { onclick: continuar }, t`Fazer mais ${PUZZLES_POR_DIA}`);
    const acabar = criar("button", { class: "principal", onclick: sair }, t`Acabar`);
    mesa.replaceWith(criar("section", { class: "painel fim-puzzles" },
      criar("h1", {}, t`${certos} de ${problemas.length} à primeira`),
      criar("ul", { class: "resultados-puzzles" }, problemas.map(({ jogada, partida, indice }, i) => criar("li", {},
        medalha(RESULTADOS[resultados[i]].tipo, true),
        criar("span", {}, t`${RESULTADOS[resultados[i]].nome}: a melhor era ${sanComFiguras(jogada.melhor_san)}`),
        criar("a", { class: "fraco", href: `#analise/${partida.id}` }, t`jogada ${Math.floor(indice / 2) + 1}, ${textoData(partida.data)}`)))),
      licoes.length === 0 ? criar("p", {}, t`Não falhaste nenhum. Voltam daqui a uns dias, para confirmar que ficou.`) : criar("div", {},
        criar("h2", {}, t`Leva isto para a próxima partida`),
        criar("ul", {}, licoes.map((licao) => criar("li", {}, licao[0].toUpperCase() + licao.slice(1))))),
      criar("div", { class: "fila" }, acabar, maisUns)));
    acabar.focus();
  }

  abrirProblema();
  return () => {
    tentativa += 1;
    pararContinuacao();
    motor.fechar();
    tabuleiro.fechar();
  };
}
