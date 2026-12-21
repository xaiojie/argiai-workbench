# ArgiAI · 阿吉社区、智能工作台与多租户管理后台一体化工程

基于开源 **Hermes Agent** 内核打造的企业级三端一体化产品：**公开阿吉社区门户（`/`） + ArgiAI 智能工作台（`/workbench/`） + 企业级多租户管理后台（`/admin/`）**，全面采用 **MySQL 8.4** 持久化、标准 **RFC 7519 HS256 JWT** 同源单点登录与 **RBAC 权限治理**。

---

## 一、核心架构

```
统一入口 Nginx（同域单容器三 SPA，支持 HTTPS 与 PWA）
 ├─ /             ──▶ 阿吉社区 SPA（免登录浏览 + 动态 CMS 内容 + 真实 SSE 随行助理 + 个人中心）
 ├─ /workbench/   ──▶ ArgiAI 智能工作台 SPA（三栏可折叠调宽、AI 自动命名、安全确认门、第二大脑）
 ├─ /admin/       ──▶ 企业级后台管理系统 SPA（12 大治理模块：多租户、RBAC、能力开关、CMS、Token 趋势、运维）
 └─ /api/*        ──▶ FastAPI 多租户业务编排层（HS256 JWT + RBAC + 能力开关守卫 + ThinPolicy 确认门）
                        ├─ MySQL 8.4 持久化（18 张 InnoDB 表；本地单测自动兼容 SQLite WAL）
                        ├─ 租户隔离层（行级 tenant_id + 租户物理文件沙箱 + 租户独立模型 API Key）
                        ├─ Hermes 适配层（/v1/runs 真 SSE + /stop 取消 + authority 审批回传 + 32 项参数桥）
                        └─ 能力中心（OpenAI 兼容中转站 + 标准 SKILL.md + 标准 MCP stdio/HTTP）
                               │
                               ▼
                        Hermes Agent 容器（nousresearch/hermes-agent:latest）
```

---

## 二、快速启动（Docker Compose 一键部署）

```bash
bash deploy.sh
```

启动完成后访问：
- **阿吉社区（公开门户）**：`http://127.0.0.1:5180/`
- **ArgiAI 智能工作台**：`http://127.0.0.1:5180/workbench/`
- **企业级管理后台**：`http://127.0.0.1:5180/admin/`（默认超管账号 `owner`，密码见 `.env` 中 `ARGI_ADMIN_PASSWORD`）

### 本地开发与校验

```bash
make test                                  # 后端 pytest 单元测试（10 项全过）
cd frontend && pnpm typecheck && pnpm build # 工作台构建
cd admin && pnpm typecheck && pnpm build    # 管理后台构建
```

---

## 三、目录结构

| 目录 / 文件 | 说明 |
| :--- | :--- |
| `community/` | 阿吉社区前端源码（同源 JWT + 动态 CMS 展示 + 真实 SSE 助理 + 统一个人中心） |
| `frontend/` | ArgiAI 智能工作台前端源码（React 18 + Vite 6 + Tailwind 4 + PWA，联动能力开关与只读权限） |
| `admin/` | 企业级多租户管理后台源码（React 18 + Vite 6 + Tailwind 4，挂载 `/admin/`，12 大管理模块） |
| `backend/` | FastAPI 多租户后端、MySQL 8.4 / SQLite 双引擎数据层、RBAC/定价/审计、Hermes 适配层与单测 |
| `config/` | 基础配置（`base.yaml`）与模型/中转站预设（`providers.yaml`） |
| `ops/` | Hermes 初始化脚本、Nginx 三端统一反代配置、MySQL 每日滚动备份脚本、MCP 演示服务 |
| `docs/` | 完整交付文档（部署手册、功能清单、数据字典、API 文档、验收自检清单） |
| `docker-compose.yml` / `deploy.sh` | 一键全栈容器编排与初始化脚本 |

---

## 四、完整交付文档

- [部署与使用手册](docs/部署与使用手册.md)
- [功能清单与交互说明](docs/功能清单与交互说明.md)
- [数据模型与字段字典](docs/数据模型与字段字典.md)
- [API 接口文档](docs/API接口文档.md)
- [验收自检清单](docs/验收自检清单.md)
