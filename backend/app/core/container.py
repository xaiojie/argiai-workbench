"""DI 容器：多租户、MySQL 持久化、RBAC、能力开关、安全策略与 Hermes 引擎统一装配中心。"""
from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from app.adapters.direct_runner import DirectAgentRunner
from app.adapters.hermes_adapter import HermesRunner
from app.adapters.hermes_bridge import HermesBridge
from app.adapters.local_fs import LocalFiles
from app.adapters.mcp_adapter import McpManager
from app.adapters.openai_client import OpenAICompatClient, mask_key
from app.adapters.skill_adapter import SkillAdapter
from app.adapters.sqlite_memory import MemoryAdapter
from app.core.config import Config
from app.core.policy import ThinPolicy
from app.core.rbac import DEFAULT_FEATURES, DEFAULT_TENANT_ID, Principal
from app.core.receipts import Receipts
from app.core.runtime import ApprovalBroker, RunManager
from app.core.security import AuthService
from app.store.sqlite_store import SqliteStore


class Container:
    def __init__(self, root: Path | str):
        self.root = Path(root).resolve()
        self.config = Config(self.root)

        db_url = (os.environ.get("ARGI_DB_URL") or str(self.config.get("database.url") or "")).strip()
        db_target: str | Path = db_url if (db_url.startswith("mysql://") or db_url.startswith("mysql+pymysql://")) else self.config.path("db", "var/argiai.db")
        self.store = SqliteStore(db_target)
        self.receipts = Receipts(self.store)

        saved_auth = self.store.get_settings("auth")
        self.auth = AuthService(
            secret=str(self.config.get("auth.secret", "change-me")),
            username=str(self.config.get("auth.username", "owner")),
            password=str(self.config.get("auth.password", "argiai-local")),
            ttl_hours=int(self.config.get("auth.token_ttl_hours", 24) or 24),
            password_hash=str(saved_auth.get("password_hash") or ""),
            store=self.store,
        )

        self.policy = self._build_policy()

        self._max_read_bytes = int(self.config.get("files.max_read_bytes", 524288) or 524288)
        self._max_upload_bytes = int(self.config.get("files.max_upload_bytes", 10485760) or 10485760)
        self.files = LocalFiles(
            root=self.config.path("workspace", "workspace"),
            max_read_bytes=self._max_read_bytes,
            max_upload_bytes=self._max_upload_bytes,
        )
        self.memory = MemoryAdapter(
            store=self.store,
            scopes=list(self.config.get("memory.scopes", ["personal", "workspace", "preference"])),
            recovery_days=int(self.config.get("memory.revoke_recovery_days", 7) or 7),
        )
        hermes_data = self.config.path("hermes_data", "var/hermes")
        self.hermes = HermesBridge(
            data_dir=hermes_data,
            endpoint=str(self.config.get("hermes.endpoint", "http://127.0.0.1:8642")),
            bearer=str(self.config.get("hermes.bearer", "")),
            container=str(self.config.get("hermes.container", "argiai-hermes")),
        )
        self.skills = SkillAdapter(
            workspace=self.files.root,
            hermes_skills_dir=hermes_data / "skills",
            store=self.store,
        )
        self.mcp = McpManager(store=self.store, policy=self.policy)
        self.approvals = ApprovalBroker(
            store=self.store,
            receipts=self.receipts,
            default_timeout_s=int(self.config.get("executor.approval_timeout_s", 300) or 300),
        )
        self.runs = RunManager(self)

    # ---------------- 安全策略热加载 ----------------
    def _build_policy(self) -> ThinPolicy:
        base_hr = dict(self.config.get("policy.high_risk", {}) or {})
        saved_hr = self.store.get_settings("security_policy")
        if saved_hr:
            for k in (
                "tools",
                "require_approval_on_overwrite",
                "require_approval_on_mcp_write_keywords",
                "dangerous_shell_patterns",
            ):
                if k in saved_hr:
                    base_hr[k] = saved_hr[k]
        return ThinPolicy(
            roles=self.config.get("policy.roles", {}) or {},
            tools=self.config.get("policy.tools", {}) or {},
            high_risk=base_hr,
            default_allow=bool(self.config.get("policy.default_allow", False)),
        )

    def reload_policy(self) -> ThinPolicy:
        self.policy = self._build_policy()
        self.mcp.policy = self.policy
        return self.policy

    # ---------------- 租户工作区文件沙箱隔离 ----------------
    def files_for_tenant(self, tenant_id: str | None = None) -> LocalFiles:
        tid = (tenant_id or DEFAULT_TENANT_ID).strip()
        if not tid or tid == DEFAULT_TENANT_ID:
            return self.files
        safe_tid = "".join(ch for ch in tid if ch.isalnum() or ch in ("-", "_")) or "isolated"
        t_root = (self.files.root / "tenants" / safe_tid).resolve()
        t_root.mkdir(parents=True, exist_ok=True)
        return LocalFiles(
            root=t_root,
            max_read_bytes=self._max_read_bytes,
            max_upload_bytes=self._max_upload_bytes,
        )

    # ---------------- 平台与租户能力开关 ----------------
    def global_features(self) -> dict[str, bool]:
        saved = self.store.get_settings("platform_features")
        merged = dict(DEFAULT_FEATURES)
        for k, v in saved.items():
            if k in merged:
                merged[k] = bool(v)
        return merged

    def effective_features(self, tenant_id: str | None = None) -> dict[str, bool]:
        base = self.global_features()
        tid = (tenant_id or DEFAULT_TENANT_ID).strip()
        tenant = self.store.get_tenant(tid)
        if not tenant:
            return base
        overrides = tenant.get("raw_features") or {}
        for k, v in overrides.items():
            if k in base:
                base[k] = bool(v)
        return base

    def is_feature_enabled(self, tenant_id: str | None, feature_key: str) -> bool:
        return bool(self.effective_features(tenant_id).get(feature_key, True))

    # ---------------- 后台管理审计留痕 ----------------
    def record_audit(
        self,
        principal: Principal | None,
        *,
        action: str,
        target_type: str,
        target_id: str = "",
        summary: str,
        detail: dict[str, Any] | None = None,
        tenant_id: str | None = None,
        ip: str = "",
    ) -> dict[str, Any]:
        return self.store.add_audit_log(
            tenant_id=tenant_id or (principal.tenant_id if principal else DEFAULT_TENANT_ID),
            actor_id=principal.user_id if principal else "system",
            actor_username=principal.username if principal else "system",
            actor_role=principal.role_id if principal else "system",
            action=action,
            target_type=target_type,
            target_id=target_id,
            summary=summary,
            detail=detail,
            ip=ip,
        )

    # ---------------- 统一用户档案 ----------------
    def user_profile(self, subject: str | None = None) -> dict[str, Any]:
        sub = (subject or self.auth.username or "owner").strip()
        user = self.store.get_user(sub)
        if user:
            role = self.store.get_role(user["role_id"]) or {}
            tenant = self.store.get_tenant(user["tenant_id"]) or {}
            return {
                "id": user["id"],
                "account": user["username"],
                "tenant_id": user["tenant_id"],
                "tenant_name": str(tenant.get("name") or user["tenant_id"]),
                "role_id": user["role_id"],
                "role_name": str(role.get("name") or user["role_id"]),
                "display_name": user["display_name"],
                "role_title": user["role_title"] or str(role.get("name") or "ArgiAI 工作台成员"),
                "bio": user["bio"],
                "avatar_color": user["avatar_color"],
                "email": user.get("email") or "",
                "status": user.get("status") or "active",
                "last_login_at": user.get("last_login_at") or "",
                "preferences": user.get("preferences") or {},
            }
        saved = self.store.get_settings("user_profile")
        return {
            "id": f"U-{sub}",
            "account": sub,
            "tenant_id": DEFAULT_TENANT_ID,
            "tenant_name": "默认租户（ArgiAI 主空间）",
            "role_id": "super_admin",
            "role_name": "平台超级管理员",
            "display_name": str(saved.get("display_name") or ("阿吉管理员" if sub == "owner" else sub)),
            "role_title": str(saved.get("role_title") or "ArgiAI 工作台成员"),
            "bio": str(saved.get("bio") or "正在使用 ArgiAI 智能工作台与阿吉社区"),
            "avatar_color": str(saved.get("avatar_color") or "#7C3AED"),
            "email": "",
            "status": "active",
            "last_login_at": "",
            "preferences": saved.get("preferences") if isinstance(saved.get("preferences"), dict) else {},
        }

    # ---------------- 模型与中转站配置（支持全局默认 + 租户级独立 Key 覆盖） ----------------
    def provider_presets(self) -> list[dict[str, Any]]:
        return list(self.config.get("providers", []) or [])

    def tenant_model_override_raw(self, tenant_id: str) -> dict[str, Any]:
        return self.store.get_settings(f"model_channel:{tenant_id}")

    def model_config(self, tenant_id: str | None = None) -> dict[str, Any]:
        saved_global = self.store.get_settings("model_channel")
        presets = self.provider_presets()

        tid = (tenant_id or "").strip()
        tenant_saved: dict[str, Any] = {}
        use_tenant = False
        if tid and self.is_feature_enabled(tid, "model_override"):
            cand = self.tenant_model_override_raw(tid)
            if cand and bool(cand.get("enabled")):
                tenant_saved = cand
                use_tenant = True

        saved = tenant_saved if use_tenant else saved_global
        pid = str(saved.get("provider_id") or saved_global.get("provider_id") or "deepseek")
        preset = next((p for p in presets if p["id"] == pid), presets[0] if presets else {})

        base_url = str(saved.get("base_url") or preset.get("base_url") or "").strip()
        model = str(saved.get("model") or (preset.get("models") or {}).get("default") or "deepseek-chat").strip()
        saved_key = str(saved.get("api_key") or "").strip()
        if use_tenant:
            effective_key = saved_key
            key_source = "tenant" if saved_key else "none"
        else:
            env_key_name = str(preset.get("env_key") or "")
            env_key = os.environ.get(env_key_name, "").strip() if env_key_name else ""
            effective_key = saved_key or env_key
            key_source = "saved" if saved_key else ("env" if env_key else "none")

        runner = str(saved.get("default_runner") or saved_global.get("default_runner") or self.config.get("executor.default_runner", "hermes")).strip()
        if runner not in ("hermes", "direct"):
            runner = "hermes"

        return {
            "provider_id": pid,
            "base_url": base_url,
            "model": model,
            "api_key": effective_key,
            "api_key_masked": mask_key(effective_key),
            "has_key": bool(effective_key) or pid == "ollama",
            "key_source": key_source,
            "default_runner": runner,
            "scope": "tenant" if use_tenant else "global",
            "inherited": not use_tenant,
            "tenant_id": tid or DEFAULT_TENANT_ID,
        }

    def default_runner(self, tenant_id: str | None = None) -> str:
        return self.model_config(tenant_id=tenant_id)["default_runner"]

    def active_model_name(self, tier: str = "default", tenant_id: str | None = None) -> str:
        return self.model_config(tenant_id=tenant_id)["model"]

    def make_model_client(self, override: dict[str, Any] | None = None, *, tenant_id: str | None = None) -> OpenAICompatClient:
        cfg = self.model_config(tenant_id=tenant_id)
        override = override or {}
        base_url = str(override.get("base_url") or cfg["base_url"]).strip()
        model = str(override.get("model") or cfg["model"]).strip()
        raw_key = str(override.get("api_key") or "").strip()
        api_key = cfg["api_key"] if (not raw_key or raw_key.startswith("••")) else raw_key
        timeout_s = int(self.config.get("executor.timeout_s", 180) or 180)
        return OpenAICompatClient(base_url=base_url, api_key=api_key, default_model=model, timeout_s=timeout_s)

    def make_hermes_runner(self, tenant_id: str | None = None) -> HermesRunner:
        return HermesRunner(
            endpoint=str(self.config.get("hermes.endpoint", "http://127.0.0.1:8642")),
            bearer=str(self.config.get("hermes.bearer", "")),
            timeout_s=int(self.config.get("hermes.timeout_s", 180) or 180),
            store=self.store,
            receipts=self.receipts,
            files=self.files_for_tenant(tenant_id),
            memory=self.memory if self.is_feature_enabled(tenant_id, "memory") else None,
            skills=self.skills if self.is_feature_enabled(tenant_id, "skills") else None,
            policy=self.policy,
        )

    def make_direct_runner(self, tenant_id: str | None = None) -> DirectAgentRunner:
        try:
            mc = self.make_model_client(tenant_id=tenant_id)
        except TypeError:
            mc = self.make_model_client()
        return DirectAgentRunner(
            model_client=mc,
            store=self.store,
            receipts=self.receipts,
            files=self.files_for_tenant(tenant_id),
            memory=self.memory if self.is_feature_enabled(tenant_id, "memory") else None,
            skills=self.skills if self.is_feature_enabled(tenant_id, "skills") else None,
            mcp=self.mcp if self.is_feature_enabled(tenant_id, "mcp") else None,
            policy=self.policy,
            max_steps=int(self.config.get("executor.max_steps", 10) or 10),
        )

    def make_runner(self, name: str | None = None, *, tenant_id: str | None = None):
        cfg = self.model_config(tenant_id=tenant_id)
        # 若该租户启用了独立模型通道/API Key，自动走租户隔离直连代理，避免密钥与计费串入共享 Hermes 容器
        if cfg.get("scope") == "tenant":
            return self.make_direct_runner(tenant_id=tenant_id)
        chosen = (name or cfg["default_runner"]).strip().lower()
        if chosen == "direct":
            return self.make_direct_runner(tenant_id=tenant_id)
        return self.make_hermes_runner(tenant_id=tenant_id)

    def max_parallel(self, tenant_id: str | None = None) -> int:
        saved_sys = self.store.get_settings("system")
        base = max(1, int(saved_sys.get("max_parallel") or self.config.get("executor.max_parallel", 4) or 4))
        if tenant_id:
            t = self.store.get_tenant(tenant_id)
            if t and isinstance(t.get("quota"), dict) and t["quota"].get("max_parallel_runs"):
                return max(1, min(base, int(t["quota"]["max_parallel_runs"])))
        return base

    def health_summary(self, *, tenant_id: str | None = None) -> dict[str, Any]:
        hermes_h = self.make_hermes_runner().health()
        direct_h = self.make_direct_runner().health()
        return {
            "db": self.store.health(),
            "db_info": self.store.db_info(),
            "files": self.files.health(),
            "hermes": hermes_h,
            "direct": direct_h,
            "skills": self.skills.health(),
            "mcp": self.mcp.health(),
            "default_runner": self.default_runner(),
            "stats": self.store.stats(tenant_id=tenant_id),
        }

    def close(self) -> None:
        self.runs.shutdown(wait=False)
        self.mcp.close_all()
