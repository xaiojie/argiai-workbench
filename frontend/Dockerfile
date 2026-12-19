# ArgiAI Web + PWA 前端多阶段构建镜像
FROM node:22-alpine AS builder

WORKDIR /app
RUN corepack enable

COPY frontend/package.json ./
RUN npm install --no-audit --no-fund

COPY frontend ./
RUN npm run build

FROM nginx:1.27-alpine

COPY ops/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
