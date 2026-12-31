"""Gera web/sons/brilhante.wav: um arpejo de sinos a subir, tocado logo a seguir ao toque da peça."""
import math
import struct
import wave
from pathlib import Path

DESTINO = Path(__file__).resolve().parent.parent / "web" / "sons" / "brilhante.wav"
AMOSTRAS_POR_SEGUNDO = 44100
DURACAO = 0.6
SEGUNDOS_DE_ATAQUE = 0.004
SEGUNDOS_DE_FADE = 0.08
VOLUME_MAXIMO = 0.8

# (frequência em Hz, segundo em que entra, volume, segundos até cair para um terço)
NOTAS = [
    (523.25, 0.000, 1.00, 0.030),
    (783.99, 0.022, 0.80, 0.030),
    (1046.50, 0.025, 0.34, 0.085),
    (1567.98, 0.028, 0.38, 0.080),
    (2093.00, 0.062, 0.26, 0.075),
    (3135.96, 0.102, 0.17, 0.075),
]


def valor_da_nota(tempo, nota):
    frequencia, entrada, volume, queda = nota
    decorrido = tempo - entrada
    if decorrido < 0:
        return 0.0
    ataque = min(1.0, decorrido / SEGUNDOS_DE_ATAQUE)
    return volume * ataque * math.exp(-decorrido / queda) * math.sin(2 * math.pi * frequencia * decorrido)


def gerar():
    amostras = []
    for i in range(int(DURACAO * AMOSTRAS_POR_SEGUNDO)):
        tempo = i / AMOSTRAS_POR_SEGUNDO
        fade = min(1.0, (DURACAO - tempo) / SEGUNDOS_DE_FADE)
        amostras.append(fade * sum(valor_da_nota(tempo, nota) for nota in NOTAS))
    maximo = max(abs(amostra) for amostra in amostras)
    return [amostra * VOLUME_MAXIMO / maximo for amostra in amostras]


def gravar(amostras):
    with wave.open(str(DESTINO), "wb") as ficheiro:
        ficheiro.setnchannels(1)
        ficheiro.setsampwidth(2)
        ficheiro.setframerate(AMOSTRAS_POR_SEGUNDO)
        ficheiro.writeframes(b"".join(struct.pack("<h", int(amostra * 32767)) for amostra in amostras))


if __name__ == "__main__":
    gravar(gerar())
