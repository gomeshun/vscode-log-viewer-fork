#!/bin/bash
set -euxo pipefail

# this export is required
export DISPLAY=:99.0

if [ -z "$(pidof /usr/bin/Xvfb)" ]
then
    Xvfb -ac $DISPLAY &
fi


cd /mnt/src/

yarn run clean
yarn install
yarn global add vsce
vsce package
yarn run build
yarn run lint

yarn run test "${1:-""}"