import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { api, streamMailAiAssist } from '../lib/api';
import { MAIL_PROVIDER_PRESETS, MailProviderIcon, OdooIcon } from './EcosystemIcons';
import { SmoothTypewriter } from '../lib/smoothTypewriter';
import { MarkdownContent } from './MarkdownContent';
import { ExternalConnectorsPanel } from './ExternalConnectorsPanel';

interface EnterpriseAppsViewProps {
  mailEnabled: boolean;
  odooEnabled: boolean;
  onApprovalsChanged?: () => void;
}

export const EnterpriseAppsView: React.FC<EnterpriseAppsViewProps> = ({
  mailEnabled,
  odooEnabled,
  onApprovalsChanged,
}) => {
  const [subTab, setSubTab] = useState<'mail' | 'odoo' | 'erpnext'>(() => (mailEnabled ? 'mail' : odooEnabled ? 'odoo' : 'erpnext'));
  const [notice, setNotice] = useState('');

  // ---------------- Mail Butler ----------------
  const [mailAccounts, setMailAccounts] = useState<any[]>([]);
  const [platformSmtp, setPlatformSmtp] = useState<any>(null);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [folder, setFolder] = useState('');
  const [mails, setMails] = useState<any[]>([]);
  const [activeMail, setActiveMail] = useState<any | null>(null);
  const [syncingMail, setSyncingMail] = useState(false);
  const [assistingMail, setAssistingMail] = useState(false);
  const [mailStreamText, setMailStreamText] = useState('');
  const stopMailStreamRef = useRef<(() => void) | null>(null);
  const mailWriterRef = useRef<SmoothTypewriter | null>(null);
  const pendingMailItemRef = useRef<any>(null);
  const [showCompose, setShowCompose] = useState(false);
  const [draftTo, setDraftTo] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftReplyTo, setDraftReplyTo] = useState('');
  const [showBindAcc, setShowBindAcc] = useState(false);
  const [accLabel, setAccLabel] = useState('');
  const [accEmail, setAccEmail] = useState('');
  const [accImap, setAccImap] = useState('');
  const [accImapPort, setAccImapPort] = useState(993);
  const [accSmtp, setAccSmtp] = useState('');
  const [accSmtpPort, setAccSmtpPort] = useState(465);
  const [accUseSsl, setAccUseSsl] = useState(true);
  const [accPwd, setAccPwd] = useState('');
  const [detectingMail, setDetectingMail] = useState(false);
  const [detectedInfo, setDetectedInfo] = useState<any>(null);
  const [showAdvancedMail, setShowAdvancedMail] = useState(false);
  const detectTimerRef = useRef<number | null>(null);

  // ---------------- Odoo ERP ----------------
  const [odooCfg, setOdooCfg] = useState<any>(null);
  const [odooModel, setOdooModel] = useState('res.partner');
  const [odooDomain, setOdooDomain] = useState('[]');
  const [odooFields, setOdooFields] = useState('id,name');
  const [odooLimit, setOdooLimit] = useState(20);
  const [odooRows, setOdooRows] = useState<any[] | null>(null);
  const [queryingOdoo, setQueryingOdoo] = useState(false);

  const [writeModel, setWriteModel] = useState('res.partner');
  const [writeAction, setWriteAction] = useState<'create' | 'write'>('create');
  const [writeIds, setWriteIds] = useState('');
  const [writeValues, setWriteValues] = useState('{"name": "示例客户"}');
  const [writeReason, setWriteReason] = useState('');
  const [odooApprovals, setOdooApprovals] = useState<any[]>([]);

  const loadMail = async (accId = selectedAccountId, fld = folder) => {
    if (!mailEnabled) return;
    try {
      const [aRes, mRes, pRes] = await Promise.all([
        api.listMailAccounts(),
        api.listMailMessages(accId, fld),
        api.getPlatformSmtp().catch(() => ({ config: null })),
      ]);
      const accs = aRes.items || [];
      setMailAccounts(accs);
      setPlatformSmtp(pRes.config || null);
      if (!accId && accs.length > 0) setSelectedAccountId(accs[0].id);
      const list = mRes.items || [];
      setMails(list);
      if (activeMail) {
        const refreshed = list.find((x: any) => x.id === activeMail.id);
        if (refreshed) setActiveMail(refreshed);
      } else if (list.length > 0) {
        setActiveMail(list[0]);
      }
    } catch (err: any) {
      setNotice(err?.message || '加载邮件数据失败');
    }
  };

  const runAutoDetect = async (rawEmail: string) => {
    const val = rawEmail.trim();
    if (!val.includes('@') || !val.split('@')[1]?.includes('.')) return;
    setDetectingMail(true);
    try {
      const det = await api.autoDetectMailServer(val);
      setDetectedInfo(det);
      if (det.imap_host) setAccImap(det.imap_host);
      if (det.imap_port) setAccImapPort(Number(det.imap_port) || 993);
      if (det.smtp_host) setAccSmtp(det.smtp_host);
      if (det.smtp_port) setAccSmtpPort(Number(det.smtp_port) || 465);
      if (typeof det.use_ssl === 'boolean') setAccUseSsl(det.use_ssl);
      if (det.provider_name && !accLabel.trim()) setAccLabel(det.provider_name);
      if (!det.detected) setShowAdvancedMail(true);
    } catch {
      // ignore transient errors
    } finally {
      setDetectingMail(false);
    }
  };

  const handleAccEmailChange = (val: string) => {
    setAccEmail(val);
    if (detectTimerRef.current) window.clearTimeout(detectTimerRef.current);
    if (val.includes('@') && val.split('@')[1]?.includes('.')) {
      detectTimerRef.current = window.setTimeout(() => {
        void runAutoDetect(val);
      }, 450);
    } else {
      setDetectedInfo(null);
    }
  };

  const loadOdoo = async () => {
    if (!odooEnabled) return;
    try {
      const [cRes, aRes] = await Promise.all([api.getOdooConfig(), api.listOdooWriteApprovals()]);
      setOdooCfg(cRes.config || null);
      const allowed = cRes.config?.allowed_models || [];
      if (allowed.length > 0 && !allowed.includes(odooModel)) {
        setOdooModel(allowed[0]);
        setWriteModel(allowed[0]);
      }
      setOdooApprovals(aRes.items || []);
    } catch (err: any) {
      setNotice(err?.message || '加载 Odoo ERP 配置失败');
    }
  };

  useEffect(() => {
    if (subTab === 'mail') loadMail();
    if (subTab === 'odoo') loadOdoo();
  }, [subTab]);

  useEffect(() => {
    if (subTab === 'mail' && mailEnabled) loadMail(selectedAccountId, folder);
  }, [selectedAccountId, folder]);

  const handleSyncMail = async () => {
    if (!selectedAccountId || selectedAccountId === 'platform') {
      setNotice('请先在下拉框选择一个已绑定的自有邮箱再拉取收件箱（平台代发通道仅用于发信）');
      return;
    }
    setSyncingMail(true);
    try {
      const res = await api.syncMailAccount(selectedAccountId);
      setNotice(`IMAP 同步完成，拉取 ${res.synced || 0} 封新邮件`);
      await loadMail(selectedAccountId, folder);
    } catch (err: any) {
      setNotice(err?.message || 'IMAP 同步失败');
    } finally {
      setSyncingMail(false);
    }
  };

  const handleBindAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accEmail.trim()) return;
    try {
      const res = await api.createMailAccount({
        label: accLabel.trim() || detectedInfo?.provider_name || accEmail.trim(),
        email: accEmail.trim(),
        imap_host: accImap.trim(),
        imap_port: accImapPort,
        smtp_host: accSmtp.trim(),
        smtp_port: accSmtpPort,
        use_ssl: accUseSsl,
        password: accPwd,
      });
      setAccLabel('');
      setAccEmail('');
      setAccImap('');
      setAccSmtp('');
      setAccPwd('');
      setDetectedInfo(null);
      setShowAdvancedMail(false);
      setShowBindAcc(false);
      if (res.item?.id) setSelectedAccountId(res.item.id);
      const autoHint = res.item?.smtp_host ? `（已自动配置 ${res.item.smtp_host}）` : '';
      setNotice(`已绑定自有邮箱「${res.item?.label || res.item?.email}」${autoHint}`);
      await loadMail(res.item?.id || '', folder);
    } catch (err: any) {
      setNotice(err?.message || '绑定邮箱失败');
    }
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const accId = selectedAccountId || mailAccounts[0]?.id || 'platform';
    try {
      const res = await api.createMailDraft({
        account_id: accId,
        to_addrs: draftTo.trim(),
        subject: draftSubject.trim(),
        body: draftBody.trim(),
        reply_to: accId === 'platform' ? draftReplyTo.trim() : undefined,
      });
      setDraftTo('');
      setDraftSubject('');
      setDraftBody('');
      setDraftReplyTo('');
      setShowCompose(false);
      setActiveMail(res.item);
      setNotice(
        res.mode === 'platform_relay'
          ? '已通过「平台免配置代发通道」保存草稿，可点击 AI 润色或提交外发审批'
          : '邮件草稿已保存，可点击 AI 优化或提交外发审批',
      );
      await loadMail(selectedAccountId, folder);
    } catch (err: any) {
      setNotice(err?.message || '创建草稿失败');
    }
  };

  useEffect(() => {
    return () => {
      stopMailStreamRef.current?.();
      mailWriterRef.current?.cancel();
    };
  }, []);

  const handleAiAssist = () => {
    if (!activeMail || assistingMail) return;
    const targetMailId = activeMail.id;
    stopMailStreamRef.current?.();
    mailWriterRef.current?.cancel();
    pendingMailItemRef.current = null;
    setMailStreamText('');
    setAssistingMail(true);

    const writer = new SmoothTypewriter({
      onUpdate: (visible) => {
        setMailStreamText(visible);
      },
      onDone: () => {
        stopMailStreamRef.current = null;
        mailWriterRef.current = null;
        const finalItem = pendingMailItemRef.current;
        pendingMailItemRef.current = null;
        if (finalItem) {
          setActiveMail(finalItem);
        }
        setMailStreamText('');
        setAssistingMail(false);
        setNotice('AI 已生成邮件要点摘要与专业回复草稿');
        loadMail(selectedAccountId, folder);
      },
    });
    mailWriterRef.current = writer;

    stopMailStreamRef.current = streamMailAiAssist(
      targetMailId,
      '请总结核心要点并起草专业礼貌的中文回复',
      {
        onDelta: (chunk) => {
          writer.push(chunk);
        },
        onDone: (item) => {
          pendingMailItemRef.current = item;
        },
        onEnd: () => {
          writer.finish();
        },
        onError: (err) => {
          writer.cancel();
          mailWriterRef.current = null;
          stopMailStreamRef.current = null;
          setMailStreamText('');
          setAssistingMail(false);
          setNotice(err?.message || 'AI 辅助起草失败');
        },
      },
    );
  };

  const handleRequestMailSend = async () => {
    if (!activeMail) return;
    try {
      const res = await api.requestSendMail(activeMail.id);
      setActiveMail(res.item);
      setNotice(`已提交外发审批单 ${res.approval?.id}，请人工复核确认后执行 SMTP 外发`);
      onApprovalsChanged?.();
      await loadMail(selectedAccountId, folder);
    } catch (err: any) {
      setNotice(err?.message || '提交外发审批失败');
    }
  };

  const handleApproveMailSend = async (decision: 'approve' | 'reject') => {
    if (!activeMail) return;
    try {
      const res = await api.approveSendMail(activeMail.id, decision);
      setActiveMail(res.item);
      setNotice(decision === 'approve' ? '审批通过，邮件已外发完成' : '已拒绝该邮件外发');
      onApprovalsChanged?.();
      await loadMail(selectedAccountId, folder);
    } catch (err: any) {
      setNotice(err?.message || '审批执行失败');
    }
  };

  const handleQueryOdoo = async (e: React.FormEvent) => {
    e.preventDefault();
    setQueryingOdoo(true);
    try {
      const domain = JSON.parse(odooDomain || '[]');
      const fields = odooFields
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.queryOdoo({ model: odooModel, domain, fields, limit: odooLimit });
      setOdooRows(res.records || []);
      setNotice(`只读查询成功：${res.model} 返回 ${res.count} 条记录`);
    } catch (err: any) {
      setNotice(err?.message || 'Odoo 查询失败（请检查 JSON 过滤条件或后台 Odoo 连接配置）');
    } finally {
      setQueryingOdoo(false);
    }
  };

  const handleOdooWriteRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const values = JSON.parse(writeValues || '{}');
      const record_ids = writeIds
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      const res = await api.requestOdooWrite({
        model: writeModel,
        action: writeAction,
        record_ids,
        values,
        reason: writeReason.trim(),
      });
      setWriteReason('');
      setNotice(`已提交 Odoo 写回高危审批单 ${res.approval?.id}，人工批准后才会调用 JSON-RPC 写回`);
      onApprovalsChanged?.();
      await loadOdoo();
    } catch (err: any) {
      setNotice(err?.message || '提交写回审批失败（请检查 JSON 格式）');
    }
  };

  const handleApproveOdoo = async (approvalId: string, decision: 'approve' | 'reject') => {
    try {
      await api.approveOdooWrite(approvalId, decision);
      setNotice(decision === 'approve' ? `审批单 ${approvalId} 已批准并写回 Odoo` : `已拒绝写回单 ${approvalId}`);
      onApprovalsChanged?.();
      await loadOdoo();
    } catch (err: any) {
      setNotice(err?.message || 'Odoo 审批处理失败');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 bg-surface overflow-hidden">
      <header className="h-14 px-4 md:px-6 border-b border-line flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <span className="w-1 h-4 rounded-full bg-brand shrink-0" />
          <h2 className="text-sm font-semibold text-ink">企业应用</h2>
          <div className="flex items-center bg-panel border border-line rounded-full p-0.5 text-xs">
            {mailEnabled && (
              <button
                onClick={() => setSubTab('mail')}
                className={`px-3.5 py-1 rounded-full transition cursor-pointer inline-flex items-center gap-1.5 ${
                  subTab === 'mail' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                邮件管家
              </button>
            )}
            {odooEnabled && (
              <button
                onClick={() => setSubTab('odoo')}
                className={`px-3.5 py-1 rounded-full transition cursor-pointer inline-flex items-center gap-1.5 ${
                  subTab === 'odoo' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
                }`}
              >
                <OdooIcon size={15} />
                Odoo ERP
              </button>
            )}
            <button
              onClick={() => setSubTab('erpnext')}
              className={`px-3.5 py-1 rounded-full transition cursor-pointer inline-flex items-center gap-1.5 ${
                subTab === 'erpnext' ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              ERPNext / MCP
            </button>
          </div>
        </div>
      </header>

      {notice && (
        <div className="px-6 py-2 bg-brand-soft/60 border-b border-brand/15 flex items-center justify-between text-xs text-ink shrink-0">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-muted hover:text-ink cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {subTab === 'mail' && mailEnabled && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Mail List */}
          <aside className="w-80 border-r border-line bg-panel/40 flex flex-col shrink-0">
            <div className="p-3 border-b border-line space-y-2">
              <div className="flex items-center gap-1.5">
                <select
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs bg-surface border border-line rounded-xl text-ink"
                >
                  <option value="">全部发信/收件记录</option>
                  {mailAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label || a.email} ({a.email})
                    </option>
                  ))}
                  {platformSmtp?.allow_user_relay !== false && (
                    <option value="platform">
                      ⚡ 平台免配置代发{platformSmtp?.ready ? `（${platformSmtp.from_email}）` : '（草稿/兜底）'}
                    </option>
                  )}
                </select>
                <button
                  onClick={() => {
                    setShowBindAcc((v) => !v);
                    setShowCompose(false);
                  }}
                  className="px-2 py-1.5 rounded-xl border border-line bg-surface text-[11px] text-brand hover:border-brand/50 cursor-pointer shrink-0"
                  title="绑定企业邮箱"
                >
                  绑定
                </button>
                <button
                  onClick={handleSyncMail}
                  disabled={syncingMail}
                  className="p-1.5 rounded-xl border border-line bg-surface text-muted hover:text-brand cursor-pointer"
                  title="IMAP 拉取新邮件"
                >
                  <RefreshCw className={`w-4 h-4 ${syncingMail ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={() => {
                    setShowCompose((v) => !v);
                    setShowBindAcc(false);
                  }}
                  className="p-1.5 rounded-xl bg-accent text-surface cursor-pointer"
                  title="写新邮件 / 草稿"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-1 text-[11px]">
                {[
                  { id: '', label: '全部' },
                  { id: 'INBOX', label: '收件箱' },
                  { id: 'DRAFTS', label: '草稿' },
                  { id: 'SENT', label: '已发送' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFolder(f.id)}
                    className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
                      folder === f.id ? 'bg-brand-soft text-brand font-semibold' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {showBindAcc && (
              <form onSubmit={handleBindAccount} className="p-3 border-b border-line bg-surface space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-ink">绑定自有邮箱（自动识别 SMTP）</div>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">仅需填邮箱+授权码</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {MAIL_PROVIDER_PRESETS.slice(0, 7).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAccLabel(p.label);
                        setAccImap(p.imap);
                        setAccSmtp(p.smtp);
                        setAccSmtpPort(p.id === 'outlook' ? 587 : 465);
                        setAccImapPort(993);
                        setAccUseSsl(true);
                        setDetectedInfo({
                          detected: true,
                          matched_by: 'preset',
                          provider_id: p.id,
                          provider_name: p.label,
                          imap_host: p.imap,
                          smtp_host: p.smtp,
                          smtp_port: p.id === 'outlook' ? 587 : 465,
                        });
                      }}
                      title={`${p.label}（一键预设 ${p.smtp}）`}
                      className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-lg border text-[10px] transition cursor-pointer ${
                        accSmtp === p.smtp
                          ? 'bg-brand-soft/70 border-brand/40 text-brand font-semibold'
                          : 'bg-panel/60 border-line text-muted hover:text-ink hover:border-brand/30'
                      }`}
                    >
                      <MailProviderIcon presetId={p.id} size={15} />
                      <span className="truncate max-w-full">{p.label.replace('邮箱', '')}</span>
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="email"
                    value={accEmail}
                    onChange={(e) => handleAccEmailChange(e.target.value)}
                    onBlur={() => void runAutoDetect(accEmail)}
                    placeholder="输入邮箱地址（如 name@qq.com / sales@公司域名）*"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                    required
                  />
                  <button
                    type="button"
                    disabled={detectingMail || !accEmail.includes('@')}
                    onClick={() => void runAutoDetect(accEmail)}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-line bg-panel text-[11px] text-brand hover:border-brand/50 disabled:opacity-40 cursor-pointer shrink-0"
                    title="按域名与 DNS MX 自动识别 SMTP/IMAP"
                  >
                    {detectingMail ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                    识别
                  </button>
                </div>

                {detectedInfo && (
                  <div
                    className={`p-2 rounded-lg border text-[11px] space-y-1 ${
                      detectedInfo.detected
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-medium">
                      <MailProviderIcon email={accEmail} imapHost={detectedInfo.imap_host} size={13} />
                      <span className="truncate">
                        {detectedInfo.detected ? '已自动推导：' : '已预填惯例：'}
                        {detectedInfo.provider_name}
                        {detectedInfo.matched_by === 'mx' && detectedInfo.mx_hosts?.[0] ? ` (MX: ${detectedInfo.mx_hosts[0]})` : ''}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono opacity-85 truncate">
                      SMTP {accSmtp || detectedInfo.smtp_host}:{accSmtpPort} · IMAP {accImap || detectedInfo.imap_host}:{accImapPort}
                    </div>
                    {detectedInfo.auth_tip && <div className="text-[10px] opacity-90 leading-snug">{detectedInfo.auth_tip}</div>}
                  </div>
                )}

                <input
                  type="password"
                  value={accPwd}
                  onChange={(e) => setAccPwd(e.target.value)}
                  placeholder="邮箱授权码 / 客户端密码（填好即可收信并以本人邮箱发信）"
                  className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                />

                <button
                  type="button"
                  onClick={() => setShowAdvancedMail((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink cursor-pointer"
                >
                  {showAdvancedMail ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                  高级服务器设置（别名 / SMTP / IMAP，通常无需手填）
                </button>

                {showAdvancedMail && (
                  <div className="space-y-1.5 pt-1 border-t border-line/70">
                    <input
                      value={accLabel}
                      onChange={(e) => setAccLabel(e.target.value)}
                      placeholder="邮箱别名（留空自动取服务商名）"
                      className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                    />
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        value={accImap}
                        onChange={(e) => setAccImap(e.target.value)}
                        placeholder="IMAP 主机"
                        className="col-span-2 px-2 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                      />
                      <input
                        type="number"
                        value={accImapPort}
                        onChange={(e) => setAccImapPort(Number(e.target.value) || 993)}
                        placeholder="993"
                        className="px-2 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        value={accSmtp}
                        onChange={(e) => setAccSmtp(e.target.value)}
                        placeholder="SMTP 主机"
                        className="col-span-2 px-2 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                      />
                      <input
                        type="number"
                        value={accSmtpPort}
                        onChange={(e) => setAccSmtpPort(Number(e.target.value) || 465)}
                        placeholder="465"
                        className="px-2 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-muted cursor-pointer">
                      <input type="checkbox" checked={accUseSsl} onChange={(e) => setAccUseSsl(e.target.checked)} className="accent-brand" />
                      启用 SSL / STARTTLS 加密传输
                    </label>
                  </div>
                )}

                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => setShowBindAcc(false)} className="px-2 py-1 text-xs text-muted cursor-pointer">
                    取消
                  </button>
                  <button type="submit" className="px-3 py-1 rounded-full bg-accent text-surface text-xs cursor-pointer">
                    保存绑定
                  </button>
                </div>
              </form>
            )}

            {showCompose && (
              <form onSubmit={handleCreateDraft} className="p-3 border-b border-line bg-surface space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-ink">起草新邮件</div>
                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-brand-soft text-brand">
                    {(!selectedAccountId || selectedAccountId === 'platform') && mailAccounts.length === 0 ? (
                      <>
                        <Zap className="w-2.5 h-2.5" /> 平台免配置代发
                      </>
                    ) : selectedAccountId === 'platform' ? (
                      <>
                        <Zap className="w-2.5 h-2.5" /> 平台免配置代发
                      </>
                    ) : (
                      '本人邮箱直发'
                    )}
                  </span>
                </div>
                <input
                  value={draftTo}
                  onChange={(e) => setDraftTo(e.target.value)}
                  placeholder="收件人邮箱 *"
                  className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                  required
                />
                {(selectedAccountId === 'platform' || (!selectedAccountId && mailAccounts.length === 0)) && (
                  <input
                    type="email"
                    value={draftReplyTo}
                    onChange={(e) => setDraftReplyTo(e.target.value)}
                    placeholder="对方回复接收邮箱（Reply-To，留空自动用你的账号邮箱）"
                    className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                  />
                )}
                <input
                  value={draftSubject}
                  onChange={(e) => setDraftSubject(e.target.value)}
                  placeholder="邮件主题 *"
                  className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                  required
                />
                <textarea
                  rows={3}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  placeholder="邮件正文（写个提纲即可，保存后可点「AI 一键润色/草拟」）..."
                  className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                  required
                />
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => setShowCompose(false)} className="px-2 py-1 text-xs text-muted cursor-pointer">
                    取消
                  </button>
                  <button type="submit" className="px-3 py-1 rounded-full bg-accent text-surface text-xs cursor-pointer">
                    保存草稿
                  </button>
                </div>
              </form>
            )}

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {mails.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted px-4">
                  暂无邮件记录。点击右上角 + 起草邮件，或请管理员在后台绑定企业邮箱后同步收件。
                </div>
              ) : (
                mails.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setActiveMail(m)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer space-y-1 ${
                      activeMail?.id === m.id
                        ? 'bg-brand-soft/60 border-brand/30'
                        : 'bg-surface border-line hover:border-brand/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink truncate">{m.subject || '(无主题)'}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] shrink-0 ${
                          m.status === 'pending_approval'
                            ? 'bg-amber-500/15 text-amber-600'
                            : m.status === 'sent'
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : m.status === 'rejected'
                                ? 'bg-red-500/15 text-red-600'
                                : 'bg-panel text-muted'
                        }`}
                      >
                        {m.status === 'pending_approval'
                          ? '待审批'
                          : m.status === 'sent'
                            ? '已外发'
                            : m.status === 'rejected'
                              ? '已拒绝'
                              : m.folder}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted truncate flex items-center gap-1.5">
                      <MailProviderIcon email={m.from_addr || m.to_addrs} size={13} />
                      <span className="truncate">{m.from_addr || m.to_addrs}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Right Mail Detail & AI Assist & Approval Gate */}
          <section className="flex-1 overflow-y-auto p-5 md:p-7">
            {!activeMail ? (
              <div className="h-full flex items-center justify-center text-xs text-muted">
                选择左侧邮件查看正文，使用 AI 摘要与草拟回复，外发前必须经人工安全审批门确认
              </div>
            ) : (
              <div className="max-w-3xl mx-auto space-y-5">
                <div className="space-y-1.5 pb-4 border-b border-line">
                  <div className="flex items-center gap-2.5">
                    <MailProviderIcon email={activeMail.from_addr || activeMail.to_addrs} size={18} withBadge />
                    <h3 className="text-base font-semibold text-ink">{activeMail.subject}</h3>
                  </div>
                  <div className="text-xs text-muted flex flex-wrap gap-4">
                    {activeMail.from_addr && <span>发件人：{activeMail.from_addr}</span>}
                    {activeMail.to_addrs && <span>收件人：{activeMail.to_addrs}</span>}
                    <span>时间：{activeMail.created_at}</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-panel border border-line text-sm text-ink whitespace-pre-wrap leading-relaxed">
                  {activeMail.body || '(空正文)'}
                </div>

                {/* AI Summary & Draft */}
                <div className="p-4 rounded-lg bg-panel border border-line space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <Mail className="w-3.5 h-3.5 text-muted" />
                      邮件摘要与回复草稿
                    </div>
                    <button
                      onClick={handleAiAssist}
                      disabled={assistingMail}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      {assistingMail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      生成摘要与回复草稿
                    </button>
                  </div>
                  {assistingMail ? (
                    <div className="bg-surface border border-line rounded-lg px-3.5 py-3">
                      {mailStreamText ? (
                        <MarkdownContent content={mailStreamText} streaming />
                      ) : (
                        <span className="text-xs text-muted inline-flex items-center gap-1.5">
                          <span>正在阅读邮件内容并流式草拟摘要与回复</span>
                          <span className="argi-stream-caret" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  ) : (
                    <>
                      {activeMail.ai_summary && (
                        <div className="bg-surface border border-line rounded-xl px-3.5 py-2.5 space-y-1">
                          <div className="text-[11px] font-semibold text-brand">要点摘要</div>
                          <MarkdownContent content={String(activeMail.ai_summary)} className="text-xs" />
                        </div>
                      )}
                      {activeMail.ai_draft_reply && (
                        <div className="bg-surface border border-line rounded-xl px-3.5 py-2.5 space-y-1">
                          <div className="text-[11px] font-semibold text-muted">建议回复草稿</div>
                          <MarkdownContent content={String(activeMail.ai_draft_reply)} className="text-xs" />
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Safety Gate Actions */}
                {activeMail.status === 'pending_approval' ? (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
                      <ShieldAlert className="w-4 h-4" />
                      外发邮件高危确认门（审批单 {activeMail.approval_id}）
                    </div>
                    <p className="text-xs text-ink">
                      外发邮件属于不可撤回外部动作，请确认收件人 <b>{activeMail.to_addrs || activeMail.from_addr}</b> 与正文无误后再批准投递。
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleApproveMailSend('approve')}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        批准并外发
                      </button>
                      <button
                        onClick={() => handleApproveMailSend('reject')}
                        className="px-4 py-1.5 rounded-full border border-red-500/40 text-red-600 text-xs font-medium cursor-pointer"
                      >
                        拒绝外发
                      </button>
                    </div>
                  </div>
                ) : activeMail.status !== 'sent' ? (
                  <div className="flex justify-end">
                    <button
                      onClick={handleRequestMailSend}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-accent text-surface text-xs font-medium cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      提交外发审批（接入安全确认门）
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'odoo' && odooEnabled && (
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-5xl mx-auto space-y-5">
            <div className="p-4 rounded-2xl bg-panel border border-line flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5">
                <OdooIcon size={20} withBadge />
                <div>
                  <span className="font-semibold text-ink">Odoo ERP 集成状态：</span>
                  <span className="text-muted">
                    {odooCfg?.url ? `${odooCfg.url} / DB: ${odooCfg.db}` : '未配置 Odoo 服务器地址（可由管理员在后台完成配置）'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {(odooCfg?.allowed_models || []).map((m: string) => (
                  <span key={m} className="px-2 py-0.5 rounded-full bg-surface border border-line font-mono text-[11px] text-brand">
                    {m}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Readonly Query */}
              <form onSubmit={handleQueryOdoo} className="p-5 rounded-2xl bg-panel border border-line space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <Search className="w-4 h-4 text-brand" />
                  白名单安全只读查数（search_read）
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-muted mb-1">业务模型</label>
                    <select
                      value={odooModel}
                      onChange={(e) => setOdooModel(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                    >
                      {(odooCfg?.allowed_models || ['res.partner', 'sale.order', 'product.product']).map((m: string) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-muted mb-1">返回上限</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={odooLimit}
                      onChange={(e) => setOdooLimit(Number(e.target.value) || 20)}
                      className="w-full px-2.5 py-1.5 text-xs bg-surface border border-line rounded-xl text-ink"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-muted mb-1">返回字段（逗号分隔）</label>
                  <input
                    value={odooFields}
                    onChange={(e) => setOdooFields(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-muted mb-1">Domain 过滤条件（JSON 数组）</label>
                  <input
                    value={odooDomain}
                    onChange={(e) => setOdooDomain(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                  />
                </div>
                <button
                  type="submit"
                  disabled={queryingOdoo || !odooCfg?.url}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-accent text-surface text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title={!odooCfg?.url ? '请先由管理员在后台配置 Odoo 地址' : '执行只读查询'}
                >
                  {queryingOdoo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  {odooCfg?.url ? '执行只读查询' : '尚未接入 Odoo'}
                </button>
              </form>

              {/* Writeback Request (Mandatory Approval Gate) */}
              <form onSubmit={handleOdooWriteRequest} className="p-5 rounded-2xl bg-panel border border-line space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  <ShieldAlert className="w-4 h-4" />
                  业务写回申请（强制高危确认门，审批后才写回）
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={writeModel}
                    onChange={(e) => setWriteModel(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                  >
                    {(odooCfg?.allowed_models || ['res.partner', 'sale.order', 'product.product']).map((m: string) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={writeAction}
                    onChange={(e) => setWriteAction(e.target.value as 'create' | 'write')}
                    className="px-2.5 py-1.5 text-xs bg-surface border border-line rounded-xl text-ink"
                  >
                    <option value="create">新增记录 (create)</option>
                    <option value="write">更新记录 (write)</option>
                  </select>
                </div>
                {writeAction === 'write' && (
                  <input
                    value={writeIds}
                    onChange={(e) => setWriteIds(e.target.value)}
                    placeholder="目标记录 ID（逗号分隔，如 12,15）"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                  />
                )}
                <textarea
                  rows={2}
                  value={writeValues}
                  onChange={(e) => setWriteValues(e.target.value)}
                  placeholder='写入字段 JSON，例如 {"name": "新客户"}'
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-surface border border-line rounded-xl text-ink"
                  required
                />
                <input
                  value={writeReason}
                  onChange={(e) => setWriteReason(e.target.value)}
                  placeholder="写回业务原因说明（审计留痕）"
                  className="w-full px-2.5 py-1.5 text-xs bg-surface border border-line rounded-xl text-ink"
                />
                <button
                  type="submit"
                  disabled={!odooCfg?.url}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-600 text-white text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title={!odooCfg?.url ? '请先由管理员在后台配置 Odoo 地址' : '提交写回审批单'}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  {odooCfg?.url ? '提交写回审批单' : '尚未接入 Odoo'}
                </button>
              </form>
            </div>

            {odooRows && (
              <div className="p-4 rounded-2xl bg-panel border border-line space-y-2 overflow-x-auto">
                <div className="text-xs font-semibold text-ink">查询结果（{odooRows.length} 条）</div>
                <pre className="text-[11px] font-mono text-ink whitespace-pre-wrap max-h-64 overflow-y-auto">
                  {JSON.stringify(odooRows, null, 2)}
                </pre>
              </div>
            )}

            {/* Odoo Write Approvals List */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-ink">Odoo 写回审批单记录（{odooApprovals.length}）</div>
              {odooApprovals.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted border border-dashed border-line rounded-2xl">
                  暂无 Odoo 写回审批单
                </div>
              ) : (
                odooApprovals.map((a) => (
                  <div key={a.id} className="p-4 rounded-2xl bg-panel/60 border border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-ink">{a.title}</span>
                        <span className="font-mono text-[11px] text-muted">{a.id}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] ${
                            a.status === 'PENDING'
                              ? 'bg-amber-500/15 text-amber-600'
                              : a.status === 'APPROVED'
                                ? 'bg-emerald-500/15 text-emerald-600'
                                : 'bg-red-500/15 text-red-600'
                          }`}
                        >
                          {a.status === 'PENDING' ? '待审批' : a.status === 'APPROVED' ? '已批准' : a.status === 'REJECTED' ? '已拒绝' : a.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted">{a.reason}</div>
                    </div>
                    {a.status === 'PENDING' && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleApproveOdoo(a.id, 'approve')}
                          className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs cursor-pointer"
                        >
                          批准并写回
                        </button>
                        <button
                          onClick={() => handleApproveOdoo(a.id, 'reject')}
                          className="px-3 py-1 rounded-full border border-red-500/40 text-red-600 text-xs cursor-pointer"
                        >
                          拒绝
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'erpnext' && (
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-5xl mx-auto">
            <ExternalConnectorsPanel defaultTab="erpnext" onApprovalsChanged={onApprovalsChanged} />
          </div>
        </div>
      )}
    </div>
  );
};
