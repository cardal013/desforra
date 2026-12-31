// Ícones e botões usados em mais do que um ecrã com tabuleiro.
import { criar, icone } from "./dom.js";

export const ICONES = {
  inicio: "M6 5v14M18 5l-7 7 7 7",
  anterior: "M15 5l-7 7 7 7",
  reproduzir: "M8 5l11 7-11 7z",
  pausa: "M8 5v14M16 5v14",
  seguinte: "M9 5l7 7-7 7",
  fim: "M18 5v14M6 5l7 7-7 7",
  virar: "M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4",
  abrir: "M13 5h6v6M19 5l-9 9M17 14v5H5V7h5",
  voltar: "M20 12H5M11 5l-7 7 7 7",
  coracao: "M12 20C5 15 3 11 3 8a4.5 4.5 0 0 1 9-1.5A4.5 4.5 0 0 1 21 8c0 3-2 7-9 12z",
  pasta: "M3 7V5h6l2 3h10v11H3z",
  guardar: "M6 4h12v16l-6-4.5-6 4.5z",
  regressar: "M9 6L4 11l5 5M4 11h10a6 6 0 0 1 6 6v2",
  novo: "M12 5v14M5 12h14",
  balanca: "M12 4v16M7 20h10M5 7h14M5 7l-2.5 6h5zM19 7l-2.5 6h5z",
  lampada: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.500c1 1 1 1.5 1 2.500h6c0-1 0-1.5 1-2.500A6 6 0 0 0 12 3z",
  seta: "M4 12h15M13 5l7 7-7 7",
  partilhar: "M8 11l8-5M8 13l8 5M7 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M20 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0M20 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
};

export function botaoIcone(nome, desenho, aoCarregar) {
  return criar("button", { "aria-label": nome, "data-dica": nome, onclick: aoCarregar }, icone(desenho));
}

export function acaoSecundaria(nome, desenho, aoCarregar) {
  return criar("button", { onclick: aoCarregar }, icone(desenho), nome);
}
