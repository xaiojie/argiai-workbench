import React from "react";
import { ArrowLeft } from "lucide-react";
import { Crumb, type Nav } from "./WayBits";

/* ============================================================
   圈子说明（v8.30）
   平台统一的运营规则只在这里讲一次，不在每个圈子详情重复。
   各圈子自己的加入条件、费用与活动安排由主理人在圈子页设置。
   ============================================================ */

const RULES: { h: string; p?: string; list?: string[] }[] = [
  {
    h: "圈子是什么",
    p: "圈子是按方向、地域或身份聚起来的小组，不是泛论坛。圈内主要发主题讨论、问答、挑战和主理人整理的精华。",
  },
  {
    h: "谁可以建圈",
    p: "在平台有公开作品、课程或活动记录的作者、讲师与机构可以申请。通过后由主理人负责日常维护。",
  },
  {
    h: "加入与退出",
    list: [
      "开放加入的圈子，提交即加入；需审核的圈子由主理人决定。",
      "费用由主理人设置，免费或按周期收费，加入前会在圈子页写清楚。",
      "随时可以退出；已发布的内容保留署名，收费圈子按圈子页写明的退款规则处理。",
    ],
  },
  {
    h: "圈内内容",
    list: [
      "鼓励：真实过程、可复用的方法、带数据的复盘。",
      "不允许：未授权的内部资料、营销刷屏、人身攻击、冒充他人。",
      "主理人可移动、合并或删除不合规内容；处理结果会通知发布者。",
    ],
  },
  {
    h: "主理人职责",
    p: "维护圈规、审核加入、整理精华、回应成员。连续 30 天无人维护的圈子会被降级，成员可以申请接任。",
  },
  {
    h: "费用与退款",
    p: "收费圈子的定价、周期与退款规则由主理人在圈子页写明。平台不代收未写明的费用；对收费有异议可以在消息里向主理人提出。",
  },
  {
    h: "举报与申诉",
    p: "圈内每条内容都可以举报，平台在 3 个工作日内给出处理结果。对处理结果有异议，可在消息里提交申诉。",
  },
];

export function CircleGuide({ onNavigate }: { onNavigate: Nav }) {
  return (
    <div className="way-wrap">
      <div className="way-detail cir-detail" style={{ maxWidth: 760 }}>
        <div className="way-back-row">
          <button type="button" className="way-back" onClick={() => onNavigate("/community/circles")}>
            <ArrowLeft size={15} />
            圈子列表
          </button>
        </div>

        <Crumb
          trail={[{ label: "圈子", route: "/community/circles" }, { label: "圈子说明" }]}
          onNavigate={onNavigate}
        />

        <header className="cir-head">
          <div className="cir-head-main">
            <h1>圈子说明</h1>
            <p className="cir-lead">平台通用规则：怎么加入、圈内怎么发内容、费用与退出。各圈子的具体条件和安排写在圈子页上。</p>
          </div>
        </header>

        <section className="cir-sec">
          {RULES.map((r) => (
            <div key={r.h} className="cir-para">
              <h3>{r.h}</h3>
              {r.p ? <p>{r.p}</p> : null}
              {r.list ? (
                <ul>
                  {r.list.map((li, i) => (
                    <li key={i}>{li}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
