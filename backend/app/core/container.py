"""DI 容器：多租户、MySQL 持久化、RBAC、能力开关、安全策略与 Hermes 引擎统一装配中心。"""
from __future__ import annotations

import os
import time
from pathlib import Path
from typing import Any

from app.adapters.direct_runner import DirectAgentRunner
from app.adapters.hermes_adapter import HermesRunner
from app.adapters.hermes_bridge import HermesBridge
from app.adapters.octop_adapter import OctopHarnessRunner
from app.adapters.local_fs import LocalFiles
from app.adapters.mcp_adapter import McpManager
from app.adapters.openai_client import OpenAICompatClient, mask_key
from app.core.billing import get_billing_config, settle_usage_and_charge
from app.adapters.skill_adapter import SkillAdapter
from app.adapters.sqlite_memory import MemoryAdapter
from app.core.cms_catalog import sync_community_catalog
from app.core.config import Config
from app.core.sandbox_b import EphemeralSandboxManager
from app.core.scheduler import CronScheduler
from app.core.storage import StorageService
from app.core.model_catalog import (
    PROVIDER_PRESETS,
    infer_model_capabilities,
    infer_model_group,
    infer_model_icon,
    prettify_model_name,
)
from app.core.policy import ThinPolicy
from app.core.rag import KnowledgeRetriever
from app.core.rate_limit import SecurityGuard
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
        self.security_guard = SecurityGuard()
        self.rag = KnowledgeRetriever(self.store)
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
            hidden_top_dirs={"tenants", "skills", "mcp", "runs", "hermes_qa", "__pycache__"},
            blocked_top_dirs={"tenants", "hermes_qa"},
        )
        self.memory = MemoryAdapter(
            store=self.store,
            scopes=list(self.config.get("memory.scopes", ["personal", "workspace", "preference"])),
            recovery_days=int(self.config.get("memory.revoke_recovery_days", 7) or 7),
        )
        hermes_data = self.config.path("hermes_data", "var/hermes")
        self.avatars_dir = (hermes_data.parent / "avatars").resolve()
        self.avatars_dir.mkdir(parents=True, exist_ok=True)
        self.cms_media_dir = (hermes_data.parent / "cms_media").resolve()
        self.cms_media_dir.mkdir(parents=True, exist_ok=True)
        self.storage = StorageService(
            self.store,
            avatars_dir=self.avatars_dir,
            cms_media_dir=self.cms_media_dir,
        )
        self.sandbox_b = EphemeralSandboxManager(self.store, self.files.root)
        self.hermes = HermesBridge(
            data_dir=hermes_data,
            endpoint=str(self.config.get("hermes.endpoint", "http://127.0.0.1:8642")),
            bearer=str(self.config.get("hermes.bearer", "")),
            container=str(self.config.get("hermes.container", "argiai-hermes")),
            proxy_url=self.hermes_proxy_url(),
            proxy_key=self.hermes_proxy_key(),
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
        self.scheduler = CronScheduler(self)
        self._ensure_default_provider_seeded()
        self._ensure_community_catalog_seeded()

    def _ensure_community_catalog_seeded(self) -> None:
        """首次启动自动将 5 大社区板块存量文章同步到 community_contents（幂等、不覆盖管理员编辑）。"""
        try:
            saved = self.store.get_settings("cms")
            if saved.get("catalog_seeded_v1"):
                return
            res = sync_community_catalog(self.store, restore_deleted=False)
            if res.get("total_seed", 0) > 0:
                self.store.set_setting("cms", "catalog_seeded_v1", True)
        except Exception:
            pass

    # ---------------- 内网无 Key 代理配置 ----------------
    def hermes_proxy_url(self) -> str:
        return (os.environ.get("HERMES_LLM_PROXY_URL") or "").strip().rstrip("/")

    def hermes_proxy_key(self) -> str:
        return (os.environ.get("HERMES_LLM_PROXY_KEY") or "").strip()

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
            wallet = self.store.get_wallet_view(user["id"], user["tenant_id"])
            bcfg = get_billing_config(self)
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
                "avatar_url": user.get("avatar_url") or "",
                "email": user.get("email") or "",
                "phone": user.get("phone") or "",
                "argi_id": user.get("argi_id") or self.store.ensure_user_argi_id(user["id"]),
                "department": user.get("department") or "",
                "job_title": user.get("job_title") or "",
                "real_name_status": user.get("real_name_status") or ("verified" if user.get("phone") else "unverified"),
                "im_status": user.get("im_status") or "active",
                "status": user.get("status") or "active",
                "last_login_at": user.get("last_login_at") or "",
                "preferences": user.get("preferences") or {},
                "credits_balance": wallet["balance"],
                "paid_credits": wallet["paid_credits"],
                "grant_credits": wallet["grant_credits"],
                "billing_enabled": bool(bcfg.get("billing_enabled", True)),
                "credits_exempt": bool(bcfg.get("super_admin_exempt", True) and user["role_id"] == "super_admin"),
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
            "avatar_url": str(saved.get("avatar_url") or ""),
            "email": "",
            "status": "active",
            "last_login_at": "",
            "preferences": saved.get("preferences") if isinstance(saved.get("preferences"), dict) else {},
        }

    # ---------------- 模型供应商与模型目录（Schema v4 + 兼容旧 model_channel 与租户独立覆写） ----------------
    def _ensure_default_provider_seeded(self) -> None:
        try:
            existing = self.store.list_model_providers()
            if existing:
                return
            cfg = self.model_config()
            pid = (cfg.get("provider_id") or "deepseek").strip() or "deepseek"
            preset = next((p for p in PROVIDER_PRESETS if p["id"] == pid), None)
            prov = self.store.create_model_provider(
                provider_id=pid,
                name=(preset["name"] if preset else pid.upper()),
                provider_type=(preset["provider_type"] if preset else pid),
                icon=(preset["icon"] if preset else infer_model_icon(pid, "openai")),
                base_url=cfg.get("base_url") or (preset["base_url"] if preset else ""),
                api_key=cfg.get("api_key") or "",
                enabled=True,
                is_default=True,
                sync_hermes=True,
                sort_order=0,
                description=(preset["description"] if preset else "默认大模型通道"),
            )
            default_mid = (cfg.get("model") or "deepseek-chat").strip()
            self.store.upsert_provider_model(
                provider_id=prov["id"],
                model_id=default_mid,
                display_name=prettify_model_name(default_mid),
                icon=infer_model_icon(default_mid, prov["icon"]),
                group_name=infer_model_group(default_mid, prov["name"]),
                capabilities=infer_model_capabilities(default_mid),
                enabled=True,
                is_default=True,
                sort_order=0,
                source="preset",
            )
            if preset:
                for idx, extra_mid in enumerate(preset.get("default_models") or [], start=1):
                    if extra_mid != default_mid:
                        self.store.upsert_provider_model(
                            provider_id=prov["id"],
                            model_id=extra_mid,
                            display_name=prettify_model_name(extra_mid),
                            icon=infer_model_icon(extra_mid, prov["icon"]),
                            group_name=infer_model_group(extra_mid, prov["name"]),
                            capabilities=infer_model_capabilities(extra_mid),
                            enabled=True,
                            is_default=False,
                            sort_order=idx,
                            source="preset",
                        )
        except Exception:
            pass

    def sync_default_to_legacy_channel(self, *, sync_hermes: bool | None = None) -> dict[str, Any] | None:
        """将当前默认供应商与默认模型同步回写 settings.model_channel 与 Hermes 引擎。"""
        provs = self.store.list_model_providers(include_secret=True)
        models = self.store.list_provider_models()
        def_model = next((m for m in models if m["is_default"]), None)
        def_prov = None
        if def_model:
            def_prov = next((p for p in provs if p["id"] == def_model["provider_id"]), None)
        if not def_prov:
            def_prov = next((p for p in provs if p["is_default"]), provs[0] if provs else None)
        if not def_prov:
            return None
        if not def_model:
            def_model = next((m for m in models if m["provider_id"] == def_prov["id"] and m["enabled"]), None)
        mid = def_model["model_id"] if def_model else self.model_config()["model"]
        patch: dict[str, Any] = {
            "provider_id": def_prov["provider_type"] or def_prov["id"],
            "base_url": def_prov["base_url"],
            "model": mid,
        }
        if def_prov.get("api_key"):
            patch["api_key"] = def_prov["api_key"]
        self.store.set_settings_bulk("model_channel", patch)
        should_sync = def_prov.get("sync_hermes", False) if sync_hermes is None else sync_hermes
        if should_sync and def_prov.get("base_url") and mid:
            return self.hermes.sync_model_channel(
                provider=def_prov["provider_type"] or def_prov["id"],
                base_url=def_prov["base_url"],
                model=mid,
                api_key=def_prov.get("api_key") or "",
            )
        return None

    def available_models_catalog(self, *, tenant_id: str | None = None) -> dict[str, Any]:
        """返回前端工作台对话框可选模型目录（含供应商分组、品牌图标、能力标签与当前默认模型）。"""
        cfg = self.model_config(tenant_id=tenant_id)
        if cfg.get("scope") == "tenant":
            mid = cfg["model"]
            t_icon = infer_model_icon(mid, infer_model_icon(cfg["provider_id"], "openai"))
            t_item = {
                "id": f"tenant::{mid}",
                "provider_id": f"tenant:{cfg['tenant_id']}",
                "provider_name": "租户独立模型通道",
                "provider_icon": t_icon,
                "model_id": mid,
                "display_name": prettify_model_name(mid),
                "icon": t_icon,
                "group_name": "租户独立通道",
                "capabilities": infer_model_capabilities(mid),
                "context_length": 128000,
                "is_default": True,
            }
            return {
                "default_model_key": t_item["id"],
                "tenant_override": True,
                "providers": [{
                    "id": t_item["provider_id"],
                    "name": t_item["provider_name"],
                    "icon": t_icon,
                    "is_default": True,
                    "models": [t_item],
                }],
                "items": [t_item],
            }

        provs = self.store.list_model_providers(enabled_only=True, include_secret=False)
        prov_map = {p["id"]: p for p in provs}
        models = self.store.list_provider_models(enabled_only=True)
        grouped: dict[str, dict[str, Any]] = {}
        flat: list[dict[str, Any]] = []
        default_key = ""

        for m in models:
            p = prov_map.get(m["provider_id"])
            if not p:
                continue
            item = {
                "id": m["id"],
                "provider_id": p["id"],
                "provider_name": p["name"],
                "provider_icon": p["icon"],
                "model_id": m["model_id"],
                "display_name": m["display_name"] or m["model_id"],
                "icon": m["icon"] or infer_model_icon(m["model_id"], p["icon"]),
                "group_name": m["group_name"] or p["name"],
                "capabilities": m["capabilities"],
                "context_length": m["context_length"],
                "is_default": m["is_default"],
                "billing_mode": m.get("billing_mode", "token"),
                "input_multiplier": m.get("input_multiplier", 1.0),
                "output_multiplier": m.get("output_multiplier", 4.0),
                "fixed_credits": m.get("fixed_credits", 0.0),
            }
            flat.append(item)
            if m["is_default"] and not default_key:
                default_key = m["id"]
            g = grouped.setdefault(
                p["id"],
                {
                    "id": p["id"],
                    "name": p["name"],
                    "icon": p["icon"],
                    "is_default": p["is_default"],
                    "models": [],
                },
            )
            g["models"].append(item)

        if not default_key and flat:
            default_key = flat[0]["id"]
            flat[0]["is_default"] = True

        ordered_providers = [grouped[p["id"]] for p in provs if p["id"] in grouped]
        return {
            "default_model_key": default_key,
            "tenant_override": False,
            "providers": ordered_providers,
            "items": flat,
        }

    def resolve_model_selection(self, model_key: str = "", *, tenant_id: str | None = None) -> dict[str, Any]:
        """解析某次对话/任务所选模型：支持 `provider_id::model_id`、纯 `model_id`、租户独立覆写与全局默认。"""
        cfg = self.model_config(tenant_id=tenant_id)
        if cfg.get("scope") == "tenant":
            return {
                "model_key": f"tenant::{cfg['model']}",
                "provider_id": cfg["provider_id"],
                "model": cfg["model"],
                "base_url": cfg["base_url"],
                "api_key": cfg["api_key"],
                "use_hermes": False,
                "scope": "tenant",
            }

        raw_key = (model_key or "").strip()
        selected_model = None
        if raw_key:
            selected_model = self.store.get_provider_model(raw_key)
            if not selected_model and "::" not in raw_key:
                for m in self.store.list_provider_models(enabled_only=True):
                    if m["model_id"] == raw_key:
                        selected_model = m
                        break

        if not selected_model:
            all_enabled = self.store.list_provider_models(enabled_only=True)
            selected_model = next((m for m in all_enabled if m["is_default"]), all_enabled[0] if all_enabled else None)

        if selected_model:
            prov = self.store.get_model_provider(selected_model["provider_id"], include_secret=True)
            if prov and prov.get("enabled"):
                is_global_default = bool(selected_model.get("is_default")) and bool(prov.get("is_default") or prov.get("sync_hermes"))
                # 若选中的模型不是全局默认同步给 Hermes 的那一个，自动走 DirectAgentRunner 按该供应商独立 base_url/key/model 即时执行
                use_hermes = is_global_default and cfg["default_runner"] == "hermes" and (selected_model["model_id"] == cfg["model"])
                return {
                    "model_key": selected_model["id"],
                    "provider_id": prov["id"],
                    "model": selected_model["model_id"],
                    "base_url": prov["base_url"] or cfg["base_url"],
                    "api_key": prov.get("api_key") or cfg["api_key"],
                    "use_hermes": use_hermes,
                    "scope": "global",
                }

        return {
            "model_key": "",
            "provider_id": cfg["provider_id"],
            "model": cfg["model"],
            "base_url": cfg["base_url"],
            "api_key": cfg["api_key"],
            "use_hermes": cfg["default_runner"] == "hermes",
            "scope": "global",
        }

    def provider_presets(self) -> list[dict[str, Any]]:
        cfg_presets = list(self.config.get("providers", []) or [])
        return PROVIDER_PRESETS if PROVIDER_PRESETS else cfg_presets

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
        if runner not in ("hermes", "octop", "direct"):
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

    def active_model_name(self, tier: str = "default", tenant_id: str | None = None, model_key: str = "") -> str:
        if model_key:
            return self.resolve_model_selection(model_key, tenant_id=tenant_id)["model"]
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
            billing_settle=lambda **kw: settle_usage_and_charge(self, **kw),
        )

    def make_direct_runner(self, tenant_id: str | None = None, model_override: dict[str, Any] | None = None) -> DirectAgentRunner:
        try:
            mc = self.make_model_client(model_override, tenant_id=tenant_id)
        except TypeError:
            mc = self.make_model_client(model_override)
        return DirectAgentRunner(
            model_client=mc,
            store=self.store,
            receipts=self.receipts,
            files=self.files_for_tenant(tenant_id),
            memory=self.memory if self.is_feature_enabled(tenant_id, "memory") else None,
            skills=self.skills if self.is_feature_enabled(tenant_id, "skills") else None,
            mcp=self.mcp.for_tenant(tenant_id) if self.is_feature_enabled(tenant_id, "mcp") else None,
            policy=self.policy,
            max_steps=int(self.config.get("executor.max_steps", 10) or 10),
            billing_settle=lambda **kw: settle_usage_and_charge(self, **kw),
        )

    def octop_config(self) -> dict[str, Any]:
        saved = self.store.get_settings("octop_engine") or {}
        endpoint = str(saved.get("endpoint") or os.environ.get("OCTOP_ENDPOINT") or self.config.get("octop.endpoint", "")).strip().rstrip("/")
        bearer = str(saved.get("bearer") or os.environ.get("OCTOP_BEARER") or self.config.get("octop.bearer", "")).strip()
        timeout_s = int(saved.get("timeout_s") or self.config.get("octop.timeout_s", 180) or 180)
        return {"endpoint": endpoint, "bearer": bearer, "timeout_s": timeout_s}

    def make_octop_runner(self, tenant_id: str | None = None, model_override: dict[str, Any] | None = None) -> OctopHarnessRunner:
        try:
            mc = self.make_model_client(model_override, tenant_id=tenant_id)
        except TypeError:
            mc = self.make_model_client(model_override)
        ocfg = self.octop_config()
        return OctopHarnessRunner(
            endpoint=ocfg["endpoint"],
            bearer=ocfg["bearer"],
            timeout_s=ocfg["timeout_s"],
            model_client=mc,
            store=self.store,
            receipts=self.receipts,
            files=self.files_for_tenant(tenant_id),
            memory=self.memory if self.is_feature_enabled(tenant_id, "memory") else None,
            skills=self.skills if self.is_feature_enabled(tenant_id, "skills") else None,
            mcp=self.mcp.for_tenant(tenant_id) if self.is_feature_enabled(tenant_id, "mcp") else None,
            policy=self.policy,
            max_steps=int(self.config.get("executor.max_steps", 10) or 10),
            billing_settle=lambda **kw: settle_usage_and_charge(self, **kw),
        )

    def make_runner(
        self,
        name: str | None = None,
        *,
        tenant_id: str | None = None,
        model_key: str = "",
        subject_is_admin: bool = True,
        user_id: str = "",
        resolved_route: dict[str, Any] | None = None,
        has_images: bool = False,
    ):
        tid = (tenant_id or DEFAULT_TENANT_ID).strip() or DEFAULT_TENANT_ID
        cfg = self.model_config(tenant_id=tid)
        chosen = (name or cfg["default_runner"]).strip().lower()
        if chosen not in ("hermes", "octop", "direct"):
            chosen = cfg["default_runner"]

        if resolved_route and resolved_route.get("billing_source") in ("user_byok", "tenant_byok"):
            # 个人/企业自有 API：严格走独立通道，零密钥进入共享 Hermes 容器，且免扣平台积分
            m_ov = {
                "base_url": resolved_route["base_url"],
                "api_key": resolved_route["api_key"],
                "model": resolved_route["model"],
            }
            if chosen == "octop":
                return self.make_octop_runner(tenant_id=tid, model_override=m_ov)
            return self.make_direct_runner(tenant_id=tid, model_override=m_ov)

        # 1) 独立租户 Key 覆写 -> 租户隔离代理，避免密钥与计费串入共享 Hermes 容器
        if cfg.get("scope") == "tenant":
            if chosen == "octop":
                return self.make_octop_runner(tenant_id=tid)
            return self.make_direct_runner(tenant_id=tid)

        # 2) Octop Harness 引擎随时热切换（完整复用租户隔离目录、审批门、多模态看图与统一记忆中枢）
        effective_key = model_key or (resolved_route.get("model_key") if resolved_route else "") or ""
        resolved = (
            (resolved_route if (resolved_route and resolved_route.get("base_url")) else self.resolve_model_selection(effective_key, tenant_id=tid))
            if effective_key
            else None
        )
        m_override = (
            {"base_url": resolved["base_url"], "api_key": resolved["api_key"], "model": resolved["model"]}
            if resolved
            else None
        )
        if chosen == "octop":
            return self.make_octop_runner(tenant_id=tid, model_override=m_override)

        # 3) 当用户上传了图片需要视觉识别时，自动切多模态直连通道（Hermes 字符串网关不透传 image_url）
        if has_images:
            return self.make_direct_runner(tenant_id=tid, model_override=m_override)

        # 4) 多租户与 C 端普通成员隔离：
        sandbox_non_admin = (os.environ.get("ARGI_NON_ADMIN_SANDBOX") or "on").strip().lower() not in ("0", "off", "false", "no")
        shell_allowed = self.is_feature_enabled(tid, "shell_exec")
        force_sandbox = (tid != DEFAULT_TENANT_ID) or (not shell_allowed) or (sandbox_non_admin and not subject_is_admin)

        if effective_key and resolved:
            if force_sandbox or chosen == "direct" or not resolved.get("use_hermes"):
                return self.make_direct_runner(tenant_id=tid, model_override=m_override)
            return self.make_hermes_runner(tenant_id=tid)
        if force_sandbox or chosen == "direct":
            return self.make_direct_runner(tenant_id=tid)
        return self.make_hermes_runner(tenant_id=tid)

    def max_parallel(self, tenant_id: str | None = None) -> int:
        saved_sys = self.store.get_settings("system")
        base = max(1, int(saved_sys.get("max_parallel") or self.config.get("executor.max_parallel", 4) or 4))
        if tenant_id:
            t = self.store.get_tenant(tenant_id)
            if t and isinstance(t.get("quota"), dict) and t["quota"].get("max_parallel_runs"):
                return max(1, min(base, int(t["quota"]["max_parallel_runs"])))
        return base

    def _cached_hermes_health(self) -> dict[str, Any]:
        runner = self.make_hermes_runner()
        cache_key = (
            getattr(runner, "gateway_url", ""),
            bool(getattr(runner, "enabled", True)),
        )
        now = time.monotonic()
        cached = getattr(self, "_hermes_health_cache", None)
        if cached and cached.get("key") == cache_key and (now - cached.get("ts", 0.0)) < 5.0:
            return dict(cached["val"])
        val = runner.health()
        setattr(self, "_hermes_health_cache", {"key": cache_key, "ts": now, "val": dict(val)})
        return val

    def _cached_octop_health(self) -> dict[str, Any]:
        ocfg = self.octop_config()
        cache_key = (ocfg.get("endpoint", ""), bool(ocfg.get("bearer")))
        now = time.monotonic()
        cached = getattr(self, "_octop_health_cache", None)
        if cached and cached.get("key") == cache_key and (now - cached.get("ts", 0.0)) < 5.0:
            return dict(cached["val"])
        val = self.make_octop_runner().health()
        setattr(self, "_octop_health_cache", {"key": cache_key, "ts": now, "val": dict(val)})
        return val

    def health_summary(self, *, tenant_id: str | None = None) -> dict[str, Any]:
        hermes_h = self._cached_hermes_health()
        octop_h = self._cached_octop_health()
        direct_h = self.make_direct_runner().health()
        return {
            "db": self.store.health(),
            "db_info": self.store.db_info(),
            "files": self.files.health(),
            "hermes": hermes_h,
            "octop": octop_h,
            "direct": direct_h,
            "skills": self.skills.health(),
            "mcp": self.mcp.health(),
            "default_runner": self.default_runner(),
            "stats": self.store.stats(tenant_id=tenant_id),
        }

    def close(self) -> None:
        self.scheduler.stop()
        self.runs.shutdown(wait=False)
        self.mcp.close_all()
