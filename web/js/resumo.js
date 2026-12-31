// Contas do resumo do dia: resultados, jogos ganhos que fugiram e o que treinar.
import { TIPOS_DE_ERRO, lerControlo, vitoriaDe } from "./analise.js";
import { TEMAS, diaDe, letraDaCor } from "./estatisticas.js";

// O que se joga depois da meia-noite ainda é da mesma noite.
const HORA_A_QUE_MUDA_O_DIA = 5;
const VANTAGEM_DE_JOGO_GANHO = 85;
const VANTAGEM_ANTES_DE_FUGIR = 75;
const VANTAGEM_NO_FIM_DO_TEMPO = 60;
// Entre erros quase iguais, conta o primeiro: foi aí que o jogo fugiu.
const PARTE_DA_MAIOR_PERDA = 0.95;
const SEGUNDOS_A_PRESSA = 5;
const PARTE_DO_TEMPO_DE_SOBRA = 0.2;

export function diaDaPartida(partida) {
  const data = new Date(partida.data * 1000);
  data.setHours(data.getHours() - HORA_A_QUE_MUDA_O_DIA);
  return diaDe(data);
}

export function diaDeHoje(agora) {
  return diaDaPartida({ data: agora / 1000 });
}

// Enquanto o chess.com não diz se a partida conta, vale o rating: se não mexeu, foi a brincar.
export function partidasComRating(partidas, variacoes) {
  return partidas.filter((partida) => partida.conta_para_rating ?? (partida.origem !== "pgn" && variacoes.get(partida.id) !== 0));
}

// Quanto mexeu o rating nestas partidas, ao todo e em média. As médias são null se não houver partidas dessas.
export function contasDoRating(partidas, variacoes) {
  const comVariacao = partidas.filter((partida) => variacoes.has(partida.id));
  const soma = (quais) => quais.reduce((total, partida) => total + variacoes.get(partida.id), 0);
  const media = (quais) => (quais.length === 0 ? null : soma(quais) / quais.length);
  const com = (resultado) => comVariacao.filter((partida) => partida.resultado === resultado);
  return { total: soma(comVariacao), porPartida: media(comVariacao), porVitoria: media(com("vitoria")), porDerrota: media(com("derrota")) };
}

// Do mais recente para o mais antigo.
export function diasComPartidas(partidas) {
  return [...new Set(partidas.map(diaDaPartida))].sort().reverse();
}

function estaAnalisada(partida) {
  return partida.analise !== null && partida.analise.jogadas.length > 1;
}

function minhasComIndice(partida) {
  const minha = letraDaCor(partida.cor_minha);
  return partida.analise.jogadas.map((jogada, indice) => ({ jogada, indice })).filter(({ jogada }) => jogada.cor === minha);
}

// Um jogo que esteve ganho e não acabou em vitória, com a jogada onde se perdeu.
export function jogoQueFugiu(partida) {
  if (partida.resultado !== "derrota" && partida.resultado !== "empate") {
    return null;
  }
  const minha = letraDaCor(partida.cor_minha);
  const vantagens = partida.analise.jogadas.map((jogada) => vitoriaDe(minha, jogada));
  const maxima = Math.round(Math.max(...vantagens));
  if (maxima < VANTAGEM_DE_JOGO_GANHO) {
    return null;
  }
  const caiuNoTempo = partida.motivo === "tempo" && partida.resultado === "derrota";
  if (caiuNoTempo && vantagens.at(-1) >= VANTAGEM_NO_FIM_DO_TEMPO) {
    return { partida, maxima, noTempo: true, jogada: null, indice: partida.analise.jogadas.length - 1 };
  }
  const candidatas = minhasComIndice(partida).filter(({ jogada }) => jogada.vantagem_antes >= VANTAGEM_ANTES_DE_FUGIR);
  if (candidatas.length === 0) {
    return null;
  }
  const maiorPerda = Math.max(...candidatas.map(({ jogada }) => jogada.perda));
  const primeira = candidatas.find(({ jogada }) => jogada.perda >= maiorPerda * PARTE_DA_MAIOR_PERDA);
  return { partida, maxima, noTempo: false, ...primeira };
}

// Erros feitos em poucos segundos quando ainda havia muito tempo no relógio.
export function errosAPressa(partida) {
  const controlo = lerControlo(partida.controlo);
  if (controlo === null) {
    return [];
  }
  return minhasComIndice(partida).filter(({ jogada }) => TIPOS_DE_ERRO.includes(jogada.tipo)
    && jogada.gasto !== null && jogada.gasto <= SEGUNDOS_A_PRESSA
    && jogada.relogio >= controlo.inicial * PARTE_DO_TEMPO_DE_SOBRA);
}

function temaMaisRepetido(partidas) {
  const erros = partidas.flatMap(minhasComIndice).filter(({ jogada }) => TIPOS_DE_ERRO.includes(jogada.tipo));
  const contagens = Object.entries(TEMAS).map(([chave, { motivos }]) => ({
    chave, quantos: erros.filter(({ jogada }) => motivos.includes(jogada.motivo)).length,
  }));
  const maior = contagens.reduce((atual, outra) => (outra.quantos > atual.quantos ? outra : atual));
  return maior.quantos === 0 ? null : maior;
}

// Só uma coisa de cada vez: a que custou mais partidas. Em caso de empate, a primeira da lista.
function escolherTreino({ fugiram, derrotasNoTempo, partidasAPressa, tema }) {
  const causas = [
    { chave: "fechar", quantos: fugiram.length },
    { chave: "relogio", quantos: derrotasNoTempo },
    { chave: "calma", quantos: partidasAPressa },
  ];
  const maior = causas.reduce((atual, outra) => (outra.quantos > atual.quantos ? outra : atual));
  if (maior.quantos > 0) {
    return maior;
  }
  return tema === null ? null : { chave: "tema", tema: tema.chave, quantos: tema.quantos };
}

export function resumirDia(todas, dia) {
  const partidas = todas.filter((partida) => diaDaPartida(partida) === dia).sort((a, b) => b.data - a.data);
  const analisadas = partidas.filter(estaAnalisada);
  const quantas = (resultado) => partidas.filter((partida) => partida.resultado === resultado).length;
  const fugiram = analisadas.map(jogoQueFugiu).filter((jogo) => jogo !== null);
  const naoGanhas = analisadas.filter((partida) => partida.resultado !== "vitoria");
  const derrotasNoTempo = partidas.filter((partida) => partida.resultado === "derrota" && partida.motivo === "tempo").length;
  const brilhantes = analisadas.flatMap((partida) => minhasComIndice(partida)
    .filter(({ jogada }) => jogada.tipo === "brilhante").map((momento) => ({ partida, ...momento })));
  const precisoes = analisadas.map((partida) => partida.analise.precisao[partida.cor_minha]).filter((valor) => valor !== null);

  return {
    partidas, fugiram, derrotasNoTempo, brilhantes,
    porAnalisar: partidas.length - analisadas.length,
    vitorias: quantas("vitoria"), derrotas: quantas("derrota"), empates: quantas("empate"),
    precisao: precisoes.length === 0 ? null : precisoes.reduce((soma, valor) => soma + valor, 0) / precisoes.length,
    errosAPressa: analisadas.flatMap(errosAPressa).length,
    treino: escolherTreino({
      fugiram, derrotasNoTempo, tema: temaMaisRepetido(analisadas),
      partidasAPressa: naoGanhas.filter((partida) => errosAPressa(partida).length > 0).length,
    }),
  };
}
