"""G1 行业包目录、租户权益和实例访问控制。SQLite 与 MySQL 共用表结构和事务边界。"""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta

from app.core.errors import err
from app.core.pack_manifest import ENGINEERING_MANIFEST, SAMPLE_MANIFEST, PackManifest
from app.core.rbac import Principal

# 版本内容只允许新增。目录默认版本和已发放版本是两个独立指针。
_SCHEMA = {
    "pack_definition": """
        id VARCHAR(64) PRIMARY KEY, slug VARCHAR(64) UNIQUE NOT NULL,
        name VARCHAR(128) NOT NULL, description TEXT NOT NULL, listed INTEGER NOT NULL,
        active_version VARCHAR(48) NOT NULL, created_at VARCHAR(32) NOT NULL""",
    "pack_version": """
        pack_id VARCHAR(64) NOT NULL, version VARCHAR(48) NOT NULL,
        manifest_json LONGTEXT NOT NULL, digest VARCHAR(64) NOT NULL,
        created_at VARCHAR(32) NOT NULL, PRIMARY KEY(pack_id,version)""",
    "pack_offer": """
        id VARCHAR(100) PRIMARY KEY, pack_id VARCHAR(64) NOT NULL,
        kind VARCHAR(16) NOT NULL, UNIQUE(pack_id,kind)""",
    "pack_entitlement": """
        id VARCHAR(64) PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL, pack_id VARCHAR(64) NOT NULL,
        offer_id VARCHAR(100) NOT NULL, version VARCHAR(48) NOT NULL, grant_id VARCHAR(64) NOT NULL,
        status VARCHAR(16) NOT NULL, expires_at VARCHAR(32), updated_at VARCHAR(32) NOT NULL,
        UNIQUE(tenant_id,pack_id)""",
    "pack_workspace": """
        id VARCHAR(64) PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL, name VARCHAR(128) NOT NULL,
        is_default INTEGER NOT NULL, UNIQUE(tenant_id,name)""",
    "pack_workspace_member": """
        tenant_id VARCHAR(64) NOT NULL, workspace_id VARCHAR(64) NOT NULL, user_id VARCHAR(64) NOT NULL,
        PRIMARY KEY(tenant_id,workspace_id,user_id)""",
    "pack_instance": """
        id VARCHAR(64) PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL, workspace_id VARCHAR(64) NOT NULL,
        entitlement_id VARCHAR(64) NOT NULL, pack_id VARCHAR(64) NOT NULL, version VARCHAR(48) NOT NULL,
        market VARCHAR(60) NOT NULL, currency VARCHAR(3) NOT NULL, mapping_json TEXT NOT NULL,
        workflow_id VARCHAR(64) NOT NULL, approver_id VARCHAR(64) NOT NULL,
        created_by VARCHAR(64) NOT NULL, created_at VARCHAR(32) NOT NULL,
        UNIQUE(tenant_id,entitlement_id,workspace_id)""",
    # 只有本地 CSV 和手工输入两种引用，不存储凭据或跨租户连接字符串。
    "connector_grant": """
        tenant_id VARCHAR(64) NOT NULL, pack_instance_id VARCHAR(64) NOT NULL,
        connector VARCHAR(32) NOT NULL, granted_by VARCHAR(64) NOT NULL, created_at VARCHAR(32) NOT NULL,
        PRIMARY KEY(tenant_id,pack_instance_id,connector)""",
}
PACK_TABLES = tuple(_SCHEMA)


def _id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex}"


def _now(days: int = 0) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")


def _status(row: dict) -> str:
    if row["status"] == "active" and row["expires_at"] and row["expires_at"] <= _now():
        return "expired"
    return row["status"]


def _conflict(msg: str):
    return err("PACK_CONFLICT", msg, 409)


def _workspace_access(principal: Principal) -> tuple[str, tuple]:
    # 超管使用工作台时与租户成员执行同一套空间边界。
    return (
        (
            "w.tenant_id=? AND (w.is_default=1 OR EXISTS ("
            "SELECT 1 FROM pack_workspace_member m WHERE m.tenant_id=w.tenant_id "
            "AND m.workspace_id=w.id AND m.user_id=?))"
        ),
        (principal.tenant_id, principal.user_id),
    )


class PackStoreMixin:
    @property
    def _pack_for_update(self) -> str:
        return " FOR UPDATE" if self.dialect == "mysql" else ""

    def _init_pack_schema(self, conn) -> None:
        suffix = (
            " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci" if self.dialect == "mysql" else ""
        )
        for table, columns in _SCHEMA.items():
            self._exec(conn, f"CREATE TABLE IF NOT EXISTS {table} ({columns}){suffix}").close()
        # 仅创建公开样板和套餐，不向任何租户自动发权。重启保留发布及下架状态。
        self._register_pack(
            conn,
            "ai-hardware",
            "AI 硬件电商",
            "用商品资料完成预览与人工交付演练，不连接真实店铺或发布渠道。",
            "1.0.0",
            SAMPLE_MANIFEST,
            seed=True,
        )
        self._register_pack(
            conn,
            "engineering",
            "工程管理",
            "按项目整理工单、催料、进度和验收资料，以手工或 CSV 发起审批和人工交付。",
            "1.0.0",
            ENGINEERING_MANIFEST,
            seed=True,
        )

    def _register_pack(
        self,
        conn,
        slug: str,
        name: str,
        description: str,
        version: str,
        manifest: PackManifest,
        *,
        seed: bool = False,
    ) -> None:
        # 通过唯一键原子检测重复，即使另一个后端进程同时创建同名行业包。
        insert = "INSERT IGNORE" if self.dialect == "mysql" else "INSERT OR IGNORE"
        cur = self._exec(
            conn,
            f"{insert} INTO pack_definition(id,slug,name,description,listed,active_version,created_at)"
            " VALUES(?,?,?,?,?,?,?)",
            (slug, slug, name, description, int(seed), version, _now()),
        )
        created = cur.rowcount
        cur.close()
        if not created:
            # 升级前可能已有企业自建的同名包，不为其追加内置版本或更改套餐。
            if seed:
                return
            raise _conflict("行业包标识已存在")
        self._insert_version(conn, slug, version, manifest)
        for kind in ("trial", "contract"):
            self._insert_ignore(conn, "pack_offer", ["id", "pack_id", "kind"], (f"{slug}:{kind}", slug, kind))

    def _insert_version(self, conn, pack_id: str, version: str, manifest: PackManifest) -> None:
        self._insert_ignore(
            conn,
            "pack_version",
            ["pack_id", "version", "manifest_json", "digest", "created_at"],
            (pack_id, version, *manifest.serialize(), _now()),
        )

    def _pack_definition(self, conn, pack_id: str) -> dict:
        row = self._fetchone(conn, "SELECT * FROM pack_definition WHERE id=?" + self._pack_for_update, (pack_id,))
        if not row or row["id"] != pack_id:
            raise err("NOT_FOUND", "行业包不存在")
        return row

    def _pack_manifest(self, conn, pack_id: str, version: str) -> dict:
        row = self._fetchone(
            conn, "SELECT manifest_json,digest FROM pack_version WHERE pack_id=? AND version=?", (pack_id, version)
        )
        if not row:
            raise err("NOT_FOUND", "未找到该行业包版本")
        return PackManifest.load_verified(row["manifest_json"], row["digest"])

    def register_pack(self, **fields) -> None:
        with self.pack_task_tx() as conn:
            self._register_pack(conn, **fields)

    def add_pack_version(self, pack_id: str, version: str, manifest: PackManifest) -> None:
        with self.pack_task_tx() as conn:
            self._pack_definition(conn, pack_id)
            if self._fetchone(
                conn, "SELECT version FROM pack_version WHERE pack_id=? AND version=?", (pack_id, version)
            ):
                raise _conflict("版本内容不可覆盖，请使用新的版本号")
            self._insert_version(conn, pack_id, version, manifest)

    def publish_pack(self, pack_id: str, version: str, listed: bool) -> None:
        with self.pack_task_tx() as conn:
            self._pack_definition(conn, pack_id)
            self._pack_manifest(conn, pack_id, version)
            self._exec(
                conn,
                "UPDATE pack_definition SET listed=?, active_version=? WHERE id=?",
                (int(listed), version, pack_id),
            ).close()

    def _pack_entitlements(self, conn, tenant_id: str | None) -> list[dict]:
        sql = (
            "SELECT e.*,o.kind FROM pack_entitlement e JOIN pack_offer o ON "
            "o.id=e.offer_id AND o.pack_id=e.pack_id"
        )
        rows = self._fetchall(
            conn,
            sql + (" WHERE e.tenant_id=?" if tenant_id else "") + " ORDER BY e.updated_at DESC",
            (tenant_id,) if tenant_id else (),
        )
        for row in rows:
            row["status"] = _status(row)
        return rows

    def _pack_catalog(self, conn, tenant_id: str | None = None) -> list[dict]:
        # 工作台仅展示上架默认版本与该租户获准的版本，不泄露其他客户灰度或未发布版本。
        query = (
            "SELECT d.*,v.version,v.manifest_json,v.digest FROM pack_definition d "
            "JOIN pack_version v ON v.pack_id=d.id"
        )
        if tenant_id is not None:
            query += (
                " WHERE (d.listed=1 AND d.active_version=v.version) OR EXISTS ("
                "SELECT 1 FROM pack_entitlement e WHERE e.tenant_id=? AND e.pack_id=d.id AND e.version=v.version)"
            )
        rows = self._fetchall(
            conn,
            query + " ORDER BY d.created_at,d.id,v.created_at DESC,v.version DESC",
            () if tenant_id is None else (tenant_id,),
        )
        items = {}
        for row in rows:
            version = row.pop("version")
            manifest = PackManifest.load_verified(row.pop("manifest_json"), row.pop("digest"))
            row["listed"] = bool(row["listed"])
            if tenant_id is not None and not row["listed"]:
                row["active_version"] = version
            pack = items.setdefault(row["id"], {**row, "versions": []})
            pack["versions"].append({"version": version, "manifest": manifest})
        return list(items.values())

    def admin_packs(self, tenant_id: str | None) -> dict:
        with self._conn() as conn:
            entitlements = self._pack_entitlements(conn, tenant_id)
            tenants = self._fetchall(
                conn,
                "SELECT id,name,status FROM tenants"
                + (" WHERE id=?" if tenant_id else "")
                + " ORDER BY created_at",
                (tenant_id,) if tenant_id else (),
            )
            return {"packs": self._pack_catalog(conn), "entitlements": entitlements, "tenants": tenants}

    def _pack_connectors(self, conn, instance: dict) -> list[str]:
        rows = self._fetchall(
            conn,
            "SELECT connector FROM connector_grant WHERE tenant_id=? AND pack_instance_id=? ORDER BY connector",
            (instance["tenant_id"], instance["id"]),
        )
        return [r["connector"] for r in rows]

    def give_pack_entitlement(
        self, *, tenant_id: str, pack_id: str, version: str, kind: str, days: int | None, preserve_expiry: bool,
        self_service: bool = False,
    ) -> dict:
        with self.pack_task_tx() as conn:
            definition = self._pack_definition(conn, pack_id)
            if not definition["listed"]:
                raise _conflict("请先上架行业包")
            tenant = self._fetchone(
                conn, "SELECT id,status FROM tenants WHERE id=?" + self._pack_for_update, (tenant_id,)
            )
            if not tenant or tenant["id"] != tenant_id:
                raise err("TENANT_NOT_FOUND")
            if tenant["status"] != "active":
                raise err("TENANT_SUSPENDED")
            manifest = self._pack_manifest(conn, pack_id, version)
            offer = self._fetchone(conn, "SELECT id FROM pack_offer WHERE pack_id=? AND kind=?", (pack_id, kind))
            if not offer:
                raise err("NOT_FOUND", "未找到该套餐")
            existing = self._fetchone(
                conn,
                "SELECT * FROM pack_entitlement WHERE tenant_id=? AND pack_id=?" + self._pack_for_update,
                (tenant_id, pack_id),
            )
            if self_service:
                if existing:
                    raise _conflict("本空间已有授权记录，请查看当前授权或联系平台续期")
                if kind != "trial" or version != definition["active_version"] or not days or not 1 <= days <= 90:
                    raise _conflict("只能试用当前上架版本，最长 90 天")
            if preserve_expiry:
                if not existing or _status(existing) != "active" or offer["id"] != existing["offer_id"]:
                    raise _conflict("仅有效的同类授权可保留到期时间")
                expires_at = existing["expires_at"]
            else:
                expires_at = _now(days) if days else None
            eid = existing["id"] if existing else _id("ENT")
            if existing:
                # 新版本不能删掉某个实例已绑定的流程或连接器。全部实例检查通过后一起切换。
                instances = self._fetchall(
                    conn,
                    "SELECT * FROM pack_instance WHERE tenant_id=? AND entitlement_id=?" + self._pack_for_update,
                    (tenant_id, eid),
                )
                workflows = {w["id"]: w["action"] for w in manifest["workflows"]}
                old = self._pack_manifest(conn, pack_id, existing["version"])
                previous = {w["id"]: w["action"] for w in old["workflows"]}
                for instance in instances:
                    wf_id = instance["workflow_id"]
                    if (
                        wf_id not in workflows
                        or workflows[wf_id] != previous.get(wf_id)
                        or not set(self._pack_connectors(conn, instance)).issubset(manifest["connectors"])
                    ):
                        raise _conflict("目标版本与已有实例的流程或连接授权不兼容")
                self._exec(
                    conn,
                    "UPDATE pack_instance SET version=? WHERE tenant_id=? AND entitlement_id=?",
                    (version, tenant_id, eid),
                ).close()
                self.invalidate_pack_intents(conn, entitlement_id=eid)
            cols = [
                "id",
                "tenant_id",
                "pack_id",
                "offer_id",
                "version",
                "grant_id",
                "status",
                "expires_at",
                "updated_at",
            ]
            values = (eid, tenant_id, pack_id, offer["id"], version, _id("GR"), "active", expires_at, _now())
            if existing:
                self._exec(
                    conn,
                    "UPDATE pack_entitlement SET offer_id=?,version=?,grant_id=?,status=?,expires_at=?,"
                    "updated_at=? WHERE id=?",
                    (*values[3:], eid),
                ).close()
            else:
                self._insert_pack_record(conn, "pack_entitlement", cols, values)
            return {**dict(zip(cols, values)), "kind": kind}

    def revoke_pack_entitlement(self, entitlement_id: str, scope: str | None) -> dict:
        with self.pack_task_tx() as conn:
            row = self._fetchone(
                conn, "SELECT * FROM pack_entitlement WHERE id=?" + self._pack_for_update, (entitlement_id,)
            )
            if not row:
                raise err("NOT_FOUND", "授权不存在")
            if scope and row["tenant_id"] != scope:
                raise err("AUTH_FORBIDDEN")
            if row["status"] != "revoked":
                row.update(status="revoked", grant_id=_id("GR"), updated_at=_now())
                self._exec(
                    conn,
                    "UPDATE pack_entitlement SET status='revoked',grant_id=?,updated_at=? WHERE id=?",
                    (row["grant_id"], row["updated_at"], entitlement_id),
                ).close()
                self.invalidate_pack_intents(conn, entitlement_id=entitlement_id)
            return row

    def _default_workspace(self, conn, tenant_id: str) -> None:
        if not self._fetchone(
            conn, "SELECT id FROM pack_workspace WHERE tenant_id=? AND is_default=1", (tenant_id,)
        ):
            self._insert_ignore(
                conn,
                "pack_workspace",
                ["id", "tenant_id", "name", "is_default"],
                (_id("WS"), tenant_id, "默认空间", 1),
            )

    def _member_options(self, conn, tenant_id: str) -> tuple[list[dict], list[dict]]:
        users = self._fetchall(
            conn,
            "SELECT u.id,u.username,u.display_name,r.permissions_json FROM users u "
            "JOIN roles r ON r.id=u.role_id WHERE u.tenant_id=? AND u.status='active' ORDER BY u.username",
            (tenant_id,),
        )
        members, approvers = [], []
        for user in users:
            permissions = set(json.loads(user["permissions_json"]))
            if not permissions.intersection({"*", "task.*", "task.read"}):
                continue
            entry = {"id": user["id"], "name": user["display_name"] or user["username"]}
            members.append(entry)
            if permissions.intersection({"*", "approval.*", "approval.decide"}):
                approvers.append(entry)
        return members, approvers

    def _workspaces(self, conn, principal: Principal, workspace_id: str | None = None) -> list[dict]:
        access, args = _workspace_access(principal)
        if workspace_id:
            access += " AND w.id=?"
            args += (workspace_id,)
        rows = self._fetchall(
            conn,
            "SELECT w.id,w.name,w.is_default,b.user_id FROM pack_workspace w "
            "LEFT JOIN pack_workspace_member b ON b.workspace_id=w.id AND b.tenant_id=w.tenant_id "
            f"WHERE {access} ORDER BY w.is_default DESC,w.name,b.user_id",
            args,
        )
        spaces = {}
        for row in rows:
            uid = row.pop("user_id")
            space = spaces.setdefault(row["id"], {**row, "is_default": bool(row["is_default"]), "member_ids": []})
            if uid:
                space["member_ids"].append(uid)
        return list(spaces.values())

    def _workspace(self, conn, principal: Principal, workspace_id: str) -> dict:
        spaces = self._workspaces(conn, principal, workspace_id)
        if not spaces or spaces[0]["id"] != workspace_id:
            raise err("NOT_FOUND", "工作空间不存在或尚未加入")
        return spaces[0]

    def create_pack_workspace(self, principal: Principal, name: str, member_ids: list[str]) -> dict:
        tid = principal.tenant_id
        with self.pack_task_tx() as conn:
            self._fetchone(conn, "SELECT id FROM tenants WHERE id=?" + self._pack_for_update, (tid,))
            self._default_workspace(conn, tid)
            if self._fetchone(conn, "SELECT id FROM pack_workspace WHERE tenant_id=? AND name=?", (tid, name)):
                raise _conflict("该工作空间名称已存在")
            members, _ = self._member_options(conn, tid)
            assigned = set(member_ids) | {principal.user_id}
            if not assigned.issubset({m["id"] for m in members}):
                raise err("CONFIG_INVALID", "请仅选择本租户具备任务查看权限的有效成员")
            wid = _id("WS")
            self._exec(
                conn, "INSERT INTO pack_workspace(id,tenant_id,name,is_default) VALUES(?,?,?,0)", (wid, tid, name)
            ).close()
            for uid in sorted(assigned):
                self._exec(
                    conn,
                    "INSERT INTO pack_workspace_member(tenant_id,workspace_id,user_id) VALUES(?,?,?)",
                    (tid, wid, uid),
                ).close()
            return self._workspace(conn, principal, wid)

    def _entitlement_for_update(self, conn, tenant_id: str, entitlement_id: str, *, allow_inactive: bool) -> dict:
        row = self._fetchone(
            conn,
            "SELECT * FROM pack_entitlement WHERE tenant_id=? AND id=?" + self._pack_for_update,
            (tenant_id, entitlement_id),
        )
        if not row or row["id"] != entitlement_id:
            raise err("NOT_FOUND", "本租户无此授权")
        row["status"] = _status(row)
        if row["status"] != "active" and not allow_inactive:
            raise err("AUTH_FORBIDDEN", "行业包授权已过期或撤销")
        return row

    def _instance_view(
        self, instance: dict, entitlement: dict, connectors: list[str], manifest: dict, name: str
    ) -> dict:
        if instance["pack_id"] != entitlement["pack_id"] or instance["version"] != entitlement["version"]:
            raise _conflict("实例与授权版本不一致，请重新加载")
        if not connectors or not set(connectors).issubset(manifest["connectors"]):
            raise err("AUTH_FORBIDDEN", "该实例缺少有效连接授权")
        instance["mapping"] = json.loads(instance.pop("mapping_json"))
        return {
            **instance,
            "name": name,
            "connectors": connectors,
            "manifest": manifest,
            "grant_id": entitlement["grant_id"],
            "status": entitlement["status"],
        }

    def require_pack_instance(
        self, conn, principal: Principal, instance_id: str, *, allow_inactive: bool = False
    ) -> dict:
        """所有执行、审批、知识读写均通过此入口。先锁权益再读实例，直至调用方事务结束。"""
        access, args = _workspace_access(principal)
        query = (
            " FROM pack_instance i JOIN pack_workspace w ON w.tenant_id=i.tenant_id AND w.id=i.workspace_id "
            f"WHERE {access} AND i.id=?"
        )
        ref = self._fetchone(conn, "SELECT i.entitlement_id" + query, (*args, instance_id))
        if not ref:
            raise err("NOT_FOUND", "行业包实例不存在或无权访问")
        entitlement = self._entitlement_for_update(
            conn, principal.tenant_id, ref["entitlement_id"], allow_inactive=allow_inactive
        )
        instance = self._fetchone(
            conn,
            "SELECT * FROM pack_instance WHERE id=? AND tenant_id=? AND entitlement_id=?" + self._pack_for_update,
            (instance_id, principal.tenant_id, entitlement["id"]),
        )
        if not instance:
            raise err("NOT_FOUND", "行业包实例不存在")
        pack = self._fetchone(conn, "SELECT name FROM pack_definition WHERE id=?", (instance["pack_id"],))
        manifest = self._pack_manifest(conn, instance["pack_id"], instance["version"])
        return self._instance_view(
            instance, entitlement, self._pack_connectors(conn, instance), manifest, pack["name"]
        )

    def install_pack(
        self,
        principal: Principal,
        *,
        workspace_id: str,
        entitlement_id: str,
        market: str,
        currency: str,
        connectors: list[str],
        mapping: dict,
        workflow_id: str,
        approver_id: str,
    ) -> dict:
        tid = principal.tenant_id
        with self.pack_task_tx() as conn:
            entitlement = self._entitlement_for_update(conn, tid, entitlement_id, allow_inactive=False)
            workspace = self._workspace(conn, principal, workspace_id)
            _, approvers = self._member_options(conn, tid)
            in_space = workspace["is_default"] or approver_id in workspace["member_ids"]
            if not in_space or approver_id not in {a["id"] for a in approvers}:
                raise err("CONFIG_INVALID", "审批人须为当前工作空间内有审批权限的有效成员")
            pack_id, version = entitlement["pack_id"], entitlement["version"]
            manifest = self._pack_manifest(conn, pack_id, version)
            if not set(connectors).issubset(manifest["connectors"]):
                raise err("CONFIG_INVALID", "所选连接方式不在该版本的授权范围内")
            if workflow_id not in {w["id"] for w in manifest["workflows"]}:
                raise err("CONFIG_INVALID", "未找到该版本的工作流")
            if self._fetchone(
                conn,
                "SELECT id FROM pack_instance WHERE tenant_id=? AND workspace_id=? "
                "AND entitlement_id=?" + self._pack_for_update,
                (tid, workspace_id, entitlement_id),
            ):
                raise _conflict("该工作空间已安装此行业包，请切换至已有实例")
            iid, now = _id("PI"), _now()
            self._exec(
                conn,
                "INSERT INTO pack_instance(id,tenant_id,workspace_id,entitlement_id,pack_id,version,"
                "market,currency,mapping_json,workflow_id,approver_id,created_by,created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    iid,
                    tid,
                    workspace_id,
                    entitlement_id,
                    pack_id,
                    version,
                    market,
                    currency,
                    json.dumps(mapping, ensure_ascii=False),
                    workflow_id,
                    approver_id,
                    principal.user_id,
                    now,
                ),
            ).close()
            for connector in connectors:
                self._exec(
                    conn,
                    "INSERT INTO connector_grant(tenant_id,pack_instance_id,connector,granted_by,created_at) "
                    "VALUES(?,?,?,?,?)",
                    (tid, iid, connector, principal.user_id, now),
                ).close()
            return self.require_pack_instance(conn, principal, iid)

    def pack_catalog(self, principal: Principal, can_manage: bool) -> dict:
        tid = principal.tenant_id
        with self._conn() as conn:
            self._default_workspace(conn, tid)
            if self.dialect == "sqlite" and not conn.in_transaction:
                conn.execute("BEGIN")  # 读取权益、版本和实例使用一致快照
            entitlements = self._pack_entitlements(conn, tid)
            packs = self._pack_catalog(conn, tid)
            access, args = _workspace_access(principal)
            workspaces = self._workspaces(conn, principal)
            by_id = {e["id"]: e for e in entitlements}
            by_version = {
                (p["id"], v["version"]): (v["manifest"], p["name"]) for p in packs for v in p["versions"]
            }
            rows = self._fetchall(
                conn,
                "SELECT i.*,c.connector FROM pack_instance i JOIN pack_workspace w "
                "ON i.workspace_id=w.id AND i.tenant_id=w.tenant_id LEFT JOIN connector_grant c "
                "ON c.tenant_id=i.tenant_id AND c.pack_instance_id=i.id "
                f"WHERE {access} ORDER BY i.created_at,i.id,c.connector",
                args,
            )
            installed, connections = {}, {}
            for row in rows:
                connector = row.pop("connector")
                installed[row["id"]] = row
                if connector:
                    connections.setdefault(row["id"], []).append(connector)
            instances = [
                self._instance_view(
                    i,
                    by_id[i["entitlement_id"]],
                    connections.get(i["id"], []),
                    *by_version[i["pack_id"], i["version"]],
                )
                for i in installed.values()
            ]
            members, approvers = self._member_options(conn, tid)
            if not can_manage:
                visible_approvers = {i["approver_id"] for i in instances}
                approvers = [a for a in approvers if a["id"] in visible_approvers]
                members = []
            return {
                "packs": packs,
                "entitlements": entitlements,
                "workspaces": workspaces,
                "instances": instances,
                "approvers": approvers,
                "members": members,
                "can_manage": can_manage,
            }
