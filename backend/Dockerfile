# ArgiAI 精简 FastAPI 后端生产镜像（内置 Node 22 与只读前端依赖缓存，支持独立沙箱实验室 5 秒真编译预览）
# SQLite + 进程内线程池 RunManager + ApprovalBroker，固定单进程 workers=1

FROM node:22-slim AS node-runtime

FROM node:22-slim AS evo-deps
WORKDIR /opt/evo-deps
COPY frontend/package.json /opt/evo-deps/frontend/package.json
RUN cd /opt/evo-deps/frontend && npm install --no-audit --no-fund
COPY im/package.json /opt/evo-deps/im/package.json
RUN cd /opt/evo-deps/im && npm install --no-audit --no-fund
COPY admin/package.json /opt/evo-deps/admin/package.json
RUN cd /opt/evo-deps/admin && npm install --no-audit --no-fund
COPY community/package.json /opt/evo-deps/community/package.json
RUN cd /opt/evo-deps/community && npm install --no-audit --no-fund --legacy-peer-deps

FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    TZ=Asia/Shanghai

WORKDIR /app

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl git tzdata \
 && rm -rf /var/lib/apt/lists/*

ARG PIP_INDEX_URL=https://pypi.org/simple
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -i "${PIP_INDEX_URL}" -r /app/backend/requirements.txt

# 仅复制 Node 22 运行时与预缓存的只读 node_modules（放在 pip 之后以 100% 复用已有 Python 依赖缓存层）
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node-runtime /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -sf /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -sf /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
COPY --from=evo-deps /opt/evo-deps /opt/evo-deps
RUN chmod -R a=rX /opt/evo-deps

COPY config /app/config
COPY backend /app/backend

# 独立只读源码基线快照（含四端完整构建配置与源码，彻底剥离生产运行时 var/、.env 与 node_modules）
COPY config /app/evo-baseline/config
COPY backend/app /app/evo-baseline/backend/app
COPY frontend/package.json frontend/index.html frontend/tsconfig.json frontend/vite.config.ts /app/evo-baseline/frontend/
COPY frontend/public /app/evo-baseline/frontend/public
COPY frontend/src /app/evo-baseline/frontend/src
COPY im/package.json im/index.html im/tsconfig.json im/vite.config.ts /app/evo-baseline/im/
COPY im/public /app/evo-baseline/im/public
COPY im/src /app/evo-baseline/im/src
COPY community/package.json community/index.html community/postcss.config.mjs community/vite.config.ts /app/evo-baseline/community/
COPY community/public /app/evo-baseline/community/public
COPY community/src /app/evo-baseline/community/src
COPY admin/package.json admin/index.html admin/tsconfig.json admin/vite.config.ts /app/evo-baseline/admin/
COPY admin/src /app/evo-baseline/admin/src
COPY docs /app/evo-baseline/docs

# 与官方 nousresearch/hermes-agent 容器统一采用 UID/GID 10000，保证共享挂载卷 var/hermes (0700/0600) 与 workspace 无缝读写
# 同时将 /app/evo-baseline 与 /opt/evo-deps 锁定为全局只读（uid 10000 可读可执行不可写）
RUN groupadd -g 10000 argi \
 && useradd -m -u 10000 -g 10000 argi \
 && mkdir -p /app/var /app/var/hermes /app/workspace /workspace \
 && chown -R 10000:10000 /app/var /app/workspace /workspace \
 && chmod -R a=rX /app/evo-baseline

USER argi

ENV ARGI_ROOT=/app \
    ARGI_EVO_SOURCE_REPO=/app/evo-baseline \
    ARGI_EVO_DEPS_ROOT=/opt/evo-deps \
    ARGI_HOST=0.0.0.0 \
    ARGI_PORT=4182 \
    ARGI_DB=/app/var/argiai.db \
    ARGI_WORKSPACE=/app/workspace \
    ARGI_HERMES_DATA=/app/var/hermes

EXPOSE 4182

HEALTHCHECK --interval=30s --timeout=8s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:4182/healthz || exit 1

WORKDIR /app/backend

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${ARGI_PORT:-4182} --workers 1 --proxy-headers --forwarded-allow-ips='*'"]
