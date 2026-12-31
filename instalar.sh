#!/bin/sh
# Instala ou atualiza a Desforra no Ubuntu: confirma o Python e o git e põe-na no menu de aplicações.
# Não precisa de sudo.
for programa in python3 git; do
  if ! command -v "$programa" > /dev/null; then
    echo "Falta o $programa. Instala-o com: sudo apt install python3 git"
    exit 1
  fi
done
if ! python3 -c 'import sys; sys.exit(sys.version_info < (3, 9))'; then
  echo "A Desforra precisa do Python 3.9 ou mais recente."
  exit 1
fi

pasta="$(cd "$(dirname "$0")" && pwd)"
menu="$HOME/.local/share/applications"
mkdir -p "$menu"
cat > "$menu/desforra.desktop" <<FIM
[Desktop Entry]
Type=Application
Name=Desforra
Comment=Analisar partidas de xadrez
Exec=python3 "$pasta/servidor.py"
Icon=$pasta/web/icone.png
Terminal=false
Categories=Game;BoardGame;
FIM
echo "Desforra instalada. Abre-a pelo menu de aplicações."
