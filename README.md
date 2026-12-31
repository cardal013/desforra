# Desforra

Desforra fetches your chess games from chess.com (or Lichess), analyses them with Stockfish and shows you where you can improve. It is free, runs only on your computer and never asks for a password. The app is available in **English, Portuguese, Spanish and French**.

- Every move graded, explained in words and compared with the best alternative
- **Correct yourself:** puzzles taken from your own mistakes
- **Daily summary**, mistake patterns and openings to study
- **Review Other Games:** any player's games, or a position read from an image
- **Play solo:** play both sides, with every move graded

## Windows
**You do not need to run as administrator.** Press the Windows key, type `PowerShell`, open it and paste the commands one at a time.

<table>
<tr><th>Step</th><th>Command</th></tr>
<tr><td>Install Python</td><td>

```powershell
winget install --id Python.Python.3.13 -e --scope user
```

</td></tr>
<tr><td>Install git</td><td>

```powershell
winget install --id Git.Git -e
```

</td></tr>
<tr><td>Download Desforra<br><sub>in a <b>new</b> PowerShell window</sub></td><td>

```powershell
git clone https://github.com/cardal013/desforra "$HOME\desforra"
```

</td></tr>
<tr><td>Install Desforra</td><td>

```powershell
powershell -ExecutionPolicy Bypass -File "$HOME\desforra\instalar.ps1"
```

</td></tr>
<tr><td>Update by hand</td><td>

```powershell
git -C "$HOME\desforra" pull
```

</td></tr>
<tr><td>Uninstall: shortcut</td><td>

```powershell
Remove-Item "$([Environment]::GetFolderPath('Desktop'))\Desforra.lnk"
```

</td></tr>
<tr><td>Uninstall: app <b>and your games</b></td><td>

```powershell
Remove-Item -Recurse -Force "$HOME\desforra"
```

</td></tr>
</table>

- Already have Python 3.9 or newer and git? Skip the first two steps.
- If Windows asks for permission while installing git, accept.
- After installing Python and git, **close PowerShell and open a new one**, so it can find them.
- Open **Desforra** from the desktop shortcut. If Windows says it does not recognise the app, that is because it is not digitally signed: choose "More info", then "Run anyway".

## Ubuntu
Run these in the terminal. Only the first one needs `sudo`.

<table>
<tr><th>Step</th><th>Command</th></tr>
<tr><td>Install Python and git</td><td>

```sh
sudo apt install python3 git
```

</td></tr>
<tr><td>Download Desforra</td><td>

```sh
git clone https://github.com/cardal013/desforra ~/desforra
```

</td></tr>
<tr><td>Install Desforra</td><td>

```sh
sh ~/desforra/instalar.sh
```

</td></tr>
<tr><td>Update by hand</td><td>

```sh
git -C ~/desforra pull
```

</td></tr>
<tr><td>Uninstall: menu entry</td><td>

```sh
rm ~/.local/share/applications/desforra.desktop
```

</td></tr>
<tr><td>Uninstall: app <b>and your games</b></td><td>

```sh
rm -rf ~/desforra
```

</td></tr>
</table>

Open **Desforra** from the applications menu. With Chrome, Chromium, Edge or Brave it gets its own window; otherwise it opens in your default browser.

## First run
The app asks for your chess.com username and fetches the games from this month and the previous one. They are analysed automatically, newest first, while the window is open. The language follows your browser. To change it or your username, go to **Settings**.

## Updates
When there is a new version, the app tells you when you open it. Press **Update now** and it does the rest. Your games are kept.

You can also update by hand with the command in the tables above, with the Desforra window closed.

### If the update fails
This happens when a file of the app was changed on your computer. These commands **discard those changes** and make the app identical to the one on GitHub. Your games are not touched. They work in both PowerShell and the Ubuntu terminal.
```sh
git -C "$HOME/desforra" fetch origin
git -C "$HOME/desforra" reset --hard origin/main
```

## Uninstalling
Close the window first. **Deleting the folder also deletes your games and their analysis**, which are in `desforra/dados`: copy that folder somewhere else if you want to keep them. If Windows says the folder is in use, wait 5 minutes, which is how long the app takes to shut down.

## Feedback
Use the **Feedback** tab in the app; no account needed. What you write is public, in the [issues](https://github.com/cardal013/desforra/issues) and in the [`feedback/`](feedback) folder.

## If it does not open
- **"Falta o Python 3"** (Python 3 is missing): install it with the command above and try again.
- **"Não encontro o servidor.py"** (servidor.py not found): `Desforra.exe` was moved out of its folder. Put it back and use the shortcut.
- **Nothing happens:** run `python "$HOME\desforra\servidor.py"` in PowerShell, or `python3 ~/desforra/servidor.py` on Ubuntu, to see the error.

## Your data
Games and analysis are stored in `dados/`, on your computer, and are never uploaded. The app runs at `http://127.0.0.1:8764`, which only your computer can open, and shuts down about 5 minutes after you close the window. It goes online only to fetch games (chess.com and Lichess), updates and feedback (GitHub), and the only thing it sends is what you write in the Feedback tab, with the app and system versions.

To use other pieces, put the images in `dados/pecas/`, named `wK.png`, `bQ.png` and so on (`w` white, `b` black; K, Q, R, B, N, P).

To keep your games in a **private** git repository of your own, create a `local.json` file in this folder with `{"dados": "path/to/repository/dados"}`. A **Sync** button then appears, which merges the work done on several computers.

## Where things are
- `Desforra.exe`: opens the app on Windows. Its source is in `ferramentas/lancador/`; run `criar_exe.ps1` there to rebuild it
- `servidor.py`: serves the page, imports games and updates the app
- `partidas.py`: game format and storage (one file per game)
- `web/js/analise.js`: move labels, accuracy and mistake types (the thresholds are at the top)
- `web/js/ecra_*.js`: one file per screen
- `web/js/motor.js`: talks to Stockfish
- `web/js/explicacao.js`: turns the engine lines into words
- `web/js/ler_tabuleiro.js`: finds the board and the pieces in an image
- `web/js/aberturas_estudo.js`: the openings in Study
- `web/idiomas/`: the translations, one file per language
- `web/js/atualizacao.js`: new version notice
- `web/js/feedback.js` and `servicos/feedback.js`: the Feedback tab and the Cloudflare Worker that receives it

If you change the rules in `analise.js`, increase `VERSAO_ANALISE` so that the games are analysed again.

## Adding a language
The texts in the code are in Portuguese, and each language is a file in `web/idiomas/` that maps them to their translation. Copy `en.json`, translate the values (keep `{0}`, `{1}` and so on) and add the language to `web/js/idioma.js`. The tests tell you if any text is missing.

## Tests
```sh
node --test testes/*.mjs
python -m unittest discover -s testes -p "test_*.py"
```

## Licence
[GPL-3.0](LICENSE). It uses Stockfish 19 lite (GPL-3), chessground (GPL-3), the "cburnett" pieces by Colin M.L. Burnett (GPL), chess.js (BSD-2) and the Lichess openings list (public domain). The licences are in `web/lib/licencas/`. Not affiliated with chess.com or Lichess.
