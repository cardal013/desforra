// Tabuleiro para montar uma posição: escolhe-se uma peça e carrega-se nas casas.
import { Chessground } from "../lib/chessground.js";
import { criar } from "./dom.js";
import { t } from "./idioma.js";

const TIPOS = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight", P: "pawn" };
const LETRAS = Object.fromEntries(Object.entries(TIPOS).map(([letra, tipo]) => [tipo, letra]));
const NOMES = { K: t`Rei`, Q: t`Dama`, R: t`Torre`, B: t`Bispo`, N: t`Cavalo`, P: t`Peão` };
const MAO = "mao";
const APAGAR = "apagar";

export class EditorDePecas {
  constructor(elemento, paleta, aoMudar) {
    this.aoMudar = aoMudar;
    this.ferramenta = MAO;
    this.chao = Chessground(elemento, {
      animation: { enabled: false },
      movable: { free: true, color: "both", showDests: false },
      premovable: { enabled: false },
      draggable: { deleteOnDropOff: true },
      drawable: { enabled: false },
      highlight: { lastMove: false },
      events: { change: () => this.aoMudar(this.ler()) },
    });
    this.casas = elemento.querySelector("cg-board");
    this.casas.addEventListener("click", (evento) => this.carregar(evento));

    const botao = (ferramenta, nome, conteudo) => criar("button", { "data-ferramenta": ferramenta, title: nome, "aria-label": nome, onclick: () => this.escolher(ferramenta) }, conteudo);
    const daCor = (cor, nomeDaPeca) => Object.keys(TIPOS).map((letra) => botao(cor + letra, nomeDaPeca(NOMES[letra]), criar("img", { src: `pecas/${cor}${letra}.svg`, alt: "" })));
    this.paleta = paleta;
    paleta.replaceChildren(
      ...daCor("w", (peca) => t`${peca} das brancas`), ...daCor("b", (peca) => t`${peca} das pretas`),
      botao(MAO, t`Mexer as peças que já lá estão`, t`Mexer`), botao(APAGAR, t`Tirar as peças onde carregares`, t`Apagar`));
    this.escolher(MAO);
  }

  escolher(ferramenta) {
    this.ferramenta = ferramenta;
    for (const botao of this.paleta.children) {
      botao.setAttribute("aria-pressed", String(botao.dataset.ferramenta === ferramenta));
    }
    this.chao.set({ movable: { color: ferramenta === MAO ? "both" : undefined } });
  }

  carregar(evento) {
    const casa = this.chao.getKeyAtDomPos([evento.clientX, evento.clientY]);
    if (this.ferramenta === MAO || casa === undefined) {
      return;
    }
    const nova = this.ferramenta === APAGAR ? undefined
      : { color: this.ferramenta[0] === "w" ? "white" : "black", role: TIPOS[this.ferramenta[1]] };
    this.chao.setPieces(new Map([[casa, nova]]));
    this.aoMudar(this.ler());
  }

  ler() {
    return Object.fromEntries([...this.chao.state.pieces].map(([casa, { color, role }]) => [casa, (color === "white" ? "w" : "b") + LETRAS[role]]));
  }

  mostrar(pecas, orientacao) {
    this.chao.set({ fen: "8/8/8/8/8/8/8/8", orientation: orientacao === "brancas" ? "white" : "black" });
    this.chao.setPieces(new Map(Object.entries(pecas).map(([casa, peca]) => [casa, { color: peca[0] === "w" ? "white" : "black", role: TIPOS[peca[1]] }])));
  }

  fechar() {
    this.chao.destroy();
  }
}
