"""Servidor local da Desforra: serve a página, guarda as partidas e atualiza a app.

Só usa a biblioteca padrão do Python, para correr igual no Windows e no Ubuntu.
"""
import email.utils
import json
import mimetypes
import os
import platform
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import partidas

PORTA = int(os.environ.get("DESFORRA_PORTA", "8764"))
PASTA_APP = Path(__file__).resolve().parent
PASTA_WEB = PASTA_APP / "web"
RAMO_DA_APP = "main"
# O que muda aqui não chega à app, por isso não conta como atualização.
FORA_DAS_ATUALIZACOES = (":!feedback", ":!.github", ":!README.md")

ESPERA_REDE_S = 25
ESPERA_GIT_S = 90
SEGUNDOS_SEM_PAGINA_ATE_FECHAR = 300
IDADE_DE_RESPOSTA_NOVA_S = 60
ESPERA_ENTRE_PROCURAS_SOZINHA_S = 600
MARGEM_DA_HORA_S = 5
MESES_VAZIOS_POR_PROCURA = 6
RITMOS_DAS_ESTATISTICAS = ("chess_bullet", "chess_blitz", "chess_rapid")
TAMANHO_MAXIMO_PEDIDO = 20_000_000

ORIGENS_ACEITES = (f"http://127.0.0.1:{PORTA}", f"http://localhost:{PORTA}")
HOSTS_ACEITES = (f"127.0.0.1:{PORTA}", f"localhost:{PORTA}")


def procurar_pasta_dos_dados():
    """As partidas ficam em dados/, a não ser que o local.json ({"dados": "caminho"}) diga outra pasta."""
    if "DESFORRA_DADOS" in os.environ:
        return Path(os.environ["DESFORRA_DADOS"])
    ficheiro = PASTA_APP / "local.json"
    if ficheiro.is_file():
        return Path(json.loads(ficheiro.read_text(encoding="utf-8-sig"))["dados"])
    return PASTA_APP / "dados"


PASTA_DADOS = procurar_pasta_dos_dados()


def versao_dos_ficheiros():
    """Muda sempre que um ficheiro da app muda."""
    ficheiros = [*PASTA_APP.glob("*.py"), *PASTA_WEB.rglob("*")]
    return max(ficheiro.stat().st_mtime_ns for ficheiro in ficheiros) // 1_000_000


VERSAO_AO_ARRANCAR = versao_dos_ficheiros()
arquivo = partidas.Arquivo(PASTA_DADOS)
trinco_git = threading.Lock()
segundos_sem_contacto = 0
respostas_geradas_em = {}


class ErroParaMostrar(Exception):
    """Erro que a página mostra e traduz. Os valores entram na mensagem nos lugares {0}, {1}…"""

    def __init__(self, mensagem, *valores):
        super().__init__(mensagem.format(*valores))
        self.mensagem = mensagem
        self.valores = valores


def ler_url_com_data(url, tipo_aceite="application/json"):
    """Devolve o texto e o momento em que o site gerou a resposta (0 se não o disser)."""
    cabecalhos = {"User-Agent": "analise-xadrez-local/1.0", "Accept": tipo_aceite}
    pedido = urllib.request.Request(url, headers=cabecalhos)
    with urllib.request.urlopen(pedido, timeout=ESPERA_REDE_S) as resposta:
        texto = resposta.read().decode("utf-8")
        data = email.utils.parsedate_tz((resposta.headers.get("Last-Modified") or "").replace("GMT+0000", "GMT"))
    return texto, 0 if data is None else email.utils.mktime_tz(data)


def ler_url(url, tipo_aceite="application/json"):
    return ler_url_com_data(url, tipo_aceite)[0]


def ler_mes_do_chesscom(url_do_mes):
    try:
        return json.loads(ler_url(url_do_mes))["games"]
    except urllib.error.HTTPError as erro:
        if erro.code == 404:
            return []
        raise


def fontes_do_mes_atual(url_do_mes, controlo):
    fontes = [url_do_mes, url_do_mes + "/pgn"]
    if re.fullmatch(r"\d+(\+\d+)?", controlo):
        base, _, incremento = controlo.partition("+")
        url_do_ritmo = f"{url_do_mes.rsplit('/', 2)[0]}/live/{base}/{incremento or 0}"
        fontes += [url_do_ritmo, url_do_ritmo + "/pgn"]
    return fontes


def ler_fim_da_ultima_partida(url_do_jogador):
    """As estatísticas dizem quando acabou a última partida, mesmo que as listas ainda não a tragam."""
    url = url_do_jogador + "/stats"
    try:
        texto, respostas_geradas_em[url] = ler_url_com_data(url)
        estatisticas = json.loads(texto)
        return max(estatisticas.get(ritmo, {}).get("last", {}).get("date", 0) for ritmo in RITMOS_DAS_ESTATISTICAS)
    except (OSError, ValueError):
        return 0


def esta_por_chegar(fim_da_ultima):
    return fim_da_ultima > arquivo.data_da_ultima_do_chesscom() + MARGEM_DA_HORA_S


def ler_mes_atual_do_chesscom(url_do_mes, controlo, sozinha, falta_uma=False):
    """Junta as partidas acabadas há pouco.

    Depois de cada pedido, o chess.com repete a mesma resposta durante cerca de 20 minutos, mesmo que
    haja partidas novas. Cada endereço tem a sua cópia: começa-se pelo que tem a mais velha, que é a que
    já deve ter expirado, e para-se na primeira resposta nova, para guardar os outros para a procura seguinte.
    Quando se sabe que falta uma partida, a procura sozinha não espera: apanha o primeiro endereço que expirar.
    """
    fontes = fontes_do_mes_atual(url_do_mes, controlo)
    ultima_resposta = max(respostas_geradas_em.values(), default=0)
    if sozinha and not falta_uma and time.time() - ultima_resposta < ESPERA_ENTRE_PROCURAS_SOZINHA_S:
        return []

    jogos = []
    erros = []
    for url in sorted(fontes, key=lambda fonte: respostas_geradas_em.get(fonte, 0)):
        e_pgn = url.endswith("/pgn")
        try:
            texto, gerada_em = ler_url_com_data(url, "*/*" if e_pgn else "application/json")
            if e_pgn:
                jogos += partidas.jogos_so_no_pgn(texto, jogos)
            else:
                da_fonte = json.loads(texto)["games"]
                jogos += da_fonte if url == url_do_mes else partidas.jogos_recentes_do_ritmo(da_fonte)
        except urllib.error.HTTPError as erro:
            if erro.code != 404:
                erros.append(erro)
            continue
        except (OSError, KeyError, ValueError) as erro:
            erros.append(erro)
            continue
        respostas_geradas_em[url] = gerada_em
        if time.time() - gerada_em < IDADE_DE_RESPOSTA_NOVA_S:
            break
    if len(erros) == len(fontes):
        raise erros[0]
    return jogos


def importar_do_chesscom(utilizador, numero_meses, sozinha):
    nome_no_url = urllib.parse.quote(utilizador.lower())
    try:
        texto = ler_url(f"https://api.chess.com/pub/player/{nome_no_url}/games/archives")
    except urllib.error.HTTPError as erro:
        if erro.code == 404:
            raise ErroParaMostrar(f'O chess.com não conhece o utilizador "{utilizador}".')
        raise

    meses = json.loads(texto)["archives"]
    # No início do mês, o índice pode demorar horas a incluí-lo.
    mes_atual = f"https://api.chess.com/pub/player/{nome_no_url}/games/{time.strftime('%Y/%m', time.gmtime())}"
    if mes_atual not in meses:
        meses.append(mes_atual)
    meses_recentes = meses[-numero_meses:]

    fim_da_ultima = ler_fim_da_ultima_partida(mes_atual.split("/games/")[0])
    encontradas = []
    for url_do_mes in meses_recentes:
        if not url_do_mes.startswith("https://api.chess.com/"):
            continue
        if url_do_mes == mes_atual:
            jogos = ler_mes_atual_do_chesscom(url_do_mes, arquivo.ultimo_controlo_do_chesscom(), sozinha, esta_por_chegar(fim_da_ultima))
        else:
            jogos = ler_mes_do_chesscom(url_do_mes)
        for jogo in jogos:
            partida = partidas.partida_do_chesscom(jogo, utilizador)
            if partida is not None:
                encontradas.append(partida)
    return encontradas, fim_da_ultima


def validar_nome_do_chesscom(nome):
    if not re.fullmatch(r"[A-Za-z0-9_-]{2,40}", nome):
        raise ErroParaMostrar("Esse nome não é do chess.com. Copia-o tal como aparece na partida.")


def ler_mes_com_as_recentes(url_do_mes):
    jogos = json.loads(ler_url(url_do_mes))["games"]
    return jogos + partidas.jogos_so_no_pgn(ler_url(url_do_mes + "/pgn", "*/*"), jogos)


def procurar_de_outro(nome, antes_de=""):
    """As partidas de outra pessoa, um mês de cada vez, a começar no mais recente. Não ficam guardadas."""
    validar_nome_do_chesscom(nome)
    url_dos_meses = f"https://api.chess.com/pub/player/{nome.lower()}/games/"
    mes_atual = time.strftime("%Y/%m", time.gmtime())
    encontradas = []
    try:
        enderecos = json.loads(ler_url(url_dos_meses + "archives"))["archives"]
        meses = {endereco.split("/games/")[1] for endereco in enderecos} | {mes_atual}
        por_ver = sorted((mes for mes in meses if antes_de == "" or mes < antes_de), reverse=True)
        for mes in por_ver[:MESES_VAZIOS_POR_PROCURA]:
            antes_de = mes
            try:
                jogos = ler_mes_com_as_recentes(url_dos_meses + mes) if mes == mes_atual else ler_mes_do_chesscom(url_dos_meses + mes)
            except urllib.error.HTTPError as erro:
                if erro.code != 404:
                    raise
                jogos = []
            convertidas = (partidas.partida_do_chesscom(jogo, nome) for jogo in jogos)
            encontradas = [partida for partida in convertidas if partida is not None]
            if encontradas:
                break
    except urllib.error.HTTPError as erro:
        if erro.code == 404:
            raise ErroParaMostrar(f'O chess.com não conhece o utilizador "{nome}".')
        raise ErroParaMostrar("O site respondeu com o erro {0}. Tenta daqui a bocado.", erro.code)
    except (urllib.error.URLError, TimeoutError):
        raise ErroParaMostrar("Não consegui chegar ao site. Vê a ligação à internet.")
    encontradas.sort(key=lambda partida: partida["data"], reverse=True)
    return {"partidas": encontradas, "antes_de": antes_de, "ha_mais": any(mes < antes_de for mes in por_ver)}


def importar_do_adversario(adversario):
    """Uma partida acabada há pouco já aparece na lista do adversário, que ninguém pediu e por isso não está em cópia."""
    utilizador = arquivo.ler_definicoes()["utilizador_chesscom"]
    if utilizador == "":
        raise ErroParaMostrar("Escreve primeiro o teu nome do chess.com nas Definições.")
    validar_nome_do_chesscom(adversario)

    url_do_mes = f"https://api.chess.com/pub/player/{adversario.lower()}/games/{time.strftime('%Y/%m', time.gmtime())}"
    encontradas = []
    try:
        jogos = ler_mes_com_as_recentes(url_do_mes)
    except urllib.error.HTTPError as erro:
        if erro.code == 404:
            raise ErroParaMostrar(f'O chess.com não tem partidas de "{adversario}" neste mês. Confirma o nome.')
        raise ErroParaMostrar("O site respondeu com o erro {0}. Tenta daqui a bocado.", erro.code)
    except (urllib.error.URLError, TimeoutError):
        raise ErroParaMostrar("Não consegui chegar ao site. Vê a ligação à internet.")
    for jogo in jogos:
        jogadores = {jogo["white"]["username"].lower(), jogo["black"]["username"].lower()}
        partida = partidas.partida_do_chesscom(jogo, utilizador) if utilizador.lower() in jogadores else None
        if partida is not None:
            encontradas.append(partida)
    return arquivo.juntar_novas(encontradas)


def importar_do_lichess(utilizador, numero_partidas):
    nome_no_url = urllib.parse.quote(utilizador)
    opcoes = f"max={numero_partidas}&pgnInJson=true&clocks=true&finished=true"
    url = f"https://lichess.org/api/games/user/{nome_no_url}?{opcoes}"
    try:
        texto = ler_url(url, "application/x-ndjson")
    except urllib.error.HTTPError as erro:
        if erro.code == 404:
            raise ErroParaMostrar(f'O Lichess não conhece o utilizador "{utilizador}".')
        raise

    encontradas = []
    for linha in texto.splitlines():
        if linha.strip() == "":
            continue
        partida = partidas.partida_do_lichess(json.loads(linha), utilizador)
        if partida is not None:
            encontradas.append(partida)
    return encontradas


def confirmar_utilizador(nome, url, site):
    """Um nome mal escrito fica logo recusado, em vez de dar uma lista vazia."""
    try:
        ler_url(url + urllib.parse.quote(nome.lower(), safe=""))
    except urllib.error.HTTPError as erro:
        if erro.code == 404:
            raise ErroParaMostrar('O {0} não conhece o utilizador "{1}". Confirma como se escreve.', site, nome)
        raise ErroParaMostrar("O {0} respondeu com o erro {1}. Tenta daqui a bocado.", site, erro.code)
    except (urllib.error.URLError, TimeoutError):
        raise ErroParaMostrar("Não consegui chegar ao {0}. Vê a ligação à internet.", site)


def guardar_definicoes(novas):
    atuais = arquivo.ler_definicoes()
    sites = (("utilizador_chesscom", "https://api.chess.com/pub/player/", "chess.com"),
             ("utilizador_lichess", "https://lichess.org/api/user/", "Lichess"))
    for campo, url, site in sites:
        nome = str(novas.get(campo, atuais[campo])).strip()
        if nome != "" and nome != atuais[campo]:
            confirmar_utilizador(nome, url, site)
    return arquivo.guardar_definicoes(novas)


def importar(numero_meses, sozinha=False):
    definicoes = arquivo.ler_definicoes()
    utilizador_chesscom = definicoes["utilizador_chesscom"]
    utilizador_lichess = definicoes["utilizador_lichess"]
    if utilizador_chesscom == "" and utilizador_lichess == "":
        raise ErroParaMostrar("Escreve primeiro o teu nome de utilizador nas Definições.")

    encontradas = []
    fim_da_ultima = 0
    try:
        if utilizador_chesscom != "":
            encontradas, fim_da_ultima = importar_do_chesscom(utilizador_chesscom, numero_meses, sozinha)
        if utilizador_lichess != "":
            encontradas += importar_do_lichess(utilizador_lichess, numero_meses * 50)
    except urllib.error.HTTPError as erro:
        raise ErroParaMostrar("O site respondeu com o erro {0}. Tenta daqui a bocado.", erro.code)
    except (urllib.error.URLError, TimeoutError):
        raise ErroParaMostrar("Não consegui chegar ao site. Vê a ligação à internet.")

    resultado = arquivo.juntar_novas(encontradas)
    resultado["vistas_ate"] = max((data for url, data in respostas_geradas_em.items() if not url.endswith("/stats")), default=0)
    resultado["por_chegar"] = fim_da_ultima if esta_por_chegar(fim_da_ultima) else 0
    return resultado


def correr_git(*argumentos, pasta=None, pode_falhar=False):
    ambiente = dict(os.environ, GIT_TERMINAL_PROMPT="0", GIT_EDITOR="true")
    opcoes_windows = {}
    if sys.platform == "win32":
        opcoes_windows["creationflags"] = subprocess.CREATE_NO_WINDOW
    try:
        resultado = subprocess.run(
            ["git", *argumentos], cwd=pasta or PASTA_APP, env=ambiente, capture_output=True,
            text=True, encoding="utf-8", timeout=ESPERA_GIT_S, **opcoes_windows)
    except FileNotFoundError:
        raise ErroParaMostrar("Falta o git neste computador: instala-o a partir de git-scm.com.")
    except subprocess.TimeoutExpired:
        raise ErroParaMostrar("O git demorou demasiado. Vê a ligação à internet.")
    if resultado.returncode != 0 and not pode_falhar:
        raise ErroParaMostrar("O git falhou: {0}", resultado.stderr.strip()[-300:])
    return resultado


def e_um_clone():
    return (PASTA_APP / ".git").exists() and shutil.which("git") is not None


def dizer_versao():
    if not e_um_clone():
        return "sem git"
    return correr_git("log", "-1", "--format=%h de %cs", pode_falhar=True).stdout.strip() or "sem versão"


def procurar_atualizacao():
    """As novidades que estão no GitHub e ainda não chegaram a este computador."""
    if not e_um_clone():
        return {"novidades": []}
    with trinco_git:
        correr_git("fetch", "-q", "origin", RAMO_DA_APP)
        lista = correr_git("log", "--format=%s", f"HEAD..origin/{RAMO_DA_APP}", "--", ".", *FORA_DAS_ATUALIZACOES).stdout
    return {"novidades": lista.splitlines()}


def atualizar():
    """O mesmo que um git pull, seguido de um servidor novo que toma o lugar deste."""
    with trinco_git:
        correr_git("fetch", "-q", "origin", RAMO_DA_APP)
        juncao = correr_git("merge", "--ff-only", f"origin/{RAMO_DA_APP}", pode_falhar=True)
    if juncao.returncode != 0:
        raise ErroParaMostrar("Não consegui atualizar, porque há ficheiros da app alterados neste computador. "
                              "Vê no README a parte \"If the update fails\".")
    arrancar_outro_servidor()
    return {}


def arrancar_outro_servidor():
    opcoes_windows = {}
    if sys.platform == "win32":
        opcoes_windows["creationflags"] = subprocess.CREATE_NO_WINDOW
    subprocess.Popen([sys.executable, str(PASTA_APP / "servidor.py"), "--reiniciar"], cwd=PASTA_APP,
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **opcoes_windows)


def git_dos_dados(*argumentos, pode_falhar=False):
    return correr_git(*argumentos, pasta=PASTA_DADOS.parent, pode_falhar=pode_falhar)


def ler_versao_em_conflito(numero_versao, ficheiro):
    resultado = git_dos_dados("show", f":{numero_versao}:{ficheiro}", pode_falhar=True)
    if resultado.returncode != 0:
        return None
    return json.loads(resultado.stdout)


def resolver_conflitos():
    """Junta os dois lados de cada partida alterada nos dois computadores."""
    lista = git_dos_dados("diff", "--name-only", "--diff-filter=U").stdout.splitlines()
    for ficheiro in lista:
        if not ficheiro.startswith("dados/"):
            git_dos_dados("merge", "--abort")
            raise ErroParaMostrar("O ficheiro {0} mudou nos dois computadores. Resolve-o à mão com o git.", ficheiro)
    for ficheiro in lista:
        deste_pc = ler_versao_em_conflito(2, ficheiro)
        do_github = ler_versao_em_conflito(3, ficheiro)
        if ficheiro.startswith("dados/partidas/"):
            junta = partidas.fundir_partidas(deste_pc, do_github)
        else:
            junta = partidas.fundir_definicoes(deste_pc, do_github)
        partidas.escrever_json(PASTA_DADOS.parent / ficheiro, junta)
        git_dos_dados("add", "--", ficheiro)
    git_dos_dados("commit", "--no-edit")


def pode_sincronizar():
    """Só há onde guardar as partidas quando estão noutro repositório, que tem de ser do próprio e privado."""
    repositorio = PASTA_DADOS.parent
    return repositorio != PASTA_APP and (repositorio / ".git").exists()


def sincronizar():
    if not pode_sincronizar():
        raise ErroParaMostrar("Este computador não tem um repositório para as partidas.")
    with trinco_git, arquivo.trinco:
        git_dos_dados("add", "--", "dados")
        ha_alteracoes = git_dos_dados("diff", "--cached", "--quiet", pode_falhar=True).returncode != 0
        if ha_alteracoes:
            git_dos_dados("commit", "-m", f"Dados: sincronização de {socket.gethostname()}")

        ramo = git_dos_dados("branch", "--show-current").stdout.strip()
        ramo_no_github = git_dos_dados("ls-remote", "--heads", "origin", ramo).stdout.strip()
        if ramo_no_github != "":
            git_dos_dados("fetch", "origin", ramo)
            juncao = git_dos_dados("merge", "--no-edit", "FETCH_HEAD", pode_falhar=True)
            if juncao.returncode != 0:
                ha_conflitos = git_dos_dados("diff", "--name-only", "--diff-filter=U").stdout.strip() != ""
                if not ha_conflitos:
                    raise ErroParaMostrar("O git não conseguiu juntar: {0}", juncao.stderr.strip()[-300:])
                resolver_conflitos()
        git_dos_dados("push", "origin", f"HEAD:{ramo}")
    return {}


class Pedido(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, formato, *argumentos):
        pass

    def responder(self, codigo, corpo, tipo="application/json; charset=utf-8"):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(corpo)

    def responder_json(self, dados, codigo=200):
        self.responder(codigo, json.dumps(dados, ensure_ascii=False).encode("utf-8"))

    def pedido_vem_da_app(self):
        """Impede que outros sites abertos no browser falem com este servidor."""
        host_aceite = self.headers.get("Host") in HOSTS_ACEITES
        origem = self.headers.get("Origin")
        origem_aceite = origem is None or origem in ORIGENS_ACEITES
        return host_aceite and origem_aceite

    def ler_corpo(self):
        tamanho = int(self.headers.get("Content-Length", "0"))
        if tamanho > TAMANHO_MAXIMO_PEDIDO:
            raise ErroParaMostrar("Pedido demasiado grande.")
        if tamanho == 0:
            return {}
        return json.loads(self.rfile.read(tamanho))

    def tratar(self, funcao):
        global segundos_sem_contacto
        segundos_sem_contacto = 0
        if not self.pedido_vem_da_app():
            self.responder_json({"erro": "Pedido recusado."}, 403)
            return
        try:
            funcao()
        except ErroParaMostrar as erro:
            self.responder_json({"erro": erro.mensagem, "valores": erro.valores}, 400)
        except KeyError:
            self.responder_json({"erro": "Essa partida não existe."}, 404)
        except (ConnectionError, BrokenPipeError):
            pass
        except Exception as erro:
            self.responder_json({"erro": "Erro no servidor: {0}", "valores": [str(erro)]}, 500)

    def do_GET(self):
        self.tratar(self.responder_get)

    def do_POST(self):
        self.tratar(self.responder_post)

    def do_PATCH(self):
        self.tratar(self.responder_patch)

    def responder_get(self):
        caminho = urllib.parse.urlparse(self.path).path
        if caminho == "/api/vivo":
            self.responder_json({"app": "desforra", "versao": versao_dos_ficheiros(),
                                 "versao_ao_arrancar": VERSAO_AO_ARRANCAR})
        elif caminho == "/api/partidas":
            self.responder_json(arquivo.ler_todas())
        elif caminho == "/api/definicoes":
            self.responder_json(arquivo.ler_definicoes())
        elif caminho == "/api/sobre":
            self.responder_json({"versao": dizer_versao(), "sistema": f"{platform.system()} {platform.release()}",
                                 "pode_sincronizar": pode_sincronizar()})
        elif caminho == "/api/atualizacao":
            self.responder_json(procurar_atualizacao())
        else:
            self.responder_ficheiro(caminho)

    def responder_post(self):
        corpo = self.ler_corpo()
        if self.path == "/api/importar":
            self.responder_json(importar(max(1, min(int(corpo.get("meses", 2)), 24)), bool(corpo.get("sozinha", False))))
        elif self.path == "/api/adversario":
            self.responder_json(importar_do_adversario(str(corpo.get("nome", "")).strip()))
        elif self.path == "/api/outros":
            self.responder_json(procurar_de_outro(str(corpo.get("nome", "")).strip(), str(corpo.get("antes_de", ""))))
        elif self.path == "/api/pgn":
            partida = partidas.partida_de_pgn(corpo["pgn"], corpo["cor_minha"])
            arquivo.juntar_novas([partida])
            self.responder_json(arquivo.ler(partida["id"]))
        elif self.path == "/api/definicoes":
            self.responder_json(guardar_definicoes(corpo))
        elif self.path == "/api/fechar":
            self.responder_json({})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
        elif self.path == "/api/atualizar":
            self.responder_json(atualizar())
        elif self.path == "/api/sincronizar":
            self.responder_json(sincronizar())
        else:
            self.responder_json({"erro": "Não existe."}, 404)

    def responder_patch(self):
        inicio = "/api/partidas/"
        if not self.path.startswith(inicio):
            self.responder_json({"erro": "Não existe."}, 404)
            return
        identificador = self.path[len(inicio):]
        self.responder_json(arquivo.alterar(identificador, self.ler_corpo()))

    def responder_ficheiro(self, caminho):
        if caminho == "/":
            caminho = "/index.html"
        peca = re.fullmatch(r"/pecas/([wb][KQRBNP])\.svg", caminho)
        peca_propria = PASTA_DADOS / "pecas" / f"{peca[1]}.png" if peca else None
        if peca_propria is not None and peca_propria.is_file():
            self.responder(200, peca_propria.read_bytes(), "image/png")
            return
        ficheiro = (PASTA_WEB / urllib.parse.unquote(caminho).lstrip("/")).resolve()
        esta_dentro_da_pasta = ficheiro.is_relative_to(PASTA_WEB)
        if not esta_dentro_da_pasta or not ficheiro.is_file():
            self.responder_json({"erro": "Não existe."}, 404)
            return
        tipos = {".js": "text/javascript; charset=utf-8", ".wasm": "application/wasm",
                 ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                 ".wav": "audio/wav", ".svg": "image/svg+xml"}
        tipo = tipos.get(ficheiro.suffix) or mimetypes.guess_type(ficheiro.name)[0]
        self.responder(200, ficheiro.read_bytes(), tipo or "application/octet-stream")


class Servidor(ThreadingHTTPServer):
    """A página pede dezenas de ficheiros ao mesmo tempo; com a fila normal (5) perdiam-se pedidos."""
    request_queue_size = 128
    daemon_threads = True


def app_ja_esta_a_correr():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORTA}/api/vivo", timeout=2) as resposta:
            estado = json.loads(resposta.read())
    except (OSError, ValueError):
        return False
    if estado.get("app") != "desforra":
        return False
    if estado.get("versao") == estado.get("versao_ao_arrancar"):
        return True
    return not fechar_servidor_antigo()


def fechar_servidor_antigo():
    """O servidor aberto ainda tem o código anterior: pede-lhe para sair e espera."""
    endereco = f"http://127.0.0.1:{PORTA}/api/fechar"
    try:
        urllib.request.urlopen(endereco, data=b"{}", timeout=2).close()
    except OSError:
        return False
    time.sleep(1.5)
    return True


def procurar_browser():
    """Procura um browser que saiba abrir a página numa janela só dela."""
    if sys.platform == "win32":
        pastas = [os.environ.get("ProgramFiles", ""), os.environ.get("ProgramFiles(x86)", ""),
                  os.environ.get("LOCALAPPDATA", "")]
        programas = [r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe"]
        for programa in programas:
            for pasta in pastas:
                caminho = Path(pasta) / programa
                if pasta != "" and caminho.is_file():
                    return str(caminho)
        return None
    for nome in ("google-chrome", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"):
        caminho = shutil.which(nome)
        if caminho is not None:
            return caminho
    return None


def abrir_janela():
    endereco = f"http://127.0.0.1:{PORTA}/"
    browser = procurar_browser()
    if browser is None:
        webbrowser.open(endereco)
        return
    subprocess.Popen([browser, f"--app={endereco}"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def fechar_quando_nao_ha_pagina(servidor):
    """A página dá sinal de vida; sem ela aberta, o servidor desliga-se sozinho."""
    global segundos_sem_contacto
    while segundos_sem_contacto < SEGUNDOS_SEM_PAGINA_ATE_FECHAR:
        time.sleep(5)
        segundos_sem_contacto += 5
    servidor.shutdown()


def main():
    esta_a_reiniciar = "--reiniciar" in sys.argv
    abre_janela = "--sem-janela" not in sys.argv and not esta_a_reiniciar
    if app_ja_esta_a_correr():
        if abre_janela:
            abrir_janela()
        return
    servidor = Servidor(("127.0.0.1", PORTA), Pedido)
    if abre_janela:
        abrir_janela()
    if abre_janela or esta_a_reiniciar:
        threading.Thread(target=fechar_quando_nao_ha_pagina, args=(servidor,), daemon=True).start()
    servidor.serve_forever()
    servidor.server_close()


if __name__ == "__main__":
    main()
