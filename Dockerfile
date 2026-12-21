# syntax=docker/dockerfile:1
FROM node:22-alpine3.22 AS base

RUN apk add --no-cache openssl

FROM base AS prepare

RUN apk add git python3
RUN git clone https://github.com/lkw199711/smanga-adonis.git /smanga-adonis
ARG SMANGA_BACKEND_SHA
RUN if [ -n "$SMANGA_BACKEND_SHA" ]; then \
        git -C /smanga-adonis fetch --depth=1 --no-tags origin "$SMANGA_BACKEND_SHA" && \
        git -C /smanga-adonis checkout --detach FETCH_HEAD && \
        test "$(git -C /smanga-adonis rev-parse HEAD)" = "$SMANGA_BACKEND_SHA"; \
    fi
RUN rm -rf \
        /smanga-adonis/.git

FROM prepare AS builder

WORKDIR /smanga-adonis
RUN npm install
RUN npm run build

FROM base

ENV S6_SERVICES_GRACETIME=30000 \
    S6_KILL_GRACETIME=60000 \
    S6_BEHAVIOUR_IF_STAGE2_FAILS=2 \
    S6_CMD_WAIT_FOR_SERVICES_MAXTIME=0 \
    S6_SYNC_DISKS=1 \
    LANG=C.UTF-8 \
    PS1="\[\e[32m\][\[\e[m\]\[\e[36m\]\u \[\e[m\]\[\e[37m\]@ \[\e[m\]\[\e[34m\]\h\[\e[m\]\[\e[32m\]]\[\e[m\] \[\e[37;35m\]in\[\e[m\] \[\e[33m\]\w\[\e[m\] \[\e[32m\][\[\e[m\]\[\e[37m\]\d\[\e[m\] \[\e[m\]\[\e[37m\]\t\[\e[m\]\[\e[32m\]]\[\e[m\] \n\[\e[1;31m\]$ \[\e[0m\]" \
    TZ='Asia/Shanghai' \
    PUID=1000 \
    PGID=1000

COPY --from=builder /smanga-adonis/build /app/adonis
COPY --from=builder /smanga-adonis/prisma /app/adonis/prisma
COPY --from=builder /smanga-adonis/data-example/config/smanga.json /app/adonis/smanga.json
COPY ./dist/docker /app/smanga-website

RUN apk add --no-cache \
        bash \
        shadow \
        tzdata \
        jq \
        s6-overlay

RUN cd /app/adonis && \
    npm ci --omit=dev && \
    npm run prisma:generate && \
    mkdir cache

RUN addgroup -S smanga -g 918 && \
    adduser -S smanga -G smanga -h /app -u 918 -s /bin/bash

COPY --chmod=755 ./docker /

ARG SMANGA_APK_URL=https://github.com/lkw199711/smanga-apk/releases/download/v1.0.1/smanga.apk
ARG SMANGA_APK_DIGEST=sha256:d34f5f3955b3620dfe439a379f03387042c99971efdf957a75b7ed0d0b08998c
ADD --checksum=${SMANGA_APK_DIGEST} --chmod=0644 ${SMANGA_APK_URL} /app/adonis/file/smanga.apk
LABEL io.smanga.apk.digest=${SMANGA_APK_DIGEST}

ENTRYPOINT [ "/init" ]

VOLUME [ "/data" ]

EXPOSE ${WEB_PORT:-9797}
