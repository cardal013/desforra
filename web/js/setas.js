// Setas desenhadas à mão, como as do chess.com: a do cavalo dobra em L.
const INICIO = 36;
const MEIA_LARGURA = 11;
const COMPRIMENTO_DA_PONTA = 36;
const MEIA_PONTA = 26;
const OPACIDADE = 0.7;

export const CORES = { green: "#ffaa00", red: "#d8372b", blue: "#2f8fd8", yellow: "#8fbf3f" };
const PREFIXO_SETA = "seta-";
const PREFIXO_CIRCULO = "circulo-";

// O chessground desenha a direito; com um pincel transparente só se vê o desenho daqui.
export const PINCEIS = Object.fromEntries(Object.entries(CORES).flatMap(([nome, cor]) => [
  [PREFIXO_SETA + nome, { key: PREFIXO_SETA + nome, color: "transparent", opacity: 1, lineWidth: 1 }],
  [PREFIXO_CIRCULO + nome, { key: PREFIXO_CIRCULO + nome, color: cor, opacity: 1, lineWidth: 10 }],
]));

// Pontos a partir do centro da casa de partida; cada casa mede 100.
export function pontosDaSeta(orig, dest, orientacao) {
  const sentido = orientacao === "white" ? 1 : -1;
  const x = (dest.charCodeAt(0) - orig.charCodeAt(0)) * sentido * 100;
  const y = (orig.charCodeAt(1) - dest.charCodeAt(1)) * sentido * 100;
  const eDeCavalo = Math.abs(x * y) === 20_000;
  if (!eDeCavalo) {
    const tamanho = Math.hypot(x, y);
    const frente = [x / tamanho, y / tamanho];
    const lado = [-frente[1], frente[0]];
    const base = tamanho - COMPRIMENTO_DA_PONTA;
    return juntar(frente, lado, [
      [INICIO, -MEIA_LARGURA], [base, -MEIA_LARGURA], [base, -MEIA_PONTA], [tamanho, 0],
      [base, MEIA_PONTA], [base, MEIA_LARGURA], [INICIO, MEIA_LARGURA],
    ]);
  }
  const comecaNaVertical = Math.abs(y) > Math.abs(x);
  const frente = comecaNaVertical ? [0, Math.sign(y)] : [Math.sign(x), 0];
  const lado = comecaNaVertical ? [Math.sign(x), 0] : [0, Math.sign(y)];
  const base = 100 - COMPRIMENTO_DA_PONTA;
  return juntar(frente, lado, [
    [INICIO, -MEIA_LARGURA], [200 + MEIA_LARGURA, -MEIA_LARGURA], [200 + MEIA_LARGURA, base],
    [200 + MEIA_PONTA, base], [200, 100], [200 - MEIA_PONTA, base],
    [200 - MEIA_LARGURA, base], [200 - MEIA_LARGURA, MEIA_LARGURA], [INICIO, MEIA_LARGURA],
  ]);
}

function juntar(frente, lado, pontos) {
  return pontos.map(([a, b]) => [frente[0] * a + lado[0] * b, frente[1] * a + lado[1] * b].map((valor) => Math.round(valor * 10) / 10 + 0));
}

function desenhoDaSeta({ orig, dest, brush }, orientacao) {
  const pontos = pontosDaSeta(orig, dest, orientacao).map(([x, y]) => `${x + 50},${y + 50}`).join(" ");
  const cor = CORES[brush.slice(PREFIXO_SETA.length)];
  return { center: "orig", html: `<polygon points="${pontos}" fill="${cor}" opacity="${OPACIDADE}"/>` };
}

export function completarSetas(desenhos, orientacao) {
  for (const desenho of desenhos) {
    if (desenho.brush.startsWith(PREFIXO_SETA)) {
      desenho.customSvg ??= desenhoDaSeta(desenho, orientacao);
    }
  }
}

// Enquanto se arrasta, o destino muda; o pincel e o desenho acompanham-no.
export function prepararSetaAtual(atual, orientacao) {
  const cor = atual.brush;
  Object.defineProperties(atual, {
    brush: { get() { return (this.dest ? PREFIXO_SETA : PREFIXO_CIRCULO) + cor; } },
    customSvg: { get() { return this.dest ? desenhoDaSeta(this, orientacao) : undefined; } },
  });
}
