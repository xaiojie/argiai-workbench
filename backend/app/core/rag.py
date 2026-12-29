"""ArgiAI 三层统一知识库检索与召回引擎（RAG）：
- L1 整站公共知识库（全站已发布 282 篇社区文章 + scope='site' 平台公共空间）
- L2 租户团队知识库（本租户共享空间 + 飞书同步文档，租户间隔离）
- L3 用户个人知识库（个人私有笔记 / 上传资料 / 社区收藏转存，严格按 owner_id 隔离）

同时供工作台主对话（Hermes / Direct）、IM 多机器人群聊、任务中心与社区随行助理统一调用。
"""
from __future__ import annotations

import html as html_lib
import re
import threading
import time
from typing import Any

_BOOK_TITLE_RE = re.compile(r"[《「『\"“]([^》」』\"”]{2,60})[》」』\"”]")
_ALNUM_RE = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._+-]{1,30}")
_CJK_RUN_RE = re.compile(r"[\u4e00-\u9fff]{2,}")

# 过滤日常寒暄/指令性高频词，避免干扰知识库精准打分
_STOP_WORDS = {
    "我刚", "刚看", "看了", "请帮", "帮我", "一下", "提炼", "最值", "值得", "行动",
    "要点", "给出", "我的", "下一", "一步", "建议", "什么", "如何", "怎么", "怎样",
    "可以", "需要", "想要", "知道", "告诉", "解释", "总结", "分析", "对比", "介绍",
    "阿吉", "社区", "工作", "作台", "文章", "内容", "资料", "文档", "问题", "关于",
    "这个", "那个", "这些", "那些", "以及", "并且", "或者", "但是", "如果", "因为",
    "所以", "已经", "正在", "进行", "通过", "使用", "实现", "提供", "支持", "包括",
    "针对", "结合", "根据", "参考", "帮我", "能否", "请问", "你好", "您好", "谢谢",
    "列出", "清单", "规划", "计划", "方案", "示例", "步骤", "落地", "实操", "详细",
    "简单", "一句", "句话", "以内", "回复", "回答",
}

_MODULE_LABELS = {
    "community": "阿吉社区",
    "learning": "AI 学习",
    "capabilities": "AI 能力",
    "hardware": "AI 硬件",
    "creation": "阿吉创作",
}

_SCOPE_LABELS = {
    "personal": "个人知识库",
    "tenant": "团队知识库",
    "site": "整站知识库",
}


def html_to_readable_text(raw: str, max_len: int = 2400) -> str:
    """将富文本 HTML 转为结构清晰的纯文本（保留标题层级、表格与代码块），便于大模型高效理解。"""
    s = (raw or "").strip()
    if not s:
        return ""
    if "<" not in s:
        return s[:max_len]
    # 保留结构语义
    s = re.sub(r"<\s*br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<\s*/\s*(p|div|blockquote|pre|tr|h[1-6]|li)\s*>", "\n", s, flags=re.I)
    s = re.sub(r"<\s*h([1-6])[^>]*>", "\n## ", s, flags=re.I)
    s = re.sub(r"<\s*li[^>]*>", "- ", s, flags=re.I)
    s = re.sub(r"<\s*/\s*(th|td)\s*>", " | ", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = html_lib.unescape(s)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in s.splitlines()]
    cleaned = "\n".join(ln for ln in lines if ln)
    return cleaned[:max_len]


def _extract_query_signals(query: str) -> tuple[list[str], list[str], list[str]]:
    """提取：(1) 精确书名号/引号实体 (2) 英文/数字术语 (3) 中文关键词与二元词片段。"""
    q = (query or "").strip()
    exact_titles = [m.strip() for m in _BOOK_TITLE_RE.findall(q) if len(m.strip()) >= 2]
    alnum = [t.lower() for t in _ALNUM_RE.findall(q) if len(t) >= 2]

    # 对去除了高频停用词后的中文连续串提取 2~4 字片段
    cjk_phrases: list[str] = []
    seen: set[str] = set()
    for title in exact_titles:
        t = title.strip()
        if t and t not in seen:
            seen.add(t)
            cjk_phrases.append(t)

    for run in _CJK_RUN_RE.findall(q):
        if len(run) <= 8 and run not in _STOP_WORDS and run not in seen:
            seen.add(run)
            cjk_phrases.append(run)
        # 提取 2-gram 与 3-gram 方便精准匹配中文实体词（如 具身智能、探索圈、人形机器人、短剧）
        for n in (4, 3, 2):
            if len(run) < n:
                continue
            for i in range(len(run) - n + 1):
                gram = run[i : i + n]
                if gram in _STOP_WORDS or gram in seen:
                    continue
                # 跳过明显由两个停用字拼接的 2-gram
                if n == 2 and any(sw == gram for sw in _STOP_WORDS):
                    continue
                seen.add(gram)
                cjk_phrases.append(gram)

    return exact_titles[:6], list(dict.fromkeys(alnum))[:12], cjk_phrases[:28]


def _score_candidate(
    *,
    title: str,
    summary: str,
    body_text: str,
    tags: list[str],
    route: str,
    exact_titles: list[str],
    alnum_tokens: list[str],
    cjk_terms: list[str],
    ref_route: str = "",
    raw_query: str = "",
) -> float:
    score = 0.0
    t_low = (title or "").lower()
    s_low = (summary or "").lower()
    b_low = (body_text or "").lower()
    tags_low = " ".join(str(x).lower() for x in (tags or []))
    q_clean = (raw_query or "").strip().lower()

    # 1. 显式页面路由精确命中（如从社区文章点击「在工作台追问」传入 ref_route）
    if ref_route and route and route.strip() == ref_route.strip():
        score += 180.0

    # 2. 书名号/引号精确标题命中（如 《具身智能探索圈》）
    for et in exact_titles:
        el = et.lower()
        if el == t_low:
            score += 140.0
        elif el in t_low or (len(t_low) >= 3 and t_low in el):
            score += 95.0
        elif el in s_low or el in tags_low:
            score += 45.0
        elif el in b_low:
            score += 22.0

    # 3. 整句直接包含完整标题（处理未加书名号直接问“具身智能探索圈是什么”或“Unitree G1 怎么样”）
    if len(t_low) >= 3 and t_low in q_clean:
        score += 90.0

    # 4. 英文/型号/技术词命中（ROS 2, DeepSeek, Unitree, G1, Odoo, MCP 等）
    for tok in alnum_tokens:
        if tok in t_low:
            score += 24.0
        elif tok in tags_low:
            score += 14.0
        elif tok in s_low:
            score += 9.0
        elif tok in b_low:
            score += 4.0

    # 5. 中文实体词 / n-gram 命中
    cjk_title_hits = 0
    cjk_body_hits = 0
    for term in cjk_terms:
        tl = term.lower()
        weight = 1.6 if len(term) >= 4 else (1.2 if len(term) == 3 else 0.7)
        if tl in t_low:
            score += 12.0 * weight
            cjk_title_hits += 1
        elif tl in tags_low:
            score += 7.0 * weight
        elif tl in s_low:
            score += 4.5 * weight
        elif tl in b_low:
            score += 1.6 * weight
            cjk_body_hits += 1

    # 多词同时命中标题给予加权奖励
    if cjk_title_hits >= 2:
        score += 12.0
    if cjk_body_hits >= 4:
        score += 4.0

    return round(score, 2)


_MODULE_INTENT_KEYWORDS: dict[str, tuple[str, ...]] = {
    "learning": ("课程", "学习", "训练营", "共学", "教程", "入门", "实战课", "学什么", "course", "learning", "bootcamp"),
    "hardware": ("硬件", "机器人", "宇树", "unitree", "g1", "设备", "算力盒", "眼镜", "开发板", "边缘计算", "hardware", "robot"),
    "capabilities": ("能力", "工具", "模型", "工作流", "解决方案", "方案", "数据集", "评测", "mcp", "workflow", "solution"),
    "creation": ("创作", "短剧", "作品", "作者", "ip", "剧本", "素材", "视频", "creation", "drama"),
    "community": ("圈子", "活动", "社区", "共创", "空间", "opc", "圈友", "circle", "event"),
}


class KnowledgeRetriever:
    """三层知识库统一检索引擎（整站公共 + 租户团队 + 用户个人），内置社区全站索引内存缓存以消除慢查询。"""

    def __init__(self, store: Any):
        self.store = store
        self._cms_cache_lock = threading.Lock()
        self._cms_cache_at: float = 0.0
        self._cms_cache_items: list[dict[str, Any]] = []
        self._cms_cache_ttl: float = 30.0

    def invalidate_cache(self) -> None:
        with self._cms_cache_lock:
            self._cms_cache_at = 0.0
            self._cms_cache_items = []

    def _get_cached_cms_index(self) -> list[dict[str, Any]]:
        now = time.monotonic()
        with self._cms_cache_lock:
            if self._cms_cache_items and (now - self._cms_cache_at) < self._cms_cache_ttl:
                return self._cms_cache_items
        raw = self.store.list_community_contents(status="published", limit=500, include_body=True)
        indexed: list[dict[str, Any]] = []
        for c in raw:
            route = (c.get("source_route") or "").strip() or f"/article/{c['id']}"
            body_text = html_to_readable_text(c.get("body") or "", max_len=2400)
            indexed.append(
                {
                    "id": c["id"],
                    "title": c.get("title") or "",
                    "summary": c.get("summary") or "",
                    "body_text": body_text,
                    "tags": c.get("tags") or [],
                    "module": c.get("module") or "community",
                    "section_route": c.get("section_route") or "",
                    "kind": c.get("kind") or "",
                    "route": route,
                }
            )
        with self._cms_cache_lock:
            self._cms_cache_items = indexed
            self._cms_cache_at = time.monotonic()
        return indexed

    def retrieve(
        self,
        query: str,
        *,
        tenant_id: str,
        username: str,
        scope: str = "all",          # all | personal | tenant | site | off
        ref_route: str = "",
        priority_space_id: str = "",
        top_k: int = 4,
        min_score: float = 12.0,
    ) -> list[dict[str, Any]]:
        sc = (scope or "all").strip().lower()
        if sc == "off":
            return []
        q = (query or "").strip()
        if not q and not ref_route:
            return []

        exact_titles, alnum_tokens, cjk_terms = _extract_query_signals(q)
        candidates: list[dict[str, Any]] = []

        # 1) 检索 kb_documents（按严格三层权限：personal 仅本人 + tenant 本租户 + site 整站）
        want_kb_scopes = []
        if sc in ("all", "personal"):
            want_kb_scopes.append("personal")
        if sc in ("all", "tenant"):
            want_kb_scopes.append("tenant")
        if sc in ("all", "site"):
            want_kb_scopes.append("site")

        if want_kb_scopes:
            docs = self.store.list_kb_documents(
                tenant_id=tenant_id,
                scope=sc if sc in ("personal", "tenant", "site") else "",
                owner_id=username,
                limit=300,
            )
            for d in docs:
                d_scope = d.get("scope") or "tenant"
                if d_scope not in want_kb_scopes:
                    continue
                body_text = html_to_readable_text(d.get("content") or "", max_len=2400)
                score = _score_candidate(
                    title=d.get("title") or "",
                    summary=d.get("summary") or "",
                    body_text=body_text,
                    tags=d.get("tags") or [],
                    route=d.get("external_url") or "",
                    exact_titles=exact_titles,
                    alnum_tokens=alnum_tokens,
                    cjk_terms=cjk_terms,
                    ref_route=ref_route,
                    raw_query=q,
                )
                # 个人私有知识库微幅加权；项目绑定专属空间大幅优先加权
                if score > 0 and d_scope == "personal":
                    score += 5.0
                in_priority_space = bool(priority_space_id and (d.get("space_id") or "") == priority_space_id)
                if in_priority_space:
                    score += 28.0 if score > 0 else 10.0
                effective_min = 6.0 if in_priority_space else min_score
                if score >= effective_min:
                    candidates.append(
                        {
                            "id": d["id"],
                            "source_kind": "kb_document",
                            "scope": d_scope,
                            "scope_label": _SCOPE_LABELS.get(d_scope, "知识库"),
                            "space_id": d.get("space_id") or "",
                            "title": d.get("title") or "未命名文档",
                            "module": "",
                            "route": d.get("external_url") or "",
                            "summary": d.get("summary") or body_text[:180],
                            "content": body_text,
                            "tags": d.get("tags") or [],
                            "score": score,
                        }
                    )

        # 2) 检索整站已发布社区文章（走 30s 预清洗内存索引，毫秒级响应；并按课程/硬件等板块意图加权）
        if sc in ("all", "site"):
            q_low = q.lower()
            matched_modules = {
                mod for mod, kws in _MODULE_INTENT_KEYWORDS.items() if any(kw in q_low for kw in kws)
            }
            cms_items = self._get_cached_cms_index()
            for c in cms_items:
                route = c["route"]
                body_text = c["body_text"]
                score = _score_candidate(
                    title=c["title"],
                    summary=c["summary"],
                    body_text=body_text,
                    tags=c["tags"],
                    route=route,
                    exact_titles=exact_titles,
                    alnum_tokens=alnum_tokens,
                    cjk_terms=cjk_terms,
                    ref_route=ref_route,
                    raw_query=q,
                )
                mod = c["module"]
                if mod in matched_modules:
                    score += 10.0
                    if c.get("section_route") in ("/learning/courses", "/hardware") or c.get("kind") in ("课程", "硬件产品", "AI 硬件"):
                        score += 6.0
                if score >= min_score:
                    candidates.append(
                        {
                            "id": c["id"],
                            "source_kind": "site_article",
                            "scope": "site",
                            "scope_label": f"整站知识库 · {_MODULE_LABELS.get(mod, '阿吉社区')}",
                            "space_id": "KB-site-articles",
                            "title": c["title"],
                            "module": mod,
                            "route": route,
                            "summary": c["summary"] or body_text[:180],
                            "content": body_text,
                            "tags": c["tags"],
                            "score": round(score, 2),
                        }
                    )

        # 去重（同名标题保留分最高者）并按相关度排序
        candidates.sort(key=lambda x: (-x["score"], x["scope"] != "personal", x["title"]))
        results: list[dict[str, Any]] = []
        seen_titles: set[str] = set()
        for cand in candidates:
            tk = (cand["scope"], cand["title"].strip().lower())
            if tk in seen_titles:
                continue
            seen_titles.add(tk)
            results.append(cand)
            if len(results) >= max(1, min(8, top_k)):
                break
        return results

    def build_prompt_context(
        self,
        query: str,
        *,
        tenant_id: str,
        username: str,
        scope: str = "all",
        ref_route: str = "",
        priority_space_id: str = "",
        top_k: int = 4,
        max_total_chars: int = 6500,
    ) -> tuple[str, list[dict[str, Any]]]:
        hits = self.retrieve(
            query,
            tenant_id=tenant_id,
            username=username,
            scope=scope,
            ref_route=ref_route,
            priority_space_id=priority_space_id,
            top_k=top_k,
        )
        if not hits:
            return "", []

        blocks = [
            "【ArgiAI 三层知识库实时召回参考】",
            "以下是系统已从「整站公共知识库（含阿吉社区全站文章）」「租户团队知识库」与「用户个人知识库」中自动检索命中的权威原文。请直接基于这些真实内容精准作答，无需去猜测或搜外部网页；回答末尾请简明列出所参考的知识条目名称。",
        ]
        used_chars = 0
        sources_meta: list[dict[str, Any]] = []
        for idx, h in enumerate(hits, 1):
            remaining = max(500, max_total_chars - used_chars)
            excerpt = h["content"][: min(2000, remaining)]
            used_chars += len(excerpt)
            route_hint = f" | 站内路径：{h['route']}" if h.get("route") else ""
            blocks.append(
                f"\n--- 参考 {idx}：[{h['scope_label']}] 《{h['title']}》{route_hint} ---\n"
                f"摘要：{h['summary']}\n"
                f"正文内容：\n{excerpt}"
            )
            sources_meta.append(
                {
                    "id": h["id"],
                    "title": h["title"],
                    "scope": h["scope"],
                    "scope_label": h["scope_label"],
                    "source_kind": h["source_kind"],
                    "route": h.get("route") or "",
                    "score": h["score"],
                }
            )
            if used_chars >= max_total_chars:
                break

        return "\n".join(blocks), sources_meta
