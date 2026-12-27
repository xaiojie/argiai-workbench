"""行业包任务复用 tasks。每次改稿生成新审批快照，历史版本和人工回执独立保留。"""

from __future__ import annotations

import hashlib
import json
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from app.core.errors import err
from app.core.rbac import Principal


def _now(minutes: int = 0) -> str:
    return (datetime.now(UTC) + timedelta(minutes=minutes)).isoformat(timespec="seconds").replace("+00:00", "Z")


def _json(data) -> str:
    return json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def _digest(data) -> str:
    return hashlib.sha256(_json(data).encode()).hexdigest()


def _conflict(message: str):
    return err("PACK_STATE_CONFLICT", message, status=409)


def _snapshot(instance, actor_id, workflow_id, text, budget, expires_at, revision, task_id, *, csv_column=None):
    workflow = next((w for w in instance["manifest"]["workflows"] if w["id"] == workflow_id), None)
    if not workflow or workflow["action"] not in ("preview", "manual_handoff"):
        raise err("CONFIG_INVALID", "该版本没有可执行的工作流")
    # 模板仅允许文本替换，不运行表达式，也不读取工作台会话、私有记忆或凭据。
    template = workflow["template"]
    if len(template) + template.count("{input}") * (len(text) - len("{input}")) > 50000:
        raise err("CONFIG_INVALID", "草稿超过 50000 字，请缩短输入或模板")
    preview = template.replace("{input}", text)
    snap = {
        "task_id": task_id,
        "tenant_id": instance["tenant_id"],
        "workspace_id": instance["workspace_id"],
        "pack_instance_id": instance["id"],
        "grant_id": instance["grant_id"],
        "version": instance["version"],
        "actor_id": actor_id,
        "approver_id": instance["approver_id"],
        "workflow_id": workflow_id,
        "title": workflow["name"],
        "action": workflow["action"],
        "input": text,
        "preview": preview,
        "target": f"{instance['market']} / {instance['currency']} / {workflow['name']}",
        "budget": budget,
        "revision": revision,
        "expires_at": expires_at,
        "connectors": sorted(instance["connectors"]),
        "mapping": instance["mapping"],
    }
    # 附加本次 CSV 字段，同时保留原实例映射供审批时复核。旧任务的快照和哈希保持兼容。
    if csv_column is not None:
        if "csv" not in instance["connectors"]:
            raise err("CONFIG_INVALID", "该实例未启用 CSV 输入")
        snap["instance_mapping"] = instance["mapping"]
        snap["mapping"] = {"input": csv_column}
        snap["csv_column"] = csv_column
        snap["target"] += f" · CSV 输入列「{csv_column}」"
    return snap


class PackTaskMixin:
    def _insert_pack_record(self, conn, table, cols, values):
        placeholders = ",".join("?" for _ in cols)
        self._exec(conn, f"INSERT INTO {table} ({','.join(cols)}) VALUES ({placeholders})", values).close()

    def _init_pack_task_schema(self, conn):
        suffix = (
            " ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci" if self.dialect == "mysql" else ""
        )
        # A request key belongs only to revision 1. Subsequent revisions point to the same task.
        for ddl in (
            """CREATE TABLE IF NOT EXISTS pack_approval_intents (
              id VARCHAR(64) PRIMARY KEY, task_id VARCHAR(64) NOT NULL,
              tenant_id VARCHAR(64) NOT NULL, entitlement_id VARCHAR(64) NOT NULL,
              actor_id VARCHAR(64) NOT NULL, approver_id VARCHAR(64) NOT NULL,
              request_key VARCHAR(64) UNIQUE, request_hash VARCHAR(64) NOT NULL,
              revision INT NOT NULL, payload_hash VARCHAR(64) NOT NULL, payload_json LONGTEXT NOT NULL,
              status VARCHAR(32) NOT NULL, expires_at VARCHAR(40) NOT NULL, created_at VARCHAR(40) NOT NULL,
              decided_at VARCHAR(40) NOT NULL, note TEXT NOT NULL, evidence TEXT NOT NULL,
              reconciled_at VARCHAR(40) NOT NULL,
              UNIQUE(task_id,revision)
            )""",
            """CREATE TABLE IF NOT EXISTS pack_knowledge (
              id VARCHAR(64) PRIMARY KEY, tenant_id VARCHAR(64) NOT NULL, workspace_id VARCHAR(64) NOT NULL,
              pack_instance_id VARCHAR(64) NOT NULL, author_id VARCHAR(64) NOT NULL,
              title VARCHAR(255) NOT NULL, body LONGTEXT NOT NULL, created_at VARCHAR(40) NOT NULL
            )""",
        ):
            self._exec(conn, ddl + suffix).close()
        self.invalidate_pack_intents(conn)

    @contextmanager
    def pack_task_tx(self):
        with self._lock, self._conn() as conn:
            if self.dialect == "sqlite":
                conn.execute("BEGIN IMMEDIATE")
            else:
                self._exec(conn, "SET TRANSACTION ISOLATION LEVEL READ COMMITTED").close()
            yield conn

    def invalidate_pack_intents(self, conn, *, entitlement_id=None):
        """在撤权/换版事务中或启动/巡检时作废待审项，不重试任何外部操作。"""
        now = _now()
        if entitlement_id:
            cond, args, reason = "entitlement_id=?", (entitlement_id,), "授权或版本已变化"
        else:
            cond = """(expires_at<=? OR NOT EXISTS (
                SELECT 1 FROM pack_entitlement e WHERE e.id=pack_approval_intents.entitlement_id
                AND e.tenant_id=pack_approval_intents.tenant_id AND e.status='active'
                AND (e.expires_at IS NULL OR e.expires_at>?)))"""
            args, reason = (now, now), "审批或授权已失效"
        rows = self._fetchall(
            conn, f"SELECT id,task_id FROM pack_approval_intents WHERE status='WAITING_APPROVAL' AND {cond}", args
        )
        for row in rows:
            self._transition(conn, row["task_id"], row["id"], "WAITING_APPROVAL", "INVALIDATED", note=reason)

    def expire_pack_intents(self):
        with self.pack_task_tx() as conn:
            self.invalidate_pack_intents(conn)

    def _transition(self, conn, task_id, intent_id, expected, status, *, note="", evidence=""):
        now = _now()
        if expected == "UNKNOWN_EXTERNAL_RESULT":
            fields, values = "evidence=?,reconciled_at=?", (evidence, now)
        else:
            fields, values = "note=?,decided_at=?", (note, now)
        cur = self._exec(
            conn,
            f"UPDATE pack_approval_intents SET status=?,{fields} WHERE id=? AND task_id=? AND status=?",
            (status, *values, intent_id, task_id, expected),
        )
        changed = cur.rowcount
        cur.close()
        if changed:
            self._exec(
                conn,
                "UPDATE tasks SET status=?,updated_at=? WHERE id=? AND approval_intent_id=?",
                (status, now, task_id, intent_id),
            ).close()
        return bool(changed)

    def _new_intent(self, conn, instance, snap, request_key=None, request_hash=""):
        intent_id, now = "INT-" + uuid4().hex, _now()
        self._insert_pack_record(
            conn,
            "pack_approval_intents",
            [
                "id",
                "task_id",
                "tenant_id",
                "entitlement_id",
                "actor_id",
                "approver_id",
                "request_key",
                "request_hash",
                "revision",
                "payload_hash",
                "payload_json",
                "status",
                "expires_at",
                "created_at",
                "decided_at",
                "note",
                "evidence",
                "reconciled_at",
            ],
            (
                intent_id,
                snap["task_id"],
                snap["tenant_id"],
                instance["entitlement_id"],
                snap["actor_id"],
                snap["approver_id"],
                request_key,
                request_hash,
                snap["revision"],
                _digest(snap),
                _json(snap),
                "WAITING_APPROVAL",
                snap["expires_at"],
                now,
                "",
                "",
                "",
                "",
            ),
        )
        self._exec(
            conn,
            """UPDATE tasks SET approval_intent_id=?,status='WAITING_APPROVAL',updated_at=?
                           WHERE id=? AND pack_instance_id=?""",
            (intent_id, now, snap["task_id"], instance["id"]),
        ).close()

    def _visible_pack_tasks(self, conn, p: Principal, inst, task_id=""):
        args = [p.tenant_id, inst["workspace_id"], inst["id"], p.user_id, p.user_id]
        query = """SELECT t.id,t.created_at,t.updated_at,t.status,i.id AS intent_id,i.payload_json,
                   i.payload_hash,i.note,i.evidence,i.actor_id,i.approver_id,i.reconciled_at
                   FROM tasks t JOIN pack_approval_intents i ON i.id=t.approval_intent_id AND i.task_id=t.id AND i.tenant_id=t.tenant_id
                   WHERE t.tenant_id=? AND t.workspace_id=? AND t.pack_instance_id=? AND t.deleted_at IS NULL
                   AND (i.actor_id=? OR i.approver_id=?)"""
        if task_id:
            query += " AND t.id=?"
            args.append(task_id)
        rows = self._fetchall(conn, query + " ORDER BY t.updated_at DESC,t.id DESC LIMIT 200", args)
        if task_id and not rows:
            raise err("TASK_NOT_FOUND")
        if not rows:
            return []
        now = _now()
        history = {r["id"]: [] for r in rows}
        for r in rows:
            snap = json.loads(r.pop("payload_json"))
            if (
                _digest(snap) != r["payload_hash"]
                or snap["task_id"] != r["id"]
                or snap["tenant_id"] != p.tenant_id
                or snap["workspace_id"] != inst["workspace_id"]
                or snap["pack_instance_id"] != inst["id"]
                or snap["actor_id"] != r["actor_id"]
                or snap["approver_id"] != r["approver_id"]
            ):
                raise _conflict("审批快照与任务记录不一致，已阻止读取和执行")
            active = inst["status"] == "active"
            current = active and inst["grant_id"] == snap["grant_id"] and inst["version"] == snap["version"]
            if r["status"] == "WAITING_APPROVAL" and (not current or snap["expires_at"] <= now):
                r["note"] = "审批或授权已失效"
                self._transition(conn, r["id"], r["intent_id"], r["status"], "INVALIDATED", note=r["note"])
                r["status"] = "INVALIDATED"
                r["updated_at"] = now
            pending = current and r["status"] == "WAITING_APPROVAL"
            reviewer = p.has_perm("approval.decide") and p.user_id == r["approver_id"] == inst["approver_id"]
            r.update(
                {
                    k: snap[k]
                    for k in (
                        "title",
                        "version",
                        "workflow_id",
                        "action",
                        "target",
                        "preview",
                        "budget",
                        "expires_at",
                        "input",
                        "mapping",
                        "revision",
                    )
                }
            )
            r.update(
                csv_column=snap.get("csv_column"),
                can_revise=p.has_perm("task.write")
                and r["actor_id"] == p.user_id
                and active
                and r["status"] in ("WAITING_APPROVAL", "INVALIDATED", "REJECTED")
                and any(w["id"] == r["workflow_id"] for w in inst["manifest"]["workflows"]),
                can_decide=pending and reviewer,
                # 有效续期后允许原审批人补录旧回执。这里只保存凭据，无外发或任务重跑。
                can_reconcile=active and reviewer and r["status"] == "UNKNOWN_EXTERNAL_RESULT",
                output=snap["preview"]
                if r["status"] in ("SUCCEEDED", "UNKNOWN_EXTERNAL_RESULT", "FAILED")
                else "",
                history=history[r["id"]],
            )
        for item in self._fetchall(
            conn,
            """SELECT task_id,revision,status,created_at,decided_at,note,payload_hash
                FROM pack_approval_intents WHERE task_id IN ("""
            + ",".join("?" for _ in rows)
            + ") ORDER BY revision DESC",
            tuple(history),
        ):
            history[item.pop("task_id")].append(item)
        return rows

    def list_pack_tasks(self, p, instance_id):
        with self.pack_task_tx() as conn:
            inst = self.require_pack_instance(conn, p, instance_id, allow_inactive=True)
            return self._visible_pack_tasks(conn, p, inst)

    def create_pack_task(self, p, instance_id, data):
        with self.pack_task_tx() as conn:
            lock = " FOR UPDATE" if self.dialect == "mysql" else ""
            tenant = self._fetchone(conn, "SELECT quota_json FROM tenants WHERE id=?" + lock, (p.tenant_id,))
            inst = self.require_pack_instance(conn, p, instance_id)
            key = _digest([p.tenant_id, inst["id"], p.user_id, data.action_key])
            body_hash = _digest(data.model_dump(exclude_none=True))
            old = self._fetchone(
                conn, "SELECT task_id,request_hash FROM pack_approval_intents WHERE request_key=?", (key,)
            )
            if old:
                if old["request_hash"] != body_hash:
                    raise _conflict("同一操作标识不能提交不同参数，请刷新后重试")
                return self._visible_pack_tasks(conn, p, inst, old["task_id"])[0]
            limit = int(json.loads(tenant["quota_json"] or "{}").get("max_tasks") or 0)
            if (
                limit > 0
                and self._fetchone(
                    conn, "SELECT COUNT(*) n FROM tasks WHERE tenant_id=? AND deleted_at IS NULL", (p.tenant_id,)
                )["n"]
                >= limit
            ):
                raise err("QUOTA_EXCEEDED", "当前租户任务数已达上限")
            task_id = "T-" + uuid4().hex
            snap = _snapshot(
                inst, p.user_id, data.workflow_id, data.input, data.budget, _now(data.ttl_minutes), 1, task_id,
                csv_column=data.csv_column,
            )
            now = _now()
            self._insert_pack_record(
                conn,
                "tasks",
                [
                    "id",
                    "tenant_id",
                    "owner_id",
                    "workspace_id",
                    "pack_instance_id",
                    "title",
                    "description",
                    "runner",
                    "status",
                    "created_at",
                    "updated_at",
                ],
                (
                    task_id,
                    p.tenant_id,
                    p.username,
                    inst["workspace_id"],
                    inst["id"],
                    snap["title"],
                    "",
                    "pack",
                    "WAITING_APPROVAL",
                    now,
                    now,
                ),
            )
            self._new_intent(conn, inst, snap, key, body_hash)
            self._pack_audit(conn, p, task_id, "create", 1)
            return self._visible_pack_tasks(conn, p, inst, task_id)[0]

    def change_pack_task(self, p, instance_id, task_id, operation, data):
        with self.pack_task_tx() as conn:
            inst = self.require_pack_instance(conn, p, instance_id)
            current = self._visible_pack_tasks(conn, p, inst, task_id)[0]
            intent_id = current["intent_id"]
            if operation == "revise":
                if current["actor_id"] != p.user_id:
                    raise err("AUTH_FORBIDDEN")
                if not current["can_revise"] or data.revision != current["revision"]:
                    raise _conflict("仅可修改最新的未执行草稿")
                snap = _snapshot(
                    inst,
                    p.user_id,
                    current["workflow_id"],
                    data.input,
                    data.budget,
                    _now(data.ttl_minutes),
                    data.revision + 1,
                    task_id,
                    csv_column=current["csv_column"],
                )
                if current["status"] == "WAITING_APPROVAL" and not self._transition(
                    conn, task_id, intent_id, "WAITING_APPROVAL", "INVALIDATED", note="改稿后失效"
                ):
                    raise _conflict("审批状态已改变")
                self._new_intent(conn, inst, snap)
            else:
                if current["approver_id"] != p.user_id or inst["approver_id"] != p.user_id:
                    raise err("AUTH_FORBIDDEN", "仅指定审批人可以处理")
                if data.intent_id != intent_id:
                    raise _conflict("草稿已变化，请刷新后重新审核")
                if operation == "decide":
                    if not current["can_decide"]:
                        raise _conflict("该审批已处理或已失效")
                    snap = _snapshot(
                        inst,
                        current["actor_id"],
                        current["workflow_id"],
                        current["input"],
                        current["budget"],
                        current["expires_at"],
                        current["revision"],
                        task_id,
                        csv_column=current["csv_column"],
                    )
                    if (
                        not (data.payload_hash == current["payload_hash"] == _digest(snap))
                        or snap["expires_at"] <= _now()
                    ):
                        raise _conflict("审批对象、版本、参数或有效期有变化")
                    status = "REJECTED"
                    if data.decision == "approve":
                        # 本地模板交付以本事务为原子边界，人工外发永远等待核对，不能推断已发布。
                        status = "SUCCEEDED" if snap["action"] == "preview" else "UNKNOWN_EXTERNAL_RESULT"
                    if not self._transition(conn, task_id, intent_id, "WAITING_APPROVAL", status, note=data.note):
                        raise _conflict("该审批已处理")
                elif operation == "reconcile":
                    status = "SUCCEEDED" if data.outcome == "succeeded" else "FAILED"
                    if current["status"] == status and current["evidence"] == data.evidence:
                        return current
                    if not current["can_reconcile"] or not self._transition(
                        conn, task_id, intent_id, "UNKNOWN_EXTERNAL_RESULT", status, evidence=data.evidence
                    ):
                        raise _conflict("仅待核对的人工交付任务可提交回执")
                else:
                    raise err("CONFIG_INVALID")
            result = self._visible_pack_tasks(conn, p, inst, task_id)[0]
            self._pack_audit(conn, p, task_id, operation, result["revision"], result["status"])
            return result

    def _pack_audit(self, conn, p, task_id, operation, revision, status="WAITING_APPROVAL"):
        # 公开审计日志只记录状态，不复制实例内资料、用户输入或回执正文。
        self._insert_pack_record(
            conn,
            "admin_audit_logs",
            [
                "id",
                "tenant_id",
                "actor_id",
                "actor_username",
                "actor_role",
                "action",
                "target_type",
                "target_id",
                "summary",
                "detail_json",
                "ip",
                "created_at",
            ],
            (
                "AUD-" + uuid4().hex,
                p.tenant_id,
                p.user_id,
                p.username,
                p.role_id,
                f"pack.task.{operation}",
                "pack_task",
                task_id,
                f"行业包任务 v{revision} · {status}",
                _json({"revision": revision, "status": status}),
                "",
                _now(),
            ),
        )

    def pack_knowledge(self, p, instance_id, q="", *, add=None):
        with self.pack_task_tx() as conn:
            inst = self.require_pack_instance(conn, p, instance_id)
            scopes = inst["manifest"]["knowledge_scopes"]
            can_manage = p.is_super_admin or (p.role_id == "tenant_admin" and p.has_perm("tenant.settings"))
            if add:
                if not can_manage or add.scope not in scopes:
                    raise err("AUTH_FORBIDDEN", "无权写入该知识范围")
                doc_id = "PK-" + uuid4().hex
                self._insert_pack_record(
                    conn,
                    "pack_knowledge",
                    [
                        "id",
                        "tenant_id",
                        "workspace_id",
                        "pack_instance_id",
                        "author_id",
                        "title",
                        "body",
                        "created_at",
                    ],
                    (
                        doc_id,
                        p.tenant_id,
                        inst["workspace_id"],
                        inst["id"] if add.scope == "instance" else "",
                        p.user_id,
                        add.title,
                        add.text,
                        _now(),
                    ),
                )
                return {"id": doc_id}
            # 空实例键仅用于管理员显式存入的工作空间共享资料。
            instance_ids = []
            if "workspace" in scopes:
                instance_ids.append("")
            if "instance" in scopes:
                instance_ids.append(inst["id"])
            items = []
            if instance_ids:
                query = """SELECT id,pack_instance_id,title,body FROM pack_knowledge
                        WHERE tenant_id=? AND workspace_id=? AND pack_instance_id IN ("""
                query += ",".join("?" for _ in instance_ids) + ")"
                args = [p.tenant_id, inst["workspace_id"], *instance_ids]
                if q:
                    query += " AND (title LIKE ? OR body LIKE ?)"
                    args.extend([f"%{q}%", f"%{q}%"])
                rows = self._fetchall(conn, query + " ORDER BY created_at DESC,id DESC LIMIT 50", args)
                items = [
                    {
                        "id": r["id"],
                        "scope": "instance" if r["pack_instance_id"] else "workspace",
                        "title": r["title"],
                        "text": r["body"],
                    }
                    for r in rows
                ]
            return {"items": items, "can_manage": can_manage, "scopes": scopes}
