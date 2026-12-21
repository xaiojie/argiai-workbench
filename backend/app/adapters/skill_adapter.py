"""标准 SKILL.md 适配器：支持扫描 Hermes 内置 + 工作区技能、URL/GitHub 安装、文本导入、启停与卸载。"""
from __future__ import annotations

import re
import shutil
import threading
from pathlib import Path
from typing import Any

import httpx

GROUP = "skills"


def parse_frontmatter(text: str) -> tuple[dict[str, Any], str]:
    meta: dict[str, Any] = {}
    body = text
    if text.startswith("---"):
        m = re.match(r"^---\s*\n(.*?)\n---\s*\n?(.*)$", text, re.S)
        if m:
            head, body = m.group(1), m.group(2)
            for line in head.splitlines():
                if ":" not in line or line.lstrip().startswith("#"):
                    continue
                k, v = line.split(":", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if v.startswith("[") and v.endswith("]"):
                    meta[k] = [x.strip().strip('"').strip("'") for x in v[1:-1].split(",") if x.strip()]
                else:
                    meta[k] = v
    return meta, body


class SkillRecord:
    def __init__(self, name: str, path: Path, meta: dict[str, Any], body: str, source: str, workspace: Path):
        self.name = name
        self.path = path
        self.meta = meta
        self.body = body
        self.source = source
        self._workspace = workspace

    def readable_path(self) -> str:
        try:
            return self.path.resolve().relative_to(self._workspace.resolve()).as_posix()
        except Exception:
            return ""

    def to_dict(self, enabled: bool) -> dict[str, Any]:
        return {
            "id": self.name,
            "name": self.name,
            "display_name": str(self.meta.get("name") or self.name),
            "description": str(self.meta.get("description") or "")[:300],
            "category": str(self.meta.get("category") or "通用"),
            "version": str(self.meta.get("version") or "1.0"),
            "source": self.source,
            "readable_path": self.readable_path(),
            "enabled": enabled,
            "tags": self.meta.get("tags") if isinstance(self.meta.get("tags"), list) else [],
        }


class SkillAdapter:
    def __init__(self, workspace: Path, hermes_skills_dir: Path | None, store):
        self.workspace = Path(workspace).resolve()
        self.hermes_skills_dir = Path(hermes_skills_dir).resolve() if hermes_skills_dir else None
        self.store = store
        self.install_dir = self.workspace / "skills"
        self.install_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._cache: tuple[tuple, list[SkillRecord]] | None = None

    def _states(self) -> dict[str, bool]:
        raw = self.store.get_settings(GROUP).get("states") or {}
        return raw if isinstance(raw, dict) else {}

    def _fingerprint(self, root: Path | None) -> tuple:
        if not root:
            return ()
        try:
            if not root.exists():
                return ()
            return (int(root.stat().st_mtime_ns), tuple(sorted(p.name for p in root.iterdir())))
        except OSError:
            return ()

    def _scan(self, root: Path | None, source: str, *, exclude_dir: str = "") -> list[SkillRecord]:
        if not root:
            return []
        try:
            if not root.exists():
                return []
        except OSError:
            return []
        out: list[SkillRecord] = []
        try:
            candidates = list(root.rglob("SKILL.md"))
        except OSError:
            return out
        for f in candidates:
            try:
                if exclude_dir and exclude_dir in f.relative_to(root).parts:
                    continue
                text = f.read_text(encoding="utf-8", errors="replace")
            except Exception:
                continue
            meta, body = parse_frontmatter(text)
            out.append(SkillRecord(f.parent.name, f, meta, body, source, self.workspace))
        return out

    def _sync_to_hermes(self, skill_name: str, *, enabled: bool) -> bool:
        """将已导入 Skill 同步落盘到 var/hermes/skills/argiai-custom/<name>/SKILL.md（停用或卸载时移除）。"""
        if not self.hermes_skills_dir or not self.hermes_skills_dir.parent.exists():
            return False
        mirror_dir = self.hermes_skills_dir / "argiai-custom" / skill_name
        local_file = self.install_dir / skill_name / "SKILL.md"
        try:
            if enabled and local_file.exists():
                mirror_dir.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(local_file, mirror_dir / "SKILL.md")
                return True
            if mirror_dir.exists():
                shutil.rmtree(mirror_dir, ignore_errors=True)
            return True
        except Exception:
            return False

    def all(self) -> list[SkillRecord]:
        fp = (self._fingerprint(self.hermes_skills_dir), self._fingerprint(self.install_dir))
        with self._lock:
            if self._cache is not None and self._cache[0] == fp:
                return list(self._cache[1])
            builtin = self._scan(self.hermes_skills_dir, "Hermes 内置", exclude_dir="argiai-custom")
            local = self._scan(self.install_dir, "已导入")
            local_names = {s.name for s in local}
            merged = [s for s in builtin if s.name not in local_names] + local
            merged.sort(key=lambda s: (s.source != "已导入", s.name.lower()))
            self._cache = (fp, merged)
            return list(merged)

    def invalidate(self) -> None:
        with self._lock:
            self._cache = None

    def list(self, only_enabled: bool = False) -> list[dict[str, Any]]:
        states = self._states()
        rows = []
        for s in self.all():
            enabled = bool(states.get(s.name, True))
            if only_enabled and not enabled:
                continue
            rows.append(s.to_dict(enabled))
        return rows

    def get(self, name: str) -> SkillRecord | None:
        return next((s for s in self.all() if s.name == name), None)

    def read_raw(self, name: str) -> str:
        s = self.get(name)
        if not s:
            raise KeyError(name)
        return s.path.read_text(encoding="utf-8", errors="replace")

    def set_enabled(self, name: str, enabled: bool) -> dict[str, Any]:
        states = self._states()
        states[name] = bool(enabled)
        self.store.set_setting(GROUP, "states", states)
        rec = self.get(name)
        hermes_synced = False
        if rec and rec.source == "已导入":
            hermes_synced = self._sync_to_hermes(name, enabled=bool(enabled))
        return {"name": name, "enabled": bool(enabled), "hermes_synced": hermes_synced}

    def import_text(self, *, name: str | None, content: str, source_note: str = "inline") -> dict[str, Any]:
        text = content.strip()
        if not text:
            raise ValueError("SKILL.md 内容不能为空")
        meta, _ = parse_frontmatter(text)
        skill_name = (name or str(meta.get("name") or "")).strip()
        if not skill_name:
            raise ValueError("缺少技能名称（请在表单填写名称或在 frontmatter 中包含 name）")
        if not re.fullmatch(r"[\w\u4e00-\u9fa5.-]{1,64}", skill_name):
            raise ValueError("技能名称仅支持字母、数字、中文、下划线、点与连字符（1~64 字符）")
        target = self.install_dir / skill_name
        target.mkdir(parents=True, exist_ok=True)
        (target / "SKILL.md").write_text(text + "\n", encoding="utf-8")
        (target / "SOURCE.txt").write_text(source_note + "\n", encoding="utf-8")
        states = self._states()
        states[skill_name] = True
        self.store.set_setting(GROUP, "states", states)
        hermes_synced = self._sync_to_hermes(skill_name, enabled=True)
        self.invalidate()
        return {
            "name": skill_name,
            "source": source_note,
            "path": f"skills/{skill_name}/SKILL.md",
            "enabled": True,
            "hermes_synced": hermes_synced,
        }

    def install_from_url(self, url_or_repo: str, name: str | None = None) -> dict[str, Any]:
        raw = url_or_repo.strip()
        if not raw:
            raise ValueError("请提供 SKILL.md 链接或 GitHub 仓库（owner/repo）")
        candidates: list[str] = []
        if raw.startswith(("http://", "https://")):
            candidates.append(raw)
        elif re.fullmatch(r"[\w.-]+/[\w.-]+", raw):
            base = f"https://raw.githubusercontent.com/{raw}"
            candidates.extend([f"{base}/main/SKILL.md", f"{base}/master/SKILL.md"])
        else:
            raise ValueError("格式不正确：请输入 http(s) URL 或 owner/repo")

        text: str | None = None
        used = ""
        errors: list[str] = []
        with httpx.Client(timeout=20, follow_redirects=True, trust_env=False) as client:
            for url in candidates:
                try:
                    r = client.get(url)
                    if r.status_code == 200 and r.text.strip():
                        text = r.text
                        used = url
                        break
                    errors.append(f"{url} -> HTTP {r.status_code}")
                except Exception as exc:
                    errors.append(f"{url} -> {type(exc).__name__}")
        if text is None:
            raise ValueError("下载 SKILL.md 失败：" + "; ".join(errors[:3]))
        return self.import_text(name=name, content=text, source_note=used)

    def uninstall(self, name: str) -> dict[str, Any]:
        s = self.get(name)
        if not s or s.source != "已导入":
            raise KeyError(name)
        shutil.rmtree(s.path.parent, ignore_errors=True)
        self._sync_to_hermes(name, enabled=False)
        states = self._states()
        states.pop(name, None)
        self.store.set_setting(GROUP, "states", states)
        self.invalidate()
        return {"name": name, "removed": True}

    def prompt_context(self, limit: int = 16) -> str:
        enabled_rows = self.list(only_enabled=True)[:limit]
        if not enabled_rows:
            return ""
        lines = ["【已启用 Skill 能力清单】"]
        for row in enabled_rows:
            desc = row.get("description") or "标准工作流技能"
            path_hint = f"（文档路径：{row['readable_path']}，可使用 read_text_file 查看完整步骤）" if row.get("readable_path") else ""
            lines.append(f"- {row['display_name']}: {desc}{path_hint}")
        return "\n".join(lines)

    def health(self) -> dict[str, Any]:
        rows = self.list()
        return {"name": "skills", "ok": True, "total": len(rows), "enabled": sum(1 for r in rows if r["enabled"])}
