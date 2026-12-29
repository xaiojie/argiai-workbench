# ArgiAI 精简 FastAPI 后端生产镜像
# SQLite + 进程内线程池 RunManager + ApprovalBroker，固定单进程 workers=1
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    TZ=Asia/Shanghai

WORKDIR /app

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl git tzdata \
 && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY config /app/config
COPY backend /app/backend

# 独立只读源码基线快照（供沙箱进化实验室读取框架，彻底剥离生产运行时 var/、.env 与 node_modules）
COPY config /app/evo-baseline/config
COPY backend/app /app/evo-baseline/backend/app
COPY frontend/src /app/evo-baseline/frontend/src
COPY im/src /app/evo-baseline/im/src
COPY community/src /app/evo-baseline/community/src
COPY admin/src /app/evo-baseline/admin/src
COPY docs /app/evo-baseline/docs

# 与官方 nousresearch/hermes-agent 容器统一采用 UID/GID 10000，保证共享挂载卷 var/hermes (0700/0600) 与 workspace 无缝读写
# 同时将 /app/evo-baseline 锁定为全局只读（uid 10000 可读不可写），物理杜绝沙箱修改基线
RUN groupadd -g 10000 argi \
 && useradd -m -u 10000 -g 10000 argi \
 && mkdir -p /app/var /app/var/hermes /app/workspace /workspace \
 && chown -R 10000:10000 /app/var /app/workspace /workspace \
 && chmod -R a=rX /app/evo-baseline

USER argi

ENV ARGI_ROOT=/app \
    ARGI_EVO_SOURCE_REPO=/app/evo-baseline \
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
