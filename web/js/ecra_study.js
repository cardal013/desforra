// Study: a grelha das aberturas e, em cada uma, ver as jogadas explicadas e repeti-las de memória.
import { Chessground } from "../lib/chessground.js";
import { Chess } from "../lib/chess.js";
import { TIPOS } from "./analise.js";
import { ABERTURAS, PASTAS } from "./aberturas_estudo.js";
import { criarBotaoSom } from "./botao_som.js";
import { ICONES } from "./botoes.js";
import { criar, icone, medalha, sanComFiguras } from "./dom.js";
import { letraDaCor } from "./estatisticas.js";
import { tocarJogada } from "./som.js";
import { Tabuleiro } from "./tabuleiro.js";
import { t } from "./idioma.js";

const MS_ATE_O_ADVERSARIO_JOGAR = 450;
const CHAVE_ULTIMA_ABERTURA = "ultima-abertura";

export function ultimaAberturaEstudada() {
  return ABERTURAS.find(({ id }) => id === localStorage.getItem(CHAVE_ULTIMA_ABERTURA)) ?? null;
}

export function jogadasDaAbertura(abertura) {
  const jogo = new Chess();
  abertura.jogadas.forEach(([san]) => jogo.move(san));
  return jogo.history({ verbose: true });
}

export function textoDaJogada(indice, san) {
  const numero = Math.floor(indice / 2) + 1;
  return `${numero}${indice % 2 === 0 ? "." : "…"} ${sanComFiguras(san)}`;
}

function mostrarGrelha(raiz, pasta = null) {
  const miniaturas = [];

  function miniatura(abertura) {
    const jogada = jogadasDaAbertura(abertura)[abertura.capa - 1];
    const zona = criar("div", { class: "tabuleiro" });
    miniaturas.push(Chessground(zona, {
      fen: jogada.after,
      orientation: abertura.cor === "brancas" ? "white" : "black",
      lastMove: [jogada.from, jogada.to],
      viewOnly: true,
      coordinates: false,
    }));
    return zona;
  }

  function cartao(abertura) {
    return criar("a", { class: "cartao-abertura", href: `#study/${abertura.id}` },
      miniatura(abertura), criar("b", {}, criar("i", { class: `cor ${abertura.cor}`, title: t`Jogas de ${t(abertura.cor)}` }), t(abertura.nome)));
  }

  function cartaoDaPasta({ id, nome, capa }) {
    const quantas = ABERTURAS.filter((abertura) => abertura.pasta === id).length;
    return criar("a", { class: "cartao-abertura cartao-pasta", href: `#study/${id}` },
      miniatura(ABERTURAS.find((abertura) => abertura.id === capa)),
      criar("b", {}, icone(ICONES.pasta), t(nome), criar("span", { class: "fraco" }, t`${quantas} variantes`)));
  }

  function acrescentar(titulo, cartoes) {
    raiz.append(criar("h2", {}, titulo), criar("div", { class: "grelha-aberturas" }, cartoes));
  }

  if (pasta === null) {
    const soltas = ABERTURAS.filter((abertura) => abertura.pasta === undefined);
    raiz.append(criar("h1", {}, t`Study`));
    acrescentar(t`Do teu plano`, [...PASTAS.map(cartaoDaPasta), ...soltas.filter((abertura) => abertura.doPlano).map(cartao)]);
    acrescentar(t`Outras de brancas`, soltas.filter((abertura) => !abertura.doPlano && abertura.cor === "brancas").map(cartao));
    acrescentar(t`Outras de pretas`, soltas.filter((abertura) => !abertura.doPlano && abertura.cor === "pretas").map(cartao));
  } else {
    raiz.append(
      criar("div", { class: "fila titulo-pasta" },
        criar("a", { class: "fraco", href: "#study", "aria-label": t`Voltar ao Study`, title: t`Voltar ao Study` }, icone(ICONES.voltar)),
        criar("h1", {}, t(pasta.nome))),
      criar("p", { class: "fraco" }, t(pasta.ideia)));
    for (const grupo of pasta.grupos) {
      acrescentar(t(grupo), ABERTURAS.filter((abertura) => abertura.pasta === pasta.id && abertura.grupo === grupo).map(cartao));
    }
  }
  return () => miniaturas.forEach((tabuleiro) => tabuleiro.destroy());
}

const COMO_AVANCAR = t`Avança com os botões ou com as setas do teclado. A seta verde mostra a jogada seguinte.`;

function mostrarAbertura(raiz, abertura) {
  localStorage.setItem(CHAVE_ULTIMA_ABERTURA, abertura.id);
  const jogadas = jogadasDaAbertura(abertura);
  const pasta = PASTAS.find(({ id }) => id === abertura.pasta);
  const minhaLetra = letraDaCor(abertura.cor);
  let feitas = 0;
  let deMemoria = false;
  let erros = 0;
  let espera = null;

  const zonaTabuleiro = criar("div", { class: "tabuleiro" });
  const mensagem = criar("div", { class: "painel comentario", "aria-live": "polite" });
  // Ocupa o espaço do comentário mais comprido, para os botões não saírem do sítio.
  const reserva = criar("div", { class: "reserva", "aria-hidden": "true" }, [["", COMO_AVANCAR], ...abertura.jogadas].map(([, texto]) =>
    criar("div", { class: "painel comentario" }, criar("span"), criar("div", {}, criar("b", {}, "–"), criar("div", {}, t(texto))))));
  const botaoAnterior = criar("button", { onclick: () => irPara(feitas - 1) }, t`Anterior`);
  const botaoProxima = criar("button", { onclick: () => irPara(feitas + 1) }, t`Próxima`);
  const botaoDeMemoria = criar("button", { class: "principal", onclick: comecarDeMemoria }, t`Repetir de memória`);
  const botoes = criar("div", { class: "fila" });
  const lista = criar("div", { class: "painel jogadas-abertura" });
  raiz.append(
    criar("div", { class: "fila" }, criar("h1", {}, t(abertura.nome)), criarBotaoSom()),
    criar("div", { class: "mesa" }, zonaTabuleiro,
      criar("div", { class: "lado" }, criar("div", { class: "painel" }, t(abertura.ideia)), criar("div", { class: "comentario-fixo" }, reserva, mensagem), botoes, lista,
        criar("a", { class: "fraco", href: pasta === undefined ? "#study" : `#study/${pasta.id}` },
          pasta === undefined ? t`Voltar às aberturas` : t`Voltar à pasta ${t(pasta.nome)}`))));
  const tabuleiro = new Tabuleiro(zonaTabuleiro, responder);

  function dizer(tipo, titulo, texto) {
    mensagem.replaceChildren(tipo === null ? criar("span") : medalha(tipo), criar("div", {}, criar("b", {}, titulo), criar("div", {}, texto)));
  }

  function eAMinhaVez() {
    return feitas < jogadas.length && jogadas[feitas].color === minhaLetra;
  }

  function desenhar(seta = null) {
    tabuleiro.mostrar({
      fen: feitas === 0 ? jogadas[0].before : jogadas[feitas - 1].after,
      orientacao: abertura.cor,
      ultima: feitas === 0 ? null : jogadas[feitas - 1].lan,
      podeJogar: deMemoria && eAMinhaVez(),
      seta,
    });
    // De memória só aparecem as jogadas que já saíram.
    const visiveis = deMemoria ? jogadas.slice(0, feitas) : jogadas;
    lista.replaceChildren(...visiveis.map((jogada, indice) => {
      const texto = textoDaJogada(indice, jogada.san);
      const classe = indice === feitas - 1 ? "atual" : "";
      return deMemoria
        ? criar("span", { class: classe }, texto)
        : criar("button", { class: classe, onclick: () => irPara(indice + 1) }, texto);
    }));
  }

  function irPara(numero) {
    const novo = Math.max(0, Math.min(jogadas.length, numero));
    if (novo === feitas + 1) {
      tocarJogada(jogadas[feitas].san);
    }
    feitas = novo;
    desenhar(feitas < jogadas.length ? jogadas[feitas].lan : null);
    if (feitas === 0) {
      dizer(null, t`Jogas de ${t(abertura.cor)}.`, COMO_AVANCAR);
    } else {
      dizer(null, textoDaJogada(feitas - 1, jogadas[feitas - 1].san), t(abertura.jogadas[feitas - 1][1]));
    }
    botaoAnterior.disabled = feitas === 0;
    botaoProxima.disabled = feitas === jogadas.length;
  }

  function aprender() {
    clearTimeout(espera);
    deMemoria = false;
    botoes.replaceChildren(botaoAnterior, botaoProxima, botaoDeMemoria);
    irPara(0);
  }

  function comecarDeMemoria() {
    clearTimeout(espera);
    deMemoria = true;
    feitas = 0;
    erros = 0;
    dizer(null, t`Jogas de ${t(abertura.cor)}.`, t`Faz as tuas jogadas no tabuleiro. As do adversário saem sozinhas.`);
    botoes.replaceChildren(
      criar("button", { onclick: darPista }, t`Pista`),
      criar("button", { onclick: aprender }, t`Voltar a ver`));
    desenhar();
    deixarOAdversarioJogar();
  }

  function deixarOAdversarioJogar() {
    if (feitas === jogadas.length) {
      acabar();
      return;
    }
    if (eAMinhaVez()) {
      return;
    }
    espera = setTimeout(() => {
      tocarJogada(jogadas[feitas].san);
      feitas += 1;
      desenhar();
      if (feitas === jogadas.length) {
        acabar();
      }
    }, MS_ATE_O_ADVERSARIO_JOGAR);
  }

  function darPista() {
    if (eAMinhaVez()) {
      erros += 1;
      desenhar(jogadas[feitas].lan);
    }
  }

  function responder(jogada) {
    const certa = jogadas[feitas];
    if (jogada.lan !== certa.lan) {
      erros += 1;
      desenhar();
      dizer(TIPOS.erro, t`${sanComFiguras(jogada.san)} não é a desta abertura.`, t`Tenta outra vez ou pede uma pista.`);
      return;
    }
    tocarJogada(certa.san);
    dizer(TIPOS.melhor, textoDaJogada(feitas, certa.san), t(abertura.jogadas[feitas][1]));
    feitas += 1;
    desenhar();
    deixarOAdversarioJogar();
  }

  function acabar() {
    const semFalhas = erros === 0;
    dizer(semFalhas ? TIPOS.melhor : TIPOS.boa, semFalhas ? t`Sabes esta de cor!` : t`Chegaste ao fim.`,
      semFalhas ? t`Sem erros nem pistas.` : t`Erros e pistas: ${erros}. Repete até saíres sem nenhum.`);
    botoes.replaceChildren(
      criar("button", { class: "principal", onclick: comecarDeMemoria }, t`Repetir`),
      criar("button", { onclick: aprender }, t`Voltar a ver`));
  }

  function aoCarregarTecla(evento) {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
    if (passo !== undefined && !deMemoria) {
      evento.preventDefault();
      irPara(feitas + passo);
    }
  }

  document.addEventListener("keydown", aoCarregarTecla);
  aprender();
  return () => {
    clearTimeout(espera);
    document.removeEventListener("keydown", aoCarregarTecla);
    tabuleiro.fechar();
  };
}

export function ecraStudy(raiz, identificador) {
  const abertura = ABERTURAS.find(({ id }) => id === identificador);
  return abertura === undefined ? mostrarGrelha(raiz, PASTAS.find(({ id }) => id === identificador)) : mostrarAbertura(raiz, abertura);
}
