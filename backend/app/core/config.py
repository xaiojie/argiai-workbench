"""配置加载：支持 YAML + ${ENV:-default} 展开与 .env 自动读取。"""
from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any

import yaml

_ENV_RE = re.compile(r"\$\{([A-Z0-9_]+)(?::-([^}]*))?\}")


def _load_dotenv(root: Path) -> None:
    for candidate in (root / ".env", root / "config" / ".env"):
        if not candidate.exists():
            continue
        for raw in candidate.read_text(encoding="utf-8", errors="replace").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, val = line.partition("=")
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val


def _expand(value: Any) -> Any:
    if isinstance(value, str):
        def _sub(match: re.Match) -> str:
            env_key = match.group(1)
            default = match.group(2) or ""
            return os.environ.get(env_key, default)
        return _ENV_RE.sub(_sub, value)
    if isinstance(value, dict):
        return {k: _expand(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_expand(v) for v in value]
    return value


class Config:
    def __init__(self, root: Path | str):
        self.root = Path(root).resolve()
        _load_dotenv(self.root)
        self.data: dict[str, Any] = {}
        base_file = self.root / "config" / "base.yaml"
        if base_file.exists():
            self.data = yaml.safe_load(base_file.read_text(encoding="utf-8")) or {}
        providers_file = self.root / "config" / "providers.yaml"
        if providers_file.exists():
            pdata = yaml.safe_load(providers_file.read_text(encoding="utf-8")) or {}
            self.data["providers"] = pdata.get("providers", [])
        self.data = _expand(self.data)

    def get(self, dotted: str, default: Any = None) -> Any:
        cur: Any = self.data
        for part in dotted.split("."):
            if not isinstance(cur, dict) or part not in cur:
                return default
            cur = cur[part]
        return cur

    def path(self, key: str, default: str) -> Path:
        raw = str(self.get(f"paths.{key}", default) or default)
        p = Path(raw).expanduser()
        return p if p.is_absolute() else (self.root / p).resolve()
