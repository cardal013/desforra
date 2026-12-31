// Junta as listas de aberturas do Lichess (a.tsv a e.tsv, domínio público) num só JSON.
// Uso: node ferramentas/gerar_aberturas.mjs <pasta com os .tsv>
import { readFileSync, writeFileSync } from "node:fs";
import { Chess } from "../web/lib/chess.js";
import { posicaoSemContadores } from "../web/js/tatica.js";

const pasta = process.argv[2];
const posicoes = {};

for (const letra of ["a", "b", "c", "d", "e"]) {
  const linhas = readFileSync(`${pasta}/${letra}.tsv`, "utf8").trim().split("\n").slice(1);
  for (const linha of linhas) {
    const [eco, nome, jogadas] = linha.trim().split("\t");
    const jogo = new Chess();
    jogo.loadPgn(jogadas);
    for (const jogada of jogo.history({ verbose: true })) {
      const posicao = posicaoSemContadores(jogada.after);
      if (!(posicao in posicoes)) {
        posicoes[posicao] = "";
      }
    }
    posicoes[posicaoSemContadores(jogo.fen())] = `${eco}|${nome}`;
  }
}

writeFileSync("web/lib/aberturas.json", JSON.stringify(posicoes));
console.log(Object.keys(posicoes).length, "posições");
