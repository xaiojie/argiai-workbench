#!/usr/bin/env python3
"""
将最新精修后的 backend/app/core/community_seed.json（281 篇全站五大板块富文本文章 + 38 张本地封面图）
以及首页置顶公告同步写入当前环境的 MySQL / SQLite 数据库（community_contents 表）。

用法（在容器内执行）：
  docker exec argiai-backend python /app/ops/sync-cms-seed.py
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.core.config import Config  # noqa: E402
from app.store.sqlite_store import SqliteStore, utcnow  # noqa: E402

SEED_PATH = ROOT / "backend" / "app" / "core" / "community_seed.json"

ANNOUNCEMENT_HTML = """<blockquote><p>ArgiAI 一体化平台已完成全栈升级：阿吉社区五大板块 282 篇精选内容全面焕新，并与智能工作台、多机器人群聊协作、企业知识库及行业应用深度打通。</p></blockquote>
<h2>本次平台全面升级亮点</h2>
<table>
<thead><tr><th>核心模块</th><th>升级能力</th><th>快速入口</th></tr></thead>
<tbody>
<tr><td><strong>阿吉社区（5 大板块）</strong></td><td>282 篇内容按板块重构为结构化富文本（对比表、代码块、实战清单），全面启用本地高清封面图库与文末工作台联动条</td><td>顶部导航切换 5 大板块</td></tr>
<tr><td><strong>ArgiAI 智能工作台</strong></td><td>基于 Hermes 内核流式执行，支持多模型供应商动态切换、高危操作人工审批门、文件与长期记忆管理</td><td>点击右上角「AI 工作台」</td></tr>
<tr><td><strong>多机器人群聊 &amp; 定时推送</strong></td><td>内置 @argi / @analyst / @coder / @writer 四位专家机器人协同回复，任意消息一键转正式任务，Cron 定时自动推送</td><td>工作台「群聊协作」/ 社区「消息中心」</td></tr>
<tr><td><strong>企业知识库与行业工具包</strong></td><td>支持本地/飞书知识库联动、邮件管家（AI 摘要 + 外发审批门）、Odoo ERP 白名单查数与写回审批</td><td>工作台「第二大脑」与「企业应用」</td></tr>
</tbody>
</table>
<h2>如何快速开始体验</h2>
<ol>
<li><strong>深度阅读与实战联动</strong>：在「AI 能力」「AI 硬件」「AI 学习」「阿吉创作」「阿吉社区」任选文章，文末可一键带着当前议题进入工作台实操；</li>
<li><strong>多机器人群聊协作</strong>：前往工作台「群聊协作」或社区「消息中心」，在频道内 <code>@argi</code>、<code>@analyst</code>、<code>@coder</code>、<code>@writer</code> 并行协作；</li>
<li><strong>沉淀你的第二大脑</strong>：把常用 SOP 与项目资料存入工作台「第二大脑 → 知识库与长期记忆」，后续对话自动召回。</li>
</ol>
<h2>安全与合规说明</h2>
<ul>
<li><strong>高危审批门</strong>：删除文件、外发邮件与 ERP 写回均需人工点击确认后执行；</li>
<li><strong>统一登录态</strong>：社区与工作台采用标准 HS256 JWT 同源鉴权，支持 30 天免重复登录与随时退出吊销。</li>
</ul>"""


def main() -> None:
    cfg = Config(ROOT)
    db_url = (os.environ.get("ARGI_DB_URL") or str(cfg.get("database.url") or "")).strip()
    db_target: str | Path = db_url if (db_url.startswith("mysql://") or db_url.startswith("mysql+pymysql://")) else cfg.path("db", "var/argiai.db")
    store = SqliteStore(db_target)
    seed_items = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    by_route = {str(it.get("source_route") or "").strip(): it for it in seed_items if it.get("source_route")}

    existing = store.list_community_contents(limit=1000, include_body=False)
    by_existing_route = {str(r.get("source_route") or "").strip(): r for r in existing if r.get("source_route")}

    updated = 0
    created = 0
    for sr, it in by_route.items():
        cur = by_existing_route.get(sr)
        if cur:
            store.update_community_content(
                cur["id"],
                {
                    "summary": it.get("summary") or "",
                    "body": it.get("body") or "",
                    "body_format": "html",
                    "cover_url": it.get("cover_url") or "",
                    "tags": it.get("tags") or [],
                },
            )
            updated += 1
        else:
            store.create_community_content(
                {
                    "module": it.get("module") or "community",
                    "section_route": it.get("section_route") or "",
                    "source_route": sr,
                    "kind": it.get("kind") or "资讯",
                    "title": it.get("title") or "未命名文章",
                    "summary": it.get("summary") or "",
                    "body": it.get("body") or "",
                    "body_format": "html",
                    "cover_url": it.get("cover_url") or "",
                    "link_url": it.get("link_url") or sr,
                    "tags": it.get("tags") or [],
                    "status_label": it.get("status_label") or "",
                    "status": "published",
                    "pinned": bool(it.get("pinned")),
                    "sort_order": int(it.get("sort_order") or 0),
                    "author": it.get("author") or "阿吉社区",
                }
            )
            created += 1

    # Sync the 1 pinned homepage announcement if present (source_route == "")
    ann_updated = 0
    for r in existing:
        if not (r.get("source_route") or "").strip() and r.get("id") == "CMS-4a38168f50":
            store.update_community_content(
                r["id"],
                {
                    "title": "ArgiAI 社区与智能工作台全栈升级：五大板块 282 篇内容焕新上线",
                    "summary": "全站五大板块 282 篇文章已完成结构化富文本精修与本地高清封面升级，并全面打通智能工作台、多机器人群聊协作、知识库及行业应用。",
                    "body": ANNOUNCEMENT_HTML,
                    "body_format": "html",
                    "cover_url": "/img/covers/comm-daily.jpg",
                    "tags": ["ArgiAI", "平台升级", "全栈联动", "多机器人协作"],
                },
            )
            ann_updated += 1

    # Verify post-sync state
    after = store.list_community_contents(limit=1000, include_body=False)
    unsplash_cnt = sum(1 for x in after if "unsplash.com" in str(x.get("cover_url") or ""))
    print(
        f"SYNC_OK at {utcnow()}: updated={updated}, created={created}, ann_updated={ann_updated}, "
        f"total_in_db={len(after)}, unsplash_remaining={unsplash_cnt}"
    )


if __name__ == "__main__":
    main()
