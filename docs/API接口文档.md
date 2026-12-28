# ArgiAI 后端 API 接口文档（全量 313 路径 / 391 操作）

> **更新日期**：2026-12-28（由运行期 FastAPI OpenAPI Schema 精确导出，0 重复 `operation_id` 警告）  
> **基础路径**：同域 `/api/*`（公开健康探针位于 `/health` 与 `/healthz`，内网无 Key 模型代理 `/internal/llm/v1/*` 仅容器内网可达）  
> **鉴权机制**：标准 RFC 7519 **HS256 JWT**（`Authorization: Bearer <JWT>`，文件下载与 SSE 支持 `?token=`），含应用 `audience/scope` 隔离与 MySQL 持久化吊销黑名单；未携带、过期或已吊销令牌一律返回 `HTTP 401`。  
> **多语言响应**：支持请求头 `X-Argi-Lang: zh-CN | ja | en`，全站 38 项统一错误码自动本地化；统一错误格式 `{"code": "ERROR_CODE", "message": "...", "detail"?: {...}}`。  
> **在线交互文档**：开发模式访问 `/api/docs`（OpenAPI JSON：`/api/openapi.json`）。

---

## 一、路由模块总览（32 个分组）

| 序号 | 业务分组 | 端点数 | 代表路径前缀 |
| :---: | :--- | :---: | :--- |
| 1 | **系统状态** | 3 | `/api/info` |
| 2 | **账户认证** | 9 | `/api/auth/login` |
| 3 | **统一个人中心** | 6 | `/api/profile` |
| 4 | **用户头像** | 1 | `/api/avatars/{filename}` |
| 5 | **多语言国际化** | 1 | `/api/i18n/translate` |
| 6 | **主对话工作区** | 7 | `/api/sessions` |
| 7 | **项目管理与交付物** | 7 | `/api/projects` |
| 8 | **任务与执行** | 10 | `/api/artifacts` |
| 9 | **安全确认门** | 3 | `/api/approvals` |
| 10 | **数字员工团队 · 多智能体协作** | 3 | `/api/teams/collaborate` |
| 11 | **第二大脑 · 文件** | 9 | `/api/files` |
| 12 | **第二大脑 · 记忆** | 7 | `/api/memory` |
| 13 | **三期 · 知识库与飞书联动** | 14 | `/api/kb/documents` |
| 14 | **能力与配置中心** | 21 | `/api/mcp/servers` |
| 15 | **Hermes 运行参数** | 4 | `/api/hermes/logs` |
| 16 | **积分钱包与在线支付** | 13 | `/api/billing/ledger` |
| 17 | **阿吉社区动态内容** | 4 | `/api/community/contents` |
| 18 | **CMS 公开媒体** | 1 | `/api/cms-media/{filename}` |
| 19 | **阿吉社区真实业务运营** | 20 | `/api/admin/community-ops/circles` |
| 20 | **方案受理** | 5 | `/api/admin/solution-requests` |
| 21 | **Argi IM 独立端 · P0 核心闭环** | 39 | `/api/im/admin/compliance` |
| 22 | **Argi IM P1/P2 商业化、互联与音视频** | 16 | `/api/im/admin/calls/config` |
| 23 | **二期 · Argi IM 数字员工协作与定时推送** | 29 | `/api/im/bots` |
| 24 | **二期 · 统一消息中心** | 3 | `/api/notifications` |
| 25 | **行业包** | 19 | `/api/admin/packs` |
| 26 | **行业包执行** | 7 | `/api/packs/instances/{instance_id}/knowledge` |
| 27 | **三期 · 邮件管家** | 15 | `/api/mail/accounts` |
| 28 | **三期 · Odoo ERP 集成** | 7 | `/api/odoo/config` |
| 29 | **三期 · 轻量进化实验室** | 7 | `/api/evolution/proposals` |
| 30 | **后台管理系统 (/admin)** | 69 | `/api/admin/analytics/usage` |
| 31 | **管理后台 · 计费积分与支付治理** | 17 | `/api/admin/billing/config` |
| 32 | **平台基础设施开关** | 15 | `/api/admin/platform/auth-config` |

---

## 二、全量接口明细

### 1. 系统状态（3）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/info` | JWT | Api Info |
| `GET` | `/health` | 公开 | Health |
| `GET` | `/healthz` | 公开 | Healthz |

### 2. 账户认证（9）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/login` | 公开 | Login |
| `POST` | `/api/auth/login-phone` | JWT | Login By Phone |
| `POST` | `/api/auth/logout` | JWT | Logout |
| `GET` | `/api/auth/me` | JWT | Me |
| `POST` | `/api/auth/password` | JWT | Change Password |
| `GET` | `/api/auth/public-config` | 公开 | 公开免登录接口：供登录弹窗/登录页查询当前已开启的注册、邀请码与手机号登录方式。 |
| `POST` | `/api/auth/register` | 公开 | Self Register |
| `POST` | `/api/auth/sms/send` | 公开 | Send Sms Otp |
| `POST` | `/api/auth/token/exchange` | JWT | 签发指定应用作用域（community / im / workbench）的受限短效 JWT，实现多端同根身份隔离。 |

### 3. 统一个人中心（6）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/profile` | JWT | Get Profile |
| `PATCH` | `/api/profile` | JWT | Update Profile |
| `POST` | `/api/profile/avatar` | JWT | 上传并持久化用户自定义头像（支持 PNG/JPG/WebP/GIF，最大 2MB，三端实时生效）。 |
| `POST` | `/api/profile/bookmarks/toggle` | JWT | Toggle Bookmark |
| `POST` | `/api/profile/enrollments` | JWT | Add Enrollment |
| `DELETE` | `/api/profile/enrollments` | JWT | Remove Enrollment |

### 4. 用户头像（1）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/avatars/{filename}` | 公开只读 | Serve Avatar |

### 5. 多语言国际化（1）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/i18n/translate` | JWT | Translate Batch |

### 6. 主对话工作区（7）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/sessions` | JWT | List Sessions |
| `POST` | `/api/sessions` | JWT | Create Session |
| `GET` | `/api/sessions/{session_id}` | JWT | Get Session Detail |
| `PATCH` | `/api/sessions/{session_id}` | JWT | Update Session |
| `DELETE` | `/api/sessions/{session_id}` | JWT | Delete Session |
| `POST` | `/api/sessions/{session_id}/messages` | JWT | Send Message |
| `POST` | `/api/sessions/{session_id}/promote-task` | JWT | 将当前对话一键转为正式异步任务（提取完整多轮上下文摘要、可选归属项目与数字员工团队，完成后回流原对话）。 |

### 7. 项目管理与交付物（7）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/projects` | JWT | List Projects |
| `POST` | `/api/projects` | JWT | Create Project |
| `PUT` | `/api/projects/{project_id}` | JWT | Update Project |
| `DELETE` | `/api/projects/{project_id}` | JWT | Delete Project |
| `POST` | `/api/projects/{project_id}/deliverables` | JWT | Add Project Deliverable |
| `POST` | `/api/projects/{project_id}/sessions` | JWT | Create Project Session |
| `GET` | `/api/projects/{project_id}/workspace` | JWT | 返回完整项目工作区树：资料知识库 / 对话记录 / 数字员工团队 / 任务与审批 / 交付物历史版本 / 多智能体协作记录。 |

### 8. 任务与执行（10）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/artifacts` | JWT | List Artifacts |
| `GET` | `/api/runs/{run_id}` | JWT | Get Run |
| `POST` | `/api/runs/{run_id}/stop` | JWT | Stop Run |
| `GET` | `/api/runs/{run_id}/stream` | JWT | Stream Run |
| `GET` | `/api/tasks` | JWT | List Tasks |
| `POST` | `/api/tasks` | JWT | Create Task |
| `GET` | `/api/tasks/{task_id}` | JWT | Get Task Detail |
| `DELETE` | `/api/tasks/{task_id}` | JWT | Delete Task |
| `GET` | `/api/tasks/{task_id}/audit` | JWT | Export Task Audit |
| `POST` | `/api/tasks/{task_id}/run` | JWT | Run Task |

### 9. 安全确认门（3）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/approvals` | JWT | List Approvals |
| `GET` | `/api/approvals/{approval_id}` | JWT | Get Approval |
| `POST` | `/api/approvals/{approval_id}/decide` | JWT | Decide Approval |

### 10. 数字员工团队 · 多智能体协作（3）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/teams/collaborate` | JWT | 发起一次真实 3 阶段多智能体协作（主控拆解 → N 专家并行执行 → 审核汇总交付）。 |
| `GET` | `/api/teams/runs` | JWT | List Team Runs |
| `GET` | `/api/teams/runs/{run_id}` | JWT | Get Team Run |

### 11. 第二大脑 · 文件（9）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/files` | JWT | List Files |
| `DELETE` | `/api/files` | JWT | Delete File |
| `GET` | `/api/files/download` | JWT | Download File |
| `POST` | `/api/files/mkdir` | JWT | Make Dir |
| `GET` | `/api/files/read` | JWT | Read File |
| `GET` | `/api/files/search` | JWT | Search Files |
| `GET` | `/api/files/tree` | JWT | List Files Tree |
| `POST` | `/api/files/upload` | JWT | Upload File |
| `POST` | `/api/files/write` | JWT | Write File |

### 12. 第二大脑 · 记忆（7）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/memory` | JWT | List Memories |
| `POST` | `/api/memory` | JWT | Create Memory |
| `PATCH` | `/api/memory/{memory_id}` | JWT | Update Memory |
| `DELETE` | `/api/memory/{memory_id}` | JWT | Delete Memory |
| `POST` | `/api/memory/{memory_id}/adopt` | JWT | Adopt Memory |
| `POST` | `/api/memory/{memory_id}/restore` | JWT | Restore Memory |
| `POST` | `/api/memory/{memory_id}/revoke` | JWT | Revoke Memory |

### 13. 三期 · 知识库与飞书联动（14）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/kb/documents` | JWT | List Kb Documents |
| `POST` | `/api/kb/documents` | JWT | Save Kb Document |
| `POST` | `/api/kb/documents/upload` | JWT | Upload Kb Document |
| `DELETE` | `/api/kb/documents/{did}` | JWT | Delete Kb Document |
| `GET` | `/api/kb/feishu-config` | JWT | Get Feishu Config |
| `PUT` | `/api/kb/feishu-config` | JWT | Save Feishu Config |
| `POST` | `/api/kb/feishu-test` | JWT | Test Feishu Connection |
| `POST` | `/api/kb/retrieve` | JWT | 三层知识库实时 RAG 检索调试接口（同时验证个人私有库隔离与整站 282 篇命中效果）。 |
| `POST` | `/api/kb/save-from-community` | JWT | 将阿吉社区的任意整站文章一键转存到当前用户的个人私有知识库（可自由二次批注编辑）。 |
| `GET` | `/api/kb/site-articles` | JWT | 整站知识库实时视图：浏览与检索全站 282 篇已发布社区文章，支持一键转存至个人知识库。 |
| `GET` | `/api/kb/spaces` | JWT | List Kb Spaces |
| `POST` | `/api/kb/spaces` | JWT | Create Kb Space |
| `DELETE` | `/api/kb/spaces/{sid}` | JWT | Delete Kb Space |
| `POST` | `/api/kb/spaces/{sid}/sync-feishu` | JWT | Sync Kb Space From Feishu |

### 14. 能力与配置中心（21）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/mcp/servers` | JWT | List Mcp Servers |
| `POST` | `/api/mcp/servers` | JWT | Upsert Mcp Server |
| `DELETE` | `/api/mcp/servers/{name}` | JWT | Delete Mcp Server |
| `POST` | `/api/mcp/servers/{name}/test` | JWT | Test Mcp Server |
| `POST` | `/api/mcp/servers/{name}/toggle` | JWT | Toggle Mcp Server |
| `GET` | `/api/mcp/tools` | JWT | List Mcp Tools |
| `GET` | `/api/models/available` | JWT | 前台工作台与社区助理抽屉拉取当前已启用的模型列表（含平台模型、个人 BYOK 模型与多策略配置）。 |
| `GET` | `/api/models/config` | JWT | Get Model Config |
| `PUT` | `/api/models/config` | JWT | Save Model Config |
| `PUT` | `/api/models/my-preferences` | JWT | Update My Model Preferences |
| `POST` | `/api/models/my-providers` | JWT | Create My Model Provider |
| `POST` | `/api/models/my-providers/probe` | JWT | Probe My Model Provider |
| `PUT` | `/api/models/my-providers/{provider_id}` | JWT | Update My Model Provider |
| `DELETE` | `/api/models/my-providers/{provider_id}` | JWT | Delete My Model Provider |
| `GET` | `/api/models/my-settings` | JWT | 获取当前用户的三层模型配置：来源（平台积分/企业API/个人BYOK）、调度策略、多模态分工与个人通道列表。 |
| `POST` | `/api/models/probe` | JWT | Probe Model |
| `GET` | `/api/skills` | JWT | List Skills |
| `POST` | `/api/skills/import` | JWT | Import Skill |
| `GET` | `/api/skills/{name}` | JWT | Get Skill Detail |
| `DELETE` | `/api/skills/{name}` | JWT | Uninstall Skill |
| `POST` | `/api/skills/{name}/toggle` | JWT | Toggle Skill |

### 15. Hermes 运行参数（4）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/hermes/logs` | JWT | Hermes Logs |
| `GET` | `/api/hermes/params` | JWT | Get Hermes Params |
| `PATCH` | `/api/hermes/params` | JWT | Patch Hermes Params |
| `GET` | `/api/hermes/status` | JWT | Hermes Status |

### 16. 积分钱包与在线支付（13）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/billing/ledger` | JWT | Get My Ledger |
| `GET` | `/api/billing/orders` | JWT | Get My Orders |
| `POST` | `/api/billing/orders` | JWT | Create Order |
| `GET` | `/api/billing/orders/{order_no}` | JWT | Get Order Status |
| `POST` | `/api/billing/orders/{order_no}/manual-submit` | JWT | Submit Manual Transfer |
| `POST` | `/api/billing/orders/{order_no}/sandbox-pay` | JWT | 测试沙箱一键模拟支付：严格受后台 sandbox_enabled 开关与归属权双重保护，且支持幂等防重。 |
| `GET` | `/api/billing/packages` | JWT | Get Billing Packages |
| `POST` | `/api/billing/redeem` | JWT | Redeem Credit Code |
| `GET` | `/api/billing/wallet` | JWT | Get My Wallet |
| `GET` | `/api/billing/webhooks/epay` | 平台验签 | Webhook Epay |
| `POST` | `/api/billing/webhooks/epay` | 平台验签 | Webhook Epay |
| `POST` | `/api/billing/webhooks/stripe` | 平台验签 | Webhook Stripe |
| `POST` | `/api/billing/webhooks/{provider}` | 平台验签 | 预留微信支付 V3 / 支付宝官方异步回调统一接收端点（配置正式私钥与证书后按规范验签解密）。 |

### 17. 阿吉社区动态内容（4）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/community/contents` | 公开只读 | List Public Contents |
| `GET` | `/api/community/contents/by-route` | 公开只读 | Get Public Content By Route |
| `GET` | `/api/community/contents/{content_id}` | 公开只读 | Get Public Content |
| `GET` | `/api/community/pack-samples` | JWT | Public Pack Samples |

### 18. CMS 公开媒体（1）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/cms-media/{filename}` | 公开只读 | Serve Cms Media |

### 19. 阿吉社区真实业务运营（20）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/admin/community-ops/circles` | JWT + 管理员 RBAC | Admin List Circle Memberships |
| `POST` | `/api/admin/community-ops/circles/{membership_id}/decide` | JWT + 管理员 RBAC | Admin Decide Circle Membership |
| `GET` | `/api/admin/community-ops/events` | JWT + 管理员 RBAC | Admin List Event Registrations |
| `PATCH` | `/api/admin/community-ops/events/{reg_id}` | JWT + 管理员 RBAC | Admin Update Event Registration |
| `GET` | `/api/admin/community-ops/submissions` | JWT + 管理员 RBAC | Admin List Submissions |
| `POST` | `/api/admin/community-ops/submissions/{sub_id}/decide` | JWT + 管理员 RBAC | Admin Decide Submission |
| `GET` | `/api/community/circles/counts` | 公开只读 | Public Circle Counts |
| `GET` | `/api/community/circles/my` | JWT | My Circles |
| `GET` | `/api/community/circles/{slug}/dms` | JWT | List Circle Dms Api |
| `POST` | `/api/community/circles/{slug}/dms` | JWT | Send Circle Dm Api |
| `POST` | `/api/community/circles/{slug}/join` | JWT | Join Circle Api |
| `POST` | `/api/community/circles/{slug}/leave` | JWT | Leave Circle Api |
| `GET` | `/api/community/circles/{slug}/status` | JWT | Get Circle Status |
| `GET` | `/api/community/events/counts` | 公开只读 | Public Event Counts |
| `POST` | `/api/community/events/register` | JWT | Register Community Event |
| `GET` | `/api/community/events/registrations` | JWT | My Event Registrations |
| `POST` | `/api/community/events/registrations/{reg_id}/cancel` | JWT | Cancel My Event Registration |
| `GET` | `/api/community/submissions` | JWT | List My Submissions |
| `POST` | `/api/community/submissions` | JWT | Create Community Submission |
| `POST` | `/api/community/submissions/{sub_id}/withdraw` | JWT | Withdraw My Submission |

### 20. 方案受理（5）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/admin/solution-requests` | JWT + 管理员 RBAC | Inbox |
| `PATCH` | `/api/admin/solution-requests/{request_id}` | JWT + 管理员 RBAC | Handle |
| `POST` | `/api/community/solution-requests` | JWT | Submit Solution |
| `GET` | `/api/community/solution-requests` | JWT | My Requests |
| `POST` | `/api/community/solution-requests/{request_id}/withdraw` | JWT | Withdraw |

### 21. Argi IM 独立端 · P0 核心闭环（39）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/im/admin/compliance` | JWT + 管理员 RBAC | Admin Get Compliance |
| `PUT` | `/api/im/admin/compliance` | JWT + 管理员 RBAC | Admin Save Compliance |
| `GET` | `/api/im/admin/moderation-logs` | JWT + 管理员 RBAC | Admin List Moderation Logs |
| `GET` | `/api/im/admin/moderation-rules` | JWT + 管理员 RBAC | Admin List Moderation Rules |
| `POST` | `/api/im/admin/moderation-rules` | JWT + 管理员 RBAC | Admin Create Moderation Rule |
| `PATCH` | `/api/im/admin/moderation-rules/{rid}` | JWT + 管理员 RBAC | Admin Update Moderation Rule |
| `DELETE` | `/api/im/admin/moderation-rules/{rid}` | JWT + 管理员 RBAC | Admin Delete Moderation Rule |
| `GET` | `/api/im/admin/reports` | JWT + 管理员 RBAC | Admin List Reports |
| `POST` | `/api/im/admin/reports/{rid}/resolve` | JWT + 管理员 RBAC | Admin Resolve Report |
| `PATCH` | `/api/im/admin/tenants/{tid}/im-policy` | JWT + 管理员 RBAC | Admin Update Tenant Im Policy |
| `PATCH` | `/api/im/admin/users/{uid}/im-status` | JWT + 管理员 RBAC | Admin Update User Im Status |
| `POST` | `/api/im/channels/dm` | JWT | Open Dm Channel |
| `PATCH` | `/api/im/channels/{cid}` | JWT | Update Channel |
| `GET` | `/api/im/channels/{cid}/files` | JWT | List Channel Files Api |
| `GET` | `/api/im/channels/{cid}/members` | JWT | List Channel Members |
| `POST` | `/api/im/channels/{cid}/members` | JWT | Add Channel Members |
| `DELETE` | `/api/im/channels/{cid}/members/{member_type}/{member_id}` | JWT | Remove Channel Member Api |
| `POST` | `/api/im/channels/{cid}/mute` | JWT | Mute Channel Api |
| `POST` | `/api/im/channels/{cid}/read` | JWT | Mark Channel Read Api |
| `GET` | `/api/im/channels/{cid}/tasks` | JWT | List Channel Tasks Api |
| `POST` | `/api/im/channels/{cid}/tasks` | JWT | Create Channel Task Api |
| `POST` | `/api/im/community/ensure-group` | JWT | 社区圈子/课程/活动报名或打开群聊时，自动绑定并加入唯一 Argi IM 主群（可选展示微信/飞书通知群入口，不搬运聊天正文）。 |
| `GET` | `/api/im/contacts/org` | JWT | List Org Contacts |
| `GET` | `/api/im/contacts/search` | JWT | Search Contacts |
| `GET` | `/api/im/demo/accounts` | JWT | 列出当前租户已预置的 Argi IM 演示组织可登录账号（明确标识示例身份，便于双端真人互测）。 |
| `POST` | `/api/im/demo/seed` | JWT | 一键为当前租户幂等初始化 Argi IM 演示组织（4 位可登录同事 + 3 位数字员工 + 协作群 + 私聊 + 任务卡与行业包审批卡）。 |
| `GET` | `/api/im/friends` | JWT | List Friends |
| `POST` | `/api/im/friends/request` | JWT | 发起好友 / 数字员工互联双确认申请（R-02 / R-07）：严禁 AI 自主发起，数字员工必须经主人授权发起并由对方真人/主人确认。 |
| `POST` | `/api/im/friends/{fid}/decide` | JWT | Decide Friendship |
| `GET` | `/api/im/messages/search` | JWT | Search Messages Api |
| `DELETE` | `/api/im/messages/{mid}` | JWT | Soft Delete Message Api |
| `POST` | `/api/im/messages/{mid}/forward` | JWT | Forward Message Api |
| `POST` | `/api/im/messages/{mid}/pin` | JWT | Pin Message Api |
| `POST` | `/api/im/messages/{mid}/recall` | JWT | Recall Message Api |
| `POST` | `/api/im/pack-approval/decide` | JWT | IM 和工作台走同一审批事务，额外校验当前群和原卡身份。 |
| `GET` | `/api/im/profile` | JWT | Get Im Profile |
| `PATCH` | `/api/im/profile` | JWT | Update Im Profile |
| `POST` | `/api/im/reports` | JWT | Create Report Api |
| `POST` | `/api/im/tasks/{task_id}/run` | JWT | Run Channel Task Api |

### 22. Argi IM P1/P2 商业化、互联与音视频（16）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `PUT` | `/api/im/admin/calls/config` | JWT + 管理员 RBAC | Save Im Call Config |
| `POST` | `/api/im/admin/compliance/test` | JWT + 管理员 RBAC | 管理员测试当前内容审核通道（本地词库 / 阿里云绿网 / 腾讯云天御 TMS / 自定义 Webhook）。 |
| `GET` | `/api/im/bot-links` | JWT | List Im Bot Links |
| `POST` | `/api/im/bot-links` | JWT | Create Im Bot Link |
| `POST` | `/api/im/bot-links/{link_id}/decide` | JWT | Decide Im Bot Link |
| `GET` | `/api/im/calls/config` | JWT | Get Im Call Config |
| `GET` | `/api/im/calls/incoming` | JWT | Poll Incoming Im Calls |
| `POST` | `/api/im/calls/start` | JWT | Start Im Call |
| `GET` | `/api/im/calls/{call_id}` | JWT | Get Im Call State |
| `POST` | `/api/im/calls/{call_id}/signal` | JWT | Signal Im Call |
| `POST` | `/api/im/channels/{cid}/bot-relay` | JWT | 在群聊中触发两位已互联数字员工的受控接力讨论，达到上限自动熔断并提示真人介入（R-08）。 |
| `PATCH` | `/api/im/channels/{cid}/members/{member_type}/{member_id}/seat` | JWT | Set Channel Member Seat Api |
| `GET` | `/api/im/channels/{cid}/p2-settings` | JWT | Get Channel P2 Settings |
| `PATCH` | `/api/im/channels/{cid}/p2-settings` | JWT | Update Channel P2 Settings |
| `POST` | `/api/im/channels/{cid}/tasks/reconcile` | JWT | 对会话内所有任务卡与底层 tasks/runs 权威状态执行幂等对账，异常失联状态落 unknown 待人工核对。 |
| `GET` | `/api/im/quotas/me` | JWT | Get My Im Quotas |

### 23. 二期 · Argi IM 数字员工协作与定时推送（29）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/im/bots` | JWT | List Bots |
| `POST` | `/api/im/bots` | JWT | Create Bot |
| `PATCH` | `/api/im/bots/{bid}` | JWT | Update Bot |
| `DELETE` | `/api/im/bots/{bid}` | JWT | Delete Bot |
| `GET` | `/api/im/channels` | JWT | List Channels |
| `POST` | `/api/im/channels` | JWT | Create Channel |
| `DELETE` | `/api/im/channels/{cid}` | JWT | Delete Channel |
| `GET` | `/api/im/channels/{cid}/messages` | JWT | List Channel Messages |
| `POST` | `/api/im/channels/{cid}/messages` | JWT | Send Channel Message |
| `POST` | `/api/im/channels/{cid}/messages/stream` | JWT | 数字员工群聊/私聊真 SSE 流式接口：毫秒级逐 token 推送回复，全链路挂载输入+输出双侧合规审核。 |
| `GET` | `/api/im/connectors` | JWT | List Connectors |
| `POST` | `/api/im/connectors` | JWT | Create Connector |
| `GET` | `/api/im/connectors/policy` | JWT | Get Connector Policy |
| `PUT` | `/api/im/connectors/policy` | JWT | Update Connector Policy |
| `GET` | `/api/im/connectors/providers` | JWT | List Connector Providers |
| `PATCH` | `/api/im/connectors/{cid}` | JWT | Update Connector |
| `DELETE` | `/api/im/connectors/{cid}` | JWT | Delete Connector |
| `GET` | `/api/im/connectors/{cid}/logs` | JWT | List Connector Logs |
| `POST` | `/api/im/connectors/{cid}/register-telegram` | JWT | Register Telegram Connector Webhook |
| `POST` | `/api/im/connectors/{cid}/simulate-inbound` | JWT | 在页面直接模拟一条外部 IM 入站消息，完整走通「个人知识库 RAG + 绑定机器人 + 会话镜像」全链路。 |
| `POST` | `/api/im/connectors/{cid}/test` | JWT | Test Connector Outbound |
| `POST` | `/api/im/connectors/{cid}/webhook` | 平台验签 | 外部 IM 平台统一回调入口（飞书/企微/钉钉/Telegram/Slack/Discord/自定义通道），按平台原生签名/加解密鉴权。 |
| `GET` | `/api/im/connectors/{cid}/webhook` | 平台验签 | 外部 IM 平台统一回调入口（飞书/企微/钉钉/Telegram/Slack/Discord/自定义通道），按平台原生签名/加解密鉴权。 |
| `POST` | `/api/im/messages/{mid}/promote-task` | JWT | 「转为工作」：在唯一任务主账创建任务，并在消息流中插入四阶段交办任务卡（已交办 → 执行中 → 待你确认 → 已交付）。 |
| `GET` | `/api/im/scheduled-jobs` | JWT | List Scheduled Jobs |
| `POST` | `/api/im/scheduled-jobs` | JWT | Create Scheduled Job |
| `PATCH` | `/api/im/scheduled-jobs/{jid}` | JWT | Update Scheduled Job |
| `DELETE` | `/api/im/scheduled-jobs/{jid}` | JWT | Delete Scheduled Job |
| `POST` | `/api/im/scheduled-jobs/{jid}/run-now` | JWT | Run Scheduled Job Now |

### 24. 二期 · 统一消息中心（3）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/notifications` | JWT | List Notifications |
| `POST` | `/api/notifications/broadcast` | JWT | Broadcast Notification |
| `POST` | `/api/notifications/read` | JWT | Mark Notifications Read |

### 25. 行业包（19）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/admin/packs` | JWT + 管理员 RBAC | Admin Catalog |
| `POST` | `/api/admin/packs` | JWT + 管理员 RBAC | Create Pack |
| `POST` | `/api/admin/packs/grants` | JWT + 管理员 RBAC | Grant |
| `POST` | `/api/admin/packs/grants/{entitlement_id}/revoke` | JWT + 管理员 RBAC | Revoke |
| `POST` | `/api/admin/packs/{pack_id}/publish` | JWT + 管理员 RBAC | Publish |
| `POST` | `/api/admin/packs/{pack_id}/versions` | JWT + 管理员 RBAC | Add Version |
| `GET` | `/api/packs` | JWT | Catalog |
| `GET` | `/api/packs/demo/{pack_slug}` | JWT | 只列出本人可推送的活跃群和租户内未归档的项目。 |
| `POST` | `/api/packs/demo/{pack_slug}/deliverables/{deliverable_id}/decide` | JWT | Decide Pack Demo |
| `POST` | `/api/packs/demo/{pack_slug}/deliverables/{deliverable_id}/push-im` | JWT | Push Pack Demo To Im |
| `POST` | `/api/packs/demo/{pack_slug}/deliverables/{deliverable_id}/revise` | JWT | Revise Pack Demo |
| `POST` | `/api/packs/demo/{pack_slug}/reset` | JWT | Reset Pack Demo |
| `POST` | `/api/packs/demo/{pack_slug}/run` | JWT | Run Pack Demo Workflow |
| `POST` | `/api/packs/demo/{pack_slug}/skus/{sku_id}/fact-card` | JWT | Update Demo Fact Card |
| `POST` | `/api/packs/instances` | JWT | Install |
| `GET` | `/api/packs/instances/{instance_id}` | JWT | Context |
| `POST` | `/api/packs/request-access` | JWT | 普通成员向本租户管理员发起行业包开通申请通知。 |
| `POST` | `/api/packs/self-trial` | JWT | 管理员（平台超管或租户管理员）在工作台目录一键为本租户开通短期试用，避免卡死在静态提示文案。 |
| `POST` | `/api/packs/workspaces` | JWT | Create Workspace |

### 26. 行业包执行（7）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/packs/instances/{instance_id}/knowledge` | JWT | Knowledge |
| `POST` | `/api/packs/instances/{instance_id}/knowledge` | JWT | Add Knowledge |
| `GET` | `/api/packs/instances/{instance_id}/tasks` | JWT | List Tasks |
| `POST` | `/api/packs/instances/{instance_id}/tasks` | JWT | Start |
| `POST` | `/api/packs/instances/{instance_id}/tasks/{task_id}/decide` | JWT | Decide |
| `POST` | `/api/packs/instances/{instance_id}/tasks/{task_id}/reconcile` | JWT | Reconcile |
| `POST` | `/api/packs/instances/{instance_id}/tasks/{task_id}/revise` | JWT | Revise |

### 27. 三期 · 邮件管家（15）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/mail/accounts` | JWT | List Mail Accounts |
| `POST` | `/api/mail/accounts` | JWT | Create Mail Account |
| `DELETE` | `/api/mail/accounts/{aid}` | JWT | Delete Mail Account |
| `POST` | `/api/mail/accounts/{aid}/sync` | JWT | Sync Mail Account |
| `POST` | `/api/mail/accounts/{aid}/test` | JWT | Test Mail Account |
| `POST` | `/api/mail/auto-detect` | JWT | 根据邮箱地址自动推导 IMAP/SMTP 服务器配置（常见大厂直查 + 企业域名 DNS MX 反查）。 |
| `GET` | `/api/mail/messages` | JWT | List Mail Messages |
| `POST` | `/api/mail/messages/draft` | JWT | Create Mail Draft |
| `POST` | `/api/mail/messages/{mid}/ai-assist` | JWT | Ai Assist Mail |
| `POST` | `/api/mail/messages/{mid}/ai-assist/stream` | JWT | 邮件管家 AI 摘要与回复草拟真 SSE 流式接口。 |
| `POST` | `/api/mail/messages/{mid}/approve-send` | JWT | Approve And Send Mail |
| `POST` | `/api/mail/messages/{mid}/request-send` | JWT | 提交外发邮件申请：强制接入高危安全确认门（confirmations），经人工审批后才通过 SMTP 外发。 |
| `GET` | `/api/mail/platform-smtp` | JWT | Get Platform Smtp |
| `PUT` | `/api/mail/platform-smtp` | JWT | Update Platform Smtp |
| `POST` | `/api/mail/platform-smtp/test` | JWT | Test Platform Smtp |

### 28. 三期 · Odoo ERP 集成（7）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/odoo/config` | JWT | Get Odoo Config |
| `PUT` | `/api/odoo/config` | JWT | Save Odoo Config |
| `POST` | `/api/odoo/query` | JWT | Odoo Readonly Query |
| `POST` | `/api/odoo/test` | JWT | Test Odoo Connection |
| `GET` | `/api/odoo/write-approvals` | JWT | List Odoo Write Approvals |
| `POST` | `/api/odoo/write-approve/{approval_id}` | JWT | Odoo Write Approve |
| `POST` | `/api/odoo/write-request` | JWT | Odoo 业务写回申请：始终进入高危安全确认门（confirmations），必须经人工审批后才调用 JSON-RPC 写回。 |

### 29. 三期 · 轻量进化实验室（7）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/evolution/proposals` | JWT | List Evolution Proposals |
| `POST` | `/api/evolution/proposals` | JWT | Create Evolution Proposal |
| `DELETE` | `/api/evolution/proposals/{pid}` | JWT | Delete Evolution Proposal |
| `POST` | `/api/evolution/proposals/{pid}/publish` | JWT | 人工一键发布进化提案（自动保存回滚快照；仅允许修改配置/提示词/Skill，永不改源码）。 |
| `POST` | `/api/evolution/proposals/{pid}/rollback` | JWT | 人工一键回滚至发布前快照。 |
| `POST` | `/api/evolution/proposals/{pid}/sandbox-compare` | JWT | 沙箱 A/B 对比：在隔离推理上下文下分别用基线配置与候选优化配置回答同一评测问题并给出对比评分。 |
| `POST` | `/api/evolution/retrospective` | JWT | 基于近期真实运行记录自动 AI 复盘并生成一条待沙箱验证的优化提案。 |

### 30. 后台管理系统 (/admin)（69）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/admin/analytics/usage` | JWT + 管理员 RBAC | Admin Usage Analytics |
| `GET` | `/api/admin/approvals` | JWT + 管理员 RBAC | Admin List Approvals |
| `GET` | `/api/admin/audit-logs` | JWT + 管理员 RBAC | Admin List Audit Logs |
| `GET` | `/api/admin/community/contents` | JWT + 管理员 RBAC | Admin List Cms Contents |
| `POST` | `/api/admin/community/contents` | JWT + 管理员 RBAC | Admin Create Cms Content |
| `GET` | `/api/admin/community/contents/{cid}` | JWT + 管理员 RBAC | Admin Get Cms Content |
| `PATCH` | `/api/admin/community/contents/{cid}` | JWT + 管理员 RBAC | Admin Update Cms Content |
| `DELETE` | `/api/admin/community/contents/{cid}` | JWT + 管理员 RBAC | Admin Delete Cms Content |
| `POST` | `/api/admin/community/media` | JWT + 管理员 RBAC | 富文本编辑器插图与封面图上传（PNG/JPG/WebP/GIF，最大 8MB，返回公开可访问 URL）。 |
| `GET` | `/api/admin/community/records` | JWT + 管理员 RBAC | Admin Community Records |
| `POST` | `/api/admin/community/sync-catalog` | JWT + 管理员 RBAC | 手动将全站 5 大板块存量文章同步到 MySQL（可选恢复此前删除的存量条目）。 |
| `GET` | `/api/admin/features` | JWT + 管理员 RBAC | Get Features And Policy |
| `PUT` | `/api/admin/features/global` | JWT + 管理员 RBAC | Update Global Features |
| `PUT` | `/api/admin/features/tenant/{tid}` | JWT + 管理员 RBAC | Update Tenant Features |
| `GET` | `/api/admin/files` | JWT + 管理员 RBAC | Admin List Files |
| `DELETE` | `/api/admin/files` | JWT + 管理员 RBAC | Admin Delete File |
| `POST` | `/api/admin/files/mkdir` | JWT + 管理员 RBAC | Admin Mkdir |
| `GET` | `/api/admin/files/read` | JWT + 管理员 RBAC | Admin Read File |
| `POST` | `/api/admin/files/write` | JWT + 管理员 RBAC | Admin Write File |
| `GET` | `/api/admin/memories` | JWT + 管理员 RBAC | Admin List Memories |
| `POST` | `/api/admin/memories` | JWT + 管理员 RBAC | Admin Create Memory |
| `PATCH` | `/api/admin/memories/{mid}` | JWT + 管理员 RBAC | Admin Update Memory |
| `DELETE` | `/api/admin/memories/{mid}` | JWT + 管理员 RBAC | Admin Delete Memory |
| `POST` | `/api/admin/memories/{mid}/{action}` | JWT + 管理员 RBAC | Admin Memory Transition |
| `GET` | `/api/admin/model-providers` | JWT + 管理员 RBAC | Admin List Model Providers |
| `POST` | `/api/admin/model-providers` | JWT + 管理员 RBAC | Admin Create Model Provider |
| `PATCH` | `/api/admin/model-providers/{pid}` | JWT + 管理员 RBAC | Admin Update Model Provider |
| `DELETE` | `/api/admin/model-providers/{pid}` | JWT + 管理员 RBAC | Admin Delete Model Provider |
| `POST` | `/api/admin/model-providers/{pid}/fetch-models` | JWT + 管理员 RBAC | 向模型供应商真实发起 GET /v1/models 一键拉取模型列表并写入模型库（自动推断开源品牌图标与能力标签）。 |
| `POST` | `/api/admin/model-providers/{pid}/probe` | JWT + 管理员 RBAC | Admin Probe Model Provider |
| `GET` | `/api/admin/models` | JWT + 管理员 RBAC | Admin List Provider Models |
| `POST` | `/api/admin/models` | JWT + 管理员 RBAC | Admin Create Provider Model |
| `POST` | `/api/admin/models/batch` | JWT + 管理员 RBAC | Admin Batch Provider Models |
| `PATCH` | `/api/admin/models/{mid}` | JWT + 管理员 RBAC | Admin Update Provider Model |
| `DELETE` | `/api/admin/models/{mid}` | JWT + 管理员 RBAC | Admin Delete Provider Model |
| `GET` | `/api/admin/overview` | JWT + 管理员 RBAC | Admin Overview |
| `PUT` | `/api/admin/policy` | JWT + 管理员 RBAC | Update Security Policy |
| `GET` | `/api/admin/records/artifacts` | JWT + 管理员 RBAC | Admin List Artifacts |
| `DELETE` | `/api/admin/records/artifacts/{aid}` | JWT + 管理员 RBAC | Admin Delete Artifact |
| `GET` | `/api/admin/records/runs` | JWT + 管理员 RBAC | Admin List Runs |
| `GET` | `/api/admin/records/runs/{rid}/events` | JWT + 管理员 RBAC | Admin Get Run Events |
| `POST` | `/api/admin/records/runs/{rid}/stop` | JWT + 管理员 RBAC | Admin Stop Run |
| `GET` | `/api/admin/records/sessions` | JWT + 管理员 RBAC | Admin List Sessions |
| `GET` | `/api/admin/records/sessions/{sid}` | JWT + 管理员 RBAC | Admin Get Session |
| `DELETE` | `/api/admin/records/sessions/{sid}` | JWT + 管理员 RBAC | Admin Delete Session |
| `POST` | `/api/admin/records/sessions/{sid}/restore` | JWT + 管理员 RBAC | Admin Restore Session |
| `GET` | `/api/admin/records/tasks` | JWT + 管理员 RBAC | Admin List Tasks |
| `DELETE` | `/api/admin/records/tasks/{tid}` | JWT + 管理员 RBAC | Admin Delete Task |
| `POST` | `/api/admin/records/tasks/{tid}/restore` | JWT + 管理员 RBAC | Admin Restore Task |
| `GET` | `/api/admin/roles` | JWT + 管理员 RBAC | List Roles |
| `POST` | `/api/admin/roles` | JWT + 管理员 RBAC | Create Role |
| `PATCH` | `/api/admin/roles/{rid}` | JWT + 管理员 RBAC | Update Role |
| `DELETE` | `/api/admin/roles/{rid}` | JWT + 管理员 RBAC | Delete Role |
| `GET` | `/api/admin/system/settings` | JWT + 管理员 RBAC | Admin Get System Settings |
| `PUT` | `/api/admin/system/settings` | JWT + 管理员 RBAC | Admin Update System Settings |
| `POST` | `/api/admin/system/tokens/purge` | JWT + 管理员 RBAC | Admin Purge Revoked Tokens |
| `GET` | `/api/admin/tenants` | JWT + 管理员 RBAC | List Tenants |
| `POST` | `/api/admin/tenants` | JWT + 管理员 RBAC | Create Tenant |
| `PATCH` | `/api/admin/tenants/{tid}` | JWT + 管理员 RBAC | Update Tenant |
| `DELETE` | `/api/admin/tenants/{tid}` | JWT + 管理员 RBAC | Delete Tenant |
| `GET` | `/api/admin/tenants/{tid}/model-config` | JWT + 管理员 RBAC | Admin Get Tenant Model Config |
| `PUT` | `/api/admin/tenants/{tid}/model-config` | JWT + 管理员 RBAC | Admin Save Tenant Model Config |
| `POST` | `/api/admin/tenants/{tid}/model-probe` | JWT + 管理员 RBAC | Admin Probe Tenant Model |
| `GET` | `/api/admin/users` | JWT + 管理员 RBAC | List Users |
| `POST` | `/api/admin/users` | JWT + 管理员 RBAC | Create User |
| `PATCH` | `/api/admin/users/{uid}` | JWT + 管理员 RBAC | Update User |
| `DELETE` | `/api/admin/users/{uid}` | JWT + 管理员 RBAC | Delete User |
| `POST` | `/api/admin/users/{uid}/force-logout` | JWT + 管理员 RBAC | Admin Force Logout |
| `POST` | `/api/admin/users/{uid}/reset-password` | JWT + 管理员 RBAC | Admin Reset Password |

### 31. 管理后台 · 计费积分与支付治理（17）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/admin/billing/config` | JWT + 管理员 RBAC | Admin Get Billing Config |
| `PUT` | `/api/admin/billing/config` | JWT + 管理员 RBAC | Admin Save Billing Config |
| `GET` | `/api/admin/billing/ledger` | JWT + 管理员 RBAC | Admin List Ledger |
| `POST` | `/api/admin/billing/models/auto-price` | JWT + 管理员 RBAC | Admin Auto Price Models |
| `PATCH` | `/api/admin/billing/models/{model_key}` | JWT + 管理员 RBAC | Admin Update Model Billing |
| `GET` | `/api/admin/billing/orders` | JWT + 管理员 RBAC | Admin List Orders |
| `POST` | `/api/admin/billing/orders/{order_no}/approve-manual` | JWT + 管理员 RBAC | Admin Approve Manual Order |
| `POST` | `/api/admin/billing/orders/{order_no}/refund` | JWT + 管理员 RBAC | Admin Refund Order |
| `GET` | `/api/admin/billing/overview` | JWT + 管理员 RBAC | Admin Billing Overview |
| `GET` | `/api/admin/billing/packages` | JWT + 管理员 RBAC | Admin List Packages |
| `POST` | `/api/admin/billing/packages` | JWT + 管理员 RBAC | Admin Upsert Package |
| `DELETE` | `/api/admin/billing/packages/{pid}` | JWT + 管理员 RBAC | Admin Delete Package |
| `GET` | `/api/admin/billing/redemption-codes` | JWT + 管理员 RBAC | Admin List Redemption Codes |
| `POST` | `/api/admin/billing/redemption-codes` | JWT + 管理员 RBAC | Admin Create Redemption Codes |
| `POST` | `/api/admin/billing/redemption-codes/{cid}/revoke` | JWT + 管理员 RBAC | Admin Revoke Redemption Code |
| `GET` | `/api/admin/billing/wallets` | JWT + 管理员 RBAC | Admin List Wallets |
| `POST` | `/api/admin/billing/wallets/adjust` | JWT + 管理员 RBAC | Admin Adjust Wallet |

### 32. 平台基础设施开关（15）

| 方法 | 路径 | 鉴权 | 说明 |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/admin/platform/auth-config` | JWT + 管理员 RBAC | Get Auth Config |
| `PUT` | `/api/admin/platform/auth-config` | JWT + 管理员 RBAC | Update Auth Config |
| `GET` | `/api/admin/platform/invite-codes` | JWT + 管理员 RBAC | List Invite Codes |
| `POST` | `/api/admin/platform/invite-codes` | JWT + 管理员 RBAC | Create Invite Code |
| `PATCH` | `/api/admin/platform/invite-codes/{iid}` | JWT + 管理员 RBAC | Update Invite Code |
| `DELETE` | `/api/admin/platform/invite-codes/{iid}` | JWT + 管理员 RBAC | Delete Invite Code |
| `GET` | `/api/admin/platform/sandbox-config` | JWT + 管理员 RBAC | Get Sandbox B Config |
| `PUT` | `/api/admin/platform/sandbox-config` | JWT + 管理员 RBAC | Save Sandbox B Config |
| `GET` | `/api/admin/platform/sandbox-instances` | JWT + 管理员 RBAC | List Sandbox Instances |
| `POST` | `/api/admin/platform/sandbox-instances/provision` | JWT + 管理员 RBAC | Provision Sandbox Instance |
| `POST` | `/api/admin/platform/sandbox-instances/reap` | JWT + 管理员 RBAC | Reap Sandbox Instances |
| `POST` | `/api/admin/platform/sandbox-instances/{sid}/stop` | JWT + 管理员 RBAC | Stop Sandbox Instance |
| `GET` | `/api/admin/platform/storage-config` | JWT + 管理员 RBAC | Get Storage Config |
| `PUT` | `/api/admin/platform/storage-config` | JWT + 管理员 RBAC | Save Storage Config |
| `POST` | `/api/admin/platform/storage-test` | JWT + 管理员 RBAC | Test Storage Connection |
