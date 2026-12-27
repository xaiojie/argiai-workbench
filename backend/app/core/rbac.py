"""ArgiAI 多租户 RBAC 权限矩阵、能力开关目录与租户配额定义。"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

DEFAULT_TENANT_ID = "default"

# 20 项全链路能力开关（支持平台全局默认 + 单租户独立覆盖，含一期 + P1 可配置基础设施 + 二期 IM/定时 + 三期行业/进化）
FEATURE_CATALOG: list[dict[str, Any]] = [
    {
        "key": "chat",
        "label": "智能对话工作台",
        "category": "核心工作台",
        "description": "允许租户成员发起对话会话、使用流式 AI 助理与上下文问答",
        "default": True,
    },
    {
        "key": "tasks",
        "label": "正式异步任务中心",
        "category": "核心工作台",
        "description": "允许创建/转入异步任务、重跑任务、停止执行及导出四段审计回执",
        "default": True,
    },
    {
        "key": "memory",
        "label": "第二大脑长期记忆",
        "category": "数据与知识",
        "description": "允许租户使用长期记忆库（增删改、采纳、撤销恢复与自动召回）",
        "default": True,
    },
    {
        "key": "files",
        "label": "工作区文件管理",
        "category": "数据与知识",
        "description": "允许浏览、上传、在线编辑、下载与删除租户隔离工作区文件",
        "default": True,
    },
    {
        "key": "skills",
        "label": "Skills 技能扩展",
        "category": "能力扩展",
        "description": "允许在对话与任务中加载标准 SKILL.md 技能包",
        "default": True,
    },
    {
        "key": "mcp",
        "label": "MCP 外部工具协议",
        "category": "能力扩展",
        "description": "允许接入和调用外部 HTTP / stdio MCP 工具服务",
        "default": True,
    },
    {
        "key": "approval_gate",
        "label": "高危安全确认门",
        "category": "安全治理",
        "description": "涉及文件删除/覆写、终端命令、邮件发送或 ERP 写回时强制挂起等待人工审批",
        "default": True,
    },
    {
        "key": "community_assistant",
        "label": "阿吉社区随行助理",
        "category": "门户协同",
        "description": "允许在阿吉社区门户右侧抽屉实时调用 AI 助理并同步到工作台",
        "default": True,
    },
    {
        "key": "shell_exec",
        "label": "终端命令执行权限",
        "category": "安全治理",
        "description": "允许 Agent 发起终端命令执行请求（仍受安全确认门约束）",
        "default": True,
    },
    {
        "key": "model_override",
        "label": "自定义模型与中转站",
        "category": "能力扩展",
        "description": "允许租户配置专属大模型供应商与中转站参数",
        "default": True,
    },
    # --- P1 可配置平台基础设施开关（默认关闭，后台随时一键开启） ---
    {
        "key": "self_register",
        "label": "C 端自助注册与邀请码",
        "category": "身份与接入",
        "description": "开启后前台登录页展示注册入口（可细配是否必须填写邀请码及默认落入租户）",
        "default": False,
    },
    {
        "key": "phone_sms_login",
        "label": "手机号验证码登录",
        "category": "身份与接入",
        "description": "开启后前台支持手机号 + 短信验证码一键登录/绑定（支持调试/阿里云/腾讯云/Webhook 通道）",
        "default": False,
    },
    {
        "key": "object_storage",
        "label": "对象存储（OSS / R2 / S3）",
        "category": "基础设施",
        "description": "开启后头像与 CMS 富文本图片自动上传至阿里云 OSS / Cloudflare R2 / S3，关闭自动回落本地磁盘",
        "default": False,
    },
    {
        "key": "ephemeral_sandbox",
        "label": "方案 B · 每用户独立短生命周期沙箱容器",
        "category": "安全治理",
        "description": "开启后按配额为 C 端普通用户动态创建隔离 Docker 沙箱容器并自动到期回收，关闭则走无 Shell 租户沙箱",
        "default": False,
    },
    # --- 二期：IM 多机器人协作与定时推送 ---
    {
        "key": "im_group_chat",
        "label": "IM 多机器人群聊 @ 协作",
        "category": "二期协作",
        "description": "允许在工作台与社区消息中心开展多机器人群聊 @ 协作、并行问答及群消息一键转正式任务",
        "default": True,
    },
    {
        "key": "scheduled_push",
        "label": "定时任务与自动推送",
        "category": "二期协作",
        "description": "允许创建 Cron 定时汇报/巡检任务并自动推送至 IM 群聊、消息中心或外部 Webhook",
        "default": True,
    },
    # --- 三期：行业工具包与轻量进化实验室 ---
    {
        "key": "knowledge_base",
        "label": "知识库与飞书文档联动",
        "category": "三期行业应用",
        "description": "启用企业知识库资料管理、全文检索及飞书知识库/云文档同步",
        "default": True,
    },
    {
        "key": "mail_butler",
        "label": "邮件管家（收信 / AI 起草 / 审批发信）",
        "category": "三期行业应用",
        "description": "支持 IMAP 邮箱同步、AI 智能摘要与草拟回复、SMTP 外发邮件强制审批门",
        "default": True,
    },
    {
        "key": "odoo_erp",
        "label": "Odoo ERP 查数与审批写回",
        "category": "三期行业应用",
        "description": "通过标准 Odoo JSON-RPC/MCP 查询订单/客户/库存数据，所有写回操作强制人工审批",
        "default": True,
    },
    {
        "key": "evolution_lab",
        "label": "轻量进化实验室（沙箱对比与人工发布）",
        "category": "三期行业应用",
        "description": "对执行记录自动复盘生成提示词/技能优化建议，经沙箱 A/B 对比后由人工一键发布或回滚（禁无审核改源码）",
        "default": True,
    },
]

DEFAULT_FEATURES: dict[str, bool] = {item["key"]: bool(item["default"]) for item in FEATURE_CATALOG}

DEFAULT_QUOTAS: dict[str, int] = {
    "max_users": 50,
    "max_sessions": 500,
    "max_tasks": 200,
    "max_parallel_runs": 4,
    "max_storage_mb": 1024,
    "daily_run_limit": 500,
}

# 24 项细粒度 RBAC 权限码目录（按 7 大治理模块分组）
PERMISSION_CATALOG: list[dict[str, str]] = [
    # 平台与租户
    {"code": "admin.access", "group": "平台与租户", "label": "进入管理后台 (/admin)"},
    {"code": "tenant.read", "group": "平台与租户", "label": "查看租户信息与运行统计"},
    {"code": "tenant.manage", "group": "平台与租户", "label": "跨租户增删改与平台全局管理"},
    {"code": "tenant.settings", "group": "平台与租户", "label": "修改租户配额、能力开关与专属配置"},
    # 身份与权限
    {"code": "user.read", "group": "身份与权限", "label": "查看用户列表与详情"},
    {"code": "user.write", "group": "身份与权限", "label": "创建/编辑/启停用户及重置密码"},
    {"code": "role.read", "group": "身份与权限", "label": "查看角色与权限矩阵"},
    {"code": "role.write", "group": "身份与权限", "label": "创建/编辑/删除自定义角色"},
    # 对话与任务
    {"code": "session.read", "group": "对话与任务", "label": "查看对话会话与消息记录"},
    {"code": "session.write", "group": "对话与任务", "label": "创建会话与发起 AI 对话"},
    {"code": "session.delete", "group": "对话与任务", "label": "删除/恢复/清除会话记录"},
    {"code": "task.read", "group": "对话与任务", "label": "查看正式任务、执行记录与产物"},
    {"code": "task.write", "group": "对话与任务", "label": "创建/运行/停止异步任务"},
    {"code": "task.delete", "group": "对话与任务", "label": "删除/清理任务与归档产物"},
    # 安全审批
    {"code": "approval.read", "group": "安全审批", "label": "查看高危安全确认门审批记录"},
    {"code": "approval.decide", "group": "安全审批", "label": "批准或拒绝高危操作审批单"},
    # 数据资产
    {"code": "memory.read", "group": "数据资产", "label": "查看第二大脑长期记忆"},
    {"code": "memory.write", "group": "数据资产", "label": "增改/采纳/撤销/删除长期记忆"},
    {"code": "file.read", "group": "数据资产", "label": "浏览、预览、搜索与下载工作区文件"},
    {"code": "file.write", "group": "数据资产", "label": "上传、编辑文件与新建目录"},
    {"code": "file.delete", "group": "数据资产", "label": "删除工作区文件与目录"},
    # 能力与系统配置
    {"code": "capability.read", "group": "能力与配置", "label": "查看模型通道、Skills、MCP 与 Hermes 状态"},
    {"code": "capability.manage", "group": "能力与配置", "label": "修改模型通道、Skills、MCP、安全规则与 Hermes 参数"},
    # 审计
    {"code": "audit.read", "group": "审计合规", "label": "查看与导出后台审计日志及回执"},
]

ALL_PERMISSION_CODES: list[str] = [p["code"] for p in PERMISSION_CATALOG]

# 5 个系统预置标准角色（is_system=1，不可删除）
SYSTEM_ROLES: list[dict[str, Any]] = [
    {
        "id": "super_admin",
        "tenant_id": "*",
        "name": "平台超级管理员",
        "description": "拥有平台全部权限，支持跨租户管理、能力开关全局配置、模型通道与 Hermes 底层运维",
        "permissions": ["*"],
        "is_system": 1,
    },
    {
        "id": "tenant_admin",
        "tenant_id": "*",
        "name": "租户管理员",
        "description": "管理本租户内的全部用户、角色、能力开关、对话/任务记录、高危审批、数据资产与审计日志",
        "permissions": [
            "admin.access",
            "tenant.read",
            "tenant.settings",
            "user.read",
            "user.write",
            "role.read",
            "role.write",
            "session.read",
            "session.write",
            "session.delete",
            "task.read",
            "task.write",
            "task.delete",
            "approval.read",
            "approval.decide",
            "memory.read",
            "memory.write",
            "file.read",
            "file.write",
            "file.delete",
            "capability.read",
            "audit.read",
        ],
        "is_system": 1,
    },
    {
        "id": "operator",
        "tenant_id": "*",
        "name": "安全审批与运维专员",
        "description": "可进入后台处理本租户高危审批、巡检执行记录与审计日志，不可修改租户或账号权限",
        "permissions": [
            "admin.access",
            "tenant.read",
            "user.read",
            "role.read",
            "session.read",
            "session.write",
            "task.read",
            "task.write",
            "approval.read",
            "approval.decide",
            "memory.read",
            "memory.write",
            "file.read",
            "file.write",
            "capability.read",
            "audit.read",
        ],
        "is_system": 1,
    },
    {
        "id": "member",
        "tenant_id": "*",
        "name": "标准工作台成员",
        "description": "可使用所属租户的阿吉社区与智能工作台（对话、任务、记忆、文件），无管理后台与租户治理入口",
        "permissions": [
            "session.read",
            "session.write",
            "session.delete",
            "task.read",
            "task.write",
            "task.delete",
            "approval.read",
            "approval.decide",
            "memory.read",
            "memory.write",
            "file.read",
            "file.write",
            "file.delete",
            "capability.read",
        ],
        "is_system": 1,
    },
    {
        "id": "viewer",
        "tenant_id": "*",
        "name": "只读访客成员",
        "description": "仅可只读查看所属租户的对话、任务、记忆与文件，禁止新建、修改、执行或删除",
        "permissions": [
            "session.read",
            "task.read",
            "approval.read",
            "memory.read",
            "file.read",
            "capability.read",
        ],
        "is_system": 1,
    },
]


@dataclass
class Principal:
    user_id: str
    username: str
    tenant_id: str
    role_id: str
    role_name: str = ""
    display_name: str = ""
    avatar_color: str = "#7C3AED"
    role_title: str = ""
    permissions: set[str] = field(default_factory=set)

    @property
    def is_super_admin(self) -> bool:
        return "*" in self.permissions or self.role_id == "super_admin"

    def has_perm(self, perm: str) -> bool:
        if "*" in self.permissions:
            return True
        if perm in self.permissions:
            return True
        prefix = perm.split(".", 1)[0]
        return f"{prefix}.*" in self.permissions

    def has_any_perm(self, *perms: str) -> bool:
        return any(self.has_perm(p) for p in perms)

    def can_access_admin(self) -> bool:
        return self.has_perm("admin.access")

    def can_use_host_hermes(self) -> bool:
        """是否允许直连宿主机级共享 Hermes 终端（普通 C 端成员始终隔离在无 Shell 租户沙箱内）。"""
        return self.is_super_admin or self.role_id == "tenant_admin" or self.has_perm("capability.manage")

    def can_auto_approve(self, tenant: dict[str, Any] | None = None) -> bool:
        """面向所有非只读工作台成员开放「全自动放行（风险自担）」；仅当租户管理员显式锁定 lock_auto_approve 时限制普通成员。"""
        if self.can_use_host_hermes():
            return True
        if not self.has_perm("session.write"):
            return False
        if tenant and isinstance(tenant.get("config"), dict) and tenant["config"].get("lock_auto_approve"):
            return False
        return True

    def to_dict(self) -> dict[str, Any]:
        return {
            "user_id": self.user_id,
            "username": self.username,
            "tenant_id": self.tenant_id,
            "role_id": self.role_id,
            "role_name": self.role_name,
            "display_name": self.display_name or self.username,
            "avatar_color": self.avatar_color or "#7C3AED",
            "role_title": self.role_title,
            "permissions": sorted(self.permissions),
            "is_super_admin": self.is_super_admin,
            "can_access_admin": self.can_access_admin(),
            "can_auto_approve": self.can_auto_approve(),
            "can_use_host_hermes": self.can_use_host_hermes(),
        }
