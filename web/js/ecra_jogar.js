// Tabuleiro livre: jogam-se os dois lados, sem partida nem adversário.
import { criar, avisar, medalha, numero, sanComFiguras } from "./dom.js";
import { ICONES, acaoSecundaria, botaoIcone } from "./botoes.js";
import { TIPOS } from "./analise.js";
import { criarBarraVantagem } from "./ecra_analise.js";
import { criarBotaoSom } from "./botao_som.js";
import { criarPecasComidas } from "./pecas_comidas.js";
import { tocarJogada } from "./som.js";
import { Tabuleiro } from "./tabuleiro.js";
import { jogarUci, vantagemDeMaterial } from "./tatica.js";
import { AnalisadorDeJogo, explicarComLinhas, mostrarFala } from "./veredicto.js";
import { Chess } from "../lib/chess.js";
import { t } from "./idioma.js";

const CHAVE_JOGO = "desforra-jogar-sozinho";
const PERDA_QUE_MERECE_SETA = 5;
const FEN_INICIAL = new Chess().fen();
const JOGO_VAZIO = { ucis: [], indice: 0, orientacao: "brancas", guardada: null, aAnalisar: true };

function lerJogo() {
  try {
    const jogo = { ...JOGO_VAZIO, ...JSON.parse(localStorage.getItem(CHAVE_JOGO)) };
    refazerJogadas(jogo.ucis);
    return jogo;
  } catch {
    return { ...JOGO_VAZIO };
  }
}

function refazerJogadas(ucis) {
  const jogo = new Chess();
  for (const uci of ucis) {
    jogarUci(jogo, uci);
  }
  return jogo.history({ verbose: true });
}

export function textoDoEstado(jogadasFeitas) {
  const jogo = new Chess();
  for (const jogada of jogadasFeitas) {
    jogo.move(jogada.san);
  }
  const joga = jogo.turn() === "w" ? t`brancas` : t`pretas`;
  const ganha = jogo.turn() === "w" ? t`pretas` : t`brancas`;
  if (jogo.isCheckmate()) {
    return t`Xeque-mate! Ganham as ${ganha}.`;
  }
  if (jogo.isStalemate()) {
    return t`Empate: não há jogadas possíveis.`;
  }
  if (jogo.isInsufficientMaterial()) {
    return t`Empate: não há peças que cheguem para dar mate.`;
  }
  if (jogo.isThreefoldRepetition()) {
    return t`Posição repetida três vezes. Jogam as ${joga}.`;
  }
  return jogo.isCheck() ? t`Xeque! Jogam as ${joga}.` : t`Jogam as ${joga}.`;
}

export function ecraJogar(raiz) {
  const jogoLido = lerJogo();
  let jogadas = refazerJogadas(jogoLido.ucis);
  let { indice, orientacao, guardada, aAnalisar } = jogoLido;
  let analisador = null;
  let analise = null;

  const barra = criarBarraVantagem();
  const zonaTabuleiro = criar("div", { class: "tabuleiro" });
  const nomeDeCima = criar("div", { class: "nome-jogador" });
  const nomeDeBaixo = criar("div", { class: "nome-jogador" });
  const estado = criar("div", { class: "estado-jogo", role: "status" });
  const listaJogadas = criar("div", { class: "jogadas" });
  const botoesDeCor = ["brancas", "pretas"].map((cor) => criar("button", { onclick: () => jogarCom(cor) },
    criar("i", { class: `cor ${cor}` }), cor === "brancas" ? t`Brancas` : t`Pretas`));
  const botaoAvaliar = acaoSecundaria(t`Analisar jogadas`, ICONES.balanca, alternarAnalise);
  const texto = criar("div", { class: "texto-fala" });
  const treinador = criar("div", { class: "treinador treinador-fixo a-explicar" }, criar("img", { src: "treinador.svg", alt: "", width: 78, height: 84 }), criar("div", { class: "fala" }, texto));
  const precisoes = criar("div", { class: "precisao-do-jogo fraco" });
  const botaoIrParaGuardada = acaoSecundaria(t`Ir para a posição`, ICONES.regressar, irParaPosicaoGuardada);

  raiz.append(criar("div", { class: "mesa" },
    criar("div", {},
      nomeDeCima,
      criar("div", { class: "zona-tabuleiro" }, barra.elemento, zonaTabuleiro),
      nomeDeBaixo),
    criar("div", { class: "lado" },
      criar("section", { class: "painel revisao" },
        criar("header", { class: "cabecalho-revisao cabecalho-jogar" }, criar("h1", {}, t`Jogar sozinho`), criarBotaoSom()),
        criar("div", { class: "escolha-cor", role: "group", "aria-label": t`Jogar com` }, criar("span", {}, t`Jogar com`), botoesDeCor),
        treinador,
        estado,
        listaJogadas,
        precisoes,
        criar("div", { class: "comandos" },
          botaoIcone(t`Início`, ICONES.inicio, () => irPara(0)),
          botaoIcone(t`Jogada anterior`, ICONES.anterior, recuar),
          botaoIcone(t`Próxima jogada`, ICONES.seguinte, avancar),
          botaoIcone(t`Fim`, ICONES.fim, () => irPara(jogadas.length)),
          botaoIcone(t`Novo jogo`, ICONES.novo, comecarDeNovo)),
        criar("div", { class: "acoes-posicao" },
          acaoSecundaria(t`Guardar posição`, ICONES.guardar, guardarPosicao),
          botaoIrParaGuardada),
        criar("div", { class: "acoes-secundarias" },
          botaoAvaliar,
          acaoSecundaria(t`Abrir no Lichess`, ICONES.abrir, abrirNoLichess))))));
  const tabuleiro = new Tabuleiro(zonaTabuleiro, jogar);

  function fenAtual() {
    return indice === 0 ? FEN_INICIAL : jogadas[indice - 1].after;
  }

  // Jogar a meio da lista apaga o que vinha a seguir.
  function jogar(jogada) {
    jogadas = [...jogadas.slice(0, indice), jogada];
    irPara(indice + 1);
  }

  function irPara(novoIndice) {
    const indiceAntigo = indice;
    indice = Math.max(0, Math.min(jogadas.length, novoIndice));
    if (indice > indiceAntigo) {
      tocarJogada(jogadas[indice - 1].san);
    }
    mostrarPosicao();
  }

  function recuar() {
    irPara(indice - 1);
  }

  function avancar() {
    irPara(indice + 1);
  }

  function comecarDeNovo() {
    jogadas = [];
    irPara(0);
  }

  function guardarPosicao() {
    guardada = { ucis: jogadas.map((jogada) => jogada.lan), indice };
    mostrarPosicao();
    avisar(t`Posição guardada.`);
  }

  function irParaPosicaoGuardada() {
    jogadas = refazerJogadas(guardada.ucis);
    indice = guardada.indice;
    mostrarPosicao();
  }

  function jogarCom(cor) {
    orientacao = cor;
    mostrarPosicao();
  }

  function virar() {
    jogarCom(orientacao === "brancas" ? "pretas" : "brancas");
  }

  function abrirNoLichess() {
    window.open(`https://lichess.org/analysis/standard/${fenAtual().replaceAll(" ", "_")}`, "_blank", "noopener");
  }

  function alternarAnalise() {
    aAnalisar = !aAnalisar;
    mostrarPosicao();
  }

  function ligarAnalise() {
    botaoAvaliar.setAttribute("aria-pressed", String(aAnalisar));
    barra.elemento.classList.toggle("escondida", !aAnalisar);
    treinador.hidden = !aAnalisar;
    precisoes.hidden = !aAnalisar;
    if (aAnalisar) {
      analisador ??= new AnalisadorDeJogo();
    } else {
      analisador?.fechar();
      analisador = null;
      analise = null;
    }
  }

  // A nota só vale enquanto a jogada for a mesma: ao jogar a meio, o que vinha depois muda.
  function notaDa(i) {
    const nota = analise?.jogadas[i];
    return nota !== undefined && nota.uci === jogadas[i].lan && analise.fens[i + 1] === jogadas[i].after ? nota : null;
  }

  async function analisarJogo() {
    if (!aAnalisar) {
      return;
    }
    const jogo = new Chess();
    jogadas.forEach((jogada) => jogo.move(jogada.san));
    const fens = [FEN_INICIAL, ...jogadas.map((jogada) => jogada.after)];
    try {
      const nova = await analisador.analisar(jogo.pgn(), fens, mostrarBarra);
      if (nova !== null) {
        analise = { ...nova, fens };
        mostrarLista();
        mostrarNota();
      }
    } catch (erro) {
      avisar(t`Não consegui analisar as jogadas: ${erro.message}`, true);
    }
  }

  function mostrarBarra() {
    const linhas = analisador?.linhasDe(fenAtual()) ?? null;
    if (linhas !== null) {
      barra.mostrar(linhas[0], orientacao);
    }
  }

  function mostrarNota() {
    if (!aAnalisar) {
      return;
    }
    const temPrecisao = analise !== null && jogadas.length > 0 && notaDa(jogadas.length - 1) !== null;
    const daCor = (cor) => (analise.precisao[cor] === null ? "–" : `${numero(analise.precisao[cor])} %`);
    precisoes.textContent = temPrecisao ? t`Precisão: brancas ${daCor("brancas")} · pretas ${daCor("pretas")}` : t`Precisão: –`;
    if (indice === 0) {
      mostrarFala(texto, { titulo: t`Faz uma jogada`, linhas: [t`Digo-te logo se foi boa, porquê e qual era a melhor.`] });
      return;
    }
    const jogada = jogadas[indice - 1];
    const nota = notaDa(indice - 1);
    if (nota === null) {
      mostrarFala(texto, { titulo: sanComFiguras(jogada.san, jogada.color), linhas: [t`A avaliar…`] });
      return;
    }
    const tipo = TIPOS[nota.tipo];
    const antes = analisador.linhasDe(jogada.before);
    const depois = analisador.linhasDe(jogada.after);
    const anterior = jogadas[indice - 2]?.captured ?? null;
    const daTeoria = t`Jogada conhecida da teoria${analise.abertura.nome === "" ? "" : ` (${analise.abertura.nome})`}.`;
    // Na teoria não há problema a apontar: basta dizer o que a jogada faz.
    const explicacao = explicarComLinhas({ fenAntes: jogada.before, uci: jogada.lan, cor: jogada.color, anterior }, antes, depois);
    const linhas = nota.tipo === "livro" ? [daTeoria, explicacao[0]] : explicacao;
    mostrarFala(texto, { titulo: `${sanComFiguras(jogada.san, jogada.color)} · ${tipo.nome}`, linhas, tipo, avaliacao: depois[0] });
    tabuleiro.porMedalha(tipo, jogada.to, nota.perda >= PERDA_QUE_MERECE_SETA ? nota.melhor : null);
  }

  function mostrarNomes() {
    const vantagemDasBrancas = vantagemDeMaterial(fenAtual());
    const corDeCima = orientacao === "brancas" ? "pretas" : "brancas";
    for (const [elemento, cor] of [[nomeDeCima, corDeCima], [nomeDeBaixo, orientacao]]) {
      const letra = cor === "brancas" ? "w" : "b";
      const comidas = jogadas.slice(0, indice).filter((jogada) => jogada.color === letra && jogada.captured);
      const vantagem = letra === "w" ? vantagemDasBrancas : -vantagemDasBrancas;
      elemento.replaceChildren(
        criar("i", { class: `cor ${cor}` }), criar("b", {}, cor === "brancas" ? t`Brancas` : t`Pretas`),
        criarPecasComidas(comidas.map((jogada) => jogada.captured), letra, vantagem));
    }
  }

  function botaoDaJogada(i) {
    if (i >= jogadas.length) {
      return criar("span");
    }
    const { san, color } = jogadas[i];
    return criar("button", { class: i + 1 === indice ? "atual" : "", onclick: () => irPara(i + 1) },
      criar("span", { class: "san" }, sanComFiguras(san, color)),
      notaDa(i) === null ? null : medalha(TIPOS[notaDa(i).tipo], true));
  }

  function mostrarLista() {
    listaJogadas.replaceChildren();
    for (let i = 0; i < jogadas.length; i += 2) {
      listaJogadas.append(criar("div", { class: "linha-jogadas" },
        criar("span", {}, `${i / 2 + 1}.`), botaoDaJogada(i), botaoDaJogada(i + 1)));
    }
    if (jogadas.length === 0) {
      listaJogadas.append(criar("div", { class: "vazio" }, orientacao === "brancas"
        ? t`Mexe uma peça para começar. Jogas tu os dois lados.`
        : t`Mexe primeiro uma peça branca, a do adversário, e responde com as pretas.`));
    }
    const atual = listaJogadas.querySelector(".atual");
    if (atual !== null) {
      listaJogadas.scrollTop = atual.offsetTop - listaJogadas.offsetTop - listaJogadas.clientHeight / 2;
    }
  }

  function mostrarPosicao() {
    tabuleiro.mostrar({ fen: fenAtual(), orientacao, ultima: indice === 0 ? null : jogadas[indice - 1].lan });
    botoesDeCor[0].setAttribute("aria-pressed", String(orientacao === "brancas"));
    botoesDeCor[1].setAttribute("aria-pressed", String(orientacao === "pretas"));
    estado.textContent = textoDoEstado(jogadas.slice(0, indice));
    botaoIrParaGuardada.disabled = guardada === null;
    ligarAnalise();
    mostrarNomes();
    mostrarLista();
    mostrarBarra();
    mostrarNota();
    analisarJogo();
    localStorage.setItem(CHAVE_JOGO, JSON.stringify({ ucis: jogadas.map((jogada) => jogada.lan), indice, orientacao, guardada, aAnalisar }));
  }

  const aoCarregarTecla = (evento) => {
    const acoes = { ArrowLeft: recuar, ArrowRight: avancar, ArrowUp: () => irPara(0), ArrowDown: () => irPara(jogadas.length), f: virar };
    if (evento.key in acoes) {
      evento.preventDefault();
      acoes[evento.key]();
    }
  };
  document.addEventListener("keydown", aoCarregarTecla);
  mostrarPosicao();

  return () => {
    document.removeEventListener("keydown", aoCarregarTecla);
    analisador?.fechar();
    analisador = null;
    tabuleiro.fechar();
  };
}
