import React from "react";
import { ArrowLeft, ArrowUpRight, CheckCircle2, MessageSquare, Users } from "lucide-react";
import { resolveV2Page } from "../data/v2PageCatalog";
import { circleJoinOf } from "../data/circleJoin";
import { circleStateOf, joinCircle, type CircleState } from "../data/circleStore";
import { Crumb, type Nav } from "./WayBits";
import { normalize } from "./wayLang";
import { providerLabel } from "../data/dataNature";

/* ============================================================
   圈子加入页（v8.30）
   - 独立地址：/community/circles/{slug}/join
   - 费用与条件按该圈子配置展示，不能「任选免费加入」
   - 开放加入：提交即加入，并自动进入 Argi IM 圈子群
   - 需审核：提交后待主理人处理，通过后再进群
   ============================================================ */

export function CircleJoinPage({ slug, onNavigate }: { slug: string; onNavigate: Nav }) {
  const cfgPage = resolveV2Page(`/community/circles/${slug}`);
  const item = cfgPage?.item;
  const cfg = circleJoinOf(slug);
  const [state, setState] = React.useState<CircleState>(() => circleStateOf(slug));
  const [agree, setAgree] = React.useState(false);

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

  const submit = () => setState(joinCircle(slug, cfg.reviewMode));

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
              <dd>{cfg.reviewMode === "review" ? "提交后由主理人审核，结果在消息里通知" : "开放加入，提交即加入"}</dd>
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

        {state === "member" ? (
          <div className="cir-sec">
            <h2>已加入</h2>
            <p className="cir-joined">
              <CheckCircle2 size={15} /> 你已是「{normalize(item.title)}」成员
            </p>
            <div className="cir-group" style={{ marginTop: 12 }}>
              <a
                className="cir-group-row"
                href={`/im/?source_type=circle&source_id=${encodeURIComponent(slug)}&title=${encodeURIComponent(cfg.imGroup)}`}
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
            <div className="cir-join-cta">
              <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(item.route)}>
                回圈子看精华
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
              <Users size={15} /> 主理人审核后会通知你，通过后自动进入圈子群「{cfg.imGroup}」
            </p>
            <div className="cir-join-cta">
              <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate(item.route)}>
                回圈子
              </button>
              <button type="button" className="way-btn way-btn-ghost" onClick={() => onNavigate("/community/circles")}>
                看其他圈子
              </button>
            </div>
          </div>
        ) : (
          <div className="cir-sec">
            <label className="way-check" style={{ marginTop: 4 }}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>我已读过圈子说明与退出规则</span>
            </label>
            <div className="cir-join-cta">
              <button type="button" className="way-btn way-btn-primary" disabled={!agree} onClick={submit}>
                <Users size={15} />
                {cfg.reviewMode === "review" ? "提交申请" : "加入圈子"}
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
