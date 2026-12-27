import React from "react";
import { SolutionTickets } from "./SolutionTickets";
import {
  ArrowUpRight,
  Bookmark,
  Brain,
  Calendar,
  Camera,
  CheckCircle2,
  CheckSquare,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  Pencil,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import type { Nav } from "./WayBits";
import { useUiLang, useUiTheme } from "./i18n";
import { CommunityLangSwitcher } from "./LangSwitcher";
import { PRESET_AVATARS, UserAvatar } from "./UserAvatar";
import {
  cancelEventRegistrationApi,
  changeBackendPassword,
  fetchMyCirclesApi,
  fetchMyEventRegistrations,
  fetchMySubmissionsApi,
  fetchUnifiedProfile,
  leaveCircleApi,
  removeBackendEnrollment,
  toggleBackendBookmark,
  updateUnifiedProfile,
  uploadBackendAvatar,
  withdrawSubmissionApi,
  workbenchUrl,
  type AuthState,
  type CommunityCircleMembership,
  type CommunityEventRegistration,
  type CommunitySubmissionItem,
  type UnifiedProfileData,
} from "./workbenchBridge";

type TabId = "overview" | "solutions" | "saved" | "memories" | "settings";

const AVATAR_SWATCHES = ["#7C3AED", "#2563EB", "#059669", "#D97706", "#DC2626", "#0F172A"];

const TABS: { id: TabId; label: string; route: string; paths: string[] }[] = [
  { id: "overview", label: "总览与工作台", route: "/profile/overview", paths: ["/profile", "/profile/overview", "/profile/notifications"] },
  { id: "solutions", label: "方案受理", route: "/profile/solutions", paths: ["/profile/solutions"] },
  { id: "saved", label: "收藏与报名", route: "/profile/favorites", paths: ["/profile/favorites", "/profile/learning", "/profile/creations", "/profile/tools", "/profile/hardware"] },
  { id: "memories", label: "第二大脑记忆", route: "/profile/growth", paths: ["/profile/growth", "/profile/learning-records", "/profile/opportunities", "/profile/resumes"] },
  { id: "settings", label: "账号与安全", route: "/profile/settings", paths: ["/profile/settings", "/profile/argi-settings", "/profile/authorizations"] },
];

const tabOf = (path: string): TabId =>
  TABS.find((t) => t.paths.includes(path))?.id ?? "overview";

function formatShortTime(iso: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } catch {
    return iso.slice(0, 10);
  }
}

const TASK_STATUS_LABEL: Record<string, string> = {
  queued: "排队中",
  pending: "待处理",
  running: "执行中",
  waiting_approval: "待审批",
  done: "已完成",
  succeeded: "已完成",
  completed: "已完成",
  failed: "执行失败",
  canceled: "已取消",
  stopped: "已中止",
};

function formatTaskStatus(status: string): string {
  return TASK_STATUS_LABEL[String(status || "").toLowerCase()] || status || "处理中";
}

function readableBookmarkTitle(route: string, title: string, cms?: { byId?: Map<string, { title?: string }> }): string {
  const t = (title || "").trim();
  if (t && !t.startsWith("/article/")) return t;
  const m = (route || t).match(/^\/article\/([^/?#]+)/);
  if (m && cms?.byId) {
    const hit = cms.byId.get(decodeURIComponent(m[1]));
    if (hit?.title) return hit.title;
  }
  return t.startsWith("/article/") ? "社区文章" : t || route;
}

export function WayProfile({
  onNavigate,
  currentPath,
  auth,
  onOpenLogin,
  onLogout,
  onProfileUpdated,
  cms,
}: {
  onNavigate: Nav;
  currentPath: string;
  auth: AuthState;
  onOpenLogin: (hint?: string) => void;
  onLogout: () => void;
  onProfileUpdated: () => void;
  cms?: { byId?: Map<string, { title?: string }> };
}) {
  const activeTab = tabOf(currentPath);
  const { theme, toggle: toggleTheme } = useUiTheme();
  useUiLang();

  const [data, setData] = React.useState<UnifiedProfileData | null>(null);
  const [eventRegs, setEventRegs] = React.useState<CommunityEventRegistration[]>([]);
  const [myCircles, setMyCircles] = React.useState<CommunityCircleMembership[]>([]);
  const [mySubs, setMySubs] = React.useState<CommunitySubmissionItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [notice, setNotice] = React.useState("");

  // Edit profile form state
  const [displayName, setDisplayName] = React.useState("");
  const [roleTitle, setRoleTitle] = React.useState("");
  const [bio, setBio] = React.useState("");
  const [avatarColor, setAvatarColor] = React.useState("#7C3AED");
  const [avatarUrl, setAvatarUrl] = React.useState("");
  const [uploadingAvatar, setUploadingAvatar] = React.useState(false);
  const [savingProfile, setSavingProfile] = React.useState(false);
  const avatarFileRef = React.useRef<HTMLInputElement | null>(null);

  // Change password form state
  const [oldPwd, setOldPwd] = React.useState("");
  const [newPwd, setNewPwd] = React.useState("");
  const [confirmPwd, setConfirmPwd] = React.useState("");
  const [pwdMsg, setPwdMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  const load = React.useCallback(async () => {
    if (!auth.authenticated) {
      setData(null);
      return;
    }
    setLoading(true);
    try {
      const [res, evRes, cirRes, subRes] = await Promise.all([
        fetchUnifiedProfile(),
        fetchMyEventRegistrations().catch(() => ({ items: [], total: 0, joined_count: null })),
        fetchMyCirclesApi().catch(() => ({ items: [], total: 0 })),
        fetchMySubmissionsApi().catch(() => ({ items: [], total: 0 })),
      ]);
      setData(res);
      setEventRegs(evRes.items || []);
      setMyCircles(cirRes.items || []);
      setMySubs(subRes.items || []);
      setDisplayName(res.profile.display_name);
      setRoleTitle(res.profile.role_title);
      setBio(res.profile.bio);
      setAvatarColor(res.profile.avatar_color || "#7C3AED");
      setAvatarUrl(res.profile.avatar_url || "");
    } catch {
      // handled by auth state if 401
    } finally {
      setLoading(false);
    }
  }, [auth.authenticated]);

  React.useEffect(() => {
    load();
  }, [load]);

  if (!auth.authenticated) {
    return (
      <div className="way-wrap">
        <div className="argi-prof-gate">
          <div className="argi-prof-gate-ico">
            <UserRound size={28} />
          </div>
          <h1>你的经历，就是你的故事</h1>
          <p className="argi-prof-gate-sub">从一次学习到一份作品，让每一步都有迹可循。</p>
          <p>
            登录后将自动打通你的 <b>ArgiAI 智能工作台</b>（对话记录、正式任务、第二大脑记忆与安全审批）以及你在 <b>阿吉社区</b> 的收藏与报名档案。
          </p>
          <div className="argi-prof-gate-actions">
            <button
              type="button"
              className="argi-btn-primary"
              onClick={() => onOpenLogin("登录后即可查看与编辑你的统一账号档案、工作台会话与社区收藏。")}
            >
              <Sparkles size={15} />
              <span>立即登录</span>
            </button>
            <button type="button" className="argi-btn-secondary" onClick={() => onNavigate("/")}>
              返回社区首页
            </button>
          </div>
        </div>
      </div>
    );
  }

  const profile = data?.profile;
  const stats = data?.stats;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice("头像图片不能超过 2MB，请选择较小的图片");
      return;
    }
    setUploadingAvatar(true);
    setNotice("");
    try {
      const res = await uploadBackendAvatar(file);
      setAvatarUrl(res.avatar_url);
      await load();
      onProfileUpdated();
      setNotice("头像已上传，并同步至阿吉社区与智能工作台。");
    } catch (err: any) {
      setNotice(err?.message || "上传头像失败");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSelectPresetAvatar = async (presetId: string) => {
    setAvatarUrl(presetId);
    setNotice("");
    try {
      await updateUnifiedProfile({ avatar_url: presetId });
      await load();
      onProfileUpdated();
      setNotice(presetId ? "头像已更换并全站同步。" : "已恢复文字头像并全站同步。");
    } catch (err: any) {
      setNotice(err?.message || "更换头像失败");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice("");
    try {
      await updateUnifiedProfile({
        display_name: displayName.trim(),
        role_title: roleTitle.trim(),
        bio: bio.trim(),
        avatar_color: avatarColor,
        avatar_url: avatarUrl,
      });
      await load();
      onProfileUpdated();
      setNotice("个人资料已保存，并实时同步至阿吉社区与 AI 工作台。");
    } catch (err: any) {
      setNotice(err?.message || "保存失败");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPwd.length < 6) {
      setPwdMsg({ ok: false, text: "新密码至少需要 6 位字符" });
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdMsg({ ok: false, text: "两次输入的新密码不一致" });
      return;
    }
    try {
      await changeBackendPassword(oldPwd, newPwd);
      setOldPwd("");
      setNewPwd("");
      setConfirmPwd("");
      setPwdMsg({ ok: true, text: "密码已修改，下次登录请使用新密码。" });
    } catch (err: any) {
      setPwdMsg({ ok: false, text: err?.message || "修改密码失败" });
    }
  };

  const handleRemoveBookmark = async (route: string, title: string) => {
    try {
      await toggleBackendBookmark({ route, title });
      await load();
      setNotice(`已取消收藏「${title}」`);
    } catch {
      // ignore
    }
  };

  const handleCancelEnrollment = async (route: string, title: string) => {
    try {
      await removeBackendEnrollment(route);
      await load();
      setNotice(`已移除记录「${title}」`);
    } catch {
      // ignore
    }
  };

  return (
    <div className={`way-wrap argi-prof-page${activeTab === "solutions" ? " argi-prof-solutions" : ""}`}>
      <input
        ref={avatarFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        style={{ display: "none" }}
        onChange={handleAvatarUpload}
      />
      <header className="argi-prof-banner">
        <p className="way-brandmark">Argi · 个人空间</p>
        <h2>你的经历，就是你的故事</h2>
        <p className="argi-prof-banner-sub">从一次学习到一份作品，让每一步都有迹可循。</p>
      </header>
      {/* 顶部真实用户档案卡 */}
      <section className="argi-prof-hero">
        <div className="argi-prof-id">
          <button
            type="button"
            className="argi-prof-avatar-btn"
            onClick={() => avatarFileRef.current?.click()}
            disabled={uploadingAvatar}
            title="点击上传更换头像"
          >
            <UserAvatar
              name={profile?.display_name || auth.displayName || auth.subject}
              avatarUrl={avatarUrl || profile?.avatar_url || auth.avatarUrl}
              avatarColor={avatarColor || profile?.avatar_color || auth.avatarColor}
              size={64}
              radius="18px"
            />
            <span className="argi-prof-avatar-mask">
              <Camera size={14} />
              <span>{uploadingAvatar ? "上传中" : "换头像"}</span>
            </span>
          </button>
          <div className="argi-prof-meta">
            <div className="argi-prof-name-row">
              <h1>{profile?.display_name || auth.displayName || auth.subject}</h1>
              <span className="argi-prof-handle">@{profile?.account || auth.subject}</span>
            </div>
            <p className="argi-prof-role">{profile?.role_title || "ArgiAI 工作台成员"}</p>
            <p className="argi-prof-bio">{profile?.bio || "全栈打通阿吉社区与 ArgiAI 智能工作台"}</p>
          </div>
        </div>

        <div className="argi-prof-cta">
          <a href="/workbench/" className="argi-btn-primary">
            <Sparkles size={14} />
            <span>进入 AI 工作台</span>
          </a>
          <button
            type="button"
            className="argi-btn-secondary"
            onClick={() => onNavigate("/profile/settings")}
          >
            <Pencil size={13} />
            <span>编辑资料</span>
          </button>
        </div>
      </section>

      {/* 4 项真实后端统计 KPI（本页自然切换 Tab，不再意外硬跳离社区） */}
      <section className="argi-prof-stats">
        <button
          type="button"
          className={`argi-stat-card ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => onNavigate("/profile/overview")}
        >
          <div className="argi-stat-ico purple"><MessageSquare size={16} /></div>
          <div>
            <b>{stats?.sessions ?? 0}</b>
            <span>工作台对话</span>
          </div>
        </button>
        <button
          type="button"
          className={`argi-stat-card ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => onNavigate("/profile/overview")}
        >
          <div className="argi-stat-ico blue"><CheckSquare size={16} /></div>
          <div>
            <b>{stats?.tasks ?? 0}</b>
            <span>正式任务</span>
          </div>
        </button>
        <button
          type="button"
          className={`argi-stat-card ${activeTab === "memories" ? "active" : ""}`}
          onClick={() => onNavigate("/profile/growth")}
        >
          <div className="argi-stat-ico emerald"><Brain size={16} /></div>
          <div>
            <b>{stats?.memories ?? 0}</b>
            <span>第二大脑记忆</span>
          </div>
        </button>
        <button
          type="button"
          className={`argi-stat-card ${activeTab === "saved" ? "active" : ""}`}
          onClick={() => onNavigate("/profile/favorites")}
        >
          <div className="argi-stat-ico amber"><Bookmark size={16} /></div>
          <div>
            <b>{(stats?.bookmarks ?? 0) + (stats?.enrollments ?? 0)}</b>
            <span>社区收藏与报名</span>
          </div>
        </button>
      </section>

      {stats && stats.pending_approvals > 0 ? (
        <div className="argi-prof-alert">
          <ShieldAlert size={16} />
          <span>你的 AI 工作台有 <b>{stats.pending_approvals}</b> 项高危操作正在等待人工安全审批</span>
          <a href="/workbench/" className="joyce-wb-link">立即前往处理 →</a>
        </div>
      ) : null}

      {notice ? (
        <div className="argi-prof-notice">
          <CheckCircle2 size={15} />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* 导航 Tabs */}
      <div className="argi-prof-tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={activeTab === t.id ? "on" : ""}
            onClick={() => onNavigate(t.route)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab !== "solutions" && loading && !data ? (
        <div className="argi-prof-empty">正在加载你的真实工作台与社区数据…</div>
      ) : null}

      {activeTab === "solutions" && <SolutionTickets key={auth.subject} onLogin={onOpenLogin} />}

      {/* Tab 1: 总览与工作台联动 */}
      {activeTab === "overview" && data ? (
        <div className="argi-prof-grid">
          <section className="argi-prof-card">
            <div className="argi-prof-card-head">
              <h2><MessageSquare size={16} /> 最近 AI 对话</h2>
              <a href="/workbench/" className="joyce-wb-link">打开全部 <ArrowUpRight size={13} /></a>
            </div>
            {data.recent_sessions.length === 0 ? (
              <div className="argi-prof-empty">
                还没有对话记录，<a href="/workbench/" className="joyce-wb-link">立即发起第一轮 AI 对话 →</a>
              </div>
            ) : (
              <div className="argi-prof-list">
                {data.recent_sessions.map((s) => (
                  <a key={s.id} href={workbenchUrl({ sessionId: s.id })} className="argi-prof-row">
                    <span className="title">{s.title}</span>
                    <span className="meta">{formatShortTime(s.updated_at)} · 继续 →</span>
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="argi-prof-card">
            <div className="argi-prof-card-head">
              <h2><CheckSquare size={16} /> 最近正式任务</h2>
              <a href={workbenchUrl({ tab: "tasks" })} className="joyce-wb-link">任务中心 <ArrowUpRight size={13} /></a>
            </div>
            {data.recent_tasks.length === 0 ? (
              <div className="argi-prof-empty">
                暂无异步任务，可在工作台将任意复杂对话一键转为正式任务。
              </div>
            ) : (
              <div className="argi-prof-list">
                {data.recent_tasks.map((t) => (
                  <a key={t.id} href={workbenchUrl({ tab: "tasks" })} className="argi-prof-row">
                    <span className="title">{t.title}</span>
                    <span className="meta">{formatTaskStatus(t.status)} · {formatShortTime(t.updated_at)}</span>
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="argi-prof-card full">
            <div className="argi-prof-card-head">
              <h2><Bookmark size={16} /> 我的社区收藏</h2>
              <button type="button" className="joyce-wb-link btn" onClick={() => onNavigate("/profile/favorites")}>
                管理全部 →
              </button>
            </div>
            {data.bookmarks.length === 0 ? (
              <div className="argi-prof-empty">
                还没有收藏内容，浏览课程、AI 工具、作品或圈子时点「收藏」，会实时同步到这里。
              </div>
            ) : (
              <div className="argi-prof-list">
                {data.bookmarks.slice(0, 6).map((b) => (
                  <div key={b.route} className="argi-prof-row">
                    <a
                      href={b.route}
                      className="title"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(b.route);
                      }}
                    >
                      <span className="tag">{b.kind}</span>
                      {readableBookmarkTitle(b.route, b.title, cms)}
                    </a>
                    <span className="meta">{formatShortTime(b.saved_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* Tab 2: 收藏与报名 */}
      {activeTab === "saved" && data ? (
        <div className="argi-prof-grid">
          <section className="argi-prof-card">
            <div className="argi-prof-card-head">
              <h2><Bookmark size={16} /> 已收藏内容（{data.bookmarks.length}）</h2>
            </div>
            {data.bookmarks.length === 0 ? (
              <div className="argi-prof-empty">
                暂无收藏，去 <a href="/capabilities" onClick={(e) => { e.preventDefault(); onNavigate("/capabilities"); }} className="joyce-wb-link">AI 能力</a> 或 <a href="/learning" onClick={(e) => { e.preventDefault(); onNavigate("/learning"); }} className="joyce-wb-link">AI 学习</a> 逛逛吧。
              </div>
            ) : (
              <div className="argi-prof-list">
                {data.bookmarks.map((b) => (
                  <div key={b.route} className="argi-prof-row">
                    <a
                      href={b.route}
                      className="title"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(b.route);
                      }}
                    >
                      <span className="tag">{b.kind}</span>
                      {readableBookmarkTitle(b.route, b.title, cms)}
                    </a>
                    <button
                      type="button"
                      className="argi-row-del"
                      title="取消收藏"
                      onClick={() => handleRemoveBookmark(b.route, readableBookmarkTitle(b.route, b.title, cms))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="argi-prof-card">
            <div className="argi-prof-card-head">
              <h2><Calendar size={16} /> 真实活动报名票据（{eventRegs.filter((x) => x.status !== "cancelled").length}）</h2>
            </div>
            {eventRegs.length === 0 && data.enrollments.length === 0 ? (
              <div className="argi-prof-empty">
                暂无报名记录，去 <a href="/community/events" onClick={(e) => { e.preventDefault(); onNavigate("/community/events"); }} className="joyce-wb-link">社区活动</a> 查看近期活动。
              </div>
            ) : (
              <div className="argi-prof-list">
                {eventRegs.map((reg) => (
                  <div key={reg.id} className="argi-prof-row">
                    <a
                      href={reg.event_route}
                      className="title"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(reg.event_route);
                      }}
                    >
                      <span className="tag">
                        {reg.status === "checked_in" ? "已签到" : reg.status === "cancelled" ? "已取消" : `票号 ${reg.ticket_code}`}
                      </span>
                      {reg.event_title}
                    </a>
                    {reg.status === "registered" ? (
                      <button
                        type="button"
                        className="argi-row-del"
                        title="取消报名"
                        onClick={async () => {
                          await cancelEventRegistrationApi(reg.id);
                          await load();
                          setNotice(`已取消活动报名「${reg.event_title}」`);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    ) : null}
                  </div>
                ))}
                {data.enrollments
                  .filter((en) => !eventRegs.some((r) => r.event_route === en.route))
                  .map((en) => (
                    <div key={en.route} className="argi-prof-row">
                      <a
                        href={en.route}
                        className="title"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(en.route);
                        }}
                      >
                        <span className="tag">{en.state}</span>
                        {en.title}
                      </a>
                      <button
                        type="button"
                        className="argi-row-del"
                        title="移除记录"
                        onClick={() => handleCancelEnrollment(en.route, en.title)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section className="argi-prof-card">
            <div className="argi-prof-card-head">
              <h2><MessageSquare size={16} /> 我的圈子与 IM 群（{myCircles.filter((c) => c.status !== "left").length}）</h2>
            </div>
            {myCircles.filter((c) => c.status !== "left").length === 0 ? (
              <div className="argi-prof-empty">
                暂未加入圈子，去 <a href="/community/circles" onClick={(e) => { e.preventDefault(); onNavigate("/community/circles"); }} className="joyce-wb-link">发现圈子</a> 加入后将自动进入对应 Argi IM 群。
              </div>
            ) : (
              <div className="argi-prof-list">
                {myCircles
                  .filter((c) => c.status !== "left")
                  .map((c) => (
                    <div key={c.id} className="argi-prof-row">
                      <a
                        href={`/community/circles/${c.circle_slug}`}
                        className="title"
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/community/circles/${c.circle_slug}`);
                        }}
                      >
                        <span className="tag">
                          {c.status === "member" ? "已加入" : c.status === "pending" ? "待审核" : "未通过"}
                        </span>
                        {c.circle_title || c.circle_slug}
                      </a>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        {c.status === "member" ? (
                          <a
                            href={c.im_channel_id ? `/im/?channel=${encodeURIComponent(c.im_channel_id)}` : `/im/?source_type=circle&source_id=${encodeURIComponent(c.circle_slug)}`}
                            className="joyce-wb-link"
                          >
                            进 IM 群 <ArrowUpRight size={12} />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          className="argi-row-del"
                          title={c.status === "pending" ? "撤回申请" : "退出圈子"}
                          onClick={async () => {
                            await leaveCircleApi(c.circle_slug);
                            await load();
                            setNotice(`已退出/撤回圈子「${c.circle_title || c.circle_slug}」`);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section className="argi-prof-card">
            <div className="argi-prof-card-head">
              <h2><CheckSquare size={16} /> 我的社区投稿与申请（{mySubs.length}）</h2>
            </div>
            {mySubs.length === 0 ? (
              <div className="argi-prof-empty">暂无投稿或申请记录。</div>
            ) : (
              <div className="argi-prof-list">
                {mySubs.map((s) => (
                  <div key={s.id} className="argi-prof-row">
                    <span className="title">
                      <span className="tag">
                        {s.status === "approved" ? "已通过" : s.status === "rejected" ? "未通过" : s.status === "withdrawn" ? "已撤回" : "审核中"}
                      </span>
                      {s.title}
                      {s.published_cms_id ? (
                        <a
                          href={`/article/${s.published_cms_id}`}
                          className="joyce-wb-link"
                          style={{ marginLeft: 8 }}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/article/${s.published_cms_id}`);
                          }}
                        >
                          查看已发布文章
                        </a>
                      ) : null}
                    </span>
                    {s.status === "pending" ? (
                      <button
                        type="button"
                        className="argi-row-del"
                        title="撤回申请"
                        onClick={async () => {
                          await withdrawSubmissionApi(s.id);
                          await load();
                          setNotice(`已撤回提交「${s.title}」并清除个人联系信息`);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    ) : (
                      <span className="meta">{s.review_note || formatShortTime(s.updated_at)}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* Tab 3: 第二大脑长期记忆 */}
      {activeTab === "memories" && data ? (
        <section className="argi-prof-card">
          <div className="argi-prof-card-head">
            <h2><Brain size={16} /> 已生效的长期记忆与偏好（{data.recent_memories.length}）</h2>
            <a href={workbenchUrl({ tab: "brain" })} className="joyce-wb-link">前往第二大脑管理 <ArrowUpRight size={13} /></a>
          </div>
          {data.recent_memories.length === 0 ? (
            <div className="argi-prof-empty">
              暂无长期记忆，可在工作台「第二大脑」中沉淀个人偏好与常用背景知识，所有对话自动召回。
            </div>
          ) : (
            <div className="argi-prof-list">
              {data.recent_memories.map((m) => (
                <div key={m.id} className="argi-prof-row">
                  <span className="title">
                    <span className="tag">{m.scope}</span>
                    {m.content}
                  </span>
                  <span className="meta">{formatShortTime(m.updated_at)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Tab 4: 账号与安全（真实修改资料 + 修改密码 + 偏好） */}
      {activeTab === "settings" ? (
        <div className="argi-prof-grid">
          <form onSubmit={handleSaveProfile} className="argi-prof-card argi-form-stack">
            <div className="argi-prof-card-head">
              <h2><UserRound size={16} /> 个人资料（社区与工作台同步）</h2>
            </div>
            <label className="argi-field">
              <span>显示昵称</span>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={32} />
            </label>
            <label className="argi-field">
              <span>角色 / 头衔</span>
              <input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} maxLength={48} placeholder="例如：产品负责人 / AI 开发者" />
            </label>
            <label className="argi-field">
              <span>个人简介</span>
              <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={160} />
            </label>
            <div className="argi-field">
              <span>自定义头像（上传图片或选择内置头像）</span>
              <div className="argi-av-upload-row">
                <UserAvatar
                  name={displayName || auth.subject}
                  avatarUrl={avatarUrl}
                  avatarColor={avatarColor}
                  size={52}
                  radius="14px"
                />
                <div className="argi-av-upload-acts">
                  <button
                    type="button"
                    className="argi-btn-secondary"
                    disabled={uploadingAvatar}
                    onClick={() => avatarFileRef.current?.click()}
                  >
                    <Upload size={13} />
                    <span>{uploadingAvatar ? "上传中…" : "上传本地图片"}</span>
                  </button>
                  {avatarUrl ? (
                    <button
                      type="button"
                      className="argi-btn-secondary"
                      onClick={() => handleSelectPresetAvatar("")}
                    >
                      <RotateCcw size={13} />
                      <span>恢复文字头像</span>
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="argi-av-presets">
                {PRESET_AVATARS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    className={`argi-av-preset ${avatarUrl === pr.id ? "on" : ""}`}
                    onClick={() => handleSelectPresetAvatar(pr.id)}
                    title={pr.label}
                  >
                    <UserAvatar avatarUrl={pr.id} size={34} radius="10px" />
                    <span>{pr.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="argi-field">
              <span>文字头像主题色</span>
              <div className="argi-swatches">
                {AVATAR_SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`argi-swatch ${avatarColor === c ? "on" : ""}`}
                    style={{ background: c }}
                    onClick={() => setAvatarColor(c)}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
            <button type="submit" className="argi-btn-primary" disabled={savingProfile}>
              {savingProfile ? "正在保存…" : "保存个人资料"}
            </button>
          </form>

          <div className="argi-form-col">
            <form onSubmit={handleChangePassword} className="argi-prof-card argi-form-stack">
              <div className="argi-prof-card-head">
                <h2><KeyRound size={16} /> 修改登录密码</h2>
              </div>
              <label className="argi-field">
                <span>当前密码</span>
                <input type="password" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} required />
              </label>
              <label className="argi-field">
                <span>新密码（至少 6 位）</span>
                <input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required minLength={6} />
              </label>
              <label className="argi-field">
                <span>确认新密码</span>
                <input type="password" value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} required minLength={6} />
              </label>
              {pwdMsg ? (
                <div className={pwdMsg.ok ? "argi-prof-notice" : "argi-modal-err"}>{pwdMsg.text}</div>
              ) : null}
              <button type="submit" className="argi-btn-secondary">
                <Lock size={13} />
                <span>更新密码</span>
              </button>
            </form>

            <section className="argi-prof-card argi-form-stack">
              <div className="argi-prof-card-head">
                <h2>外观与账号</h2>
              </div>
              <div className="argi-pref-row">
                <span>主题外观</span>
                <button type="button" className="argi-btn-secondary" onClick={toggleTheme}>
                  {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
                  <span>{theme === "dark" ? "切换浅色" : "切换深色"}</span>
                </button>
              </div>
              <div className="argi-pref-row">
                <span>界面语言</span>
                <CommunityLangSwitcher variant="inline" />
              </div>
              <div className="argi-pref-row">
                <span>当前账号（@{auth.subject}）</span>
                <button type="button" className="argi-btn-danger" onClick={onLogout}>
                  <LogOut size={14} />
                  <span>退出登录</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
