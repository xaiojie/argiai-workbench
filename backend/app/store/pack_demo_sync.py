"""行业包体验稿、群审批卡与项目归档共用一个事务，工作台和 IM 均走同一条审批路径。"""

from __future__ import annotations

import json
from contextlib import contextmanager
from uuid import uuid4

from app.core.errors import err
from app.core.pack_demo import (
    DEMO_SLUGS,
    build_initial_demo_state,
    decide_demo_deliverable,
    refresh_demo_state,
    validate_demo_deliverable,
)
from app.store.v12_ext import _loads_dict, _loads_list, _v12_now


def conflict(message):
    return err("PACK_STATE_CONFLICT", message, status=409)


def can_reset(p):
    return p.is_super_admin or p.role_id == "tenant_admin"


def can_edit(p, item):
    return p.has_perm("task.write") and (
        not item.get("initiator_id") or p.user_id == item["initiator_id"] or can_reset(p)
    )


def require_editor(p, item):
    if not can_edit(p, item):
        raise err("AUTH_FORBIDDEN", "仅发起人或管理员可修改、推送这份稿件")


def _member(row, uid, username):
    # 读消息也会向 im_channel_members 写入已读标记，不能把该标记当作入群凭据。
    members = _loads_list(row["member_ids_json"])
    return uid in members or username in members


def groups_for(store, p):
    with store._conn() as conn:
        rows = store._fetchall(
            conn,
            """SELECT id,name,kind,member_ids_json FROM im_channels
               WHERE tenant_id=? AND kind='group' AND status='active'
               ORDER BY pinned DESC, updated_at DESC""",
            (p.tenant_id,),
        )
    return [
        {k: r[k] for k in ("id", "name", "kind")} for r in rows if _member(r, p.user_id, p.username)
    ]


def _available_cards(store, p, state, groups):
    """批量检查已推送的待审版本，避免原卡被撤回或删除后仍显示可审批。"""
    group_ids = {g["id"] for g in groups}
    items = {
        d["im_message_id"]: d for d in state["deliverables"]
        if d["status"] == "WAITING_APPROVAL" and d.get("im_channel_id") in group_ids and d.get("im_message_id")
    }
    if not items:
        return set()
    with store._conn() as conn:
        sync = DemoSync(store, conn, p.tenant_id, state["pack_slug"], state)
        return {row["id"] for row, meta in sync._pending_cards(items, lock=False)
                if sync._current(row, meta, items[row["id"]])}


def _rights(p, item, active_cards, im_enabled):
    pending = item["status"] == "WAITING_APPROVAL"
    cid = item.get("im_channel_id")
    owner = not item.get("initiator_id") or item["initiator_id"] == p.user_id or can_reset(p)
    authorized = item.get("im_message_id") in active_cards if cid else owner
    editable = can_edit(p, item)
    return {
        "can_approve": pending and p.has_perm("approval.decide") and authorized,
        "can_revise": editable and item["status"] != "INVALIDATED" and bool(item.get("metrics_snapshot")),
        "can_send": pending and editable and im_enabled,
    }


def demo_view(ctn, p, state, groups=None):
    """仅在响应中添加当前用户权限。不能将个人权限缓存进租户共享 JSON。"""
    im_enabled = ctn.is_feature_enabled(p.tenant_id, "im_group_chat")
    if groups is None:
        groups = groups_for(ctn.store, p) if im_enabled else []
    active_cards = _available_cards(ctn.store, p, state, groups)
    state.update(
        can_run=p.has_perm("task.write"),
        can_edit_facts=state["pack_slug"] == "ai-hardware" and p.has_perm("task.write"),
        can_reset=can_reset(p),
    )
    for item in state["deliverables"]:
        item.update(_rights(p, item, active_cards, im_enabled))
    return state


def demo_task_summaries(store, p, *, status, q, project_id, im_enabled):
    """仅展示本人发起、已处理或收到的审批。查询任务时不创建体验数据。"""
    result = []
    groups = None
    for slug in DEMO_SLUGS:
        state = store.get_pack_demo_state(p.tenant_id, slug)
        if not state or state.setdefault("pack_slug", slug) != slug:
            continue
        if groups is None:
            groups = groups_for(store, p) if im_enabled else []
        cards = _available_cards(store, p, state, groups)
        result.extend(_task_rows(p, state, cards, im_enabled, status=status, q=q, project_id=project_id))
    return result


def _task_rows(p, state, active_cards, im_enabled, *, status, q, project_id):
    workspace, name = "体验样例", state["pack_name"]
    result = []
    for d in refresh_demo_state(state)["deliverables"]:
        if project_id and d.get("project_id") != project_id:
            continue
        if status and d["status"] != status:
            continue
        if q and not any(q.casefold() in v.casefold() for v in (d["id"], d["title"], name, workspace)):
            continue
        initiated = d.get("initiator_id") == p.user_id
        processed = d.get("decided_by_id") == p.user_id
        approve = _rights(p, d, active_cards, im_enabled)["can_approve"]
        if not (initiated or processed or (approve and d.get("im_channel_id"))):
            continue
        result.append({
            **{k: d[k] for k in ("id", "title", "status", "revision", "updated_at", "created_at")},
            "is_demo_sample": True, "pack_slug": state["pack_slug"], "project_id": d.get("project_id", ""),
            "workspace_name": workspace, "workspace_id": "", "pack_id": state["pack_slug"],
            "pack_instance_id": "", "pack_name": name, "version": "",
            "can_approve": approve, "is_initiator": initiated, "is_approver": processed or approve,
            "role": "approver" if approve or not initiated else "initiator",
        })
    return result


def _initial(slug):
    state = build_initial_demo_state(slug)
    state["seed_id"] = state["deliverables"][0]["id"]
    state["generation_id"] = uuid4().hex
    return state


@contextmanager
def demo_tx(store, tenant_id, slug):
    """模型调用不持锁。写入时再取最新状态并锁定，避免覆盖其他操作者的修改。"""
    if slug not in DEMO_SLUGS:
        raise err("NOT_FOUND", "该行业包尚未提供体验样例")
    with store.pack_task_tx() as conn:
        args = (tenant_id, slug)
        sql = "SELECT state_json FROM pack_demo_state WHERE tenant_id=? AND pack_slug=?" + store._pack_for_update
        row = store._fetchone(conn, sql, args)
        if not row:
            insert = "INSERT INTO pack_demo_state(id,tenant_id,pack_slug,state_json,updated_at) VALUES(?,?,?,?,?)"
            insert += (" ON DUPLICATE KEY UPDATE id=id" if store.dialect == "mysql"
                       else " ON CONFLICT(tenant_id,pack_slug) DO NOTHING")
            store._exec(conn, insert, (f"PDEMO-{uuid4().hex}", *args, "{}", _v12_now())).close()
            row = store._fetchone(conn, sql, args)
        original = row["state_json"]
        state = json.loads(original) or _initial(slug)
        if state.setdefault("pack_slug", slug) != slug:
            raise conflict("体验数据与行业不匹配，请联系管理员")
        generation = state.get("generation_id")
        if not generation:
            state["generation_id"] = uuid4().hex
        pending = {d["im_message_id"] for d in state["deliverables"]
                   if d["status"] == "WAITING_APPROVAL" and d.get("im_message_id")}
        sync = DemoSync(store, conn, tenant_id, slug, refresh_demo_state(state))
        yield sync
        if json.dumps(state, ensure_ascii=False) != original:
            # 日常仅锁本次退出待审的原卡，迁移或重置时清理历史版本重复推送的卡。
            if generation != state["generation_id"]:
                sync.sync_cards()
            else:
                current = {d.get("im_message_id") for d in state["deliverables"] if d["status"] == "WAITING_APPROVAL"}
                if pending - current:
                    sync.sync_cards(pending - current)
            state["updated_at"] = _v12_now()
            store._exec(
                conn, "UPDATE pack_demo_state SET state_json=?,updated_at=? WHERE tenant_id=? AND pack_slug=?",
                (json.dumps(state, ensure_ascii=False), state["updated_at"], *args),
            ).close()


class DemoSync:
    def __init__(self, store, conn, tenant_id, slug, state):
        self.store, self.conn, self.tid, self.slug, self.state = store, conn, tenant_id, slug, state

    def item(self, did, payload_hash=""):
        item = next((d for d in self.state["deliverables"] if d["id"] == did), None)
        if not item:
            raise err("NOT_FOUND", "体验交付物不存在或已重置")
        if payload_hash and item["payload_hash"] != payload_hash:
            raise conflict("当前稿件已更新，请刷新后重试")
        return item

    def add(self, initial, item, project_id):
        if self.state["generation_id"] != initial["generation_id"]:
            raise conflict("生成期间体验数据被重置，请重新运行")
        validate_demo_deliverable(self.state, item)
        if project_id and not self.store._fetchone(
            self.conn, "SELECT id FROM projects WHERE id=? AND tenant_id=? AND status='active' AND deleted_at IS NULL"
            + self.store._pack_for_update, (project_id, self.tid)
        ):
            raise err("NOT_FOUND", "目标项目不存在或已归档")
        item["project_id"] = project_id
        self.state["deliverables"] = [item, *self.state["deliverables"]][:30]

    def reset(self):
        self.state.clear()
        self.state.update(_initial(self.slug))

    def group(self, cid, uid, username):
        row = self.store._fetchone(
            self.conn,
            """SELECT id,name,member_ids_json FROM im_channels
               WHERE id=? AND tenant_id=? AND kind='group' AND status='active'""" + self.store._pack_for_update,
            (cid, self.tid),
        )
        if not row:
            raise err("NOT_FOUND", "目标 Argi IM 群不存在或不可用")
        if not _member(row, uid, username):
            raise err("AUTH_FORBIDDEN", "仅该群成员可参与这次群审批")
        return row

    def _send(self, cid, content, meta=None):
        mid, now = f"IM-{uuid4().hex[:10]}", _v12_now()
        self.store._exec(
            self.conn,
            """INSERT INTO im_messages
               (id,tenant_id,channel_id,sender_type,sender_id,sender_name,sender_avatar,content,mentions_json,
                task_id,run_id,meta_json,reply_to_msg_id,forwarded_from_id,msg_type,moderation_status,
                recalled_at,deleted_at,created_at)
               VALUES (?,?,?,'bot','pack-approver','行业包审批官','#10B981',?,'[]','','',?,'','',?,'passed','','',?)""",
            (mid, self.tid, cid, content, json.dumps(meta or {}, ensure_ascii=False), "pack_approval" if meta else "text", now),
        ).close()
        self.store._exec(
            self.conn, "UPDATE im_channels SET updated_at=? WHERE id=? AND tenant_id=?", (now, cid, self.tid)
        ).close()
        return mid

    def _pending_cards(self, mids=None, *, lock=True):
        sql = """SELECT id,channel_id,meta_json FROM im_messages WHERE tenant_id=? AND sender_type='bot'
                 AND msg_type='pack_approval' AND recalled_at='' AND deleted_at='' AND moderation_status='passed'"""
        args = [self.tid]
        if mids:
            sql += " AND id IN (" + ",".join("?" for _ in mids) + ")"
            args.extend(mids)
        else:
            sql += " AND meta_json LIKE ?"
            args.append("%WAITING_APPROVAL%")
        if lock:
            sql += self.store._pack_for_update
        for row in self.store._fetchall(self.conn, sql, args):
            meta = _loads_dict(row.pop("meta_json"))
            if meta.get("pack_slug") == self.slug and meta.get("is_demo_sample") and meta.get("status") == "WAITING_APPROVAL":
                yield row, meta

    @staticmethod
    def _current(row, meta, item):
        return (
            row["channel_id"] == item.get("im_channel_id") and row["id"] == item.get("im_message_id")
            and item["id"] == meta.get("deliverable_id") and item["revision"] == meta.get("revision")
            and item["payload_hash"] == meta.get("payload_hash")
        )

    def _active_card(self, item):
        mid = item.get("im_message_id")
        return mid and any(self._current(row, meta, item) for row, meta in self._pending_cards([mid]))

    def sync_cards(self, mids=None):
        # 同时处理旧版重复推送、改稿、事实变更、重置以及超出 30 条窗口的历史卡。
        items = {d["id"]: d for d in self.state["deliverables"]}
        for row, meta in self._pending_cards(mids):
            item = items.get(meta.get("deliverable_id"))
            if item and self._current(row, meta, item):
                if item["status"] == "WAITING_APPROVAL":
                    continue
                meta.update({k: item.get(k, "") for k in ("status", "note", "decided_by", "decided_at", "project_deliverable_id")})
            else:
                meta.update(status="INVALIDATED", note="稿件、审批群或体验数据已更新，请查看行业包最新版本")
            label = {"APPROVED": "已批准", "REJECTED": "已驳回"}.get(meta["status"], "已失效")
            content = f"行业包审批{label} · {meta.get('title', '')}（v{meta.get('revision')}）\n{meta.get('note', '')}"
            self.store._exec(
                self.conn, "UPDATE im_messages SET content=?,meta_json=? WHERE id=? AND tenant_id=?",
                (content, json.dumps(meta, ensure_ascii=False), row["id"], self.tid),
            ).close()

    def push(self, item, cid, uid, username):
        if item["status"] != "WAITING_APPROVAL":
            raise conflict("仅待审批版本可推送至 IM")
        validate_demo_deliverable(self.state, item)
        group = self.group(cid, uid, username)
        if item.get("im_channel_id") == cid and self._active_card(item):
            return group
        meta = {k: item.get(k, "") for k in ("title", "sku_id", "revision", "payload_hash", "status", "project_id")}
        meta.update(pack_slug=self.slug, deliverable_id=item["id"], is_demo_sample=True)
        mid = self._send(
            cid, f"📋 行业包待审批交付物 · {item['title']}（v{item['revision']}）\n"
            f"体验样例 · {item.get('sku_name') or item.get('sku_id')} · {item['payload_hash'][:12]}…\n"
            "请先在行业包核对全文，审批结论会同步回写。", meta,
        )
        item.update(im_channel_id=cid, im_message_id=mid)
        item["history"][-1].update(im_channel_id=cid, im_message_id=mid)
        return group

    def decide(self, p, did, body, *, via_im=False):
        item = self.item(did, body.payload_hash)
        if not p.has_perm("approval.decide") or not p.has_perm("task.read"):
            raise err("AUTH_FORBIDDEN", "当前用户没有行业包审批权限")
        if not body.payload_hash or item["status"] != "WAITING_APPROVAL":
            raise conflict("请提交当前待审稿件的版本哈希，已处理版本不可重复审批")
        cid = item.get("im_channel_id")
        if via_im and (not cid or cid != body.channel_id or item.get("im_message_id") != body.message_id):
            raise conflict("审批卡与当前稿件或群聊不匹配")
        if cid:
            self.group(cid, p.user_id, p.username)
            if not self._active_card(item):
                raise conflict("审批卡已失效，请重新推送")
        elif item.get("initiator_id") and p.user_id != item["initiator_id"] and not can_reset(p):
            raise err("AUTH_FORBIDDEN", "稿件尚未发给审批群")
        ok, message = decide_demo_deliverable(
            item, state=self.state, decision=body.decision, decided_by=p.display_name or p.username,
            payload_hash=body.payload_hash, note=body.note,
        )
        if not ok:
            raise conflict(message)
        item["decided_by_id"] = p.user_id
        if item.get("project_id") and item["status"] == "APPROVED":
            source = {k: item.get(k, "") for k in (
                "revision", "payload_hash", "sku_id", "workflow_id", "initiator_id", "decided_by", "decided_by_id",
                "decided_at", "note", "im_channel_id", "im_message_id", "fact_card_snapshot", "generation_mode",
                "metrics_snapshot", "custom_note", "generation",
            )}
            source.update(pack_slug=self.slug, deliverable_id=did, is_demo_sample=True)
            archive = self.store._create_project_deliverable(
                self.conn, item["project_id"], self.tid,
                {"task_id": did, "kind": "pack_output", "title": item["title"], "content": item["content"],
                 "created_by": p.username}, pack_source=source,
            )
            item.update(project_deliverable_id=archive["id"], project_version=archive["version"])
            item["history"][-1].update(project_deliverable_id=archive["id"], project_version=archive["version"])
        if cid:
            verb = "已批准交付" if body.decision == "approve" else "已驳回修改"
            self._send(cid, f"{verb} · {item['title']}（v{item['revision']}）\n审批人 {item['decided_by']}｜{item['note']}")
        return item
