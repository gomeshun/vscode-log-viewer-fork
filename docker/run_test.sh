#!/bin/bash
set -euxo pipefail

# this export is required
export DISPLAY=:99.0

if [ -z "$(pidof /usr/bin/Xvfb)" ]; then
    Xvfb -ac $DISPLAY &
fi

cp -r /mnt/src/. /builds/berublan/vscode-log-viewer
cd /builds/berublan/vscode-log-viewer

yarn install
yarn run build
yarn run test

/bin/bash