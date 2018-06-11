#!/bin/bash

# shopt -s extglob  # sets extended pattern matching options in the bash shell

# dest="$(basename "$(readlink -f ./)")"
# dest="$HOME/.vscode/extensions/$dest"
# rm -rf "$dest"
# mkdir -p "$dest"
# cp -r ./!(src|test|.*) "$dest"

rm *.vsix
#npm install
vsce package
# this doesn't seem to be enough
# TODO remove from:
#    Windows: %USERPROFILE%\.vscode\extensions
#    macOS/Linux: $HOME/.vscode/extensions
code --uninstall-extension berublan.vscode-log-viewer
code --install-extension vscode-log-viewer-*.vsix