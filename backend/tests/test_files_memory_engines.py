"""三批次全栈回归测试：
1. 多格式文件上传与解析（PDF / Word / Excel / PPT / GBK 文本 / 图片视觉 / 一键存入知识库）+ IM 数字员工读文件
2. 四层统一记忆中枢（个人隐私隔离 / 项目 / 团队 / 数字员工 / Top-K 精准召回 / 命中计数 / 自动提炼与去重）
3. Hermes / Octop / Direct 三引擎热切换、统一记忆跨引擎零丢失与进化实验室同题对照评测
"""
from __future__ import annotations

import io
import zipfile
from pathlib import Path

from docx import Document
from openpyxl import Workbook
from pypdf import PdfWriter

from app.core.file_parser import build_multimodal_user_content, extract_file_for_ai


def _make_sample_docx() -> bytes:
    doc = Document()
    doc.add_paragraph("阿吉工程项目报价单说明")
    tbl = doc.add_table(rows=2, cols=2)
    tbl.cell(0, 0).text = "构件名称"
    tbl.cell(0, 1).text = "工程量"
    tbl.cell(1, 0).text = "镀锌桥架 200x100"
    tbl.cell(1, 1).text = "128 米"
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _make_sample_xlsx() -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "SKU销量"
    ws.append(["SKU", "品名", "30天销量"])
    ws.append(["HW-01", "AI 翻译耳机", 860])
    ws.append(["HW-02", "AI 录音卡片", 430])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _make_sample_pptx() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "ppt/slides/slide1.xml",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" '
            'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
            "<p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>阿吉智能硬件出海Q1路演</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld>"
            "</p:sld>",
        )
    return buf.getvalue()


def _make_sample_pdf() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def _make_tiny_png() -> bytes:
    # 1x1 transparent PNG
    return (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
        b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )


def test_multiformat_upload_parse_and_save_to_kb(client, auth_headers):
    container = client.app.state.container
    # 1. Word (.docx) 上传 + 一键存入个人知识库
    r_docx = client.post(
        "/api/files/upload",
        headers=auth_headers,
        files={"file": ("quote.docx", _make_sample_docx(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        data={"dir": "uploads", "save_to_kb": "true"},
    )
    assert r_docx.status_code == 200, r_docx.text
    jd = r_docx.json()
    assert jd["preview"]["kind"] == "document"
    assert "镀锌桥架 200x100" in jd["preview"]["excerpt"]
    assert jd["kb_doc"] is not None
    assert "128 米" in jd["kb_doc"]["content"]

    # GET /api/files/read 预览 docx 应返回可读文本而非二进制乱码
    r_read = client.get("/api/files/read", headers=auth_headers, params={"path": jd["file"]["path"]})
    assert r_read.status_code == 200
    assert "镀锌桥架" in r_read.json()["content"]

    # 2. Excel (.xlsx) 上传并解析
    r_xlsx = client.post(
        "/api/files/upload",
        headers=auth_headers,
        files={"file": ("sku.xlsx", _make_sample_xlsx(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        data={"dir": "uploads"},
    )
    assert r_xlsx.status_code == 200
    jx = r_xlsx.json()
    assert "AI 翻译耳机" in jx["preview"]["excerpt"]
    assert "860" in jx["preview"]["excerpt"]

    # 已上传文件二次一键存知识库
    r_kb = client.post("/api/files/save-to-kb", headers=auth_headers, json={"path": jx["file"]["path"]})
    assert r_kb.status_code == 200
    assert "AI 录音卡片" in r_kb.json()["item"]["content"]

    # 3. PPT (.pptx) 解析
    r_pptx = client.post(
        "/api/files/upload",
        headers=auth_headers,
        files={"file": ("deck.pptx", _make_sample_pptx(), "application/vnd.openxmlformats-officedocument.presentationml.presentation")},
        data={"dir": "uploads"},
    )
    assert r_pptx.status_code == 200
    assert "阿吉智能硬件出海Q1路演" in r_pptx.json()["preview"]["excerpt"]

    # 4. GBK 中文 CSV 编码自动识别
    gbk_csv = "品名,单价\n智能眼镜,1299\n".encode("gb18030")
    r_csv = client.post(
        "/api/files/upload",
        headers=auth_headers,
        files={"file": ("gbk_items.csv", gbk_csv, "text/csv")},
        data={"dir": "uploads"},
    )
    assert r_csv.status_code == 200
    assert "智能眼镜" in r_csv.json()["preview"]["excerpt"]

    # 5. PDF 合法但纯空白页安全降级不崩溃
    r_pdf = client.post(
        "/api/files/upload",
        headers=auth_headers,
        files={"file": ("blank.pdf", _make_sample_pdf(), "application/pdf")},
        data={"dir": "uploads"},
    )
    assert r_pdf.status_code == 200
    assert r_pdf.json()["preview"]["kind"] == "document"

    # 6. PNG 图片上传 + 多模态 image_url 构造 + 防重名覆盖
    r_img1 = client.post(
        "/api/files/upload",
        headers=auth_headers,
        files={"file": ("image.png", _make_tiny_png(), "image/png")},
        data={"dir": "uploads"},
    )
    assert r_img1.status_code == 200
    p1 = r_img1.json()["file"]["path"]
    assert p1.startswith("uploads/image_") and p1.endswith(".png")
    parsed_img = extract_file_for_ai(container.files_for_tenant("default"), p1)
    assert parsed_img.kind == "image"
    assert parsed_img.data_url.startswith("data:image/png;base64,")
    mm = build_multimodal_user_content("看看这张图", [parsed_img])
    assert isinstance(mm, list) and mm[1]["type"] == "image_url"


def test_im_bot_reads_uploaded_files(client, auth_headers):
    from app.routers.im import _build_bot_prompt_messages

    container = client.app.state.container
    # 上传 Excel 后验证 IM 数字员工提示词组装能真实拿到表格内容
    r_up = client.post(
        "/api/files/upload",
        headers=auth_headers,
        files={"file": ("im_sku.xlsx", _make_sample_xlsx(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        data={"dir": "uploads"},
    )
    assert r_up.status_code == 200
    fpath = r_up.json()["file"]["path"]

    bots = container.store.list_im_bots(tenant_id="default")
    bot = bots[0]
    msgs = _build_bot_prompt_messages(
        container,
        tenant_id="default",
        bot=bot,
        channel={"id": "CH-1", "name": "测试群"},
        history=[{"sender_name": "测试员", "content": "请分析我刚传的表格"}],
        user_prompt="请分析我刚传的表格",
        username="owner",
        file_refs=[fpath],
    )
    assert "AI 翻译耳机" in msgs[0]["content"]
    assert "860" in msgs[0]["content"]


def test_unified_memory_hub_four_layers_and_distill(client, auth_headers):
    container = client.app.state.container
    # 创建 4 层记忆（个人 / 项目 / 团队 / 数字员工）
    m_personal = container.memory.create(content="我偏好先给结论再列三点风险清单", scope="preference", tenant_id="default", owner_id="alice")
    m_other = container.memory.create(content="Bob 的绝密个人偏好：只看英文", scope="personal", tenant_id="default", owner_id="bob")
    m_proj = container.memory.create(content="机电项目桥架采用镀锌钢制200x100规格", scope="project", project_id="PRJ-100", tenant_id="default", owner_id="alice")
    m_team = container.memory.create(content="公司统一对外报价含税13%增值税", scope="team", tenant_id="default", owner_id="owner")
    m_bot = container.memory.create(content="财务数字员工审单必须核对合同单价与税率", scope="bot", bot_id="BOT-FIN", tenant_id="default", owner_id="owner")

    # Alice 在 PRJ-100 提问「桥架和报价税率」：应召回个人偏好 + 项目桥架 + 团队税率，严格隔离 Bob 的个人记忆与无关 bot 记忆
    block, hits = container.memory.retrieve_for_prompt(
        "帮我核对机电桥架规格和对外报价税率",
        tenant_id="default",
        owner_id="alice",
        project_id="PRJ-100",
        limit=6,
    )
    hit_ids = {h["id"] for h in hits}
    assert m_proj["id"] in hit_ids
    assert m_team["id"] in hit_ids
    assert m_personal["id"] in hit_ids
    assert m_other["id"] not in hit_ids
    assert m_bot["id"] not in hit_ids
    assert "镀锌钢制200x100" in block

    # 校验命中次数自增
    refreshed = container.store.get_memory(m_proj["id"])
    assert int(refreshed["hit_count"]) >= 1

    # 显式「记住」指令提炼 + Jaccard 自动去重不重复建条
    r1 = client.post("/api/memory/distill", headers=auth_headers, json={"text": "记住：所有周报统一用表格列出进度、阻塞与负责人"})
    assert r1.status_code == 200
    assert r1.json()["count"] == 1
    first_id = r1.json()["items"][0]["id"]

    r2 = client.post("/api/memory/distill", headers=auth_headers, json={"text": "记住：所有周报统一用表格列出进度、阻塞与负责人"})
    assert r2.status_code == 200
    assert r2.json()["items"][0]["id"] == first_id  # 去重命中更新同一条

    # 自动提炼开关可读写
    r_set = client.put("/api/memory/settings", headers=auth_headers, json={"auto_extract": False})
    assert r_set.status_code == 200 and r_set.json()["auto_extract"] is False
    r_get = client.get("/api/memory/settings", headers=auth_headers)
    assert r_get.status_code == 200 and r_get.json()["auto_extract"] is False


def test_pluggable_engines_octop_hermes_direct_and_benchmark(client, auth_headers):
    container = client.app.state.container
    # 1. 查询三引擎状态与健康接口
    r_eng = client.get("/api/engines/config", headers=auth_headers)
    assert r_eng.status_code == 200, r_eng.text
    data = r_eng.json()
    engine_ids = [e["id"] for e in data["engines"]]
    assert engine_ids == ["hermes", "octop", "direct"]
    assert data["memory_shared_across_engines"] is True

    # 2. 热切换默认引擎至 Octop Harness -> 再切回 Hermes
    r_sw = client.put("/api/engines/config", headers=auth_headers, json={"default_runner": "octop", "octop_endpoint": ""})
    assert r_sw.status_code == 200
    assert r_sw.json()["default_runner"] == "octop"

    # 校验工厂方法返回 OctopHarnessRunner 且挂载同一份统一记忆库
    runner = container.make_runner("octop", tenant_id="default")
    assert runner.name == "octop"
    assert runner.memory is container.memory
    h = runner.health()
    assert h["name"] == "octop" and h["mode"] == "embedded-harness"

    # 切回 hermes
    r_back = client.put("/api/engines/config", headers=auth_headers, json={"default_runner": "hermes"})
    assert r_back.status_code == 200 and r_back.json()["default_runner"] == "hermes"

    # 3. 进化实验室同题对照评测接口可用（无真实外部 Key 时也能完整返回结构化结果并落历史）
    r_bm = client.post(
        "/api/evo-lab/benchmark",
        headers=auth_headers,
        json={
            "prompt": "测试同题引擎对比",
            "targets": [
                {"runner": "octop", "label": "Octop Harness"},
                {"runner": "direct", "label": "Direct 直连"},
            ],
            "use_memory": True,
        },
    )
    assert r_bm.status_code == 200, r_bm.text
    bm = r_bm.json()
    assert len(bm["results"]) == 2
    assert {x["requested_runner"] for x in bm["results"]} == {"octop", "direct"}

    r_list = client.get("/api/evo-lab/benchmarks", headers=auth_headers)
    assert r_list.status_code == 200
    assert any(x["id"] == bm["id"] for x in r_list.json()["items"])
