# HX-Email frontend (Vite build -> nginx)
# 构建阶段固定在构建机原生平台: dist 是纯静态文件, 与目标平台无关; 在 QEMU 里跑 arm64 的 npm ci 会 Illegal instruction 卡死 (v0.12.0 发版超时)
FROM --platform=$BUILDPLATFORM node:24-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.29-alpine

COPY --from=build /app/dist /usr/share/nginx/html
# Rendered by the official image's envsubst entrypoint on startup
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

ENV LISTEN_PORT=8080 \
    API_TARGET=http://127.0.0.1:18090

EXPOSE 8080
