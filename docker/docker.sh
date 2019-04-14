#!/bin/bash
set -euxo pipefail

# export MSYS_NO_PATHCONV=1; docker run --rm -it -v "$dir":/mnt/src "chriscamicas/node-xvfb:latest" bash
# first
# cp -r /mnt/src /home/node && cd /home/node/src && yarn install
# iterate
# cp -r /mnt/src/src/ /home/node/src && cp -r /mnt/src/test/ /home/node/src && yarn run build && xvfb-run yarn run test

pushd "$(dirname "$0")"

dir="$(realpath ..)"

docker build --rm -f "Dockerfile" -t log-viewer-docker:latest .
docker run --rm --interactive --tty \
    --volume "$dir":/mnt/src \
    log-viewer-docker

popd


# interesting images:
# https://hub.docker.com/r/canvadev/ci-docker-node-yarn-chrome-xvfb
# https://hub.docker.com/r/chriscamicas/node-xvfb