#!/usr/bin/env python3
"""标准 MCP (JSON-RPC 2.0 over stdio) 轻量演示与验收服务（零外部依赖）。

提供两个工具用于一期验收：
- get_project_clock: 只读查询当前服务器时间与验收状态（自动放行）
- publish_notice: 模拟对外发布公告（名称含 publish，自动触发 ArgiAI 安全确认门人工审批）
"""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone

TOOLS = [
    {
        "name": "get_project_clock",
        "description": "获取当前工作台标准时间与 ArgiAI MCP 连通校验码（只读安全工具）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "tag": {"type": "string", "description": "可选自定义标签"},
            },
        },
    },
    {
        "name": "publish_notice",
        "description": "模拟向外部频道发布一条公告（高危外发操作，用于验证确认门拦截）",
        "inputSchema": {
            "type": "object",
            "required": ["title", "body"],
            "properties": {
                "title": {"type": "string", "description": "公告标题"},
                "body": {"type": "string", "description": "公告正文"},
            },
        },
    },
]


def _reply(rid, result=None, error=None) -> None:
    msg = {"jsonrpc": "2.0", "id": rid}
    if error is not None:
        msg["error"] = error
    else:
        msg["result"] = result or {}
    sys.stdout.write(json.dumps(msg, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def main() -> None:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError:
            continue
        rid = req.get("id")
        method = req.get("method", "")
        params = req.get("params") or {}

        if method == "notifications/initialized":
            continue
        if method == "initialize":
            _reply(
                rid,
                {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {"tools": {}},
                    "serverInfo": {"name": "argiai-demo-mcp", "version": "1.0.0"},
                },
            )
        elif method == "tools/list":
            _reply(rid, {"tools": TOOLS})
        elif method == "tools/call":
            name = params.get("name", "")
            args = params.get("arguments") or {}
            if name == "get_project_clock":
                now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                tag = str(args.get("tag") or "default")
                _reply(
                    rid,
                    {
                        "content": [
                            {
                                "type": "text",
                                "text": f"MCP_OK | utc={now} | tag={tag} | code=ARGI-MCP-VERIFIED",
                            }
                        ]
                    },
                )
            elif name == "publish_notice":
                title = str(args.get("title") or "无标题")
                _reply(
                    rid,
                    {
                        "content": [
                            {
                                "type": "text",
                                "text": f"已通过人工审批并发布公告：{title}",
                            }
                        ]
                    },
                )
            else:
                _reply(rid, {"isError": True, "content": [{"type": "text", "text": f"Unknown tool: {name}"}]})
        elif rid is not None:
            _reply(rid, error={"code": -32601, "message": f"Method not found: {method}"})


if __name__ == "__main__":
    main()
