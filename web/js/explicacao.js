// Explica por palavras o que uma jogada faz, qual é o problema dela e porque é que a melhor era melhor.
import { Chess } from "../lib/chess.js";
import { VALOR_PECA, ganhoDaTroca, jogarUci } from "./tatica.js";
import { outraCor, posicaoComVezDoAdversario } from "./analise.js";
import { criar, sanComFiguras } from "./dom.js";
import { t } from "./idioma.js";

const NOME_PECA = { p: t`o peão`, n: t`o cavalo`, b: t`o bispo`, r: t`a torre`, q: t`a dama`, k: t`o rei` };
const NOME_SEM_ARTIGO = { p: t`peão`, n: t`cavalo`, b: t`bispo`, r: t`torre`, q: t`dama`, k: t`rei` };
const A_PECA = { p: t`ao peão`, n: t`ao cavalo`, b: t`ao bispo`, r: t`à torre`, q: t`à dama`, k: t`ao rei` };
const PECA_PROMOVIDA = { n: t`um cavalo`, b: t`um bispo`, r: t`uma torre`, q: t`uma dama` };
const PECAS_FEMININAS = ["r", "q"];
const CASAS_DO_CENTRO = ["d4", "e4", "d5", "e5"];
const DIRECOES = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
};
DIRECOES.q = [...DIRECOES.b, ...DIRECOES.r];
const MAXIMO_DE_EFEITOS = 2;
const MATERIAL_DE_UMA_PECA = 2;
const PERDA_SEM_IMPORTANCIA = 2;
const PERDA_QUE_E_PROBLEMA = 5;
const NOME_DA_TROCA = { p: t`os peões`, n: t`os cavalos`, b: t`os bispos`, r: t`as torres`, q: t`as damas` };

const FALAS_MINHAS = {
  leva: t`Levas`, responde: t`Ele responde`, perde: t`perdes`, recuperava: t`recuperavas`, ganhava: t`ganhavas`,
  paraQuemResponde: t`ele`, deQuemJogou: t`tuas`,
};
const FALAS_DO_ADVERSARIO = {
  leva: t`Ele leva`, responde: t`Respondes`, perde: t`ele perde`, recuperava: t`ele recuperava`, ganhava: t`ele ganhava`,
  paraQuemResponde: t`ti`, deQuemJogou: t`dele`,
};
const FALAS_DE_OUTROS = {
  leva: t`Leva`, responde: t`A resposta é`, perde: t`perde`, recuperava: t`recuperava`, ganhava: t`ganhava`,
  paraQuemResponde: t`o adversário`, deQuemJogou: t`de quem jogou`,
};

function pecaEm(tipo, casa) {
  return t`${NOME_PECA[tipo]} de ${casa}`;
}

function juntar(partes) {
  return partes.length < 2 ? partes.join("") : t`${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
}

function pontos(valor) {
  return valor === 1 ? t`1 ponto` : t`${valor} pontos`;
}

function pecasDe(jogo, cor) {
  return jogo.board().flat().filter((peca) => peca !== null && peca.color === cor);
}

// As peças da cor que o adversário ganhava se fosse ele a jogar, sem contar peões.
function pecasEmPerigo(fen, cor) {
  const jogo = new Chess(fen);
  const fenDoAdversario = jogo.turn() === cor ? posicaoComVezDoAdversario(fen) : fen;
  return pecasDe(jogo, cor)
    .filter((peca) => !["p", "k"].includes(peca.type) && ganhoDaTroca(fenDoAdversario, peca.square) >= MATERIAL_DE_UMA_PECA)
    .map((peca) => peca.square);
}

function alvosDaPeca(jogada) {
  const jogo = new Chess(jogada.after);
  const valor = VALOR_PECA[jogo.get(jogada.to).type];
  return pecasDe(jogo, outraCor(jogada.color)).filter((alvo) => {
    if (alvo.type === "k" || !jogo.attackers(alvo.square, jogada.color).includes(jogada.to)) {
      return false;
    }
    const semDefesa = jogo.attackers(alvo.square, alvo.color).length === 0;
    return VALOR_PECA[alvo.type] > valor || semDefesa;
  });
}

// Ao sair da frente, a jogada pode pôr outra peça a atacar: devolve essa peça e o alvo.
function ataqueADescoberto(jogada) {
  const antes = new Chess(jogada.before);
  const depois = new Chess(jogada.after);
  const alvos = pecasDe(depois, outraCor(jogada.color)).sort((a, b) => VALOR_PECA[b.type] - VALOR_PECA[a.type]);
  for (const alvo of alvos) {
    const semDefesa = depois.attackers(alvo.square, alvo.color).length === 0;
    const jaAtacavam = antes.attackers(alvo.square, jogada.color);
    for (const casa of depois.attackers(alvo.square, jogada.color)) {
      const atacante = depois.get(casa);
      const eNovo = casa !== jogada.to && !jaAtacavam.includes(casa) && ["b", "r", "q"].includes(atacante.type);
      if (eNovo && (semDefesa || VALOR_PECA[alvo.type] > VALOR_PECA[atacante.type])) {
        return { atacante: { ...atacante, square: casa }, alvo };
      }
    }
  }
  return null;
}

// A peça que não pode sair porque atrás dela, na mesma linha, está outra que vale mais.
function pecaCravada(jogada) {
  const jogo = new Chess(jogada.after);
  for (const [coluna, linha] of DIRECOES[jogo.get(jogada.to).type] ?? []) {
    const encontradas = [];
    let x = jogada.to.charCodeAt(0) + coluna;
    let y = Number(jogada.to[1]) + linha;
    while (x >= 97 && x <= 104 && y >= 1 && y <= 8 && encontradas.length < 2) {
      const peca = jogo.get(String.fromCharCode(x) + y);
      if (peca) {
        encontradas.push({ ...peca, square: String.fromCharCode(x) + y });
      }
      x += coluna;
      y += linha;
    }
    const [frente, atras] = encontradas;
    const saoDoAdversario = atras && frente.color !== jogada.color && atras.color !== jogada.color;
    const valorDeQuemCrava = VALOR_PECA[jogo.get(jogada.to).type];
    const valeAPena = saoDoAdversario && frente.type !== "p" && VALOR_PECA[atras.type] > VALOR_PECA[frente.type]
      && VALOR_PECA[atras.type] > valorDeQuemCrava;
    if (valeAPena) {
      return { frente, atras };
    }
  }
  return null;
}

function eDesenvolvimento(jogada) {
  const linhaInicial = jogada.color === "w" ? "1" : "8";
  const colunas = { n: "bg", b: "cf" }[jogada.piece] ?? "";
  return jogada.from[1] === linhaInicial && colunas.includes(jogada.from[0]);
}

function ameacaMate(jogada) {
  const estaEmXeque = new Chess(jogada.after).isCheck();
  return !estaEmXeque && new Chess(posicaoComVezDoAdversario(jogada.after)).moves().some((san) => san.endsWith("#"));
}

// Para as jogadas calmas, que não comem nem ameaçam nada.
function efeitoDiscreto(jogada) {
  const jogo = new Chess(jogada.after);
  const adversario = outraCor(jogada.color);
  const chegaA = (peca) => jogo.attackers(peca.square, jogada.color).includes(jogada.to);
  const defendida = pecasDe(jogo, jogada.color)
    .find((peca) => peca.type !== "k" && chegaA(peca) && jogo.attackers(peca.square, adversario).length > 0);
  if (defendida !== undefined) {
    return [t`defende ${pecaEm(defendida.type, defendida.square)}`];
  }
  const pressionada = pecasDe(jogo, adversario).find((peca) => peca.type !== "k" && chegaA(peca));
  if (pressionada !== undefined) {
    return [t`faz pressão sobre ${pecaEm(pressionada.type, pressionada.square)}`];
  }
  if (jogada.piece === "p") {
    const linha = Number(jogada.to[1]) + (jogada.color === "w" ? 1 : -1);
    const casas = [-1, 1].map((lado) => String.fromCharCode(jogada.to.charCodeAt(0) + lado))
      .filter((coluna) => coluna >= "a" && coluna <= "h").map((coluna) => coluna + linha);
    return [casas.length > 1
      ? t`tira as casas ${juntar(casas)} às peças do adversário`
      : t`tira a casa ${casas[0]} às peças do adversário`];
  }
  return [];
}

// O que a jogada faz, do mais importante para o menos. Cada parte continua a frase "Esta jogada…".
export function efeitosDaJogada(jogada) {
  if (jogada.san.endsWith("#")) {
    return [t`dá xeque-mate`];
  }
  const partes = [];
  if (jogada.captured) {
    const casaComida = jogada.flags.includes("e") ? jogada.to[0] + jogada.from[1] : jogada.to;
    const eTroca = jogada.captured === jogada.piece && ganhoDaTroca(jogada.after, jogada.to) > 0;
    partes.push(eTroca ? t`troca ${NOME_DA_TROCA[jogada.piece]}` : t`come ${pecaEm(jogada.captured, casaComida)}`);
  }
  if (jogada.promotion) {
    partes.push(t`faz ${PECA_PROMOVIDA[jogada.promotion]}`);
  }
  if (jogada.san.endsWith("+")) {
    partes.push(t`dá xeque`);
  }

  const jogo = new Chess(jogada.after);
  if (ameacaMate(jogada)) {
    partes.push(t`ameaça dar mate`);
  }
  const descoberto = jogada.san.startsWith("O-O") ? null : ataqueADescoberto(jogada);
  if (descoberto !== null) {
    const { atacante, alvo } = descoberto;
    partes.push(t`abre caminho ${t`${A_PECA[atacante.type]} de ${atacante.square}`}, que passa a atacar ${pecaEm(alvo.type, alvo.square)}`);
  }
  const podeSerComida = ganhoDaTroca(jogada.after, jogada.to) > 0;
  if (!podeSerComida) {
    const cravada = pecaCravada(jogada);
    const alvos = alvosDaPeca(jogada);
    if (cravada !== null) {
      partes.push(t`crava ${pecaEm(cravada.frente.type, cravada.frente.square)} ${A_PECA[cravada.atras.type]}`);
    } else if (alvos.length > 0) {
      const nomes = alvos.sort((a, b) => VALOR_PECA[b.type] - VALOR_PECA[a.type]).slice(0, 2).map((alvo) => pecaEm(alvo.type, alvo.square));
      partes.push(nomes.length > 1 ? t`ataca ao mesmo tempo ${juntar(nomes)}` : t`ataca ${nomes[0]}`);
    }
  }

  const emPerigoAntes = pecasEmPerigo(jogada.before, jogada.color);
  const emPerigoDepois = pecasEmPerigo(jogada.after, jogada.color);
  if (emPerigoAntes.includes(jogada.from) && !emPerigoDepois.includes(jogada.to) && !jogada.captured) {
    partes.push(t`tira ${NOME_PECA[jogada.piece]} do ataque`);
  }
  const salva = emPerigoAntes.find((casa) => casa !== jogada.from && !emPerigoDepois.includes(casa));
  const continuaNaMesmaCasa = salva !== undefined && jogo.get(salva)?.color === jogada.color;
  if (continuaNaMesmaCasa && !jogada.captured) {
    partes.push(t`protege ${pecaEm(jogo.get(salva).type, salva)}`);
  }

  if (jogada.san.startsWith("O-O")) {
    partes.push(t`põe o rei em segurança e traz a torre para o jogo`);
  } else if (eDesenvolvimento(jogada)) {
    partes.push(t`desenvolve ${NOME_PECA[jogada.piece]}`);
  } else if (jogada.piece === "p" && !jogada.captured && CASAS_DO_CENTRO.includes(jogada.to)) {
    partes.push(t`ocupa o centro`);
  } else if (jogada.piece === "q" && CASAS_DO_CENTRO.includes(jogada.to)) {
    partes.push(t`deixa a dama no centro`);
  }
  if (partes.length === 0) {
    partes.push(...efeitoDiscreto(jogada));
  }
  return partes.slice(0, MAXIMO_DE_EFEITOS);
}

// Material de quem joga ao fim da sequência. Não para a meio de uma troca.
function saldoDaSequencia(fen, ucis) {
  const jogo = new Chess(fen);
  let saldo = 0;
  let sinal = 1;
  let ultima = null;
  for (const uci of ucis) {
    ultima = jogarUci(jogo, uci);
    saldo += sinal * ((ultima.captured ? VALOR_PECA[ultima.captured] : 0) + (ultima.promotion ? VALOR_PECA[ultima.promotion] - 1 : 0));
    sinal = -sinal;
  }
  return ultima?.captured ? saldo + sinal * ganhoDaTroca(ultima.after, ultima.to) : saldo;
}

function lerSequencia(fen, ucis) {
  const jogo = new Chess(fen);
  return ucis.map((uci) => jogarUci(jogo, uci));
}

function fraseComEfeitos(jogada, efeitos) {
  const san = sanComFiguras(jogada.san);
  return efeitos.length === 0 ? san : t`${san}, que ${juntar(efeitos)}`;
}

// Diz que peça mexer, de onde e para onde: "cavalo de c6 para d4 (♞xd4)".
function fraseDaMelhor(jogada) {
  const san = sanComFiguras(jogada.san);
  let movimento = t`${NOME_SEM_ARTIGO[jogada.piece]} de ${jogada.from} para ${jogada.to} (${san})`;
  if (jogada.san.startsWith("O-O")) {
    movimento = t`roque, com o rei de ${jogada.from} para ${jogada.to} (${san})`;
  }
  const efeitos = efeitosDaJogada(jogada);
  return efeitos.length === 0 ? movimento : t`${movimento}. Assim ${juntar(efeitos)}`;
}

function problemaDaJogada({ jogada, resposta, mateDepois, falas }) {
  if (mateDepois < 0) {
    const quantas = Math.abs(mateDepois);
    const prazo = quantas === 1 ? t`já na jogada seguinte` : t`em ${quantas} jogadas`;
    const comeco = resposta === null ? "" : t`, a começar por ${sanComFiguras(resposta.san)}`;
    return t`${falas.leva} mate ${prazo}${comeco}.`;
  }
  if (resposta === null) {
    return null;
  }
  const inicio = `${falas.responde} ${fraseComEfeitos(resposta, efeitosDaJogada(resposta))}.`;
  const ganha = resposta.captured && resposta.captured !== "p" && ganhoDaTroca(jogada.after, resposta.to) >= MATERIAL_DE_UMA_PECA;
  if (!ganha || resposta.to === jogada.to) {
    return inicio;
  }
  const jaEstavaEmPerigo = pecasEmPerigo(jogada.before, jogada.color).includes(resposta.to);
  const nome = NOME_PECA[resposta.captured];
  const peca = nome[0].toUpperCase() + nome.slice(1);
  let causa = jaEstavaEmPerigo ? t`${peca} já estava atacado e ficou por salvar.` : t`${peca} ficou desprotegido com esta jogada.`;
  if (PECAS_FEMININAS.includes(resposta.captured)) {
    causa = jaEstavaEmPerigo ? t`${peca} já estava atacada e ficou por salvar.` : t`${peca} ficou desprotegida com esta jogada.`;
  }
  return `${inicio} ${causa}`;
}

function fraseDoMaterial({ saldo, saldoMelhor, jaPerdido, falas }) {
  const diferenca = saldoMelhor - saldo;
  if (diferenca < 1) {
    return null;
  }
  const perdidoAgora = -(saldo - Math.min(0, saldoMelhor));
  if (saldo < 0 && perdidoAgora > 0) {
    return t`Contas: ${falas.perde} ${pontos(perdidoAgora)} de material em poucas jogadas.`;
  }
  const verbo = jaPerdido > 0 ? falas.recuperava : falas.ganhava;
  return t`Contas: com a melhor ${verbo} mais ${pontos(diferenca)} de material em poucas jogadas.`;
}

export function mostrarExplicacao(linhas) {
  return linhas.map(({ titulo, texto }) => (titulo === "" ? texto : [criar("b", {}, `${titulo}: `), texto]));
}

/*
  fenAntes: posição antes da jogada; uci: a jogada; anterior: a peça que o adversário comeu na jogada antes, ou null.
  sequenciaMelhor começa na melhor jogada; sequenciaResposta começa na resposta do adversário.
  eMinha: fui eu que joguei; deOutros: a partida é de outras pessoas e ninguém é tratado por tu.
  vitoriaAntes e vitoriaDepois são as hipóteses de quem jogou; os mates são positivos se for ele a dar.
*/
export function explicarJogada({
  fenAntes, uci, anterior = null, sequenciaMelhor, sequenciaResposta,
  vitoriaAntes, vitoriaDepois, mateAntes = 0, mateDepois = 0, eMinha, deOutros = false,
}) {
  let falas = eMinha ? FALAS_MINHAS : FALAS_DO_ADVERSARIO;
  if (deOutros) {
    falas = FALAS_DE_OUTROS;
  }
  const [jogada, ...respostas] = lerSequencia(fenAntes, [uci, ...sequenciaResposta]);
  const efeitos = efeitosDaJogada(jogada);
  const linhas = [];
  if (efeitos.length > 0) {
    linhas.push({ titulo: t`O que faz`, texto: `${juntar(efeitos)}.` });
  }
  const eAMelhor = sequenciaMelhor[0] === uci;
  const perda = Math.max(0, vitoriaAntes - vitoriaDepois);
  const resposta = respostas[0] ?? null;
  if (eAMelhor || perda < PERDA_SEM_IMPORTANCIA) {
    if (resposta !== null) {
      linhas.push({ titulo: t`A seguir`, texto: t`o melhor para ${falas.paraQuemResponde} é ${fraseComEfeitos(resposta, efeitosDaJogada(resposta))}.` });
    }
    return linhas;
  }

  const problema = problemaDaJogada({ jogada, resposta, mateDepois, falas });
  if (problema !== null) {
    linhas.push({ titulo: perda >= PERDA_QUE_E_PROBLEMA ? t`Problema` : t`A seguir`, texto: problema });
  }
  const [melhor] = lerSequencia(fenAntes, sequenciaMelhor);
  const daMate = mateAntes > 0 ? t` Dava mate em ${mateAntes}.` : "";
  linhas.push({ titulo: t`Melhor`, texto: `${fraseDaMelhor(melhor)}.${daMate}` });

  if (perda >= PERDA_QUE_E_PROBLEMA && mateAntes === 0 && mateDepois === 0) {
    const contas = fraseDoMaterial({
      saldo: saldoDaSequencia(fenAntes, [uci, ...sequenciaResposta.slice(0, 5)]),
      saldoMelhor: saldoDaSequencia(fenAntes, sequenciaMelhor.slice(0, 6)),
      jaPerdido: anterior === null ? 0 : VALOR_PECA[anterior], falas,
    });
    if (contas !== null) {
      linhas.push({ titulo: "", texto: contas, eConta: true });
    }
  }
  linhas.push({
    titulo: "", texto: t`Hipóteses de vitória ${falas.deQuemJogou}: ${Math.round(vitoriaAntes)}% → ${Math.round(vitoriaDepois)}%.`,
  });
  return linhas;
}
