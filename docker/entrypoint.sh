#!/bin/sh
set -eux

# this export is required
export DISPLAY=:99.0
Xvfb -ac $DISPLAY &

/bin/sh -c "$@"