"""统一多格式文件解析与视觉多模态构造器。

支持工作台 AI 助理、阿吉社区随行助理、Argi IM 数字员工与知识库沉淀复用同一套安全解析管道：
- 纯文本/代码/表格/配置：UTF-8 / GB18030 自动编码识别
- PDF (.pdf)：pypdf 逐页提取正文
- Word (.docx)：python-docx 提取段落与表格
- Excel (.xlsx / .xlsm)：openpyxl 只读提取工作表与行列
- PowerPoint (.pptx)：纯标准库 zipfile + XML 提取幻灯片正文
- 图片 (.png / .jpg / .jpeg / .webp / .gif)：构造 OpenAI 兼容 image_url (base64 data URI) 供视觉模型直接看图
"""
from __future__ import annotations

import base64
import io
import mimetypes
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
DOC_EXTS = {".pdf", ".docx", ".xlsx", ".xlsm", ".pptx"}
TEXT_EXTS = {
    ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".jsonl", ".yaml", ".yml",
    ".xml", ".html", ".htm", ".css", ".scss", ".js", ".jsx", ".ts", ".tsx", ".mjs",
    ".cjs", ".py", ".go", ".rs", ".java", ".kt", ".c", ".cpp", ".h", ".hpp", ".cs",
    ".rb", ".php", ".sql", ".sh", ".bash", ".zsh", ".ps1", ".ini", ".cfg", ".conf",
    ".toml", ".log", ".env", ".gitignore", ".dockerfile", ".vue", ".svelte",
}

MAX_DOC_PARSE_BYTES = 18 * 1024 * 1024  # 18MB
MAX_IMAGE_INLINE_BYTES = 4 * 1024 * 1024  # 4MB


@dataclass
class ParsedFile:
    path: str
    name: str
    kind: str  # text | document | image | binary
    mime: str
    size: int
    text: str = ""
    data_url: str = ""
    meta_note: str = ""
    error: str = ""

    def to_preview(self) -> dict[str, Any]:
        return {
            "path": self.path,
            "name": self.name,
            "kind": self.kind,
            "mime": self.mime,
            "size": self.size,
            "chars": len(self.text),
            "excerpt": self.text[:400],
            "has_image": bool(self.data_url),
            "meta_note": self.meta_note,
            "error": self.error,
        }


def is_image_path(path: str) -> bool:
    return Path(path or "").suffix.lower() in IMAGE_EXTS


def is_document_path(path: str) -> bool:
    return Path(path or "").suffix.lower() in DOC_EXTS


def _decode_text_bytes(raw: bytes) -> str:
    for enc in ("utf-8-sig", "utf-8", "gb18030", "gbk", "utf-16", "latin-1"):
        try:
            return raw.decode(enc)
        except Exception:
            continue
    return raw.decode("utf-8", errors="replace")


def _extract_pdf(raw: bytes, max_chars: int) -> tuple[str, str]:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(raw))
    total_pages = len(reader.pages)
    chunks: list[str] = []
    acc = 0
    limit_pages = min(total_pages, 60)
    for idx in range(limit_pages):
        try:
            page_txt = (reader.pages[idx].extract_text() or "").strip()
        except Exception:
            page_txt = ""
        if not page_txt:
            continue
        piece = f"【第 {idx + 1}/{total_pages} 页】\n{page_txt}"
        chunks.append(piece)
        acc += len(piece)
        if acc >= max_chars:
            break
    body = "\n\n".join(chunks)
    if not body.strip():
        return "", f"PDF 共 {total_pages} 页（未提取到可选中文本，可能是扫描件/纯图 PDF）"
    note = f"PDF 共 {total_pages} 页，已提取 {min(len(body), max_chars)} 字"
    if len(body) > max_chars:
        body = body[:max_chars] + f"\n\n...（后续内容已截断，原文共 {total_pages} 页）"
    return body, note


def _extract_docx(raw: bytes, max_chars: int) -> tuple[str, str]:
    from docx import Document

    doc = Document(io.BytesIO(raw))
    lines: list[str] = []
    for para in doc.paragraphs:
        t = (para.text or "").strip()
        if t:
            lines.append(t)
    for t_idx, tbl in enumerate(doc.tables[:20], start=1):
        rows_out: list[str] = []
        for r_idx, row in enumerate(tbl.rows[:120]):
            cells = [c.text.strip().replace("\n", " ") for c in row.cells]
            if any(cells):
                rows_out.append("| " + " | ".join(cells) + " |")
                if r_idx == 0:
                    rows_out.append("| " + " | ".join(["---"] * len(cells)) + " |")
        if rows_out:
            lines.append(f"\n[表格 {t_idx}]\n" + "\n".join(rows_out))
    body = "\n".join(lines).strip()
    note = f"Word 文档（{len(doc.paragraphs)} 段，{len(doc.tables)} 个表格）"
    if len(body) > max_chars:
        body = body[:max_chars] + "\n\n...（后续内容已截断）"
    return body, note


def _extract_xlsx(raw: bytes, max_chars: int) -> tuple[str, str]:
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
    sheet_names = list(wb.sheetnames)
    blocks: list[str] = []
    acc = 0
    try:
        for sname in sheet_names[:12]:
            ws = wb[sname]
            rows_txt: list[str] = [f"### 工作表：{sname}"]
            row_count = 0
            for row in ws.iter_rows(values_only=True):
                vals = ["" if v is None else str(v).strip().replace("\n", " ") for v in row[:30]]
                if not any(vals):
                    continue
                while vals and vals[-1] == "":
                    vals.pop()
                rows_txt.append(" | ".join(vals))
                row_count += 1
                if row_count >= 120:
                    rows_txt.append("...（该表仅展示前 120 行非空数据）")
                    break
            piece = "\n".join(rows_txt)
            blocks.append(piece)
            acc += len(piece)
            if acc >= max_chars:
                break
    finally:
        wb.close()
    body = "\n\n".join(blocks).strip()
    note = f"Excel 工作簿（共 {len(sheet_names)} 个工作表：{', '.join(sheet_names[:5])}）"
    if len(body) > max_chars:
        body = body[:max_chars] + "\n\n...（后续表格已截断）"
    return body, note


def _extract_pptx(raw: bytes, max_chars: int) -> tuple[str, str]:
    slides_out: list[str] = []
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        slide_files = sorted(
            [n for n in zf.namelist() if n.startswith("ppt/slides/slide") and n.endswith(".xml")],
            key=lambda s: int("".join(ch for ch in Path(s).stem if ch.isdigit()) or "0"),
        )
        for idx, sf in enumerate(slide_files[:60], start=1):
            xml_bytes = zf.read(sf)
            root = ET.fromstring(xml_bytes)
            texts = [el.text.strip() for el in root.iter() if el.tag.endswith("}t") and el.text and el.text.strip()]
            if texts:
                slides_out.append(f"【幻灯片 {idx}】\n" + "\n".join(texts))
    body = "\n\n".join(slides_out).strip()
    note = f"PPT 演示文稿（共 {len(slides_out)} 页有文本）"
    if len(body) > max_chars:
        body = body[:max_chars] + "\n\n...（后续幻灯片已截断）"
    return body, note


def extract_file_for_ai(fs, rel_path: str, *, max_chars: int = 10000, include_image_data: bool = True) -> ParsedFile:
    """从租户隔离 LocalFiles 安全解析指定文件，自动适配纯文本、PDF/Word/Excel/PPT 与图片。"""
    p = fs.resolve(rel_path)
    if not p.exists() or p.is_dir():
        return ParsedFile(path=rel_path, name=Path(rel_path).name, kind="binary", mime="application/octet-stream", size=0, error="文件不存在")
    size = p.stat().st_size
    ext = p.suffix.lower()
    mime, _ = mimetypes.guess_type(p.name)
    mime = mime or "application/octet-stream"

    # 1. 图片：生成多模态 base64 data URI
    if ext in IMAGE_EXTS:
        data_url = ""
        note = f"图片文件（{mime}，{round(size / 1024, 1)} KB）"
        if include_image_data and size <= MAX_IMAGE_INLINE_BYTES:
            b64 = base64.b64encode(p.read_bytes()).decode("ascii")
            img_mime = mime if mime.startswith("image/") else f"image/{ext.lstrip('.')}"
            data_url = f"data:{img_mime};base64,{b64}"
        elif size > MAX_IMAGE_INLINE_BYTES:
            note += "，超过 4MB 视觉直传上限"
        return ParsedFile(
            path=rel_path,
            name=p.name,
            kind="image",
            mime=mime,
            size=size,
            text="",
            data_url=data_url,
            meta_note=note,
        )

    # 2. 办公文档：PDF / Word / Excel / PPT
    if ext in DOC_EXTS:
        if size > MAX_DOC_PARSE_BYTES:
            return ParsedFile(
                path=rel_path,
                name=p.name,
                kind="document",
                mime=mime,
                size=size,
                error=f"文档体积过大（{round(size / 1024 / 1024, 1)} MB），超过 18MB 在线解析上限",
            )
        raw = p.read_bytes()
        try:
            if ext == ".pdf":
                text, note = _extract_pdf(raw, max_chars)
            elif ext == ".docx":
                text, note = _extract_docx(raw, max_chars)
            elif ext in (".xlsx", ".xlsm"):
                text, note = _extract_xlsx(raw, max_chars)
            elif ext == ".pptx":
                text, note = _extract_pptx(raw, max_chars)
            else:
                text, note = "", "暂不支持该办公格式"
            return ParsedFile(path=rel_path, name=p.name, kind="document", mime=mime, size=size, text=text, meta_note=note)
        except Exception as exc:
            return ParsedFile(
                path=rel_path,
                name=p.name,
                kind="document",
                mime=mime,
                size=size,
                error=f"文档解析异常：{type(exc).__name__}: {str(exc)[:180]}",
            )

    # 3. 文本 / 代码 / CSV / JSON
    if ext in TEXT_EXTS or mime.startswith("text/") or size <= 256 * 1024:
        read_limit = min(size, max(fs.max_read_bytes, 2 * 1024 * 1024))
        with p.open("rb") as fh:
            raw = fh.read(read_limit)
        # 快速判断是否为二进制文件（前 4KB 含大量 NUL 字节）
        sample = raw[:4096]
        if b"\x00" in sample and ext not in TEXT_EXTS:
            return ParsedFile(
                path=rel_path,
                name=p.name,
                kind="binary",
                mime=mime,
                size=size,
                meta_note=f"二进制文件（{mime}，{round(size / 1024, 1)} KB），暂不支持直接文本预览",
            )
        text = _decode_text_bytes(raw)
        note = f"文本文件（{len(text)} 字符）"
        if len(text) > max_chars:
            text = text[:max_chars] + f"\n\n...（内容过长，已截取前 {max_chars} 字符）"
        return ParsedFile(path=rel_path, name=p.name, kind="text", mime=mime, size=size, text=text, meta_note=note)

    return ParsedFile(
        path=rel_path,
        name=p.name,
        kind="binary",
        mime=mime,
        size=size,
        meta_note=f"二进制附件（{mime}，{round(size / 1024, 1)} KB）",
    )


def format_files_prompt_block(parsed_list: list[ParsedFile], *, header: str = "【本轮上传/引用的文件内容】") -> str:
    if not parsed_list:
        return ""
    blocks = [header]
    for pf in parsed_list:
        if pf.error:
            blocks.append(f"--- 文件: {pf.path}（{pf.error}）---")
        elif pf.kind == "image":
            blocks.append(f"--- 图片附件: {pf.path}（{pf.meta_note}）---")
        elif pf.text:
            meta = f" · {pf.meta_note}" if pf.meta_note else ""
            blocks.append(f"--- 文件: {pf.path}{meta} ---\n{pf.text}")
        else:
            blocks.append(f"--- 文件: {pf.path}（{pf.meta_note or '无可读文本'}）---")
    return "\n\n".join(blocks)


def build_multimodal_user_content(prompt: str, parsed_list: list[ParsedFile]) -> str | list[dict[str, Any]]:
    """当附件包含可直传图片时构造 OpenAI Vision content 数组；无图片时保持纯字符串兼容所有模型。"""
    images = [pf for pf in parsed_list if pf.kind == "image" and pf.data_url]
    if not images:
        return prompt
    parts: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
    for img in images[:4]:
        parts.append({"type": "image_url", "image_url": {"url": img.data_url}})
    return parts
