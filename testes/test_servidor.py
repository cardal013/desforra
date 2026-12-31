"""Testa o formato das partidas e a sincronização entre dois computadores a fingir."""
import json
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

PASTA_APP = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PASTA_APP))
import partidas
import servidor

JOGO_CHESSCOM = {
    "url": "https://www.chess.com/game/live/123", "uuid": "aa-bb", "pgn": "1. e4 *", "rules": "chess", "end_time": 1700000000,
    "time_class": "blitz", "time_control": "180", "white": {"username": "Outro", "rating": 900, "result": "win"},
    "black": {"username": "Eu", "rating": 950, "result": "timeout"},
}


PGN_CHESSCOM = """[Event "Live Chess"]
[White "Eu"]
[Black "Outro"]
[Result "1-0"]
[WhiteElo "408"]
[BlackElo "124"]
[TimeControl "120+1"]
[Termination "Eu won by checkmate"]
[EndDate "2026.12.25"]
[EndTime "18:47:35"]
[Link "https://www.chess.com/game/live/aa-bb"]

1. e4 1-0
"""


def git(pasta, *argumentos):
    return subprocess.run(["git", *argumentos], cwd=pasta, check=True, capture_output=True, text=True, encoding="utf-8").stdout


class TestePartidas(unittest.TestCase):
    def test_partida_do_chesscom(self):
        partida = partidas.partida_do_chesscom(JOGO_CHESSCOM, "eu")
        self.assertEqual((partida["id"], partida["cor_minha"]), ("chesscom-123", "pretas"))
        self.assertEqual((partida["resultado"], partida["motivo"]), ("derrota", "tempo"))

    def test_partida_do_pgn_nao_se_repete_quando_chega_a_lista(self):
        [do_pgn] = partidas.jogos_so_no_pgn(PGN_CHESSCOM, [])
        self.assertEqual(partidas.jogos_so_no_pgn(PGN_CHESSCOM, [do_pgn]), [])
        self.assertEqual((do_pgn["time_class"], do_pgn["black"]["result"]), ("bullet", "checkmated"))
        da_lista = {**do_pgn, "url": "https://www.chess.com/game/live/456", "rated": False}
        antiga = {**partidas.partida_do_chesscom(da_lista, "eu"), "id": "chesscom-456"}
        with tempfile.TemporaryDirectory() as pasta:
            arquivo = partidas.Arquivo(pasta)
            self.assertEqual(arquivo.juntar_novas([partidas.partida_do_chesscom(do_pgn, "eu")])["novas"], ["chesscom-aabb"])
            self.assertEqual(arquivo.juntar_novas([partidas.partida_do_chesscom(da_lista, "eu"), antiga])["novas"], [])
            [guardada] = arquivo.ler_todas()
        self.assertEqual((guardada["url"], guardada["resultado"]), (da_lista["url"], "vitoria"))
        self.assertIs(guardada["conta_para_rating"], False)

    def test_variantes_ficam_de_fora(self):
        self.assertIsNone(partidas.partida_do_chesscom({**JOGO_CHESSCOM, "rules": "chess960"}, "eu"))

    def test_identificador_nao_sai_da_pasta(self):
        arquivo = partidas.Arquivo(tempfile.gettempdir())
        with self.assertRaises(KeyError):
            arquivo.ler("../../segredo")


class TesteMesAtual(unittest.TestCase):
    MES = "https://api.chess.com/pub/player/eu/games/2026/12"
    RITMO = "https://api.chess.com/pub/player/eu/games/live/300/0"

    def setUp(self):
        servidor.respostas_geradas_em.clear()
        self.pedidos = []
        self.idades = {}
        self.jogos_do_ritmo = [
            {"end_time": 1798383269, "pgn": '[Link "https://www.chess.com/game/live/nova"]'},
            {"end_time": 1700000000, "pgn": ""},
        ]

    def responder(self, url, tipo_aceite="application/json"):
        self.pedidos.append(url)
        if self.idades[url] is None:
            raise OSError
        texto = "" if url.endswith("/pgn") else json.dumps({"games": self.jogos_do_ritmo if url == self.RITMO else []})
        return texto, time.time() - self.idades[url]

    def ler(self, sozinha=False, falta_uma=False):
        self.pedidos.clear()
        with mock.patch.object(servidor, "ler_url_com_data", self.responder):
            return servidor.ler_mes_atual_do_chesscom(self.MES, "300", sozinha, falta_uma)

    def test_lista_do_mes_parada_passa_ao_ritmo(self):
        self.idades = {self.MES: 900, self.MES + "/pgn": 900, self.RITMO: 1}
        self.assertEqual([jogo["uuid"] for jogo in self.ler()], ["nova"])

    def test_para_na_primeira_resposta_nova_e_poupa_as_outras(self):
        self.idades = {self.MES: 1, self.MES + "/pgn": 1}
        self.ler()
        self.assertEqual(self.pedidos, [self.MES])
        self.assertEqual(self.ler(sozinha=True), [])
        self.assertEqual(self.pedidos, [])
        self.ler()
        self.assertEqual(self.pedidos, [self.MES + "/pgn"])

    def test_sozinha_nao_espera_quando_falta_uma_partida(self):
        self.idades = {self.MES: 1, self.MES + "/pgn": 1}
        self.ler()
        self.assertEqual(self.ler(sozinha=True), [])
        self.assertEqual(self.pedidos, [])
        self.ler(sozinha=True, falta_uma=True)
        self.assertEqual(self.pedidos, [self.MES + "/pgn"])

    def test_estatisticas_dizem_quando_acabou_a_ultima(self):
        texto = json.dumps({"chess_blitz": {"last": {"date": 200}}, "chess_rapid": {"last": {"date": 100}}, "fide": 0})
        with mock.patch.object(servidor, "ler_url_com_data", return_value=(texto, 1)):
            self.assertEqual(servidor.ler_fim_da_ultima_partida("https://api.chess.com/pub/player/eu"), 200)
        with mock.patch.object(servidor, "ler_url_com_data", side_effect=OSError):
            self.assertEqual(servidor.ler_fim_da_ultima_partida("https://api.chess.com/pub/player/eu"), 0)

    def test_so_ha_erro_quando_falham_todas(self):
        self.idades = {self.MES: None, self.MES + "/pgn": None, self.RITMO: 1}
        self.assertEqual(len(self.ler()), 1)
        self.idades = dict.fromkeys([self.MES, self.MES + "/pgn", self.RITMO, self.RITMO + "/pgn"])
        with self.assertRaises(OSError):
            self.ler()


class TesteAdversario(unittest.TestCase):
    def test_so_entram_as_partidas_contra_mim(self):
        minha = JOGO_CHESSCOM
        de_outros = {**JOGO_CHESSCOM, "uuid": "outra", "white": {**JOGO_CHESSCOM["white"], "username": "A"}, "black": {**JOGO_CHESSCOM["black"], "username": "B"}}
        with tempfile.TemporaryDirectory() as pasta:
            arquivo = partidas.Arquivo(pasta)
            arquivo.guardar_definicoes({"utilizador_chesscom": "eu"})
            respostas = [json.dumps({"games": [minha, de_outros]}), ""]
            with mock.patch.object(servidor, "arquivo", arquivo), mock.patch.object(servidor, "ler_url", side_effect=respostas):
                self.assertEqual(len(servidor.importar_do_adversario("Outro")["novas"]), 1)
            with mock.patch.object(servidor, "arquivo", arquivo), self.assertRaises(servidor.ErroParaMostrar):
                servidor.importar_do_adversario("../outro")


class TesteDeOutro(unittest.TestCase):
    MESES = "https://api.chess.com/pub/player/outro/games/"

    def procurar(self, *argumentos):
        respostas = {
            "archives": {"archives": [self.MESES + "2023/10", self.MESES + "2023/11", self.MESES + "2023/12"]},
            "2023/12": {"games": [{**JOGO_CHESSCOM, "rules": "chess960"}]},
            "2023/11": {"games": [JOGO_CHESSCOM, {**JOGO_CHESSCOM, "url": "x/456", "end_time": 1700000500}]},
            "2023/10": {"games": []},
        }

        def responder(url, tipo_aceite="application/json"):
            mes = url[len(self.MESES):]
            if mes not in respostas:
                raise urllib.error.HTTPError(url, 404, "", {}, None)
            return json.dumps(respostas[mes])

        with mock.patch.object(servidor, "ler_url", responder):
            return servidor.procurar_de_outro(*argumentos)

    def test_da_o_mes_mais_recente_com_partidas(self):
        resultado = self.procurar("Outro")
        self.assertEqual([partida["id"] for partida in resultado["partidas"]], ["chesscom-456", "chesscom-123"])
        self.assertEqual((resultado["partidas"][0]["cor_minha"], resultado["antes_de"], resultado["ha_mais"]), ("brancas", "2023/11", True))
        mais_antigas = self.procurar("Outro", "2023/11")
        self.assertEqual((mais_antigas["partidas"], mais_antigas["ha_mais"]), ([], False))

    def test_nome_que_nao_existe(self):
        for nome in ("ninguem", "../outro"):
            with self.assertRaises(servidor.ErroParaMostrar):
                self.procurar(nome)


class TesteSincronizar(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(tempfile.mkdtemp())
        git(self.pasta, "init", "-q", "--bare", "-b", "xadrez", "github")
        self.computadores = [self.criar_computador("torre"), self.criar_computador("portatil")]

    def tearDown(self):
        shutil.rmtree(self.pasta, onexc=self.apagar_so_de_leitura)

    def apagar_so_de_leitura(self, funcao, caminho, erro):
        Path(caminho).chmod(0o700)
        funcao(caminho)

    def criar_computador(self, nome):
        git(self.pasta, "clone", "-q", "github", nome)
        pasta = self.pasta / nome
        git(pasta, "config", "user.name", nome)
        git(pasta, "config", "user.email", f"{nome}@teste.invalid")
        git(pasta, "checkout", "-q", "-B", "xadrez")
        if nome == "torre":
            (pasta / "web").mkdir()
            (pasta / "web" / "index.html").write_text("a")
            (pasta / "servidor.py").write_text("a")
            (pasta / "dados").mkdir()
            (pasta / "dados" / ".gitkeep").write_text("")
            git(pasta, "add", ".")
            git(pasta, "commit", "-qm", "Início")
            git(pasta, "push", "-q", "origin", "xadrez")
        return pasta

    def usar(self, pasta):
        servidor.PASTA_DADOS = pasta / "dados"
        servidor.arquivo = partidas.Arquivo(pasta / "dados")
        return servidor.arquivo

    def test_junta_o_que_se_fez_nos_dois(self):
        torre, portatil = self.computadores
        self.usar(torre).juntar_novas([partidas.partida_do_chesscom(JOGO_CHESSCOM, "eu")])
        servidor.sincronizar()
        self.usar(portatil)
        servidor.sincronizar()

        self.usar(torre).alterar("chesscom-123", {"favorita": True})
        servidor.arquivo.alterar("chesscom-123", {"nome": "Primeiro brilhante"})
        servidor.arquivo.alterar("chesscom-123", {"treino": {"5": {"nivel": 1, "visto_em": 10, "proxima_em": 20}}})
        servidor.sincronizar()

        self.usar(portatil).alterar("chesscom-123", {"analise": {"versao": 1, "jogadas": []}})
        servidor.arquivo.alterar("chesscom-123", {"treino": {"5": {"nivel": 0, "visto_em": 30, "proxima_em": 40}}})
        servidor.sincronizar()
        self.usar(torre)
        servidor.sincronizar()

        for pasta in self.computadores:
            partida = self.usar(pasta).ler("chesscom-123")
            self.assertTrue(partida["favorita"])
            self.assertEqual(partida["nome"], "Primeiro brilhante")
            self.assertEqual(partida["analise"]["versao"], 1)
            self.assertEqual(partida["treino"]["5"]["visto_em"], 30)
            self.assertEqual(git(pasta, "status", "--porcelain"), "")

    def test_so_sincroniza_com_um_repositorio_a_parte(self):
        self.usar(self.computadores[0])
        self.assertTrue(servidor.pode_sincronizar())
        with mock.patch.object(servidor, "PASTA_DADOS", servidor.PASTA_APP / "dados"):
            self.assertFalse(servidor.pode_sincronizar())


class TesteAtualizar(unittest.TestCase):
    def setUp(self):
        self.temporaria = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.temporaria.cleanup)
        self.pasta = Path(self.temporaria.name)
        git(self.pasta, "init", "-q", "-b", "main", "github")
        self.publicar("servidor.py", "um", "Início")
        git(self.pasta, "clone", "-q", "github", "instalada")
        self.instalada = self.pasta / "instalada"
        for alvo, valor in (("PASTA_APP", self.instalada), ("arrancar_outro_servidor", mock.Mock())):
            troca = mock.patch.object(servidor, alvo, valor)
            troca.start()
            self.addCleanup(troca.stop)

    def publicar(self, ficheiro, texto, mensagem):
        github = self.pasta / "github"
        caminho = github / ficheiro
        caminho.parent.mkdir(exist_ok=True)
        caminho.write_text(texto)
        git(github, "add", ".")
        git(github, "-c", "user.name=eu", "-c", "user.email=eu@teste.invalid", "commit", "-qm", mensagem)

    def test_avisa_e_instala(self):
        self.assertEqual(servidor.procurar_atualizacao(), {"novidades": []})
        self.publicar("servidor.py", "dois", "Botão novo")
        self.assertEqual(servidor.procurar_atualizacao(), {"novidades": ["Botão novo"]})
        servidor.atualizar()
        self.assertEqual((self.instalada / "servidor.py").read_text(), "dois")
        servidor.arrancar_outro_servidor.assert_called_once()
        self.assertEqual(servidor.procurar_atualizacao(), {"novidades": []})

    def test_o_feedback_e_o_readme_nao_sao_uma_atualizacao(self):
        self.publicar("README.md", "olá", "README")
        self.publicar("feedback/0001.md", "olá", "Feedback 1")
        self.assertEqual(servidor.procurar_atualizacao(), {"novidades": []})

    def test_nao_apaga_o_que_se_mudou_a_mao(self):
        (self.instalada / "servidor.py").write_text("meu")
        self.publicar("servidor.py", "dois", "Botão novo")
        with self.assertRaises(servidor.ErroParaMostrar):
            servidor.atualizar()
        self.assertEqual((self.instalada / "servidor.py").read_text(), "meu")
        servidor.arrancar_outro_servidor.assert_not_called()


class TesteUtilizador(unittest.TestCase):
    def test_nome_que_nao_existe_nao_fica_guardado(self):
        nao_existe = urllib.error.HTTPError("", 404, "", {}, None)
        with tempfile.TemporaryDirectory() as pasta, mock.patch.object(servidor, "arquivo", partidas.Arquivo(pasta)):
            self.assertEqual(servidor.arquivo.ler_definicoes()["utilizador_chesscom"], "")
            with mock.patch.object(servidor, "ler_url", side_effect=nao_existe), self.assertRaises(servidor.ErroParaMostrar):
                servidor.guardar_definicoes({"utilizador_chesscom": "ninguem"})
            self.assertEqual(servidor.arquivo.ler_definicoes()["utilizador_chesscom"], "")
            with mock.patch.object(servidor, "ler_url", return_value="{}"):
                servidor.guardar_definicoes({"utilizador_chesscom": " Eu "})
            self.assertEqual(servidor.arquivo.ler_definicoes()["utilizador_chesscom"], "Eu")


if __name__ == "__main__":
    unittest.main()
