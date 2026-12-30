"""工作区沙箱本地文件系统：严格限制在 workspace 根目录内，防止路径穿越。"""
from __future__ import annotations

import mimetypes
import os
import shutil
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from app.core.errors import err


class LocalFiles:
    name = "local-fs"

    def __init__(
        self,
        root: str | Path,
        max_read_bytes: int = 524288,
        max_upload_bytes: int = 26214400,
        hidden_top_dirs: set[str] | None = None,
        blocked_top_dirs: set[str] | None = None,
    ):
        self.root = Path(root).expanduser().resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.max_read_bytes = max_read_bytes
        self.max_upload_bytes = max_upload_bytes
        self.hidden_top_dirs = {d.strip().lower() for d in (hidden_top_dirs or set()) if d.strip()}
        self.blocked_top_dirs = {d.strip().lower() for d in (blocked_top_dirs or set()) if d.strip()}

    def _is_hidden_rel(self, rel_parts: tuple[str, ...]) -> bool:
        if not rel_parts:
            return False
        if any(part.startswith(".") for part in rel_parts):
            return True
        return rel_parts[0].lower() in self.hidden_top_dirs

    def resolve(self, rel: str = "", *, allow_blocked: bool = False) -> Path:
        cleaned = (rel or "").lstrip("/")
        p = (self.root / cleaned).resolve()
        if p != self.root and self.root not in p.parents:
            raise err("FILE_OUT_OF_ROOT", detail={"path": rel})
        if not allow_blocked and p != self.root and self.blocked_top_dirs:
            top = p.relative_to(self.root).parts[0].lower()
            if top in self.blocked_top_dirs:
                raise err("FILE_OUT_OF_ROOT", "禁止访问系统内部隔离目录", detail={"path": rel})
        return p

    def _meta(self, p: Path) -> dict[str, Any]:
        st = p.stat()
        rel = "" if p == self.root else p.relative_to(self.root).as_posix()
        mime, _ = mimetypes.guess_type(p.name)
        return {
            "path": rel,
            "name": p.name or self.root.name,
            "is_dir": p.is_dir(),
            "size": 0 if p.is_dir() else st.st_size,
            "mtime": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds"),
            "mime": "inode/directory" if p.is_dir() else (mime or "application/octet-stream"),
        }

    def exists(self, path: str) -> bool:
        try:
            return self.resolve(path).exists()
        except Exception:
            return False

    def list(self, path: str = "") -> list[dict[str, Any]]:
        p = self.resolve(path)
        if not p.exists():
            raise err("FILE_NOT_FOUND", detail={"path": path})
        if not p.is_dir():
            return [self._meta(p)]
        entries = sorted(p.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower()))
        out: list[dict[str, Any]] = []
        for x in entries:
            if x.name.startswith("."):
                continue
            if self._is_hidden_rel(x.relative_to(self.root).parts):
                continue
            out.append(self._meta(x))
        return out

    def tree(self, q: str = "", limit: int = 300) -> list[dict[str, Any]]:
        """递归列出工作区内所有非隐藏、非系统内部文件（供对话 @文件 补全与 IM 发送文件使用）。"""
        needle = q.strip().lower()
        out: list[dict[str, Any]] = []
        for p in sorted(self.root.rglob("*"), key=lambda x: x.as_posix().lower()):
            if len(out) >= limit:
                break
            if p.is_dir():
                continue
            rel_parts = p.relative_to(self.root).parts
            if self._is_hidden_rel(rel_parts):
                continue
            rel = p.relative_to(self.root).as_posix()
            if needle and needle not in rel.lower():
                continue
            out.append(self._meta(p))
        return out

    def read_bytes(self, path: str) -> bytes:
        p = self.resolve(path)
        if not p.exists() or p.is_dir():
            raise err("FILE_NOT_FOUND", detail={"path": path})
        if p.stat().st_size > self.max_read_bytes:
            raise err("FILE_TOO_LARGE", detail={"path": path, "size": p.stat().st_size, "limit": self.max_read_bytes})
        return p.read_bytes()

    def read_text(self, path: str) -> dict[str, Any]:
        data = self.read_bytes(path)
        meta = self._meta(self.resolve(path))
        return {**meta, "content": data.decode("utf-8", errors="replace")}

    def write_bytes(self, path: str, data: bytes) -> dict[str, Any]:
        if len(data) > self.max_upload_bytes:
            raise err("FILE_TOO_LARGE", detail={"path": path, "size": len(data), "limit": self.max_upload_bytes})
        p = self.resolve(path)
        if p == self.root:
            raise err("CONFIG_INVALID", "文件路径不能为空")
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_name(f"{p.name}.tmp.{uuid.uuid4().hex}")
        try:
            tmp.write_bytes(data)
            os.replace(tmp, p)
        finally:
            if tmp.exists():
                tmp.unlink()
        return self._meta(p)

    def mkdir(self, path: str) -> dict[str, Any]:
        p = self.resolve(path)
        if p == self.root:
            raise err("CONFIG_INVALID", "目录路径不能为空")
        p.mkdir(parents=True, exist_ok=True)
        return self._meta(p)

    def delete(self, path: str) -> dict[str, Any]:
        p = self.resolve(path)
        if p == self.root:
            raise err("FILE_OUT_OF_ROOT", "禁止删除工作区根目录")
        if not p.exists():
            raise err("FILE_NOT_FOUND", detail={"path": path})
        rel = p.relative_to(self.root).as_posix()
        if p.is_dir():
            shutil.rmtree(p)
        else:
            p.unlink()
        return {"path": rel, "deleted": True}

    def search(self, q: str, limit: int = 25) -> list[dict[str, Any]]:
        terms = [t.lower() for t in q.split() if t.strip()]
        if not terms:
            return []
        results: list[dict[str, Any]] = []
        for p in self.root.rglob("*"):
            if len(results) >= limit * 4:
                break
            if p.is_dir():
                continue
            rel_parts = p.relative_to(self.root).parts
            if self._is_hidden_rel(rel_parts):
                continue
            name_l = p.name.lower()
            score = sum(3 for t in terms if t in name_l)
            snippet = ""
            try:
                if p.stat().st_size <= self.max_read_bytes:
                    text = p.read_text(encoding="utf-8", errors="ignore")
                    low = text.lower()
                    for t in terms:
                        idx = low.find(t)
                        if idx >= 0:
                            score += 1
                            if not snippet:
                                snippet = text[max(0, idx - 40):idx + 100].replace("\n", " ")
            except Exception:
                continue
            if score > 0:
                results.append({
                    "path": p.relative_to(self.root).as_posix(),
                    "name": p.name,
                    "score": score,
                    "snippet": snippet,
                })
        results.sort(key=lambda x: (-x["score"], x["path"]))
        return results[:limit]

    def health(self) -> dict[str, Any]:
        ok = self.root.exists() and os.access(self.root, os.R_OK | os.W_OK)
        return {"name": self.name, "ok": ok, "detail": str(self.root)}
