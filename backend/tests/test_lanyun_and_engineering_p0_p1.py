"""P0+P1 回归测试：工程协作群附件派发 + 小蓝云 AI 助手与外包服务订单跟踪。"""
from __future__ import annotations

from fastapi.testclient import TestClient


def test_industry_im_file_refs_and_lanyun_ai_orders(client: TestClient, auth_headers: dict[str, str]):
    # 1. 上传一份工程量清单 CSV 到 engineering_drawings 目录
    up = client.post(
        "/api/files/upload",
        headers=auth_headers,
        data={"dir": "engineering_drawings", "save_to_kb": "true"},
        files={"file": ("boq_b_zone.csv", "编号,项目名称,数量,单位\nWO-A02,B区桥架安装,60,m\n".encode("utf-8"), "text/csv")},
    )
    assert up.status_code == 200, up.text
    file_path = up.json()["file"]["path"]
    assert "engineering_drawings" in file_path

    # 2. 列出 engineering_drawings 目录确认资料已持久化
    ls = client.get("/api/files", params={"path": "engineering_drawings"}, headers=auth_headers)
    assert ls.status_code == 200, ls.text
    assert any(item["path"] == file_path for item in ls.json()["items"])

    # 3. 在工程项目协作群带附件发送消息，确保不再吐旧版“已记录到协作上下文”复读模板，并保留 file_refs
    grp = client.post(
        "/api/im/context/ensure-group",
        headers=auth_headers,
        json={"context_type": "pack_demo", "context_id": "engineering", "workspace_id": "default"},
    )
    assert grp.status_code == 200, grp.text
    cid = grp.json()["channel"]["id"]

    disp = client.post(
        "/api/im/context/dispatch",
        headers=auth_headers,
        json={
            "channel_id": cid,
            "context_type": "pack_demo",
            "context_id": "engineering",
            "content": "我给你工程量清单文件，请帮我核对并说明BIM算量边界",
            "file_refs": [file_path],
        },
    )
    assert disp.status_code == 200, disp.text
    d = disp.json()
    assert d["user_message"]["meta"]["file_refs"] == [file_path]
    assert d["bot_message"] is not None
    assert "已记录到「" not in d["bot_message"]["content"]

    # 4. 小蓝云 AI 助手（发单草稿 + 找活模式）
    ai_res = client.post(
        "/api/lanyun/ai-assist",
        headers=auth_headers,
        json={
            "prompt": "急需 2 名持证电工明天到深圳南山完成 60m 桥架安装",
            "mode": "post_job",
            "industry": "工程施工",
            "city": "深圳市南山区",
            "file_refs": [file_path],
        },
    )
    assert ai_res.status_code == 200, ai_res.text
    ai_data = ai_res.json()
    assert ai_data["ok"] is True
    assert len(ai_data["reply"]) > 20
    assert ai_data["file_refs"] == [file_path]

    # 5. 创建并读取外包服务跟踪订单
    cr = client.post(
        "/api/lanyun/orders",
        headers=auth_headers,
        json={
            "title": "B区60m桥架安装与接地外包",
            "industry": "工程施工",
            "city": "深圳市南山区",
            "budget_text": "¥4,500",
            "requirement": "2名高压电工证师傅",
            "ai_draft": ai_data["reply"],
            "source_portal": "workbench",
        },
    )
    assert cr.status_code == 200, cr.text
    oid = cr.json()["item"]["id"]
    assert oid.startswith("LY-")

    od_list = client.get("/api/lanyun/orders", headers=auth_headers)
    assert od_list.status_code == 200
    assert any(o["id"] == oid for o in od_list.json()["items"])
