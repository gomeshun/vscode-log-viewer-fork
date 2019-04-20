#!/bin/bash
set -euxo pipefail

# this export is required
export DISPLAY=:99.0
Xvfb -ac $DISPLAY &

/bin/sh -c "$@"