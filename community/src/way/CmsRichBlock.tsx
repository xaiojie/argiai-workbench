import React from "react";
import { ArrowUpRight, BookmarkPlus, Bot, Check, Sparkles } from "lucide-react";
import type { V2Module } from "../data/v2PageCatalog";
import { fetchCmsContentByRoute, getAuthToken, saveArticleToPersonalKb, workbenchUrl, type PublicCmsItem } from "./workbenchBridge";
import { toRenderableHtml } from "./cmsCatalog";

/**
 * 按路由拉取后端 MySQL CMS 富文本正文（支持全站 5 大板块所有文章与专页实时覆写）。
 */
export function useCmsByRoute(route: string, enabled = true): PublicCmsItem | null {
  const [data, setData] = React.useState<PublicCmsItem | null>(null);

  React.useEffect(() => {
    let alive = true;
    setData(null);
    if (!enabled || !route) return;
    fetchCmsContentByRoute(route)
      .then((res) => {
        if (alive && res) setData(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [route, enabled]);

  return data;
}

const CTA_BY_MODULE: Record<
  string,
  { badge: string; heading: string; desc: string; primaryLabel: string; askTemplate: (title: string) => string; secondaryTab?: string; secondaryLabel?: string }
> = {
  capabilities: {
    badge: "ArgiAI 智能工作台 · 实战联动",
    heading: "把这篇文章的能力直接带进工作台动手试",
    desc: "一键带着当前工具/工作流/模型主题进入工作台，让 Argi 帮你生成可运行方案、测试提示词或接入技能。",
    primaryLabel: "在工作台实战演练",
    askTemplate: (t) => `我刚读完《${t}》，请帮我拆解可立即落地的实操步骤，并给出一个最小可验证示例。`,
    secondaryTab: "brain",
    secondaryLabel: "打开我的知识库",
  },
  hardware: {
    badge: "ArgiAI 硬件工程助理",
    heading: "硬件选型、ROS 2 环境与二开排错直接问 Argi",
    desc: "把你的预算、场地条件或报错日志发给工作台助理，快速获取针对性评估清单与调试命令。",
    primaryLabel: "向 Argi 咨询二开方案",
    askTemplate: (t) => `针对《${t}》，请帮我列出一份立项/环境准备自查清单，并提醒最容易踩的 3 个工程坑。`,
    secondaryTab: "im",
    secondaryLabel: "进群聊 @coder 交流",
  },
  learning: {
    badge: "ArgiAI 个人学习教练",
    heading: "让 Argi 结合你的基础定制通关计划",
    desc: "一键在工作台拆解每周学习里程碑、练习题与结营作品选题，把“看过”变成“做出来”。",
    primaryLabel: "定制我的学习路线",
    askTemplate: (t) => `我想学习《${t}》，请帮我规划一份为期 2 周、每天 1 小时的实战打卡与项目练习计划。`,
    secondaryTab: "tasks",
    secondaryLabel: "查看我的任务中心",
  },
  creation: {
    badge: "ArgiAI 创作协同工坊",
    heading: "围绕这部作品/IP 拆解分镜或续写设定",
    desc: "一键唤起工作台或 @writer 机器人，一起头脑风暴下一场戏、角色台词与画面一致性提示词。",
    primaryLabel: "在工作台开始二创",
    askTemplate: (t) => `参考《${t}》的世界观与风格，请帮我构思 3 个高张力的短剧分镜切入点与核心视觉提示词。`,
    secondaryTab: "im",
    secondaryLabel: "去群聊 @writer 共创",
  },
  community: {
    badge: "ArgiAI 社区 × 工作台互通",
    heading: "把好想法立刻变成行动或群聊讨论",
    desc: "可以带着当前议题向 Argi 深入追问，也可以直接进入多机器人协作群与社区伙伴实时互动。",
    primaryLabel: "在工作台深入追问",
    askTemplate: (t) => `我刚看了阿吉社区的《${t}》，请帮我提炼最值得行动的 3 条要点，并给出我的下一步建议。`,
    secondaryTab: "im",
    secondaryLabel: "进入多机器人协作群",
  },
};

export function ArgiTryBanner({
  module,
  title,
}: {
  module: V2Module | string;
  title: string;
}) {
  const cfg = CTA_BY_MODULE[module] || CTA_BY_MODULE.community;
  const currentPath = typeof window !== "undefined" ? window.location.pathname : "";
  const articleIdMatch = currentPath.match(/^\/article\/([^/]+)$/);
  const primaryHref = workbenchUrl({ ask: cfg.askTemplate(title), refRoute: currentPath });
  const secondaryHref = cfg.secondaryTab ? workbenchUrl({ tab: cfg.secondaryTab }) : "";
  const [savingKb, setSavingKb] = React.useState(false);
  const [savedKb, setSavedKb] = React.useState(false);
  const [kbMsg, setKbMsg] = React.useState("");

  const handleSaveToKb = async () => {
    if (!getAuthToken()) {
      setKbMsg("请先登录 Argi 账号后再存入个人知识库");
      return;
    }
    setSavingKb(true);
    setKbMsg("");
    try {
      await saveArticleToPersonalKb(
        articleIdMatch
          ? { contentId: decodeURIComponent(articleIdMatch[1]) }
          : { sourceRoute: currentPath },
      );
      setSavedKb(true);
      setKbMsg("已存入「我的个人知识库」，在工作台对话时 AI 会自动优先召回");
    } catch (err: any) {
      setKbMsg(err?.message || "转存失败，请稍后重试");
    } finally {
      setSavingKb(false);
    }
  };

  return (
    <aside className="argi-try-banner" aria-label="ArgiAI 工作台联动">
      <div className="argi-try-main">
        <div className="argi-try-badge">
          <Sparkles size={13} />
          <span>{cfg.badge}</span>
        </div>
        <h3>{cfg.heading}</h3>
        <p>{cfg.desc}</p>
        {kbMsg ? <p style={{ marginTop: 6, color: savedKb ? "#059669" : "#d97706", fontWeight: 600 }}>{kbMsg}</p> : null}
      </div>
      <div className="argi-try-actions">
        <a href={primaryHref} className="argi-try-primary">
          <Bot size={15} />
          <span>{cfg.primaryLabel}</span>
          <ArrowUpRight size={14} />
        </a>
        <button
          type="button"
          onClick={handleSaveToKb}
          disabled={savingKb}
          className="argi-try-secondary"
          style={{ cursor: "pointer", gap: 6 }}
        >
          {savedKb ? <Check size={14} /> : <BookmarkPlus size={14} />}
          <span>{savedKb ? "已存入个人知识库" : savingKb ? "转存中..." : "存入个人知识库"}</span>
        </button>
        {secondaryHref && cfg.secondaryLabel ? (
          <a href={secondaryHref} className="argi-try-secondary">
            {cfg.secondaryLabel}
          </a>
        ) : null}
      </div>
    </aside>
  );
}

export function CmsRichBody({ html, bodyFormat }: { html?: string; bodyFormat?: string }) {
  const rendered = React.useMemo(() => toRenderableHtml(html || "", bodyFormat), [html, bodyFormat]);
  if (!rendered) return null;
  return <div className="argi-richtext" dangerouslySetInnerHTML={{ __html: rendered }} />;
}
