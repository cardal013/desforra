// Junta as análises de várias partidas para encontrar o que se repete.
import { TIPOS_DE_ERRO, MOTIVOS } from "./analise.js";
import { t } from "./idioma.js";

export const DIAS_ATE_REPETIR = [1, 3, 7, 16, 35];
const VANTAGEM_MINIMA_PARA_TREINO = 8;
const VANTAGEM_CLARA = 65;
const DESVANTAGEM_CLARA = 35;
const QUEDA_ACEITE = 10;
const PARTE_A_MANTER_EM_DESVANTAGEM = 0.6;
const MS_POR_DIA = 24 * 3600 * 1000;
const DIAS_GUARDADOS = 60;

export const PUZZLES_POR_DIA = 5;
const REPETICOES_POR_SESSAO = 2;
const PUZZLES_DA_MESMA_PARTIDA = 2;
// Só entram na sessão erros caros em posições ainda em jogo: nas outras não há uma resposta clara.
const PERDA_DE_UM_ERRO_CLARO = 15;
const VANTAGEM_DE_UM_ERRO_CLARO = 25;
const MATE_MAIS_LONGO = 3;
const BONUS_DE_ERRO_MEU = 20;
const DESCONTO_POR_DIA = 1.5;
const DESCONTO_MAXIMO = 40;
const SEGUNDOS_ENTRE_PARTIDAS_SEGUIDAS = 3600;
const PARTIDAS_MINIMAS_PARA_UM_HABITO = 20;
const DIFERENCA_DE_UM_HABITO = 10;
const PONTOS = { vitoria: 1, empate: 0.5, derrota: 0 };

// Os erros posicionais ficam de fora: sem material em jogo, a explicação não chega para aprender.
export const TEMAS = {
  pecas: { nome: t`Peças ao ataque`, motivos: ["peca_sem_defesa"] },
  taticas: { nome: t`Táticas do adversário`, motivos: ["tatica_sofrida"] },
  ganhos: { nome: t`Material por ganhar`, motivos: ["ganho_falhado"] },
  mates: { nome: t`Mates`, motivos: ["mate_falhado", "mate_permitido"] },
  peoes: { nome: t`Peões perdidos`, motivos: ["peao_perdido"] },
};

export function letraDaCor(cor) {
  return cor === "brancas" ? "w" : "b";
}

export function minhasJogadas(partida) {
  const minhaLetra = letraDaCor(partida.cor_minha);
  return partida.analise.jogadas.filter((jogada) => jogada.cor === minhaLetra);
}

function contarErros(jogadas) {
  return jogadas.filter((jogada) => TIPOS_DE_ERRO.includes(jogada.tipo)).length;
}

function errosPorCem(jogadas) {
  if (jogadas.length === 0) {
    return null;
  }
  return (100 * contarErros(jogadas)) / jogadas.length;
}

function agruparAberturas(partidas) {
  const grupos = new Map();
  for (const partida of partidas) {
    const nomeCompleto = partida.analise.abertura.nome || t`Sem nome`;
    const familia = nomeCompleto.split(":")[0];
    const chave = `${familia}|${partida.cor_minha}`;
    if (!grupos.has(chave)) {
      grupos.set(chave, { nome: familia, cor: partida.cor_minha, partidas: 0, pontos: 0, somaPrecisao: 0 });
    }
    const grupo = grupos.get(chave);
    grupo.partidas += 1;
    grupo.somaPrecisao += partida.analise.precisao[partida.cor_minha] ?? 0;
    if (partida.resultado === "vitoria") {
      grupo.pontos += 1;
    }
    if (partida.resultado === "empate") {
      grupo.pontos += 0.5;
    }
  }
  const lista = [...grupos.values()].map((grupo) => ({
    ...grupo,
    percentagem: (100 * grupo.pontos) / grupo.partidas,
    precisao: grupo.somaPrecisao / grupo.partidas,
  }));
  lista.sort((a, b) => b.partidas - a.partidas);
  return lista;
}

export function calcularPadroes(todas) {
  const partidas = todas.filter((partida) => partida.analise !== null && partida.analise.jogadas.length > 1);
  if (partidas.length === 0) {
    return null;
  }
  const jogadas = partidas.flatMap(minhasJogadas);
  const erros = jogadas.filter((jogada) => TIPOS_DE_ERRO.includes(jogada.tipo));

  const motivos = Object.keys(MOTIVOS).map((motivo) => ({
    chave: motivo,
    quantos: erros.filter((erro) => erro.motivo === motivo).length,
  }));
  motivos.sort((a, b) => b.quantos - a.quantos);

  const fases = ["abertura", "meio", "final"].map((fase) => {
    const daFase = jogadas.filter((jogada) => jogada.fase === fase);
    return { chave: fase, jogadas: daFase.length, erros: contarErros(daFase), taxa: errosPorCem(daFase) };
  });

  // As jogadas de teoria fazem-se depressa e quase nunca são erro, por isso ficam fora desta conta.
  const ritmos = ["normal", "apressada", "apuro"].map((ritmo) => {
    const doRitmo = jogadas.filter((jogada) => jogada.ritmo === ritmo && jogada.tipo !== "livro");
    return { chave: ritmo, jogadas: doRitmo.length, erros: contarErros(doRitmo), taxa: errosPorCem(doRitmo) };
  });

  const precisoes = partidas.map((partida) => partida.analise.precisao[partida.cor_minha] ?? 0);
  return {
    numeroPartidas: partidas.length,
    precisaoMedia: precisoes.reduce((soma, valor) => soma + valor, 0) / precisoes.length,
    percentagemVitorias: (100 * partidas.filter((partida) => partida.resultado === "vitoria").length) / partidas.length,
    gravesPorPartida: jogadas.filter((jogada) => jogada.tipo === "grave").length / partidas.length,
    numeroErros: erros.length,
    motivos, fases, ritmos,
    aberturas: agruparAberturas(partidas),
  };
}

// Cada erro que ainda dava para salvar, meu ou do adversário, vira um problema para jogar do lado de quem errou.
export function listarProblemas(partidas) {
  const problemas = [];
  for (const partida of partidas) {
    if (partida.analise === null) {
      continue;
    }
    partida.analise.jogadas.forEach((jogada, indice) => {
      if (TIPOS_DE_ERRO.includes(jogada.tipo) && jogada.vantagem_antes >= VANTAGEM_MINIMA_PARA_TREINO) {
        problemas.push({ partida, indice, jogada, progresso: partida.treino[indice] ?? null });
      }
    });
  }
  return problemas;
}

// O mínimo é a probabilidade de vitória com que se tem de ficar no fim.
export function objetivoDoProblema(vantagemAntes) {
  const minimo = Math.max(vantagemAntes - QUEDA_ACEITE, vantagemAntes * PARTE_A_MANTER_EM_DESVANTAGEM);
  if (vantagemAntes >= VANTAGEM_CLARA) {
    return { minimo, texto: t`Estás melhor: não deixes fugir a vantagem.` };
  }
  if (vantagemAntes >= DESVANTAGEM_CLARA) {
    return { minimo, texto: t`Está equilibrado: não fiques pior.` };
  }
  return { minimo, texto: t`Estás pior: aguenta sem perder mais.` };
}

// Conta por dias, e não por horas: o que se falhou à noite já aparece na manhã seguinte.
export function problemaEstaPorFazer(problema, agora) {
  return problema.progresso === null || diaDe(problema.progresso.proxima_em) <= diaDe(agora);
}

export function progressoSeguinte(progresso, acertou, agora) {
  const nivelAtual = progresso === null ? 0 : progresso.nivel;
  const nivel = acertou ? Math.min(nivelAtual + 1, DIAS_ATE_REPETIR.length) : 0;
  const dias = DIAS_ATE_REPETIR[Math.max(0, nivel - 1)];
  const diasDeTreino = [...new Set([...diasDoProgresso(progresso), diaDe(agora)])].slice(-DIAS_GUARDADOS);
  return { nivel, visto_em: agora, proxima_em: agora + dias * MS_POR_DIA, dias: diasDeTreino };
}

export function diaDe(ms) {
  const data = new Date(ms);
  const doisDigitos = (valor) => String(valor).padStart(2, "0");
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}

// O progresso mais antigo só guardava a última vez.
function diasDoProgresso(progresso) {
  return progresso === null ? [] : progresso.dias ?? [diaDe(progresso.visto_em)];
}

export function feitosNoDia(problemas, agora) {
  const hoje = diaDe(agora);
  return problemas.filter((problema) => diasDoProgresso(problema.progresso).includes(hoje)).length;
}

// Dias seguidos com pelo menos um puzzle. O dia de hoje só conta depois de feito, mas não quebra a série.
export function diasSeguidos(problemas, agora) {
  const treinados = new Set(problemas.flatMap((problema) => diasDoProgresso(problema.progresso)));
  const dia = new Date(agora);
  if (!treinados.has(diaDe(dia))) {
    dia.setDate(dia.getDate() - 1);
  }
  let seguidos = 0;
  while (treinados.has(diaDe(dia))) {
    seguidos += 1;
    dia.setDate(dia.getDate() - 1);
  }
  return seguidos;
}

export function eErroMeu({ partida, jogada }) {
  return jogada.cor === letraDaCor(partida.cor_minha);
}

function eMateDemasiadoLongo({ partida, jogada, indice }) {
  return jogada.motivo === "mate_falhado" && Math.abs(partida.analise.jogadas[indice - 1].mate) > MATE_MAIS_LONGO;
}

export function problemasClaros(problemas, tema = null) {
  const temas = tema === null ? Object.values(TEMAS) : [TEMAS[tema]];
  const motivos = temas.flatMap((um) => um.motivos);
  return problemas.filter((problema) => {
    const { motivo, perda, vantagem_antes: vantagemAntes } = problema.jogada;
    const saiuCaro = perda >= PERDA_DE_UM_ERRO_CLARO && vantagemAntes >= VANTAGEM_DE_UM_ERRO_CLARO;
    return motivos.includes(motivo) && saiuCaro && !eMateDemasiadoLongo(problema);
  });
}

// Primeiro algumas repetições; depois os erros mais caros, com vantagem para os meus e os mais recentes.
export function escolherSessao(problemas, agora, { tema = null, quantos = PUZZLES_POR_DIA } = {}) {
  const importancia = ({ partida, jogada }) => {
    const dias = (agora - partida.data * 1000) / MS_POR_DIA;
    return jogada.perda + (eErroMeu({ partida, jogada }) ? BONUS_DE_ERRO_MEU : 0) - Math.min(DESCONTO_MAXIMO, dias * DESCONTO_POR_DIA);
  };
  const disponiveis = problemasClaros(problemas, tema)
    .filter((problema) => problemaEstaPorFazer(problema, agora))
    .sort((a, b) => importancia(b) - importancia(a));
  const repeticoes = disponiveis.filter((problema) => problema.progresso !== null);
  const novos = disponiveis.filter((problema) => problema.progresso === null);

  const escolhidos = repeticoes.slice(0, REPETICOES_POR_SESSAO);
  const vezes = new Map();
  for (const problema of novos) {
    const daPartida = vezes.get(problema.partida.id) ?? 0;
    if (escolhidos.length < quantos && daPartida < PUZZLES_DA_MESMA_PARTIDA) {
      escolhidos.push(problema);
      vezes.set(problema.partida.id, daPartida + 1);
    }
  }
  const restantes = disponiveis.filter((problema) => !escolhidos.includes(problema));
  return [...escolhidos, ...restantes].slice(0, quantos);
}

function percentagemDePontos(partidas) {
  const pontos = partidas.reduce((soma, partida) => soma + PONTOS[partida.resultado], 0);
  return Math.round((100 * pontos) / partidas.length);
}

// Diz se jogas pior logo a seguir a uma vitória ou a uma derrota. Com poucas partidas ou pouca diferença não diz nada.
export function habitoEntrePartidas(todas) {
  const partidas = todas.filter((partida) => partida.resultado in PONTOS).sort((a, b) => a.data - b.data);
  const seguintes = { vitoria: [], empate: [], derrota: [] };
  for (let i = 1; i < partidas.length; i++) {
    const anterior = partidas[i - 1];
    if (partidas[i].data - anterior.data < SEGUNDOS_ENTRE_PARTIDAS_SEGUIDAS) {
      seguintes[anterior.resultado].push(partidas[i]);
    }
  }
  const { vitoria, derrota } = seguintes;
  if (Math.min(vitoria.length, derrota.length) < PARTIDAS_MINIMAS_PARA_UM_HABITO) {
    return null;
  }
  const depoisDeGanhar = percentagemDePontos(vitoria);
  const depoisDePerder = percentagemDePontos(derrota);
  if (Math.abs(depoisDeGanhar - depoisDePerder) < DIFERENCA_DE_UM_HABITO) {
    return null;
  }
  return depoisDeGanhar < depoisDePerder ? { depoisDe: "vitoria", pontos: depoisDeGanhar } : { depoisDe: "derrota", pontos: depoisDePerder };
}
