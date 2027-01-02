// As partidas de outra pessoa do chess.com e as posições tiradas de uma imagem. Só se analisa aquela em que se carrega.
import { criar, avisar, icone } from "./dom.js";
import { ICONE_LUPA, cartaoPartida, variacoesDeRating } from "./ecra_partidas.js";
import { ecraPosicao, abrirPosicao } from "./ecra_posicao.js";
import { imagemCopiada, lerImagem, ouvirImagens } from "./imagem.js";
import { loja, encontrarPartida, procurarDeOutro } from "./loja.js";
import { t } from "./idioma.js";

const PARTIDAS_POR_PAGINA = 60;
const MAXIMO_DE_NOMES = 8;
const CHAVE_DOS_NOMES = "nomes-procurados";

// Fica fora do ecrã para a lista ainda cá estar quando se volta de uma partida.
let procura = null;

function lerNomes() {
  return JSON.parse(localStorage.getItem(CHAVE_DOS_NOMES) ?? "[]");
}

function lembrarNome(nome) {
  const outros = lerNomes().filter((conhecido) => conhecido.toLowerCase() !== nome.toLowerCase());
  localStorage.setItem(CHAVE_DOS_NOMES, JSON.stringify([nome, ...outros].slice(0, MAXIMO_DE_NOMES)));
}

function nomeComoNoSite(identificadores, escrito) {
  if (identificadores.length === 0) {
    return escrito;
  }
  const partida = encontrarPartida(identificadores[0]);
  return partida[partida.cor_minha].nome;
}

export function ecraOutros(raiz, parte) {
  if (parte === "posicao") {
    return ecraPosicao(raiz);
  }
  const campo = criar("input", { type: "search", required: true, placeholder: t`Nome no chess.com`, "aria-label": t`Nome no chess.com`, maxlength: 40, spellcheck: "false", autocomplete: "off", value: procura?.nome ?? "" });
  const botaoProcurar = criar("button", { class: "principal" }, t`Procurar`);
  const escolherFicheiro = criar("input", { type: "file", accept: "image/*", hidden: true, onchange: () => abrirImagem(escolherFicheiro.files[0]) });
  const botaoImagem = criar("button", { onclick: () => escolherFicheiro.click() }, t`Abrir imagem`);
  const botaoColar = criar("button", { class: "principal", onclick: colarImagem }, t`Colar imagem`);
  const zonaImagem = criar("div", { class: "fila zona-imagem" }, botaoColar, botaoImagem, escolherFicheiro,
    criar("span", { class: "fraco" }, t`Tira um print de um tabuleiro e cola-o aqui, com o botão ou com Ctrl+V. Não precisas de o guardar.`));
  const recentes = criar("div", { class: "fila filtros" });
  const barra = criar("div", { class: "fila filtros" });
  const lista = criar("div", { class: "lista" });

  async function procurar(evento) {
    evento?.preventDefault();
    const escrito = campo.value.trim();
    botaoProcurar.disabled = true;
    botaoProcurar.textContent = t`A procurar…`;
    try {
      const { identificadores, antesDe, haMais } = await procurarDeOutro(escrito);
      const nome = nomeComoNoSite(identificadores, escrito);
      procura = { nome, identificadores, antesDe, haMais, limite: PARTIDAS_POR_PAGINA };
      campo.value = nome;
      lembrarNome(nome);
      desenhar();
    } catch (erro) {
      avisar(erro.message, true);
    }
    botaoProcurar.disabled = false;
    botaoProcurar.textContent = t`Procurar`;
  }

  // As mais antigas vêm sozinhas ao chegar ao fim da lista. Depois de um erro, só ao carregar no botão.
  const fimDaLista = new IntersectionObserver((vistos) => {
    const visto = vistos.find(({ isIntersecting }) => isIntersecting);
    if (visto !== undefined) {
      mostrarMais(visto.target);
    }
  }, { rootMargin: "400px" });

  async function mostrarMais(botao) {
    const atual = procura;
    fimDaLista.disconnect();
    if (atual.identificadores.length <= atual.limite) {
      botao.disabled = true;
      botao.textContent = t`A ir buscar…`;
      try {
        const { identificadores, antesDe, haMais } = await procurarDeOutro(atual.nome, atual.antesDe);
        Object.assign(atual, { antesDe, haMais, identificadores: [...atual.identificadores, ...identificadores] });
      } catch (erro) {
        avisar(erro.message, true);
        botao.disabled = false;
        botao.textContent = t`Tentar outra vez`;
        return;
      }
    }
    atual.limite += PARTIDAS_POR_PAGINA;
    desenhar();
  }

  async function colarImagem() {
    try {
      await abrirImagem(await imagemCopiada());
    } catch (erro) {
      avisar(erro.message, true);
    }
  }

  async function abrirImagem(ficheiro) {
    if (ficheiro === undefined || botaoImagem.disabled) {
      return;
    }
    botaoImagem.disabled = true;
    botaoColar.disabled = true;
    botaoImagem.textContent = t`A ler a imagem…`;
    await new Promise((resolver) => setTimeout(resolver, 30));
    try {
      abrirPosicao(await lerImagem(ficheiro));
      location.hash = "#outros/posicao";
    } catch (erro) {
      avisar(erro.message, true);
    }
    escolherFicheiro.value = "";
    botaoImagem.disabled = false;
    botaoColar.disabled = false;
    botaoImagem.textContent = t`Abrir imagem`;
  }

  function desenharRecentes() {
    recentes.replaceChildren(...lerNomes().map((nome) => criar("button", {
      onclick: () => { campo.value = nome; procurar(); },
    }, nome)));
  }

  function desenhar() {
    desenharRecentes();
    if (procura === null) {
      barra.replaceChildren();
      lista.replaceChildren(criar("div", { class: "vazio" }, t`Escreve o nome de alguém para veres as partidas. Só é analisada a que abrires.`));
      return;
    }
    fimDaLista.disconnect();
    const partidas = procura.identificadores.map(encontrarPartida);
    const variacoes = variacoesDeRating([...partidas]);
    const visiveis = partidas.slice(0, procura.limite);
    barra.replaceChildren();
    if (partidas.length > 0) {
      barra.append(
        criar("button", { class: "principal", onclick: () => { location.hash = `#analise/${partidas[0].id}`; } }, t`Ver a última de ${procura.nome}`),
        criar("span", { class: "fraco" }, `${partidas.length === 1 ? t`1 partida` : t`${partidas.length} partidas`}${procura.haMais ? t`, e há mais antigas` : ""}`));
    }
    lista.replaceChildren(...visiveis.map((partida) => cartaoPartida(partida, variacoes.get(partida.id))));
    if (partidas.length === 0) {
      lista.append(criar("div", { class: "vazio" }, t`Não encontrei partidas recentes de ${procura.nome}.`));
    }
    if (partidas.length > visiveis.length || procura.haMais) {
      const botaoMais = criar("button", { onclick: () => mostrarMais(botaoMais) }, t`Mostrar mais antigas`);
      lista.append(botaoMais);
      fimDaLista.observe(botaoMais);
    }
  }

  raiz.append(
    criar("h1", {}, t`Review Other Games`),
    criar("form", { class: "procura-outro", onsubmit: procurar },
      criar("label", { class: "lupa" }, icone(ICONE_LUPA), campo), botaoProcurar),
    zonaImagem, recentes, barra, lista);
  desenhar();
  if (procura === null) {
    campo.focus();
  }

  let emAnaliseDesenhada = loja.emAnalise;
  const aoAvancar = () => {
    if (loja.emAnalise !== emAnaliseDesenhada) {
      emAnaliseDesenhada = loja.emAnalise;
      desenhar();
    }
  };
  const deixarDeOuvir = ouvirImagens(abrirImagem);
  loja.eventos.addEventListener("avanco", aoAvancar);
  return () => {
    loja.eventos.removeEventListener("avanco", aoAvancar);
    deixarDeOuvir();
    fimDaLista.disconnect();
  };
}
