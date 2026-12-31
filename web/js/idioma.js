// A língua da app. Os textos estão em português no código, e as traduções em web/idiomas/<código>.json.
export const IDIOMAS = { pt: "Português", en: "English", es: "Español", fr: "Français" };
const REGIOES = { pt: "pt-PT", en: "en-GB", es: "es-ES", fr: "fr-FR" };

let idioma = "pt";
let traducoes = {};

export function usarIdioma(codigo, textos) {
  idioma = codigo;
  traducoes = textos;
}

export function idiomaAtual() {
  return idioma;
}

// Para as datas e os números.
export function regiao() {
  return REGIOES[idioma];
}

export function preencher(modelo, valores) {
  return modelo.replace(/\{(\d+)\}/g, (_, i) => valores[i]);
}

// t("texto"), t("O {0} falhou.", nome) ou t`O ${nome} falhou.` Sem tradução, fica o português.
export function t(modelo, ...valores) {
  const chave = typeof modelo === "string" ? modelo : modelo.reduce((junto, parte, i) => `${junto}{${i - 1}}${parte}`);
  return preencher(traducoes[chave] ?? chave, valores);
}

export function idiomaDoBrowser(preferidos) {
  return preferidos.map((lingua) => lingua.slice(0, 2).toLowerCase()).find((codigo) => codigo in IDIOMAS) ?? "en";
}
