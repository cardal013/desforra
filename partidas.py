"""Formato das partidas e a pasta onde ficam guardadas (um ficheiro JSON por partida)."""
import calendar
import hashlib
import json
import os
import re
import threading
import time
from pathlib import Path

DEFINICOES_INICIAIS = {"utilizador_chesscom": "", "utilizador_lichess": "", "idioma": "", "alteradas_em": 0}
# As partidas do chess.com acabadas até aqui foram guardadas com o número do endereço.
# As seguintes usam o uuid, o único identificador que vem na lista e no PGN do mês.
FIM_DOS_NUMEROS_CHESSCOM = 1798137046
EMPATES_CHESSCOM = {"agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"}
MOTIVOS = {
    "checkmated": "xeque-mate", "mate": "xeque-mate", "resigned": "desistência", "resign": "desistência",
    "timeout": "tempo", "outoftime": "tempo", "abandoned": "abandono", "agreed": "acordo", "draw": "acordo",
    "repetition": "repetição", "stalemate": "rei afogado", "insufficient": "material insuficiente",
    "50move": "50 jogadas", "timevsinsufficient": "tempo contra material insuficiente",
}


FINS_NO_PGN = [
    ("checkmate", "checkmated"), ("resignation", "resigned"), ("on time", "timeout"), ("abandoned", "abandoned"),
    ("agreement", "agreed"), ("repetition", "repetition"), ("stalemate", "stalemate"),
    ("timeout vs insufficient", "timevsinsufficient"), ("insufficient", "insufficient"), ("50", "50move"),
]


def agora_ms():
    return int(time.time() * 1000)


def escrever_json(caminho, dados):
    """Escreve num ficheiro ao lado e troca no fim, para nunca ficar um ficheiro a meio."""
    caminho.parent.mkdir(parents=True, exist_ok=True)
    provisorio = caminho.with_suffix(".tmp")
    texto = json.dumps(dados, ensure_ascii=False, indent=1, sort_keys=True)
    provisorio.write_text(texto + "\n", encoding="utf-8", newline="\n")
    os.replace(provisorio, caminho)


def nova_partida(identificador, origem, pgn, data_s, cor_minha, resultado):
    return {
        "id": identificador, "origem": origem, "url": "", "pgn": pgn, "data": data_s,
        "ritmo": "", "controlo": "", "motivo": "",
        "conta_para_rating": None,  # None enquanto não se sabe: o PGN do chess.com não o diz
        "brancas": {"nome": "Brancas", "rating": None}, "pretas": {"nome": "Pretas", "rating": None},
        "cor_minha": cor_minha, "resultado": resultado,
        "nome": "", "favorita": False, "pasta": "", "organizada_em": 0,
        "analise": None, "treino": {},
    }


def resultado_para(cor_minha, resultado_pgn):
    if resultado_pgn == "1/2-1/2":
        return "empate"
    if resultado_pgn not in ("1-0", "0-1"):
        return "desconhecido"
    cor_que_ganhou = "brancas" if resultado_pgn == "1-0" else "pretas"
    return "vitoria" if cor_que_ganhou == cor_minha else "derrota"


def partida_do_chesscom(jogo, utilizador):
    if jogo.get("rules") != "chess" or not jogo.get("pgn"):
        return None
    jogador_brancas = jogo["white"]
    jogador_pretas = jogo["black"]
    joguei_de_brancas = jogador_brancas["username"].lower() == utilizador.lower()

    if joguei_de_brancas:
        cor_minha, meu_fim, fim_adversario = "brancas", jogador_brancas["result"], jogador_pretas["result"]
    else:
        cor_minha, meu_fim, fim_adversario = "pretas", jogador_pretas["result"], jogador_brancas["result"]

    if meu_fim == "win":
        resultado, motivo = "vitoria", fim_adversario
    elif meu_fim in EMPATES_CHESSCOM:
        resultado, motivo = "empate", meu_fim
    else:
        resultado, motivo = "derrota", meu_fim

    numero_no_endereco = jogo["url"].rsplit("/", 1)[-1]
    codigo = jogo["uuid"] if jogo["end_time"] > FIM_DOS_NUMEROS_CHESSCOM else numero_no_endereco
    identificador = "chesscom-" + re.sub(r"[^A-Za-z0-9]", "", codigo)
    partida = nova_partida(identificador, "chess.com", jogo["pgn"], jogo["end_time"], cor_minha, resultado)
    partida["url"] = jogo["url"]
    partida["ritmo"] = jogo["time_class"]
    partida["controlo"] = jogo["time_control"]
    partida["conta_para_rating"] = jogo.get("rated")
    partida["motivo"] = MOTIVOS.get(motivo, "")
    partida["brancas"] = {"nome": jogador_brancas["username"], "rating": jogador_brancas["rating"]}
    partida["pretas"] = {"nome": jogador_pretas["username"], "rating": jogador_pretas["rating"]}
    return partida


def ritmo_do_chesscom(controlo):
    if "/" in controlo:
        return "daily"
    base, _, incremento = controlo.partition("+")
    segundos_previstos = int(base) + 40 * int(incremento or 0)
    if segundos_previstos < 180:
        return "bullet"
    return "blitz" if segundos_previstos < 600 else "rapid"


def ler_etiquetas(pgn):
    return dict(re.findall(r'^\[(\w+) "(.*)"\]\s*$', pgn, re.MULTILINE))


def jogo_do_pgn_do_chesscom(pgn):
    """Põe uma partida do PGN no formato da lista do chess.com."""
    etiquetas = ler_etiquetas(pgn)
    fim = next((codigo for texto, codigo in FINS_NO_PGN if texto in etiquetas["Termination"]), "")
    resultados = {"1-0": ("win", fim), "0-1": (fim, "win")}
    fim_brancas, fim_pretas = resultados.get(etiquetas["Result"], (fim, fim))
    return {
        "url": etiquetas["Link"],
        "uuid": etiquetas["Link"].rsplit("/", 1)[-1],
        "pgn": pgn.strip() + "\n",
        "rules": "outras" if "Variant" in etiquetas else "chess",
        "end_time": calendar.timegm(time.strptime(etiquetas["EndDate"] + etiquetas["EndTime"], "%Y.%m.%d%H:%M:%S")),
        "time_class": ritmo_do_chesscom(etiquetas["TimeControl"]),
        "time_control": etiquetas["TimeControl"],
        "white": {"username": etiquetas["White"], "rating": int(etiquetas["WhiteElo"]), "result": fim_brancas},
        "black": {"username": etiquetas["Black"], "rating": int(etiquetas["BlackElo"]), "result": fim_pretas},
    }


def jogos_so_no_pgn(texto, jogos_da_lista):
    """As partidas acabadas há pouco, que o PGN do mês costuma mostrar antes da lista."""
    ja_na_lista = {jogo["uuid"] for jogo in jogos_da_lista}
    # Às partidas antigas podem faltar etiquetas, por isso só se leem as recentes.
    primeiro_dia = time.strftime("%Y.%m.%d", time.gmtime(FIM_DOS_NUMEROS_CHESSCOM))
    pgns = re.split(r"\n\s*\n(?=\[Event )", texto)
    recentes = [pgn for pgn in pgns if ler_etiquetas(pgn).get("EndDate", "") >= primeiro_dia]
    jogos = [jogo_do_pgn_do_chesscom(pgn) for pgn in recentes]
    return [jogo for jogo in jogos if jogo["end_time"] > FIM_DOS_NUMEROS_CHESSCOM and jogo["uuid"] not in ja_na_lista]


def jogos_recentes_do_ritmo(jogos):
    """A lista por ritmo traz as partidas de sempre e sem uuid, que só vem no Link do PGN."""
    recentes = [jogo for jogo in jogos if jogo["end_time"] > FIM_DOS_NUMEROS_CHESSCOM]
    return [{**jogo, "uuid": ler_etiquetas(jogo["pgn"])["Link"].rsplit("/", 1)[-1]} for jogo in recentes]


def jogador_do_lichess(dados):
    if "user" in dados:
        nome = dados["user"]["name"]
    elif "aiLevel" in dados:
        nome = f"Stockfish nível {dados['aiLevel']}"
    else:
        nome = "Anónimo"
    return {"nome": nome, "rating": dados.get("rating")}


def partida_do_lichess(jogo, utilizador):
    if jogo.get("variant") != "standard" or not jogo.get("pgn"):
        return None
    brancas = jogador_do_lichess(jogo["players"]["white"])
    pretas = jogador_do_lichess(jogo["players"]["black"])
    cor_minha = "brancas" if brancas["nome"].lower() == utilizador.lower() else "pretas"

    vencedor = jogo.get("winner")
    if vencedor is None:
        resultado = "empate"
    else:
        cor_que_ganhou = "brancas" if vencedor == "white" else "pretas"
        resultado = "vitoria" if cor_que_ganhou == cor_minha else "derrota"

    data_s = jogo["lastMoveAt"] // 1000
    partida = nova_partida("lichess-" + jogo["id"], "lichess", jogo["pgn"], data_s, cor_minha, resultado)
    partida["url"] = "https://lichess.org/" + jogo["id"]
    partida["ritmo"] = "daily" if jogo["speed"] == "correspondence" else jogo["speed"]
    if "clock" in jogo:
        partida["controlo"] = f"{jogo['clock']['initial']}+{jogo['clock']['increment']}"
    partida["conta_para_rating"] = jogo.get("rated")
    partida["motivo"] = MOTIVOS.get(jogo.get("status"), "")
    partida["brancas"] = brancas
    partida["pretas"] = pretas
    return partida


def partida_de_pgn(pgn, cor_minha):
    if cor_minha not in ("brancas", "pretas"):
        raise ValueError("cor inválida")
    etiquetas = ler_etiquetas(pgn)
    try:
        data_s = calendar.timegm(time.strptime(etiquetas.get("Date", ""), "%Y.%m.%d"))
    except ValueError:
        data_s = int(time.time())

    identificador = "pgn-" + hashlib.sha1(pgn.strip().encode("utf-8")).hexdigest()[:16]
    resultado = resultado_para(cor_minha, etiquetas.get("Result", "*"))
    partida = nova_partida(identificador, "pgn", pgn, data_s, cor_minha, resultado)
    partida["controlo"] = etiquetas.get("TimeControl", "")
    for lado, etiqueta in (("brancas", "White"), ("pretas", "Black")):
        rating = etiquetas.get(etiqueta + "Elo", "")
        partida[lado] = {
            "nome": etiquetas.get(etiqueta) or partida[lado]["nome"],
            "rating": int(rating) if rating.isdigit() else None,
        }
    return partida


def mesma_partida(uma, outra):
    campos = ("origem", "data", "brancas", "pretas")
    return uma["origem"] == "chess.com" and all(uma[campo] == outra[campo] for campo in campos)


def fundir_partidas(uma, outra):
    """Junta duas versões da mesma partida, sem perder o que foi feito em cada computador."""
    if uma is None:
        return outra
    if outra is None:
        return uma
    junta = dict(uma)
    if junta.get("conta_para_rating") is None:
        junta["conta_para_rating"] = outra.get("conta_para_rating")

    if outra["organizada_em"] > uma["organizada_em"]:
        for campo in ("favorita", "pasta", "organizada_em"):
            junta[campo] = outra[campo]
        junta["nome"] = outra.get("nome", "")

    versao_uma = uma["analise"]["versao"] if uma["analise"] else 0
    versao_outra = outra["analise"]["versao"] if outra["analise"] else 0
    if versao_outra > versao_uma:
        junta["analise"] = outra["analise"]

    treino = dict(uma["treino"])
    for jogada, progresso in outra["treino"].items():
        ainda_nao_existe = jogada not in treino
        if ainda_nao_existe or progresso["visto_em"] > treino[jogada]["visto_em"]:
            treino[jogada] = progresso
    junta["treino"] = treino
    return junta


def fundir_definicoes(umas, outras):
    if umas is None:
        return outras
    if outras is None:
        return umas
    return outras if outras["alteradas_em"] > umas["alteradas_em"] else umas


class Arquivo:
    """Guarda as partidas em dados/partidas/ e mantém-nas em memória para a lista abrir depressa."""

    def __init__(self, pasta):
        self.pasta_partidas = Path(pasta) / "partidas"
        self.ficheiro_definicoes = Path(pasta) / "definicoes.json"
        self.trinco = threading.RLock()
        self.em_memoria = {}
        self.data_ficheiros = {}

    def caminho(self, identificador):
        if not re.fullmatch(r"[A-Za-z0-9-]{1,80}", identificador):
            raise KeyError(identificador)
        return self.pasta_partidas / f"{identificador}.json"

    def ler(self, identificador):
        caminho = self.caminho(identificador)
        with self.trinco:
            if not caminho.is_file():
                raise KeyError(identificador)
            data = caminho.stat().st_mtime_ns
            if self.data_ficheiros.get(identificador) != data:
                partida = json.loads(caminho.read_text(encoding="utf-8"))
                partida.setdefault("nome", "")  # as primeiras partidas foram guardadas sem nome
                partida.setdefault("conta_para_rating", None)
                self.em_memoria[identificador] = partida
                self.data_ficheiros[identificador] = data
            return self.em_memoria[identificador]

    def ler_todas(self):
        with self.trinco:
            todas = [self.ler(caminho.stem) for caminho in self.pasta_partidas.glob("*.json")]
        todas.sort(key=lambda partida: partida["data"], reverse=True)
        return todas

    def juntar_novas(self, encontradas):
        novas = []
        completadas = 0
        with self.trinco:
            guardadas = {partida["data"]: partida for partida in self.ler_todas()}
            for partida in encontradas:
                caminho = self.caminho(partida["id"])
                guardada = guardadas.get(partida["data"])
                if caminho.exists():
                    completadas += self.completar(partida["id"], partida)
                elif guardada is not None and mesma_partida(guardada, partida):
                    completadas += self.completar(guardada["id"], partida)
                else:
                    escrever_json(caminho, partida)
                    novas.append(partida["id"])
        return {"novas": novas, "completadas": completadas, "encontradas": len(encontradas)}

    def completar(self, identificador, partida):
        """O endereço com o número e se conta para rating só vêm na lista do mês, que chega depois do PGN."""
        guardada = self.ler(identificador)
        mudancas = {}
        numero = partida["url"].rsplit("/", 1)[-1]
        if numero.isdigit() and guardada["url"] != partida["url"]:
            mudancas["url"] = partida["url"]
        if partida["conta_para_rating"] not in (None, guardada["conta_para_rating"]):
            mudancas["conta_para_rating"] = partida["conta_para_rating"]
        if mudancas:
            escrever_json(self.caminho(identificador), {**guardada, **mudancas})
        return bool(mudancas)

    def alterar(self, identificador, mudancas):
        with self.trinco:
            partida = dict(self.ler(identificador))
            if "favorita" in mudancas or "pasta" in mudancas or "nome" in mudancas:
                partida["nome"] = str(mudancas.get("nome", partida["nome"])).strip()[:80]
                partida["favorita"] = bool(mudancas.get("favorita", partida["favorita"]))
                partida["pasta"] = str(mudancas.get("pasta", partida["pasta"])).strip()[:60]
                partida["organizada_em"] = agora_ms()
            if "analise" in mudancas:
                partida["analise"] = mudancas["analise"]
            if "treino" in mudancas:
                partida["treino"] = {**partida["treino"], **mudancas["treino"]}
            escrever_json(self.caminho(identificador), partida)
            return partida

    def ultimo_controlo_do_chesscom(self):
        controlos = (partida["controlo"] for partida in self.ler_todas() if partida["origem"] == "chess.com")
        return next(controlos, "")

    def data_da_ultima_do_chesscom(self):
        return max((partida["data"] for partida in self.ler_todas() if partida["origem"] == "chess.com"), default=0)

    def ler_definicoes(self):
        definicoes = dict(DEFINICOES_INICIAIS)
        if self.ficheiro_definicoes.is_file():
            definicoes.update(json.loads(self.ficheiro_definicoes.read_text(encoding="utf-8")))
        return definicoes

    def guardar_definicoes(self, novas):
        with self.trinco:
            definicoes = self.ler_definicoes()
            for campo in ("utilizador_chesscom", "utilizador_lichess", "idioma"):
                if campo in novas:
                    definicoes[campo] = str(novas[campo]).strip()
            definicoes["alteradas_em"] = agora_ms()
            escrever_json(self.ficheiro_definicoes, definicoes)
        return definicoes
