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

RUN useradd -m -u 10001 argi \
 && mkdir -p /app/var /app/var/hermes /app/workspace \
 && chown -R argi:argi /app/var /app/workspace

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
