// As sequências experimentadas fora da partida: { indice, jogadas }, a partir da posição com esse índice.
function comecaPor(tentativa, indice, jogadas) {
  return tentativa.indice === indice && jogadas.every((jogada, i) => tentativa.jogadas[i]?.uci === jogada.uci);
}

export function procurarTentativa(tentativas, indice, jogadas) {
  return tentativas.find((tentativa) => comecaPor(tentativa, indice, jogadas)) ?? null;
}

/*
  Junta uma jogada ao caminho que está no tabuleiro e devolve a tentativa onde ela ficou.
  Repetir um caminho segue a tentativa que já existe, continuar no fim aumenta-a e mudar a meio abre outra.
*/
export function juntarJogada(tentativas, atual, indice, caminho, nova) {
  const seguinte = [...caminho, nova];
  const candidatas = atual === null ? tentativas : [atual, ...tentativas];
  const igual = procurarTentativa(candidatas, indice, seguinte);
  if (igual !== null) {
    return igual;
  }
  const noFim = caminho.length === 0 ? null : candidatas.find((tentativa) => tentativa.jogadas.length === caminho.length && comecaPor(tentativa, indice, caminho));
  if (noFim) {
    noFim.jogadas.push(nova);
    return noFim;
  }
  const tentativa = { indice, jogadas: seguinte };
  tentativas.push(tentativa);
  return tentativa;
}
