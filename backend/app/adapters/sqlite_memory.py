"""四层统一记忆中枢（完全不绑定单一执行引擎：Hermes / Octop / Direct / Argi IM 共享同一套记忆资产）。

四层作用域：
- personal / preference：个人长期偏好与事实（按 owner_id 严格隔离）
- project：当前项目专属记忆（按 project_id 隔离，同项目成员共享）
- team / workspace：企业/团队共享业务约束与知识（同租户共享）
- bot：数字员工岗位长期记忆（按 bot_id 隔离，跨工作台/IM/外部渠道统一复用）

核心能力：
1. 精准相关性 Top-K 召回（中英双语切词 + 层级权重 + 命中计数与来源溯源）
2. 异步自动记忆提炼（显式触发词 + 实质对话/文件自动抽取 + Jaccard 去重合并 + 候选/生效分层）
"""
from __future__ import annotations

import json
import logging
import re
import threading
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core.errors import err
from app.store.sqlite_store import SqliteStore, utcnow

log = logging.getLogger("argiai.memory_hub")

SCOPE_LABELS = {
    "personal": "个人记忆",
    "preference": "输出偏好",
    "project": "项目记忆",
    "team": "团队记忆",
    "workspace": "团队事实",
    "bot": "数字员工记忆",
}

ALL_SCOPES = ["personal", "project", "team", "bot", "workspace", "preference"]
ALL_CATEGORIES = {"preference", "fact", "decision", "constraint", "knowledge"}

_EXPLICIT_REMEMBER_RE = re.compile(
    r"(记住|记一下|记下来|以后都|以后统一|默认用|默认按|我喜欢|我习惯|不要再|别再|请固定|偏好|remember\s+that|always\s+use)",
    re.IGNORECASE,
)
_TRIVIAL_PROMPTS = {
    "你好", "您好", "hi", "hello", "谢谢", "感谢", "好的", "收到", "ok", "okay", "继续", "再见", "测试", "test", "1", "?", "？",
}


def _tokenize_bilingual(text: str) -> set[str]:
    """轻量中英双语特征词抽取（英文词 + 中文 2-gram），零外部依赖、毫秒级。"""
    clean = (text or "").lower().strip()
    if not clean:
        return set()
    tokens: set[str] = set()
    for w in re.findall(r"[a-z0-9_.\-]{2,}", clean):
        tokens.add(w)
    for seg in re.findall(r"[\u4e00-\u9fff]+", clean):
        if len(seg) <= 2:
            tokens.add(seg)
        else:
            for i in range(len(seg) - 1):
                tokens.add(seg[i : i + 2])
    return tokens


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    if inter == 0:
        return 0.0
    return inter / max(1, len(a | b))


class MemoryAdapter:
    name = "unified-memory-hub"

    def __init__(self, store: SqliteStore, scopes: list[str] | None = None, recovery_days: int = 7):
        self.store = store
        self.scopes = list(dict.fromkeys((scopes or []) + ALL_SCOPES))
        self.recovery_days = max(1, int(recovery_days))

    def list(
        self,
        *,
        scope: str | None = None,
        state: str | None = None,
        q: str = "",
        tenant_id: str | None = None,
        owner_id: str | None = None,
        project_id: str | None = None,
        bot_id: str | None = None,
        category: str | None = None,
        viewer_owner_id: str | None = None,
    ) -> list[dict[str, Any]]:
        rows = self.store.list_memories(
            scope=scope,
            state=state,
            q=q,
            tenant_id=tenant_id,
            owner_id=owner_id,
            project_id=project_id,
            bot_id=bot_id,
            category=category,
        )
        if viewer_owner_id:
            # 严格个人隐私隔离：同租户成员不可见其他人的 personal / preference 记忆
            rows = [
                r
                for r in rows
                if r.get("scope") not in ("personal", "preference")
                or not r.get("owner_id")
                or r.get("owner_id") == viewer_owner_id
            ]
        return rows

    def create(
        self,
        *,
        content: str,
        scope: str = "personal",
        candidate: bool = False,
        source_ref: str = "manual",
        tenant_id: str = "default",
        owner_id: str = "owner",
        project_id: str = "",
        bot_id: str = "",
        category: str = "fact",
        confidence: float = 1.0,
        deduplicate: bool = False,
    ) -> dict[str, Any]:
        clean = content.strip()
        if not clean:
            raise err("CONFIG_INVALID", "记忆内容不能为空")
        if scope not in self.scopes:
            raise err("CONFIG_INVALID", f"不支持的记忆范围：{scope}", detail={"scopes": self.scopes})
        cat = category if category in ALL_CATEGORIES else ("preference" if scope == "preference" else "fact")
        state = "cand" if candidate else "adopted"

        if deduplicate:
            new_toks = _tokenize_bilingual(clean)
            existing = self.store.list_memories(
                scope=scope,
                tenant_id=tenant_id,
                owner_id=owner_id if scope in ("personal", "preference") else None,
                project_id=project_id or None,
                bot_id=bot_id or None,
                limit=100,
            )
            for ex in existing:
                if ex.get("state") == "revoked":
                    continue
                if ex.get("content", "").strip() == clean or _jaccard(new_toks, _tokenize_bilingual(ex.get("content", ""))) >= 0.62:
                    patch: dict[str, Any] = {"content": clean, "source_ref": source_ref or ex.get("source_ref", "auto"), "confidence": max(float(ex.get("confidence") or 0.7), float(confidence))}
                    if state == "adopted" and ex.get("state") == "cand":
                        patch["state"] = "adopted"
                        patch["effective_at"] = utcnow()
                    return self.store.update_memory(ex["id"], patch) or ex

        return self.store.create_memory(
            scope=scope,
            content=clean,
            state=state,
            source_ref=source_ref,
            tenant_id=tenant_id,
            owner_id=owner_id,
            project_id=project_id,
            bot_id=bot_id,
            category=cat,
            confidence=confidence,
        )

    def update(
        self,
        mid: str,
        *,
        content: str | None = None,
        scope: str | None = None,
        project_id: str | None = None,
        bot_id: str | None = None,
        category: str | None = None,
        tenant_id: str | None = None,
    ) -> dict[str, Any]:
        existing = self.store.get_memory(mid, tenant_id=tenant_id)
        if not existing:
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        patch: dict[str, Any] = {}
        if content is not None:
            clean = content.strip()
            if not clean:
                raise err("CONFIG_INVALID", "记忆内容不能为空")
            patch["content"] = clean
        if scope is not None:
            if scope not in self.scopes:
                raise err("CONFIG_INVALID", f"不支持的记忆范围：{scope}", detail={"scopes": self.scopes})
            patch["scope"] = scope
        if project_id is not None:
            patch["project_id"] = project_id.strip()
        if bot_id is not None:
            patch["bot_id"] = bot_id.strip()
        if category is not None and category in ALL_CATEGORIES:
            patch["category"] = category
        return self.store.update_memory(mid, patch) or existing

    def adopt(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any]:
        m = self.store.get_memory(mid, tenant_id=tenant_id)
        if not m:
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        if m["state"] == "revoked" and not self._recoverable(m):
            raise err("MEMORY_STATE_INVALID", "该记忆已超过恢复期限")
        return self.store.update_memory(mid, {"state": "adopted", "effective_at": utcnow(), "expires_at": None}) or m

    def revoke(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any]:
        m = self.store.get_memory(mid, tenant_id=tenant_id)
        if not m:
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        if m["state"] != "adopted":
            raise err("MEMORY_STATE_INVALID", "仅已采用的记忆可撤销")
        exp = (datetime.now(UTC) + timedelta(days=self.recovery_days)).replace(microsecond=0).isoformat().replace("+00:00", "Z")
        return self.store.update_memory(mid, {"state": "revoked", "expires_at": exp}) or m

    def restore(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any]:
        m = self.store.get_memory(mid, tenant_id=tenant_id)
        if not m:
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        if m["state"] != "revoked" or not self._recoverable(m):
            raise err("MEMORY_STATE_INVALID", "该记忆不可恢复")
        return self.store.update_memory(mid, {"state": "adopted", "effective_at": utcnow(), "expires_at": None}) or m

    def delete(self, mid: str, *, tenant_id: str | None = None) -> dict[str, Any]:
        if not self.store.delete_memory(mid, tenant_id=tenant_id):
            raise err("MEMORY_NOT_FOUND", detail={"id": mid})
        return {"id": mid, "deleted": True}

    def is_auto_extract_enabled(self, *, tenant_id: str, owner_id: str) -> bool:
        user_cfg = self.store.get_settings(f"memory_pref:{tenant_id}:{owner_id}") or {}
        if "auto_extract" in user_cfg:
            return bool(user_cfg["auto_extract"])
        tenant_cfg = self.store.get_settings(f"memory_pref:{tenant_id}") or {}
        if "auto_extract" in tenant_cfg:
            return bool(tenant_cfg["auto_extract"])
        return True

    def retrieve_for_prompt(
        self,
        query: str = "",
        *,
        tenant_id: str | None = None,
        owner_id: str = "",
        project_id: str = "",
        bot_id: str = "",
        limit: int = 8,
    ) -> tuple[str, list[dict[str, Any]]]:
        """四层隔离 + 相关性精准 Top-K 召回（跨 Hermes / Octop / Direct / IM 统一复用）。"""
        all_adopted = self.store.list_memories(state="adopted", tenant_id=tenant_id, limit=250)
        if not all_adopted:
            return "", []

        eligible: list[dict[str, Any]] = []
        for m in all_adopted:
            sc = str(m.get("scope") or "personal")
            if sc in ("personal", "preference"):
                if owner_id and m.get("owner_id") and m["owner_id"] != owner_id:
                    continue
                eligible.append(m)
            elif sc == "project":
                if project_id and m.get("project_id") == project_id:
                    eligible.append(m)
            elif sc == "bot":
                if bot_id and m.get("bot_id") == bot_id:
                    eligible.append(m)
            elif sc in ("team", "workspace"):
                eligible.append(m)

        if not eligible:
            return "", []

        q_toks = _tokenize_bilingual(query)
        scope_boost = {"project": 1.6, "bot": 1.5, "preference": 1.35, "personal": 1.2, "team": 1.0, "workspace": 1.0}

        scored: list[tuple[float, int, dict[str, Any]]] = []
        for idx, m in enumerate(eligible):
            sc = str(m.get("scope") or "personal")
            cat = str(m.get("category") or "fact")
            conf = float(m.get("confidence") if m.get("confidence") is not None else 1.0)
            recency_bonus = max(0.0, 0.35 - idx * 0.004)
            m_toks = _tokenize_bilingual(m.get("content") or "")
            overlap = len(q_toks & m_toks) if q_toks else 0
            rel_score = (overlap / max(1, min(len(q_toks), 12))) * 4.0 if q_toks and overlap > 0 else 0.0
            pref_always = 0.9 if (sc == "preference" or cat in ("preference", "constraint")) else 0.0
            proj_always = 0.8 if (sc == "project" and project_id) else 0.0
            total_score = rel_score + pref_always + proj_always + scope_boost.get(sc, 1.0) * 0.4 + conf * 0.3 + recency_bonus
            scored.append((total_score, overlap, m))

        scored.sort(key=lambda x: (-x[0], -x[1]))

        picked: list[dict[str, Any]] = []
        if not query.strip() or len(eligible) <= limit:
            picked = [x[2] for x in scored[:limit]]
        else:
            # 优先纳入高相关命中 + 当前项目记忆 + 强偏好，绝不把毫不相关的旧条目硬塞进上下文
            for score, overlap, m in scored:
                sc = str(m.get("scope") or "personal")
                cat = str(m.get("category") or "fact")
                if overlap > 0 or sc in ("preference", "project", "bot") or cat in ("preference", "constraint") or len(picked) < 3:
                    picked.append(m)
                if len(picked) >= limit:
                    break

        if not picked:
            return "", []

        try:
            self.store.touch_memory_hits([m["id"] for m in picked])
        except Exception:
            pass

        lines = [
            "【ArgiAI 统一记忆中枢（跨引擎共享 · 仅在用户本轮未作相反明确要求时作为参考；不得擅自向用户指定精确内容的文件中强行附加额外段落）】"
        ]
        recalled_meta: list[dict[str, Any]] = []
        for it in picked:
            sc = str(it.get("scope") or "personal")
            label = SCOPE_LABELS.get(sc, sc)
            lines.append(f"- [{label}] {it['content']}")
            recalled_meta.append({
                "id": it["id"],
                "scope": sc,
                "scope_label": label,
                "category": it.get("category") or "fact",
                "content": it["content"][:160],
                "source_ref": it.get("source_ref") or "manual",
            })
        return "\n".join(lines), recalled_meta

    def prompt_context(
        self,
        limit: int = 20,
        *,
        tenant_id: str | None = None,
        owner_id: str = "",
        query: str = "",
        project_id: str = "",
        bot_id: str = "",
    ) -> str:
        block, _ = self.retrieve_for_prompt(
            query,
            tenant_id=tenant_id,
            owner_id=owner_id,
            project_id=project_id,
            bot_id=bot_id,
            limit=limit,
        )
        return block

    def distill_from_text(
        self,
        ctn,
        *,
        tenant_id: str,
        owner_id: str,
        prompt: str,
        reply: str = "",
        source_ref: str = "auto",
        project_id: str = "",
        bot_id: str = "",
        file_refs: list[str] | None = None,
        force: bool = False,
    ) -> list[dict[str, Any]]:
        """从对话轮次或上传文档中提炼 0-2 条高价值长期记忆（含启发式过滤 + LLM 抽取 + 自动去重）。"""
        p_clean = (prompt or "").strip()
        if not p_clean:
            return []
        explicit = bool(_EXPLICIT_REMEMBER_RE.search(p_clean))
        if not force and not explicit:
            if p_clean.lower() in _TRIVIAL_PROMPTS or (len(p_clean) < 18 and not file_refs):
                return []

        extracted: list[dict[str, Any]] = []
        # 优先调用当前可用模型做结构化提炼；若无可用模型且命中显式「记住」指令则走确定性规则兜底
        try:
            mc = ctn.make_model_client(tenant_id=tenant_id)
            if mc and mc.base_url and mc.api_key:
                file_hint = f"\n附带文件：{', '.join((file_refs or [])[:4])}" if file_refs else ""
                proj_hint = f"\n当前归属项目 ID：{project_id}" if project_id else ""
                sys_msg = (
                    "你是 ArgiAI 长期记忆提炼器。请判断下面一轮对话是否包含值得跨会话长期记住的高价值信息"
                    "（如：用户稳定输出偏好、个人/公司身份与业务事实、重要项目决策、长期约束规则）。\n"
                    "严禁记录一次性寒暄、临时调试代码或无关细节。如果没有高价值长期信息，请返回空数组 []。\n"
                    "最多返回 2 条，严格输出 JSON 数组，每项格式："
                    '{"scope":"personal|project|team|preference","category":"preference|fact|decision|constraint","content":"一句简洁明确的中文事实(12-90字)","confidence":0.65-1.0}'
                )
                user_msg = f"用户输入：{p_clean[:1200]}{file_hint}{proj_hint}\n助手回复摘要：{(reply or '')[:800]}"
                resp = mc.chat(
                    messages=[{"role": "system", "content": sys_msg}, {"role": "user", "content": user_msg}],
                    max_tokens=320,
                    temperature=0.1,
                )
                raw = (resp.get("content") or "").strip()
                m_arr = re.search(r"\[[\s\S]*\]", raw)
                if m_arr:
                    parsed = json.loads(m_arr.group(0))
                    if isinstance(parsed, list):
                        for item in parsed[:2]:
                            if isinstance(item, dict) and str(item.get("content") or "").strip():
                                extracted.append(item)
        except Exception as exc:
            log.debug("memory llm distill skipped: %s", exc)

        # 确定性兜底：用户显式说「记住：xxx / 以后都用 xxx」且模型未抽取时，直接可靠沉淀
        if not extracted and explicit and len(p_clean) >= 6:
            cleaned = re.sub(r"^(请)?(帮我)?(记住|记一下|记下来)[：:，,\s]*", "", p_clean).strip()
            if 5 <= len(cleaned) <= 180:
                extracted.append({
                    "scope": "project" if project_id else "preference",
                    "category": "preference",
                    "content": cleaned,
                    "confidence": 0.92,
                })

        saved: list[dict[str, Any]] = []
        for item in extracted[:2]:
            content = str(item.get("content") or "").strip()
            if len(content) < 5 or len(content) > 260:
                continue
            sc = str(item.get("scope") or ("project" if project_id else "personal")).strip().lower()
            if sc not in self.scopes:
                sc = "project" if project_id else "personal"
            if sc == "project" and not project_id:
                sc = "personal"
            if sc == "bot" and not bot_id:
                sc = "personal"
            cat = str(item.get("category") or "fact").strip().lower()
            if cat not in ALL_CATEGORIES:
                cat = "fact"
            conf = max(0.5, min(1.0, float(item.get("confidence") or 0.8)))
            # 显式要求记住或高置信度直接生效；中等置信度落入「待确认候选」，防止脏记忆污染
            is_candidate = not (explicit or conf >= 0.85)
            try:
                rec = self.create(
                    content=content,
                    scope=sc,
                    candidate=is_candidate,
                    source_ref=source_ref,
                    tenant_id=tenant_id,
                    owner_id=owner_id,
                    project_id=project_id if sc == "project" else "",
                    bot_id=bot_id if sc == "bot" else "",
                    category=cat,
                    confidence=conf,
                    deduplicate=True,
                )
                saved.append(rec)
            except Exception:
                continue
        return saved

    def distill_from_turn_async(
        self,
        ctn,
        *,
        tenant_id: str,
        owner_id: str,
        prompt: str,
        reply: str = "",
        session_id: str = "",
        project_id: str = "",
        bot_id: str = "",
        file_refs: list[str] | None = None,
    ) -> None:
        if not self.is_auto_extract_enabled(tenant_id=tenant_id, owner_id=owner_id):
            return
        p_clean = (prompt or "").strip()
        if not p_clean:
            return
        if not _EXPLICIT_REMEMBER_RE.search(p_clean) and (p_clean.lower() in _TRIVIAL_PROMPTS or (len(p_clean) < 18 and not file_refs)):
            return
        src = f"session:{session_id}" if session_id else ("file:" + file_refs[0] if file_refs else "auto")

        def _bg():
            try:
                self.distill_from_text(
                    ctn,
                    tenant_id=tenant_id,
                    owner_id=owner_id,
                    prompt=p_clean,
                    reply=reply,
                    source_ref=src,
                    project_id=project_id,
                    bot_id=bot_id,
                    file_refs=file_refs,
                )
            except Exception:
                log.debug("async memory distill failed", exc_info=True)

        threading.Thread(target=_bg, daemon=True, name="argi-mem-distill").start()

    @staticmethod
    def _recoverable(m: dict[str, Any]) -> bool:
        exp = m.get("expires_at")
        if not exp:
            return m.get("state") == "revoked"
        try:
            return datetime.fromisoformat(exp.replace("Z", "+00:00")) > datetime.now(UTC)
        except Exception:
            return False
