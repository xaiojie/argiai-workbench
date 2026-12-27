import React from "react";
import { fetchSolutions, withdrawSolution, type SolutionTicket } from "./workbenchBridge";

const labels = { pending: "待受理", processing: "处理中", completed: "已完成", withdrawn: "已撤回" };

export function SolutionTickets({ onLogin }: { onLogin: () => void }) {
  const [page, setPage] = React.useState(0);
  const [revision, reload] = React.useReducer((n: number) => n + 1, 0);
  const [result, setResult] = React.useState<{ items: SolutionTicket[]; has_more: boolean }>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError("");
    setResult(undefined);
    fetchSolutions(page * 20, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult(data); })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err.message || "读取失败，请重试");
        if (err.status === 401) onLogin();
      })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [page, revision, onLogin]);

  async function withdraw(id: string) {
    if (!window.confirm("确认撤回这份申请？受理方将无法再查看本次提交的资料。")) return;
    setBusy(true);
    setError("");
    try {
      const item = await withdrawSolution(id);
      setResult((prev) => prev && { ...prev, items: prev.items.map((t) => t.id === id ? item : t) });
    } catch (err: any) {
      setError(err.message || "撤回失败，请重试");
      if (err.status === 401) onLogin();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="argi-prof-card" aria-label="方案受理">
      <div className="argi-prof-card-head">
        <h2>咨询与方案合作</h2>
        <button type="button" className="way-btn way-btn-ghost" disabled={busy} onClick={reload}>刷新</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!result && busy && <p role="status">正在加载受理记录…</p>}
      {result?.items.length === 0 && <p className="argi-prof-empty">暂无受理记录</p>}
      {result?.items.map((item) => (
        <article key={item.id} style={{ borderTop: "1px solid var(--w-line)", padding: "16px 0", overflowWrap: "anywhere" }}>
          <strong>{item.kind === "consult" ? "方案咨询" : "方案合作"} · {labels[item.status]}</strong>
          <p style={{ fontSize: 13 }}>受理单号 {item.id}</p>
          <p style={{ fontSize: 13, color: "var(--w-txt-2)" }}>提交于 {new Date(item.created_at).toLocaleString()}<br />更新于 {new Date(item.updated_at).toLocaleString()}</p>
          {item.reply && <p style={{ whiteSpace: "pre-wrap" }}>受理方回复　<span translate="no" data-no-i18n="true">{item.reply}</span></p>}
          {["pending", "processing"].includes(item.status) && (
            <button type="button" className="way-btn way-btn-ghost" disabled={busy} onClick={() => withdraw(item.id)}>
              撤回申请
            </button>
          )}
        </article>
      ))}
      {(page > 0 || result?.has_more) && (
        <div className="way-pack-actions">
          <button className="way-btn way-btn-ghost" disabled={busy || page === 0} onClick={() => setPage(page - 1)}>上一页</button>
          <button className="way-btn way-btn-ghost" disabled={busy || !result?.has_more} onClick={() => setPage(page + 1)}>下一页</button>
        </div>
      )}
    </section>
  );
}
