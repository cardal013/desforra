// Encontra um tabuleiro numa imagem e diz que peça está em cada casa, comparando silhuetas.
// Uma imagem é { data, width, height }, com quatro valores por ponto, como no canvas.
const LADO_DA_CASA = 64;
const LADO_DO_MOLDE = 28;
const CASA_MINIMA = 14;
const MAXIMO_DE_CANDIDATOS = 60;
const CONTRASTE_MAXIMO = 40;
const CASAS_CERTAS_MINIMAS = 0.75;
const CONTRASTE_ENTRE_CASAS = 14;
const DIFERENCA_DO_FUNDO = 24;
const AREA_MINIMA_DE_PECA = 0.06;
const ALTURA_MINIMA_DE_PECA = 0.38;
const LUZ_DE_PECA_BRANCA = 140;
// Nas imagens pequenas o contorno preto é quase metade de uma peça branca, por isso não chega a mediana.
const PARTE_ESCURA_DA_PECA = 0.68;
const PESO_DA_ALTURA = 0.6;

const luz = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const distancia = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function valorNaParte(valores, parte) {
  const ordenados = [...valores].sort((a, b) => a - b);
  return ordenados[Math.floor(ordenados.length * parte)];
}

const mediana = (valores) => valorNaParte(valores, 0.5);

function corMediana(cores) {
  return [0, 1, 2].map((canal) => mediana(cores.map((cor) => cor[canal])));
}

function luzesDe({ data, width, height }) {
  const luzes = new Float32Array(width * height);
  for (let i = 0; i < luzes.length; i++) {
    luzes[i] = luz(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  }
  return luzes;
}

// Quanto muda a luz em cada coluna e em cada linha: as margens das casas dão picos a espaços iguais.
function perfisDeContraste(luzes, largura, altura) {
  const colunas = new Float32Array(largura);
  const linhas = new Float32Array(altura);
  for (let y = 1; y < altura - 1; y++) {
    for (let x = 1; x < largura - 1; x++) {
      const i = y * largura + x;
      colunas[x] += Math.min(CONTRASTE_MAXIMO, Math.abs(luzes[i + 1] - luzes[i - 1]));
      linhas[y] += Math.min(CONTRASTE_MAXIMO, Math.abs(luzes[i + largura] - luzes[i - largura]));
    }
  }
  return { colunas, linhas };
}

// Os inícios e tamanhos de casa cujas sete linhas de dentro caem em picos do perfil.
function procurarEspacos(perfil, casaMaxima) {
  const suave = perfil.map((valor, i) => Math.max(valor, perfil[i - 1] ?? 0, perfil[i + 1] ?? 0));
  const candidatos = [];
  for (let casa = CASA_MINIMA; casa <= casaMaxima; casa += 0.5) {
    const ultimo = perfil.length - casa * 8;
    for (let inicio = -1; inicio <= ultimo + 1; inicio++) {
      let picos = 0;
      let menor = Infinity;
      let meios = 0;
      for (let n = 1; n < 8; n++) {
        const pico = suave[Math.round(inicio + casa * n)];
        picos += pico;
        menor = Math.min(menor, pico);
        meios += perfil[Math.round(inicio + casa * (n - 0.5))] ?? 0;
      }
      candidatos.push({ inicio, casa, nota: picos + 3 * menor - meios });
    }
  }
  candidatos.sort((a, b) => b.nota - a.nota);
  const escolhidos = [];
  for (const candidato of candidatos) {
    const repetido = escolhidos.some((outro) => Math.abs(outro.casa - candidato.casa) < 1 && Math.abs(outro.inicio - candidato.inicio) < 3);
    if (!repetido) {
      escolhidos.push(candidato);
    }
    if (escolhidos.length === MAXIMO_DE_CANDIDATOS) {
      break;
    }
  }
  return escolhidos;
}

// O valor num sítio que não calha no centro de um ponto, a partir dos quatro à volta.
function entrePontos(x, y, pontoEm) {
  const coluna = Math.floor(x - 0.5);
  const linha = Math.floor(y - 0.5);
  const dx = x - 0.5 - coluna;
  const dy = y - 0.5 - linha;
  return (pontoEm(coluna, linha) * (1 - dx) + pontoEm(coluna + 1, linha) * dx) * (1 - dy)
    + (pontoEm(coluna, linha + 1) * (1 - dx) + pontoEm(coluna + 1, linha + 1) * dx) * dy;
}

function corEm({ data, width, height }, x, y) {
  const coluna = Math.max(0, Math.min(width - 1, Math.round(x)));
  const linha = Math.max(0, Math.min(height - 1, Math.round(y)));
  const i = (linha * width + coluna) * 4;
  return [data[i], data[i + 1], data[i + 2]];
}

function corEntrePontos({ data, width, height }, x, y) {
  const coluna = Math.max(0, Math.min(width - 2, Math.floor(x - 0.5)));
  const linha = Math.max(0, Math.min(height - 2, Math.floor(y - 0.5)));
  const dx = Math.max(0, Math.min(1, x - 0.5 - coluna));
  const dy = Math.max(0, Math.min(1, y - 0.5 - linha));
  const i = (linha * width + coluna) * 4;
  const canal = (c) => (data[i + c] * (1 - dx) + data[i + 4 + c] * dx) * (1 - dy)
    + (data[i + width * 4 + c] * (1 - dx) + data[i + width * 4 + 4 + c] * dx) * dy;
  return [canal(0), canal(1), canal(2)];
}

// A cor do fundo de uma casa vê-se nos cantos, onde as peças não chegam.
function fundoDaCasa(imagem, x, y, casa) {
  const cores = [];
  for (const dx of [0.07, 0.13, 0.87, 0.93]) {
    for (const dy of [0.07, 0.13, 0.87, 0.93]) {
      cores.push(corEm(imagem, x + dx * casa, y + dy * casa));
    }
  }
  return corMediana(cores);
}

function verXadrez(imagem, { x, y, casa }) {
  const fundos = [];
  for (let i = 0; i < 64; i++) {
    fundos.push(fundoDaCasa(imagem, x + (i % 8) * casa, y + Math.floor(i / 8) * casa, casa));
  }
  const eClara = (i) => (i % 8 + Math.floor(i / 8)) % 2 === 0;
  const claras = corMediana(fundos.filter((_, i) => eClara(i)));
  const escuras = corMediana(fundos.filter((_, i) => !eClara(i)));
  const contraste = luz(...claras) - luz(...escuras);
  const folga = Math.min(DIFERENCA_DO_FUNDO, contraste / 2);
  const certas = fundos.filter((cor, i) => distancia(cor, eClara(i) ? claras : escuras) < folga).length / 64;
  return { fundos, contraste, certas };
}

// Acerta as margens ao ponto: a luz tem de subir e descer à vez de casa para casa.
function afinar(luzes, largura, altura, tabuleiro) {
  const pontoEm = (x, y) => luzes[Math.max(0, Math.min(altura - 1, y)) * largura + Math.max(0, Math.min(largura - 1, x))];
  const luzEm = (x, y) => entrePontos(x, y, pontoEm);
  const nota = ({ x, y, casa }) => {
    let soma = 0;
    for (let linha = 1; linha < 8; linha++) {
      for (let n = 0; n < 8; n++) {
        const sinal = (linha + n) % 2 === 0 ? 1 : -1;
        for (const perto of [0.08, 0.92]) {
          const ao = (n + perto) * casa;
          for (const longe of [0.6, 1.5]) {
            soma += sinal * (luzEm(x + linha * casa + longe, y + ao) - luzEm(x + linha * casa - longe, y + ao));
            soma += sinal * (luzEm(x + ao, y + linha * casa + longe) - luzEm(x + ao, y + linha * casa - longe));
          }
        }
      }
    }
    return soma;
  };
  let melhor = { ...tabuleiro, nota: nota(tabuleiro) };
  for (let passo = Math.max(1, tabuleiro.casa * 0.04); passo >= 0.12; passo /= 1.6) {
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const [dx, dy, dc] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [-4, -4, 1], [4, 4, -1], [0, 0, 1], [0, 0, -1]]) {
        const novo = { x: melhor.x + dx * passo, y: melhor.y + dy * passo, casa: melhor.casa + dc * passo / 4 };
        const notaNova = nota(novo);
        if (notaNova > melhor.nota) {
          melhor = { ...novo, nota: notaNova };
          mudou = true;
        }
      }
    }
  }
  return melhor;
}

export function encontrarTabuleiro(imagem) {
  const { width, height } = imagem;
  const luzes = luzesDe(imagem);
  const { colunas, linhas } = perfisDeContraste(luzes, width, height);
  const casaMaxima = Math.min(width, height) / 8 + 0.5;
  const candidatosY = procurarEspacos(linhas, casaMaxima);
  let melhor = null;
  for (const emX of procurarEspacos(colunas, casaMaxima)) {
    for (const emY of candidatosY) {
      if (Math.abs(emX.casa - emY.casa) > 1.5) {
        continue;
      }
      const tabuleiro = { x: emX.inicio, y: emY.inicio, casa: (emX.casa + emY.casa) / 2 };
      const { certas, contraste } = verXadrez(imagem, tabuleiro);
      const serve = certas >= CASAS_CERTAS_MINIMAS && contraste >= CONTRASTE_ENTRE_CASAS;
      // Entre dois que servem ganha o maior: os pequenos aparecem dentro das casas dos grandes.
      const nota = certas * tabuleiro.casa;
      if (serve && (melhor === null || nota > melhor.nota)) {
        melhor = { ...tabuleiro, nota };
      }
    }
  }
  return melhor === null ? null : afinar(luzes, width, height, melhor);
}

function recortarCasa(imagem, x, y, casa) {
  const pontos = [];
  const amostras = casa / LADO_DA_CASA > 1.5 ? [0.25, 0.75] : [0.5];
  for (let linha = 0; linha < LADO_DA_CASA; linha++) {
    for (let coluna = 0; coluna < LADO_DA_CASA; coluna++) {
      const cores = [];
      for (const dy of amostras) {
        for (const dx of amostras) {
          const sitio = [x + ((coluna + dx) / LADO_DA_CASA) * casa, y + ((linha + dy) / LADO_DA_CASA) * casa];
          cores.push(corEntrePontos(imagem, ...sitio));
        }
      }
      pontos.push([0, 1, 2].map((canal) => cores.reduce((soma, cor) => soma + cor[canal], 0) / cores.length));
    }
  }
  return pontos;
}

function vizinhos(i) {
  const coluna = i % LADO_DA_CASA;
  return [
    coluna > 0 ? i - 1 : -1, coluna < LADO_DA_CASA - 1 ? i + 1 : -1,
    i - LADO_DA_CASA, i + LADO_DA_CASA,
  ].filter((outro) => outro >= 0 && outro < LADO_DA_CASA ** 2);
}

function espalhar(inicios, passa) {
  const vistos = new Set(inicios.filter(passa));
  const porVer = [...vistos];
  while (porVer.length > 0) {
    for (const outro of vizinhos(porVer.pop())) {
      if (!vistos.has(outro) && passa(outro)) {
        vistos.add(outro);
        porVer.push(outro);
      }
    }
  }
  return vistos;
}

// A maior mancha que não se liga ao fundo da casa. As letras das coordenadas ficam de fora por serem pequenas.
function maiorMancha(pontos, fundo) {
  const eFundo = pontos.map((cor) => distancia(cor, fundo) < DIFERENCA_DO_FUNDO);
  const margem = 3;
  const naBorda = pontos.map((_, i) => i).filter((i) => {
    const coluna = i % LADO_DA_CASA;
    const linha = Math.floor(i / LADO_DA_CASA);
    return Math.min(coluna, linha, LADO_DA_CASA - 1 - coluna, LADO_DA_CASA - 1 - linha) < margem;
  });
  naBorda.forEach((i) => { eFundo[i] = true; });
  const fora = espalhar(naBorda, (i) => eFundo[i]);
  const porVer = new Set(pontos.map((_, i) => i).filter((i) => !fora.has(i)));
  let maior = new Set();
  while (porVer.size > 0) {
    const mancha = espalhar([porVer.values().next().value], (i) => !fora.has(i));
    mancha.forEach((i) => porVer.delete(i));
    if (mancha.size > maior.size) {
      maior = mancha;
    }
  }
  return maior;
}

// Põe a mancha sempre do mesmo tamanho, para se poder comparar com os moldes.
function silhuetaDe(pontos, fundo) {
  const mancha = maiorMancha(pontos, fundo);
  if (mancha.size < AREA_MINIMA_DE_PECA * LADO_DA_CASA ** 2) {
    return null;
  }
  const colunas = [...mancha].map((i) => i % LADO_DA_CASA);
  const linhas = [...mancha].map((i) => Math.floor(i / LADO_DA_CASA));
  const [esquerda, direita] = [Math.min(...colunas), Math.max(...colunas) + 1];
  const [cima, baixo] = [Math.min(...linhas), Math.max(...linhas) + 1];
  const altura = baixo - cima;
  if (altura < ALTURA_MINIMA_DE_PECA * LADO_DA_CASA) {
    return null;
  }
  const escala = Math.max(altura, direita - esquerda) / LADO_DO_MOLDE;
  const meio = (esquerda + direita) / 2;
  const molde = [];
  for (let linha = 0; linha < LADO_DO_MOLDE; linha++) {
    for (let coluna = 0; coluna < LADO_DO_MOLDE; coluna++) {
      const x = Math.floor(meio + (coluna + 0.5 - LADO_DO_MOLDE / 2) * escala);
      const y = Math.floor(baixo - (LADO_DO_MOLDE - linha - 0.5) * escala);
      molde.push(x >= 0 && x < LADO_DA_CASA && y >= 0 && mancha.has(y * LADO_DA_CASA + x));
    }
  }
  const deDentro = [...mancha].filter((i) => vizinhos(i).every((outro) => mancha.has(outro)));
  return { molde, altura: altura / LADO_DA_CASA, luz: valorNaParte(deDentro.map((i) => luz(...pontos[i])), PARTE_ESCURA_DA_PECA) };
}

function lerCasa(imagem, { x, y, casa }, fundo) {
  return silhuetaDe(recortarCasa(imagem, x, y, casa), fundo);
}

// O molde de uma peça sai de uma imagem com ela sozinha numa casa de cor lisa.
export function criarMolde(tipo, imagem) {
  const fundo = corEm(imagem, 1, 1);
  return { tipo, ...lerCasa(imagem, { x: 0, y: 0, casa: imagem.width }, fundo) };
}

function parecenca(silhueta, molde) {
  let ambos = 0;
  let algum = 0;
  silhueta.molde.forEach((ponto, i) => {
    ambos += ponto && molde.molde[i] ? 1 : 0;
    algum += ponto || molde.molde[i] ? 1 : 0;
  });
  return ambos / algum - PESO_DA_ALTURA * Math.abs(silhueta.altura - molde.altura);
}

function notasPorTipo(silhueta, moldes) {
  const notas = {};
  for (const molde of moldes) {
    notas[molde.tipo] = Math.max(notas[molde.tipo] ?? -1, parecenca(silhueta, molde));
  }
  return notas;
}

const melhorTipo = (notas) => Object.keys(notas).reduce((a, b) => (notas[b] > notas[a] ? b : a));

// Cada cor tem um rei e só um: fica na casa que mais se parece, e as outras passam à segunda hipótese.
function escolherTipos(casas) {
  for (const cor of ["w", "b"]) {
    const daCor = casas.filter((casa) => casa !== null && casa.cor === cor);
    if (daCor.length === 0) {
      continue;
    }
    const vantagemDoRei = ({ notas }) => notas.k - Math.max(...Object.entries(notas).filter(([tipo]) => tipo !== "k").map(([, nota]) => nota));
    const rei = daCor.reduce((a, b) => (vantagemDoRei(b) > vantagemDoRei(a) ? b : a));
    for (const casa of daCor) {
      const { k, ...semRei } = casa.notas;
      casa.tipo = casa === rei ? "k" : melhorTipo(semRei);
    }
  }
}

// As brancas estão em baixo quando os peões e o rei brancos estão, em média, abaixo dos pretos.
function brancasEmBaixo(casas) {
  const linhaMedia = (cor) => {
    const linhas = casas.flatMap((casa, i) => (casa !== null && casa.cor === cor && "pk".includes(casa.tipo) ? [Math.floor(i / 8)] : []));
    return linhas.length === 0 ? 3.5 : linhas.reduce((a, b) => a + b) / linhas.length;
  };
  return linhaMedia("w") >= linhaMedia("b");
}

// Devolve null se não houver tabuleiro na imagem. As peças vêm por casa, como { e4: "wP" }.
export function lerTabuleiro(imagem, moldes) {
  const tabuleiro = encontrarTabuleiro(imagem);
  if (tabuleiro === null) {
    return null;
  }
  const { fundos } = verXadrez(imagem, tabuleiro);
  const casas = fundos.map((fundo, i) => {
    const canto = { x: tabuleiro.x + (i % 8) * tabuleiro.casa, y: tabuleiro.y + Math.floor(i / 8) * tabuleiro.casa, casa: tabuleiro.casa };
    const silhueta = lerCasa(imagem, canto, fundo);
    return silhueta === null ? null : { cor: silhueta.luz > LUZ_DE_PECA_BRANCA ? "w" : "b", notas: notasPorTipo(silhueta, moldes) };
  });
  escolherTipos(casas);
  const direito = brancasEmBaixo(casas);
  const pecas = {};
  casas.forEach((casa, i) => {
    if (casa !== null) {
      const posicao = direito ? i : 63 - i;
      pecas["abcdefgh"[posicao % 8] + (8 - Math.floor(posicao / 8))] = casa.cor + casa.tipo.toUpperCase();
    }
  });
  return { pecas, orientacao: direito ? "brancas" : "pretas", tabuleiro };
}
