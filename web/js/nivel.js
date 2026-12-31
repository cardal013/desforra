// Estima a que rating se jogou numa partida, a partir da precisão.
// Medido em 75 partidas públicas de 5 minutos do chess.com, de 100 a 1800, analisadas por esta app.
const PRECISAO_NO_RATING_ZERO = 58.6;
const PRECISAO_POR_PONTO_DE_RATING = 0.0146;
// Quanto muda o nível por cada ponto de precisão acima ou abaixo do normal.
const RATING_POR_PONTO_DE_PRECISAO = 30;
const NIVEL_MINIMO = 100;
const NIVEL_MAXIMO = 3000;
const ARREDONDAR_A = 50;
const MINIMO_DE_JOGADAS = 10;

export function nivelJogado(precisao, rating, numeroDeJogadas) {
  if (precisao === null || rating === null || numeroDeJogadas < MINIMO_DE_JOGADAS) {
    return null;
  }
  const precisaoNormal = PRECISAO_NO_RATING_ZERO + PRECISAO_POR_PONTO_DE_RATING * rating;
  const diferenca = (precisao - precisaoNormal) * RATING_POR_PONTO_DE_PRECISAO;
  // Para baixo desce cada vez mais devagar, senão qualquer partida fraca ia parar ao mínimo.
  const nivel = diferenca >= 0 ? rating + diferenca : rating * Math.exp(diferenca / rating);
  return Math.max(NIVEL_MINIMO, Math.min(NIVEL_MAXIMO, Math.round(nivel / ARREDONDAR_A) * ARREDONDAR_A));
}

export function nivelNaPartida(partida, cor) {
  if (partida.analise === null) {
    return null;
  }
  const letra = cor === "brancas" ? "w" : "b";
  const numeroDeJogadas = partida.analise.jogadas.filter((jogada) => jogada.cor === letra).length;
  return nivelJogado(partida.analise.precisao[cor], partida[cor].rating, numeroDeJogadas);
}
