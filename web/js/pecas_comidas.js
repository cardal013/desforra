import { criar } from "./dom.js";
import { outraCor } from "./analise.js";
import { t } from "./idioma.js";

const ORDEM = ["p", "n", "b", "r", "q"];
const NOMES = {
  p: [t`peão`, t`peões`], n: [t`cavalo`, t`cavalos`], b: [t`bispo`, t`bispos`], r: [t`torre`, t`torres`], q: [t`dama`, t`damas`],
};

// As peças que um jogador comeu, juntas por tipo, e os pontos de material que tem a mais.
export function criarPecasComidas(comidas, cor, vantagem) {
  const corDasPecas = outraCor(cor);
  const grupos = ORDEM.map((peca) => {
    const quantas = comidas.filter((comida) => comida === peca).length;
    if (quantas === 0) {
      return null;
    }
    const imagens = Array.from({ length: quantas }, () => criar("img", {
      src: `pecas/${corDasPecas}${peca.toUpperCase()}.svg`, alt: "",
    }));
    return criar("span", {
      class: corDasPecas === "b" ? "pretas" : "brancas", role: "img", "aria-label": `${quantas} ${quantas === 1 ? NOMES[peca][0] : NOMES[peca][1]}`,
    }, imagens);
  });
  return criar("div", { class: "pecas-comidas", "aria-label": t`Peças comidas` }, grupos, vantagem > 0 ? criar("b", {}, `+${vantagem}`) : null);
}
