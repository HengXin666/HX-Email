# Agent Note: web 镜像的构建阶段跑在构建机原生平台

Status: implemented

Decision-ID: web-image-build-on-native-platform

## Code

- `web/Dockerfile`

## Problem

`release.yml` 给 `hx-email-web` 构建 linux/amd64 与 linux/arm64 两个平台. 构建阶段 `FROM node:24-alpine` 没有指定平台, arm64 那份在 QEMU 里跑 `npm ci`, v0.12.0 发版时报 `qemu: uncaught target signal 4 (Illegal instruction)` 后卡住, 整个 job 到 60 分钟超时被取消, web 镜像和 GitHub Release 都没有发出去 (server 镜像已推送).

## Decision

构建阶段写成 `FROM --platform=$BUILDPLATFORM node:24-alpine AS build`: `npm ci` 与 `vite build` 只在构建机原生平台跑一次, 产物 `dist/` 是纯静态文件, 与目标平台无关; 运行阶段 `nginx:1.29-alpine` 仍按目标平台各取一份. 两个平台拿到同一份 `dist/`.

## Alternatives considered

- 什么都不做 / 复用现有: 最强理由是 v0.11.1 之前同一份 Dockerfile 能在 QEMU 下构建成功. 否决: 依赖换成 @hx/ui 与 Tailwind v4 后 arm64 的 `npm ci` 在 QEMU 下崩溃, 发版直接失败; 而且在模拟器里重复构建同一份静态产物没有任何收益.
- release.yml 只发 amd64: 最强理由是改动最小. 否决: arm64 机器的用户会拉不到新版前端.
- 用 arm64 原生 runner 分平台构建再合并 manifest: 最强理由是两个平台都原生构建, 也适用于有原生依赖的 server 镜像. 否决: web 产物与平台无关, 原生构建一次就够; 分 runner 加 manifest 合并多出一整套 workflow 步骤.

## Consequences

web 构建阶段只跑一次, 发版时间缩短. 以后如果 web 构建产物里出现与平台相关的文件 (原生模块进了运行阶段), 需要重新评估这个决定.
