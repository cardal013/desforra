// Abre uma imagem escolhida, colada ou largada e tira de lá a posição.
import { lerTabuleiro } from "./ler_tabuleiro.js";
import { lerMoldes } from "./moldes.js";
import { t } from "./idioma.js";

const LADO_MAXIMO = 1400;

// Chama aoReceber com cada imagem colada ou largada na janela. Devolve a função que deixa de ouvir.
export function ouvirImagens(aoReceber) {
  const receber = (evento, transferencia) => {
    const imagem = [...(transferencia?.files ?? [])].find((ficheiro) => ficheiro.type.startsWith("image/"));
    if (imagem !== undefined) {
      evento.preventDefault();
      aoReceber(imagem);
    }
  };
  const ouvintes = {
    paste: (evento) => receber(evento, evento.clipboardData),
    dragover: (evento) => evento.preventDefault(),
    drop: (evento) => {
      evento.preventDefault();
      receber(evento, evento.dataTransfer);
    },
  };
  Object.entries(ouvintes).forEach(([nome, ouvinte]) => document.addEventListener(nome, ouvinte));
  return () => Object.entries(ouvintes).forEach(([nome, ouvinte]) => document.removeEventListener(nome, ouvinte));
}

// A imagem que está na área de transferência, por exemplo um print acabado de tirar.
export async function imagemCopiada() {
  let copiados;
  try {
    copiados = await navigator.clipboard.read();
  } catch {
    throw new Error(t`O browser não deixou ler a área de transferência. Carrega em Ctrl+V para colar a imagem.`);
  }
  for (const copiado of copiados) {
    const tipo = copiado.types.find((nome) => nome.startsWith("image/"));
    if (tipo !== undefined) {
      return copiado.getType(tipo);
    }
  }
  throw new Error(t`Não há nenhuma imagem copiada. Tira um print e tenta outra vez.`);
}

export async function lerImagem(ficheiro) {
  let desenho;
  try {
    desenho = await createImageBitmap(ficheiro);
  } catch {
    throw new Error(t`Não consegui abrir esse ficheiro como imagem.`);
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(desenho.width, desenho.height));
  const tela = document.createElement("canvas");
  tela.width = Math.round(desenho.width * escala);
  tela.height = Math.round(desenho.height * escala);
  const pincel = tela.getContext("2d", { willReadFrequently: true });
  pincel.imageSmoothingQuality = "high";
  pincel.fillStyle = "#fff";
  pincel.fillRect(0, 0, tela.width, tela.height);
  pincel.drawImage(desenho, 0, 0, tela.width, tela.height);
  const lido = lerTabuleiro(pincel.getImageData(0, 0, tela.width, tela.height), await lerMoldes());
  if (lido === null) {
    throw new Error(t`Não encontrei um tabuleiro inteiro nessa imagem. Recorta-a à volta do tabuleiro e tenta outra vez.`);
  }

  const { x, y, casa } = lido.tabuleiro;
  const recorte = document.createElement("canvas");
  recorte.width = Math.round(casa * 8);
  recorte.height = recorte.width;
  recorte.getContext("2d").drawImage(tela, -x, -y);
  return { pecas: lido.pecas, orientacao: lido.orientacao, recorte: recorte.toDataURL("image/png") };
}
