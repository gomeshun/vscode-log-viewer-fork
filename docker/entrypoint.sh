#!/bin/bash
set -euxo pipefail

# this export is required
export DISPLAY=:99.0
Xvfb -ac $DISPLAY &

cp -r /mnt/src /home/node
cd /home/node/src

yarn install
yarn run build
yarn run test

bash
