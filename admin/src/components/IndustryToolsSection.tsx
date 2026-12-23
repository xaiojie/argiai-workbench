import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Database,
  Mail,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, SectionHeader, ToggleSwitch } from './UiKit';
import { FeishuBrandIcon, MailProviderIcon, OdooIcon } from './EcosystemIcons';

export const IndustryToolsSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, onToast }) => {
  const [tab, setTab] = useState<'kb' | 'mail' | 'odoo'>('kb');

  // KB & Feishu
  const [feishuCfg, setFeishuCfg] = useState<any>({});
  const [spaces, setSpaces] = useState<any[]>([]);
  const [siteArticlesCount, setSiteArticlesCount] = useState(0);
  const [docs, setDocs] = useState<any[]>([]);
  const [activeSpace, setActiveSpace] = useState('');
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceScope, setNewSpaceScope] = useState<'site' | 'tenant'>('tenant');
  const [newSpaceFsId, setNewSpaceFsId] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');
  const [ragQuery, setRagQuery] = useState('具身智能探索圈');
  const [ragHits, setRagHits] = useState<any[] | null>(null);

  // Mail Butler
  const [platformSmtp, setPlatformSmtp] = useState<any>({});
  const [pSmtpTestTo, setPSmtpTestTo] = useState('');
  const [savingPSmtp, setSavingPSmtp] = useState(false);
  const [testingPSmtp, setTestingPSmtp] = useState(false);
  const [mailAccs, setMailAccs] = useState<any[]>([]);
  const [mailMsgs, setMailMsgs] = useState<any[]>([]);
  const [mLabel, setMLabel] = useState('');
  const [mEmail, setMEmail] = useState('');
  const [mImap, setMImap] = useState('');
  const [mSmtp, setMSmtp] = useState('');
  const [mPwd, setMPwd] = useState('');
  const [mDetectInfo, setMDetectInfo] = useState<any>(null);

  // Odoo ERP
  const [odooCfg, setOdooCfg] = useState<any>({});
  const [odooModelsText, setOdooModelsText] = useState('');
  const [odooApprovals, setOdooApprovals] = useState<any[]>([]);
  const [qModel, setQModel] = useState('sale.order');
  const [qResult, setQResult] = useState<any>(null);

  const canManage = me.is_super_admin || me.permissions.includes('capability.manage') || me.permissions.includes('tenant.settings');

  const loadAll = async () => {
    const tid = scopeTenant !== '*' ? scopeTenant : undefined;
    try {
      const [fc, sp, dm, ma, mm, ps, oc, oa] = await Promise.all([
        adminApi.getFeishuConfig().catch(() => ({ config: {} })),
        adminApi.listKbSpaces(tid, true).catch(() => ({ items: [], site_articles_count: 0 })),
        adminApi.listKbDocuments({ tenant_id: tid, include_all_personal: '1' }).catch(() => ({ items: [] })),
        adminApi.listMailAccounts(tid).catch(() => ({ items: [] })),
        adminApi.listMailMessages({ tenant_id: tid }).catch(() => ({ items: [] })),
        adminApi.getPlatformSmtp().catch(() => ({ config: {} })),
        adminApi.getOdooConfig().catch(() => ({ config: {} })),
        adminApi.listOdooWriteApprovals().catch(() => ({ items: [] })),
      ]);
      setFeishuCfg(fc.config || {});
      setSpaces(sp.items || []);
      setSiteArticlesCount(Number((sp as any).site_articles_count || 0));
      if (!activeSpace && sp.items?.length) setActiveSpace(sp.items[0].id);
      setDocs(dm.items || []);
      setMailAccs(ma.items || []);
      setMailMsgs(mm.items || []);
      setPlatformSmtp(ps.config || {});
      setOdooCfg(oc.config || {});
      setOdooModelsText(((oc.config || {}).allowed_models || []).join(', '));
      setOdooApprovals(oa.items || []);
    } catch (err: any) {
      onToast(err?.message || '加载三期行业工具数据失败', false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [scopeTenant]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="三期 · 行业工具包管理（知识库 / 飞书 / 邮件管家 / Odoo ERP）"
        subtitle="集中配置外部业务连接凭证、同步文档与邮箱、审查并批准邮件外发与 Odoo ERP 写回操作"
        actions={
          <button type="button" onClick={loadAll} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" /> 刷新
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'kb' as const, label: `知识库与飞书同步 (${docs.length})`, icon: <FeishuBrandIcon size={15} /> },
          { id: 'mail' as const, label: `邮件管家 (${mailAccs.length} 邮箱)`, icon: <Mail className="w-3.5 h-3.5" /> },
          { id: 'odoo' as const, label: `Odoo ERP 与写回审批 (${odooApprovals.filter((a) => a.status === 'PENDING').length} 待审)`, icon: <OdooIcon size={14} /> },
        ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                tab === t.id ? 'bg-brand text-white border-brand' : 'bg-surface text-ink border-line hover:border-brand/40'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
      </div>

      {/* TAB 1: Knowledge Base & Feishu */}
      {tab === 'kb' && (
        <div className="space-y-5">
          <Card
            title="飞书开放平台同步凭证配置"
            subtitle="配置企业自建应用 App ID / App Secret 后，可一键拉取飞书知识库（Wiki）与云文档入库"
            right={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const r = await adminApi.testFeishuConnection(feishuCfg);
                    onToast(r.ok ? `飞书连通成功（发现 ${r.spaces_count} 个知识空间）` : `连通失败：${r.error}`, r.ok);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs bg-panel border border-line text-ink cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-500" /> 测试飞书连通
                </button>
                {canManage && (
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await adminApi.saveFeishuConfig(feishuCfg);
                      setFeishuCfg(r.config || {});
                      onToast('飞书配置已保存');
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> 保存配置
                  </button>
                )}
              </div>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">飞书 App ID</label>
                <input value={feishuCfg.app_id || ''} onChange={(e) => setFeishuCfg({ ...feishuCfg, app_id: e.target.value })} placeholder="cli_xxxxxxxx" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">飞书 App Secret</label>
                <input type="password" value={feishuCfg.app_secret || ''} onChange={(e) => setFeishuCfg({ ...feishuCfg, app_secret: e.target.value })} placeholder={feishuCfg.has_secret ? '已加密保存（留空不变）' : '输入 App Secret'} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">API Base URL</label>
                <input value={feishuCfg.base_url || 'https://open.feishu.cn/open-apis'} onChange={(e) => setFeishuCfg({ ...feishuCfg, base_url: e.target.value })} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card title={`三层知识库空间（已自动索引全站 ${siteArticlesCount || 282} 篇社区文章）`} subtitle="支持整站公共（site）、租户团队（tenant）与用户个人私有（personal）三级权限隔离">
              <div className="flex flex-wrap gap-2 mb-3">
                <select value={newSpaceScope} onChange={(e) => setNewSpaceScope(e.target.value as 'site' | 'tenant')} className="px-2.5 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
                  <option value="tenant">团队共享 (tenant)</option>
                  {me.is_super_admin && <option value="site">整站公共 (site)</option>}
                </select>
                <input value={newSpaceName} onChange={(e) => setNewSpaceName(e.target.value)} placeholder="空间名（如：客服 SOP 库）" className="flex-1 min-w-[130px] px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink" />
                <input value={newSpaceFsId} onChange={(e) => setNewSpaceFsId(e.target.value)} placeholder="飞书 Space ID（可选）" className="w-36 px-3 py-1.5 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newSpaceName.trim()) return;
                    await adminApi.createKbSpace({ name: newSpaceName.trim(), scope: newSpaceScope, feishu_space_id: newSpaceFsId.trim(), source_type: newSpaceFsId.trim() ? 'feishu' : 'local' });
                    setNewSpaceName('');
                    setNewSpaceFsId('');
                    onToast('已创建知识库空间');
                    await loadAll();
                  }}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 inline mr-0.5" /> 新建
                </button>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {spaces.map((s) => (
                  <div key={s.id} className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-ink flex items-center gap-1.5 flex-wrap">
                        {s.name}
                        <Badge tone={s.scope === 'site' ? 'green' : s.scope === 'personal' ? 'amber' : 'brand'}>
                          {s.scope === 'site' ? '整站公共' : s.scope === 'personal' ? `个人 · @${s.owner_id}` : '团队共享'}
                        </Badge>
                        <Badge tone="default">{s.doc_count || 0} 篇</Badge>
                      </div>
                      <div className="text-[11px] text-muted truncate">{s.feishu_space_id ? `飞书空间：${s.feishu_space_id}` : s.description || '本地知识库'}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {s.feishu_space_id && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const r = await adminApi.syncKbSpaceFeishu(s.id);
                              onToast(`已从飞书同步 ${r.synced} 篇文档`);
                              await loadAll();
                            } catch (err: any) {
                              onToast(err?.message || '同步失败', false);
                            }
                          }}
                          className="px-2 py-1 rounded-lg text-[11px] bg-brand-soft text-brand cursor-pointer"
                        >
                          同步飞书
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.deleteKbSpace(s.id);
                          await loadAll();
                        }}
                        className="p-1 text-muted hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="知识文档录入与管理" subtitle="录入后自动可供 IM 机器人与工作台实时检索引用">
              <div className="space-y-2 mb-4">
                <div className="flex gap-2">
                  <select value={activeSpace} onChange={(e) => setActiveSpace(e.target.value)} className="w-40 px-2.5 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink">
                    {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="文档标题" className="flex-1 px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink" />
                </div>
                <textarea rows={3} value={docBody} onChange={(e) => setDocBody(e.target.value)} placeholder="粘贴 Markdown 或纯文本知识内容..." className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!activeSpace || !docTitle.trim()) return onToast('请选择空间并填写标题', false);
                    await adminApi.saveKbDocument({ space_id: activeSpace, title: docTitle.trim(), content: docBody });
                    setDocTitle('');
                    setDocBody('');
                    onToast('知识文档已保存入库');
                    await loadAll();
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
                >
                  保存入库
                </button>
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {docs.map((d) => (
                  <div key={d.id} className="p-2.5 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink truncate">{d.title}</div>
                      <div className="text-[10px] text-muted truncate">{d.summary}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.deleteKbDocument(d.id);
                        await loadAll();
                      }}
                      className="p-1 text-muted hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card title="三层知识库 RAG 召回调试台" subtitle="实时验证整站 282 篇社区文章、整站公共库、租户团队库与个人私有库的召回排序效果">
            <div className="flex gap-2 mb-3">
              <input value={ragQuery} onChange={(e) => setRagQuery(e.target.value)} placeholder="输入测试问题，例如：具身智能探索圈 / ROS 2 / Unitree G1..." className="flex-1 px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              <button
                type="button"
                onClick={async () => {
                  const r = await adminApi.retrieveKb({ query: ragQuery, scope: 'all', top_k: 5 });
                  setRagHits(r.items || []);
                  onToast(`RAG 检索命中 ${(r.items || []).length} 条知识参考`);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
              >
                执行召回测试
              </button>
            </div>
            {ragHits && (
              <div className="space-y-2">
                {ragHits.length === 0 ? (
                  <EmptyState text="未命中相关知识库条目" />
                ) : (
                  ragHits.map((h) => (
                    <div key={`${h.scope}-${h.id}`} className="p-3 rounded-xl bg-panel border border-line flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink flex items-center gap-1.5 flex-wrap">
                          <Badge tone={h.scope === 'personal' ? 'amber' : h.scope === 'site' ? 'green' : 'brand'}>{h.scope_label}</Badge>
                          <span>{h.title}</span>
                        </div>
                        <p className="text-[11px] text-muted mt-1 line-clamp-2">{h.summary}</p>
                      </div>
                      <Badge tone="default">得分 {h.score}</Badge>
                    </div>
                  ))
                )}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: Mail Butler */}
      {tab === 'mail' && (
        <div className="space-y-5">
          {/* Platform Fallback SMTP Relay Card */}
          <Card
            title="平台默认发信 SMTP（零门槛代发兜底通道）"
            subtitle="配置一次后，未绑定自有邮箱的成员也能直接通过平台通道发信（Reply-To 自动指向成员本人邮箱），仍受高危外发审批门管控"
            right={
              <div className="flex items-center gap-2">
                <Badge tone={platformSmtp.ready ? 'green' : platformSmtp.enabled ? 'amber' : 'default'}>
                  {platformSmtp.ready ? '已就绪' : platformSmtp.enabled ? '待填发信凭证' : '未启用'}
                </Badge>
                <button
                  type="button"
                  disabled={testingPSmtp}
                  onClick={async () => {
                    setTestingPSmtp(true);
                    try {
                      const r = await adminApi.testPlatformSmtp({ ...platformSmtp, test_to: pSmtpTestTo.trim() });
                      onToast(r.ok ? r.detail || '平台 SMTP 连通正常' : `测试失败：${r.error || '请检查 SMTP 配置'}`, r.ok);
                    } catch (e: any) {
                      onToast(e?.message || '平台 SMTP 测试失败', false);
                    } finally {
                      setTestingPSmtp(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs bg-panel border border-line text-ink cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  {testingPSmtp ? '测试中...' : pSmtpTestTo.trim() ? '发测试信' : '测通 SMTP'}
                </button>
                {canManage && (
                  <button
                    type="button"
                    disabled={savingPSmtp}
                    onClick={async () => {
                      setSavingPSmtp(true);
                      try {
                        const r = await adminApi.savePlatformSmtp(platformSmtp);
                        setPlatformSmtp(r.config || {});
                        onToast('平台默认发信 SMTP 已保存生效');
                      } catch (e: any) {
                        onToast(e?.message || '保存失败', false);
                      } finally {
                        setSavingPSmtp(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingPSmtp ? '保存中...' : '保存平台 SMTP'}
                  </button>
                )}
              </div>
            }
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-ink">启用平台默认发信通道</div>
                    <div className="text-[11px] text-muted">开启后审批通过的平台代发邮件将通过下方 SMTP 真实投递</div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(platformSmtp.enabled)}
                    disabled={!canManage}
                    onChange={(v) => setPlatformSmtp((p: any) => ({ ...p, enabled: v }))}
                  />
                </div>
                <div className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-ink">允许普通成员免绑邮箱直接代发</div>
                    <div className="text-[11px] text-muted">关闭后成员须先绑定自有邮箱才可发信（仍支持自有邮箱域名自动推导 SMTP）</div>
                  </div>
                  <ToggleSwitch
                    checked={platformSmtp.allow_user_relay !== false}
                    disabled={!canManage}
                    onChange={(v) => setPlatformSmtp((p: any) => ({ ...p, allow_user_relay: v }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">发件人显示名</label>
                  <input
                    value={platformSmtp.from_name || ''}
                    onChange={(e) => setPlatformSmtp({ ...platformSmtp, from_name: e.target.value })}
                    placeholder="ArgiAI 助理"
                    className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1 flex items-center justify-between">
                    <span>平台发件邮箱</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!platformSmtp.from_email?.includes('@')) return;
                        const d = await adminApi.autoDetectMailServer(platformSmtp.from_email);
                        if (d.smtp_host) {
                          setPlatformSmtp((prev: any) => ({
                            ...prev,
                            smtp_host: d.smtp_host,
                            smtp_port: d.smtp_port || 465,
                            use_ssl: d.use_ssl ?? true,
                          }));
                          onToast(`已自动识别：${d.provider_name}（${d.smtp_host}:${d.smtp_port}）`);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[10px] text-brand hover:underline cursor-pointer"
                    >
                      <Wand2 className="w-3 h-3" /> 自动识别 SMTP
                    </button>
                  </label>
                  <div className="flex items-center gap-2">
                    <MailProviderIcon email={platformSmtp.from_email} imapHost={platformSmtp.smtp_host} size={16} withBadge />
                    <input
                      value={platformSmtp.from_email || ''}
                      onChange={(e) => setPlatformSmtp({ ...platformSmtp, from_email: e.target.value })}
                      placeholder="bot@company.com / xxx@qq.com"
                      className="flex-1 px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">SMTP 服务器与端口</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      value={platformSmtp.smtp_host || ''}
                      onChange={(e) => setPlatformSmtp({ ...platformSmtp, smtp_host: e.target.value })}
                      placeholder="smtp.exmail.qq.com"
                      className="col-span-2 px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                    />
                    <input
                      type="number"
                      value={platformSmtp.smtp_port || 465}
                      onChange={(e) => setPlatformSmtp({ ...platformSmtp, smtp_port: Number(e.target.value) || 465 })}
                      className="px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">SMTP 登录账号（留空默认同发件邮箱）</label>
                  <input
                    value={platformSmtp.username || ''}
                    onChange={(e) => setPlatformSmtp({ ...platformSmtp, username: e.target.value })}
                    placeholder="留空则使用上方发件邮箱"
                    className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">授权码 / 密码</label>
                  <input
                    type="password"
                    value={platformSmtp.password || ''}
                    onChange={(e) => setPlatformSmtp({ ...platformSmtp, password: e.target.value })}
                    placeholder={platformSmtp.has_password ? '已加密保存（留空保持不变）' : '输入邮箱授权码或客户端密码'}
                    className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">测试收件邮箱（可选，填入后点上方发测试信）</label>
                  <input
                    type="email"
                    value={pSmtpTestTo}
                    onChange={(e) => setPSmtpTestTo(e.target.value)}
                    placeholder="test@yourmail.com（留空仅测 SMTP 登录）"
                    className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card
            title="租户 / 个人自有邮箱管理（自动推导 IMAP / SMTP）"
            subtitle="只需输入邮箱地址与授权码，系统自动按 @域名 与 DNS MX 记录补全腾讯企业邮、阿里企业邮、飞书、QQ、163、Gmail、Outlook 主机"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 mb-2.5">
              <input value={mLabel} onChange={(e) => setMLabel(e.target.value)} placeholder="别名（留空自动填）" className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink" />
              <div className="flex items-center gap-1">
                <input
                  value={mEmail}
                  onChange={(e) => setMEmail(e.target.value)}
                  onBlur={async () => {
                    if (!mEmail.includes('@') || !mEmail.split('@')[1]?.includes('.')) return;
                    try {
                      const d = await adminApi.autoDetectMailServer(mEmail);
                      setMDetectInfo(d);
                      if (d.imap_host && !mImap) setMImap(d.imap_host);
                      if (d.smtp_host && !mSmtp) setMSmtp(d.smtp_host);
                      if (d.provider_name && !mLabel) setMLabel(d.provider_name);
                    } catch {
                      /* ignore */
                    }
                  }}
                  placeholder="邮箱地址 *"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
                />
                <button
                  type="button"
                  title="自动识别 IMAP/SMTP"
                  onClick={async () => {
                    if (!mEmail.includes('@')) return;
                    const d = await adminApi.autoDetectMailServer(mEmail);
                    setMDetectInfo(d);
                    if (d.imap_host) setMImap(d.imap_host);
                    if (d.smtp_host) setMSmtp(d.smtp_host);
                    if (d.provider_name && !mLabel) setMLabel(d.provider_name);
                    onToast(`${d.detected ? '自动识别成功' : '已预填惯例'}：${d.provider_name}`);
                  }}
                  className="p-1.5 rounded-xl bg-panel border border-line text-brand hover:border-brand cursor-pointer shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input value={mImap} onChange={(e) => setMImap(e.target.value)} placeholder="IMAP 主机（留空自动推导）" className="px-3 py-1.5 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              <input value={mSmtp} onChange={(e) => setMSmtp(e.target.value)} placeholder="SMTP 主机（留空自动推导）" className="px-3 py-1.5 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              <input type="password" value={mPwd} onChange={(e) => setMPwd(e.target.value)} placeholder="邮箱密码/授权码" className="px-3 py-1.5 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              <button
                type="button"
                onClick={async () => {
                  if (!mEmail.trim()) return;
                  const res = await adminApi.createMailAccount({ label: mLabel || undefined, email: mEmail.trim(), imap_host: mImap.trim(), smtp_host: mSmtp.trim(), password: mPwd });
                  setMLabel('');
                  setMEmail('');
                  setMImap('');
                  setMSmtp('');
                  setMPwd('');
                  setMDetectInfo(null);
                  onToast(`已绑定邮箱「${res.item?.email}」（SMTP: ${res.item?.smtp_host || '未填'}）`);
                  await loadAll();
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
              >
                绑定邮箱
              </button>
            </div>
            {mDetectInfo && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5">
                  <MailProviderIcon email={mEmail} imapHost={mDetectInfo.imap_host} size={14} withBadge={false} />
                  <b>{mDetectInfo.provider_name}</b>
                  {mDetectInfo.matched_by === 'mx' && mDetectInfo.mx_hosts?.[0] ? `（MX: ${mDetectInfo.mx_hosts[0]}）` : ''}
                  · SMTP {mDetectInfo.smtp_host}:{mDetectInfo.smtp_port}
                </span>
                <span className="opacity-85">{mDetectInfo.auth_tip}</span>
              </div>
            )}
            {mailAccs.length === 0 ? (
              <EmptyState text="尚未绑定企业邮箱" />
            ) : (
              <div className="space-y-2">
                {mailAccs.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-panel border border-line flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MailProviderIcon email={a.email} imapHost={a.imap_host} size={18} withBadge />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink">{a.label} <span className="font-mono text-muted">({a.email})</span></div>
                        <div className="text-[11px] text-muted">IMAP: {a.imap_host || '未填'} · SMTP: {a.smtp_host || '未填'} · 上次同步: {formatTime(a.last_sync_at)}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={async () => { const r = await adminApi.testMailAccount(a.id); onToast(r.ok ? '邮箱连通测试通过' : '连通失败，请检查主机构造或授权码', r.ok); }} className="px-2.5 py-1 rounded-lg text-[11px] bg-surface border border-line text-ink cursor-pointer">测通</button>
                      <button type="button" onClick={async () => { try { const r = await adminApi.syncMailAccount(a.id); onToast(`已同步 ${r.synced} 封邮件`); await loadAll(); } catch (e: any) { onToast(e?.message || '同步失败', false); } }} className="px-2.5 py-1 rounded-lg text-[11px] bg-brand-soft text-brand cursor-pointer">收信同步</button>
                      <button type="button" onClick={async () => { await adminApi.deleteMailAccount(a.id); await loadAll(); }} className="p-1 text-muted hover:text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="外发邮件审批队列与收件列表" subtitle="所有 AI 起草的外发邮件均经高危审批门把关，管理员可一键批准发信或驳回">
            {mailMsgs.length === 0 ? (
              <EmptyState text="暂无邮件记录，可在工作台「企业应用 → 邮件管家」收信或起草邮件" />
            ) : (
              <div className="space-y-2">
                {mailMsgs.map((m) => (
                  <div key={m.id} className="p-3 rounded-xl bg-panel border border-line flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <MailProviderIcon email={m.to_addrs || m.from_addr} size={14} withBadge={false} />
                        <Badge tone={m.status === 'pending_approval' ? 'amber' : m.status === 'sent' ? 'green' : 'default'}>{m.status}</Badge>
                        <span className="text-xs font-bold text-ink">{m.subject}</span>
                        <span className="text-[11px] text-muted">→ {m.to_addrs || m.from_addr}</span>
                      </div>
                      <p className="text-[11px] text-muted line-clamp-1 mt-0.5">{m.ai_summary || m.snippet}</p>
                    </div>
                    {m.status === 'pending_approval' && (
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={async () => { try { await adminApi.approveSendMail(m.id, 'approve'); onToast('已批准并投递邮件'); await loadAll(); } catch (e: any) { onToast(e?.message || '投递失败', false); } }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] bg-emerald-600 text-white cursor-pointer"><Check className="w-3 h-3" /> 批准外发</button>
                        <button type="button" onClick={async () => { await adminApi.approveSendMail(m.id, 'reject'); onToast('已驳回外发'); await loadAll(); }} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] bg-red-500/15 text-red-600 cursor-pointer"><X className="w-3 h-3" /> 驳回</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: Odoo ERP */}
      {tab === 'odoo' && (
        <div className="space-y-5">
          <Card
            title="Odoo ERP JSON-RPC 连接与白名单配置"
            subtitle="查数（search_read）按白名单自动放行；所有写入/更新（create/write）强制挂起人工审批门"
            right={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const r = await adminApi.testOdooConnection(odooCfg);
                    onToast(r.ok ? `Odoo 连接成功（v${r.server_version}，UID=${r.uid}）` : `连接失败：${r.error}`, r.ok);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs bg-panel border border-line text-ink cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-500" /> 测试 Odoo 连通
                </button>
                {canManage && (
                  <button
                    type="button"
                    onClick={async () => {
                      const models = odooModelsText.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean);
                      const r = await adminApi.saveOdooConfig({ ...odooCfg, allowed_models: models });
                      setOdooCfg(r.config || {});
                      onToast('Odoo ERP 配置已保存');
                    }}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> 保存配置
                  </button>
                )}
              </div>
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">Odoo 服务地址 (URL)</label>
                <input value={odooCfg.url || ''} onChange={(e) => setOdooCfg({ ...odooCfg, url: e.target.value })} placeholder="https://erp.yourcompany.com" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">Odoo 数据库名 (DB)</label>
                <input value={odooCfg.db || ''} onChange={(e) => setOdooCfg({ ...odooCfg, db: e.target.value })} placeholder="prod_odoo" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">登录账号 / 邮箱</label>
                <input value={odooCfg.username || ''} onChange={(e) => setOdooCfg({ ...odooCfg, username: e.target.value })} placeholder="admin@yourcompany.com" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">Odoo API Key / 密码</label>
                <input type="password" value={odooCfg.api_key || ''} onChange={(e) => setOdooCfg({ ...odooCfg, api_key: e.target.value })} placeholder={odooCfg.has_key ? '已加密保存（留空不变）' : '输入 API Key'} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-medium text-muted mb-1">允许访问的 Odoo 模型白名单（逗号分隔）</label>
                <input value={odooModelsText} onChange={(e) => setOdooModelsText(e.target.value)} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card title="Odoo 写回审批队列" subtitle="所有业务写回（create / write）均需人工确认">
              {odooApprovals.length === 0 ? (
                <EmptyState text="暂无 Odoo 写回审批单" />
              ) : (
                <div className="space-y-2">
                  {odooApprovals.map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-panel border border-line space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-ink">{a.title}</span>
                        <Badge tone={a.status === 'PENDING' ? 'amber' : a.status === 'APPROVED' ? 'green' : 'red'}>{a.status}</Badge>
                      </div>
                      <pre className="text-[10px] font-mono text-muted bg-surface p-2 rounded-lg overflow-x-auto">{JSON.stringify(a.args, null, 2)}</pre>
                      {a.status === 'PENDING' && (
                        <div className="flex gap-1.5">
                          <button type="button" onClick={async () => { try { await adminApi.decideOdooWrite(a.id, 'approve'); onToast('已批准并执行 Odoo 写回'); await loadAll(); } catch (e: any) { onToast(e?.message || '写回失败', false); } }} className="px-2.5 py-1 rounded-lg text-[11px] bg-emerald-600 text-white cursor-pointer">批准写回</button>
                          <button type="button" onClick={async () => { await adminApi.decideOdooWrite(a.id, 'reject'); onToast('已驳回写回'); await loadAll(); }} className="px-2.5 py-1 rounded-lg text-[11px] bg-red-500/15 text-red-600 cursor-pointer">驳回</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Odoo 快速查数测试（只读）">
              <div className="flex gap-2 mb-3">
                <input value={qModel} onChange={(e) => setQModel(e.target.value)} placeholder="sale.order" className="flex-1 px-3 py-1.5 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const r = await adminApi.queryOdoo({ model: qModel.trim(), limit: 10 });
                      setQResult(r);
                      onToast(`查询成功：返回 ${r.count} 条记录`);
                    } catch (e: any) {
                      onToast(e?.message || '查询失败', false);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
                >
                  执行查询
                </button>
              </div>
              {qResult ? (
                <pre className="text-[11px] font-mono bg-panel border border-line rounded-xl p-3 max-h-64 overflow-auto text-ink">
                  {JSON.stringify(qResult.records, null, 2)}
                </pre>
              ) : (
                <EmptyState text="配置好 Odoo 连接后可在此直接验证只读查询" />
              )}
            </Card>
          </div>

          <Card title="三层知识库 RAG 召回调试台" subtitle="实时验证整站 282 篇社区文章、整站公共库、租户团队库与个人私有库的召回排序效果">
            <div className="flex gap-2 mb-3">
              <input value={ragQuery} onChange={(e) => setRagQuery(e.target.value)} placeholder="输入测试问题，例如：具身智能探索圈 / ROS 2 / Unitree G1..." className="flex-1 px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              <button
                type="button"
                onClick={async () => {
                  const r = await adminApi.retrieveKb({ query: ragQuery, scope: 'all', top_k: 5 });
                  setRagHits(r.items || []);
                  onToast(`RAG 检索命中 ${(r.items || []).length} 条知识参考`);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
              >
                执行召回测试
              </button>
            </div>
            {ragHits && (
              <div className="space-y-2">
                {ragHits.length === 0 ? (
                  <EmptyState text="未命中相关知识库条目" />
                ) : (
                  ragHits.map((h) => (
                    <div key={`${h.scope}-${h.id}`} className="p-3 rounded-xl bg-panel border border-line flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-ink flex items-center gap-1.5 flex-wrap">
                          <Badge tone={h.scope === 'personal' ? 'amber' : h.scope === 'site' ? 'green' : 'brand'}>{h.scope_label}</Badge>
                          <span>{h.title}</span>
                        </div>
                        <p className="text-[11px] text-muted mt-1 line-clamp-2">{h.summary}</p>
                      </div>
                      <Badge tone="default">得分 {h.score}</Badge>
                    </div>
                  ))
                )}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};
