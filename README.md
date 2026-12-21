# ArgiAI · 阿吉社区与智能工作台一体化工程

基于开源 **Hermes Agent** 内核打造的一体化产品：**公开阿吉社区门户（`/`） + ArgiAI 智能工作台（`/workbench/`）**，采用同域单容器双 SPA + 精简 FastAPI 编排层 + Docker 一键部署架构。

---

## 一、核心架构

```
统一入口 Nginx (同域单容器，支持 HTTPS 与 PWA)
 ├─ /             ──▶ 阿吉社区 SPA (v8.30 完整版，免登录浏览，内嵌真实 SSE Argi 助理)
 ├─ /workbench/   ──▶ ArgiAI 智能工作台 SPA (三栏可折叠调宽、AI 自动命名、安全确认门、第二大脑)
 └─ /api/*        ──▶ 精简业务编排层 (FastAPI + SQLite WAL + ThinPolicy 确认门)
                        ├─ Hermes 适配层 (/v1/runs 真 SSE + /stop 取消 + authority 审批回传 + 32 项参数桥)
                        ├─ 第二大脑 (/workspace 共享文件沙箱 + 长期记忆)
                        └─ 能力中心 (OpenAI 兼容中转站 + 标准 SKILL.md + 标准 MCP stdio/HTTP)
                               │
                               ▼
                        Hermes Agent 容器 (nousresearch/hermes-agent:latest)
```

---

## 二、快速启动（Docker Compose 一键部署）

```bash
bash deploy.sh
```

启动完成后访问：
- **阿吉社区（公开门户）**：`http://127.0.0.1:5180/`
- **ArgiAI 智能工作台**：`http://127.0.0.1:5180/workbench/`（默认账号 `owner`，密码见 `.env` 中 `ARGI_ADMIN_PASSWORD`，默认 `argiai-local`）

### 本地开发与校验

```bash
make test    # 后端 pytest 单元测试（7 项全过）
make build   # 工作台 TypeScript 校验与生产构建
```

---

## 三、目录结构

| 目录 / 文件 | 说明 |
| :--- | :--- |
| `community/` | 阿吉社区前端源码（v8.30 + 同源鉴权 + 真实 SSE Argi 助理 + 工作台互通） |
| `frontend/` | ArgiAI 智能工作台前端源码（React 18 + Vite 6 + Tailwind 4 + PWA，挂载 `/workbench/`） |
| `backend/` | FastAPI 精简后端、Hermes 1.0.8 适配层、ThinPolicy 确认门、SQLite 持久化与 pytest 测试 |
| `config/` | 基础配置（`base.yaml`）与模型/中转站预设（`providers.yaml`） |
| `ops/` | Hermes 初始化/启动脚本、Nginx 统一双 SPA 反代配置、零依赖 MCP 演示服务 |
| `docs/` | 完整交付文档（部署手册、功能清单与交互说明、数据模型与字段字典、API 文档、验收自检清单） |
| `docker-compose.yml` / `deploy.sh` | 一键全栈容器编排与初始化脚本 |

---

## 四、完整交付文档

- [部署与使用手册](docs/部署与使用手册.md)
- [功能清单与交互说明](docs/功能清单与交互说明.md)
- [数据模型与字段字典](docs/数据模型与字段字典.md)
- [API 接口文档](docs/API接口文档.md)
- [验收自检清单](docs/验收自检清单.md)
