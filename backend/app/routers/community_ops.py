"""阿吉社区真实业务运营 API（活动报名、圈子申请/审核/自动入 Argi IM 群、主理人私信、投稿/表单审核与发布）。"""
from __future__ import annotations

import re
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, Field

from app.core.container import Container
from app.core.errors import err
from app.core.rbac import Principal
from app.routers.deps import get_client_ip, get_container, get_principal, require_perm, resolve_admin_scope_tenant
from app.store import community_ops as ops
from app.store.sqlite_store import utcnow

router = APIRouter(tags=["阿吉社区真实业务运营"])


def _no_store(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


def _sync_profile_enrollment(ctn: Container, principal: Principal, *, route: str, title: str, kind: str, note: str, remove: bool = False) -> None:
    group = f"user_enrollments:{principal.tenant_id}:{principal.user_id}"
    raw = ctn.store.get_settings(group).get("items")
    items = [dict(x) for x in raw if isinstance(x, dict) and x.get("route")] if isinstance(raw, list) else []
    items = [it for it in items if it.get("route") != route]
    if not remove:
        items.insert(0, {
            "route": route,
            "title": title[:80],
            "kind": kind[:24],
            "note": note[:120],
            "state": "已报名",
            "created_at": utcnow(),
        })
    ctn.store.set_setting(group, "items", items[:200])


def _parse_price_fen(price_text: str) -> int:
    m = re.search(r"(\d+(?:\.\d{1,2})?)", price_text or "")
    if not m:
        return 0
    return int(round(float(m.group(1)) * 100))


def _infer_submission_category(route: str) -> str:
    r = (route or "").lower()
    if "/knowledge/submit" in r:
        return "knowledge"
    if "/events/apply" in r:
        return "event_apply"
    if "/circles/apply" in r:
        return "circle_apply"
    if "/instructors/apply" in r or "/learning/partner" in r:
        return "instructor_apply"
    if "/datasets/publish" in r:
        return "dataset"
    if "/opportunities/" in r:
        return "opportunity"
    if "/opc/join" in r:
        return "opc"
    if "/co-creation/" in r:
        return "co_creation"
    if "/competitions/" in r:
        return "competition"
    return "other"


# -------------------- Pydantic Bodies --------------------

class EventRegisterBody(BaseModel):
    event_route: str = Field(..., min_length=1, max_length=240)
    event_title: str = Field(..., min_length=1, max_length=200)
    event_when: str = Field(default="", max_length=120)
    event_where: str = Field(default="", max_length=160)
    fee_kind: Literal["free", "paid"] = "free"
    price_text: str = Field(default="", max_length=64)
    pay_channel: Literal["free", "wechat", "alipay", "mock"] = "free"
    attendee_name: str = Field(..., min_length=1, max_length=120)
    attendee_phone: str = Field(..., min_length=5, max_length=64)
    note: str = Field(default="", max_length=1000)


class AdminEventPatchBody(BaseModel):
    status: Literal["checked_in", "cancelled"]


class CircleJoinBody(BaseModel):
    circle_title: str = Field(default="", max_length=200)
    im_group_title: str = Field(default="", max_length=200)
    review_mode: Literal["open", "review"] = "open"
    apply_note: str = Field(default="", max_length=1000)


class CircleDmBody(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class AdminCircleDecideBody(BaseModel):
    decision: Literal["approve", "reject", "remove"]
    review_note: str = Field(default="", max_length=500)


class SubmissionCreateBody(BaseModel):
    form_route: str = Field(..., min_length=1, max_length=240)
    title: str = Field(default="", max_length=200)
    details: dict[str, Any] = Field(default_factory=dict)
    consent: bool = True


class AdminSubmissionDecideBody(BaseModel):
    decision: Literal["approve", "reject"]
    review_note: str = Field(default="", max_length=1000)
    publish_to_cms: bool = False
    cms_module: str = Field(default="community", max_length=32)


# ============================================================
# 1. 活动报名（Public counts + Authenticated + Admin）
# ============================================================

@router.get("/api/community/events/counts")
def public_event_counts(ctn: Container = Depends(get_container)):
    return {"counts": ops.count_event_registrations_by_route(ctn.store)}


@router.post("/api/community/events/register", dependencies=[Depends(_no_store)])
def register_community_event(
    body: EventRegisterBody,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    phone = body.attendee_phone.strip()
    if not re.fullmatch(r"(?:\+?86[- ]?)?1[3-9][0-9]{9}|[0-9+\-\s]{6,20}", phone):
        raise err("CONFIG_INVALID", "请填写有效的联系电话或手机号")

    amount_fen = _parse_price_fen(body.price_text) if body.fee_kind == "paid" else 0
    if body.fee_kind == "paid" and amount_fen > 0:
        bcfg = ctn.store.get_settings("billing_config") or {}
        mock_ok = bool(bcfg.get("mock_pay_enabled", True))
        pay_ch = body.pay_channel if body.pay_channel != "free" else "mock"
        payment_status = "paid_mock" if mock_ok else "pending_offline"
    else:
        pay_ch = "free"
        payment_status = "free"

    item = ops.register_event(
        ctn.store,
        principal,
        event_route=body.event_route,
        event_title=body.event_title,
        event_when=body.event_when,
        event_where=body.event_where,
        fee_kind=body.fee_kind,
        price_text=body.price_text or ("免费" if body.fee_kind == "free" else ""),
        amount_fen=amount_fen,
        pay_channel=pay_ch,
        payment_status=payment_status,
        attendee_name=body.attendee_name.strip(),
        attendee_phone=phone,
        note=body.note.strip(),
    )
    _sync_profile_enrollment(
        ctn,
        principal,
        route=item["event_route"],
        title=item["event_title"],
        kind="活动",
        note=f"票号 {item['ticket_code']} · {item['event_when'] or '待定'}",
    )
    ctn.store.create_notification(
        tenant_id=principal.tenant_id,
        title=f"活动报名已确认 · {item['event_title']}",
        body=f"凭证票号：{item['ticket_code']}｜时间：{item['event_when'] or '详见活动页'}｜地点：{item['event_where'] or '详见活动页'}",
        kind="event",
        link=item["event_route"],
        user_id=principal.user_id,
    )
    ctn.record_audit(
        principal,
        action="community.event.register",
        target_type="event",
        target_id=item["id"],
        summary=f"报名活动 {item['event_title']} ({item['ticket_code']})",
        ip=get_client_ip(request),
    )
    counts = ops.count_event_registrations_by_route(ctn.store)
    return {"item": item, "joined_count": counts.get(item["event_route"], 1)}


@router.get("/api/community/events/registrations", dependencies=[Depends(_no_store)])
def my_event_registrations(
    event_route: str = "",
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = ops.list_event_registrations(
        ctn.store,
        tenant_id=principal.tenant_id,
        user_id=principal.user_id,
        event_route=event_route,
    )
    counts = ops.count_event_registrations_by_route(ctn.store)
    return {
        "items": items,
        "total": len(items),
        "joined_count": counts.get(event_route.strip(), 0) if event_route.strip() else None,
    }


@router.post("/api/community/events/registrations/{reg_id}/cancel", dependencies=[Depends(_no_store)])
def cancel_my_event_registration(
    reg_id: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    item = ops.update_event_registration_status(
        ctn.store,
        reg_id=reg_id,
        tenant_id=principal.tenant_id,
        owner_user_id=principal.user_id,
        status="cancelled",
    )
    _sync_profile_enrollment(ctn, principal, route=item["event_route"], title=item["event_title"], kind="活动", note="", remove=True)
    return {"item": item}


@router.get("/api/admin/community-ops/events", dependencies=[Depends(_no_store)])
def admin_list_event_registrations(
    request: Request,
    status: str = "",
    event_route: str = "",
    limit: int = Query(default=100, ge=1, le=300),
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal)
    items = ops.list_event_registrations(ctn.store, tenant_id=scope, user_id=None, event_route=event_route, status=status, limit=limit)
    return {"items": items, "total": len(items)}


@router.patch("/api/admin/community-ops/events/{reg_id}", dependencies=[Depends(_no_store)])
def admin_update_event_registration(
    reg_id: str,
    body: AdminEventPatchBody,
    request: Request,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal)
    item = ops.update_event_registration_status(
        ctn.store,
        reg_id=reg_id,
        tenant_id=scope,
        owner_user_id=None,
        status=body.status,
    )
    ctn.record_audit(
        principal,
        action=f"admin.community.event.{body.status}",
        target_type="event_registration",
        target_id=reg_id,
        summary=f"活动报名状态更新为 {body.status}",
        ip=get_client_ip(request),
    )
    return {"item": item}


# ============================================================
# 2. 圈子申请、审核、成员管理 + 自动入 Argi IM 主群 + 主理人私信
# ============================================================

def _enroll_user_in_circle_im_group(
    ctn: Container,
    *,
    tenant_id: str,
    user_id: str,
    username: str,
    circle_slug: str,
    im_group_title: str,
) -> str:
    """将已通过审核/开放加入的圈子成员自动加入对应 Argi IM 主群，返回 channel_id。"""
    if not ctn.is_feature_enabled(tenant_id, "im_group_chat"):
        return ""
    try:
        ch = ctn.store.find_or_create_community_channel(
            tenant_id=tenant_id,
            source_object_type="circle",
            source_object_id=circle_slug,
            name=im_group_title or f"{circle_slug} 圈子群",
            creator_username=username,
            user_id=user_id,
            external_notice=None,
        )
        return str(ch.get("id") or "")
    except Exception:
        return ""


@router.get("/api/community/circles/counts")
def public_circle_counts(ctn: Container = Depends(get_container)):
    return {"counts": ops.count_circle_members_by_slug(ctn.store)}


@router.get("/api/community/circles/my", dependencies=[Depends(_no_store)])
def my_circles(
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = ops.list_circle_memberships(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id)
    return {"items": items, "total": len(items)}


@router.get("/api/community/circles/{slug}/status", dependencies=[Depends(_no_store)])
def get_circle_status(
    slug: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    mem = ops.get_circle_membership(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id, circle_slug=slug)
    dms = ops.list_circle_dms(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id, circle_slug=slug)
    counts = ops.count_circle_members_by_slug(ctn.store)
    state = str(mem["status"]) if mem and mem["status"] in ("member", "pending") else "none"
    user_dm_sent = sum(1 for m in dms if m.get("sender_role") == "user")
    return {
        "slug": slug,
        "state": state,
        "membership": mem,
        "member_count": counts.get(slug, 0),
        "im_channel_id": (mem or {}).get("im_channel_id") or "",
        "dms": dms,
        "dm_free_limit": 3,
        "dm_remaining": None if state == "member" else max(0, 3 - user_dm_sent),
    }


@router.post("/api/community/circles/{slug}/join", dependencies=[Depends(_no_store)])
def join_circle_api(
    slug: str,
    body: CircleJoinBody,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    clean_slug = slug.strip()[:120]
    if not clean_slug or not re.fullmatch(r"[a-zA-Z0-9._-]+", clean_slug):
        raise err("CONFIG_INVALID", "圈子标识不合法")

    group_title = body.im_group_title.strip() or (f"{body.circle_title.strip()} · 圈子群" if body.circle_title.strip() else f"{clean_slug} 圈子群")
    mem = ops.join_circle_record(
        ctn.store,
        principal,
        circle_slug=clean_slug,
        circle_title=body.circle_title.strip() or clean_slug,
        im_group_title=group_title,
        review_mode=body.review_mode,
        apply_note=body.apply_note.strip(),
    )
    im_channel_id = mem.get("im_channel_id") or ""
    if mem["status"] == "member":
        cid = _enroll_user_in_circle_im_group(
            ctn,
            tenant_id=principal.tenant_id,
            user_id=principal.user_id,
            username=principal.username,
            circle_slug=clean_slug,
            im_group_title=group_title,
        )
        if cid:
            mem = ops.set_circle_im_channel(ctn.store, mem["id"], cid) or mem
            im_channel_id = cid
        ctn.store.create_notification(
            tenant_id=principal.tenant_id,
            title=f"已加入圈子「{mem['circle_title']}」",
            body=f"你已自动加入 Argi IM 圈子群「{group_title}」，随时可在 Argi IM 中互动协作。",
            kind="circle",
            link=f"/im/?source_type=circle&source_id={clean_slug}",
            user_id=principal.user_id,
        )
    else:
        ctn.store.create_notification(
            tenant_id=principal.tenant_id,
            title=f"新圈子加入申请 · {mem['circle_title']}",
            body=f"{principal.display_name or principal.username} 申请加入圈子「{mem['circle_title']}」：{body.apply_note.strip()[:120] or '无附加说明'}",
            kind="circle_review",
            link="",
            user_id="",
        )

    ctn.record_audit(
        principal,
        action="community.circle.join",
        target_type="circle",
        target_id=clean_slug,
        summary=f"加入/申请圈子 {clean_slug} -> {mem['status']}",
        ip=get_client_ip(request),
    )
    counts = ops.count_circle_members_by_slug(ctn.store)
    return {
        "state": mem["status"] if mem["status"] in ("member", "pending") else "none",
        "membership": mem,
        "im_channel_id": im_channel_id,
        "member_count": counts.get(clean_slug, 0),
    }


@router.post("/api/community/circles/{slug}/leave", dependencies=[Depends(_no_store)])
def leave_circle_api(
    slug: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    mem = ops.leave_circle_record(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id, circle_slug=slug)
    if mem.get("im_channel_id"):
        try:
            ctn.store.remove_channel_member(mem["im_channel_id"], "user", principal.user_id)
        except Exception:
            pass
    return {"state": "none", "membership": mem}


@router.get("/api/community/circles/{slug}/dms", dependencies=[Depends(_no_store)])
def list_circle_dms_api(
    slug: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    dms = ops.list_circle_dms(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id, circle_slug=slug)
    mem = ops.get_circle_membership(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id, circle_slug=slug)
    is_member = bool(mem and mem.get("status") == "member")
    sent = sum(1 for m in dms if m.get("sender_role") == "user")
    return {"items": dms, "remaining": None if is_member else max(0, 3 - sent), "is_member": is_member}


@router.post("/api/community/circles/{slug}/dms", dependencies=[Depends(_no_store)])
def send_circle_dm_api(
    slug: str,
    body: CircleDmBody,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    msg = ops.add_circle_dm(ctn.store, principal, circle_slug=slug, content=body.content, free_limit=3)
    dms = ops.list_circle_dms(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id, circle_slug=slug)
    mem = ops.get_circle_membership(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id, circle_slug=slug)
    is_member = bool(mem and mem.get("status") == "member")
    sent = sum(1 for m in dms if m.get("sender_role") == "user")
    return {"item": msg, "items": dms, "remaining": None if is_member else max(0, 3 - sent)}


@router.get("/api/admin/community-ops/circles", dependencies=[Depends(_no_store)])
def admin_list_circle_memberships(
    request: Request,
    status: str = "",
    circle_slug: str = "",
    limit: int = Query(default=150, ge=1, le=300),
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal)
    items = ops.list_circle_memberships(ctn.store, tenant_id=scope, user_id=None, circle_slug=circle_slug, status=status, limit=limit)
    return {"items": items, "total": len(items)}


@router.post("/api/admin/community-ops/circles/{membership_id}/decide", dependencies=[Depends(_no_store)])
def admin_decide_circle_membership(
    membership_id: str,
    body: AdminCircleDecideBody,
    request: Request,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal)
    mem = ops.decide_circle_membership(
        ctn.store,
        membership_id=membership_id,
        tenant_id=scope,
        reviewer=principal,
        decision=body.decision,
        review_note=body.review_note,
    )
    if body.decision == "approve":
        cid = _enroll_user_in_circle_im_group(
            ctn,
            tenant_id=mem["tenant_id"],
            user_id=mem["user_id"],
            username=mem["username"],
            circle_slug=mem["circle_slug"],
            im_group_title=mem["im_group_title"] or f"{mem['circle_title']} · 圈子群",
        )
        if cid:
            mem = ops.set_circle_im_channel(ctn.store, mem["id"], cid) or mem
        ctn.store.create_notification(
            tenant_id=mem["tenant_id"],
            title=f"圈子审核已通过 · {mem['circle_title']}",
            body=f"你已正式加入「{mem['circle_title']}」并自动拉入 Argi IM 圈子群。{('审核说明：' + body.review_note) if body.review_note else ''}",
            kind="circle",
            link=f"/im/?source_type=circle&source_id={mem['circle_slug']}",
            user_id=mem["user_id"],
        )
    elif body.decision == "reject":
        ctn.store.create_notification(
            tenant_id=mem["tenant_id"],
            title=f"圈子加入申请未通过 · {mem['circle_title']}",
            body=body.review_note or "暂未符合本期入圈要求，可补充资料后再次申请。",
            kind="circle",
            link=f"/community/circles/{mem['circle_slug']}",
            user_id=mem["user_id"],
        )
    elif body.decision == "remove" and mem.get("im_channel_id"):
        try:
            ctn.store.remove_channel_member(mem["im_channel_id"], "user", mem["user_id"])
        except Exception:
            pass

    ctn.record_audit(
        principal,
        action=f"admin.community.circle.{body.decision}",
        target_type="circle_membership",
        target_id=membership_id,
        summary=f"圈子成员审核 {mem['circle_slug']} / {mem['username']} -> {mem['status']}",
        ip=get_client_ip(request),
    )
    return {"item": mem}


# ============================================================
# 3. 社区投稿 / 表单申请与审核入库 CMS（Submissions）
# ============================================================

@router.post("/api/community/submissions", dependencies=[Depends(_no_store)])
def create_community_submission(
    body: SubmissionCreateBody,
    request: Request,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    if not body.consent:
        raise err("CONFIG_INVALID", "请先勾选同意提交说明")
    cleaned: dict[str, str] = {}
    for k, v in (body.details or {}).items():
        ks = str(k).strip()[:64]
        vs = str(v if v is not None else "").strip()[:4000]
        if ks and vs:
            cleaned[ks] = vs
    if not cleaned:
        raise err("CONFIG_INVALID", "请填写提交内容")
    cat = _infer_submission_category(body.form_route)
    title = (
        body.title.strip()
        or cleaned.get("title")
        or cleaned.get("topic")
        or cleaned.get("theme")
        or cleaned.get("project")
        or cleaned.get("scene")
        or cleaned.get("name")
        or body.form_route
    )[:200]
    item = ops.create_submission(
        ctn.store,
        principal,
        form_route=body.form_route,
        category=cat,
        title=title,
        details=cleaned,
    )
    ctn.record_audit(
        principal,
        action="community.submission.create",
        target_type="community_submission",
        target_id=item["id"],
        summary=f"社区提交 [{cat}] {title[:60]}",
        ip=get_client_ip(request),
    )
    return {"item": item}


@router.get("/api/community/submissions", dependencies=[Depends(_no_store)])
def list_my_submissions(
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    items = ops.list_submissions(ctn.store, tenant_id=principal.tenant_id, user_id=principal.user_id)
    return {"items": items, "total": len(items)}


@router.post("/api/community/submissions/{sub_id}/withdraw", dependencies=[Depends(_no_store)])
def withdraw_my_submission(
    sub_id: str,
    principal: Principal = Depends(get_principal),
    ctn: Container = Depends(get_container),
):
    item = ops.withdraw_submission(ctn.store, sub_id=sub_id, owner=principal)
    return {"item": item}


@router.get("/api/admin/community-ops/submissions", dependencies=[Depends(_no_store)])
def admin_list_submissions(
    request: Request,
    status: str = "",
    category: str = "",
    limit: int = Query(default=100, ge=1, le=300),
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal)
    items = ops.list_submissions(ctn.store, tenant_id=scope, user_id=None, status=status, category=category, limit=limit)
    return {"items": items, "total": len(items)}


@router.post("/api/admin/community-ops/submissions/{sub_id}/decide", dependencies=[Depends(_no_store)])
def admin_decide_submission(
    sub_id: str,
    body: AdminSubmissionDecideBody,
    request: Request,
    principal: Principal = Depends(require_perm("admin.access")),
    ctn: Container = Depends(get_container),
):
    scope = resolve_admin_scope_tenant(request, principal)
    existing_list = ops.list_submissions(ctn.store, tenant_id=scope, limit=300)
    existing = next((x for x in existing_list if x["id"] == sub_id), None)
    if not existing:
        raise err("NOT_FOUND", "投稿/申请记录不存在")

    published_cms_id = ""
    if body.decision == "approve" and body.publish_to_cms:
        details = existing.get("details") or {}
        raw_body = details.get("body") or details.get("intro") or details.get("plan") or details.get("content") or ""
        author = details.get("credit") or details.get("host") or details.get("provider") or details.get("name") or existing["username"]
        cms_mod = body.cms_module if body.cms_module in ("community", "learning", "capabilities", "creation", "hardware") else "community"
        cms_item = ctn.store.create_community_content(
            module=cms_mod,
            kind="知识投稿" if existing["category"] == "knowledge" else "社区发布",
            title=existing["title"],
            summary=(raw_body[:160] or existing["title"]),
            body=raw_body or existing["title"],
            body_format="markdown",
            tags=[existing["category"], "社区共创"],
            status="published",
            author=str(author)[:64],
            section_route="/community/knowledge" if existing["category"] == "knowledge" else f"/{cms_mod}",
        )
        published_cms_id = str(cms_item.get("id") or "")

    item = ops.decide_submission(
        ctn.store,
        sub_id=sub_id,
        tenant_id=scope,
        reviewer=principal,
        decision=body.decision,
        review_note=body.review_note,
        published_cms_id=published_cms_id,
    )
    ctn.store.create_notification(
        tenant_id=item["tenant_id"],
        title=f"社区提交审核{'已通过' if body.decision == 'approve' else '未通过'} · {item['title'][:40]}",
        body=(f"已发布至社区内容中心（{published_cms_id}）。" if published_cms_id else "") + (body.review_note or ""),
        kind="community_submission",
        link=f"/article/{published_cms_id}" if published_cms_id else "/profile/favorites",
        user_id=item["user_id"],
    )
    ctn.record_audit(
        principal,
        action=f"admin.community.submission.{body.decision}",
        target_type="community_submission",
        target_id=sub_id,
        summary=f"社区投稿审核 {item['title'][:50]} -> {item['status']}",
        ip=get_client_ip(request),
    )
    return {"item": item, "published_cms_id": published_cms_id}
