#!/bin/bash
shopt -s extglob  # sets extended pattern matching options in the bash shell

dest="$(basename "$(readlink -f ./)")"
dest="$HOME/.vscode/extensions/$dest"
rm -rf "$dest"
mkdir -p "$dest"
cp -r ./!(src|test|.*) "$dest"
#npm install --prod