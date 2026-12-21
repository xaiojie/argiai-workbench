# ArgiAI 三端一体化前端镜像（阿吉社区 `/` + 智能工作台 `/workbench/` + 管理后台 `/admin/` 同域单容器）
FROM node:22-alpine AS community-builder

WORKDIR /app/community
COPY community/package.json ./
RUN npm install --no-audit --no-fund --legacy-peer-deps

COPY community ./
RUN npm run build

FROM node:22-alpine AS workbench-builder

WORKDIR /app/frontend
COPY frontend/package.json ./
RUN npm install --no-audit --no-fund

COPY frontend ./
ENV VITE_BASE=/workbench/
RUN npm run build

FROM node:22-alpine AS admin-builder

WORKDIR /app/admin
COPY admin/package.json ./
RUN npm install --no-audit --no-fund

COPY admin ./
ENV VITE_BASE=/admin/
RUN npm run build

FROM nginx:1.27-alpine

COPY ops/nginx/default.conf /etc/nginx/conf.d/default.conf
# 根路径 / 托管阿吉社区（同时包含 /img/*、/media/* 与旧 /sw.js 清理脚本）
COPY --from=community-builder /app/community/dist /usr/share/nginx/html
# /workbench/ 托管 ArgiAI 智能工作台（PWA 独立应用）
COPY --from=workbench-builder /app/frontend/dist /usr/share/nginx/html/workbench
# /admin/ 托管 ArgiAI 企业级多租户后台管理系统
COPY --from=admin-builder /app/admin/dist /usr/share/nginx/html/admin

EXPOSE 80
