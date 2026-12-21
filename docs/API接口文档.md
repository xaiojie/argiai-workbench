# ArgiAI 后端 API 接口文档（全量 109 个端点）

> 基础路径：同域 `/api/*`（公开健康检查位于 `/health` 与 `/healthz`）  
> 鉴权方式：除明确标注「免鉴权」的公开接口外，全部接口须携带 `Authorization: Bearer <JWT>`（文件下载与 SSE 亦支持 `?token=`）。未携带、过期或已吊销令牌一律返回 `HTTP 401`。  
> 统一错误格式：`{"code": "ERROR_CODE", "message": "中文错误提示", "detail"?: {...}}`  
> 在线 OpenAPI 交互文档：开发模式访问 `/api/docs`（JSON Schema：`/api/openapi.json`）。

---

## 一、系统健康探测与认证（`health` / `auth`）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/healthz` | 否 | 轻量存活探针，返回 `{"ok": true}` |
| `GET` | `/health` | 否 | 全量健康汇总（MySQL 引擎版本与 20 表状态、文件沙箱、Hermes 网关延迟、默认模型、Skills/MCP 计数、运行统计） |
| `GET` | `/api/info` | 是 | 运行环境摘要、默认引擎与治理模式（`thin-policy`） |
| `POST` | `/api/auth/login` | 否 | 校验账号密码与租户状态，签发标准 RFC 7519 HS256 JWT；入参 `{"account", "password", "remember"?: true}`，`remember=true` 签发 30 天（720h）JWT，`false` 签发 24h JWT |
| `GET` | `/api/auth/me` | 否* | 查询当前登录态、用户档案（含 `avatar_url`）、租户信息、生效能力开关与 RBAC 权限码（未登录返回 `401`） |
| `POST` | `/api/auth/logout` | 是 | 立即吊销当前 JWT（`jti` 持久化落库 `revoked_tokens`，容器重启仍保持失效） |
| `POST` | `/api/auth/password` | 是 | 校验原密码并修改登录密码（PBKDF2-SHA256 持久化） |

---

## 二、统一个人中心与头像服务（`profile` / `avatars`）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/profile` | 是 | 获取当前用户档案（含 `avatar_url`）+ 工作台统计（对话/任务/记忆/文件/待审批）+ 最近会话/任务/记忆 + 社区收藏与报名 |
| `PATCH` | `/api/profile` | 是 | 修改昵称、头衔、简介、头像配色、预设头像地址及个人偏好（三端实时同步） |
| `POST` | `/api/profile/avatar` | 是 | `multipart/form-data` 上传自定义头像（校验 PNG/JPG/WebP/GIF 魔数，≤ 2MB，落盘 `var/avatars/` 并自动清理旧头像） |
| `GET` | `/api/avatars/{filename}` | 否 | 公开只读返回已上传头像文件（强缓存 `immutable`，正则防路径穿越） |
| `POST` | `/api/profile/bookmarks/toggle` | 是 | 收藏/取消收藏社区文章或资源 |
| `POST` | `/api/profile/enrollments` | 是 | 提交并记录社区活动/课程报名 |
| `DELETE` | `/api/profile/enrollments?route=` | 是 | 移除对应报名记录 |

---

## 三、主对话工作区（`sessions`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/sessions?q=` | 获取当前租户会话列表（按最近活跃倒序，含 `model_key` 与 `approval_mode`） |
| `POST` | `/api/sessions` | 新建会话；入参 `{"title"?, "runner"?, "model_key"?}`（默认 `approval_mode="high_risk"`） |
| `GET` | `/api/sessions/{session_id}` | 获取会话详情（`messages`、`runs`、`artifacts`、`approvals`） |
| `PATCH` | `/api/sessions/{session_id}` | 更新会话标题、所选模型 `model_key` 或审批模式 `approval_mode`（`high_risk` / `always` / `auto`，普通成员设 `auto` 返回 `403`） |
| `DELETE` | `/api/sessions/{session_id}` | 软删除会话 |
| `POST` | `/api/sessions/{session_id}/messages` | 发送消息并异步启动执行（首轮消息自动 AI 凝练标题）；入参 `{"prompt", "file_refs"?: [], "model_key"?, "approval_mode"?}` |
| `POST` | `/api/sessions/{session_id}/promote-task` | 一键将当前对话转为正式任务 |

---

## 四、任务中心与 SSE 实时事件流（`tasks` / `runs` / `artifacts`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/tasks?status=&q=` | 查询正式任务列表（含最近运行状态与产物计数） |
| `POST` | `/api/tasks` | 创建正式任务；支持 `run_immediately: true` 立即执行 |
| `GET` | `/api/tasks/{task_id}` | 获取任务详情、历史运行、产物与事件流 |
| `DELETE` | `/api/tasks/{task_id}` | 软删除任务 |
| `POST` | `/api/tasks/{task_id}/run` | 启动或重跑任务（支持请求头 `X-Idem-Key` 幂等防重） |
| `GET` | `/api/tasks/{task_id}/audit` | 导出四段审计回执（JSONL 字符串与条数） |
| `GET` | `/api/runs/{run_id}` | 查询单次执行状态、事件、产物与审批单 |
| `GET` | `/api/runs/{run_id}/stream?after=0` | **SSE 实时事件流**（支持 `after` 序号断线续传），事件含 `message`、`authz`、`reasoning`、`delta`、`tool`、`confirmation`、`receipt`、`end` |
| `POST` | `/api/runs/{run_id}/stop` | 运行中实时停止（同步转发 Hermes `POST /v1/runs/{hermes_run_id}/stop` 并清理挂起审批） |
| `GET` | `/api/artifacts?session_id=&task_id=&run_id=` | 查询任务归档产物列表 |

---

## 五、安全确认门（`approvals`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/approvals?status=&run_id=&session_id=` | 查询当前租户待审批与历史审批记录 |
| `GET` | `/api/approvals/{approval_id}` | 查看单条审批详情与参数快照 |
| `POST` | `/api/approvals/{approval_id}/decide` | 提交人工决定 `{"decision": "approve"\|"reject", "note"?: ""}`；**强制校验审批点击归属权**（非管理员审批他人任务返回 `403`）；Hermes 任务同步回传 authority 协议 |

---

## 六、第二大脑：租户隔离文件沙箱与长期记忆（`files` / `memory`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/files?dir=` | 列出当前租户工作区子目录（非默认租户自动隔离至 `/workspace/tenants/{tenant_id}`） |
| `GET` | `/api/files/tree?q=` | 递归列出工作区文件树（支撑 `@文件` 补全与右侧预览抽屉） |
| `GET` | `/api/files/read?path=` | 读取文本文件内容 |
| `POST` | `/api/files/write` | 新建或保存文本文件（严格防路径穿越，越界返回 `403`） |
| `POST` | `/api/files/mkdir` | 新建子目录 |
| `POST` | `/api/files/upload` | `multipart/form-data` 上传文件 |
| `GET` | `/api/files/download?path=` | 下载原始文件（`Content-Disposition: attachment`） |
| `GET` | `/api/files/search?q=` | 工作区全文检索 |
| `DELETE` | `/api/files?path=` | 删除工作区文件或目录 |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/memory` \| `/api/memory/{memory_id}` | 查询、新增、编辑、永久删除长期记忆 |
| `POST` | `/api/memory/{memory_id}/adopt` \| `revoke` \| `restore` | 记忆生命周期流转（采纳生效 / 撤销 / 恢复） |

---

## 七、能力与配置中心（`models` / `skills` / `mcp` / `hermes`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/models/available` | 获取前台工作台对话框可选模型目录（按启用供应商分组、含开源图标与默认模型键；若租户启用独立覆写则仅返回该租户模型） |
| `GET` / `PUT` | `/api/models/config` | 读取/保存全局默认模型通道配置（API Key 脱敏返回） |
| `POST` | `/api/models/probe` | 发起真实 `chat/completions` 连通性探测 |
| `GET` / `POST` / `DELETE` | `/api/skills` \| `/api/skills/{name}` \| `/import` \| `/{name}/toggle` | Skill 列表、查看 `SKILL.md`、URL/粘贴导入、启停与卸载（实时镜像同步至 `var/hermes/skills/argiai-custom/`） |
| `GET` / `POST` / `DELETE` | `/api/mcp/servers` \| `/{name}` \| `/{name}/toggle` \| `/{name}/test` \| `/api/mcp/tools` | 标准 MCP（`stdio`/`http`）注册、启停、工具发现探活与自动同步 Hermes `config.yaml` |
| `GET` | `/api/hermes/status` | 查询 Hermes 容器网关状态与挂载摘要 |
| `GET` / `PATCH` | `/api/hermes/params` | 读取与原子写回 32 项白名单运行参数（非白名单返回 `422`） |
| `GET` | `/api/hermes/logs?lines=80` | 查看 Hermes 容器运行日志 |

---

## 八、阿吉社区公开 CMS 内容与公开媒体（免鉴权）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/community/contents` | 否 | 查询全站 5 大板块已发布内容；支持 `module`、`section_route`、`kind`、`q`、`limit`（最大 600）、`offset`、`lite=1`（省流量不含正文）及 `include_hidden=1`（附带被下线/软删的存量路由列表） |
| `GET` | `/api/community/contents/by-route?route=` | 否 | 按存量路由查询后台修改后的富文本正文与元数据 |
| `GET` | `/api/community/contents/{content_id}` | 否 | 获取单篇已发布文章完整富文本正文（草稿/归档/删除返回 `404`） |
| `GET` | `/api/cms-media/{filename}` | 否 | 公开只读分发富文本编辑器上传的封面图与插图（强缓存 `immutable`） |

---

## 九、企业级多租户管理后台（`/api/admin/*`，需 `admin.access` + 细粒度 RBAC 权限）

> 租户隔离：超管通过请求头 `X-Tenant-Id` 或参数 `tenant_id` 切换全平台/单租户视角；非超管严格锁定本租户，跨租户访问直接返回 `403 AUTH_FORBIDDEN`。

| 分组 | 方法与路径 | 说明 |
| :--- | :--- | :--- |
| **总览与计费** | `GET /api/admin/overview`<br>`GET /api/admin/analytics/usage?days=14&tenant_id=` | 核心 KPI、MySQL 20 表行数、引擎状态、待审批队列；7/14/30 天 Token 消耗、成功率和 CNY 成本趋势及按模型/租户分布 |
| **租户与独立模型** | `GET/POST /api/admin/tenants`<br>`PATCH/DELETE /api/admin/tenants/{tid}`<br>`GET/PUT /api/admin/tenants/{tid}/model-config`<br>`POST /api/admin/tenants/{tid}/model-probe` | 独立租户 CRUD、6 项配额、启停暂停；配置/重置/探活租户级独立大模型 Key 与中转站 |
| **用户与强制下线** | `GET/POST /api/admin/users`<br>`PATCH/DELETE /api/admin/users/{uid}`<br>`POST /api/admin/users/{uid}/reset-password`<br>`POST /api/admin/users/{uid}/force-logout` | 账号多维筛选、创建/跨租户迁移、启停、改密与全终端立即强制下线 |
| **RBAC 角色** | `GET/POST /api/admin/roles`<br>`PATCH/DELETE /api/admin/roles/{rid}` | 5 套内置角色与 24 项权限矩阵管理、自定义角色 CRUD |
| **开关与安全策略** | `GET /api/admin/features`<br>`PUT /api/admin/features/global`<br>`PUT /api/admin/features/tenant/{tid}`<br>`PUT /api/admin/policy` | 10 项全链路能力平台默认与租户覆写；ThinPolicy 高危确认门规则实时热更新 |
| **模型供应商与模型目录** | `GET/POST /api/admin/model-providers`<br>`PATCH/DELETE /api/admin/model-providers/{pid}`<br>`POST /api/admin/model-providers/{pid}/probe`<br>`POST /api/admin/model-providers/{pid}/fetch-models`<br>`GET/POST /api/admin/models`<br>`PATCH/DELETE /api/admin/models/{mid:path}`<br>`POST /api/admin/models/batch` | 模型供应商 CRUD、连通探活、**真实拉取上游 `/v1/models`**；模型目录增删改、开源图标配置、默认模型设置与批量启停/删除 |
| **全板块富文本 CMS** | `GET/POST /api/admin/community/contents`<br>`GET/PATCH/DELETE /api/admin/community/contents/{cid}`<br>`POST /api/admin/community/sync-catalog`<br>`POST /api/admin/community/media` | 全站 5 大板块文章分页检索（含各板块与状态统计）、富文本单篇读写与 XSS 清洗、一键同步 282 篇全站存量内容、**富文本封面/插图直传（≤ 8MB）** |
| **全量业务记录** | `GET /api/admin/records/sessions` \| `tasks` \| `runs` \| `artifacts`<br>`GET /api/admin/records/sessions/{sid}` \| `runs/{rid}/events`<br>`POST .../restore` \| `.../stop`<br>`DELETE .../sessions/{sid}` \| `tasks/{tid}` \| `artifacts/{aid}` | 全量业务记录审查、四段事件回放、强停运行、软删恢复与物理清除 |
| **高危审批与数据资产** | `GET /api/admin/approvals`<br>`GET/POST/PATCH/DELETE /api/admin/memories` \| `files`<br>`GET /api/admin/community/records` | 全租户待审批监管、记忆与租户物理文件沙箱治理、社区收藏/报名审计 |
| **系统运维与审计** | `GET/PUT /api/admin/system/settings`<br>`POST /api/admin/system/tokens/purge`<br>`GET /api/admin/audit-logs` | MySQL 20 表状态、并发上限、脱敏配置、吊销 JWT 清理、全量后台审计日志检索导出 |

---

## 十、内网无 Key 代理接口（仅 Docker 内网可达）

> 路径前缀：`/internal/llm/v1/*`（`POST /internal/llm/v1/chat/completions`、`GET /internal/llm/v1/models`）。  
> **公网隔离**：Nginx 仅反代 `/api/`、`/health`、`/healthz`，公网请求 `/internal/*` 无法触达后端；内网调用须携带 `HERMES_LLM_PROXY_KEY` 令牌，由后端动态注入真实上游 API Key 转发，确保 `argiai-hermes` 容器零真实密钥暴露。
