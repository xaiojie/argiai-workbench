# ArgiAI · Hermes 核心工作台（一期 MVP）

基于开源 **Hermes Agent** 内核打造的类 Codex / 豆包式 AI 工作台：清爽 Web 壳（支持 PWA 桌面独立窗口与手机浏览器响应式）+ 精简 FastAPI 业务编排层 + Docker 一键部署。

---

## 一、核心架构

```
前端壳 (React 18 + Vite 6 + Tailwind 4 + PWA)
   │  REST + SSE 流式事件
   ▼
精简业务编排层 (FastAPI + SQLite + ThinPolicy 安全确认门)
   ├─ Hermes 适配层 (/v1/runs 真 SSE + /stop 取消 + /approval 审批 + 参数同步桥)
   ├─ 第二大脑 (本地工作区文件沙箱 + 长期记忆)
   └─ 能力中心 (OpenAI 兼容中转站 + 标准 SKILL.md + MCP stdio/HTTP 客户端)
   │
   ▼
开源底层内核 (Hermes Agent Container · nousresearch/hermes-agent)
```

## 二、一期 MVP 功能覆盖

1. **账户与基础安全**：登录/登出、HMAC-SHA256 Token 鉴权中间件（`/api/*` 默认拒绝）、环境变量密钥隔离。
2. **我的助理（主对话工作区）**：左侧会话列表 + 中间 SSE 实时流式对话（思考与工具调用折叠轨迹、`@文件` 上下文引用）+ 右侧产物与工作区预览。
3. **任务与执行空间**：对话一键转正式任务、异步线程池运行、运行中取消与重跑、四段审计回执（`message → authz → tool → receipt`）导出、产物在线预览与下载。
4. **安全确认门**：基于确定性 `ThinPolicy`（已弃用旧 `argicore` 空壳），高危操作（删文件、覆盖文件、高危命令、MCP 写操作、Hermes 审批事件）自动暂停挂起并推送审批卡片，人工批准后放行、拒绝后中止并完整留痕。
5. **第二大脑（文件与记忆）**：工作区目录浏览、文件上传/新建/在线编辑/下载/删除；长期记忆新增、编辑、采纳、撤销/恢复、检索并跨会话召回。
6. **能力与配置中心**：
   - DeepSeek 及自定义 OpenAI 兼容中转站配置与一键真实连通性探测；
   - 标准 `SKILL.md` 导入（URL / GitHub / 本地文本）、预览与启停；
   - 标准 MCP（stdio / Streamable HTTP）服务增删改查、连通测试与工具发现；
   - Hermes 31 项核心运行参数面板（实时读取与写回底层 Hermes 配置）。
7. **Docker 一键部署**：`docker-compose.yml` 编排 `hermes` + `backend` + `frontend (Nginx + PWA)`。

---

## 三、快速启动

### 方式 A：Docker Compose 一键部署（推荐交付方式）

```bash
bash deploy.sh
```

脚本会自动初始化 `.env` 与 `var/hermes/config.yaml`，并构建启动 `hermes-init` + `hermes` + `backend` + `frontend` 全套服务。启动后访问：`http://127.0.0.1:5180`（默认账号 `owner`，密码见 `.env` 的 `ARGI_ADMIN_PASSWORD`，默认 `argiai-local`）。

### 方式 B：本地源码开发

```bash
make setup
# 可选：启动本机 Hermes 容器
make hermes
# 终端 1：启动后端 (http://127.0.0.1:4182)
make backend
# 终端 2：启动前端 (http://127.0.0.1:5180)
make frontend
```

### 运行测试与检查

```bash
make test
make build
```

---

## 四、目录结构

| 目录 | 说明 |
| :--- | :--- |
| `backend/` | FastAPI 精简后端、Hermes 适配层、ThinPolicy 确认门、SQLite 持久化与 pytest 测试 |
| `frontend/` | React + TypeScript + Vite + Tailwind + PWA 类 Codex 工作台前端 |
| `config/` | 基础配置（`base.yaml`）与模型/中转站预设（`providers.yaml`） |
| `ops/hermes/` | 本机 Hermes Agent 容器启动脚本（`start.sh`） |
| `ops/nginx/` | 生产 Nginx 静态托管与 `/api/` SSE 反向代理配置 |
| `docker-compose.yml` | Hermes + Backend + Frontend 全栈一键编排 |
