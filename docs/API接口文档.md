# ArgiAI 后端 API 接口文档

> 基础路径：同域 `/api/*`（公开健康检查位于 `/health` 与 `/healthz`）  
> 鉴权方式：除 `/health`、`/healthz`、`/api/auth/login` 外，全部接口须携带 `Authorization: Bearer <token>`（下载/SSE 亦支持 `?token=`）。未携带或已吊销 Token 一律返回 `HTTP 401`。  
> 统一错误格式：`{"code": "ERROR_CODE", "message": "中文错误提示"}`  
> 在线 OpenAPI 交互文档：开发模式访问 `http://127.0.0.1:4182/docs`。

---

## 一、健康探测与认证（`health` / `auth`）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/healthz` | 否 | 轻量存活探针，返回 `{"ok": true}` |
| `GET` | `/health` | 否 | 全量健康汇总（DB、文件沙箱、Hermes 网关延迟、默认模型、Skills/MCP 计数、运行统计） |
| `GET` | `/api/info` | 是 | 运行环境摘要、默认引擎与治理模式（`thin-policy`） |
| `POST` | `/api/auth/login` | 否 | 登录签发标准 RFC 7519 HS256 JWT（3 段 `header.payload.signature`）；入参 `{"account"|"username", "password", "remember"?: true}`，`remember=true` 签发 30 天（720h）长期 JWT，`false` 签发 24h 会话 JWT |
| `GET` | `/api/auth/me` | 是 | 查询当前登录态、账号、显示昵称、头像主题色与头衔（工作台与阿吉社区同源共享） |
| `POST` | `/api/auth/logout` | 是 | 立即吊销当前 JWT（`jti` 持久化写入 SQLite `revoked_tokens` 表，容器重启仍保持吊销） |
| `POST` | `/api/auth/password` | 是 | 校验当前密码并修改登录密码（PBKDF2-SHA256 哈希持久化） |

---

## 一之二、统一个人中心与全栈联动（`profile`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/profile` | 获取当前用户真实档案（昵称/头衔/简介/头像色）+ 工作台实时统计（对话/任务/记忆/文件/待审批）+ 最近会话/任务/记忆 + 社区真实收藏与报名 |
| `PATCH` | `/api/profile` | 修改用户昵称、头衔、简介、头像配色与偏好（实时同步至阿吉社区与工作台） |
| `POST` | `/api/profile/bookmarks/toggle` | 收藏/取消收藏社区内容并持久化至 SQLite |
| `POST` | `/api/profile/enrollments` | 记录社区活动/课程报名至 SQLite |
| `DELETE` | `/api/profile/enrollments?route=` | 移除对应报名记录 |

---

## 二、对话工作区（`sessions`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/sessions?q=` | 获取会话列表（按最近活跃倒序，支持关键词过滤） |
| `POST` | `/api/sessions` | 新建会话；入参 `{"title": "新对话", "runner"?: "hermes"|"direct"}` |
| `GET` | `/api/sessions/{session_id}` | 获取会话详情（含消息记录 `messages`、运行记录 `runs`、产物 `artifacts`、审批单 `approvals`） |
| `PATCH` | `/api/sessions/{session_id}` | 重命名或更新会话配置 |
| `DELETE` | `/api/sessions/{session_id}` | 软删除会话 |
| `POST` | `/api/sessions/{session_id}/messages` | 发送消息并异步发起运行（首轮消息自动触发后台 AI 标题生成）；入参 `{"prompt", "file_refs"?: [], "runner"?: ...}`，返回 `{"run_id", "status", "runner", "session_id"}` |
| `POST` | `/api/sessions/{session_id}/promote-task` | 一键将当前对话转为正式任务；入参 `{"title"?, "description"?, "run_immediately"?: false}` |

---

## 三、任务中心与 SSE 实时事件流（`tasks` / `runs`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/tasks?status=&q=` | 查询正式任务列表（附带最近运行与产物数） |
| `POST` | `/api/tasks` | 创建正式任务；入参 `{"title", "description"?, "runner"?, "run_immediately"?: false, "file_refs"?: []}` |
| `GET` | `/api/tasks/{task_id}` | 获取任务详情、历史运行、归档产物与最近运行事件 |
| `DELETE` | `/api/tasks/{task_id}` | 软删除任务 |
| `POST` | `/api/tasks/{task_id}/run` | 启动或重跑任务（支持请求头 `X-Idem-Key` 幂等防重） |
| `GET` | `/api/tasks/{task_id}/audit` | 导出四段审计回执（JSONL 字符串与条数） |
| `GET` | `/api/runs/{run_id}` | 查询单次执行状态、事件、产物与审批记录 |
| `GET` | `/api/runs/{run_id}/stream?after=0` | **SSE 实时事件流**（`text/event-stream`，支持 `after` 序号断线续传），事件类型包含 `message`、`authz`、`reasoning`、`delta`、`tool`、`confirmation`、`receipt`、`end` |
| `POST` | `/api/runs/{run_id}/stop` | 运行中协作式取消（Hermes 模式下同步转发至 `POST /v1/runs/{hermes_run_id}/stop`） |
| `GET` | `/api/artifacts?session_id=&task_id=&run_id=` | 查询归档产物列表 |

---

## 四、安全确认门（`approvals`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/approvals?status=&run_id=&session_id=` | 查询审批记录（`PENDING` / `APPROVED` / `REJECTED`）及待审批计数 |
| `GET` | `/api/approvals/{approval_id}` | 查看单条审批详情与参数快照 |
| `POST` | `/api/approvals/{approval_id}/decide` | 提交人工决定；入参 `{"decision": "approve"|"reject", "note"?: ""}`；若关联 Hermes 原生审批则自动按 `{"request_id", "execution_generation", "choice"}` 协议回传 Hermes Gateway，返回 `{"approval", "hermes_forwarded": true}` |

---

## 五、第二大脑：工作区文件与长期记忆（`files` / `memory`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/files?dir=` | 列出指定子目录文件与子文件夹 |
| `GET` | `/api/files/tree?q=` | 递归列出工作区全部文件（供 `@文件` 补全与右侧预览抽屉使用） |
| `GET` | `/api/files/read?path=` | 读取文本文件内容 |
| `POST` | `/api/files/write` | 新建或保存文件；入参 `{"path", "content"}`（严格限制在 `/workspace` 沙箱，路径穿越返回 `403`） |
| `POST` | `/api/files/mkdir` | 新建文件夹；入参 `{"path"}` |
| `POST` | `/api/files/upload` | `multipart/form-data` 上传文件（字段 `file` 与可选 `dir`） |
| `GET` | `/api/files/download?path=` | 下载原始文件（`Content-Disposition: attachment`） |
| `GET` | `/api/files/search?q=` | 工作区文本全文检索 |
| `DELETE` | `/api/files?path=` | 删除工作区文件或目录 |
| `GET` | `/api/memory?q=&state=` | 查询长期记忆（支持按状态 `adopted` / `cand` / `revoked` 与关键词过滤） |
| `POST` | `/api/memory` | 新增记忆；入参 `{"content", "scope"?, "candidate"?: false}` |
| `PATCH` | `/api/memory/{id}` | 修改记忆内容或分类 |
| `POST` | `/api/memory/{id}/adopt` | 采纳候选记忆使其在后续对话中生效 |
| `POST` | `/api/memory/{id}/revoke` | 撤销已生效记忆（不丢失，可恢复） |
| `POST` | `/api/memory/{id}/restore` | 恢复已撤销记忆 |
| `DELETE` | `/api/memory/{id}` | 永久删除记忆 |

---

## 六、能力与配置中心（`models` / `skills` / `mcp` / `hermes`）

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` / `PUT` | `/api/models/config` | 读取/保存模型中转站配置（支持预设、`api_key` 脱敏返回、可选 `sync_hermes: true` 同步写回 Hermes） |
| `POST` | `/api/models/probe` | 发起真实极简 `chat/completions` 连通性探测，返回模型、延迟与回复摘要 |
| `GET` | `/api/skills?enabled_only=` | 列出全部 Skill（含 Hermes 内置与用户导入） |
| `GET` | `/api/skills/{name}` | 查看 Skill 原始 `SKILL.md` 文档 |
| `POST` | `/api/skills/import` | 导入 Skill（支持 `url` / GitHub `owner/repo` / 粘贴 `content`），自动镜像同步至 `var/hermes/skills/argiai-custom/` |
| `POST` | `/api/skills/{name}/toggle` | 启停 Skill 并同步镜像目录 |
| `DELETE` | `/api/skills/{name}` | 卸载用户自定义 Skill |
| `GET` / `POST` | `/api/mcp/servers` | 查询/新增或更新标准 MCP 服务（`stdio` / `http`），自动同步写回 Hermes `config.yaml` 的 `mcp_servers` |
| `POST` | `/api/mcp/servers/{name}/toggle` | 启停 MCP 服务并同步 Hermes |
| `POST` | `/api/mcp/servers/{name}/test` | 实时探活并发现该 MCP 服务的全部工具与 Schema |
| `DELETE` | `/api/mcp/servers/{name}` | 删除 MCP 服务并同步 Hermes |
| `GET` | `/api/mcp/tools` | 汇总所有已启用 MCP 服务暴露的工具清单 |
| `GET` | `/api/hermes/status` | 查询 Hermes 容器网关状态、配置摘要与挂载信息 |
| `GET` / `PATCH` | `/api/hermes/params` | 读取与原子写回 32 项受控白名单参数（含 `approvals.mode`、`agent.max_turns`、`compression.*` 等；非白名单键返回 `422`） |
| `GET` | `/api/hermes/logs?lines=80` | 读取 Hermes 容器最近日志（宿主机有 Docker CLI 时） |

---

## 七、企业级多租户管理后台（`/api/admin/*`，需 `admin.access` 及对应细粒度 RBAC 权限）

> 租户隔离规则：平台超管可通过请求头 `X-Tenant-Id` 或查询参数 `tenant_id` 切换全平台/指定租户视角；非超管严格锁定在其所属租户，跨租户查询直接返回 `403 AUTH_FORBIDDEN`。

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| `GET` | `/api/admin/overview` | 仪表盘总览：核心 KPI、MySQL 16 表行数、引擎状态、多租户概览、待审批队列、近期运行与审计流 |
| `GET` / `POST` | `/api/admin/tenants` | 查询/新建独立租户（同步初始化物理文件沙箱，可选一键创建首位租户管理员） |
| `PATCH` / `DELETE` | `/api/admin/tenants/{tid}` | 修改租户套餐、6 项配额、系统提示词、启停状态（暂停即刻阻断该租户全部 JWT）或删除租户 |
| `GET` / `POST` | `/api/admin/users` | 多条件筛选/新建用户账号（支持跨租户或本租户分配角色与配额校验） |
| `PATCH` / `DELETE` | `/api/admin/users/{uid}` | 编辑用户信息、角色、租户、即时启停或删除账号 |
| `POST` | `/api/admin/users/{uid}/reset-password` | 管理员重置用户密码（PBKDF2-SHA256 持久化） |
| `POST` | `/api/admin/users/{uid}/force-logout` | 强制用户全终端下线（更新 `token_not_before`，既有 JWT 立即 401 失效） |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/roles` | 查询/新建/编辑/删除 RBAC 自定义角色与 24 项权限矩阵（内置 5 角色受保护） |
| `GET` | `/api/admin/features` | 查看 10 项全链路能力开关目录、平台默认、租户覆写及当前生效状态 + ThinPolicy 安全规则 |
| `PUT` | `/api/admin/features/global` | 修改平台全局默认能力开关 |
| `PUT` | `/api/admin/features/tenant/{tid}` | 修改或重置单租户能力开关（关闭后对应前台接口即时返回 `403 FEATURE_DISABLED`） |
| `PUT` | `/api/admin/policy` | 更新高危安全确认门规则（覆写审批、高危工具、Shell 特征、MCP 外发关键词）并实时热加载 |
| `GET` / `POST` / `DELETE` | `/api/admin/records/sessions` \| `tasks` \| `runs` \| `artifacts` | 全量会话/消息查看、任务/运行/四段回执/产物管理、软删恢复、彻底物理清除与强制停止运行 |
| `GET` | `/api/admin/approvals` | 全租户高危安全确认门审批队列查询（配合 `/api/approvals/{id}/decide` 一键裁决） |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/memories` \| `files` \| `community/records` | 跨租户长期记忆治理、租户隔离工作区文件读写与社区收藏/报名审计 |
| `GET` / `PUT` | `/api/admin/system/settings` | 查询数据库引擎与 18 表行数、调整并发上限、查看脱敏配置与吊销 JWT 黑名单（`/system/tokens/purge` 清理过期） |
| `GET` | `/api/admin/audit-logs` | 多维度检索与导出全量后台操作审计日志 |
| `GET` | `/api/admin/analytics/usage?days=14&tenant_id=` | Token 消耗、调用成功率、平均延迟、CNY 估算成本日趋势及按模型/租户分布 |
| `GET` / `PUT` / `POST` | `/api/admin/tenants/{tid}/model-config` \| `model-probe` | 配置、重置或探活单租户独立大模型中转站与专属 API Key（与平台共享通道完全隔离） |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/community/contents` | 阿吉社区动态 CMS 内容全量管理（发布/草稿/归档/置顶） |
| `GET` | `/api/community/contents`（公开免鉴权） | 阿吉社区门户读取已发布的动态 CMS 内容与详情（`/api/community/contents/{id}`） |
