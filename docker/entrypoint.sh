#!/bin/sh
set -eux

# this export is required
export DISPLAY=:99.0

if ! [ -e /tmp/.X99-lock ]; then
    Xvfb -ac $DISPLAY &
fi

if [ $# -eq 0 ]
then
    /bin/bash
else
    /bin/bash -c "$@"
fi