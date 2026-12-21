"""Hermes 配置与运行桥（复用并增强 argiai-legacy 的 hermes_bridge.py）。

同时兼容两种部署方式：
1. 宿主机直跑后端 + Docker 运行 Hermes 容器：通过 `docker exec <container> hermes config set` 写回；
2. Docker Compose 容器编排（backend 与 hermes 共享 `var/hermes` 卷，backend 容器无 docker cli）：
   通过健康探针检查 Hermes 网关在线，并以原子替换方式安全写入共享卷上的 `config.yaml`（严格受 WRITABLE 白名单保护）。
"""
from __future__ import annotations

import os
import re
import subprocess
import uuid
from pathlib import Path
from typing import Any

import httpx
import yaml

from app.core.errors import err
from app.core.hermes_params import BY_HERMES, PARAMS, WRITABLE, coerce


class HermesBridge:
    name = "hermes-bridge"

    def __init__(
        self,
        data_dir: Path,
        endpoint: str,
        bearer: str = "",
        container: str = "argiai-hermes",
        proxy_url: str = "",
        proxy_key: str = "",
    ):
        self.data_dir = Path(data_dir).resolve()
        self.endpoint = endpoint.rstrip("/")
        if not self.endpoint.endswith("/v1"):
            self.endpoint += "/v1"
        self.bearer = bearer
        self.container = container
        self.proxy_url = (proxy_url or "").strip().rstrip("/")
        self.proxy_key = (proxy_key or "").strip()

    def _headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.bearer}"} if self.bearer else {}

    def _cli(self, *args: str, timeout: int = 18) -> tuple[bool, str]:
        try:
            p = subprocess.run(
                ["docker", "exec", self.container, "hermes", *args],
                capture_output=True,
                text=True,
                timeout=timeout,
            )
            if p.returncode != 0:
                return False, (p.stderr or p.stdout or f"exit {p.returncode}").strip()[:400]
            return True, (p.stdout or "").strip()
        except FileNotFoundError:
            return False, "docker_not_found"
        except subprocess.TimeoutExpired:
            return False, f"hermes {' '.join(args[:2])} 超时"
        except Exception as exc:
            return False, f"{type(exc).__name__}: {exc}"

    def gateway_health(self) -> tuple[bool, str]:
        try:
            with httpx.Client(trust_env=False, timeout=3.5) as client:
                r = client.get(f"{self.endpoint}/health", headers=self._headers())
            if r.status_code < 400:
                return True, f"Hermes Gateway 在线 ({self.endpoint})"
            return False, f"Hermes Gateway HTTP {r.status_code}"
        except Exception as exc:
            return False, f"未连通 {self.endpoint} ({type(exc).__name__})"

    def local_config(self) -> dict[str, Any]:
        p = self.data_dir / "config.yaml"
        if not p.exists():
            return {}
        try:
            data = yaml.safe_load(p.read_text(encoding="utf-8", errors="replace")) or {}
            if isinstance(data, dict):
                return self._flatten(data)
        except Exception:
            pass
        return {}

    @staticmethod
    def _flatten(data: dict[str, Any], prefix: str = "") -> dict[str, Any]:
        out: dict[str, Any] = {}
        for k, v in data.items():
            full = f"{prefix}{k}"
            if isinstance(v, dict):
                out.update(HermesBridge._flatten(v, full + "."))
            elif not isinstance(v, list):
                out[full] = v
        return out

    def params_view(self) -> list[dict[str, Any]]:
        actual = self.local_config()
        items: list[dict[str, Any]] = []
        for p in PARAMS:
            hkey = p["hermes"]
            has_actual = hkey in actual and actual[hkey] is not None
            val = coerce(p, actual[hkey]) if has_actual else p.get("default")
            items.append({
                "key": p["key"],
                "hermes_key": hkey,
                "group": p["group"],
                "label": p["label"],
                "type": p["type"],
                "value": val,
                "default": p.get("default"),
                "options": p.get("options") or [],
                "source": "hermes" if has_actual else "default",
            })
        return items

    def status(self) -> dict[str, Any]:
        gw_ok, gw_detail = self.gateway_health()
        cli_ok, cli_out = self._cli("--help", timeout=8)
        version = ""
        if cli_ok:
            m = re.search(r"(\d+\.\d+\.\d+)", cli_out)
            if m:
                version = m.group(1)

        cfg_file = self.data_dir / "config.yaml"
        skills_out = ""
        mcp_out = ""
        mem_out = ""
        if cli_ok:
            ok1, o1 = self._cli("skills", "list", "--enabled-only", timeout=15)
            skills_out = o1 if ok1 else ""
            ok2, o2 = self._cli("mcp", "list", timeout=12)
            mcp_out = o2 if ok2 else ""
            ok3, o3 = self._cli("memory", "status", timeout=12)
            mem_out = o3 if ok3 else ""

        return {
            "available": gw_ok or cli_ok,
            "gateway_ok": gw_ok,
            "cli_ok": cli_ok,
            "config_file_exists": cfg_file.exists(),
            "endpoint": self.endpoint,
            "container": self.container,
            "version": version or ("running" if gw_ok else ""),
            "detail": gw_detail,
            "config": self.local_config(),
            "skills": skills_out,
            "mcp": mcp_out,
            "memory_status": mem_out,
        }

    def _write_yaml_key(self, dotted_key: str, value: Any) -> bool:
        cfg_file = self.data_dir / "config.yaml"
        if not cfg_file.parent.exists():
            return False
        data: dict[str, Any] = {}
        if cfg_file.exists():
            loaded = yaml.safe_load(cfg_file.read_text(encoding="utf-8", errors="replace"))
            if isinstance(loaded, dict):
                data = loaded
        parts = dotted_key.split(".")
        cursor = data
        for part in parts[:-1]:
            if not isinstance(cursor.get(part), dict):
                cursor[part] = {}
            cursor = cursor[part]
        cursor[parts[-1]] = value
        tmp = cfg_file.with_name(f"config.yaml.tmp.{uuid.uuid4().hex}")
        try:
            tmp.write_text(yaml.safe_dump(data, allow_unicode=True, sort_keys=False), encoding="utf-8")
            os.replace(tmp, cfg_file)
            return True
        finally:
            if tmp.exists():
                tmp.unlink()

    def set_config(self, hermes_key: str, value: Any) -> dict[str, Any]:
        if hermes_key not in WRITABLE:
            raise err("CONFIG_INVALID", f"该 Hermes 参数不在允许写入白名单内：{hermes_key}")
        param_def = BY_HERMES[hermes_key]
        coerced = coerce(param_def, value)
        str_val = "true" if coerced is True else ("false" if coerced is False else str(coerced))

        # 优先走 docker exec hermes config set
        ok, out = self._cli("config", "set", hermes_key, str_val, "--force", timeout=18)
        if ok:
            return {"hermes_key": hermes_key, "value": coerced, "written": True, "via": "docker_cli"}

        # 若在 Docker Compose 内共享卷可写，且配置文件存在或网关在线，则原子写回 config.yaml
        cfg_file = self.data_dir / "config.yaml"
        gw_ok, _ = self.gateway_health()
        if cfg_file.exists() or gw_ok:
            if self._write_yaml_key(hermes_key, coerced):
                return {"hermes_key": hermes_key, "value": coerced, "written": True, "via": "config_yaml"}

        raise err(
            "HERMES_UNAVAILABLE",
            f"无法写入 Hermes 配置（{hermes_key}）：容器未运行且未检测到挂载配置（{out}）",
        )

    def sync_model_channel(self, *, provider: str, base_url: str, model: str, api_key: str = "") -> dict[str, Any]:
        """将模型中转站配置同步到 Hermes config.yaml（启用内网无 Key 代理时绝不向容器写入真实上游 API Key）。"""
        cfg_file = self.data_dir / "config.yaml"
        if not cfg_file.exists():
            return {"synced": False, "reason": "Hermes config.yaml 尚未初始化"}
        written: list[str] = []
        mapped_provider = provider if provider in ("deepseek", "openrouter", "anthropic", "openai") else "custom"
        use_keyless_proxy = bool(self.proxy_url and self.proxy_key)
        effective_base = self.proxy_url if use_keyless_proxy else base_url
        effective_key = self.proxy_key if use_keyless_proxy else api_key
        for hk, val in (
            ("model.provider", mapped_provider),
            ("model.default", model),
            ("model.base_url", effective_base),
        ):
            if val:
                try:
                    self.set_config(hk, val)
                    written.append(hk)
                except Exception:
                    pass
        if effective_key:
            env_file = self.data_dir / ".env"
            lines = env_file.read_text(encoding="utf-8", errors="replace").splitlines() if env_file.exists() else []
            env_map: dict[str, str] = {}
            for ln in lines:
                if "=" in ln and not ln.strip().startswith("#"):
                    k, _, v = ln.partition("=")
                    env_map[k.strip()] = v.strip()
            env_map["OPENAI_API_KEY"] = effective_key
            env_map["OPENAI_BASE_URL"] = effective_base
            if mapped_provider == "deepseek":
                env_map["DEEPSEEK_API_KEY"] = effective_key
                env_map["DEEPSEEK_BASE_URL"] = effective_base
            env_file.write_text("\n".join(f"{k}={v}" for k, v in env_map.items()) + "\n", encoding="utf-8")
            try:
                os.chmod(env_file, 0o600)
            except OSError:
                pass
            written.append("env.proxy_token" if use_keyless_proxy else "env.api_key")
        return {"synced": bool(written), "written": written, "keyless_proxy": use_keyless_proxy}

    def sync_mcp_servers(self, servers: list[dict[str, Any]]) -> dict[str, Any]:
        """将已启用的 MCP 服务同步写入 Hermes config.yaml 的 mcp_servers 节，确保 Hermes 对话可直接调用。"""
        cfg_file = self.data_dir / "config.yaml"
        if not cfg_file.parent.exists():
            return {"synced": False, "count": 0, "reason": "Hermes 数据目录尚未创建"}
        if not cfg_file.exists():
            return {"synced": False, "count": 0, "reason": "Hermes config.yaml 尚未初始化"}
        try:
            loaded = yaml.safe_load(cfg_file.read_text(encoding="utf-8", errors="replace"))
            data: dict[str, Any] = loaded if isinstance(loaded, dict) else {}
            mcp_map: dict[str, Any] = {}
            for s in servers:
                if not isinstance(s, dict) or not s.get("name") or not s.get("enabled", True):
                    continue
                entry: dict[str, Any] = {}
                if s.get("transport") == "stdio" or (not s.get("url") and s.get("command")):
                    entry["command"] = str(s.get("command") or "")
                    if s.get("args"):
                        entry["args"] = [str(a) for a in s["args"]]
                    if s.get("env"):
                        entry["env"] = {str(k): str(v) for k, v in s["env"].items()}
                else:
                    entry["url"] = str(s.get("url") or "")
                    if s.get("headers"):
                        entry["headers"] = {str(k): str(v) for k, v in s["headers"].items()}
                mcp_map[str(s["name"])] = entry

            data["mcp_servers"] = mcp_map
            tmp = cfg_file.with_name(f"config.yaml.tmp.{uuid.uuid4().hex}")
            try:
                tmp.write_text(yaml.safe_dump(data, allow_unicode=True, sort_keys=False), encoding="utf-8")
                os.replace(tmp, cfg_file)
            finally:
                if tmp.exists():
                    tmp.unlink()
            return {"synced": True, "count": len(mcp_map), "via": "config_yaml"}
        except Exception as exc:
            return {"synced": False, "count": 0, "reason": f"{type(exc).__name__}: {exc}"}

    def logs(self, lines: int = 80) -> dict[str, Any]:
        n = max(1, min(300, int(lines)))
        try:
            p = subprocess.run(["docker", "logs", "--tail", str(n), self.container], capture_output=True, text=True, timeout=15)
            return {"ok": p.returncode == 0, "text": (p.stdout or p.stderr)[-16000:]}
        except FileNotFoundError:
            return {"ok": False, "text": "当前运行环境未挂载 Docker CLI，请在宿主机执行 `docker compose logs hermes` 查看日志。"}
        except Exception as exc:
            return {"ok": False, "text": f"{type(exc).__name__}: {exc}"}
