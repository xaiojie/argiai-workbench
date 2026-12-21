"""精简 DI 容器：一期核心依赖统一装配中心。"""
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
from app.core.receipts import Receipts
from app.core.runtime import ApprovalBroker, RunManager
from app.core.security import AuthService
from app.store.sqlite_store import SqliteStore


class Container:
    def __init__(self, root: Path | str):
        self.root = Path(root).resolve()
        self.config = Config(self.root)
        self.store = SqliteStore(self.config.path("db", "var/argiai.db"))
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

        self.policy = ThinPolicy(
            roles=self.config.get("policy.roles", {}) or {},
            tools=self.config.get("policy.tools", {}) or {},
            high_risk=self.config.get("policy.high_risk", {}) or {},
            default_allow=bool(self.config.get("policy.default_allow", False)),
        )

        self.files = LocalFiles(
            root=self.config.path("workspace", "workspace"),
            max_read_bytes=int(self.config.get("files.max_read_bytes", 524288) or 524288),
            max_upload_bytes=int(self.config.get("files.max_upload_bytes", 10485760) or 10485760),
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

    # ---------------- 统一用户档案 ----------------
    def user_profile(self, subject: str | None = None) -> dict[str, Any]:
        sub = (subject or self.auth.username or "owner").strip()
        saved = self.store.get_settings("user_profile")
        return {
            "account": sub,
            "display_name": str(saved.get("display_name") or ("阿吉管理员" if sub == "owner" else sub)),
            "role_title": str(saved.get("role_title") or "ArgiAI 工作台成员"),
            "bio": str(saved.get("bio") or "正在使用 ArgiAI 智能工作台与阿吉社区"),
            "avatar_color": str(saved.get("avatar_color") or "#7C3AED"),
            "preferences": saved.get("preferences") if isinstance(saved.get("preferences"), dict) else {},
        }

    # ---------------- 模型与中转站配置 ----------------
    def provider_presets(self) -> list[dict[str, Any]]:
        return list(self.config.get("providers", []) or [])

    def model_config(self) -> dict[str, Any]:
        saved = self.store.get_settings("model_channel")
        presets = self.provider_presets()
        pid = str(saved.get("provider_id") or "deepseek")
        preset = next((p for p in presets if p["id"] == pid), presets[0] if presets else {})

        base_url = str(saved.get("base_url") or preset.get("base_url") or "").strip()
        model = str(saved.get("model") or (preset.get("models") or {}).get("default") or "deepseek-chat").strip()
        saved_key = str(saved.get("api_key") or "").strip()
        env_key_name = str(preset.get("env_key") or "")
        env_key = os.environ.get(env_key_name, "").strip() if env_key_name else ""
        effective_key = saved_key or env_key
        runner = str(saved.get("default_runner") or self.config.get("executor.default_runner", "hermes")).strip()
        if runner not in ("hermes", "direct"):
            runner = "hermes"

        return {
            "provider_id": pid,
            "base_url": base_url,
            "model": model,
            "api_key": effective_key,
            "api_key_masked": mask_key(effective_key),
            "has_key": bool(effective_key) or pid == "ollama",
            "key_source": "saved" if saved_key else ("env" if env_key else "none"),
            "default_runner": runner,
        }

    def default_runner(self) -> str:
        return self.model_config()["default_runner"]

    def active_model_name(self, tier: str = "default") -> str:
        return self.model_config()["model"]

    def make_model_client(self, override: dict[str, Any] | None = None) -> OpenAICompatClient:
        cfg = self.model_config()
        override = override or {}
        base_url = str(override.get("base_url") or cfg["base_url"]).strip()
        model = str(override.get("model") or cfg["model"]).strip()
        raw_key = str(override.get("api_key") or "").strip()
        api_key = cfg["api_key"] if (not raw_key or raw_key.startswith("••")) else raw_key
        timeout_s = int(self.config.get("executor.timeout_s", 180) or 180)
        return OpenAICompatClient(base_url=base_url, api_key=api_key, default_model=model, timeout_s=timeout_s)

    def make_hermes_runner(self) -> HermesRunner:
        return HermesRunner(
            endpoint=str(self.config.get("hermes.endpoint", "http://127.0.0.1:8642")),
            bearer=str(self.config.get("hermes.bearer", "")),
            timeout_s=int(self.config.get("hermes.timeout_s", 180) or 180),
            store=self.store,
            receipts=self.receipts,
            files=self.files,
            memory=self.memory,
            skills=self.skills,
            policy=self.policy,
        )

    def make_direct_runner(self) -> DirectAgentRunner:
        return DirectAgentRunner(
            model_client=self.make_model_client(),
            store=self.store,
            receipts=self.receipts,
            files=self.files,
            memory=self.memory,
            skills=self.skills,
            mcp=self.mcp,
            policy=self.policy,
            max_steps=int(self.config.get("executor.max_steps", 10) or 10),
        )

    def make_runner(self, name: str | None = None):
        chosen = (name or self.default_runner()).strip().lower()
        if chosen == "direct":
            return self.make_direct_runner()
        return self.make_hermes_runner()

    def max_parallel(self) -> int:
        return max(1, int(self.config.get("executor.max_parallel", 4) or 4))

    def health_summary(self) -> dict[str, Any]:
        hermes_h = self.make_hermes_runner().health()
        direct_h = self.make_direct_runner().health()
        return {
            "db": self.store.health(),
            "files": self.files.health(),
            "hermes": hermes_h,
            "direct": direct_h,
            "skills": self.skills.health(),
            "mcp": self.mcp.health(),
            "default_runner": self.default_runner(),
            "stats": self.store.stats(),
        }

    def close(self) -> None:
        self.runs.shutdown(wait=False)
        self.mcp.close_all()
