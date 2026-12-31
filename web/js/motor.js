// Conversa com o Stockfish, que corre em segundo plano dentro do browser.
const FICHEIRO_MOTOR = "lib/stockfish-19-lite-single.js";
const MS_PARA_O_MOTOR_ARRANCAR = 6000;
const MS_ENTRE_ATUALIZACOES = 80;

// O Stockfish dá a avaliação do lado de quem joga; aqui passa sempre a ser do lado das brancas.
export function lerLinhaInfo(texto, jogamBrancas) {
  const partes = texto.split(" ");
  const posicaoPv = partes.indexOf("pv");
  const posicaoScore = partes.indexOf("score");
  const eAvaliacaoIncompleta = partes.includes("lowerbound") || partes.includes("upperbound");
  if (posicaoPv < 0 || posicaoScore < 0 || eAvaliacaoIncompleta) {
    return null;
  }
  const tipo = partes[posicaoScore + 1];
  const sinal = jogamBrancas ? 1 : -1;
  const valor = Number(partes[posicaoScore + 2]) * sinal;
  const posicaoMultipv = partes.indexOf("multipv");
  return {
    numero: posicaoMultipv < 0 ? 1 : Number(partes[posicaoMultipv + 1]),
    profundidade: Number(partes[partes.indexOf("depth") + 1]),
    cp: tipo === "cp" ? valor : null,
    mate: tipo === "mate" ? valor : null,
    pv: partes.slice(posicaoPv + 1),
  };
}

export class Motor {
  constructor() {
    this.pedidoAtual = null;
    this.pedidoSeguinte = null;
    this.ligar();
  }

  // Se o motor não der sinal, deita-se fora e liga-se outro com o mesmo pedido.
  ligar() {
    this.numeroLinhas = 0;
    this.processo = new Worker(FICHEIRO_MOTOR);
    this.espera = setTimeout(() => this.ligarOutraVez(), MS_PARA_O_MOTOR_ARRANCAR);
    this.processo.onmessage = (evento) => {
      const texto = String(evento.data);
      if (texto === "uciok") {
        clearTimeout(this.espera);
      }
      this.receber(texto);
    };
    this.enviar("uci");
    this.enviar("setoption name Hash value 32");
  }

  ligarOutraVez() {
    this.processo.terminate();
    this.ligar();
    const pedido = this.pedidoSeguinte ?? this.pedidoAtual;
    if (pedido === null) {
      return;
    }
    if (this.pedidoSeguinte !== null) {
      this.pedidoAtual.resolver(null);
      this.pedidoSeguinte = null;
    }
    this.comecar(pedido);
  }

  enviar(comando) {
    this.processo.postMessage(comando);
  }

  receber(texto) {
    const pedido = this.pedidoAtual;
    if (pedido === null) {
      return;
    }
    if (texto.startsWith("info ")) {
      const linha = lerLinhaInfo(texto, pedido.jogamBrancas);
      if (linha !== null) {
        pedido.linhas[linha.numero - 1] = linha;
        pedido.aviso ??= pedido.aoAtualizar && setTimeout(() => this.atualizar(pedido), MS_ENTRE_ATUALIZACOES);
      }
    }
    if (texto.startsWith("bestmove")) {
      this.atualizar(pedido);
      this.pedidoAtual = null;
      pedido.resolver(pedido.cancelado ? null : pedido.linhas.filter(Boolean));
      const seguinte = this.pedidoSeguinte;
      this.pedidoSeguinte = null;
      if (seguinte !== null) {
        this.comecar(seguinte);
      }
    }
  }

  // O motor manda dezenas de linhas por segundo; só se mostra o estado mais recente.
  atualizar(pedido) {
    if (!pedido.aviso) {
      return;
    }
    clearTimeout(pedido.aviso);
    pedido.aviso = null;
    if (!pedido.cancelado) {
      pedido.aoAtualizar(pedido.linhas.filter(Boolean));
    }
  }

  comecar(pedido) {
    this.pedidoAtual = pedido;
    if (this.numeroLinhas !== pedido.numeroLinhas) {
      this.numeroLinhas = pedido.numeroLinhas;
      this.enviar(`setoption name MultiPV value ${pedido.numeroLinhas}`);
    }
    this.enviar(`position fen ${pedido.fen}`);
    this.enviar(`go depth ${pedido.profundidade}`);
  }

  // Um pedido novo cancela o anterior, que devolve null.
  analisar(fen, { profundidade, numeroLinhas, aoAtualizar = null }) {
    return new Promise((resolver) => {
      const pedido = {
        fen, profundidade, numeroLinhas, aoAtualizar, resolver,
        jogamBrancas: fen.split(" ")[1] === "w",
        linhas: [],
        cancelado: false,
        aviso: null,
      };
      if (this.pedidoAtual === null) {
        this.comecar(pedido);
        return;
      }
      this.parar();
      this.pedidoSeguinte = pedido;
    });
  }

  parar() {
    if (this.pedidoSeguinte !== null) {
      this.pedidoSeguinte.resolver(null);
      this.pedidoSeguinte = null;
    }
    if (this.pedidoAtual !== null && !this.pedidoAtual.cancelado) {
      this.pedidoAtual.cancelado = true;
      this.enviar("stop");
    }
  }

  fechar() {
    clearTimeout(this.espera);
    this.processo.terminate();
  }
}

// Avalia várias posições ao mesmo tempo, com um motor por cada processador a usar.
export async function avaliarPosicoes(fens, motores, opcoes, aoAvancar) {
  const avaliacoes = new Array(fens.length);
  let proxima = 0;
  let feitas = 0;

  async function trabalhar(motor) {
    while (proxima < fens.length) {
      const indice = proxima;
      proxima += 1;
      avaliacoes[indice] = await motor.analisar(fens[indice], opcoes);
      const foiCancelada = avaliacoes[indice] === null;
      if (foiCancelada) {
        proxima = fens.length;
        return;
      }
      feitas += 1;
      aoAvancar(feitas / fens.length);
    }
  }

  await Promise.all(motores.map(trabalhar));
  return avaliacoes;
}
