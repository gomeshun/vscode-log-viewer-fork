FROM node:18

RUN apt-get update \
    && apt-get install -y xvfb libnss3 libgtk-3-0 libgbm1 libasound2 \
    && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@latest --activate

# use node user because it's uid is 1000
USER node
WORKDIR /home/node

RUN echo "update-notifier=false" >> ~/.npmrc

ENV PNPM_HOME="/home/node/.local/share/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

COPY ./run_test.sh ./
