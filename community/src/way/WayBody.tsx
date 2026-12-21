import React from "react";
import { ChevronDown, Compass } from "lucide-react";
import type { DetailBody } from "../data/detailBody";
import type { Nav } from "./WayBits";

/* ============================================================
   详情页正文渲染：导语 + 正文章节 + 参与路径 + 问答
   ============================================================ */

function QA({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="way-faq">
      {items.map((it, i) => (
        <details key={i} className="way-faq-item">
          <summary>
            <span>{it.q}</span>
            <ChevronDown size={16} className="chev" />
          </summary>
          <div className="way-faq-a">{it.a}</div>
        </details>
      ))}
    </div>
  );
}

export function ArticleBody({
  body,
  onNavigate,
  jump,
  hideSteps,
  hideFaq,
}: {
  body: DetailBody;
  onNavigate: Nav;
  /** 正文里可点的下一步，按类型给 */
  jump?: { label: string; route: string }[];
  /** 该模板已有专属步骤版式（workflow / contest）时置 true，避免重复渲染 */
  hideSteps?: boolean;
  /** v8.35：能力资源详情撤通用问答（与资源页无关） */
  hideFaq?: boolean;
}) {
  /* P0-4：正文未就绪时明确说"在整理"，不用通用句冒充正文 */
  if (body.pending) {
    return (
      <div className="way-article">
        <div className="way-pending" role="note">
          <b>这一页的正文还在整理</b>
          <p>{body.pending}。上面的字段与操作现在就能用；正文上线后会在同一个地址更新。</p>
        </div>
        {jump?.length ? (
          <div className="way-jump-row" style={{ marginTop: 18 }}>
            {jump.map((j) => (
              <a
                key={j.route}
                href={j.route}
                className="way-jump"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(j.route);
                }}
              >
                <Compass size={14} />
                {j.label}
              </a>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="way-article">
      {body.lead ? <p className="way-lead">{body.lead}</p> : null}

      {/* P0-2：正文里的「参与步骤」必须渲染。此前 786 条 steps 只有 workflow / contest
          两个模板会显示，其余 15 种模板写了却不渲染（渲染率 5.3%）。 */}
      {!hideSteps && body.steps?.length ? (
        <section className="way-sec way-sec-steps">
          <h2>怎么参与</h2>
          <ul className="way-list-plain num">
            {body.steps.map((s, i) => (
              <li key={i}>
                <span className="idx">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {body.secs.map((s, i) => (
        <section className="way-sec" key={i} id={`way-sec-${i}`}>
          <h2>{s.h}</h2>
          {s.p ? <p>{s.p}</p> : null}
          {s.img && !s.video ? (
            <figure className="way-fig">
              <img src={s.img} alt={s.cap || ""} loading="eager" />
              {s.cap ? <figcaption>{s.cap}</figcaption> : null}
            </figure>
          ) : null}
          {s.video ? (
            <figure className="way-fig">
              <video controls preload="metadata" src={s.video} poster={s.img} />
              {s.cap ? <figcaption>{s.cap}</figcaption> : null}
            </figure>
          ) : null}
          {s.list?.length ? (
            <ul className={`way-list-plain${s.num ? " num" : ""}`}>
              {s.list.map((b, j) => (
                <li key={j}>
                  <span className="idx">{s.num ? j + 1 : "·"}</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {s.table?.length ? (
            <table className="way-spec-table">
              <tbody>
                {s.table.map((r, j) => (
                  <tr key={j}>
                    <th>{r.k}</th>
                    <td>{r.v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </section>
      ))}

      {jump?.length ? (
        <div className="way-jump-row" style={{ marginTop: 18 }}>
          {jump.map((j) => (
            <a
              key={j.route}
              href={j.route}
              className="way-jump"
              onClick={(e) => {
                e.preventDefault();
                onNavigate(j.route);
              }}
            >
              <Compass size={14} />
              {j.label}
            </a>
          ))}
        </div>
      ) : null}

      {!hideFaq && body.faq?.length ? (
        <section className="way-sec">
          <h2>常见问题</h2>
          <QA items={body.faq} />
        </section>
      ) : null}
    </div>
  );
}
