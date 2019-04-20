FROM node:10

RUN apt-get update && \
    apt-get install -y xvfb x11-xkb-utils xfonts-100dpi xfonts-75dpi \
    xfonts-scalable xfonts-cyrillic x11-apps clang libdbus-1-dev libgtk2.0-dev \
    libnotify-dev libgnome-keyring-dev libgconf2-dev libasound2-dev libcap-dev \
    libcups2-dev libxtst-dev libxss1 libnss3-dev gcc-multilib g++-multilib

# to avoid downloading vscode every time
RUN mkdir /home/node/src && cd /home/node/src && \
    npm i -g vscode && node /usr/local/lib/node_modules/vscode/bin/test || true

COPY ./entrypoint.sh /entrypoint.sh
COPY ./run_test.sh /run_test.sh

ENTRYPOINT [ "/entrypoint.sh" ]
CMD [ "/run_test.sh" ]
