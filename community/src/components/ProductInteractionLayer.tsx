import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bookmark,
  CheckCircle2,
  FileText,
  Info,
  LogIn,
  Send,
  Sparkles,
  X,
} from "lucide-react";

export type InteractionKind =
  | "apply"
  | "consult"
  | "detail"
  | "favorite"
  | "login"
  | "planned"
  | "publish";

export interface InteractionRequest {
  kind: InteractionKind;
  label: string;
  contextTitle: string;
  pageId: string;
  requiresLogin: boolean;
}

export interface InteractionToastState {
  id: number;
  message: string;
}

const ACTION_RULES: {
  kind: InteractionKind;
  requiresLogin: boolean;
  patterns: string[];
}[] = [
  {
    kind: "login",
    requiresLogin: false,
    patterns: ["登录", "注册"],
  },
  {
    kind: "apply",
    requiresLogin: true,
    patterns: ["立即报名", "报名", "预约", "申请参与", "接项目", "投递", "联系", "加入组织", "进入圈子", "订阅"],
  },
  {
    kind: "publish",
    requiresLogin: true,
    patterns: ["发布作品", "立即发布", "创建页面", "申请专栏", "建立档案", "发布供需", "发布项目", "发布岗位", "参与共建"],
  },
  {
    kind: "consult",
    requiresLogin: true,
    patterns: ["咨询", "申请合作", "申请试用", "申请部署", "申请 IP 孵化", "完善简历"],
  },
  {
    kind: "favorite",
    requiresLogin: true,
    patterns: ["收藏"],
  },
  {
    kind: "planned",
    requiresLogin: false,
    patterns: ["即将上线", "即将开放", "规划中", "研发中", "已结束"],
  },
  {
    kind: "detail",
    requiresLogin: false,
    patterns: [
      "查看详情",
      "查看作品",
      "查看路径",
      "查看设备",
      "查看案例",
      "查看资源",
      "查看方法",
      "查看能力",
      "查看岗位",
      "查看全部项目",
      "查看往期",
      "查看地图",
      "全部活动",
      "查看更多",
      "OPC精选",
      "回放",
      "阅读全文",
      "阅读日报",
      "岗位详情",
      "进入专栏",
      "进入知识地图",
      "体验 Agent",
      "开始学习",
      "继续学习",
      "查看成果",
      "编辑草稿",
      "查看回顾",
      "复制",
    ],
  },
];

const KIND_COPY: Record<
  InteractionKind,
  {
    title: string;
    description: string;
    primaryLabel: string;
    steps: string[];
    icon: React.ReactNode;
  }
> = {
  apply: {
    title: "报名 / 预约",
    description: "可先保存你的报名或预约偏好；信息尚未发送给活动方。",
    primaryLabel: "保存偏好",
    steps: ["填写信息", "确认场次", "保存偏好"],
    icon: <Send size={18} />,
  },
  consult: {
    title: "咨询 / 合作",
    description: "可先保存咨询方向和需求，稍后继续完善。",
    primaryLabel: "保存咨询",
    steps: ["选择类型", "填写需求", "保存需求"],
    icon: <Info size={18} />,
  },
  detail: {
    title: "内容详情",
    description: "查看此内容的概览与关联信息。",
    primaryLabel: "知道了",
    steps: ["查看详情", "关联内容", "继续浏览"],
    icon: <FileText size={18} />,
  },
  favorite: {
    title: "收藏",
    description: "收藏会保存在此设备，可在个人中心继续查看。",
    primaryLabel: "加入收藏",
    steps: ["加入收藏", "归入分类", "个人可查"],
    icon: <Bookmark size={18} />,
  },
  login: {
    title: "登录 / 注册",
    description: "登录后可继续管理学习、作品和项目记录。",
    primaryLabel: "登录 / 注册",
    steps: ["登录账号", "查看记录", "继续操作"],
    icon: <LogIn size={18} />,
  },
  planned: {
    title: "即将开放",
    description: "该内容正在整理中，暂时不能完成此操作。",
    primaryLabel: "知道了",
    steps: ["查看说明", "继续浏览", "返回上一步"],
    icon: <Sparkles size={18} />,
  },
  publish: {
    title: "发布 / 投稿",
    description: "可先保存内容草稿；草稿不会公开发布。",
    primaryLabel: "保存草稿",
    steps: ["填写内容", "补充资料", "保存草稿"],
    icon: <Send size={18} />,
  },
};

const getInteractionCopy = (request: InteractionRequest) => {
  const base = KIND_COPY[request.kind];
  const text = `${request.label} ${request.contextTitle}`;

  if (/投递|岗位详情|查看岗位|找工作|简历/.test(text)) {
    if (/岗位详情|查看岗位/.test(text)) {
      return {
        ...base,
        title: "岗位详情",
        description: "岗位信息包含职责、要求、地点与投递方式；当前仅提供浏览入口。",
        primaryLabel: "查看岗位详情",
        steps: ["岗位职责", "任职要求", "投递方式"],
        icon: <FileText size={18} />,
      };
    }
    return {
      ...base,
      title: "投递简历",
      description: "可先保存投递准备项；简历尚未上传，信息也不会发送给企业。",
      primaryLabel: "保存投递准备",
      steps: ["个人信息", "简历准备", "保存准备项"],
      icon: <FileText size={18} />,
    };
  }

  if (/发布岗位|企业招聘/.test(text)) {
    return {
      ...base,
      title: "发布岗位",
      description: "可先保存企业信息、岗位要求和招聘联系人，作为发布前的底稿。",
      primaryLabel: "保存岗位资料",
      steps: ["企业信息", "岗位要求", "招聘联系"],
      icon: <Info size={18} />,
    };
  }

  if (/发布项目/.test(text)) {
    return {
      ...base,
      title: "发布 OPC 项目",
      description: "可先保存项目背景、交付目标与预算周期，作为项目说明草稿。",
      primaryLabel: "保存项目草稿",
      steps: ["项目需求", "预算周期", "联系方式"],
      icon: <Send size={18} />,
    };
  }

  if (/申请参与共创/.test(text)) {
    return {
      ...base,
      title: "申请参与此共创",
      description: `继续申请参与“${request.contextTitle}”，请先登录；登录后进入该项目的参与申请。`,
      primaryLabel: "登录后继续",
      steps: ["贡献方向", "相关作品", "可投入时间"],
      icon: <Send size={18} />,
    };
  }

  if (/接项目|申请参与/.test(text)) {
    return {
      ...base,
      title: "申请接项目",
      description: "可先保存能力标签、过往案例与可投入时间，稍后继续完善。",
      primaryLabel: "保存承接资料",
      steps: ["能力标签", "过往案例", "可投入时间"],
      icon: <Send size={18} />,
    };
  }

  if (/立即报名|预约|活动|直播|回放/.test(text)) {
    if (/回放/.test(text)) {
      return {
        ...base,
        title: "活动回放",
        description: "这里用于查看视频回放、讲义资料、活动复盘和相关阅读。",
        primaryLabel: "查看回放",
        steps: ["视频回放", "讲义资料", "关联知识"],
        icon: <FileText size={18} />,
      };
    }
    return {
      ...base,
      title: "活动报名 / 直播预约",
      description: "可先保存活动偏好；不会代你报名或发送通知。",
      primaryLabel: "保存报名偏好",
      steps: ["参与人信息", "选择场次", "保存偏好"],
      icon: <Send size={18} />,
    };
  }

  if (/加入组织/.test(text)) {
    return {
      ...base,
      title: "加入组织",
      description: "可先保存身份、兴趣方向和加入理由；信息尚未提交给组织。",
      primaryLabel: "保存加入资料",
      steps: ["身份信息", "兴趣方向", "加入理由"],
      icon: <Send size={18} />,
    };
  }

  if (/进入圈子/.test(text)) {
    return {
      ...base,
      title: "进入圈子",
      description: "查看主题帖、问答帖、挑战帖和精华帖。",
      primaryLabel: "进入圈子",
      steps: ["主题帖", "问答帖", "精华帖"],
      icon: <FileText size={18} />,
    };
  }

  if (/订阅|日报|阅读全文|查看往期/.test(text)) {
    if (/订阅/.test(text)) {
      return {
        ...base,
        title: "订阅 Argi AI日报",
        description: "可先保存订阅渠道、接收频率和内容偏好；订阅请求尚未发送。",
        primaryLabel: "保存订阅偏好",
        steps: ["订阅渠道", "接收频率", "保存偏好"],
        icon: <Send size={18} />,
      };
    }
    return {
      ...base,
      title: "阅读日报",
      description: "查看正文、来源、标签与相关阅读。",
      primaryLabel: "查看正文",
      steps: ["阅读全文", "相关阅读", "收藏分享"],
      icon: <FileText size={18} />,
    };
  }

  if (/知识|路径|资源|飞书/.test(text)) {
    return {
      ...base,
      title: "知识库内容",
      description: "知识库入口应展示精选摘要、路线位置、来源和更多内容跳转，完整文档由飞书知识库承载。",
      primaryLabel: "查看知识内容",
      steps: ["精选摘要", "路线位置", "飞书更多"],
      icon: <FileText size={18} />,
    };
  }

  return base;
};

export const createInteractionRequest = ({
  label,
  pageId,
  contextTitle,
}: {
  label: string;
  pageId: string;
  contextTitle: string;
}): InteractionRequest | null => {
  const normalizedLabel = label.replace(/\s+/g, " ").trim();
  if (!normalizedLabel) return null;

  const matchedRule = ACTION_RULES.find((rule) =>
    rule.patterns.some((pattern) => normalizedLabel.includes(pattern)),
  );

  if (!matchedRule) return null;

  return {
    kind: matchedRule.kind,
    label: normalizedLabel,
    contextTitle,
    pageId,
    requiresLogin: matchedRule.requiresLogin,
  };
};

export const getInteractionContextTitle = (button: HTMLButtonElement) => {
  const container = button.closest("section, .bento-card, [data-interaction-scope]");
  const heading = container?.querySelector("h1, h2, h3");
  const headingText = heading?.textContent?.replace(/\s+/g, " ").trim();
  if (headingText) return headingText;

  return button.textContent?.replace(/\s+/g, " ").trim() || "当前内容";
};

export const InteractionModal = ({
  request,
  isLoggedIn,
  onClose,
  onConfirm,
  onLogin,
}: {
  request: InteractionRequest | null;
  isLoggedIn: boolean;
  onClose: () => void;
  onConfirm: (request: InteractionRequest) => void;
  onLogin: () => void;
}) => {
  const copy = request ? getInteractionCopy(request) : null;
  const needsLogin = Boolean(request?.requiresLogin && !isLoggedIn);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!request) return;

    previousFocusRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 0);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [onClose, request]);

  return (
    <AnimatePresence>
      {request && copy && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="presentation"
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="interaction-dialog-title"
            className="w-full max-w-md rounded-3xl border border-white/10 bg-[#050A12] shadow-[0_24px_80px_rgba(0,0,0,0.55)] overflow-hidden"
          >
            <div className="flex items-start justify-between gap-5 p-5 border-b border-white/6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#14D1A0]/12 border border-[#14D1A0]/25 text-[#14D1A0] flex items-center justify-center">
                  {needsLogin ? <LogIn size={18} /> : copy.icon}
                </div>
                <div>
                  <p id="interaction-dialog-title" className="text-sm font-semibold text-slate-100">
                    {needsLogin ? "需要登录" : copy.title}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-600">
                    {request.label}
                  </p>
                </div>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="关闭"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/8 text-slate-600 transition-colors hover:border-white/16 hover:text-slate-300"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-2xl bg-white/[0.03] border border-white/6 p-4">
                <p className="mb-2 text-[10px] font-semibold text-[#14D1A0]/80">
                  你正在查看
                </p>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {request.contextTitle}
                </p>
              </div>

              <p className="text-sm text-slate-500 leading-relaxed">
                {needsLogin
                  ? `继续“${copy.title}”前需要先登录，登录后会进入对应业务表单。`
                  : copy.description}
              </p>

              <div className="grid grid-cols-3 gap-2">
                {copy.steps.map((item) => (
                  <div key={item} className="rounded-2xl border border-white/6 bg-white/[0.025] p-3">
                    <CheckCircle2 size={14} className="mb-2 text-[#14D1A0]/70" aria-hidden="true" />
                    <p className="text-[10px] text-slate-600 leading-snug">{item}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 p-5 border-t border-white/6">
              <button
                type="button"
                onClick={onClose}
                className="argi-action flex-1 border border-white/8 text-xs text-slate-500 hover:border-white/16 hover:text-slate-300"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  if (needsLogin) {
                    onLogin();
                    return;
                  }
                  onConfirm(request);
                }}
                className="argi-action flex-1 bg-[#14D1A0] text-xs font-semibold text-[#010409] hover:bg-[#14D1A0]/90"
              >
                {needsLogin ? "登录后继续" : copy.primaryLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const InteractionToast = ({ toast }: { toast: InteractionToastState | null }) => (
  <AnimatePresence>
    {toast && (
      <motion.div
        key={toast.id}
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        className="fixed bottom-6 left-1/2 z-[90] -translate-x-1/2 rounded-2xl border border-[#14D1A0]/25 bg-[#07110F]/95 px-4 py-3 shadow-[0_16px_50px_rgba(0,0,0,0.5)] backdrop-blur-xl"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-2">
          <CheckCircle2 size={15} className="text-[#14D1A0]" aria-hidden="true" />
          <p className="text-xs text-slate-300">{toast.message}</p>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);
