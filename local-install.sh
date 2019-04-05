#!/bin/bash

set -euxo pipefail

rm ./*.vsix
#yarn
vsce package

code --install-extension vscode-log-viewer-*.vsix --force