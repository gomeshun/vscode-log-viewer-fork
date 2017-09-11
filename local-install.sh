#!/bin/bash

# shopt -s extglob  # sets extended pattern matching options in the bash shell

# dest="$(basename "$(readlink -f ./)")"
# dest="$HOME/.vscode/extensions/$dest"
# rm -rf "$dest"
# mkdir -p "$dest"
# cp -r ./!(src|test|.*) "$dest"

rm *.vsix
npm install
vsce package
code --install-extension vscode-log-viewer-0.0.1.vsix