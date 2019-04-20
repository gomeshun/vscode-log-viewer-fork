#!/bin/sh
set -eux

# this export is required
export DISPLAY=:99.0

if [ -z "$(pidof /usr/bin/Xvfb)" ]; then
    Xvfb -ac $DISPLAY &
fi

if [ $# -eq 0 ]
then
    /bin/bash
else
    /bin/bash -c "$@"
fi