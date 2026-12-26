# ArgiAI · 阿吉社区、智能工作台与多租户管理后台一体化工程

基于开源 **Hermes Agent** 内核打造的企业级四端一体化产品：**公开阿吉社区门户（`/`） + Argi IM（`/im/`） + ArgiAI 智能工作台（`/workbench/`） + 企业级多租户管理后台（`/admin/`）**，全面采用 **MySQL 8.4（Schema v11，57 表）** 持久化、标准 **RFC 7519 HS256 JWT** 同源单点登录、**RBAC 权限治理**、**内网无 Key 代理安全加固** 与 **全板块专业富文本 CMS**。

---

> 2026-12-26 G1 行业包底座（Schema v11 · 57 表）已双服部署并完成浏览器验收，详见 [G1 行业包开通与验收](docs/G1行业包开通与验收.md)。新授权从「行业包与授权」发放，工作台顶部可切换实例。

## 一、核心架构

```
统一入口 Nginx（同域单容器四 SPA，支持 HTTPS 与 PWA，仅代理 /api/* 与 /health*）
 ├─ /             ──▶ 阿吉社区 SPA（5 大板块免登录浏览 + MySQL 全板块 CMS 实时同步 + 富文本文章页 /article/:id + 真实 SSE 随行助理 + 个人中心）
 ├─ /im/         ──▶ Argi IM（数字员工、消息与任务协作）
 ├─ /workbench/   ──▶ ArgiAI 智能工作台 SPA（三栏可折叠调宽、AI 自动命名、模型切换器、三态审批模式、内置个人中心与头像上传、安全确认门、第二大脑）
 ├─ /admin/       ──▶ 企业级后台管理系统 SPA（仅 URL 直达、前台零入口；治理模块：多租户、RBAC、能力开关、模型供应商与拉取、TipTap 全屏富文本 CMS、Token 趋势、运维）
 └─ /api/*        ──▶ FastAPI 多租户业务编排层（HS256 JWT + RBAC + 能力开关守卫 + ThinPolicy 确认门 + 密钥脱敏）
                        ├─ MySQL 8.4 持久化（Schema v11；本地单测自动兼容 SQLite WAL）
                        ├─ 租户隔离与安全层（行级 tenant_id + 租户物理文件沙箱 + C 端无 Shell 沙箱 + 审批点击归属校验 + 租户独立 API Key）
                        ├─ 内网无 Key LLM 代理（/internal/llm/v1/*，公网不可达，Hermes 容器零真实 sk- 密钥）
                        ├─ Hermes 适配层（/v1/runs 真 SSE + /stop 实时取消 + authority 审批回传 + 32 项参数桥）
                        └─ 能力中心（多供应商 + 上游 /v1/models 拉取 + 44 款开源图标 + 标准 SKILL.md + 标准 MCP stdio/HTTP）
                               │
                               ▼
                        Hermes Agent 容器（nousresearch/hermes-agent:latest，cap_drop ALL / no-new-privileges / 资源限额）
```

---

## 二、快速启动（Docker Compose 一键部署）

```bash
bash deploy.sh
```

启动完成后访问：
- **阿吉社区（公开门户）**：`http://127.0.0.1:5180/`
- **Argi IM**：`http://127.0.0.1:5180/im/`
- **ArgiAI 智能工作台**：`http://127.0.0.1:5180/workbench/`
- **企业级管理后台（直达 URL）**：`http://127.0.0.1:5180/admin/`（默认超管账号 `owner`，密码见 `.env` 中 `ARGI_ADMIN_PASSWORD`）

### 本地开发与校验

```bash
make test                                  # 后端 pytest 单元测试与工作台类型检查
cd frontend && pnpm typecheck && pnpm build # 工作台构建
cd admin && pnpm typecheck && pnpm build    # 管理后台构建（含 TipTap 富文本）
```

---

## 三、目录结构

| 目录 / 文件 | 说明 |
| :--- | :--- |
| `community/` | 阿吉社区前端源码（5 大板块实时接入 MySQL CMS + `/article/:id` 富文本阅读页 + 同源 JWT + 真实 SSE 助理 + 个人中心头像上传） |
| `im/` | Argi IM 独立 PWA，支持数字员工与任务协作 |
| `frontend/` | ArgiAI 智能工作台前端源码（React 18 + Vite 6 + Tailwind 4 + PWA，支持模型切换器、三态审批模式、内置个人中心与头像上传、前台零 `/admin` 入口） |
| `admin/` | 企业级多租户管理后台源码（挂载 `/admin/`，治理模块、模型供应商与 `/v1/models` 拉取、44 款开源图标、TipTap 全屏富文本 CMS 编辑器） |
| `backend/` | FastAPI 多租户后端、MySQL 8.4 / SQLite 双引擎数据层（Schema v11，57 表）、内网无 Key 代理、密钥脱敏、RBAC/审计、Hermes 适配层与 自动化单测 |
| `config/` | 基础配置（`base.yaml`）与模型/中转站预设（`providers.yaml`） |
| `ops/` | Hermes 初始化脚本、Nginx 四端统一反代配置、MySQL 每日滚动备份脚本、MCP 演示服务 |
| `docs/` | 完整一期交付文档包（部署手册、功能清单、数据字典、API 文档、验收自检清单、甲方试跑与验收确认函） |
| `TODO.md` | 项目实时总进度与二/三期规划清单 |
| `docker-compose.yml` / `deploy.sh` | 一键全栈容器编排与安全初始化脚本 |

---

## 四、完整交付文档

- [部署与使用手册](docs/部署与使用手册.md)
- [功能清单与交互说明](docs/功能清单与交互说明.md)
- [数据模型与字段字典](docs/数据模型与字段字典.md)
- [API 接口文档](docs/API接口文档.md)
- [验收自检清单](docs/验收自检清单.md)
- [甲方试跑与一期验收确认函](docs/甲方试跑与一期验收确认函.md)
