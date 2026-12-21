import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import {
  knowledgeApi,
  type KnowledgeDraftInput,
  type KnowledgeSubmission,
} from "../data/knowledgeApi";

type FieldType =
  | "text"
  | "textarea"
  | "select"
  | "url"
  | "tel"
  | "number"
  | "date"
  | "datetime-local";

type FormField = {
  id: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  help?: string;
  placeholder?: string;
};

type FormStep = {
  title: string;
  summary: string;
  fields: FormField[];
};

type FormContract = {
  eyebrow: string;
  title: string;
  summary: string;
  returnRoute: string;
  returnLabel: string;
  submitLabel: string;
  responsibility: string;
  steps: FormStep[];
};

const FORM_CONTRACTS: Record<string, FormContract> = {
  "/community/events/create": {
    eyebrow: "发起活动",
    title: "把活动信息准备完整",
    summary:
      "依次填写活动基本信息、详细介绍和嘉宾议程，最后核对内容并提交审核。",
    returnRoute: "/community/events",
    returnLabel: "返回活动",
    submitLabel: "提交活动审核",
    responsibility:
      "发起人负责活动信息真实、参与说明清楚及线下安全；平台审核内容合规后才会公开。",
    steps: [
      {
        title: "基本信息",
        summary: "先说明活动是什么、在哪里、什么时候举办。",
        fields: [
          { id: "activityName", label: "活动名称", type: "text", required: true },
          {
            id: "initiatorType",
            label: "发起主体",
            type: "select",
            required: true,
            options: ["平台", "品牌", "OPC 空间"],
          },
          {
            id: "activityType",
            label: "活动类型",
            type: "select",
            required: true,
            options: ["黑客松", "培训", "访谈", "发布会", "交流活动", "其他"],
          },
          { id: "city", label: "城市", type: "text", required: true },
          { id: "startAt", label: "开始时间", type: "datetime-local", required: true },
          { id: "endAt", label: "结束时间", type: "datetime-local", required: true },
          {
            id: "coverUrl",
            label: "封面图地址",
            type: "url",
            help: "可以先填写已获授权的图片地址。",
          },
          {
            id: "liveUrl",
            label: "直播或线上入口",
            type: "url",
            help: "没有线上入口可以留空。",
          },
          {
            id: "capacity",
            label: "报名容量",
            type: "number",
            required: true,
            placeholder: "例如：80",
          },
        ],
      },
      {
        title: "详细介绍",
        summary: "帮助参与者判断活动是否适合自己，以及如何参加。",
        fields: [
          { id: "description", label: "活动介绍", type: "textarea", required: true },
          { id: "audience", label: "适合人群", type: "textarea", required: true },
          {
            id: "participationMode",
            label: "参与方式",
            type: "select",
            required: true,
            options: ["站内报名", "外部报名", "无需报名", "现场参与"],
          },
          {
            id: "address",
            label: "详细地点或线上说明",
            type: "text",
            required: true,
          },
        ],
      },
      {
        title: "嘉宾议程",
        summary: "没有嘉宾或固定议程时可以留空。",
        fields: [
          {
            id: "guests",
            label: "嘉宾",
            type: "textarea",
            placeholder: "姓名、身份及参与环节",
          },
          {
            id: "agenda",
            label: "议程",
            type: "textarea",
            placeholder: "按时间顺序填写主要环节",
          },
        ],
      },
      { title: "预览发布", summary: "提交前检查活动内容和参与信息。", fields: [] },
    ],
  },
  "/learning/instructors/apply": {
    eyebrow: "讲师入驻",
    title: "申请成为讲师",
    summary:
      "提交身份、教学背景和拟开设课程资料。审核通过后再进入讲师工作台。",
    returnRoute: "/learning/instructors",
    returnLabel: "返回讲师",
    submitLabel: "提交入驻申请",
    responsibility: "平台会核对教学经验、资质和课程内容；候选示例阶段不接收提交，也不承诺反馈时限。",
    steps: [
      {
        title: "基本信息",
        summary: "说明申请主体、专业方向和联系方法。",
        fields: [
          { id: "applicantName", label: "姓名或机构名", type: "text", required: true },
          {
            id: "identityType",
            label: "身份类型",
            type: "select",
            required: true,
            options: ["独立讲师", "高校团队", "教育机构", "实训基地"],
          },
          {
            id: "directions",
            label: "专业方向",
            type: "text",
            required: true,
            placeholder: "可填写多个方向，用顿号分隔",
          },
          { id: "tagline", label: "一句话介绍", type: "text", required: true },
          {
            id: "avatarUrl",
            label: "头像或机构标识地址",
            type: "url",
            help: "请使用本人或机构有权使用的图片。",
          },
          { id: "phone", label: "手机号", type: "tel", required: true },
          {
            id: "contactChannel",
            label: "微信或飞书联系方式",
            type: "text",
            required: true,
          },
        ],
      },
      {
        title: "背景资质",
        summary: "提供能够帮助平台理解教学能力的资料。",
        fields: [
          {
            id: "teachingExperience",
            label: "教学经验",
            type: "textarea",
            required: true,
          },
          {
            id: "courseLinks",
            label: "已有课程或内容链接",
            type: "textarea",
            required: true,
            placeholder: "可填写 B站、公众号、知识星球等公开入口",
          },
          {
            id: "certificates",
            label: "资质证书说明",
            type: "textarea",
            help: "可选；后续可按要求补充证明文件。",
          },
          {
            id: "reputation",
            label: "学员反馈或口碑证明",
            type: "textarea",
            help: "可选；请说明资料来源。",
          },
        ],
      },
      {
        title: "拟开设课程",
        summary: "先提供一门代表课程，帮助平台判断内容方向。",
        fields: [
          { id: "courseTitle", label: "课程标题", type: "text", required: true },
          {
            id: "courseSummary",
            label: "一句话课程介绍",
            type: "text",
            required: true,
          },
          { id: "courseDirection", label: "课程方向", type: "text", required: true },
          {
            id: "difficulty",
            label: "难度",
            type: "select",
            required: true,
            options: ["入门", "进阶", "专业"],
          },
          {
            id: "deliveryMode",
            label: "交付方式",
            type: "select",
            required: true,
            options: ["直播", "录播", "线下", "混合"],
          },
          { id: "outline", label: "简单大纲", type: "textarea", required: true },
        ],
      },
      { title: "提交", summary: "核对身份、资质和课程资料。", fields: [] },
    ],
  },
  "/community/opportunities/publish": {
    eyebrow: "发布机会",
    title: "把机会说明清楚",
    summary:
      "说明发布主体、机会类型、具体工作和申请方法，最后核对接收资料与联系边界。",
    returnRoute: "/community/opportunities",
    returnLabel: "返回机会",
    submitLabel: "提交发布审核",
    responsibility:
      "招聘与实习需要企业或工作室认证；个人与 OPC 团队可以发布组队机会。平台审核通过后才会公开。",
    steps: [
      {
        title: "机会信息",
        summary: "先说明由谁发布、要找什么人，以及合作发生在哪里。",
        fields: [
          {
            id: "publisherType",
            label: "发布主体",
            type: "select",
            required: true,
            options: ["认证企业", "认证工作室", "认证个人", "OPC 团队"],
          },
          {
            id: "opportunityType",
            label: "机会类型",
            type: "select",
            required: true,
            options: ["招聘", "实习", "组队"],
          },
          { id: "positionTitle", label: "岗位或合作名称", type: "text", required: true },
          { id: "domain", label: "领域", type: "text", required: true },
          {
            id: "workMode",
            label: "地点与工作方式",
            type: "text",
            required: true,
            placeholder: "例如：深圳 · 线下，或远程协作",
          },
          { id: "compensation", label: "薪资或合作回馈", type: "text", required: true },
          { id: "duration", label: "工作或合作周期", type: "text", required: true },
          { id: "deadline", label: "申请截止日期", type: "date", required: true },
        ],
      },
      {
        title: "工作与要求",
        summary: "让申请人能判断要做什么、需要具备什么能力。",
        fields: [
          { id: "responsibilities", label: "岗位职责或合作内容", type: "textarea", required: true },
          { id: "requirements", label: "任职或参与要求", type: "textarea", required: true },
          {
            id: "skills",
            label: "技能标签",
            type: "text",
            required: true,
            placeholder: "可填写多个标签，用顿号分隔",
          },
        ],
      },
      {
        title: "申请方式",
        summary: "明确需要哪些资料、由谁接收，以及是否需要 Argi 协助匹配。",
        fields: [
          {
            id: "requiredMaterials",
            label: "申请材料",
            type: "textarea",
            required: true,
            placeholder: "例如：简历、作品集；学习记录由申请人单次选择",
          },
          {
            id: "applicationMethod",
            label: "申请方式",
            type: "select",
            required: true,
            options: ["站内申请", "外部申请", "站内申请后沟通"],
          },
          { id: "contactPerson", label: "联系人", type: "text", required: true },
          { id: "contactChannel", label: "联系方法", type: "text", required: true },
          {
            id: "allowArgiMatching",
            label: "允许 Argi 协助匹配",
            type: "select",
            required: true,
            options: ["允许，先给我候选建议", "暂不需要"],
            help: "Argi 只准备匹配建议，不会替你联系或录用申请人。",
          },
        ],
      },
      { title: "预览提交", summary: "提交前检查机会内容、申请材料和联系方式。", fields: [] },
    ],
  },
  "/community/opc/apply": {
    eyebrow: "创建 OPC 空间",
    title: "申请创建 OPC 空间",
    summary:
      "说明空间形态、主理方和计划服务的人群。城市或园区空间还需要说明关联园区与合作关系。",
    returnRoute: "/community/opc",
    returnLabel: "返回 OPC 空间",
    submitLabel: "提交空间申请",
    responsibility:
      "平台会核对主理方与空间信息；城市或园区空间还需与关联园区确认合作关系。审核完成前不会公开空间。",
    steps: [
      {
        title: "空间信息",
        summary: "先说明要创建什么空间，以及它对应的城市、园区或主题。",
        fields: [
          { id: "spaceName", label: "空间名称", type: "text", required: true },
          {
            id: "spaceType",
            label: "空间类型",
            type: "select",
            required: true,
            options: ["城市 / 园区空间", "主题空间"],
          },
          {
            id: "city",
            label: "所在城市",
            type: "text",
            required: true,
            help: "主题空间没有固定地点时，可填写主要运营城市。",
          },
          {
            id: "relatedPark",
            label: "关联园区",
            type: "text",
            help: "城市或园区空间请填写；主题空间可以留空。",
          },
        ],
      },
      {
        title: "主理方",
        summary: "说明由谁负责空间，以及团队如何持续运营。",
        fields: [
          { id: "operatorName", label: "主理人或机构名称", type: "text", required: true },
          {
            id: "operatorProfile",
            label: "主理方介绍",
            type: "textarea",
            required: true,
          },
          { id: "contactName", label: "联系人", type: "text", required: true },
          { id: "contactChannel", label: "联系方式", type: "text", required: true },
        ],
      },
      {
        title: "空间计划",
        summary: "让平台了解空间服务谁、会组织什么内容，以及如何承接成员。",
        fields: [
          { id: "introduction", label: "空间简介", type: "textarea", required: true },
          { id: "audience", label: "适合人群", type: "textarea", required: true },
          {
            id: "operationPlan",
            label: "活动、内容与项目计划",
            type: "textarea",
            required: true,
          },
        ],
      },
      { title: "预览提交", summary: "提交前检查空间、主理方和运营计划。", fields: [] },
    ],
  },
  "/community/circles/apply": {
    eyebrow: "创建圈子",
    title: "申请创建圈子",
    summary:
      "说明圈子的定位、主理人、目标成员和运营规则。圈子经审核后才能公开和招募成员。",
    returnRoute: "/community/circles",
    returnLabel: "返回圈子",
    submitLabel: "提交圈子申请",
    responsibility:
      "平台会核对主理人、内容计划和管理规则。圈子前期默认免费；成员权益、内容归属和退出方式以审核后的圈子规则为准。",
    steps: [
      {
        title: "圈子定位",
        summary: "先说明圈子围绕什么主题、希望连接哪些人。",
        fields: [
          { id: "circleName", label: "圈子名称", type: "text", required: true },
          {
            id: "circleType",
            label: "圈子类型",
            type: "select",
            required: true,
            options: ["地域圈", "主题圈", "学习圈"],
          },
          { id: "introduction", label: "圈子简介", type: "textarea", required: true },
          { id: "targetMembers", label: "目标成员", type: "textarea", required: true },
        ],
      },
      {
        title: "主理人与内容",
        summary: "说明主理人为什么适合组织这个圈子，以及准备持续提供什么内容。",
        fields: [
          { id: "hostName", label: "主理人姓名", type: "text", required: true },
          { id: "hostProfile", label: "主理人说明", type: "textarea", required: true },
          { id: "contentPlan", label: "内容与活动计划", type: "textarea", required: true },
          { id: "contactChannel", label: "联系方式", type: "text", required: true },
        ],
      },
      {
        title: "加入与管理",
        summary: "把成员如何进入、如何参与和如何退出说清楚。",
        fields: [
          {
            id: "joinMethod",
            label: "加入方式",
            type: "select",
            required: true,
            options: ["公开加入", "申请加入", "邀请加入"],
          },
          { id: "joinConditions", label: "加入条件", type: "textarea", required: true },
          { id: "managementRules", label: "管理规则", type: "textarea", required: true },
          {
            id: "exitAndOwnership",
            label: "退出与内容归属说明",
            type: "textarea",
            required: true,
          },
        ],
      },
      { title: "预览提交", summary: "提交前检查圈子定位、主理人和成员规则。", fields: [] },
    ],
  },
  "/community/knowledge/submit": {
    eyebrow: "知识库投稿",
    title: "提交一份知识资料",
    summary:
      "提供标题、分类、导读和原文信息。平台先核对来源、权利和内容质量，再决定是否收录为知识精选。",
    returnRoute: "/community/knowledge",
    returnLabel: "返回知识精选",
    submitLabel: "提交投稿审核",
    responsibility:
      "提交不等于发布。平台会检查来源、重复内容和权利说明，再由知识编辑复核；需要补充或未收录时会说明原因。",
    steps: [
      {
        title: "基本信息",
        summary: "先说明资料讲什么，以及它属于哪一类知识。",
        fields: [
          { id: "title", label: "标题", type: "text", required: true },
          {
            id: "category",
            label: "分类",
            type: "select",
            required: true,
            options: ["AI工具教程", "行业案例", "学习资源", "研究报告", "经验分享", "圈子精华"],
          },
          {
            id: "contentType",
            label: "内容类型",
            type: "select",
            required: true,
            options: ["原创", "转载或整理"],
          },
          {
            id: "tags",
            label: "标签",
            type: "text",
            required: true,
            placeholder: "可填写多个标签，用顿号分隔",
          },
        ],
      },
      {
        title: "内容导读",
        summary: "提供足够内容帮助编辑判断，不用在这里复制飞书中的完整原文。",
        fields: [
          { id: "summary", label: "内容摘要", type: "textarea", required: true },
          {
            id: "body",
            label: "导读正文",
            type: "textarea",
            required: true,
            help: "说明关键内容、适合谁和阅读价值；完整知识原文仍由飞书主库持有。",
          },
        ],
      },
      {
        title: "来源与署名",
        summary: "让读者和编辑能够回到原文，并看清内容由谁提供。",
        fields: [
          {
            id: "sourceUrl",
            label: "原文或资料来源链接",
            type: "url",
            required: true,
          },
          { id: "sourceName", label: "来源名称", type: "text", required: true },
          { id: "authorName", label: "作者或署名", type: "text", required: true },
          {
            id: "rightsStatement",
            label: "来源与权利说明",
            type: "textarea",
            required: true,
            placeholder: "说明原创、转载许可、公开资料来源或可展示范围",
          },
          { id: "contactChannel", label: "联系方式", type: "text", required: true },
        ],
      },
      { title: "预览提交", summary: "提交前检查内容、来源、署名和权利说明。", fields: [] },
    ],
  },
};

const inputClass =
  "mt-2 min-h-12 w-full rounded-2xl border border-white/10 bg-white/4 px-4 text-sm text-slate-100 placeholder:text-slate-600 focus-visible:border-[#14D1A0]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]";

export const isStructuredApplicationRoute = (route: string) => route in FORM_CONTRACTS;

export default function StructuredApplicationFormPage({
  route,
  onNavigate,
}: {
  route: string;
  onNavigate: (path: string) => void;
}) {
  const contract = FORM_CONTRACTS[route];
  const pageId = {
    "/community/events/create": "UI-C006",
    "/community/opc/apply": "UI-C009",
    "/community/circles/apply": "UI-C012",
    "/community/knowledge/submit": "UI-C017",
    "/learning/instructors/apply": "UI-L008",
    "/community/opportunities/publish": "UI-C020",
  }[route];
  const storageKey = `argiai-v8-structured-form:${route}`;
  const submissionMetaKey = `${storageKey}:submission`;
  const isKnowledgeSubmission = route === "/community/knowledge/submit";
  const [stepIndex, setStepIndex] = useState(0);
  const [values, setValues] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(window.sessionStorage.getItem(storageKey) ?? "{}");
    } catch {
      return {};
    }
  });
  const [error, setError] = useState("");
  const [submitUnavailable, setSubmitUnavailable] = useState(false);
  const [knowledgePending, setKnowledgePending] = useState(false);
  const [knowledgeSuccess, setKnowledgeSuccess] = useState("");
  const [knowledgeRecord, setKnowledgeRecord] = useState<Pick<
    KnowledgeSubmission,
    "id" | "version" | "status"
  > | null>(() => {
    try {
      return JSON.parse(window.sessionStorage.getItem(submissionMetaKey) ?? "null");
    } catch {
      return null;
    }
  });

  useEffect(() => {
    window.sessionStorage.setItem(storageKey, JSON.stringify(values));
  }, [storageKey, values]);

  useEffect(() => {
    if (knowledgeRecord) {
      window.sessionStorage.setItem(submissionMetaKey, JSON.stringify(knowledgeRecord));
    }
  }, [knowledgeRecord, submissionMetaKey]);

  useEffect(() => {
    if (!isKnowledgeSubmission || !knowledgeRecord?.id) return;
    let active = true;
    knowledgeApi
      .ownDetail(knowledgeRecord.id)
      .then((record) => {
        if (active) {
          setKnowledgeRecord({ id: record.id, version: record.version, status: record.status });
        }
      })
      .catch(() => {
        // 本地草稿字段仍保留；连接恢复后会在下一次保存或提交时重新校验版本。
      });
    return () => {
      active = false;
    };
  }, [isKnowledgeSubmission, knowledgeRecord?.id]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [route]);

  const currentStep = contract.steps[stepIndex];
  const allFields = useMemo(
    () => contract.steps.flatMap((step) => step.fields),
    [contract.steps],
  );
  const isPreview = currentStep.fields.length === 0;
  const knowledgeLocked = knowledgeRecord
    ? ["SUBMITTED", "APPROVED", "PUBLISHED", "REJECTED", "OFFLINE"].includes(
        knowledgeRecord.status,
      )
    : false;
  const knowledgeStatusLabel = knowledgeRecord
    ? {
        DRAFT: "草稿",
        SUBMITTED: "已提交审核",
        CHANGES_REQUESTED: "请补充资料",
        REJECTED: "暂未收录",
        APPROVED: "已通过审核",
        PUBLISHED: "已收录",
        OFFLINE: "已下架",
      }[knowledgeRecord.status]
    : null;

  const validateCurrentStep = () => {
    const missing = currentStep.fields.find(
      (field) => field.required && !(values[field.id] ?? "").trim(),
    );
    if (missing) {
      setError(`请先填写“${missing.label}”。`);
      return false;
    }
    if (route === "/community/events/create") {
      const start = values.startAt ? new Date(values.startAt).getTime() : 0;
      const end = values.endAt ? new Date(values.endAt).getTime() : 0;
      if (start && end && end <= start) {
        setError("结束时间应晚于开始时间。");
        return false;
      }
    }
    if (route === "/community/opportunities/publish") {
      const publisher = values.publisherType ?? "";
      const opportunityType = values.opportunityType ?? "";
      if (
        (publisher === "认证个人" || publisher === "OPC 团队") &&
        opportunityType !== "组队"
      ) {
        setError("个人或 OPC 团队只能发布组队机会。请选择“组队”，或更换已认证的发布主体。");
        return false;
      }
    }
    setError("");
    return true;
  };

  const toKnowledgeDraft = (): KnowledgeDraftInput => ({
    title: values.title ?? "",
    category: values.category ?? "",
    contentType: values.contentType ?? "",
    tags: (values.tags ?? "")
      .split(/[、,，]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
    summary: values.summary ?? "",
    guideContent: values.body ?? "",
    sourceUrl: values.sourceUrl ?? "",
    sourceName: values.sourceName ?? "",
    byline: values.authorName ?? "",
    rightsStatement: values.rightsStatement ?? "",
    contact: values.contactChannel ?? "",
  });

  const saveKnowledgeDraft = async () => {
    setKnowledgePending(true);
    setError("");
    setKnowledgeSuccess("");
    try {
      const saved = knowledgeRecord
        ? await knowledgeApi.updateDraft(
            knowledgeRecord.id,
            knowledgeRecord.version,
            toKnowledgeDraft(),
          )
        : await knowledgeApi.createDraft(toKnowledgeDraft());
      setKnowledgeRecord({ id: saved.id, version: saved.version, status: saved.status });
      setKnowledgeSuccess("草稿已保存。你可以继续修改，提交前不会进入审核队列。");
      return saved;
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "暂时无法连接投稿服务。填写内容仍保留在本设备。",
      );
      return null;
    } finally {
      setKnowledgePending(false);
    }
  };

  const submitKnowledge = async () => {
    setKnowledgePending(true);
    setError("");
    setKnowledgeSuccess("");
    try {
      const saved = knowledgeRecord
        ? await knowledgeApi.updateDraft(
            knowledgeRecord.id,
            knowledgeRecord.version,
            toKnowledgeDraft(),
          )
        : await knowledgeApi.createDraft(toKnowledgeDraft());
      const submitted = await knowledgeApi.submit(saved.id, saved.version);
      setKnowledgeRecord({ id: submitted.id, version: submitted.version, status: submitted.status });
      setKnowledgeSuccess("已提交审核。编辑需要补充资料或完成收录后，你可以回到这里查看最新状态。");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "暂时无法提交。填写内容仍保留在本设备。",
      );
    } finally {
      setKnowledgePending(false);
    }
  };

  return (
    <div data-page-id={pageId} className="mx-auto max-w-5xl pb-16">
      <button
        type="button"
        onClick={() => onNavigate(contract.returnRoute)}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-400 hover:text-[#14D1A0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {contract.returnLabel}
      </button>

      <header className="mt-5 max-w-3xl">
        <p className="text-xs font-medium text-[#14D1A0]">{contract.eyebrow}</p>
        <h1 className="mt-3 text-3xl font-semibold text-white md:text-5xl">
          {contract.title}
        </h1>
        <p className="mt-4 text-sm leading-7 text-slate-400 md:text-base">
          {contract.summary}
        </p>
      </header>

      <ol aria-label="填写进度" className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {contract.steps.map((step, index) => (
          <li key={step.title}>
            <button
              type="button"
              onClick={() => {
                if (index <= stepIndex) {
                  setStepIndex(index);
                  setError("");
                  setSubmitUnavailable(false);
                }
              }}
              aria-current={index === stepIndex ? "step" : undefined}
              className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 text-left text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0] ${
                index === stepIndex
                  ? "border-[#14D1A0]/45 bg-[#14D1A0]/10 text-white"
                  : index < stepIndex
                    ? "border-white/10 bg-white/5 text-slate-300"
                    : "cursor-default border-white/7 bg-white/3 text-slate-600"
              }`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-current text-xs">
                {index < stepIndex ? <CheckCircle2 size={15} aria-hidden="true" /> : index + 1}
              </span>
              {step.title}
            </button>
          </li>
        ))}
      </ol>

      <section className="mt-6 rounded-[28px] border border-white/9 bg-white/[0.035] p-5 md:p-9">
        <p className="text-xs text-[#14D1A0]">
          {stepIndex + 1} / {contract.steps.length}
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-white">{currentStep.title}</h2>
        <p className="mt-2 text-sm leading-7 text-slate-500">{currentStep.summary}</p>

        {!isPreview ? (
          <div className="mt-7 grid gap-5 md:grid-cols-2">
            {currentStep.fields.map((field) => {
              const fieldId = `${route.replaceAll("/", "-").replace(/^-/, "")}-${field.id}`;
              const wide = field.type === "textarea";
              return (
                <div key={field.id} className={wide ? "md:col-span-2" : ""}>
                  <label htmlFor={fieldId} className="text-sm font-medium text-slate-200">
                    {field.label}
                    {field.required ? <span className="ml-1 text-[#F6C177]">必填</span> : null}
                  </label>
                  {field.type === "textarea" ? (
                    <textarea
                      id={fieldId}
                      disabled={isKnowledgeSubmission && knowledgeLocked}
                      value={values[field.id] ?? ""}
                      onChange={(event) => {
                        setValues((current) => ({ ...current, [field.id]: event.target.value }));
                        setError("");
                        setSubmitUnavailable(false);
                      }}
                      placeholder={field.placeholder}
                      className={`${inputClass} min-h-32 py-3`}
                    />
                  ) : field.type === "select" ? (
                    <select
                      id={fieldId}
                      disabled={isKnowledgeSubmission && knowledgeLocked}
                      value={values[field.id] ?? ""}
                      onChange={(event) => {
                        setValues((current) => ({ ...current, [field.id]: event.target.value }));
                        setError("");
                        setSubmitUnavailable(false);
                      }}
                      className={inputClass}
                    >
                      <option value="">请选择</option>
                      {field.options?.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={fieldId}
                      disabled={isKnowledgeSubmission && knowledgeLocked}
                      type={field.type}
                      min={field.type === "number" ? "1" : undefined}
                      value={values[field.id] ?? ""}
                      onChange={(event) => {
                        setValues((current) => ({ ...current, [field.id]: event.target.value }));
                        setError("");
                        setSubmitUnavailable(false);
                      }}
                      placeholder={field.placeholder}
                      className={inputClass}
                    />
                  )}
                  {field.help ? <p className="mt-2 text-xs leading-5 text-slate-500">{field.help}</p> : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-7 space-y-6">
            {contract.steps.slice(0, -1).map((step) => (
              <section key={step.title} className="rounded-2xl border border-white/8 bg-black/15 p-5">
                <h3 className="font-semibold text-white">{step.title}</h3>
                <dl className="mt-4 grid gap-4 md:grid-cols-2">
                  {step.fields.map((field) => (
                    <div key={field.id} className={field.type === "textarea" ? "md:col-span-2" : ""}>
                      <dt className="text-xs text-slate-500">{field.label}</dt>
                      <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-200">
                        {(values[field.id] ?? "").trim() || "未填写"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
            <div className="flex gap-3 rounded-2xl border border-[#F6C177]/20 bg-[#F6C177]/7 p-5 text-sm leading-7 text-[#F6C177]">
              <ShieldCheck className="mt-1 shrink-0" size={18} aria-hidden="true" />
              <p>{contract.responsibility}</p>
            </div>
          </div>
        )}

        {error ? (
          <p role="alert" className="mt-6 rounded-2xl border border-rose-400/25 bg-rose-400/8 p-4 text-sm text-rose-300">
            {error}
          </p>
        ) : null}
        {knowledgeSuccess ? (
          <p role="status" className="mt-6 rounded-2xl border border-[#14D1A0]/25 bg-[#14D1A0]/8 p-4 text-sm leading-6 text-[#7DE8C8]">
            {knowledgeSuccess}
          </p>
        ) : null}
        {isKnowledgeSubmission && knowledgeStatusLabel ? (
          <p role="status" className="mt-6 text-sm text-slate-400">
            当前状态：<span className="font-medium text-slate-200">{knowledgeStatusLabel}</span>
          </p>
        ) : null}
        {submitUnavailable ? (
          <p role="status" className="mt-6 rounded-2xl border border-[#F6C177]/25 bg-[#F6C177]/8 p-4 text-sm leading-6 text-[#F6C177]">
            暂时无法提交。填写内容已为你保留，稍后可以从本页继续。
          </p>
        ) : null}

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => {
              if (stepIndex === 0) return onNavigate(contract.returnRoute);
              setStepIndex((current) => current - 1);
              setError("");
              setSubmitUnavailable(false);
            }}
            className="min-h-12 rounded-2xl border border-white/10 px-6 text-sm text-slate-300 hover:border-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14D1A0]"
          >
            {stepIndex === 0 ? contract.returnLabel : "上一步"}
          </button>
          <div className="flex flex-col gap-3 sm:flex-row">
            {isPreview && isKnowledgeSubmission && !knowledgeLocked ? (
              <button
                type="button"
                disabled={knowledgePending}
                onClick={() => void saveKnowledgeDraft()}
                className="min-h-12 rounded-2xl border border-[#14D1A0]/35 px-6 text-sm font-semibold text-[#7DE8C8] disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
              >
                保存草稿
              </button>
            ) : null}
            <button
              type="button"
              disabled={knowledgePending || (isPreview && isKnowledgeSubmission && knowledgeLocked)}
              onClick={() => {
                if (!isPreview) {
                  if (!validateCurrentStep()) return;
                  setStepIndex((current) => current + 1);
                  return;
                }
                const missing = allFields.find(
                  (field) => field.required && !(values[field.id] ?? "").trim(),
                );
                if (missing) {
                  const targetIndex = contract.steps.findIndex((step) =>
                    step.fields.some((field) => field.id === missing.id),
                  );
                  setStepIndex(targetIndex);
                  setError(`请先填写“${missing.label}”。`);
                  return;
                }
                if (isKnowledgeSubmission) {
                  void submitKnowledge();
                  return;
                }
                setSubmitUnavailable(true);
              }}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#14D1A0] px-6 text-sm font-semibold text-[#03110D] disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14D1A0]"
            >
              {knowledgePending
                ? "正在处理…"
                : isPreview && isKnowledgeSubmission && knowledgeLocked
                  ? knowledgeStatusLabel
                  : isPreview
                    ? contract.submitLabel
                    : "下一步"}
              {!isPreview ? <ArrowRight size={16} aria-hidden="true" /> : null}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
