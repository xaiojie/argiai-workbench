"""安全方案 B：每用户独立短生命周期沙箱容器管理器（后台可随时开启/关闭与限流配额）。

默认处于关闭状态（非管理员走方案 A 无 Shell 租户目录沙箱）；
当管理员在 /admin/ 开启「ephemeral_sandbox」并配置好容器镜像、CPU/内存/PID 上限与 TTL 后，
系统可为普通 C 端成员按需拉起严格隔离的短生命周期 Docker 沙箱容器（无公网、drop ALL caps、no-new-privileges、自动回收）。
"""
from __future__ import annotations

import shutil
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

DEFAULT_SANDBOX_B_CONFIG: dict[str, Any] = {
    "enabled": False,
    "image": "python:3.12-slim",
    "cpus": "0.5",
    "mem_limit": "256m",
    "pids_limit": 64,
    "ttl_minutes": 30,
    "max_concurrent_containers": 10,
    "network_mode": "none",  # none（最安全）| bridge
    "allow_roles": ["member", "operator"],
}


def _utcnow() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


class EphemeralSandboxManager:
    def __init__(self, store, workspace_root: Path):
        self.store = store
        self.workspace_root = workspace_root

    def get_config(self) -> dict[str, Any]:
        saved = self.store.get_settings("sandbox_b") or {}
        cfg = {**DEFAULT_SANDBOX_B_CONFIG, **saved}
        glob_feat = self.store.get_settings("platform_features") or {}
        if "ephemeral_sandbox" in glob_feat:
            cfg["enabled"] = bool(glob_feat["ephemeral_sandbox"])
        return cfg

    def save_config(self, patch: dict[str, Any]) -> dict[str, Any]:
        next_cfg: dict[str, Any] = {}
        for k in ("image", "cpus", "mem_limit", "network_mode"):
            if k in patch and patch[k] is not None:
                next_cfg[k] = str(patch[k]).strip()
        for k in ("pids_limit", "ttl_minutes", "max_concurrent_containers"):
            if k in patch and patch[k] is not None:
                next_cfg[k] = max(1, int(patch[k]))
        if "allow_roles" in patch and isinstance(patch["allow_roles"], list):
            next_cfg["allow_roles"] = [str(r).strip() for r in patch["allow_roles"] if str(r).strip()]
        if "enabled" in patch and patch["enabled"] is not None:
            next_cfg["enabled"] = bool(patch["enabled"])
            self.store.set_setting("platform_features", "ephemeral_sandbox", bool(patch["enabled"]))
        if next_cfg:
            self.store.set_settings_bulk("sandbox_b", next_cfg)
        return self.get_config()

    def docker_runtime_status(self) -> dict[str, Any]:
        docker_bin = shutil.which("docker")
        if not docker_bin:
            return {
                "docker_available": False,
                "mode": "dry_run_ready",
                "detail": "后端容器内未挂载 /var/run/docker.sock（出于安全最小权限默认不挂载；开启方案 B 宿主机调度时按文档挂载只读隔离代理或 Docker Socket 即可真实拉起容器）",
            }
        try:
            proc = subprocess.run([docker_bin, "version", "--format", "{{.Server.Version}}"], capture_output=True, text=True, timeout=4)
            if proc.returncode == 0:
                return {"docker_available": True, "mode": "docker_live", "detail": f"Docker Engine {proc.stdout.strip()} 已就绪"}
            return {"docker_available": False, "mode": "dry_run_ready", "detail": (proc.stderr or proc.stdout).strip()[:200]}
        except Exception as exc:
            return {"docker_available": False, "mode": "dry_run_ready", "detail": str(exc)}

    def provision_for_user(self, *, tenant_id: str, user_id: str, username: str) -> dict[str, Any]:
        cfg = self.get_config()
        if not cfg.get("enabled"):
            raise RuntimeError("方案 B 每用户独立沙箱容器开关尚未开启，请先在后台启用")

        running = self.store.list_sandbox_instances(status="running")
        if len(running) >= int(cfg.get("max_concurrent_containers") or 10):
            raise RuntimeError(f"当前运行中的沙箱容器已达上限（{cfg['max_concurrent_containers']} 个），请先回收闲置实例")

        safe_u = "".join(ch for ch in (username or user_id) if ch.isalnum() or ch in ("-", "_"))[:24] or "user"
        cname = f"argiai-sbx-{safe_u}-{int(datetime.now(UTC).timestamp()) % 100000}"
        now_dt = datetime.now(UTC).replace(microsecond=0)
        ttl_m = int(cfg.get("ttl_minutes") or 30)
        exp = (now_dt + timedelta(minutes=ttl_m)).isoformat().replace("+00:00", "Z")
        rt = self.docker_runtime_status()

        user_dir = (self.workspace_root / "tenants" / (tenant_id or "default") / "users" / safe_u).resolve()
        user_dir.mkdir(parents=True, exist_ok=True)

        status = "simulated"
        if rt["docker_available"]:
            cmd = [
                "docker", "run", "-d", "--rm",
                "--name", cname,
                "--cap-drop", "ALL",
                "--security-opt", "no-new-privileges:true",
                "--network", str(cfg.get("network_mode") or "none"),
                "--cpus", str(cfg.get("cpus") or "0.5"),
                "--memory", str(cfg.get("mem_limit") or "256m"),
                "--pids-limit", str(cfg.get("pids_limit") or 64),
                "-v", f"{user_dir}:/workspace:rw",
                "-w", "/workspace",
                str(cfg.get("image") or "python:3.12-slim"),
                "sleep", str(ttl_m * 60),
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
            if proc.returncode != 0:
                raise RuntimeError(f"拉起独立沙箱容器失败：{proc.stderr.strip()[:200]}")
            status = "running"

        return self.store.upsert_sandbox_instance({
            "tenant_id": tenant_id,
            "user_id": user_id,
            "username": username,
            "container_name": cname,
            "image": str(cfg.get("image") or "python:3.12-slim"),
            "status": status,
            "cpu_limit": str(cfg.get("cpus") or "0.5"),
            "mem_limit": str(cfg.get("mem_limit") or "256m"),
            "ttl_minutes": ttl_m,
            "last_active_at": now_dt.isoformat().replace("+00:00", "Z"),
            "expires_at": exp,
            "created_at": now_dt.isoformat().replace("+00:00", "Z"),
            "stopped_at": "",
        })

    def stop_instance(self, sid: str) -> dict[str, Any] | None:
        inst = self.store.get_sandbox_instance(sid)
        if not inst:
            return None
        rt = self.docker_runtime_status()
        if rt["docker_available"] and inst.get("container_name"):
            subprocess.run(["docker", "rm", "-f", inst["container_name"]], capture_output=True, timeout=10)
        return self.store.upsert_sandbox_instance({
            **inst,
            "status": "stopped",
            "stopped_at": _utcnow(),
        })

    def reap_expired(self) -> int:
        now = _utcnow()
        reaped = 0
        for inst in self.store.list_sandbox_instances():
            if inst.get("status") in ("running", "simulated") and inst.get("expires_at") and inst["expires_at"] < now:
                self.stop_instance(inst["id"])
                reaped += 1
        return reaped
