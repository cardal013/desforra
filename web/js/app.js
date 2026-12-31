// Arranque, navegação entre ecrãs e botões do menu.
import { avisar } from "./dom.js";
import { loja, analisarEmFalta, carregarTudo, importarPartidas, pedir, quantasFaltam } from "./loja.js";
import { prepararSom, somLigado } from "./som.js";
import { ecraPartidas, textoPorChegar } from "./ecra_partidas.js";
import { ecraResumo } from "./ecra_resumo.js";
import { ecraAnalise } from "./ecra_analise.js";
import { contarPorFazer, ecraCorrect } from "./ecra_correct.js";
import { ecraStudy } from "./ecra_study.js";
import { ecraJogar } from "./ecra_jogar.js";
import { ecraOutros } from "./ecra_outros.js";
import { ecraPadroes } from "./ecra_padroes.js";
import { ecraDefinicoes, perguntarUtilizador } from "./ecra_definicoes.js";
import { ecraFeedback } from "./ecra_feedback.js";
import { aAtualizar, vigiarAtualizacoes } from "./atualizacao.js";
import { t } from "./idioma.js";

const MS_ENTRE_SINAIS_DE_VIDA = 30_000;
const MS_ENTRE_PROCURAS = 60_000;
const MS_MINIMOS_ENTRE_PROCURAS = 15_000;
const MESES_A_PROCURAR = 2;
const ECRAS = { partidas: ecraPartidas, resumo: ecraResumo, analise: ecraAnalise, outros: ecraOutros, jogar: ecraJogar, study: ecraStudy, correct: ecraCorrect, padroes: ecraPadroes, feedback: ecraFeedback, definicoes: ecraDefinicoes };

const zona = document.getElementById("ecra");
const botaoUltima = document.getElementById("ultima-partida");
const botaoSincronizar = document.getElementById("sincronizar");
let fecharEcra = () => {};
let versaoAberta = null;
let ultimaProcura = 0;

function semUtilizador() {
  return loja.definicoes.utilizador_chesscom === "" && loja.definicoes.utilizador_lichess === "";
}

function navegar() {
  const [nome, ...parametros] = location.hash.slice(1).split("/");
  const nomeEcra = nome in ECRAS ? nome : "partidas";
  fecharEcra();
  zona.replaceChildren();
  fecharEcra = ECRAS[nomeEcra](zona, ...parametros);
  for (const ligacao of document.querySelectorAll("#menu a:not(.marca)")) {
    ligacao.classList.toggle("ativo", ligacao.getAttribute("href") === `#${nomeEcra}`);
  }
}

function mostrarFila() {
  const caixa = document.getElementById("estado-fila");
  const faltam = quantasFaltam();
  caixa.hidden = faltam === 0;
  caixa.querySelector("span").textContent = faltam === 1 ? t`A analisar 1 partida` : t`A analisar ${faltam} partidas`;
  caixa.querySelector("progress").value = loja.avanco;
}

function mostrarNumeroPuzzles() {
  const contador = document.getElementById("numero-puzzles");
  const quantos = contarPorFazer();
  contador.hidden = quantos === 0;
  contador.textContent = quantos;
}

async function abrirUltima() {
  if (semUtilizador() && loja.partidas.length === 0) {
    perguntarUtilizador();
    return;
  }
  botaoUltima.disabled = true;
  if (!semUtilizador()) {
    try {
      const { por_chegar: porChegar } = await importarPartidas(MESES_A_PROCURAR);
      if (porChegar > 0) {
        avisar(textoPorChegar(porChegar));
      }
    } catch (erro) {
      avisar(erro.message, true);
    }
  }
  if (loja.partidas.length === 0) {
    avisar(t`Não encontrei partidas tuas neste mês. Carrega em "Atualizar", nas Partidas.`);
  } else {
    location.hash = `#analise/${loja.partidas[0].id}`;
  }
  botaoUltima.disabled = false;
}

// Os erros não aparecem aqui: ao carregar em "Atualizar" são mostrados.
async function procurarSozinha() {
  const foiHaPouco = Date.now() - ultimaProcura < MS_MINIMOS_ENTRE_PROCURAS;
  if (document.hidden || foiHaPouco || semUtilizador()) {
    return;
  }
  ultimaProcura = Date.now();
  try {
    const { novas } = await importarPartidas(MESES_A_PROCURAR, true);
    if (novas.length > 0) {
      avisar(novas.length === 1 ? t`1 partida nova.` : t`${novas.length} partidas novas.`);
    }
  } catch {
    return;
  }
}

async function sincronizar() {
  botaoSincronizar.disabled = true;
  botaoSincronizar.textContent = t`A sincronizar…`;
  try {
    await pedir("POST", "/api/sincronizar", {});
    await carregarTudo();
    avisar(t`Sincronizado.`);
  } catch (erro) {
    avisar(erro.message, true);
  }
  botaoSincronizar.disabled = false;
  botaoSincronizar.textContent = t`Sincronizar`;
}

async function darSinalDeVida() {
  let versao;
  try {
    ({ versao } = await pedir("GET", "/api/vivo"));
  } catch {
    return;
  }
  versaoAberta ??= versao;
  if (versao !== versaoAberta && !aAtualizar()) {
    versaoAberta = versao;
    avisar(t`Há uma versão nova da app: fecha a janela e volta a abrir.`);
  }
}

function acordarSom() {
  if (somLigado()) {
    prepararSom();
  }
}

// Só quem tem as partidas num repositório seu é que as pode sincronizar.
async function mostrarSincronizar() {
  try {
    botaoSincronizar.hidden = !(await pedir("GET", "/api/sobre")).pode_sincronizar;
  } catch (erro) {
    avisar(erro.message, true);
  }
}

async function arrancar() {
  try {
    await carregarTudo();
  } catch (erro) {
    avisar(erro.message, true);
    return;
  }
  loja.eventos.addEventListener("avanco", mostrarFila);
  loja.eventos.addEventListener("partidas", mostrarNumeroPuzzles);
  mostrarNumeroPuzzles();
  window.addEventListener("hashchange", navegar);
  botaoUltima.addEventListener("click", abrirUltima);
  botaoSincronizar.addEventListener("click", sincronizar);
  darSinalDeVida();
  setInterval(darSinalDeVida, MS_ENTRE_SINAIS_DE_VIDA);
  document.addEventListener("pointerdown", acordarSom, { once: true });

  navegar();
  mostrarSincronizar();
  if (semUtilizador() && loja.partidas.length === 0) {
    await perguntarUtilizador();
    // O formulário já foi buscar as partidas.
    ultimaProcura = Date.now();
  }
  vigiarAtualizacoes();
  analisarEmFalta();
  procurarSozinha();
  setInterval(procurarSozinha, MS_ENTRE_PROCURAS);
  window.addEventListener("focus", procurarSozinha);
  document.addEventListener("visibilitychange", procurarSozinha);
}

arrancar();
