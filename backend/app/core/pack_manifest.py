"""行业包的可执行声明。模板仅替换字面量 {input}，不允许脚本或凭据字段。"""

from __future__ import annotations

import hashlib
import json
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.core.errors import err

Identifier = Annotated[str, StringConstraints(min_length=1, max_length=64, pattern=r"^[a-zA-Z0-9._-]+$")]
Version = Annotated[str, StringConstraints(max_length=48, pattern=r"^v?[0-9]+(\.[0-9]+){0,2}(-[a-z0-9.-]+)?$")]
Label = Annotated[str, StringConstraints(min_length=1, max_length=80, pattern=r"^[^\x00-\x1f]+$")]
Connector = Literal["manual", "csv"]


class PackModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)


class Workflow(PackModel):
    id: Identifier
    name: Label
    action: Literal["preview", "manual_handoff"]
    template: str = Field(min_length=1, max_length=4000, pattern=r"\{input\}")


class PackManifest(PackModel):
    menus: list[Label] = Field(min_length=1, max_length=24)
    roles: list[Label] = Field(min_length=1, max_length=24)
    knowledge_scopes: list[Literal["site", "workspace", "instance"]] = Field(min_length=1, max_length=3)
    connectors: list[Connector] = Field(min_length=1, max_length=2)
    workflows: list[Workflow] = Field(min_length=1, max_length=32)

    @model_validator(mode="after")
    def check_unique(self) -> Self:
        for values in (
            self.menus,
            self.roles,
            self.knowledge_scopes,
            self.connectors,
            [w.id for w in self.workflows],
        ):
            if len(values) != len(set(values)):
                raise ValueError("菜单、岗位、知识范围、连接器及流程标识各自不可重复")
        return self

    def serialize(self) -> tuple[str, str]:
        data = json.dumps(self.model_dump(), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
        return data, hashlib.sha256(data.encode()).hexdigest()

    @classmethod
    def load_verified(cls, data: str, digest: str) -> dict:
        if hashlib.sha256(data.encode()).hexdigest() != digest:
            raise err("PACK_INTEGRITY", "行业包清单完整性检查失败，请联系管理员", 409)
        return cls.model_validate_json(data).model_dump()


SAMPLE_MANIFEST = PackManifest(
    menus=["商品资料", "交付审核"],
    roles=["商品运营", "内容复核"],
    knowledge_scopes=["site", "workspace", "instance"],
    connectors=["csv", "manual"],
    workflows=[
        Workflow(id="sku-preview", name="商品资料预览", action="preview", template="商品资料草稿\n{input}"),
        Workflow(
            id="sku-handoff",
            name="人工交付清单",
            action="manual_handoff",
            template="待人工交付的商品资料\n{input}",
        ),
    ],
)


ENGINEERING_MANIFEST = PackManifest(
    menus=["项目与合同", "图纸与预算", "施工工单", "材料与采购", "质量验收", "工程结算"],
    roles=["项目经理", "施工员", "材料员", "质检员", "资料员", "商务员"],
    knowledge_scopes=["site", "workspace", "instance"],
    connectors=["csv", "manual"],
    workflows=[
        Workflow(id="engineering-order", name="施工工单草稿", action="preview",
                 template="施工工单草稿\n{input}\n请核对项目、图纸版本、班组及开工条件。"),
        Workflow(id="engineering-material", name="催料单", action="manual_handoff",
                 template="待人工转交材料员的催料单\n{input}\n需核实缺料规格、数量、到货日期及领料记录。"),
        Workflow(id="engineering-acceptance", name="验收申请", action="manual_handoff",
                 template="待人工转交质检员的验收申请\n{input}\n请核对报工、现场照片与验收依据。"),
        Workflow(id="engineering-progress", name="进度简报", action="preview",
                 template="工程进度简报\n{input}\n请分别核对计划量、报工量和验收量。"),
        Workflow(id="engineering-archive", name="归档清单", action="preview",
                 template="工程归档清单\n{input}\n请复核验收单、图纸版本与工程量确认单。"),
    ],
)
