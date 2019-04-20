#!/bin/sh
set -eux

# this export is required
export DISPLAY=:99.0
Xvfb -ac $DISPLAY &

if [ $# -eq 0 ]
then
    /bin/bash
else
    /bin/bash -c "$@"
fi