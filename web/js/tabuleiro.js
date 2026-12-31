// O tabuleiro do Lichess (chessground), com as regras do chess.js por trás.
import { Chessground } from "../lib/chessground.js";
import { Chess } from "../lib/chess.js";
import { comVezDe } from "./posicao_livre.js";
import { PINCEIS, completarSetas, prepararSetaAtual } from "./setas.js";

const NOME_COR = { w: "white", b: "black" };

function destinosPossiveis(jogo) {
  const destinos = new Map();
  for (const jogada of jogo.moves({ verbose: true })) {
    if (!destinos.has(jogada.from)) {
      destinos.set(jogada.from, []);
    }
    destinos.get(jogada.from).push(jogada.to);
  }
  return destinos;
}

function desenhoMedalha(tipo) {
  const tamanhoLetra = tipo.simbolo.length > 1 ? 24 : 27;
  return `<g transform="translate(66 -12)"><circle cx="23" cy="23" r="22" fill="${tipo.cor}" stroke="#0003"/>`
    + `<text x="23" y="32" text-anchor="middle" font-size="${tamanhoLetra}" font-weight="800" fill="${tipo.letraEscura ? "#262421" : "#fff"}" font-family="system-ui">${tipo.simbolo}</text></g>`;
}

export class Tabuleiro {
  constructor(elemento, aoJogar) {
    this.aoJogar = aoJogar;
    this.jogos = [];
    this.chao = Chessground(elemento, {
      animation: { duration: 180 },
      movable: { free: false, events: { after: (origem, destino) => this.jogou(origem, destino) } },
      premovable: { enabled: false },
      drawable: {
        enabled: true,
        brushes: PINCEIS,
        onChange: (desenhos) => completarSetas(desenhos, this.chao.state.orientation),
      },
    });
    elemento.querySelector("cg-board").addEventListener("mousedown", () => {
      const { drawable, orientation } = this.chao.state;
      if (drawable.current) {
        prepararSetaAtual(drawable.current, orientation);
      }
    });
  }

  jogou(origem, destino) {
    const opcoes = this.jogos.flatMap((jogo) => jogo.moves({ verbose: true }));
    const jogada = opcoes.find((opcao) => {
      const mesmasCasas = opcao.from === origem && opcao.to === destino;
      const promocaoAceite = !opcao.promotion || opcao.promotion === "q";
      return mesmasCasas && promocaoAceite;
    });
    this.aoJogar(jogada);
  }

  mostrar({ fen, orientacao, ultima = null, podeJogar = true, livre = false, seta = null, setaResposta = null, tipo = null }) {
    const jogo = new Chess(fen);
    const cor = NOME_COR[jogo.turn()];
    // Sem turnos, cada cor joga com as suas regras.
    this.jogos = livre ? ["w", "b"].map((quem) => comVezDe(fen, quem)).filter((outro) => outro !== null).map((outro) => new Chess(outro)) : [jogo];
    const emXeque = this.jogos.find((outro) => outro.isCheck());
    const quemPodeJogar = livre ? "both" : cor;
    const desenhos = [];
    if (seta) {
      desenhos.push({ orig: seta.slice(0, 2), dest: seta.slice(2, 4), brush: "green" });
    }
    if (setaResposta) {
      desenhos.push({ orig: setaResposta.slice(0, 2), dest: setaResposta.slice(2, 4), brush: "red" });
    }
    if (tipo !== null && ultima !== null) {
      desenhos.push({ orig: ultima.slice(2, 4), customSvg: { html: desenhoMedalha(tipo), center: "orig" } });
    }
    this.chao.set({
      fen,
      orientation: orientacao === "brancas" ? "white" : "black",
      turnColor: cor,
      check: emXeque === undefined ? false : NOME_COR[emXeque.turn()],
      lastMove: ultima === null ? undefined : [ultima.slice(0, 2), ultima.slice(2, 4)],
      movable: { color: podeJogar ? quemPodeJogar : undefined, dests: podeJogar ? new Map(this.jogos.flatMap((outro) => [...destinosPossiveis(outro)])) : new Map() },
    });
    this.chao.setAutoShapes(desenhos);
  }

  porMedalha(tipo, casa, melhor = null) {
    const seta = melhor === null ? [] : [{ orig: melhor.slice(0, 2), dest: melhor.slice(2, 4), brush: "green" }];
    this.chao.setAutoShapes([...seta, { orig: casa, customSvg: { html: desenhoMedalha(tipo), center: "orig" } }]);
  }

  // Sem turnos há duas melhores jogadas: a das brancas a verde e a das pretas a azul.
  porSetas(dasBrancas, dasPretas) {
    const seta = (uci, brush) => (uci === null ? [] : [{ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush }]);
    const medalhas = this.chao.state.drawable.autoShapes.filter((desenho) => desenho.customSvg);
    this.chao.setAutoShapes([...medalhas, ...seta(dasBrancas, "green"), ...seta(dasPretas, "blue")]);
  }

  fechar() {
    this.chao.destroy();
  }
}
