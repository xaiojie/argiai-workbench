import type { NavId } from "../components/common";

export type ThemeId = "dark" | "blue" | "white";
export type LocaleId = "zh" | "en";

export const THEME_OPTIONS: { id: ThemeId; label: string; shortLabel: string }[] = [
  { id: "dark", label: "当前深色", shortLabel: "深色" },
  { id: "blue", label: "蓝色专业", shortLabel: "蓝色" },
  { id: "white", label: "白色清爽", shortLabel: "白色" },
];

export const LOCALE_OPTIONS: { id: LocaleId; label: string }[] = [
  { id: "zh", label: "中文" },
  { id: "en", label: "English" },
];

type AppCopy = {
  brand: string;
  brandSuffix: string;
  searchPlaceholder: string;
  login: string;
  profile: string;
  nav: Record<NavId, string>;
  themeLabel: string;
  languageLabel: string;
  assistant: {
    name: string;
    subtitle: string;
    recommendation: string;
    focus: string;
    learningPath: string;
    communityDaily: string;
    readWithAssistant: string;
    askDetail: string;
    loginTip: string;
    askTitle: string;
    inputPlaceholder: string;
    sendLabel: string;
    modalSubtitle: string;
    modalPlaceholder: string;
    communityQuestions: string[];
    defaultQuestions: string[];
    defaultGreeting: string;
  };
  toasts: {
    apply: string;
    consult: string;
    detail: string;
    favorite: string;
    login: string;
    planned: string;
    publish: string;
    simulatedLogin: string;
  };
};

export const APP_COPY: Record<LocaleId, AppCopy> = {
  zh: {
    brand: "Argi AI社区",
    brandSuffix: "/ Argi AI",
    searchPlaceholder: "寻找课程、工具、活动、作品和下一步...",
    login: "登录 / 注册",
    profile: "个人中心",
    nav: {
      home: "首页",
      learning: "AI学习",
      capabilities: "AI能力",
      creation: "内容创作",
      hardware: "AI硬件",
      community: "Argi AI社区",
      profile: "个人中心",
    },
    themeLabel: "主题",
    languageLabel: "语言",
    assistant: {
      name: "Argi AI助理",
      subtitle: "Argi AI · PATHFINDER",
      recommendation: "今日启发",
      focus: "共创机会",
      learningPath: "学习建议",
      communityDaily: "Argi 阿吉观察",
      readWithAssistant: "理解背后的机会",
      askDetail: "展开行动路径",
      loginTip: "当前为访客浏览。登录后可继续保存学习、作品和参与记录。",
      askTitle: "和 Argi AI助理共创下一步",
      inputPlaceholder: "说出你的目标、问题或想做的事...",
      sendLabel: "发送给Argi AI助理",
      modalSubtitle: "把信息转成行动，把兴趣转成路径",
      modalPlaceholder: "继续说你的目标、资源或想参与的方向...",
      communityQuestions: [
        "今天有哪些值得我理解的AI变化？",
        "我应该参加哪类活动来提升自己？",
        "帮我找到可以共创的OPC机会",
        "哪些AI岗位代表未来能力方向？",
        "我适合加入哪个组织或圈子一起成长？",
      ],
      defaultQuestions: [
        "帮我找到进入AI世界的第一条路径",
        "我应该用哪个活动打开实践机会？",
        "给我一套能真正用起来的AI工具组合",
        "如何把作品变成个人影响力？",
        "我能怎样加入社区共创？",
      ],
      defaultGreeting: "我会帮你把信息、学习、项目和机会连接起来，形成一条可以持续行动的AI成长路径。",
    },
    toasts: {
      apply: "已保存在此设备，信息尚未发送",
      consult: "已保存在此设备，信息尚未发送",
      detail: "已打开详情",
      favorite: "已保存在此设备",
      login: "登录状态已更新",
      planned: "已保存在此设备",
      publish: "草稿已保存在此设备",
      simulatedLogin: "当前记录已保存在本设备",
    },
  },
  en: {
    brand: "Argi AI Community",
    brandSuffix: "/ Argi AI",
    searchPlaceholder: "Find your path to learn, build, and co-create with AI...",
    login: "Sign in / Join",
    profile: "Profile",
    nav: {
      home: "Home",
      learning: "AI Learning",
      capabilities: "AI Capability",
      creation: "Creation",
      hardware: "Hardware",
      community: "Argi AI Community",
      profile: "Profile",
    },
    themeLabel: "Theme",
    languageLabel: "Language",
    assistant: {
      name: "Argi AI Assistant",
      subtitle: "Argi AI · PATHFINDER",
      recommendation: "Signal of the Day",
      focus: "Co-create",
      learningPath: "Pathway",
      communityDaily: "Argi AI Daily",
      readWithAssistant: "Understand the opportunity",
      askDetail: "Open the action path",
      loginTip: "After signing in, Argi AI Assistant helps turn your learning, works, projects, and opportunities into a lasting AI growth path.",
      askTitle: "Co-create your next step",
      inputPlaceholder: "Share your goal, question, or direction...",
      sendLabel: "Send to Argi AI Assistant",
      modalSubtitle: "Turn signals into action, and interests into paths",
      modalPlaceholder: "Continue with your goal, resources, or direction...",
      communityQuestions: [
        "Which AI signals are worth understanding today?",
        "Which practice opportunity should I join next?",
        "Find an OPC opportunity I can co-create",
        "Which AI roles point to future capabilities?",
        "Which organization or circle helps me grow with others?",
      ],
      defaultQuestions: [
        "Help me find my first path into AI",
        "Which practice opportunity should open my next step?",
        "Give me an AI tool stack I can truly use",
        "How can my work become personal influence?",
        "How can I join community co-creation?",
      ],
      defaultGreeting: "I help connect signals, learning, projects, and opportunities into a practical AI growth path.",
    },
    toasts: {
      apply: "Application intent recorded",
      consult: "Consultation lead recorded",
      detail: "Detail preview opened",
      favorite: "Saved to this session",
      login: "Signed in for demo",
      planned: "Follow-up recorded",
      publish: "Publishing intent recorded",
      simulatedLogin: "Signed in for demo. You can continue.",
    },
  },
};
