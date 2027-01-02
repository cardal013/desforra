// Transforma as avaliações do motor em etiquetas, precisão e tipos de erro.
import { Chess } from "../lib/chess.js";
import {
  VALOR_PECA, contarPecas, ganhoDaTroca, maiorGanhoAoAceitar, materialGanho, posicaoSemContadores, uciParaSan,
} from "./tatica.js";
import { t } from "./idioma.js";

export const VERSAO_ANALISE = 9;
export const PROFUNDIDADE = 14;
export const PROFUNDIDADE_DOS_SACRIFICIOS = 20;

export const TIPOS = {
  brilhante: { nome: t`Brilhante`, simbolo: "!!", cor: "#1baca6" },
  grande: { nome: t`Grande jogada`, simbolo: "!", cor: "#5c8bb0" },
  melhor: { nome: t`Melhor`, simbolo: "★", cor: "#81b64c" },
  excelente: { nome: t`Excelente`, simbolo: "✓", cor: "#81b64c" },
  boa: { nome: t`Boa`, simbolo: "●", cor: "#95b776" },
  livro: { nome: t`Teoria`, simbolo: "≡", cor: "#d5a47d" },
  forcada: { nome: t`Forçada`, simbolo: "→", cor: "#8b8987" },
  imprecisao: { nome: t`Imprecisão`, simbolo: "?!", cor: "#f7c631", letraEscura: true },
  erro: { nome: t`Erro`, simbolo: "?", cor: "#ffa459", letraEscura: true },
  falhada: { nome: t`Oportunidade perdida`, simbolo: "✕", cor: "#ff7769" },
  grave: { nome: t`Erro grave`, simbolo: "??", cor: "#fa412d" },
};
export const TIPOS_DE_ERRO = ["erro", "falhada", "grave"];

export const MOTIVOS = {
  mate_permitido: t`Deixaste dar mate`,
  mate_falhado: t`Falhaste um mate`,
  peca_sem_defesa: t`Deixaste uma peça ao ataque`,
  tatica_sofrida: t`Não viste uma tática do adversário`,
  ganho_falhado: t`Não viste que ganhavas material`,
  peao_perdido: t`Perdeste um peão`,
  posicional: t`Pioraste a posição sem perder material`,
};
export const MOTIVOS_DE_OUTROS = {
  mate_permitido: t`Deixou dar mate`,
  mate_falhado: t`Falhou um mate`,
  peca_sem_defesa: t`Deixou uma peça ao ataque`,
  tatica_sofrida: t`Não viu uma tática do adversário`,
  ganho_falhado: t`Não viu que ganhava material`,
  peao_perdido: t`Perdeu um peão`,
  posicional: t`Piorou a posição sem perder material`,
};

// Pontos percentuais de probabilidade de vitória que se perdem com a jogada.
const PERDA_EXCELENTE = 2;
const PERDA_BOA = 5;
// Um sacrifício quase perfeito também conta: o motor oscila isto de uma profundidade para outra.
const PERDA_DE_UM_SACRIFICIO = 3;
const PERDA_IMPRECISAO = 10;
const PERDA_ERRO = 20;
const PERDA_ADVERSARIO_PARA_OPORTUNIDADE = 15;
// Uma jogada é a única boa quando a segunda melhor opção já seria um erro.
const DIFERENCA_JOGADA_UNICA = PERDA_IMPRECISAO;
const VITORIA_JA_DECIDIDA = 90;
const VITORIA_MINIMA_DO_BRILHANTE = 40;
const VITORIA_MINIMA_PARA_CONFIRMAR = 30;
const MATERIAL_DE_UMA_PECA = 2;
const JOGADAS_DA_TATICA = 6;
const MEIAS_JOGADAS_ABERTURA = 20;
const PECAS_FINAL = 6;
const MATERIAL_DE_UM_PEAO = 1;
// Dar uma peça por um peão, ou uma torre por um bispo, já é sacrifício.
const MATERIAL_DE_UM_SACRIFICIO = 2;
const MATERIAL_DEIXADO_AO_ATAQUE = 3;
// Se a segunda opção vale quase o mesmo, deixar a peça ao ataque não tem mérito.
const VANTAGEM_SOBRE_A_SEGUNDA = 3;
const SEGUNDOS_JOGADA_APRESSADA = 3;

export function outraCor(cor) {
  return cor === "w" ? "b" : "w";
}

// Probabilidade de vitória das brancas, de 0 a 100 (fórmula pública do Lichess).
export function vitoriaBrancas(avaliacao) {
  if (avaliacao.mate !== null && avaliacao.mate !== undefined) {
    return avaliacao.mate > 0 ? 100 : 0;
  }
  const cp = Math.max(-1000, Math.min(1000, avaliacao.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function vitoriaDe(cor, avaliacao) {
  const brancas = vitoriaBrancas(avaliacao);
  return cor === "w" ? brancas : 100 - brancas;
}

export function precisaoDaJogada(perda) {
  const precisao = 103.1668 * Math.exp(-0.04354 * perda) - 3.1669;
  return Math.max(0, Math.min(100, precisao));
}

export function posicoesDaPartida(pgn) {
  const jogo = new Chess();
  jogo.loadPgn(pgn);
  const jogadas = jogo.history({ verbose: true });
  const inicio = jogadas.length > 0 ? jogadas[0].before : jogo.fen();
  const fens = [inicio, ...jogadas.map((jogada) => jogada.after)];
  return { jogadas, fens };
}

// Uma posição de mate ou de empate não tem jogadas, por isso o motor não a pode avaliar.
export function avaliacaoDePosicaoAcabada(fen) {
  const jogo = new Chess(fen);
  if (jogo.isCheckmate()) {
    const ganhaBrancas = jogo.turn() === "b";
    return [{ numero: 1, profundidade: 0, cp: null, mate: ganhaBrancas ? 1 : -1, pv: [], acabou: true }];
  }
  if (jogo.moves().length === 0) {
    return [{ numero: 1, profundidade: 0, cp: 0, mate: null, pv: [], acabou: true }];
  }
  return null;
}

function lerRelogios(pgn, numeroJogadas) {
  const relogios = [];
  for (const encontrado of pgn.matchAll(/\[%clk (\d+):(\d+):([\d.]+)\]/g)) {
    const [, horas, minutos, segundos] = encontrado;
    relogios.push(Number(horas) * 3600 + Number(minutos) * 60 + Number(segundos));
  }
  return relogios.length === numeroJogadas ? relogios : null;
}

export function lerControlo(controlo) {
  const encontrado = /^(\d+)(?:\+(\d+))?$/.exec(controlo);
  if (encontrado === null) {
    return null;
  }
  return { inicial: Number(encontrado[1]), incremento: Number(encontrado[2] || 0) };
}

function usoDoTempo(relogios, indice, controlo) {
  if (relogios === null || controlo === null) {
    return { relogio: null, gasto: null, ritmo: null };
  }
  const relogio = relogios[indice];
  const relogioAntes = indice >= 2 ? relogios[indice - 2] : controlo.inicial;
  const gasto = Math.max(0, relogioAntes - relogio + controlo.incremento);
  const limiteDeApuro = Math.max(10, controlo.inicial * 0.1);

  let ritmo = "normal";
  if (relogioAntes < limiteDeApuro) {
    ritmo = "apuro";
  } else if (gasto <= SEGUNDOS_JOGADA_APRESSADA) {
    ritmo = "apressada";
  }
  return { relogio, gasto: Math.round(gasto * 10) / 10, ritmo };
}

function faseDoJogo(fen, indice) {
  if (contarPecas(fen) <= PECAS_FINAL) {
    return "final";
  }
  return indice < MEIAS_JOGADAS_ABERTURA ? "abertura" : "meio";
}

export function posicaoComVezDoAdversario(fen) {
  const campos = fen.split(" ");
  return [campos[0], outraCor(campos[1]), campos[2], "-", "0", "1"].join(" ");
}

function recaptura(jogada, anterior) {
  return Boolean(jogada.captured && anterior && anterior.captured && anterior.to === jogada.to);
}

// O que o adversário já podia ganhar antes da jogada. Em xeque não conta, porque a vez não pode mudar.
function materialEmRisco(jogada, contar) {
  return new Chess(jogada.before).isCheck() ? 0 : contar(posicaoComVezDoAdversario(jogada.before));
}

// Pôr a própria peça onde a podem comer, mesmo que quem a coma perca logo outra que vale mais.
function materialOferecido(jogada) {
  if (jogada.piece === "p" || jogada.piece === "k") {
    return 0;
  }
  const ganhoMeu = jogada.captured ? VALOR_PECA[jogada.captured] : 0;
  const perdeAgora = ganhoDaTroca(jogada.after, jogada.to);
  const jaPerdia = materialEmRisco(jogada, (fen) => ganhoDaTroca(fen, jogada.from));
  return perdeAgora > jaPerdia ? perdeAgora - ganhoMeu : 0;
}

// Uma peça por dois peões também é um sacrifício.
function ofereceAPropriaPeca(jogada) {
  const minimo = jogada.captured === "p" ? MATERIAL_DE_UM_PEAO : MATERIAL_DE_UMA_PECA;
  return materialOferecido(jogada) >= minimo;
}

function continuaAoAtaque(jogada, minimo) {
  return materialEmRisco(jogada, maiorGanhoAoAceitar) >= minimo && maiorGanhoAoAceitar(jogada.after) >= minimo;
}

// Em vez de salvar uma peça que já estava ao ataque, jogar outra coisa.
function deixaPecaAoAtaque(jogada) {
  return !jogada.captured && continuaAoAtaque(jogada, MATERIAL_DEIXADO_AO_ATAQUE);
}

function comePeaoComPecaAoAtaque(jogada) {
  return jogada.captured === "p" && jogada.piece !== "p" && jogada.piece !== "k" && continuaAoAtaque(jogada, MATERIAL_DE_UMA_PECA);
}

function eSacrificio(jogada, anterior) {
  const eTrocaDePecas = recaptura(jogada, anterior) && jogada.captured !== "p";
  if (eTrocaDePecas) {
    return false;
  }
  if (ofereceAPropriaPeca(jogada) || comePeaoComPecaAoAtaque(jogada)) {
    return true;
  }
  const ganhoDoAdversario = maiorGanhoAoAceitar(jogada.after);
  const jaEstavaPendurado = materialEmRisco(jogada, maiorGanhoAoAceitar);
  if (ganhoDoAdversario <= jaEstavaPendurado) {
    return false;
  }
  const ganhoMeu = jogada.captured ? VALOR_PECA[jogada.captured] : 0;
  return ganhoDoAdversario - ganhoMeu >= MATERIAL_DE_UM_SACRIFICIO;
}

// Dar mate, fugir a um xeque ou retirar uma peça atacada são respostas óbvias, a não ser que se dê uma peça para isso.
function eRespostaObvia(jogada) {
  if (jogada.san.endsWith("#")) {
    return true;
  }
  if (ofereceAPropriaPeca(jogada)) {
    return false;
  }
  if (new Chess(jogada.before).isCheck()) {
    return true;
  }
  const pecaEstavaAtacada = ganhoDaTroca(posicaoComVezDoAdversario(jogada.before), jogada.from) >= MATERIAL_DE_UMA_PECA;
  return pecaEstavaAtacada && !jogada.captured;
}

function etiquetaPelaPerda(perda) {
  if (perda < PERDA_EXCELENTE) {
    return "excelente";
  }
  if (perda < PERDA_BOA) {
    return "boa";
  }
  if (perda < PERDA_IMPRECISAO) {
    return "imprecisao";
  }
  return perda < PERDA_ERRO ? "erro" : "grave";
}

// Para as jogadas experimentadas no tabuleiro, que não fazem parte da partida.
export function avaliarExperiencia(uci, cor, linhasAntes, linhasDepois) {
  if (linhasAntes[0].pv[0] === uci) {
    return "melhor";
  }
  const perda = vitoriaDe(cor, linhasAntes[0]) - vitoriaDe(cor, linhasDepois[0]);
  return etiquetaPelaPerda(perda);
}

function etiquetaDaJogada(dados) {
  const { jogada, anterior, linhasAntes, linhasDepois, perda, antes, depois, perdaAnterior, estaNoLivro, numeroOpcoes } = dados;
  if (estaNoLivro) {
    return "livro";
  }
  if (numeroOpcoes === 1) {
    return "forcada";
  }

  const eBoaEscolha = perda < PERDA_EXCELENTE;
  const eAMelhor = linhasAntes[0].pv[0] === jogada.lan;
  if (perda < PERDA_DE_UM_SACRIFICIO && linhasAntes.length > 1 && !eRespostaObvia(jogada)) {
    const segundaOpcao = vitoriaDe(jogada.color, linhasAntes[1]);
    const daADamaParaMate = jogada.piece === "q" && ofereceAPropriaPeca(jogada) && Boolean(linhasDepois[0].mate);
    const temMerito = segundaOpcao < VITORIA_JA_DECIDIDA || daADamaParaMate;
    const eraAUnica = antes - segundaOpcao >= DIFERENCA_JOGADA_UNICA;
    const deuMaterial = eSacrificio(jogada, anterior)
      || (eAMelhor && antes - segundaOpcao >= VANTAGEM_SOBRE_A_SEGUNDA && deixaPecaAoAtaque(jogada));
    if (temMerito && depois >= VITORIA_MINIMA_DO_BRILHANTE && deuMaterial) {
      return "brilhante";
    }
    const capturaObvia = Boolean(jogada.captured)
      && ganhoDaTroca(jogada.before, jogada.to) >= MATERIAL_DE_UMA_PECA;
    if (eBoaEscolha && eraAUnica && !recaptura(jogada, anterior) && !capturaObvia) {
      return "grande";
    }
  }

  if (eAMelhor) {
    return "melhor";
  }
  if (perda < PERDA_IMPRECISAO) {
    return etiquetaPelaPerda(perda);
  }
  const adversarioTinhaErrado = perdaAnterior >= PERDA_ADVERSARIO_PARA_OPORTUNIDADE;
  const continuaEquilibrado = depois >= 40;
  if (adversarioTinhaErrado && continuaEquilibrado) {
    return "falhada";
  }
  return etiquetaPelaPerda(perda);
}

function motivoDoErro(jogada, linhasAntes, linhasDepois) {
  const sinal = jogada.color === "w" ? 1 : -1;
  const melhorAntes = linhasAntes[0];
  const melhorDepois = linhasDepois[0];
  const mateAntes = (melhorAntes.mate ?? 0) * sinal;
  const mateDepois = (melhorDepois.mate ?? 0) * sinal;

  if (mateDepois < 0 && mateAntes >= 0) {
    return "mate_permitido";
  }
  if (mateAntes > 0 && mateDepois <= 0) {
    return "mate_falhado";
  }

  let materialPerdido = 0;
  const resposta = melhorDepois.pv[0];
  if (resposta !== undefined) {
    const casa = resposta.slice(2, 4);
    const respostas = new Chess(jogada.after).moves({ verbose: true });
    const captura = respostas.find((opcao) => opcao.lan === resposta && opcao.captured);
    const ganhoMeu = jogada.captured ? VALOR_PECA[jogada.captured] : 0;
    if (captura && ganhoDaTroca(jogada.after, casa) - ganhoMeu >= MATERIAL_DE_UMA_PECA) {
      return "peca_sem_defesa";
    }
    const ganhoDoAdversario = materialGanho(jogada.after, melhorDepois.pv, JOGADAS_DA_TATICA);
    materialPerdido = ganhoDoAdversario - ganhoMeu;
    if (materialPerdido >= MATERIAL_DE_UMA_PECA) {
      return "tatica_sofrida";
    }
  }
  if (materialGanho(jogada.before, melhorAntes.pv, JOGADAS_DA_TATICA) >= MATERIAL_DE_UMA_PECA) {
    return "ganho_falhado";
  }
  if (materialPerdido >= MATERIAL_DE_UM_PEAO) {
    return "peao_perdido";
  }
  return "posicional";
}

function desvioPadrao(valores) {
  const media = valores.reduce((soma, valor) => soma + valor, 0) / valores.length;
  const variancia = valores.reduce((soma, valor) => soma + (valor - media) ** 2, 0) / valores.length;
  return Math.sqrt(variancia);
}

// Média das precisões, a dar mais peso às fases em que o resultado estava a mudar (método do Lichess).
function precisaoDaPartida(vitorias, jogadas, cor) {
  const tamanhoJanela = Math.max(2, Math.min(8, Math.floor(jogadas.length / 10)));
  let somaPesada = 0;
  let somaPesos = 0;
  let somaInversos = 0;
  let quantas = 0;

  for (let i = 0; i < jogadas.length; i++) {
    if (jogadas[i].cor !== cor) {
      continue;
    }
    const inicio = Math.max(0, i + 2 - tamanhoJanela);
    const janela = vitorias.slice(inicio, inicio + tamanhoJanela);
    const peso = Math.max(0.5, Math.min(12, desvioPadrao(janela)));
    const precisao = precisaoDaJogada(jogadas[i].perda);
    somaPesada += precisao * peso;
    somaPesos += peso;
    somaInversos += 1 / Math.max(1, precisao);
    quantas += 1;
  }
  if (quantas === 0) {
    return null;
  }
  const mediaPesada = somaPesada / somaPesos;
  const mediaHarmonica = quantas / somaInversos;
  return Math.round(((mediaPesada + mediaHarmonica) / 2) * 10) / 10;
}

function encontrarAbertura(fens, livro) {
  let abertura = { eco: "", nome: "" };
  let ultimaNoLivro = 0;
  let continuaNoLivro = true;
  for (let i = 1; i < fens.length; i++) {
    const entrada = livro[posicaoSemContadores(fens[i])];
    if (entrada === undefined) {
      continuaNoLivro = false;
      continue;
    }
    if (continuaNoLivro) {
      ultimaNoLivro = i;
    }
    if (entrada !== "") {
      const [eco, nome] = entrada.split("|");
      abertura = { eco, nome };
    }
  }
  return { abertura, ultimaNoLivro };
}

// Num sacrifício o ganho só aparece várias jogadas depois, e a profundidade normal dá respostas ao acaso.
// Devolve os índices das posições, antes e depois de cada um, a avaliar outra vez mais a fundo.
export function posicoesComSacrificio(jogadas, avaliacoes) {
  const indices = new Set();
  jogadas.forEach((jogada, i) => {
    const antes = vitoriaDe(jogada.color, avaliacoes[i][0]);
    const depois = vitoriaDe(jogada.color, avaliacoes[i + 1][0]);
    const podeSerBoa = antes - depois < PERDA_IMPRECISAO && depois >= VITORIA_MINIMA_PARA_CONFIRMAR;
    if (!podeSerBoa || eRespostaObvia(jogada)) {
      return;
    }
    if (eSacrificio(jogada, jogadas[i - 1]) || deixaPecaAoAtaque(jogada)) {
      indices.add(i);
      indices.add(i + 1);
    }
  });
  return [...indices].filter((indice) => !avaliacoes[indice][0].acabou);
}

export function construirAnalise(partida, avaliacoes, livro) {
  const { jogadas, fens } = posicoesDaPartida(partida.pgn);
  const relogios = lerRelogios(partida.pgn, jogadas.length);
  const controlo = lerControlo(partida.controlo);
  const { abertura, ultimaNoLivro } = encontrarAbertura(fens, livro);
  const vitorias = avaliacoes.map((linhas) => vitoriaBrancas(linhas[0]));

  const resultado = [];
  for (let i = 0; i < jogadas.length; i++) {
    const jogada = jogadas[i];
    const linhasAntes = avaliacoes[i];
    const linhasDepois = avaliacoes[i + 1];
    const antes = vitoriaDe(jogada.color, linhasAntes[0]);
    const depois = vitoriaDe(jogada.color, linhasDepois[0]);
    const eAMelhor = linhasAntes[0].pv[0] === jogada.lan;
    const perda = eAMelhor ? 0 : Math.max(0, antes - depois);

    const tipo = etiquetaDaJogada({
      jogada, linhasAntes, linhasDepois: avaliacoes[i + 1], perda, antes, depois,
      anterior: i > 0 ? jogadas[i - 1] : null,
      perdaAnterior: i > 0 ? resultado[i - 1].perda : 0,
      estaNoLivro: i + 1 <= ultimaNoLivro,
      numeroOpcoes: new Chess(jogada.before).moves().length,
    });
    const tempo = usoDoTempo(relogios, i, controlo);
    const eErro = TIPOS_DE_ERRO.includes(tipo);

    resultado.push({
      cor: jogada.color,
      san: jogada.san,
      uci: jogada.lan,
      cp: linhasDepois[0].cp,
      mate: linhasDepois[0].mate,
      melhor: linhasAntes[0].pv[0],
      melhor_san: uciParaSan(jogada.before, linhasAntes[0].pv[0]),
      seguimento: linhasAntes[0].pv.slice(0, 6),
      tipo,
      perda: Math.round(perda * 10) / 10,
      vantagem_antes: Math.round(antes),
      fase: faseDoJogo(jogada.before, i),
      motivo: eErro ? motivoDoErro(jogada, linhasAntes, linhasDepois) : null,
      ...tempo,
    });
  }

  return {
    versao: VERSAO_ANALISE,
    profundidade: PROFUNDIDADE,
    abertura,
    precisao: {
      brancas: precisaoDaPartida(vitorias, resultado, "w"),
      pretas: precisaoDaPartida(vitorias, resultado, "b"),
    },
    jogadas: resultado,
  };
}
