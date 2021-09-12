#!/bin/bash
set -euxo pipefail

# this export is required
export DISPLAY=:99.0

if [ -z "$(pidof /usr/bin/Xvfb)" ]
then
    Xvfb -ac $DISPLAY &
fi


cd /mnt/src/

npm run clean
npm install
npm install --global vsce
vsce package
npm run build
npm run lint

npm run test "${1:-""}"