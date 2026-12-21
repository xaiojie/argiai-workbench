import React from "react";
import {
  CalendarDays,
  Check,
  ImagePlus,
  LayoutTemplate,
  Link2,
  MapPin,
  Play,
  Save,
  Ticket,
  Users,
} from "lucide-react";
import { Crumb, type Nav } from "./WayBits";

/* =============================================================
   活动后台（原型）
   组织者创建活动的工作台：基本信息 + 两种版式模板 + 回放设置。
   这是 UI 原型：保存、上传与发布都还没有接通后台，见交付说明。
   ============================================================= */

type FeeMode = "free" | "paid";
type Layout = "standard" | "poster";
type ReplayMode = "none" | "upload" | "external";

function Choice({
  on,
  onClick,
  title,
  desc,
  icon,
}: {
  on: boolean;
  onClick: () => void;
  title: string;
  desc: string;
  icon: React.ReactNode;
}) {
  return (
    <button type="button" className={`ev-st-choice${on ? " on" : ""}`} aria-pressed={on} onClick={onClick}>
      <span className="ev-st-choice-ico">{icon}</span>
      <span className="ev-st-choice-txt">
        <b>{title}</b>
        <span>{desc}</span>
      </span>
      {on ? (
        <span className="ev-st-choice-check">
          <Check size={13} />
        </span>
      ) : null}
    </button>
  );
}

export function EventStudio({ onNavigate }: { onNavigate: Nav }) {
  const [title, setTitle] = React.useState("");
  const [when, setWhen] = React.useState("");
  const [where, setWhere] = React.useState("");
  const [seats, setSeats] = React.useState("60");
  const [fee, setFee] = React.useState<FeeMode>("free");
  const [price, setPrice] = React.useState("");
  const [layout, setLayout] = React.useState<Layout>("standard");
  const [replay, setReplay] = React.useState<ReplayMode>("none");
  const [posterName, setPosterName] = React.useState("");
  const [saved, setSaved] = React.useState(false);

  const canSave = title.trim().length > 0 && when.trim().length > 0;

  return (
    <div className="way-wrap">
      <div className="way-detail ev-st">
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/community/events")}>
            ← 返回活动
          </button>
          <span className="way-back-hint">活动</span>
        </div>
        <Crumb
          trail={[
            { label: "阿吉社区", route: "/" },
            { label: "活动", route: "/community/events" },
            { label: "活动后台" },
          ]}
          onNavigate={onNavigate}
        />

        <div className="ev-st-head">
          <div>
            <h1>办一场活动</h1>
            <p>填好基本信息，选一个版式，发布后进入活动列表。</p>
          </div>
          <button
            type="button"
            className="way-btn way-btn-primary"
            disabled={!canSave}
            style={{ opacity: canSave ? 1 : 0.45 }}
            onClick={() => {
              setSaved(true);
              window.setTimeout(() => setSaved(false), 2400);
            }}
          >
            <Save size={15} />
            保存草稿
          </button>
        </div>
        {saved ? <div className="ev-st-saved">草稿已保存，发布前可以继续修改。</div> : null}

        <section className="ev-st-sec">
          <h2>基本信息</h2>
          <div className="ev-st-grid">
            <label className="ev-field">
              <span>
                活动名称 <i>*</i>
              </span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：AI 产品夜 · 第 13 期" />
            </label>
            <label className="ev-field">
              <span>
                时间 <i>*</i>
              </span>
              <input value={when} onChange={(e) => setWhen(e.target.value)} placeholder="例如：11 月 28 日（周五）19:30" />
            </label>
            <label className="ev-field">
              <span>
                <MapPin size={13} style={{ verticalAlign: "-1.5px" }} /> 地点
              </span>
              <input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="线下填地址，线上填平台" />
            </label>
            <label className="ev-field">
              <span>
                <Users size={13} style={{ verticalAlign: "-1.5px" }} /> 名额
              </span>
              <input value={seats} onChange={(e) => setSeats(e.target.value)} inputMode="numeric" />
            </label>
          </div>

          <div className="ev-st-sub">
            <Ticket size={14} /> 费用
          </div>
          <div className="ev-st-row">
            <Choice on={fee === "free"} onClick={() => setFee("free")} title="免费" desc="报名即可参加" icon={<Ticket size={16} />} />
            <Choice
              on={fee === "paid"}
              onClick={() => setFee("paid")}
              title="收费"
              desc="报名后先支付再锁定名额"
              icon={<Ticket size={16} />}
            />
            {fee === "paid" ? (
              <label className="ev-field inline">
                <span>价格（元）</span>
                <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="680" />
              </label>
            ) : null}
          </div>
        </section>

        <section className="ev-st-sec">
          <h2>
            <LayoutTemplate size={17} style={{ verticalAlign: "-3px", marginRight: 6 }} />
            版式模板
          </h2>
          <div className="ev-st-row">
            <Choice
              on={layout === "standard"}
              onClick={() => setLayout("standard")}
              title="标准模板"
              desc="结构化页面：活动内容、参与方式、报名与回放分块呈现"
              icon={<CalendarDays size={16} />}
            />
            <Choice
              on={layout === "poster"}
              onClick={() => setLayout("poster")}
              title="海报式"
              desc="上传自制图文海报作为主体，只保留报名与回放入口"
              icon={<ImagePlus size={16} />}
            />
          </div>

          {layout === "poster" ? (
            <div className="ev-st-poster">
              <label className="ev-st-upload">
                <ImagePlus size={15} />
                {posterName ? `已选：${posterName}` : "上传海报图（支持 JPG / PNG，建议 3:4）"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPosterName(e.target.files?.[0]?.name ?? "")}
                />
              </label>
              <p className="ev-st-fine">海报上传后作为页面主体展示；名称、时间、地点仍会写在海报上方，便于检索。</p>
            </div>
          ) : null}
        </section>

        <section className="ev-st-sec">
          <h2>
            <Play size={16} style={{ verticalAlign: "-3px", marginRight: 6 }} />
            回放设置
          </h2>
          <div className="ev-st-row">
            <Choice on={replay === "none"} onClick={() => setReplay("none")} title="不设回放" desc="页面显示「本期不设回放」" icon={<Play size={16} />} />
            <Choice
              on={replay === "upload"}
              onClick={() => setReplay("upload")}
              title="上传视频"
              desc="上传后支持页面内直接播放"
              icon={<Play size={16} />}
            />
            <Choice
              on={replay === "external"}
              onClick={() => setReplay("external")}
              title="外部链接"
              desc="填外部播放页地址，页面内跳转过去观看"
              icon={<Link2 size={16} />}
            />
          </div>
          {replay === "upload" ? (
            <div className="ev-st-poster">
              <label className="ev-st-upload">
                <Play size={15} />
                上传回放视频（MP4，单文件 ≤ 2GB）
                <input type="file" accept="video/*" />
              </label>
            </div>
          ) : null}
          {replay === "external" ? (
            <div className="ev-st-poster">
              <label className="ev-field">
                <span>播放页地址</span>
                <input placeholder="https://…" />
              </label>
              <p className="ev-st-fine">无法内嵌播放的平台会直接跳转；支持内嵌的会直接在页面里播放。</p>
            </div>
          ) : null}
        </section>

        {/* 预览 */}
        <section className="ev-st-sec">
          <h2>发布后长这样</h2>
          {layout === "standard" ? (
            <div className="ev-st-prev">
              <div className="ev-st-prev-head">
                <b>{title || "活动名称"}</b>
                <span className="way-tag">{fee === "paid" ? `${price || "—"} 元` : "免费"}</span>
              </div>
              <div className="ev-facts">
                <span>
                  <CalendarDays size={13} /> {when || "时间"}
                </span>
                <span>
                  <MapPin size={13} /> {where || "地点"}
                </span>
                <span>
                  <Users size={13} /> 名额 {seats || "—"}
                </span>
              </div>
              <div className="ev-st-prev-sec">活动内容</div>
              <div className="ev-st-prev-sec">参与方式 · 我要报名</div>
              <div className="ev-st-prev-sec">{replay === "none" ? "回放 · 本期不设回放" : "回放 · 观看入口"}</div>
            </div>
          ) : (
            <div className="ev-st-prev poster">
              <div className="ev-st-prev-head">
                <b>{title || "活动名称"}</b>
                <span className="way-tag">{fee === "paid" ? `${price || "—"} 元` : "免费"}</span>
              </div>
              <div className="ev-st-prev-poster">{posterName ? `海报图：${posterName}` : "组织者上传的海报图显示在这里"}</div>
              <div className="ev-st-prev-bar">
                {fee === "paid" ? `${price || "—"} 元 · 我要报名` : "免费 · 我要报名"}
                {replay !== "none" ? " ｜ 看回放" : ""}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
