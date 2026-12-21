# ArgiAI 精简 FastAPI 后端生产镜像
# SQLite + 进程内线程池 RunManager + ApprovalBroker，固定单进程 workers=1
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    TZ=Asia/Shanghai

WORKDIR /app

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl tzdata \
 && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

COPY config /app/config
COPY backend /app/backend

# 与官方 nousresearch/hermes-agent 容器统一采用 UID/GID 10000，保证共享挂载卷 var/hermes (0700/0600) 与 workspace 无缝读写
RUN groupadd -g 10000 argi \
 && useradd -m -u 10000 -g 10000 argi \
 && mkdir -p /app/var /app/var/hermes /app/workspace /workspace \
 && chown -R 10000:10000 /app/var /app/workspace /workspace

USER argi

ENV ARGI_ROOT=/app \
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
