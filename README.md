# Desforra

Vai buscar as tuas partidas de xadrez ao chess.com (ou ao Lichess), analisa-as com o Stockfish e mostra-te onde podes melhorar. É grátis, corre só no teu computador e não pede palavra-passe.

- Análise de cada jogada, com explicação por palavras e a melhor alternativa
- **Correct yourself:** puzzles tirados dos teus próprios erros
- **Resumo do dia**, padrões de erro e aberturas para estudar
- **Review Other Games:** as partidas de qualquer jogador, ou a posição de uma imagem
- **Jogar sozinho**, com nota em cada jogada

## Instalar no Windows
**Não é preciso abrir como administrador.** Carrega na tecla Windows, escreve `PowerShell`, abre-o e cola os comandos.

**1.** Instala o Python e o git (salta este passo se já os tens). Se o Windows pedir autorização para instalar o git, aceita.
```powershell
winget install --id Python.Python.3.13 -e --scope user
winget install --id Git.Git -e
```

**2.** Fecha o PowerShell e **abre outro**, para ele dar pelos programas novos. Depois descarrega a app e instala-a:
```powershell
git clone https://github.com/cardal013/desforra "$HOME\desforra"
powershell -ExecutionPolicy Bypass -File "$HOME\desforra\instalar.ps1"
```

**3.** Abre a **Desforra** pelo atalho no ambiente de trabalho. Se o Windows avisar que não conhece o programa, é por não ter assinatura digital: "Mais informações" e "Executar mesmo assim".

## Instalar no Ubuntu
No terminal. O `sudo` só é preciso no primeiro comando.
```sh
sudo apt install python3 git
git clone https://github.com/cardal013/desforra ~/desforra
sh ~/desforra/instalar.sh
```
Depois abre a **Desforra** pelo menu de aplicações. Precisa do Chrome, Chromium, Edge ou Brave para abrir numa janela só dela; sem nenhum deles, abre no browser que tiveres.

## Primeira vez
A app pergunta o teu nome de utilizador no chess.com e vai buscar as partidas dos últimos dois meses. São analisadas sozinhas, da mais recente para a mais antiga, enquanto a janela estiver aberta. Para mudar de nome, vai a **Definições**.

## Atualizar
Quando há uma versão nova, a app avisa ao abrir: carrega em **Atualizar agora** e ela trata do resto. As tuas partidas não se perdem.

Também dá para o fazer à mão, com a janela da Desforra fechada.

Windows (PowerShell, sem administrador):
```powershell
git -C "$HOME\desforra" pull
powershell -ExecutionPolicy Bypass -File "$HOME\desforra\instalar.ps1"
```
Ubuntu:
```sh
git -C ~/desforra pull
sh ~/desforra/instalar.sh
```

### Se a atualização falhar
Acontece quando algum ficheiro da app foi alterado no teu computador. Este comando **deita fora essas alterações** e deixa a app igual à do GitHub; as partidas não são tocadas.
```sh
git -C "$HOME/desforra" fetch origin
git -C "$HOME/desforra" reset --hard origin/main
```

## Desinstalar
Fecha a janela. **Isto apaga também as tuas partidas e análises**, que estão em `desforra/dados`: copia essa pasta antes, se as quiseres guardar.

Windows (PowerShell, sem administrador):
```powershell
Remove-Item "$([Environment]::GetFolderPath('Desktop'))\Desforra.lnk"
Remove-Item -Recurse -Force "$HOME\desforra"
```
Ubuntu:
```sh
rm ~/.local/share/applications/desforra.desktop
rm -rf ~/desforra
```
Se o Windows disser que a pasta está a ser usada, espera 5 minutos: a app demora esse tempo a desligar-se.

## Feedback
Na aba **Feedback** da app, sem precisares de conta. O que escreveres fica público nos [Issues](https://github.com/cardal013/desforra/issues) e na pasta [`feedback/`](feedback).

## Se não abrir
- **"Falta o Python 3":** instala-o com o comando do passo 1 e abre outra vez.
- **"Não encontro o servidor.py":** o `Desforra.exe` foi tirado da pasta. Volta a pô-lo lá e usa o atalho.
- **Não acontece nada:** corre `python "$HOME\desforra\servidor.py"` no PowerShell (`python3 ~/desforra/servidor.py` no Ubuntu), que mostra o erro.

## Os teus dados
As partidas e as análises ficam em `dados/`, no teu computador, e nunca vão para o GitHub. A app corre em `http://127.0.0.1:8764`, que só o teu computador consegue abrir, e desliga-se cerca de 5 minutos depois de fechares a janela. À internet só vai buscar as partidas (chess.com e Lichess), as atualizações e o feedback (GitHub), e só envia o que escreveres na aba Feedback.

Para usares outras peças, põe as imagens em `dados/pecas/` com os nomes `wK.png`, `bQ.png`, etc. (`w` brancas, `b` pretas; K, Q, R, B, N, P).

Quem quiser guardar as partidas num repositório git **privado** seu pode criar um `local.json` nesta pasta com `{"dados": "caminho/do/repositorio/dados"}`. Aparece então o botão **Sincronizar**, que junta o que se fez em vários computadores.

## Onde está cada coisa
- `Desforra.exe`: abre a app no Windows. O código está em `ferramentas/lancador/`; para o voltar a criar, corre `criar_exe.ps1` nessa pasta
- `servidor.py`: página, importação das partidas e atualização da app
- `partidas.py`: formato das partidas e `dados/partidas/` (um ficheiro por partida)
- `web/js/analise.js`: etiquetas, precisão e tipos de erro (os limites estão no topo)
- `web/js/estatisticas.js`: padrões e puzzles do Correct yourself
- `web/js/resumo.js`: contas do Resumo do dia
- `web/js/ecra_outros.js`: Review Other Games, as partidas de outra pessoa do chess.com (não ficam guardadas)
- `web/js/ler_tabuleiro.js`: encontra o tabuleiro e as peças numa imagem; `moldes.js` e `silhuetas.js` têm os contornos com que compara
- `web/js/ecra_posicao.js`: a posição tirada da imagem, com as duas cores a mexer sem turnos
- `web/js/veredicto.js`: nota e explicação das jogadas feitas no Jogar sozinho e na posição da imagem
- `web/js/tentativas.js`: jogadas experimentadas na análise
- `web/js/mate.js`: as jogadas até ao xeque-mate, para o botão "Ver mate em N"
- `web/js/aberturas_estudo.js`: aberturas do Study, com as jogadas e as explicações
- `web/js/motor.js`: conversa com o Stockfish
- `web/pecas/`: desenhos das peças (`w` brancas, `b` pretas; letras K Q R B N P)
- `web/js/atualizacao.js`: aviso de versão nova
- `web/js/feedback.js` e `servicos/feedback.js`: a aba Feedback e o Worker da Cloudflare que o recebe
- `web/js/ecra_*.js`: um ficheiro por ecrã

Se mudares as regras de `analise.js`, sobe a `VERSAO_ANALISE` para as partidas voltarem a ser analisadas.

## Testes
```sh
node --test testes/*.mjs
python -m unittest discover -s testes -p "test_*.py"
```

## Licença
[GPL-3.0](LICENSE). Usa o Stockfish 19 lite (GPL-3), o chessground (GPL-3), as peças "cburnett" de Colin M.L. Burnett (GPL), o chess.js (BSD-2) e a lista de aberturas do Lichess (domínio público). As licenças estão em `web/lib/licencas/`. Não tem ligação ao chess.com nem ao Lichess.
