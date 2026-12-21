# 阿吉 AI 平台设计系统 Vision2 标准文档

> **版本**: Vision2 (确定版本)  
> **日期**: 2026-07-06  
> **状态**: ✅ 已确认为平台标准基准

---

## 一、整体定位

**阿吉 AI 平台** 是一个 AI 驱动的个人操作系统社区，连接学习路径、作品创作、活动挑战、AI能力、智能硬件和机会转化。

**核心特色**：阿吉数字人作为智能助手入口

---

## 二、视觉风格

### 2.1 色彩系统

**主色调**：
- 主色（Primary）: `#14D1A0` - 青绿色（用于强调、CTA、活跃状态）
- 辅助色（Azure）: `#2B59C3` - 深蓝色（用于辅助信息、次级强调）
- 辅助蓝色：`#60a5fa`, `#91B7FF`

**中性色**：
- 背景：`#010409` - 深色背景
- 表面色：`rgba(255,255,255,0.03-0.08)` - 半透明白色叠加
- 文字主色：`#f1f5f9` (slate-100)
- 文字次要：`#94a3b8` (slate-400), `#64748b` (slate-500)
- 文字弱化：`#475569` (slate-600), `#334155` (slate-700)

**状态色**：
- 成功/可用：`#14D1A0`
- 警告/试用：`#fb923c` (orange-400)
- 进行中：`#60a5fa`
- 已结束/计划中：`rgba(255,255,255,0.05)`

**学习路径强调色**：
- AI入门：`#14D1A0`
- 内容创作：`#a78bfa` (紫色)
- Agent应用：`#60a5fa` (蓝色)
- AI编程：`#34d399` (绿色)
- 智能硬件：`#fb923c` (橙色)

### 2.2 字体系统

- **品牌/导航/标题**: `font-mono` - 等宽字体
- **正文内容**: `font-sans` - 无衬线字体
- **不使用 Tailwind 的字号类**，依赖 `/src/styles/theme.css` 定义

### 2.3 圆角系统

- 小元素（Badge, Tag）: `rounded-full`, `rounded-lg`, `rounded-xl`
- 卡片: `rounded-2xl`, `rounded-3xl`
- Hero 区域: `rounded-[2.5rem]`

### 2.4 玻璃拟态（Glassmorphism）

**标准卡片样式**（`.bento-card` class）:
```css
background: rgba(255, 255, 255, 0.03);
border: 1px solid rgba(255, 255, 255, 0.08);
backdrop-filter: blur(12px);
```

**面板背景**:
```css
background: rgba(1, 4, 9, 0.95);
backdrop-filter: blur(24px);
border: 1px solid rgba(255, 255, 255, 0.08);
```

### 2.5 阴影与光效

- 主色按钮光晕：`shadow-[0_0_20px_rgba(20,209,160,0.3)]`
- 激活状态光晕：`shadow-[0_0_8px_#14D1A0]`
- 卡片悬停：轻微 scale (1.02) + 边框颜色变化

---

## 三、布局系统

### 3.1 三栏布局结构

```
┌─────────────────────────────────────────────────┐
│              TopBar (固定顶部, h-16)            │
├──────┬──────────────────────────────┬───────────┤
│      │                              │           │
│ Side │      Main Content Area       │   Argi    │
│ Nav  │                              │   Panel   │
│ (固定)│         (可滚动)              │  (可收起)  │
│      │                              │           │
│ w-20 │                              │  w-72/80  │
│lg:28 │                              │           │
└──────┴──────────────────────────────┴───────────┘
```

**固定元素**：
- TopBar: `fixed top-0 left-0 right-0 h-16 z-50`
- SideNav: `fixed top-16 left-0 bottom-0 w-20 lg:w-28 z-40`
- ArgiPanel: `fixed top-16 right-0 bottom-0 z-40`（可收起至 w-11）

**主内容区**：
- 左边距：`ml-20 lg:ml-28`
- 右边距：`mr-72 lg:mr-80`（Argi 打开时）或 `mr-11`（收起时）
- 顶部：`pt-16`
- 内边距：`px-5 lg:px-8 py-8`

### 3.2 响应式断点

- 手机：默认
- 平板：`md:` (768px+)
- 小桌面：`lg:` (1024px+)
- 大桌面：`xl:` (1280px+)

---

## 四、核心组件标准

### 4.1 TopBar（顶部导航栏）

**结构**：
- 左侧：Logo（阿吉 AI）+ 平台名称 + 英文副标题
- 中间：搜索框（隐藏在移动端）
- 右侧：通知 + 登录状态 / 个人中心入口

**Logo 规格**：
- 尺寸：`w-8 h-8`
- 样式：`rounded-xl bg-gradient-to-br from-[#14D1A0] to-[#2B59C3]`
- 内容：单字"阿"

**搜索框**：
- Placeholder: "搜索活动、作品、学习路径、AI能力..."
- 样式：`rounded-full bg-white/5 border border-white/8`
- 焦点态：`focus:border-[#14D1A0]/30`

### 4.2 SideNav（左侧导航）

**7个一级导航项**：
1. 首页 (Home)
2. 阿吉社区 (Users)
3. AI学习 (BookOpen)
4. AI能力 (Bot)
5. 内容创作 (Sparkles)
6. 智能硬件 (Cpu)
7. 个人中心 (User)

**激活态设计**：
- 背景：`bg-[#14D1A0]/10 border border-[#14D1A0]/20`
- 左侧指示条：`w-0.5 h-7 bg-[#14D1A0] rounded-r-full`
- 图标放大：`scale-110`
- 文字颜色：`text-[#14D1A0]`

**动画**：
- 激活态背景使用 `motion.div` 的 `layoutId="nav-pill"` 实现平滑过渡

### 4.3 ArgiPanel（阿吉推荐面板）

**结构**：
- 顶部：阿吉数字人形象（ArgiOrb 旋转动画）+ 标题
- 主体：今日推荐卡 + 主推活动卡 + 登录提示（未登录时）
- 底部：向阿吉提问输入框 + 快捷问题

**ArgiOrb 设计**：
- 3层结构：外圈虚线边框（旋转）+ 中圈虚线边框（反向旋转）+ 内核渐变球
- 右下角：在线状态指示点（呼吸动画）

**可收起设计**：
- 展开：`w-72 lg:w-80`
- 收起：`w-11`
- 切换按钮：左侧悬浮 tab，带呼吸指示灯

### 4.4 状态徽章（StatusBadge）

**变体**：
- `registration`: 报名中（青绿）
- `upcoming`: 即将开始（蓝色）
- `ended`: 已结束（灰色）
- `available`: 可体验（青绿）
- `trial`: 申请试用（橙色）
- `planned`: 即将上线（灰色）

**样式**：`text-[9px] font-mono px-2.5 py-1 rounded-full`

### 4.5 章节标题（SectionHeader）

**结构**：
- 主标题：`text-2xl font-mono font-bold text-slate-100`
- 副标题：`text-sm text-slate-500`
- 右侧："查看更多"链接 + ChevronRight 图标
- 悬停：箭头向右移动 (`hover:gap-2.5`)

---

## 五、卡片系统

### 5.1 活动卡（ActivityCard）

**字段**：
- 封面图：`h-44` 顶部圆角
- 活动类型 + 状态徽章（左上角）
- 标题（font-mono）
- 适合人群（小标签）
- 截止时间（带 Clock 图标）
- 推荐理由（左侧青绿边框）
- 双按钮："查看详情" + "立即报名"

**悬停效果**：
- 封面图放大 `scale-105`
- 标题变色 `text-[#14D1A0]`

### 5.2 作品卡（WorkCard）

**字段**：
- 封面图：`h-48`
- 精选标识（右上角，条件显示）
- 作品类型（左下角）
- 标题（line-clamp-2）
- 作者信息（头像 + 名称）
- 使用工具（蓝色标签）
- 关联标签
- 单按钮："查看作品"

### 5.3 学习路径卡（LearningCard）

**特点**：
- 每个路径有独立强调色（`accentColor`）
- 背景渐变：`linear-gradient(135deg, ${accentColor}18, rgba(255,255,255,0.03))`
- 难度标签（使用路径色）
- Target 图标 + 学习目标
- Award 图标 + 预计产出
- "开始学习"按钮（使用路径色）

### 5.4 AI能力卡（CapabilityCard）

**字段**：
- 能力类型 + 状态徽章
- 能力名称（标题）
- Zap 图标（右上角，悬停高亮）
- 场景描述（左侧蓝色边框）
- 适合人群 + 使用门槛
- "查看能力"链接

### 5.5 机会卡（OpportunityCard）

**特点**：
- 横向布局（lg 以上）
- 机会类型 + 发布方
- 标题
- 适合人群
- 推荐理由（左侧青绿边框）
- 双按钮："查看详情" + "申请/咨询"（竖排或横排）

### 5.6 社区入口卡（Community Entry）

**结构**：
- 彩色图标背景（每个入口不同颜色）
- 入口标题
- 入口描述
- 整卡可点击
- 悬停：`scale-[1.02]` + 图标放大

---

## 六、首页模块顺序

1. **Hero 区域**：
   - 标语："和阿吉一起学习、创作、共建 AI 能力"
   - 副标题
   - 阿吉输入框
   - 6个预设问题
   - "查看当前活动"次级按钮

2. **当前主推活动**（3个活动卡）

3. **精选作品**（4个作品卡，1行4列）

4. **推荐学习路径**（5个学习卡，响应式网格）

5. **AI能力精选**（4个能力卡，1行4列）

6. **机会/合作入口**（3个机会卡，纵向堆叠）

7. **社区共建**（5个入口卡，1行5列）

8. **登录引导 CTA**（仅未登录用户显示）

---

## 七、交互规范

### 7.1 动画

- 页面切换：`motion` fade + y 轴平移（`y: 10 → 0`）
- 导航激活态：`layoutId` 实现平滑过渡
- 悬停：`transition-all duration-300`
- 按钮点击：`active:scale-95` 或 `active:scale-90`

### 7.2 状态管理

- `activeTab`: NavId - 当前激活的导航项
- `argiOpen`: boolean - 阿吉面板是否打开
- `isLoggedIn`: boolean - 用户登录状态

### 7.3 占位页面（ComingSoon）

未完成的页面使用统一的 ComingSoon 组件：
- Layers 图标
- "{页面名} 正在建设中"
- "即将上线，敬请期待"

---

## 八、技术栈

- **框架**: React + TypeScript
- **动画**: motion/react (Framer Motion)
- **图标**: lucide-react
- **样式**: Tailwind CSS v4

---

## 九、文件结构

```
/src/app/App.tsx          - 主应用组件
/src/styles/theme.css     - 主题 CSS 变量
/src/styles/globals.css   - 全局样式（噪点、渐变等）
```

---

## 十、设计原则

1. **不要**做成普通教育机构官网
2. **不要**做成 AI 工具导航站
3. **不要**做成论坛首页
4. **不要**做成商城
5. **保持**深色科技感
6. **保持**玻璃拟态设计
7. **保持**青绿主色调
8. **保持**三栏布局结构
9. **阿吉数字人**始终是核心入口
10. **卡片信息**不要堆太满，主 CTA 明显

---

## 十一、后续页面开发规范

**所有新页面必须遵循**：
1. 使用相同的 TopBar + SideNav + ArgiPanel 三栏布局
2. 使用相同的色彩系统和字体系统
3. 使用相同的卡片设计风格
4. 保持一致的交互动画
5. 复用 StatusBadge, SectionHeader 等组件
6. 保持深色背景 + 玻璃拟态风格

**新页面开发流程**：
1. 接收页面 Prompt
2. 确认该页面对应的 SideNav 导航项
3. 在 App.tsx 的 `pages` 对象中替换对应的 ComingSoon
4. 使用标准卡片组件和样式
5. 保持与首页一致的视觉语言

---

## 十二、关键 CSS 类

**全局工具类**（定义在 `/src/styles/globals.css`）：
- `.noise-overlay`: 噪点纹理叠加
- `.gradient-mesh`: Hero 区渐变网格背景
- `.bento-card`: 标准玻璃拟态卡片
- `.no-scrollbar`: 隐藏滚动条

**常用组合**：
- 主按钮：`bg-[#14D1A0] text-[#010409] rounded-xl shadow-[0_0_20px_rgba(20,209,160,0.3)]`
- 次按钮：`border border-white/8 text-slate-500 rounded-xl hover:border-white/20`
- 输入框：`bg-white/5 border border-white/8 focus:border-[#14D1A0]/30`
- 标签：`text-[9px] font-mono px-2 py-0.5 rounded-full bg-white/5 border border-white/8`

---

**✅ 此文档为阿吉 AI 平台 Vision2 的设计系统标准，后续所有页面开发必须严格遵循。**
