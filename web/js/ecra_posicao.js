// Uma posição tirada de uma imagem: corrigem-se as peças e mexem-se as duas cores, sem turnos.
import { criar, avisar, medalha, sanComFiguras, textoVantagem } from "./dom.js";
import { ICONES, acaoSecundaria, botaoIcone } from "./botoes.js";
import { TIPOS, avaliacaoDePosicaoAcabada, avaliarExperiencia } from "./analise.js";
import { criarBarraVantagem, sequenciaEmSan } from "./ecra_analise.js";
import { criarBotaoSom } from "./botao_som.js";
import { lerImagem, ouvirImagens } from "./imagem.js";
import { Motor } from "./motor.js";
import { comVezDe, fenDasPecas, pecasDoFen, problemaDasPecas, rodarPecas } from "./posicao_livre.js";
import { tocarJogada } from "./som.js";
import { Tabuleiro } from "./tabuleiro.js";
import { EditorDePecas } from "./editor_de_pecas.js";
import { explicarComLinhas, mostrarFala } from "./veredicto.js";
import { t } from "./idioma.js";

const PROFUNDIDADE = 16;
const JOGADAS_DA_SEQUENCIA = 5;
const NOME_DA_COR = { w: t`Brancas`, b: t`Pretas` };
const NOME_EM_FRASE = { w: t`brancas`, b: t`pretas` };
const outra = (cor) => (cor === "w" ? "b" : "w");

// Fica fora do ecrã para a posição ainda cá estar quando se muda de aba.
let posicao = null;

export function abrirPosicao({ pecas, orientacao, recorte }) {
  posicao = { pecas, orientacao, recorte, jogadas: [], indice: 0, aCorrigir: problemaDasPecas(pecas) !== null };
}

export function ecraPosicao(raiz) {
  if (posicao === null) {
    location.replace("#outros");
    return () => {};
  }
  const motor = new Motor();
  const avaliacoes = new Map();
  let vezDoPedido = 0;
  let mostrador = null;

  const barra = criarBarraVantagem();
  const zonaTabuleiro = criar("div", { class: "tabuleiro" });
  const texto = criar("div", { class: "texto-fala" });
  const melhores = criar("div", { class: "melhores" });
  const lista = criar("div", { class: "jogadas-abertura jogadas-livres" });
  const paleta = criar("div", { class: "paleta" });
  const problema = criar("div", { class: "fraco", role: "status" });
  const botaoCorrigir = acaoSecundaria(t`Corrigir peças`, ICONES.novo, comecarCorrecao);
  const botaoAcabar = criar("button", { class: "principal", onclick: acabarCorrecao }, t`Analisar esta posição`);

  const painelAnalise = criar("div", { class: "parte-posicao" },
    criar("div", { class: "treinador treinador-fixo a-explicar" }, criar("img", { src: "treinador.svg", alt: "", width: 78, height: 84 }), criar("div", { class: "fala" }, texto)),
    melhores,
    lista,
    criar("div", { class: "comandos comandos-posicao" },
      botaoIcone(t`Início`, ICONES.inicio, () => irPara(0)),
      botaoIcone(t`Jogada anterior`, ICONES.anterior, () => irPara(posicao.indice - 1)),
      botaoIcone(t`Próxima jogada`, ICONES.seguinte, () => irPara(posicao.indice + 1)),
      botaoIcone(t`Fim`, ICONES.fim, () => irPara(posicao.jogadas.length))),
    criar("div", { class: "acoes-secundarias" }, botaoCorrigir, acaoSecundaria(t`Virar`, ICONES.virar, virar)));
  const painelCorrecao = criar("div", { class: "parte-posicao" },
    criar("p", { class: "fraco" }, t`Escolhe uma peça e carrega nas casas para a pôr. Para mudar uma de sítio, arrasta-a; para a tirar, arrasta-a para fora.`),
    paleta,
    problema,
    botaoAcabar,
    criar("div", { class: "acoes-secundarias" },
      acaoSecundaria(t`Virar`, ICONES.virar, virar),
      acaoSecundaria(t`Trocar os lados`, ICONES.regressar, trocarLados)));
  const recorte = criar("img", { src: posicao.recorte, alt: t`Tabuleiro da imagem` });
  const imagem = criar("details", { class: "imagem-lida", open: true }, criar("summary", {}, t`A imagem, para comparares (Ctrl+V abre outra)`), recorte);

  raiz.append(criar("div", { class: "mesa" },
    criar("div", {}, criar("div", { class: "zona-tabuleiro" }, barra.elemento, zonaTabuleiro)),
    criar("div", { class: "lado" },
      criar("section", { class: "painel revisao" },
        criar("header", { class: "cabecalho-revisao" },
          botaoIcone(t`Voltar`, ICONES.voltar, () => { location.hash = "#outros"; }),
          criar("h1", {}, t`Posição da imagem`), criarBotaoSom()),
        painelAnalise, painelCorrecao, imagem))));

  async function abrirOutraImagem(ficheiro) {
    try {
      abrirPosicao(await lerImagem(ficheiro));
      recorte.src = posicao.recorte;
      mudarMostrador();
    } catch (erro) {
      avisar(erro.message, true);
    }
  }

  function fenAtual() {
    return posicao.indice === 0 ? fenDasPecas(posicao.pecas) : posicao.jogadas[posicao.indice - 1].depois;
  }

  function mudarMostrador() {
    mostrador?.fechar();
    zonaTabuleiro.replaceChildren();
    painelAnalise.hidden = posicao.aCorrigir;
    painelCorrecao.hidden = !posicao.aCorrigir;
    barra.elemento.classList.toggle("escondida", posicao.aCorrigir);
    if (posicao.aCorrigir) {
      vezDoPedido += 1;
      motor.parar();
      mostrador = new EditorDePecas(zonaTabuleiro, paleta, aoMudarPecas);
      mostrador.mostrar(posicao.pecas, posicao.orientacao);
      mostrarProblema();
    } else {
      mostrador = new Tabuleiro(zonaTabuleiro, jogar);
      mostrarPosicao();
    }
  }

  function aoMudarPecas(pecas) {
    posicao.pecas = pecas;
    mostrarProblema();
  }

  function mostrarProblema() {
    const encontrado = problemaDasPecas(posicao.pecas);
    problema.textContent = encontrado ?? t`Está pronta a analisar.`;
    botaoAcabar.disabled = encontrado !== null;
  }

  function comecarCorrecao() {
    posicao.pecas = pecasDoFen(fenAtual());
    posicao.aCorrigir = true;
    mudarMostrador();
  }

  function acabarCorrecao() {
    Object.assign(posicao, { jogadas: [], indice: 0, aCorrigir: false });
    mudarMostrador();
  }

  function virar() {
    posicao.orientacao = posicao.orientacao === "brancas" ? "pretas" : "brancas";
    if (posicao.aCorrigir) {
      mostrador.mostrar(posicao.pecas, posicao.orientacao);
    } else {
      mostrarPosicao();
    }
  }

  function trocarLados() {
    posicao.pecas = rodarPecas(posicao.pecas);
    posicao.orientacao = posicao.orientacao === "brancas" ? "pretas" : "brancas";
    mostrador.mostrar(posicao.pecas, posicao.orientacao);
    mostrarProblema();
  }

  // Jogar a meio da lista apaga o que vinha a seguir.
  function jogar(jogada) {
    const nova = { antes: jogada.before, depois: jogada.after, uci: jogada.lan, san: jogada.san, cor: jogada.color, comida: jogada.captured ?? null };
    posicao.jogadas = [...posicao.jogadas.slice(0, posicao.indice), nova];
    irPara(posicao.indice + 1);
  }

  function irPara(indice) {
    if (posicao.aCorrigir) {
      return;
    }
    const antigo = posicao.indice;
    posicao.indice = Math.max(0, Math.min(posicao.jogadas.length, indice));
    if (posicao.indice > antigo) {
      tocarJogada(posicao.jogadas[posicao.indice - 1].san);
    }
    mostrarPosicao();
  }

  function falar(titulo, linhas, tipo = null, avaliacao = null) {
    mostrarFala(texto, { titulo, linhas, tipo, avaliacao });
  }

  function mostrarLista() {
    lista.replaceChildren(...posicao.jogadas.map(({ san, cor, tipo }, i) => criar("button", { class: i + 1 === posicao.indice ? "atual" : "", onclick: () => irPara(i + 1) },
      `${i + 1}. ${sanComFiguras(san, cor)}`, tipo === undefined ? null : medalha(TIPOS[tipo], true))));
    if (posicao.jogadas.length === 0) {
      lista.append(criar("span", { class: "fraco" }, t`Mexe a peça que quiseres, branca ou preta.`));
    }
    lista.querySelector(".atual")?.scrollIntoView({ block: "nearest" });
  }

  function mostrarPosicao() {
    const jogada = posicao.jogadas[posicao.indice - 1] ?? null;
    mostrador.mostrar({ fen: fenAtual(), orientacao: posicao.orientacao, ultima: jogada?.uci ?? null, livre: true });
    melhores.replaceChildren(...["w", "b"].map((cor) => linhaDaMelhor(cor, t`A pensar…`)));
    mostrarLista();
    if (jogada === null) {
      falar(t`Mexe a peça que quiseres`, [t`Não há turnos. Cada jogada leva a sua nota, e em baixo está a melhor para cada cor.`]);
    } else {
      falar(sanComFiguras(jogada.san, jogada.cor), [t`A avaliar…`]);
    }
    avaliarTudo(jogada);
  }

  // Devolve null se entretanto se mudou de posição.
  async function avaliar(fen) {
    if (!avaliacoes.has(fen)) {
      const linhas = avaliacaoDePosicaoAcabada(fen) ?? await motor.analisar(fen, { profundidade: PROFUNDIDADE, numeroLinhas: 1 });
      if (linhas === null) {
        return null;
      }
      avaliacoes.set(fen, linhas);
    }
    return avaliacoes.get(fen);
  }

  async function avaliarTudo(jogada) {
    vezDoPedido += 1;
    const pedido = vezDoPedido;
    const mudou = () => pedido !== vezDoPedido;
    if (jogada !== null) {
      const antes = await avaliar(jogada.antes);
      const depois = antes === null || mudou() ? null : await avaliar(jogada.depois);
      if (depois === null || mudou()) {
        return;
      }
      mostrarVeredicto(jogada, antes, depois);
    }
    const setas = {};
    for (const cor of jogada?.cor === "w" ? ["b", "w"] : ["w", "b"]) {
      const fen = comVezDe(fenAtual(), cor);
      if (fen === null) {
        trocarLinha(cor, t`À espera: as ${NOME_EM_FRASE[outra(cor)]} estão em xeque.`);
        continue;
      }
      const linhas = await avaliar(fen);
      if (linhas === null || mudou()) {
        return;
      }
      if (jogada === null && cor === "w") {
        barra.mostrar(linhas[0], posicao.orientacao);
      }
      if (linhas[0].acabou) {
        trocarLinha(cor, linhas[0].mate === null ? t`Sem jogadas: rei afogado.` : t`Xeque-mate.`);
        continue;
      }
      if (jogada === null && cor === "b" && comVezDe(fenAtual(), "w") === null) {
        barra.mostrar(linhas[0], posicao.orientacao);
      }
      setas[cor] = linhas[0].pv[0];
      trocarLinha(cor, sequenciaEmSan(fen, linhas[0].pv.slice(0, JOGADAS_DA_SEQUENCIA)), linhas[0]);
    }
    mostrador.porSetas(setas.w ?? null, setas.b ?? null);
  }

  function linhaDaMelhor(cor, conteudo, avaliacao = null) {
    return criar("div", { "data-cor": cor },
      criar("i", { class: `cor ${cor === "w" ? "brancas" : "pretas"}`, title: NOME_DA_COR[cor] }),
      criar("span", { title: t`Melhor para as ${NOME_EM_FRASE[cor]}` }, conteudo),
      avaliacao === null ? null : criar("b", {}, textoVantagem(avaliacao)));
  }

  function trocarLinha(cor, conteudo, avaliacao = null) {
    melhores.querySelector(`[data-cor=${cor}]`).replaceWith(linhaDaMelhor(cor, conteudo, avaliacao));
  }

  function mostrarVeredicto(jogada, antes, depois) {
    const { cor, uci, san } = jogada;
    jogada.tipo = avaliarExperiencia(uci, cor, antes, depois);
    const anterior = posicao.jogadas[posicao.indice - 2]?.comida ?? null;
    const explicacao = explicarComLinhas({ fenAntes: jogada.antes, uci, cor, anterior }, antes, depois);
    const tipo = TIPOS[jogada.tipo];
    falar(`${sanComFiguras(san, cor)} · ${tipo.nome}`, explicacao, tipo, depois[0]);
    barra.mostrar(depois[0], posicao.orientacao);
    mostrador.porMedalha(tipo, uci.slice(2, 4));
    mostrarLista();
  }

  const aoCarregarTecla = (evento) => {
    const acoes = {
      ArrowLeft: () => irPara(posicao.indice - 1), ArrowRight: () => irPara(posicao.indice + 1),
      ArrowUp: () => irPara(0), ArrowDown: () => irPara(posicao.jogadas.length), f: virar,
    };
    if (evento.key in acoes) {
      evento.preventDefault();
      acoes[evento.key]();
    }
  };
  document.addEventListener("keydown", aoCarregarTecla);
  const deixarDeOuvir = ouvirImagens(abrirOutraImagem);
  mudarMostrador();
  if (posicao.aCorrigir) {
    avisar(t`Há uma peça que não li bem. Corrige-a para analisar.`);
  }

  return () => {
    vezDoPedido += 1;
    deixarDeOuvir();
    document.removeEventListener("keydown", aoCarregarTecla);
    motor.fechar();
    mostrador.fechar();
  };
}
