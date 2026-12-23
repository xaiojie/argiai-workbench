# Argi IM 功能定义与落地技术方案（融合基线）

> **来源基线**：客户整合版基线 `01_客户资料与文档/01_产品方案/Argi_IM_产品定位与功能定义_整合版_20261223.html` + 初版 `Argi_IM_功能定义_20261222.html` + 双方微信确认共识（R-01 ~ R-12）  
> **更新日期**：2026-12-23  
> **适用工程**：`03_新项目开发/`（FastAPI + MySQL 8.4 + React 18 / Vite 6 / Tailwind 4 + Hermes 内核）

---

## 一、已定案产品蓝图：三驾马车 + 统一口径 + 明确不做

### 1. 三端分工与独立站点（同域/子域共享后端与数据底座）
- **阿吉社区（`/`）**：流量获客与业务对象（课程、圈子、活动、内容、报名与成员关系）；只保存 `对象 ID ↔ Argi IM 会话 ID`，**不建第二份消息表**。
- **Argi IM（独立端 `/im/`，支持独立 PWA 安装或子域 `im.xxx.com`）**：用户侧唯一沟通与人机协作产品（通讯录、单聊、群聊、数字员工、交办任务卡与结果回流）。`ArgiRobot` 退居内部执行引擎，不做用户品牌或一级导航。
- **ArgiAI 工作台（`/workbench/`）**：深度执行引擎、任务中心（唯一任务主账）、第二大脑与企业应用（邮件管家 / Odoo ERP）。
- **管理后台（`/admin/`）**：全站多租户治理、风控审核与商业化配额中心。

### 2. 核心原则与红线
- **统一术语口径**：正文称 **「数字员工」**、导航称 **「任务」**、持续跟进称 **「转为工作」**；管理与进化实验室分离；产品只有一种“群聊”，不按内外部给群贴标签。
- **4 概念收敛模型**：**项目 = 协作群**（承载上下文与资料），**工作 = 派活动作**（「转为工作」），**数字员工 = 执行人**，**任务 = 唯一执行主账**（群内挂四阶段任务卡不刷屏，完成后回发 1 条「工作已交付」结果卡）。
- **双轨群模型（分工不搬运）**：圈子 / 课程 / 共学 / 活动报名成功自动拉入 **Argi IM 主群**；讲师/主理人可选配置 **微信 / 飞书外部通知群**（展示二维码/链接做轻触达）；**严禁把微信/飞书聊天记录正文搬运进 Argi IM**，避免第二消息主账与合规责任扩散。
- **统一 `Argi ID` + 多 `audience/scope` 隔离**：对外一个 `Argi ID` 跨三端识别（默认不暴露手机号与完整组织）；底层同一签发方按应用划分 `audience/scope/origin`，绝不允许社区普通 Token 越权直调执行引擎。
- **三层记忆 + 平台能力白名单 + 5 段式数字员工设定页**：员工私有岗位记忆 + 群上下文记忆 + 显式勾选知识库；外部工具由平台统一接入成能力池、按岗位勾选授权；成长轨迹经进化实验室复盘→沙箱对比→主人采纳生效（可回滚）。
- **明确不做（防范围蔓延）**：不做朋友圈/视频号 Feed；不做考勤薪酬等完整 OA；不复制飞书在线协同文档/多维表格/日历套件；不重做音视频会议底座（P1 仅接入口与 AI 纪要）；不把外部群聊天正文搬进 Argi IM。

---

## 二、现状对账：已有能力 vs 增量缺口

| 功能域 | 当前系统已落地（直接复用） | 本方案增量补齐 | 所属优先级 |
|---|---|---|---|
| **1. 身份与租户** | MySQL 多租户隔离、手机号登录/邀请码开关、JWT 鉴权、RBAC 角色与审计 | `users` 补充 `real_name_status`（实名状态）、`im_status`（正常/禁言/封禁）、部门/职位名片 | **P0** |
| **2. 通讯录与社交边界** | 租户成员列表、后台用户管理 | 同企企业通讯录直达私聊/建群（**R-01**）；跨企搜索加好友申请/同意/拉黑（**R-02**）；未加好友最多 **3 条招呼**硬拦截（**R-03**）；陌生人免费轮次计数（**R-04**） | **P0 / P1** |
| **3. 消息与群聊** | 多数字员工 `@` 60fps 流式群聊、外部 7 大 IM 通道双向打通、消息中心互通 | 单聊（`dm` / `bot_dm`）、选好友与数字员工建群、群主拉人/踢人/公告/置顶/未读计数、引用消息；微群聊提示与角色位（主持/执行/复核） | **P0 / P2** |
| **4. 数字员工治理** | 4 名内置数字员工 + 后台 CRUD、专属渐变 SVG 头像、三层知识库挂载 | 工作台个人自助创建/停用/删除数字员工（绑定个人/团队知识库与技能）、套餐数量配额（**R-05**）、实名/受邀准入与每日创建频控防刷（**R-06**） | **P0 / P1** |
| **5. 授权与互联** | — | 数字员工加真人（主人授权 + 对方同意）、数字员工加数字员工（双方主人双确认），严禁 AI 自主加人（**R-07**）；互联连续接力 **3–5 轮熔断**（**R-08**） | **P0 / P2** |
| **6. 任务与交办** | 群消息转异步任务、高危确认门、任务中心执行与产物预览 | 会话流内嵌「四阶段交办任务卡」（已交办 → 执行中 → 待你确认 → 已交付）、右栏「任务」看板、执行进度只进卡片不刷屏、交付后回流「工作已交付」消息（V3）、回执幂等与 `RECONCILE` 对账（V2） | **P0 / P1** |
| **7. 合规与风控** | 密钥脱敏、操作审计日志、高危确认门 | **输入 + AI 输出双侧实时敏感词审核**（**R-09**）、强制手机号实名发言开关（**R-10**）、举报工单与封号/封群/禁言、**全站/租户应急静默开关**（**R-11**）、预留**阿里云绿网 / 腾讯云天御**审核接口开关（**R-12**） | **P0 / P1** |
| **8. 运营与商业化** | 租户配额字段、Token/成本仪表盘 | 套餐档位（免费/专业/企业）驱动数字员工配额与陌生人免费对话轮次，超额弹出升级/联系主人引导卡（不静默扣费） | **P1** |
| **9. 权限、数据与审计** | 租户隔离、`audit_logs`、软状态留痕 | 消息软删除 ≥180 天合规留痕、企业管理员默认不可翻看未授权私聊正文、附件引用与访问权限校验 | **P0 / P1** |
| **10. 接口与可观测** | FastAPI + SSE + Cron 调度 + `/healthz` | 任务回执幂等对账、审核服务故障敏感场景 **Fail-Closed（失败关闭）**、监控告警 | **P1** |

---

## 三、MySQL Schema v8 增量数据模型（平滑迁移，零破坏现有 v7 数据）

### 1. 扩展既有表
- **`users`** 新增列：
  - `argi_id VARCHAR(40) UNIQUE`（对外统一 `Argi ID`，跨三端唯一识别，默认不暴露手机号与完整组织架构）
  - `department VARCHAR(64) DEFAULT ''`、`job_title VARCHAR(64) DEFAULT ''`
  - `real_name_status VARCHAR(24) DEFAULT 'unverified'`（`unverified` / `verified` / `restricted`，绑定有效手机号自动置 `verified`）
  - `im_status VARCHAR(24) DEFAULT 'active'`（`active` / `muted` / `banned`）
- **`tenants`** 新增配额列（或存 `plan_tier` + `quota_json`）：
  - `plan_tier VARCHAR(24) DEFAULT 'enterprise'`（`free` / `pro` / `enterprise`）
  - `max_bots_per_user INT DEFAULT 2`、`daily_bot_create_limit INT DEFAULT 3`
  - `allow_cross_tenant_social TINYINT(1) DEFAULT 0`（默认关闭跨企业陌生人发现）
  - `require_real_name_for_im TINYINT(1) DEFAULT 0`
  - `bot_relay_max_hops INT DEFAULT 3`（0=禁止互联，1~5 可配）
  - `im_emergency_muted TINYINT(1) DEFAULT 0`
- **`im_bots`** 新增列：
  - `owner_user_id VARCHAR(64) DEFAULT ''`（归属真人账号；系统内置为空）
  - `scope VARCHAR(24) DEFAULT 'tenant'`（`system` / `tenant` / `personal`）
  - `visibility VARCHAR(24) DEFAULT 'tenant'`（`private` / `tenant` / `public`）
  - `allow_friend_request TINYINT(1) DEFAULT 0`（主人授权后方可加外部人/外部数字员工）
  - `stranger_daily_free_turns INT DEFAULT 5`（公开数字员工陌生人每日免费对话轮次，0=不可陌生对话）
  - `kb_space_ids_json TEXT`（授权读取的知识库范围，严格数据边界）
  - `status VARCHAR(24) DEFAULT 'active'`（`active` / `paused` / `disabled` / `deleted`）
- **`im_channels`** 新增列：
  - `kind` 扩展支持：`group` / `dm`（真人 1v1）/ `bot_dm`（人↔数字员工 或 机↔机）
  - `source_object_type VARCHAR(32) DEFAULT ''`（`circle` / `course` / `event` / `project` / `''`）、`source_object_id VARCHAR(128) DEFAULT ''`（社区对象 ID ↔ Argi IM 会话 ID 唯一绑定）
  - `external_notice_json TEXT`（可选外部微信/飞书通知群入口二维码/链接与过期提醒，**不同步正文**）
  - `owner_user_id VARCHAR(64) DEFAULT ''`、`announcement TEXT`、`pinned TINYINT(1) DEFAULT 0`
  - `status VARCHAR(24) DEFAULT 'active'`（`active` / `muted` / `archived` / `dissolved`）
  - `relay_hop_count INT DEFAULT 0`（当前连续数字员工接力轮次，真人发言即清零）
- **`im_messages`** 新增列：
  - `reply_to_msg_id VARCHAR(64) DEFAULT ''`（引用消息）
  - `msg_type VARCHAR(24) DEFAULT 'text'`（`text` / `task_card` / `task_delivery` / `file_ref` / `system`）
  - `moderation_status VARCHAR(24) DEFAULT 'passed'`（`passed` / `blocked` / `masked` / `flagged`）
  - `deleted_at VARCHAR(32) DEFAULT ''`（软删除，保留合规审计事实）

### 2. 新增 6 张核心表
1. **`im_friendships`（统一关系表 · 人↔人 / 人↔数字员工 / 数字员工↔数字员工）**
   - `id`, `requester_type` (`user`|`bot`), `requester_id`, `target_type` (`user`|`bot`), `target_id`
   - `initiator_user_id`（发起/授权真人）, `approver_user_id`（对方审批真人，当 target 为 bot 时为其主人）
   - `status` (`pending`|`accepted`|`rejected`|`blocked`|`revoked`), `greeting_count INT DEFAULT 0`, `scope_json`, `expires_at`, `created_at`, `updated_at`
2. **`im_channel_members`（会话成员、角色位与未读游标）**
   - `id`, `channel_id`, `member_type` (`user`|`bot`), `member_id`, `role` (`owner`|`admin`|`member`), `agent_seat` (`host`|`executor`|`reviewer`|`''`), `muted TINYINT(1)`, `last_read_msg_id`, `joined_at`
3. **`im_stranger_quotas`（陌生人免费轮次原子计数，防并发绕过）**
   - 唯一索引 `(user_id, bot_id, stat_date)`，`used_turns INT`，更新采用 SQL 原子条件 `UPDATE ... SET used_turns = used_turns + 1 WHERE used_turns < ?`
4. **`im_moderation_rules`（多级敏感词库与审核策略）**
   - `id`, `category` (`politics`|`violence`|`porn`|`fraud`|`illegal`|`custom`), `pattern`, `match_mode` (`keyword`|`regex`), `action` (`block`|`mask`|`flag`), `enabled`, `created_by`, `updated_at`
5. **`im_moderation_logs`（全链路输入/输出审核留痕）**
   - `id`, `tenant_id`, `user_id`, `channel_id`, `direction` (`input`|`output`|`profile`), `provider` (`local`|`aliyun`|`tencent`|`webhook`), `action`, `matched_rule`, `content_excerpt`, `ip`, `created_at`
6. **`im_reports`（举报工单与处置闭环）**
   - `id`, `tenant_id`, `reporter_id`, `target_type` (`message`|`channel`|`user`|`bot`), `target_id`, `reason`, `snapshot_json`, `status` (`open`|`resolved`|`dismissed`), `action_taken`, `handler_id`, `handle_note`, `created_at`, `updated_at`

---

## 四、分期落地路线图（严格对齐 HTML P0 / P1 / P2 发布门槛）

> **硬性发布门槛**：P0 未完成前严禁开放公网陌生人社交；实时内容审核、强制实名开关、举报处置与全站应急静默任一缺失，仅限企业内部试用。

### P0 · 合规底座与核心闭环（约 3~4 天）
1. **术语统一**：前台工作台与后台 IM 模块全面统一为「数字员工 / 任务 / 转为工作」。
2. **Schema v8 + 通讯录与好友边界（R-01 / R-02 / R-03）**：
   - 同企企业通讯录直达私聊与建群；
   - 跨企搜索加好友（默认关闭、后台租户开关开启）+ 申请/同意/拉黑 + 未加好友最多 3 条招呼硬拦截。
3. **单聊、建群与数字员工自助创建（R-05 / R-06 / R-07）**：
   - 真人 1v1 私聊、人↔数字员工私聊、勾选好友与数字员工建群、群主拉人/踢人/公告/置顶；
   - 个人工作台自助创建/停用/删除数字员工（实名/受邀校验 + 每日创建限频 + 套餐数量上限）；
   - 数字员工加真人 / 加他人数字员工走「主人授权 + 对方同意」双确认。
4. **群内交办任务卡 + 右栏「任务」看板（V0→V3 闭环）**：
   - 消息点击「转为工作」在聊天流内生成**四阶段交办任务卡**（已交办 → 执行中 → 待你确认 → 已交付），进度只在卡内更新不刷屏；
   - 右侧抽屉新增「任务」看板（待确认 / 执行中 / 已结束），点击定位原卡；交付后群内回流 1 条「工作已交付」结果消息。
5. **合规风控基础闭环（R-09 / R-10 / R-11 / R-12 接口预留）**：
   - 输入 + AI 输出双侧本地敏感词实时拦截引擎；
   - 后台强制手机号实名发言开关、用户举报工单、封号/封群/禁言、**全站/租户应急静默总开关**；
   - 后台预留阿里云绿网 / 腾讯云天御 / 自定义 Webhook 审核接口配置开关（开启第三方审核但未配 Key 时敏感场景 Fail-Closed）。

### P1 · 商业化配额、审核直连与对账可靠性（约 2~3 天）
1. **套餐配额与陌生人免费轮次（R-04 / R-05）**：免费/专业/企业套餐动态控制数字员工上限；公开数字员工按 `用户 × 数字员工 × 自然日` 原子计数，超额弹出升级/联系主人引导卡。
2. **阿里云绿网 / 腾讯云天御 TMS 真实审核驱动接入**（文本 + 图片，故障降级告警与敏感场景 Fail-Closed）。
3. **任务回执幂等与 `RECONCILE` 对账（V2）**：重复回执幂等去重、断线重连自动对账、状态异常落 `unknown` 待人工核对，绝不前端伪造进度。

### P2 · 生态化与数字员工互联（约 2 天）
1. **数字员工 ↔ 数字员工互联对话 + 有限接力熔断（R-08）**：默认 3 轮自动停止（企业可配 0~5 轮），第 N+1 轮停止并提示真人介入。
2. **微群聊软边界（2–9 真人 + 1–3 数字员工）与角色位（主持 / 执行 / 复核）**。
3. **可选 `@` 自动成卡开关**（默认关闭，保持手动「转为工作」更克制）。

---

## 五、8 项待拍板决策及推荐默认值（可直接发甲方一键确认）

| # | 待拍板项 | 推荐默认值 | 需确认方 |
|---|---|---|---|
| 1 | 数字员工套餐配额（R-05） | **免费版 2 个 / 专业版 5 个 / 企业版自定义**（后台可调） | 商业 |
| 2 | 每日创建限额（R-06） | **单账号 3 个/日、单企业租户 20 个/日**（防脚本刷号） | 风控 |
| 3 | 招呼消息上限（R-03） | **所有跨企业陌生人统一 3 条**；群邀请另算（每 24h 最多 1 次，拒绝后 7 天冷静期） | 产品 |
| 4 | 公开数字员工免费轮次（R-04） | **默认 5 轮/日**（可配 0=禁止陌生对话），超额引导升级或联系主人授权 | 商业 |
| 5 | 数字员工互联默认轮次（R-08） | **默认 3 轮**，允许企业管理员设为 **0（禁止互联）～ 5 轮** | 产品 |
| 6 | 微群聊边界与角色位 | **2–9 真人 + 1–3 数字员工（软提醒不硬拦截）**；主持/执行/复核放 **P2** | 产品 |
| 7 | `@` 自动成卡与群内进度 | **默认关闭自动成卡**（保持手动「转为工作」），执行进度仅更新在任务卡，交付后群内发 1 条结果消息 | 产品 |
| 8 | 数据保留与审计授权 | **消息与审计留痕 180 天（≥ 6 个月，软删）**；企业管理员仅看审计与举报上下文，不直接翻看未授权私聊正文 | 合规 |
| 9 | 基础 IM 体验补齐范围 | **P0 落地**：发送状态/失败重试、撤回、引用、转发、搜索、群公告/置顶/群文件、未读与免打扰；**P1 落地**：已读回执、接龙/投票、会议纪要入口 | 产品 |
