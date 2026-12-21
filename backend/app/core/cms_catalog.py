"""阿吉社区 5 大板块 CMS 目录定义、存量文章自动入库与富文本 HTML 安全清洗。"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

CMS_MODULES_CATALOG: list[dict[str, Any]] = [
    {
        "id": "community",
        "label": "阿吉社区",
        "route": "/",
        "sections": [
            {"route": "/", "label": "首页最新动态与公告", "default_kind": "公告"},
            {"route": "/community/daily", "label": "阿吉观察", "default_kind": "AI资讯"},
            {"route": "/community/events", "label": "社区活动", "default_kind": "活动"},
            {"route": "/community/circles", "label": "兴趣圈子", "default_kind": "方向"},
            {"route": "/community/opc", "label": "OPC 空间", "default_kind": "个人 OPC"},
            {"route": "/community/opportunities", "label": "点将台", "default_kind": "项目接单"},
            {"route": "/community/co-creation", "label": "社区共创", "default_kind": "内容创作"},
            {"route": "/community/knowledge", "label": "社区知识库", "default_kind": "AI工具教程"},
            {"route": "/community/assignments", "label": "公开成果", "default_kind": "作业展示"},
        ],
    },
    {
        "id": "learning",
        "label": "AI 学习",
        "route": "/learning",
        "sections": [
            {"route": "/learning/courses", "label": "课程", "default_kind": "课程"},
            {"route": "/learning/instructors", "label": "讲师", "default_kind": "讲师"},
            {"route": "/learning/institutions", "label": "机构", "default_kind": "机构"},
            {"route": "/learning/co-learning", "label": "共学", "default_kind": "共学"},
            {"route": "/learning/bootcamps", "label": "训练营", "default_kind": "训练营"},
            {"route": "/learning/competitions", "label": "比赛", "default_kind": "比赛"},
        ],
    },
    {
        "id": "capabilities",
        "label": "AI 能力",
        "route": "/capabilities",
        "sections": [
            {"route": "/capabilities/models", "label": "模型", "default_kind": "通用对话"},
            {"route": "/capabilities/tools", "label": "工具", "default_kind": "应用软件"},
            {"route": "/capabilities/workflows", "label": "Agent 与工作流", "default_kind": "工作流"},
            {"route": "/capabilities/solutions", "label": "场景方案", "default_kind": "场景方案"},
            {"route": "/capabilities/datasets", "label": "数据集", "default_kind": "多模态"},
            {"route": "/capabilities/islands", "label": "工具岛", "default_kind": "工具岛"},
        ],
    },
    {
        "id": "hardware",
        "label": "AI 硬件",
        "route": "/hardware",
        "sections": [
            {"route": "/hardware/products", "label": "产品与方案", "default_kind": "开发板与套件"},
            {"route": "/hardware/reviews", "label": "测评", "default_kind": "测评"},
            {"route": "/hardware/tutorials", "label": "二开指南", "default_kind": "二开指南"},
            {"route": "/hardware/vendors", "label": "厂商", "default_kind": "厂商"},
        ],
    },
    {
        "id": "creation",
        "label": "阿吉创作",
        "route": "/creation",
        "sections": [
            {"route": "/creation/works", "label": "作品", "default_kind": "漫剧"},
            {"route": "/creation/columns", "label": "专栏", "default_kind": "系列专栏"},
            {"route": "/creation/critics", "label": "影评", "default_kind": "影评人"},
            {"route": "/creation/ips", "label": "IP 世界观", "default_kind": "角色IP"},
            {"route": "/creation/authors", "label": "作者", "default_kind": "作者"},
            {"route": "/creation/tool-reviews", "label": "工具评测", "default_kind": "工具评测"},
        ],
    },
]

VALID_CMS_MODULES = frozenset(m["id"] for m in CMS_MODULES_CATALOG)

_DANGEROUS_BLOCK_RE = re.compile(
    r"<\s*(script|style|iframe|object|embed|applet|form|meta|link|base)\b[^>]*>.*?<\s*/\s*\1\s*>",
    re.IGNORECASE | re.DOTALL,
)
_DANGEROUS_SINGLE_RE = re.compile(
    r"<\s*/?\s*(script|style|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base)\b[^>]*>",
    re.IGNORECASE,
)
_EVENT_ATTR_RE = re.compile(
    r"""\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)""",
    re.IGNORECASE,
)
_JS_URI_ATTR_RE = re.compile(
    r"""(\b(?:href|src|xlink:href)\s*=\s*)(["'])\s*(?:javascript|vbscript|data\s*:\s*text/html)[^"']*\2""",
    re.IGNORECASE,
)
_UNQUOTED_JS_URI_RE = re.compile(
    r"""(\b(?:href|src)\s*=\s*)(?:javascript|vbscript):[^\s>]+""",
    re.IGNORECASE,
)


def sanitize_rich_html(raw: str) -> str:
    """清洗富文本 HTML 中的高危脚本、事件处理器与危险协议，完整保留 TipTap 排版标签。"""
    if not raw:
        return ""
    cleaned = _DANGEROUS_BLOCK_RE.sub("", raw)
    cleaned = _DANGEROUS_SINGLE_RE.sub("", cleaned)
    cleaned = _EVENT_ATTR_RE.sub("", cleaned)
    cleaned = _JS_URI_ATTR_RE.sub(r'\1"#blocked"', cleaned)
    cleaned = _UNQUOTED_JS_URI_RE.sub(r'\1"#blocked"', cleaned)
    return cleaned


def load_community_seed_records() -> list[dict[str, Any]]:
    seed_file = Path(__file__).resolve().parent / "community_seed.json"
    if not seed_file.exists():
        return []
    try:
        data = json.loads(seed_file.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def sync_community_catalog(store, *, restore_deleted: bool = False) -> dict[str, int]:
    """将全站 5 大板块存量内容幂等同步到 community_contents 表。

    - 已存在的 source_route（无论已编辑、草稿或已归档）均保持管理员修改不覆盖；
    - 仅在 restore_deleted=True 时将软删（status='deleted'）的存量条目恢复为 published。
    """
    records = load_community_seed_records()
    if not records:
        return {"total_seed": 0, "inserted": 0, "restored": 0, "skipped": 0}

    existing_map = store.map_community_source_routes()
    inserted = 0
    restored = 0
    skipped = 0

    for rec in records:
        sr = str(rec.get("source_route") or "").strip()
        if not sr:
            continue
        cur = existing_map.get(sr)
        if cur:
            if restore_deleted and cur.get("status") == "deleted":
                store.update_community_content(cur["id"], {"status": "published"})
                restored += 1
            else:
                skipped += 1
            continue
        store.create_community_content(
            title=str(rec.get("title") or sr),
            module=str(rec.get("module") or "community"),
            section_route=str(rec.get("section_route") or ""),
            source_route=sr,
            kind=str(rec.get("kind") or "资讯"),
            summary=str(rec.get("summary") or ""),
            body=str(rec.get("body") or ""),
            body_format=str(rec.get("body_format") or "html"),
            cover_url=str(rec.get("cover_url") or ""),
            link_url=str(rec.get("link_url") or sr),
            tags=list(rec.get("tags") or []),
            status=str(rec.get("status") or "published"),
            status_label=str(rec.get("status_label") or ""),
            pinned=bool(rec.get("pinned", False)),
            sort_order=int(rec.get("sort_order") or 0),
            author=str(rec.get("author") or "阿吉社区"),
            tenant_id="*",
        )
        inserted += 1

    return {
        "total_seed": len(records),
        "inserted": inserted,
        "restored": restored,
        "skipped": skipped,
    }
