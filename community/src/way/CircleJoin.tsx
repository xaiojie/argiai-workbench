import React from "react";
import { ArrowLeft, ArrowUpRight, CheckCircle2, MessageSquare, Users } from "lucide-react";
import { resolveV2Page } from "../data/v2PageCatalog";
import { circleJoinOf } from "../data/circleJoin";
import { circleStateOf, joinCircle, leaveCircle, type CircleState } from "../data/circleStore";
import { Crumb, type Nav } from "./WayBits";
import { normalize } from "./wayLang";
import { providerLabel } from "../data/dataNature";
import {
  fetchCircleStatusApi,
  getAuthToken,
  joinCircleApi,
  leaveCircleApi,
} from "./workbenchBridge";

/* ============================================================
   圈子加入页（全栈真实持久化版）
   - 独立地址：/community/circles/{slug}/join
   - 开放加入：入库生效并自动拉入 Argi IM 圈子主群
   - 需审核：提交后进入后台运营审核队列，通过后自动拉入 Argi IM 主群并发送通知
   ============================================================ */

export function CircleJoinPage({
  slug,
  onNavigate,
  isLoggedIn = false,
  onLogin,
}: {
  slug: string;
  onNavigate: Nav;
  isLoggedIn?: boolean;
  onLogin?: (hint?: string) => void;
}) {
  const cfgPage = resolveV2Page(`/community/circles/${slug}`);
  const item = cfgPage?.item;
  const cfg = circleJoinOf(slug);
  const [state, setState] = React.useState<CircleState>(() => circleStateOf(slug));
  const [imChannelId, setImChannelId] = React.useState("");
  const [applyNote, setApplyNote] = React.useState("");
  const [schoolName, setSchoolName] = React.useState("");
  const [clubName, setClubName] = React.useState("");
  const [clubRole, setClubRole] = React.useState("社长 / 负责人");
  const [clubProof, setClubProof] = React.useState("");
  const [agree, setAgree] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errMsg, setErrMsg] = React.useState("");
  const isCampusClub = slug === "campus-clubs";

  React.useEffect(() => {
    if (!isLoggedIn && !getAuthToken()) return;
    let alive = true;
    fetchCircleStatusApi(slug)
      .then((res) => {
        if (!alive) return;
        setState(res.state);
        setImChannelId(res.im_channel_id || "");
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [slug, isLoggedIn]);

  if (!item) {
    return (
      <div className="way-wrap">
        <div className="way-detail" style={{ maxWidth: 720 }}>
          <Crumb trail={[{ label: "圈子", route: "/community/circles" }]} onNavigate={onNavigate} />
          <h1 className="entry-title">这个圈子找不到了</h1>
          <p className="article-info">链接可能已过期，回圈子列表看现在开放的圈子。</p>
          <button type="button" className="way-btn way-btn-purple" onClick={() => onNavigate("/community/circles")}>
            回圈子列表
          </button>
        </div>
      </div>
    );
  }

  const submit = async () => {
    if (!isLoggedIn && !getAuthToken()) {
      onLogin?.("登录后即可提交圈子加入申请，审核通过后将自动加入 Argi IM 圈子群");
      return;
    }
    if (isCampusClub) {
      if (!schoolName.trim() || !clubName.trim() || !clubProof.trim()) {
        setErrMsg("高校 AI 社团联盟申请需完整填写高校名称、社团名称及本校证明方式");
        return;
      }
    }
    setBusy(true);
    setErrMsg("");
    const finalNote = isCampusClub
      ? [
          `高校：${schoolName.trim()}`,
          `社团：${clubName.trim()}`,
          `职务：${clubRole.trim() || "社团负责人"}`,
          `证明方式：${clubProof.trim()}`,
          applyNote.trim() ? `补充说明：${applyNote.trim()}` : "",
        ]
          .filter(Boolean)
          .join("｜")
      : applyNote.trim();
    try {
      const res = await joinCircleApi(slug, {
        circle_title: normalize(item.title),
        im_group_title: cfg.imGroup,
        review_mode: cfg.reviewMode,
        apply_note: finalNote,
      });
      setState(res.state);
      setImChannelId(res.im_channel_id || "");
      // 同步更新本地缓存以兼容列表徽标读取
      if (res.state === "member") joinCircle(slug, "open");
      else if (res.state === "pending") joinCircle(slug, "review");
    } catch (e: any) {
      setErrMsg(e?.message || "提交加入失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    setBusy(true);
    setErrMsg("");
    try {
      await leaveCircleApi(slug);
      leaveCircle(slug);
      setState("none");
      setImChannelId("");
    } catch (e: any) {
      setErrMsg(e?.message || "退出失败");
    } finally {
      setBusy(false);
    }
  };

  const imHref = imChannelId
    ? `/im/?channel=${encodeURIComponent(imChannelId)}`
    : `/im/?source_type=circle&source_id=${encodeURIComponent(slug)}&title=${encodeURIComponent(cfg.imGroup)}`;

  return (
    <div className="way-wrap">
      <div className="way-detail cir-detail" style={{ maxWidth: 720 }}>
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate(item.route)}>
            <ArrowLeft size={15} /> 返回圈子
          </button>
        </div>
        <Crumb
          trail={[
            { label: "圈子", route: "/community/circles" },
            { label: normalize(item.title), route: item.route },
            { label: "加入" },
          ]}
          onNavigate={onNavigate}
        />

        <h1 className="cir-join-title">加入「{normalize(item.title)}」</h1>
        <p className="cir-lead">{cfg.what}</p>

        <div className="cir-join">
          <div className="cir-join-fee">
            <span>费用</span>
            <b className={cfg.paid ? "paid" : ""}>{cfg.paid ? cfg.fee : "免费"}</b>
          </div>
          <dl className="cir-rows">
            <div>
              <dt>条件</dt>
              <dd>{cfg.review}</dd>
            </div>
            <div>
              <dt>审核</dt>
              <dd>{cfg.reviewMode === "review" ? "提交后进入后台运营审核，通过后在消息通知并自动入群" : "开放加入，提交即成为成员并自动进入 Argi IM 圈子群"}</dd>
            </div>
            <div>
              <dt>加入后</dt>
              <dd>{cfg.benefits.join("；")}</dd>
            </div>
            <div>
              <dt>圈子群</dt>
              <dd>
                {cfg.reviewMode === "review" ? "审核通过后" : "加入后"}自动进入 Argi IM 群「{cfg.imGroup}」
                {cfg.external ? `；主理人另设 ${cfg.external.channel} 群，入群后可见` : ""}
              </dd>
            </div>
            <div>
              <dt>退出</dt>
              <dd>{cfg.exit}</dd>
            </div>
          </dl>
        </div>

        {errMsg ? <p style={{ color: "var(--w-red)", fontSize: 13 }}>{errMsg}</p> : null}

        {state === "member" ? (
          <div className="cir-sec">
            <h2>已加入</h2>
            <p className="cir-joined">
              <CheckCircle2 size={15} /> 你已是「{normalize(item.title)}」正式成员（已同步入 Argi IM 圈子群）
            </p>
            <div className="cir-group" style={{ marginTop: 12 }}>
              <a
                className="cir-group-row"
                href={imHref}
                style={{ textDecoration: "none", color: "inherit" }}
              >
                <span className="cir-group-ico">
                  <MessageSquare size={16} />
                </span>
                <span className="cir-group-txt">
                  <b>{cfg.imGroup}</b>
                  <span>点击直接在 Argi IM 独立端打开圈子群（含数字员工协作）</span>
                </span>
                <ArrowUpRight size={15} />
              </a>
            </div>
            {cfg.external ? (
              <div className="way-info-box" style={{ marginTop: 12, fontSize: 13 }}>
                <b>外部通知群（仅成员可见）</b>：{cfg.external.channel} · {cfg.external.name}（{cfg.external.how}）
              </div>
            ) : null}
            <div className="cir-join-cta">
              <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(item.route)}>
                回圈子看精华
              </button>
              <button type="button" className="way-btn way-btn-ghost" disabled={busy} onClick={handleLeave}>
                {busy ? "退出中…" : "退出圈子"}
              </button>
              <button type="button" className="way-btn way-btn-primary" onClick={() => onNavigate("/community/circles")}>
                看其他圈子
              </button>
            </div>
          </div>
        ) : state === "pending" ? (
          <div className="cir-sec">
            <h2>申请已提交</h2>
            <p className="cir-joined pending">
              <Users size={15} /> 你的申请已入库，主理人/运营审核通过后将自动拉你进入 Argi IM 圈子群「{cfg.imGroup}」并发送站内通知
            </p>
            <div className="cir-join-cta">
              <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(item.route)}>
                回圈子
              </button>
              <button type="button" className="way-btn way-btn-ghost" disabled={busy} onClick={handleLeave}>
                {busy ? "撤回中…" : "撤回申请"}
              </button>
              <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate("/community/circles")}>
                看其他圈子
              </button>
            </div>
          </div>
        ) : (
          <div className="cir-sec">
            {isCampusClub ? (
              <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
                <label className="ev-field">
                  <span>高校名称 <b style={{ color: "var(--w-red)" }}>*</b></span>
                  <input
                    required
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="如：深圳大学 / 华南理工大学"
                  />
                </label>
                <label className="ev-field">
                  <span>社团全称 <b style={{ color: "var(--w-red)" }}>*</b></span>
                  <input
                    required
                    value={clubName}
                    onChange={(e) => setClubName(e.target.value)}
                    placeholder="如：AI 人工智能创新协会"
                  />
                </label>
                <label className="ev-field">
                  <span>你在社团的职务 / 角色</span>
                  <input
                    value={clubRole}
                    onChange={(e) => setClubRole(e.target.value)}
                    placeholder="如：社长 / 副社长 / 指导老师"
                  />
                </label>
                <label className="ev-field">
                  <span>本校社团证明方式 <b style={{ color: "var(--w-red)" }}>*</b></span>
                  <input
                    required
                    value={clubProof}
                    onChange={(e) => setClubProof(e.target.value)}
                    placeholder="填写社团公众号/官微链接、.edu.cn 邮箱或校方认证说明"
                  />
                </label>
              </div>
            ) : null}
            {cfg.reviewMode === "review" ? (
              <label className="ev-field" style={{ marginBottom: 12 }}>
                <span>{isCampusClub ? "补充说明（选填）" : "自我介绍 / 申请理由（选填）"}</span>
                <textarea
                  rows={3}
                  value={applyNote}
                  onChange={(e) => setApplyNote(e.target.value)}
                  placeholder={isCampusClub ? "可补充本学期计划举办的活动、讲师需求或合作意向" : "简单介绍一下你当前关注的方向或想在圈子里交流的问题"}
                />
              </label>
            ) : null}
            <label className="way-check" style={{ marginTop: 4 }}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>我已读过圈子说明与退出规则{isCampusClub ? "（换届走组织管理权移交，不共享个人账号）" : ""}</span>
            </label>
            <div className="cir-join-cta">
              <button
                type="button"
                className="way-btn way-btn-primary"
                disabled={!agree || busy || (isCampusClub && (!schoolName.trim() || !clubName.trim() || !clubProof.trim()))}
                onClick={submit}
              >
                <Users size={15} />
                {busy ? "正在提交…" : cfg.reviewMode === "review" ? "提交入圈申请" : "加入圈子并进 IM 群"}
              </button>
              <span className="cir-join-fine">主理人 {providerLabel(normalize(item.provider), item)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** 兼容旧调用：是否已提交过加入（待审核或已加入） */
export function readCircleApply(slug: string): boolean {
  return circleStateOf(slug) !== "none";
}
