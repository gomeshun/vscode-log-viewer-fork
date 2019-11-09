FROM node:12

RUN apt-get update && \
    apt-get install -y xvfb x11-xkb-utils xfonts-100dpi xfonts-75dpi \
    xfonts-scalable xfonts-cyrillic x11-apps clang libdbus-1-dev libgtk2.0-dev \
    libnotify-dev libgnome-keyring-dev libgconf2-dev libasound2-dev libcap-dev \
    libcups2-dev libxtst-dev libxss1 libnss3-dev gcc-multilib g++-multilib

# RUN useradd --create-home --shell /bin/bash vscode_test
# USER vscode_test
# WORKDIR /home/vscode_test
WORKDIR /root

# this only really makes sense when not running as root
# leave it in case we try to make that work in the future
RUN mkdir ~/.npm-global & npm config set prefix '~/.npm-global'

COPY ./package.json ./
COPY ./download_vscode.js ./
# to avoid downloading vscode every time
# this will download vscode to /.vscode-test/
RUN npm install && node ./download_vscode.js

COPY ./run_test.sh ./
