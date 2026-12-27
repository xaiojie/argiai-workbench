import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Clock,
  Flag,
  MessageSquare,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Webhook,
} from 'lucide-react';
import { adminApi, type AuthMe } from '../lib/adminApi';
import { Badge, Card, EmptyState, formatTime, Modal, SectionHeader, ToggleSwitch } from './UiKit';
import { ImProviderIcon } from './ImProviderIcon';
import { BotRoleAvatar } from './EcosystemIcons';

const CRON_PRESETS = [
  { label: '工作日早 9:00', expr: '0 9 * * 1-5' },
  { label: '每日 18:00 晚报', expr: '0 18 * * *' },
  { label: '每周一 10:00 周报', expr: '0 10 * * 1' },
  { label: '每小时整点巡检', expr: '0 * * * *' },
];

const RULE_CATEGORY_LABEL: Record<string, string> = {
  politics: '涉政敏感',
  illegal: '违法违禁',
  abuse: '辱骂骚扰',
  fraud: '诈骗引流',
  custom: '自定义词库',
};

const RULE_ACTION_LABEL: Record<string, string> = {
  block: '直接拦截',
  mask: '脱敏打码',
  flag: '仅审计标记',
};

const REPORT_ACTION_OPTIONS = [
  { value: 'none', label: '仅标记已处理（不处罚）' },
  { value: 'delete_message', label: '软删除违规消息' },
  { value: 'mute_user', label: '禁言涉事用户' },
  { value: 'ban_user', label: '封禁涉事用户 IM 权限' },
  { value: 'mute_channel', label: '全员禁言涉事群聊' },
  { value: 'disable_bot', label: '停用涉事数字员工' },
];

type ImOpsTab = 'compliance' | 'moderation' | 'reports' | 'bots' | 'connectors' | 'cron' | 'channels';

export const ImOpsSection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, onToast }) => {
  const [tab, setTab] = useState<ImOpsTab>('compliance');
  const [bots, setBots] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [connectors, setConnectors] = useState<any[]>([]);
  const [connProviders, setConnProviders] = useState<any[]>([]);
  const [connPolicy, setConnPolicy] = useState<{ allow_personal_connectors: boolean; allowed_providers: string[] }>({
    allow_personal_connectors: true,
    allowed_providers: [],
  });
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [logsModal, setLogsModal] = useState<{ conn: any; items: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningJobId, setRunningJobId] = useState('');

  // P0 Compliance, Moderation & Reports state
  const [compCfg, setCompCfg] = useState<any>({
    global_emergency_mute: false,
    require_real_name: false,
    moderation_enabled: true,
    provider: 'local',
    fail_closed: true,
    aliyun_access_key_id: '',
    aliyun_access_key_secret: '',
    aliyun_endpoint: 'green-cip.cn-shanghai.aliyuncs.com',
    tencent_secret_id: '',
    tencent_secret_key: '',
    tencent_region: 'ap-guangzhou',
    webhook_url: '',
    webhook_secret: '',
    retention_days: 180,
  });
  const [savingComp, setSavingComp] = useState(false);
  const [compTenants, setCompTenants] = useState<any[]>([]);
  const [compUsers, setCompUsers] = useState<any[]>([]);
  const [modRules, setModRules] = useState<any[]>([]);
  const [modLogs, setModLogs] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [reportFilter, setReportFilter] = useState<'all' | 'pending' | 'resolved' | 'dismissed'>('all');

  // New moderation rule form
  const [newRuleCat, setNewRuleCat] = useState('custom');
  const [newRuleMode, setNewRuleMode] = useState('keyword');
  const [newRuleAction, setNewRuleAction] = useState('block');
  const [newRulePattern, setNewRulePattern] = useState('');

  // Resolve report modal
  const [resolveModal, setResolveModal] = useState<any | null>(null);
  const [resolveStatus, setResolveStatus] = useState<'resolved' | 'dismissed'>('resolved');
  const [resolveAction, setResolveAction] = useState('delete_message');
  const [resolveNote, setResolveNote] = useState('');

  // Create Bot modal
  const [botModal, setBotModal] = useState(false);
  const [botHandle, setBotHandle] = useState('');
  const [botName, setBotName] = useState('');
  const [botRole, setBotRole] = useState('');
  const [botColor, setBotColor] = useState('#7C3AED');
  const [botPrompt, setBotPrompt] = useState('');

  // Create Cron Job modal
  const [jobModal, setJobModal] = useState(false);
  const [jobName, setJobName] = useState('');
  const [jobCron, setJobCron] = useState('0 9 * * 1-5');
  const [jobPrompt, setJobPrompt] = useState('');
  const [jobCh, setJobCh] = useState('');
  const [jobBot, setJobBot] = useState('argi');
  const [jobWebhook, setJobWebhook] = useState('');

  // Broadcast form
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [newChName, setNewChName] = useState('');

  const canWrite = me.is_super_admin || me.permissions.includes('capability.manage') || me.permissions.includes('tenant.settings');

  const load = async () => {
    setLoading(true);
    const tid = scopeTenant !== '*' ? scopeTenant : undefined;
    try {
      const [bRes, cRes, jRes, connRes, polRes, compRes, ruleRes, logRes, repRes] = await Promise.all([
        adminApi.listImBots(tid),
        adminApi.listImChannels(tid),
        adminApi.listScheduledJobs(tid),
        adminApi.listImConnectors(tid, true).catch(() => ({ items: [] })),
        adminApi.getImConnectorPolicy().catch(() => ({ policy: null, providers: [] })),
        adminApi.getImCompliance(tid).catch(() => null),
        adminApi.listModerationRules(tid).catch(() => ({ items: [] })),
        adminApi.listModerationLogs({ tenant_id: tid, limit: 80 }).catch(() => ({ items: [] })),
        adminApi.listImReports({ tenant_id: tid }).catch(() => ({ items: [] })),
      ]);
      setBots(bRes.items || []);
      setChannels(cRes.items || []);
      setJobs(jRes.items || []);
      setConnectors(connRes.items || []);
      if (polRes.policy) setConnPolicy(polRes.policy);
      if (polRes.providers?.length) setConnProviders(polRes.providers);
      if (compRes?.config) setCompCfg((prev: any) => ({ ...prev, ...compRes.config }));
      if (compRes?.tenants) setCompTenants(compRes.tenants);
      if (compRes?.users) setCompUsers(compRes.users);
      setModRules(ruleRes.items || []);
      setModLogs(logRes.items || []);
      setReports(repRes.items || []);
      if (!jobCh && cRes.items?.length) setJobCh(cRes.items[0].id);
    } catch (err: any) {
      onToast(err?.message || '加载 Argi IM 治理数据失败', false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [scopeTenant]);

  const saveCompliance = async () => {
    setSavingComp(true);
    try {
      const payload: Record<string, any> = {
        global_emergency_mute: Boolean(compCfg.global_emergency_mute),
        require_real_name: Boolean(compCfg.require_real_name),
        moderation_enabled: Boolean(compCfg.moderation_enabled),
        provider: compCfg.provider || 'local',
        fail_closed: Boolean(compCfg.fail_closed),
        aliyun_access_key_id: compCfg.aliyun_access_key_id || '',
        aliyun_endpoint: compCfg.aliyun_endpoint || '',
        tencent_secret_id: compCfg.tencent_secret_id || '',
        tencent_region: compCfg.tencent_region || '',
        webhook_url: compCfg.webhook_url || '',
        retention_days: Number(compCfg.retention_days) || 180,
      };
      if (compCfg.aliyun_access_key_secret && !String(compCfg.aliyun_access_key_secret).includes('***')) {
        payload.aliyun_access_key_secret = compCfg.aliyun_access_key_secret;
      }
      if (compCfg.tencent_secret_key && !String(compCfg.tencent_secret_key).includes('***')) {
        payload.tencent_secret_key = compCfg.tencent_secret_key;
      }
      if (compCfg.webhook_secret && !String(compCfg.webhook_secret).includes('***')) {
        payload.webhook_secret = compCfg.webhook_secret;
      }
      const res = await adminApi.saveImCompliance(payload);
      if (res.config) setCompCfg((prev: any) => ({ ...prev, ...res.config }));
      onToast('Argi IM 全站合规与内容安全配置已保存生效');
    } catch (err: any) {
      onToast(err?.message || '保存合规配置失败', false);
    } finally {
      setSavingComp(false);
    }
  };

  const saveTenantPolicyRow = async (t: any) => {
    try {
      await adminApi.updateTenantImPolicy(t.id, {
        plan_tier: t.plan_tier,
        max_bots_per_user: Number(t.max_bots_per_user) || 5,
        daily_bot_create_limit: Number(t.daily_bot_create_limit) || 3,
        allow_cross_tenant_social: Boolean(t.allow_cross_tenant_social),
        require_real_name_for_im: Boolean(t.require_real_name_for_im),
        bot_relay_max_hops: Number(t.bot_relay_max_hops) || 3,
        im_emergency_muted: Boolean(t.im_emergency_muted),
      });
      onToast(`租户「${t.name}」IM 社交与配额策略已保存`);
      await load();
    } catch (err: any) {
      onToast(err?.message || '保存租户 IM 策略失败', false);
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRulePattern.trim()) return;
    try {
      await adminApi.createModerationRule({
        category: newRuleCat,
        match_mode: newRuleMode,
        action: newRuleAction,
        pattern: newRulePattern.trim(),
        enabled: true,
        tenant_id: scopeTenant !== '*' ? scopeTenant : '*',
      });
      setNewRulePattern('');
      onToast('已新增敏感词审核规则并即时生效');
      await load();
    } catch (err: any) {
      onToast(err?.message || '新增规则失败', false);
    }
  };

  const handleResolveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolveModal) return;
    try {
      await adminApi.resolveImReport(resolveModal.id, {
        status: resolveStatus,
        action_taken: resolveStatus === 'dismissed' ? 'none' : resolveAction,
        handle_note: resolveNote.trim(),
      });
      setResolveModal(null);
      setResolveNote('');
      onToast('举报工单已处置完成');
      await load();
    } catch (err: any) {
      onToast(err?.message || '处置举报失败', false);
    }
  };

  const submitBot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createImBot({
        handle: botHandle,
        name: botName,
        role_title: botRole || '数字员工',
        avatar_color: botColor,
        system_prompt: botPrompt,
      });
      setBotModal(false);
      setBotHandle('');
      setBotName('');
      setBotRole('');
      setBotPrompt('');
      onToast('已创建数字员工');
      await load();
    } catch (err: any) {
      onToast(err?.message || '创建失败', false);
    }
  };

  const submitJob = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createScheduledJob({
        name: jobName,
        cron_expr: jobCron,
        prompt: jobPrompt,
        target_channel_id: jobCh,
        target_bot_handle: jobBot,
        webhook_url: jobWebhook,
      });
      setJobModal(false);
      setJobName('');
      setJobPrompt('');
      setJobWebhook('');
      onToast('定时推送任务已创建并进入 Cron 调度队列');
      await load();
    } catch (err: any) {
      onToast(err?.message || '创建定时任务失败', false);
    }
  };

  const pendingReportsCount = reports.filter((r) => r.status === 'pending').length;
  const visibleReports = reportFilter === 'all' ? reports : reports.filter((r) => r.status === reportFilter);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Argi IM 独立端与合规风控治理台"
        subtitle="集中管理全站应急静默、实名/内容安全双侧审核（R-09~R-12）、敏感词库与举报处置、数字员工库、外部 IM 渠道及定时推送"
        actions={
          <div className="flex items-center gap-2">
            <a
              href="/im/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand-soft text-brand hover:bg-brand hover:text-white transition"
            >
              打开 Argi IM 独立端
            </a>
            <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-surface border border-line text-ink hover:bg-subtle cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> 刷新
            </button>
          </div>
        }
      />

      {compCfg.global_emergency_mute && (
        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>全站 Argi IM 应急静默总闸已开启：当前所有租户与用户均已暂停发言（R-11）。</span>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={async () => {
                const res = await adminApi.saveImCompliance({ global_emergency_mute: false });
                if (res.config) setCompCfg((p: any) => ({ ...p, ...res.config }));
                onToast('已解除全站 IM 应急静默');
              }}
              className="px-3 py-1 rounded-lg bg-red-600 text-white font-semibold cursor-pointer shrink-0"
            >
              解除静默
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'compliance' as const, label: '合规风控与应急静默', icon: ShieldAlert },
          { id: 'moderation' as const, label: `敏感词库与审核日志 (${modRules.length})`, icon: ShieldCheck },
          { id: 'reports' as const, label: `举报工单处置${pendingReportsCount ? ` (${pendingReportsCount} 待处理)` : ` (${reports.length})`}`, icon: Flag },
          { id: 'bots' as const, label: `数字员工库 (${bots.length})`, icon: Bot },
          { id: 'connectors' as const, label: `外部 IM 渠道 (${connectors.length})`, icon: Webhook },
          { id: 'cron' as const, label: `Cron 定时推送 (${jobs.length})`, icon: Clock },
          { id: 'channels' as const, label: `公开群聊与广播 (${channels.length})`, icon: Bell },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                tab === t.id ? 'bg-brand text-white border-brand' : 'bg-surface text-ink border-line hover:border-brand/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Compliance & Emergency Controls */}
      {tab === 'compliance' && (
        <div className="space-y-5">
          <Card
            title="全站合规总闸与内容安全引擎（R-09 / R-10 / R-11 / R-12）"
            subtitle="支持全站一键应急静默、实名验证发言门禁、双侧（用户输入 + 数字员工输出）实时审核，以及阿里云/腾讯云/自定义 Webhook 第三方内容安全接口热插拔"
            right={
              canWrite && (
                <button
                  type="button"
                  disabled={savingComp}
                  onClick={saveCompliance}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingComp ? '保存中...' : '保存合规配置'}
                </button>
              )
            }
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
              <div className="p-3.5 rounded-2xl bg-red-500/5 border border-red-500/20 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-red-700 dark:text-red-300">全站应急静默总闸（R-11）</div>
                  <div className="text-[11px] text-muted mt-0.5">开启后全站 Argi IM 立即暂停发言，保留已存消息只读查阅</div>
                </div>
                <ToggleSwitch
                  checked={Boolean(compCfg.global_emergency_mute)}
                  disabled={!canWrite}
                  onChange={(v) => setCompCfg((p: any) => ({ ...p, global_emergency_mute: v }))}
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-ink">启用实名/手机号验证发言门禁（R-10）</div>
                  <div className="text-[11px] text-muted mt-0.5">开启后未完成手机号或实名核验的账号仅可浏览，不可发送消息</div>
                </div>
                <ToggleSwitch
                  checked={Boolean(compCfg.require_real_name)}
                  disabled={!canWrite}
                  onChange={(v) => setCompCfg((p: any) => ({ ...p, require_real_name: v }))}
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-ink">启用输入 + 输出双侧内容审核（R-09）</div>
                  <div className="text-[11px] text-muted mt-0.5">对人类发言与数字员工回复均执行敏感词/正则/第三方内容安全实时校验</div>
                </div>
                <ToggleSwitch
                  checked={Boolean(compCfg.moderation_enabled)}
                  disabled={!canWrite}
                  onChange={(v) => setCompCfg((p: any) => ({ ...p, moderation_enabled: v }))}
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-panel border border-line flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-ink">第三方审核通道异常 Fail-Closed（R-12）</div>
                  <div className="text-[11px] text-muted mt-0.5">当配置的外部内容安全接口超时或异常时，默认拒绝放行以确保合规底线</div>
                </div>
                <ToggleSwitch
                  checked={Boolean(compCfg.fail_closed)}
                  disabled={!canWrite}
                  onChange={(v) => setCompCfg((p: any) => ({ ...p, fail_closed: v }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-2xl bg-panel border border-line">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">第三方内容安全通道</label>
                <select
                  value={compCfg.provider || 'local'}
                  disabled={!canWrite}
                  onChange={(e) => setCompCfg((p: any) => ({ ...p, provider: e.target.value }))}
                  className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                >
                  <option value="local">仅内置敏感词库 + 正则引擎（默认）</option>
                  <option value="aliyun">阿里云内容安全（Green CIP）</option>
                  <option value="tencent">腾讯云文本内容安全（TMS）</option>
                  <option value="webhook">自定义内容安全 HTTP Webhook</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">审计与聊天日志留存周期（天）</label>
                <input
                  type="number"
                  min={30}
                  max={3650}
                  value={compCfg.retention_days || 180}
                  disabled={!canWrite}
                  onChange={(e) => setCompCfg((p: any) => ({ ...p, retention_days: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                />
              </div>
              <div className="flex items-end">
                <div className="text-[11px] text-muted leading-relaxed">
                  提示：聊天审核采用「内置词库 → 第三方通道」双层联动；未接入第三方云厂商密钥时保持「仅内置词库」即可零延迟运行。
                </div>
              </div>

              {compCfg.provider === 'aliyun' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">Aliyun AccessKey ID</label>
                    <input value={compCfg.aliyun_access_key_id || ''} onChange={(e) => setCompCfg((p: any) => ({ ...p, aliyun_access_key_id: e.target.value }))} className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">Aliyun AccessKey Secret</label>
                    <input type="password" value={compCfg.aliyun_access_key_secret || ''} placeholder={compCfg.aliyun_secret_configured ? '已配置（留空保持不变）' : '输入密钥'} onChange={(e) => setCompCfg((p: any) => ({ ...p, aliyun_access_key_secret: e.target.value }))} className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">Aliyun Endpoint</label>
                    <input value={compCfg.aliyun_endpoint || ''} onChange={(e) => setCompCfg((p: any) => ({ ...p, aliyun_endpoint: e.target.value }))} className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink" />
                  </div>
                </>
              )}

              {compCfg.provider === 'tencent' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">Tencent SecretId</label>
                    <input value={compCfg.tencent_secret_id || ''} onChange={(e) => setCompCfg((p: any) => ({ ...p, tencent_secret_id: e.target.value }))} className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">Tencent SecretKey</label>
                    <input type="password" value={compCfg.tencent_secret_key || ''} placeholder={compCfg.tencent_secret_configured ? '已配置（留空保持不变）' : '输入密钥'} onChange={(e) => setCompCfg((p: any) => ({ ...p, tencent_secret_key: e.target.value }))} className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">Tencent Region</label>
                    <input value={compCfg.tencent_region || ''} onChange={(e) => setCompCfg((p: any) => ({ ...p, tencent_region: e.target.value }))} className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink" />
                  </div>
                </>
              )}

              {compCfg.provider === 'webhook' && (
                <>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-muted mb-1">审核 Webhook URL（POST JSON，返回 {"{ action: 'pass' | 'block' | 'mask' }"}）</label>
                    <input value={compCfg.webhook_url || ''} placeholder="https://sec.example.com/moderate" onChange={(e) => setCompCfg((p: any) => ({ ...p, webhook_url: e.target.value }))} className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-muted mb-1">Webhook 签名密钥（可选）</label>
                    <input type="password" value={compCfg.webhook_secret || ''} placeholder={compCfg.webhook_secret_configured ? '已配置（留空不变）' : '可选'} onChange={(e) => setCompCfg((p: any) => ({ ...p, webhook_secret: e.target.value }))} className="w-full px-3 py-2 text-xs font-mono bg-surface border border-line rounded-xl text-ink" />
                  </div>
                </>
              )}
              <div className="md:col-span-3 pt-2 border-t border-line flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted">
                  已支持本地词库、阿里云绿网 ACS3-HMAC-SHA256、腾讯云天御 TMS TC3-HMAC-SHA256 与 HMAC Webhook 实时核验。
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const r = await adminApi.testImCompliance('这是一条 Argi IM 内容安全通道连通性自检消息。', 'input');
                      onToast(
                        `审核测通 [${r.provider}]：${r.allowed ? '放行' : '拦截'}（${r.status}，${r.latency_ms}ms）${r.reason ? ' · ' + r.reason : ''}`,
                        r.allowed,
                      );
                    } catch (e: any) {
                      onToast(e?.message || '审核测通失败', false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl border border-line bg-surface text-xs font-medium text-brand hover:border-brand cursor-pointer"
                >
                  测试当前审核通道
                </button>
              </div>
            </div>
          </Card>

          <Card
            title="租户级 Argi IM 社交、数字员工配额与静默策略（R-01 / R-02 / R-05 / R-06）"
            subtitle="按租户独立配置数字员工配额上限、跨企社交开关、实名门禁及租户级应急静默"
          >
            <div className="space-y-3">
              {compTenants.map((t, idx) => (
                <div key={t.id} className="p-4 rounded-2xl bg-panel border border-line space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-ink">{t.name}</span>
                      <span className="text-[11px] font-mono text-muted">{t.id}</span>
                      <Badge tone={t.im_emergency_muted ? 'red' : 'green'}>
                        {t.im_emergency_muted ? '租户静默中' : '运行正常'}
                      </Badge>
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => saveTenantPolicyRow(t)}
                        className="px-3 py-1 rounded-lg text-xs font-semibold bg-brand text-white cursor-pointer"
                      >
                        保存该租户策略
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                    <div>
                      <label className="block text-[10px] text-muted mb-1">套餐等级</label>
                      <select
                        value={t.plan_tier || 'enterprise'}
                        disabled={!canWrite}
                        onChange={(e) => setCompTenants((prev) => prev.map((x, i) => (i === idx ? { ...x, plan_tier: e.target.value } : x)))}
                        className="w-full px-2 py-1.5 bg-surface border border-line rounded-lg text-xs text-ink"
                      >
                        <option value="free">免费版</option>
                        <option value="pro">专业版</option>
                        <option value="enterprise">企业版</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-muted mb-1">单人数字员工上限</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={t.max_bots_per_user ?? 5}
                        disabled={!canWrite}
                        onChange={(e) => setCompTenants((prev) => prev.map((x, i) => (i === idx ? { ...x, max_bots_per_user: Number(e.target.value) } : x)))}
                        className="w-full px-2 py-1.5 bg-surface border border-line rounded-lg text-xs text-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-muted mb-1">每日创建上限</label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={t.daily_bot_create_limit ?? 3}
                        disabled={!canWrite}
                        onChange={(e) => setCompTenants((prev) => prev.map((x, i) => (i === idx ? { ...x, daily_bot_create_limit: Number(e.target.value) } : x)))}
                        className="w-full px-2 py-1.5 bg-surface border border-line rounded-lg text-xs text-ink"
                      />
                    </div>
                    <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface border border-line cursor-pointer">
                      <span className="text-[11px] text-ink">跨企社交</span>
                      <input
                        type="checkbox"
                        checked={Boolean(t.allow_cross_tenant_social)}
                        disabled={!canWrite}
                        onChange={(e) => setCompTenants((prev) => prev.map((x, i) => (i === idx ? { ...x, allow_cross_tenant_social: e.target.checked } : x)))}
                        className="accent-[var(--brand-purple)]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-surface border border-line cursor-pointer">
                      <span className="text-[11px] text-ink">实名门禁</span>
                      <input
                        type="checkbox"
                        checked={Boolean(t.require_real_name_for_im)}
                        disabled={!canWrite}
                        onChange={(e) => setCompTenants((prev) => prev.map((x, i) => (i === idx ? { ...x, require_real_name_for_im: e.target.checked } : x)))}
                        className="accent-[var(--brand-purple)]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-red-500/5 border border-red-500/20 cursor-pointer">
                      <span className="text-[11px] text-red-600 dark:text-red-400">租户静默</span>
                      <input
                        type="checkbox"
                        checked={Boolean(t.im_emergency_muted)}
                        disabled={!canWrite}
                        onChange={(e) => setCompTenants((prev) => prev.map((x, i) => (i === idx ? { ...x, im_emergency_muted: e.target.checked } : x)))}
                        className="accent-red-600"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card
            title={`用户 IM 发言状态与实名核验治理（${compUsers.length}）`}
            subtitle="支持管理员对单个账号即时禁言、封禁 IM 权限或人工标记实名核验状态"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-[11px] text-muted">
                    <th className="py-2 pr-3">用户</th>
                    <th className="py-2 pr-3">Argi ID</th>
                    <th className="py-2 pr-3">实名状态</th>
                    <th className="py-2 pr-3">IM 发言状态</th>
                    <th className="py-2 text-right">快捷处置</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {compUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-ink">{u.display_name}</div>
                        <div className="text-[10px] text-muted font-mono">@{u.username} · {u.tenant_id}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-brand">{u.argi_id || '—'}</td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={u.real_name_status === 'verified' ? 'green' : 'default'}>
                          {u.real_name_status === 'verified' ? '已实名' : u.real_name_status === 'restricted' ? '受限' : '未实名'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge tone={u.im_status === 'banned' ? 'red' : u.im_status === 'muted' ? 'amber' : 'green'}>
                          {u.im_status === 'banned' ? '已封禁' : u.im_status === 'muted' ? '禁言中' : '正常'}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canWrite && u.real_name_status !== 'verified' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.updateUserImStatus(u.id, { real_name_status: 'verified' });
                                onToast(`已将 ${u.display_name} 标记为已实名`);
                                await load();
                              }}
                              className="px-2 py-1 rounded-lg border border-line bg-surface hover:border-brand text-[11px] cursor-pointer"
                            >
                              标记实名
                            </button>
                          )}
                          {canWrite && (
                            <select
                              value={u.im_status || 'active'}
                              onChange={async (e) => {
                                await adminApi.updateUserImStatus(u.id, { im_status: e.target.value });
                                onToast(`已更新 ${u.display_name} IM 状态为 ${e.target.value}`);
                                await load();
                              }}
                              className="px-2 py-1 rounded-lg border border-line bg-surface text-[11px] text-ink"
                            >
                              <option value="active">正常发言</option>
                              <option value="muted">禁言</option>
                              <option value="banned">封禁 IM</option>
                            </select>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 2: Moderation Rules & Audit Logs */}
      {tab === 'moderation' && (
        <div className="space-y-5">
          <Card
            title={`敏感词与正则审核词库（${modRules.length}）`}
            subtitle="发送前与数字员工回复输出前双向生效；命中拦截时留痕审计，不会写入聊天主表"
          >
            {canWrite && (
              <form onSubmit={handleAddRule} className="grid grid-cols-1 md:grid-cols-6 gap-2.5 mb-4 p-3.5 rounded-2xl bg-panel border border-line">
                <select value={newRuleCat} onChange={(e) => setNewRuleCat(e.target.value)} className="px-2.5 py-2 text-xs bg-surface border border-line rounded-xl text-ink">
                  {Object.entries(RULE_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select value={newRuleMode} onChange={(e) => setNewRuleMode(e.target.value)} className="px-2.5 py-2 text-xs bg-surface border border-line rounded-xl text-ink">
                  <option value="keyword">关键词包含</option>
                  <option value="regex">正则表达式</option>
                </select>
                <select value={newRuleAction} onChange={(e) => setNewRuleAction(e.target.value)} className="px-2.5 py-2 text-xs bg-surface border border-line rounded-xl text-ink">
                  <option value="block">直接拦截</option>
                  <option value="mask">脱敏打码 (***)</option>
                  <option value="flag">仅留痕放行</option>
                </select>
                <input
                  value={newRulePattern}
                  onChange={(e) => setNewRulePattern(e.target.value)}
                  placeholder="输入敏感词或正则表达式..."
                  className="md:col-span-2 px-3 py-2 text-xs bg-surface border border-line rounded-xl text-ink"
                  required
                />
                <button type="submit" className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> 新增规则
                </button>
              </form>
            )}

            <div className="space-y-2">
              {modRules.length === 0 ? (
                <EmptyState text="暂无审核词库规则" />
              ) : (
                modRules.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-panel border border-line flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge tone={r.action === 'block' ? 'red' : r.action === 'mask' ? 'amber' : 'default'}>
                        {RULE_ACTION_LABEL[r.action] || r.action}
                      </Badge>
                      <Badge tone="brand">{RULE_CATEGORY_LABEL[r.category] || r.category}</Badge>
                      <span className="font-mono font-semibold text-ink">{r.pattern}</span>
                      <span className="text-[10px] text-muted">({r.match_mode} · 租户 {r.tenant_id})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ToggleSwitch
                        checked={Boolean(r.enabled)}
                        disabled={!canWrite}
                        onChange={async (v) => {
                          await adminApi.updateModerationRule(r.id, { enabled: v });
                          await load();
                        }}
                      />
                      {canWrite && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.deleteModerationRule(r.id);
                            onToast('已删除审核规则');
                            await load();
                          }}
                          className="p-1 text-muted hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card title={`内容审核留痕日志（最近 ${modLogs.length} 条）`} subtitle="记录每一次拦截、脱敏或标记事件，支持合规溯源审查">
            {modLogs.length === 0 ? (
              <EmptyState text="暂无命中审核拦截记录" />
            ) : (
              <div className="space-y-2">
                {modLogs.map((lg) => (
                  <div key={lg.id} className="p-3 rounded-xl bg-panel border border-line text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Badge tone={lg.action === 'block' ? 'red' : lg.action === 'mask' ? 'amber' : 'default'}>
                          {lg.direction === 'output' ? '数字员工输出' : '用户输入'} · {RULE_ACTION_LABEL[lg.action] || lg.action}
                        </Badge>
                        <Badge tone="brand">{RULE_CATEGORY_LABEL[lg.category] || lg.category}</Badge>
                        <span className="text-muted">发送者: {lg.sender_id}</span>
                        <span className="font-mono text-[10px] text-muted">引擎: {lg.provider}</span>
                      </div>
                      <span className="font-mono text-[11px] text-muted">{formatTime(lg.created_at)}</span>
                    </div>
                    <div className="text-ink break-all">摘录：{lg.content_excerpt}</div>
                    {lg.matched_pattern && <div className="text-[11px] text-muted font-mono">命中：{lg.matched_pattern}</div>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 3: User Reports Queue */}
      {tab === 'reports' && (
        <Card
          title={`用户举报工单处置队列（${visibleReports.length}）`}
          subtitle="仅在用户主动举报时取证保留单条消息快照；管理后台默认不提供私聊浏览，切实保护隐私边界"
          right={
            <div className="flex items-center gap-1 bg-panel p-0.5 rounded-xl border border-line text-xs">
              {(['all', 'pending', 'resolved', 'dismissed'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setReportFilter(s)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${reportFilter === s ? 'bg-brand text-white font-semibold' : 'text-muted hover:text-ink'}`}
                >
                  {s === 'all' ? '全部' : s === 'pending' ? '待处理' : s === 'resolved' ? '已处置' : '已驳回'}
                </button>
              ))}
            </div>
          }
        >
          {visibleReports.length === 0 ? (
            <EmptyState text="暂无匹配条件的举报工单" />
          ) : (
            <div className="space-y-3">
              {visibleReports.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl bg-panel border border-line space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge tone={r.status === 'pending' ? 'red' : r.status === 'resolved' ? 'green' : 'default'}>
                        {r.status === 'pending' ? '待处理' : r.status === 'resolved' ? '已处置' : '已驳回'}
                      </Badge>
                      <Badge tone="brand">对象: {r.target_type}</Badge>
                      <span className="text-xs font-bold text-ink">原因：{r.reason}</span>
                      <span className="text-[11px] text-muted">举报人：{r.reporter_name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-muted">{formatTime(r.created_at)}</span>
                      {r.status === 'pending' && canWrite && (
                        <button
                          type="button"
                          onClick={() => {
                            setResolveModal(r);
                            setResolveStatus('resolved');
                            setResolveAction(r.target_type === 'message' ? 'delete_message' : r.target_type === 'bot' ? 'disable_bot' : 'mute_user');
                            setResolveNote('');
                          }}
                          className="px-3 py-1 rounded-lg text-xs font-semibold bg-brand text-white cursor-pointer"
                        >
                          立即处置
                        </button>
                      )}
                    </div>
                  </div>
                  {r.detail && <div className="text-xs text-muted">补充说明：{r.detail}</div>}
                  {r.snapshot && Object.keys(r.snapshot).length > 0 && (
                    <div className="p-2.5 rounded-xl bg-surface border border-line text-[11px] font-mono text-ink whitespace-pre-wrap break-all">
                      取证快照：{JSON.stringify(r.snapshot, null, 0)}
                    </div>
                  )}
                  {r.status !== 'pending' && (
                    <div className="text-[11px] text-muted">
                      处置动作：{r.action_taken || 'none'} {r.handle_note ? `· 备注：${r.handle_note}` : ''}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Tab 4: Digital Employees */}
      {tab === 'bots' && (
        <Card
          title="数字员工库（支持群内 @handle 并行协同与私聊）"
          subtitle="包含内置专家数字员工、企业级数字员工及用户个人创建的数字员工，可按权限启停管理"
          right={
            canWrite && (
              <button type="button" onClick={() => setBotModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> 新增数字员工
              </button>
            )
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bots.map((b) => (
              <div key={b.id} className="p-4 rounded-2xl bg-panel border border-line space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BotRoleAvatar handle={b.handle} name={b.name} color={b.avatar_color} size={36} rounded="xl" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-ink">{b.name}</span>
                        <span className="text-[11px] font-mono text-brand">@{b.handle}</span>
                        {b.is_system && <Badge tone="brand">内置</Badge>}
                        <Badge tone={b.scope === 'personal' ? 'amber' : 'default'}>
                          {b.scope === 'personal' ? '个人' : '企业'} · {b.visibility || 'tenant'}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted truncate">{b.role_title}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ToggleSwitch
                      checked={Boolean(b.enabled)}
                      disabled={!canWrite}
                      onChange={async (v) => {
                        await adminApi.updateImBot(b.id, { enabled: v });
                        onToast(`数字员工 @${b.handle} 已${v ? '启用' : '停用'}`);
                        await load();
                      }}
                    />
                    {!b.is_system && canWrite && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminApi.deleteImBot(b.id);
                          onToast(`已删除 @${b.handle}`);
                          await load();
                        }}
                        className="p-1 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted line-clamp-2 leading-relaxed">{b.system_prompt}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Tab 5: External IM Connectors Governance */}
      {tab === 'connectors' && (
        <div className="space-y-4">
          <Card
            title="外部 IM 渠道开放策略（全站治理开关）"
            subtitle="控制是否允许用户在工作台自助配置个人飞书 / 企微 / 钉钉 / Telegram / Slack / Discord / 自定义渠道，并配置平台白名单"
            right={
              canWrite && (
                <button
                  type="button"
                  disabled={savingPolicy}
                  onClick={async () => {
                    setSavingPolicy(true);
                    try {
                      await adminApi.updateImConnectorPolicy(connPolicy);
                      onToast('外部 IM 渠道治理策略已保存生效');
                    } catch (err: any) {
                      onToast(err?.message || '保存策略失败', false);
                    } finally {
                      setSavingPolicy(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {savingPolicy ? '保存中...' : '保存渠道策略'}
                </button>
              )
            }
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-panel border border-line">
                <div>
                  <div className="text-xs font-semibold text-ink">允许成员自助接入个人私有 IM 渠道</div>
                  <div className="text-[11px] text-muted mt-0.5">
                    开启后，每个登录用户可在工作台「Argi IM 协作 → 我的 IM 渠道」中自助绑定自己的飞书、企微、钉钉等机器人（密钥严格个人隔离）
                  </div>
                </div>
                <ToggleSwitch
                  checked={Boolean(connPolicy.allow_personal_connectors)}
                  disabled={!canWrite}
                  onChange={(v) => setConnPolicy((prev) => ({ ...prev, allow_personal_connectors: v }))}
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-ink">开放接入的外部 IM 渠道白名单</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {connProviders.map((p) => {
                    const checked = connPolicy.allowed_providers.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs transition ${
                          checked ? 'bg-brand-soft/40 border-brand/35 text-ink' : 'bg-panel border-line text-muted'
                        } ${canWrite ? 'cursor-pointer' : 'opacity-60'}`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <ImProviderIcon provider={p.id} size={18} withBadge />
                          <span className="font-medium truncate">{p.name}</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canWrite}
                          onChange={(e) => {
                            const on = e.target.checked;
                            setConnPolicy((prev) => ({
                              ...prev,
                              allowed_providers: on
                                ? Array.from(new Set([...prev.allowed_providers, p.id]))
                                : prev.allowed_providers.filter((x) => x !== p.id),
                            }));
                          }}
                          className="accent-[var(--brand-purple)]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          <Card
            title={`全站已接入外部 IM 渠道总览（${connectors.length}）`}
            subtitle="所有平台密钥已自动脱敏；个人私有渠道按账号严格隔离，支持管理员应急停用、查看回调日志与删除"
          >
            {connectors.length === 0 ? (
              <EmptyState text="暂无已配置的外部 IM 渠道。用户可在工作台「Argi IM 协作 → 我的 IM 渠道」自助添加飞书 / 企微 / 钉钉 / Telegram 等渠道。" />
            ) : (
              <div className="space-y-2.5">
                {connectors.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-2xl bg-panel border border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <ImProviderIcon provider={c.provider} size={18} withBadge />
                        <span className="text-xs font-bold text-ink">{c.name}</span>
                        <Badge tone="default">{c.provider_name}</Badge>
                        <Badge tone={c.bidirectional ? 'brand' : 'default'}>{c.bidirectional ? '双向对话' : '群推送'}</Badge>
                        <Badge tone={c.scope === 'personal' ? 'green' : 'amber'}>
                          {c.scope === 'personal' ? `个人 · @${c.owner_id}` : '团队共享'}
                        </Badge>
                        <Badge tone={c.last_status === 'ok' ? 'green' : c.last_status === 'error' ? 'red' : 'default'}>
                          {c.last_status || 'idle'}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted font-mono flex flex-wrap gap-3">
                        <span>ID: {c.id}</span>
                        <span>租户: {c.tenant_id}</span>
                        <span>数字员工: @{c.bot_handle}</span>
                        <span>入站 {c.inbound_count || 0} / 出站 {c.outbound_count || 0}</span>
                        {c.last_active_at && <span>活跃: {formatTime(c.last_active_at)}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const r = await adminApi.listImConnectorLogs(c.id, 30);
                            setLogsModal({ conn: c, items: r.items || [] });
                          } catch (err: any) {
                            onToast(err?.message || '读取日志失败', false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border border-line bg-surface text-ink hover:border-brand cursor-pointer"
                      >
                        <Activity className="w-3.5 h-3.5 text-brand" /> 日志
                      </button>
                      <ToggleSwitch
                        checked={Boolean(c.enabled)}
                        disabled={!canWrite}
                        onChange={async (v) => {
                          await adminApi.updateImConnector(c.id, { enabled: v });
                          onToast(`渠道「${c.name}」已${v ? '启用' : '停用'}`);
                          await load();
                        }}
                      />
                      {canWrite && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`确认删除外部 IM 渠道「${c.name}」？`)) return;
                            await adminApi.deleteImConnector(c.id);
                            onToast(`已删除外部渠道「${c.name}」`);
                            await load();
                          }}
                          className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 6: Scheduled Cron Push */}
      {tab === 'cron' && (
        <Card
          title="Cron 定时推送与自动巡检任务"
          subtitle="按 5 段 Cron 自动唤醒数字员工生成报告，同步推送至 Argi IM 群聊、站内消息中心与外部 Webhook"
          right={
            canWrite && (
              <button type="button" onClick={() => setJobModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> 新建定时推送
              </button>
            )
          }
        >
          {jobs.length === 0 ? (
            <EmptyState text="尚未创建定时推送任务，点击右上角可配置每日早报/巡检推送" />
          ) : (
            <div className="space-y-3">
              {jobs.map((j) => {
                const targetConn = connectors.find((c) => c.id === j.target_connector_id);
                return (
                  <div key={j.id} className="p-4 rounded-2xl bg-panel border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <BotRoleAvatar handle={j.target_bot_handle || 'argi'} size={24} rounded="full" />
                        <span className="text-sm font-bold text-ink">{j.name}</span>
                        <Badge tone="brand">{j.cron_expr}</Badge>
                        {targetConn && (
                          <Badge tone="default">
                            <ImProviderIcon provider={targetConn.provider} size={13} />
                            <span>{targetConn.name}</span>
                          </Badge>
                        )}
                        <Badge tone={j.last_status === 'succeeded' ? 'green' : j.last_status === 'failed' ? 'red' : 'default'}>
                          {j.last_status || 'idle'} · 已运行 {j.run_count || 0} 次
                        </Badge>
                      </div>
                      <p className="text-xs text-muted line-clamp-2">{j.prompt}</p>
                      <div className="text-[11px] text-muted flex flex-wrap gap-3">
                        <span>数字员工：@{j.target_bot_handle}</span>
                        {j.target_channel_id && <span>目标群：{j.target_channel_id}</span>}
                        {j.last_run_at && <span>上次执行：{formatTime(j.last_run_at)}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <ToggleSwitch
                        checked={Boolean(j.enabled)}
                        disabled={!canWrite}
                        onChange={async (v) => {
                          await adminApi.updateScheduledJob(j.id, { enabled: v });
                          onToast(`定时任务「${j.name}」已${v ? '启用' : '暂停'}`);
                          await load();
                        }}
                      />
                      <button
                        type="button"
                        disabled={runningJobId === j.id}
                        onClick={async () => {
                          setRunningJobId(j.id);
                          try {
                            await adminApi.runScheduledJobNow(j.id);
                            onToast(`定时任务「${j.name}」试跑成功并已推送到群聊与消息中心`);
                            await load();
                          } catch (err: any) {
                            onToast(err?.message || '试跑失败', false);
                          } finally {
                            setRunningJobId('');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-surface border border-line text-ink hover:border-brand hover:text-brand cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-3 h-3" />
                        {runningJobId === j.id ? '推送中...' : '立即试跑'}
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.deleteScheduledJob(j.id);
                            onToast(`已删除定时任务「${j.name}」`);
                            await load();
                          }}
                          className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Tab 7: Public Group Channels & Notification Broadcast */}
      {tab === 'channels' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card title="公开与协作群聊频道管理" subtitle="仅展示群聊频道（真人私聊严格隐私隔离，不会暴露在管理后台）">
            <div className="flex gap-2 mb-4">
              <input value={newChName} onChange={(e) => setNewChName(e.target.value)} placeholder="新群聊名称，如：产品增长作战室" className="flex-1 px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink" />
              <button
                type="button"
                onClick={async () => {
                  if (!newChName.trim()) return;
                  await adminApi.createImChannel({ name: newChName.trim() });
                  setNewChName('');
                  onToast('已创建新群聊频道');
                  await load();
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer"
              >
                创建群聊
              </button>
            </div>
            <div className="space-y-2">
              {channels.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-panel border border-line flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-brand" />
                      {c.name}
                      {c.source_object_type && <Badge tone="brand">{c.source_object_type}</Badge>}
                      {c.status && c.status !== 'active' && <Badge tone="amber">{c.status}</Badge>}
                    </div>
                    <div className="text-[11px] text-muted truncate mt-0.5">{c.description || c.id}</div>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`确认删除群聊「${c.name}」及其消息？`)) return;
                        await adminApi.deleteImChannel(c.id);
                        await load();
                      }}
                      className="p-1.5 rounded-lg text-muted hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card title="全员消息中心广播" subtitle="即时推送通知至工作台通知铃铛与阿吉社区消息中心（/community/messages）">
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">通知标题 *</label>
                <input value={bcTitle} onChange={(e) => setBcTitle(e.target.value)} placeholder="例如：本周五下午 3 点举办 AI 工作流实战答疑" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">通知正文</label>
                <textarea rows={4} value={bcBody} onChange={(e) => setBcBody(e.target.value)} placeholder="填写通知详细内容..." className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!bcTitle.trim()) return onToast('请输入通知标题', false);
                  await adminApi.broadcastNotification({
                    title: bcTitle.trim(),
                    body: bcBody.trim(),
                    tenant_id: scopeTenant !== '*' ? scopeTenant : undefined,
                  });
                  setBcTitle('');
                  setBcBody('');
                  onToast('全员通知已推送至工作台与社区消息中心');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> 立即广播通知
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* Modal: Resolve Report */}
      <Modal
        open={Boolean(resolveModal)}
        title={`处置举报工单：${resolveModal?.id || ''}`}
        subtitle={`对象：${resolveModal?.target_type || ''} (${resolveModal?.target_id || ''}) · 原因：${resolveModal?.reason || ''}`}
        onClose={() => setResolveModal(null)}
      >
        <form onSubmit={handleResolveReport} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">工单结论</label>
            <select
              value={resolveStatus}
              onChange={(e) => setResolveStatus(e.target.value as 'resolved' | 'dismissed')}
              className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
            >
              <option value="resolved">确认违规并处置</option>
              <option value="dismissed">未发现违规（驳回举报）</option>
            </select>
          </div>
          {resolveStatus === 'resolved' && (
            <div>
              <label className="block text-xs font-medium text-muted mb-1">联动执行风控动作</label>
              <select
                value={resolveAction}
                onChange={(e) => setResolveAction(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
              >
                {REPORT_ACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-muted mb-1">处置备注（写入审计日志）</label>
            <textarea
              rows={3}
              value={resolveNote}
              onChange={(e) => setResolveNote(e.target.value)}
              placeholder="填写核实情况与处理依据..."
              className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setResolveModal(null)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">确认执行</button>
          </div>
        </form>
      </Modal>

      {/* Modal: Connector Logs */}
      <Modal
        open={Boolean(logsModal)}
        title={`外部 IM 渠道收发审计日志：${logsModal?.conn?.name || ''}`}
        subtitle={`${logsModal?.conn?.provider_name || ''} · 回调 URL: ${logsModal?.conn?.callback_url || ''}`}
        onClose={() => setLogsModal(null)}
        wide
      >
        <div className="space-y-2">
          {(logsModal?.items || []).length === 0 ? (
            <EmptyState text="暂无收发记录" />
          ) : (
            (logsModal?.items || []).map((lg: any) => (
              <div key={lg.id} className="p-3 rounded-xl bg-panel border border-line text-xs space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <Badge tone={lg.status === 'ok' ? 'green' : 'red'}>{lg.direction} · {lg.status}</Badge>
                    {lg.external_user && <span className="text-muted">{lg.external_user}</span>}
                    <span className="font-mono text-muted">{lg.latency_ms}ms</span>
                  </div>
                  <span className="font-mono text-muted">{formatTime(lg.created_at)}</span>
                </div>
                {lg.request_preview && <div className="text-ink">入：{lg.request_preview}</div>}
                {lg.response_preview && <div className="text-muted">出：{lg.response_preview}</div>}
                {lg.error && <div className="text-red-500">错：{lg.error}</div>}
              </div>
            ))
          )}
        </div>
      </Modal>

      {/* Modal: New Digital Employee */}
      <Modal open={botModal} title="新增数字员工" onClose={() => setBotModal(false)}>
        <form onSubmit={submitBot} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">@标识 (英文/数字) *</label>
              <input required value={botHandle} onChange={(e) => setBotHandle(e.target.value)} placeholder="finance" className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">展示名称 *</label>
              <input required value={botName} onChange={(e) => setBotName(e.target.value)} placeholder="财务核算助手" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">职责头衔</label>
              <input value={botRole} onChange={(e) => setBotRole(e.target.value)} placeholder="报表对账与回款提醒" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">头像主题色</label>
              <input type="color" value={botColor} onChange={(e) => setBotColor(e.target.value)} className="w-full h-9 p-1 bg-panel border border-line rounded-xl cursor-pointer" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">角色系统提示词</label>
            <textarea rows={4} value={botPrompt} onChange={(e) => setBotPrompt(e.target.value)} placeholder="描述该数字员工在群聊与私聊中如何思考和回答..." className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBotModal(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">保存创建</button>
          </div>
        </form>
      </Modal>

      {/* Modal: New Scheduled Push Job */}
      <Modal open={jobModal} title="新建 Cron 定时推送任务" onClose={() => setJobModal(false)} wide>
        <form onSubmit={submitJob} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">任务名称 *</label>
            <input required value={jobName} onChange={(e) => setJobName(e.target.value)} placeholder="例如：每日经营数据早报" className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Cron 表达式（5 段：分 时 日 月 周）*</label>
            <input required value={jobCron} onChange={(e) => setJobCron(e.target.value)} className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {CRON_PRESETS.map((p) => (
                <button key={p.expr} type="button" onClick={() => setJobCron(p.expr)} className="px-2 py-0.5 rounded-md text-[11px] bg-panel border border-line text-muted hover:text-brand cursor-pointer">
                  {p.label} ({p.expr})
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted mb-1">推送目标群聊</label>
              <select value={jobCh} onChange={(e) => setJobCh(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                <option value="">仅发消息中心</option>
                {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1">执行数字员工</label>
              <select value={jobBot} onChange={(e) => setJobBot(e.target.value)} className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink">
                {bots.map((b) => <option key={b.id} value={b.handle}>@{b.handle} ({b.name})</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">AI 生成指令 *</label>
            <textarea required rows={3} value={jobPrompt} onChange={(e) => setJobPrompt(e.target.value)} placeholder="请汇总昨日核心进展、待办风险与今日 3 项优先行动..." className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">外部 Webhook（可选，兼容飞书/企微/钉钉群机器人）</label>
            <input value={jobWebhook} onChange={(e) => setJobWebhook(e.target.value)} placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..." className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setJobModal(false)} className="px-4 py-2 rounded-xl text-xs border border-line text-muted cursor-pointer">取消</button>
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand text-white cursor-pointer">保存并启用</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
