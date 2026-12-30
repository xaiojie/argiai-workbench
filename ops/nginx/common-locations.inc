    server_tokens off;
    root /usr/share/nginx/html;
    index index.html;
    absolute_redirect off;

    client_max_body_size 50m;
    client_body_timeout 30s;
    client_header_timeout 15s;
    send_timeout 60s;

    # 统一安全响应头（SAMEORIGIN 允许同域沙箱实验室 iframe 预览，同时防跨站点击劫持；保留同源 WebRTC 音视频权限）
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(self), microphone=(self), geolocation=()" always;

    limit_req_status 429;
    limit_conn_status 429;
    error_page 429 = @rate_limited;

    location @rate_limited {
        default_type application/json;
        add_header Retry-After 10 always;
        add_header X-Content-Type-Options "nosniff" always;
        return 429 '{"code":"RATE_LIMITED","message":"访问过于频繁，触发边缘限流保护，请稍后再试","detail":{"layer":"nginx"}}';
    }

    # 启用安全 Gzip 压缩（含 text/javascript 与 HTTP/1.0 反代兼容，绝不压缩 text/event-stream 以保证 SSE 零延迟）
    gzip on;
    gzip_http_version 1.0;
    gzip_vary on;
    gzip_proxied any;
    gzip_min_length 512;
    gzip_comp_level 6;
    gzip_types text/plain text/css application/javascript text/javascript application/json application/manifest+json image/svg+xml font/woff2;

    # Let's Encrypt / ACME HTTP-01 自动签发与续签验证目录
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/certbot;
        default_type "text/plain";
        allow all;
    }

    # 1a. 登录 / 注册 / 短信 / 跨域名 SSO 兑换接口边缘限流防撞库
    location ~ ^/api/auth/(login|register|sms/send|login-phone|sso-exchange)$ {
        limit_req zone=argi_auth_rl burst=15 nodelay;
        limit_conn argi_conn_ip 15;
        proxy_pass http://backend:4182;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $real_scheme;
        proxy_set_header Connection "";
        proxy_read_timeout 30s;
    }

    # 1b. AI 对话 / 多智能体 / 沙箱研发算力接口控频保护（保持 SSE 零缓冲）
    location ~ ^/api/(sessions/[^/]+/messages|teams/collaborate|evo-lab/runs)$ {
        limit_req zone=argi_llm_rl burst=20 nodelay;
        limit_conn argi_conn_ip 20;
        proxy_pass http://backend:4182;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $real_scheme;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding on;
        proxy_read_timeout 600s;
    }

    # 1c. 后端通用 REST & SSE 代理（宽松分级限流 + 关闭缓冲保证实时流式输出零延迟）
    location /api/ {
        limit_req zone=argi_api_rl burst=80 nodelay;
        limit_conn argi_conn_ip 40;
        proxy_pass http://backend:4182;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $real_scheme;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding on;
        proxy_read_timeout 600s;
    }

    location = /health {
        proxy_pass http://backend:4182/health;
        proxy_set_header Host $host;
    }

    location = /healthz {
        proxy_pass http://backend:4182/healthz;
        proxy_set_header Host $host;
    }

    # 1.5 四端内容哈希静态构建产物强缓存（1 年 immutable，二次进入 0ms 读本地盘缓存）
    location ^~ /assets/ {
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location ^~ /workbench/assets/ {
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location ^~ /im/assets/ {
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location ^~ /admin/assets/ {
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    # 四端静态品牌图标与封面图 30 天浏览器缓存
    location ^~ /img/ {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location ^~ /workbench/img/ {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location ^~ /im/img/ {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location ^~ /admin/img/ {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    # 根路径图标与 PWA Manifest 长期缓存
    location = /favicon.svg {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location = /favicon-32.png {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location = /apple-touch-icon.png {
        expires 30d;
        add_header Cache-Control "public, max-age=2592000" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location = /workbench/manifest.webmanifest {
        expires 7d;
        add_header Cache-Control "public, max-age=604800" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    location = /im/manifest.webmanifest {
        expires 7d;
        add_header Cache-Control "public, max-age=604800" always;
        add_header X-Content-Type-Options "nosniff" always;
        try_files $uri =404;
    }

    # 2. 旧根路径 Service Worker 自动清理不缓存
    location = /sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        try_files $uri =404;
    }

    # 2.5 Argi IM 独立端 PWA SPA（挂载在 /im/）
    location = /im {
        return 301 /im/;
    }

    location = /im/sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        try_files $uri =404;
    }

    location ^~ /im/ {
        add_header Cache-Control "no-cache" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        try_files $uri $uri/ /im/index.html;
    }

    # 3. ArgiAI 智能工作台 SPA（挂载在 /workbench/）
    location = /workbench {
        return 301 /workbench/;
    }

    location = /workbench/sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        try_files $uri =404;
    }

    location ^~ /workbench/ {
        add_header Cache-Control "no-cache" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        try_files $uri $uri/ /workbench/index.html;
    }

    # 3.5 ArgiAI 企业级后台管理系统 SPA（挂载在 /admin/）
    location = /admin {
        return 301 /admin/;
    }

    location ^~ /admin/ {
        add_header Cache-Control "no-cache" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        try_files $uri $uri/ /admin/index.html;
    }

    # 3.8 小蓝云生态门户（挂载在 /lanyun/，供同域与测试服访问）
    location = /lanyun {
        return 301 /lanyun/;
    }

    location ^~ /lanyun/ {
        add_header Cache-Control "no-cache" always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "SAMEORIGIN" always;
        try_files $uri $uri/ /lanyun/index.html;
    }
