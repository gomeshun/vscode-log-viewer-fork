#!/bin/bash
set -euxo pipefail

cp -r /mnt/src /home/node
cd /home/node/src

yarn install
yarn run build
yarn run test

/bin/bash