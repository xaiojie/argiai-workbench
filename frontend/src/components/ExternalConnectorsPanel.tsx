import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { McpSkillIcon } from './EcosystemIcons';
import type {
  ErpNextConfig,
  ErpNextDoctypeSchema,
  ErpNextMapPreview,
  McpIndustryPreset,
  McpServerItem,
} from '../types/api';

interface ExternalConnectorsPanelProps {
  defaultTab?: 'mcp' | 'erpnext';
  hideTabSwitcher?: boolean;
  industryScope?: 'all' | 'ai-hardware' | 'engineering';
  onApprovalsChanged?: () => void;
}

const INDUSTRY_LABELS: Record<string, string> = {
  all: '全行业通用',
  'ai-hardware': '电商经营',
  engineering: '工程管理',
  custom: '自定义业务',
};

const SAMPLE_CSV_BY_DOCTYPE: Record<string, string> = {
  'Material Request': `商品编码,材料名称,申请数量,单位,需求日期,项目,备注
SKU-AM-BLADE6,X1 钛合金替换刀片 6 片装,120,Nos,2027-01-05,,低库存安全补货
MAT-TRAY-CONN,桥架标准连接件,60,Nos,2027-01-03,GC-A,B区施工缺料催补`,
  Item: `商品编码,商品名称,分类,单位,单价,备注
SKU-AM-X1,ArgiMow X1 智能割草机,智能硬件,Nos,9200,RTK 无边界定位
SKU-AM-BLADE6,X1 钛合金替换刀片 6 片装,配件耗材,Nos,180,季度耗材`,
  Task: `工单名称,所属项目,进度,截止日期,班组
B区桥架连接件补装,GC-A,0,2027-01-08,机电二班
地下室管线复核验收,GC-B,45,2027-01-10,机电一班`,
  'Purchase Order': `供应商,物料编码,采购数量,采购单价,交货日期,项目
华南精密机电,MAT-TRAY-CONN,100,42,2027-01-04,GC-A`,
};

export const ExternalConnectorsPanel: React.FC<ExternalConnectorsPanelProps> = ({
  defaultTab = 'mcp',
  hideTabSwitcher = false,
  industryScope = 'all',
  onApprovalsChanged,
}) => {
  const [subTab, setSubTab] = useState<'mcp' | 'erpnext'>(defaultTab);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // ---------------- MCP State ----------------
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>([]);
  const [mcpPresets, setMcpPresets] = useState<McpIndustryPreset[]>([]);
  const [canManageTenantMcp, setCanManageTenantMcp] = useState(false);
  const [canManagePlatformMcp, setCanManagePlatformMcp] = useState(false);
  const [mcpApprovals, setMcpApprovals] = useState<any[]>([]);
  const [mcpLoading, setMcpLoading] = useState(false);

  // Add / Edit MCP form
  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<'http' | 'sse' | 'stdio'>('http');
  const [mcpScope, setMcpScope] = useState<'tenant' | 'platform'>('tenant');
  const [mcpIndustryScope, setMcpIndustryScope] = useState<'all' | 'ai-hardware' | 'engineering' | 'custom'>(
    industryScope === 'all' ? 'all' : industryScope,
  );
  const [mcpAccessMode, setMcpAccessMode] = useState<'read_only' | 'read_write_with_approval'>('read_write_with_approval');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpAuthHeader, setMcpAuthHeader] = useState('');
  const [mcpCmd, setMcpCmd] = useState('');
  const [mcpArgs, setMcpArgs] = useState('');
  const [mcpDesc, setMcpDesc] = useState('');
  const [mcpSaving, setMcpSaving] = useState(false);

  // MCP Test & Invoke
  const [mcpTesting, setMcpTesting] = useState('');
  const [mcpTestRes, setMcpTestRes] = useState<Record<string, { ok: boolean; detail: string }>>({});
  const [invokeServer, setInvokeServer] = useState<McpServerItem | null>(null);
  const [invokeTool, setInvokeTool] = useState('');
  const [invokeMode, setInvokeMode] = useState<'auto' | 'read' | 'write'>('auto');
  const [invokeArgs, setInvokeArgs] = useState('{}');
  const [invokeReason, setInvokeReason] = useState('');
  const [invoking, setInvoking] = useState(false);
  const [invokeOutput, setInvokeOutput] = useState<any>(null);

  // ---------------- ERPNext State ----------------
  const [enCfg, setEnCfg] = useState<ErpNextConfig | null>(null);
  const [enCanManage, setEnCanManage] = useState(false);
  const [enDefaultDoctypes, setEnDefaultDoctypes] = useState<string[]>([]);
  const [enSchemas, setEnSchemas] = useState<Record<string, ErpNextDoctypeSchema>>({});
  const [enApprovals, setEnApprovals] = useState<any[]>([]);
  const [enLoading, setEnLoading] = useState(false);

  // ERPNext Config Form
  const [enEnabled, setEnEnabled] = useState(false);
  const [enUrl, setEnUrl] = useState('');
  const [enApiKey, setEnApiKey] = useState('');
  const [enApiSecret, setEnApiSecret] = useState('');
  const [enCompany, setEnCompany] = useState('');
  const [enAllowed, setEnAllowed] = useState<string[]>([]);
  const [enSaving, setEnSaving] = useState(false);
  const [enTesting, setEnTesting] = useState(false);
  const [enTestRes, setEnTestRes] = useState<{ ok: boolean; detail: string } | null>(null);

  // ERPNext Query
  const [enQueryDt, setEnQueryDt] = useState(industryScope === 'engineering' ? 'Task' : 'Item');
  const [enQueryFields, setEnQueryFields] = useState('');
  const [enQueryFilters, setEnQueryFilters] = useState('[]');
  const [enQueryLimit, setEnQueryLimit] = useState(20);
  const [enQuerying, setEnQuerying] = useState(false);
  const [enRows, setEnRows] = useState<any[] | null>(null);

  // ERPNext Tabular Mapper & Write Request
  const [enWriteMode, setEnWriteMode] = useState<'tabular' | 'json'>('tabular');
  const [enMapDt, setEnMapDt] = useState(industryScope === 'engineering' ? 'Task' : 'Material Request');
  const [enRawTable, setEnRawTable] = useState(
    SAMPLE_CSV_BY_DOCTYPE[industryScope === 'engineering' ? 'Task' : 'Material Request'] || '',
  );
  const [enMapping, setEnMapping] = useState(false);
  const [enPreview, setEnPreview] = useState<ErpNextMapPreview | null>(null);
  const [enJsonAction, setEnJsonAction] = useState<'create' | 'update'>('create');
  const [enDocName, setEnDocName] = useState('');
  const [enJsonValues, setEnJsonValues] = useState('{"item_code": "SKU-AM-BLADE6", "item_name": "X1 钛合金刀片 6 片装", "stock_uom": "Nos"}');
  const [enWriteReason, setEnWriteReason] = useState('');
  const [enSubmittingWrite, setEnSubmittingWrite] = useState(false);

  const loadMcp = useCallback(async () => {
    setMcpLoading(true);
    try {
      const [sRes, aRes] = await Promise.all([api.listMcpServers(), api.listMcpWriteApprovals()]);
      setMcpServers(sRes.items || []);
      setMcpPresets(sRes.presets || []);
      setCanManageTenantMcp(Boolean(sRes.can_manage_tenant));
      setCanManagePlatformMcp(Boolean(sRes.can_manage_platform));
      setMcpApprovals(aRes.items || []);
    } catch (e: any) {
      setError(e?.message || '加载外部 MCP 列表失败');
    } finally {
      setMcpLoading(false);
    }
  }, []);

  const loadErpNext = useCallback(async () => {
    setEnLoading(true);
    try {
      const [cRes, aRes] = await Promise.all([api.getErpNextConfig(), api.listErpNextWriteApprovals()]);
      const cfg = cRes.config as ErpNextConfig;
      setEnCfg(cfg);
      setEnCanManage(Boolean(cRes.can_manage));
      setEnDefaultDoctypes(cRes.default_doctypes || []);
      setEnSchemas(cRes.doctype_schemas || {});
      setEnEnabled(Boolean(cfg.enabled));
      setEnUrl(cfg.url || '');
      setEnApiKey(cfg.api_key || '');
      setEnApiSecret(cfg.api_secret || '');
      setEnCompany(cfg.default_company || '');
      setEnAllowed(cfg.allowed_doctypes || cRes.default_doctypes || []);
      setEnApprovals(aRes.items || []);
    } catch (e: any) {
      setError(e?.message || '加载 ERPNext 连接器配置失败');
    } finally {
      setEnLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'mcp') void loadMcp();
    else void loadErpNext();
  }, [subTab, loadMcp, loadErpNext]);

  // ---------------- MCP Actions ----------------
  const applyMcpPreset = (p: McpIndustryPreset) => {
    setMcpName(p.name);
    setMcpTransport(p.transport);
    setMcpUrl(p.url);
    setMcpIndustryScope(p.industry_scope);
    setMcpAccessMode(p.access_mode);
    setMcpDesc(p.description);
    setMcpScope('tenant');
  };

  const handleSaveMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpName.trim()) return;
    setMcpSaving(true);
    setError('');
    setNotice('');
    try {
      const headers: Record<string, string> = {};
      if (mcpAuthHeader.trim()) {
        const val = mcpAuthHeader.trim();
        headers['Authorization'] = val.includes(' ') ? val : `Bearer ${val}`;
      }
      const res = await api.upsertMcpServer({
        name: mcpName.trim(),
        transport: mcpTransport,
        scope: canManagePlatformMcp ? mcpScope : 'tenant',
        industry_scope: mcpIndustryScope,
        access_mode: mcpAccessMode,
        url: mcpTransport === 'stdio' ? '' : mcpUrl.trim(),
        command: mcpTransport === 'stdio' ? mcpCmd.trim() : '',
        args: mcpTransport === 'stdio' ? mcpArgs.split(/\s+/).filter(Boolean) : [],
        headers,
        description: mcpDesc.trim(),
        enabled: true,
      });
      setMcpName('');
      setMcpUrl('');
      setMcpAuthHeader('');
      setMcpCmd('');
      setMcpArgs('');
      setMcpDesc('');
      await loadMcp();
      setNotice(
        `外部 MCP「${res.name}」已保存（${res.scope === 'tenant' ? '当前租户隔离' : '平台全局'}）` +
          (res.hermes_sync?.synced ? '，已同步写入 Hermes 工具链' : ''),
      );
    } catch (err: any) {
      setError(err?.message || '保存 MCP 服务失败');
    } finally {
      setMcpSaving(false);
    }
  };

  const handleToggleAllowedTool = async (srv: McpServerItem, toolName: string) => {
    const allNames = (srv.cached_tools || []).map((t) => t.name);
    const cur = new Set(srv.allowed_tools && srv.allowed_tools.length > 0 ? srv.allowed_tools : allNames);
    if (cur.has(toolName)) cur.delete(toolName);
    else cur.add(toolName);
    const nextList = cur.size === allNames.length ? [] : Array.from(cur);
    try {
      await api.upsertMcpServer({
        name: srv.name,
        transport: srv.transport,
        scope: srv.scope || 'tenant',
        url: srv.url,
        command: srv.command,
        args: srv.args,
        headers: srv.headers,
        env: srv.env,
        enabled: srv.enabled,
        description: srv.description,
        industry_scope: srv.industry_scope || 'all',
        access_mode: srv.access_mode || 'read_write_with_approval',
        allowed_tools: nextList,
        write_tools: srv.write_tools || [],
      });
      await loadMcp();
      setNotice(`已更新「${srv.name}」的工具白名单`);
    } catch (err: any) {
      setError(err?.message || '更新白名单失败');
    }
  };

  const handleTestMcp = async (srv: McpServerItem) => {
    setMcpTesting(srv.name);
    setError('');
    try {
      const r = await api.testMcpServer(srv.name, srv.scope || '');
      setMcpTestRes((prev) => ({ ...prev, [srv.name]: { ok: r.ok, detail: r.detail } }));
      await loadMcp();
    } catch (err: any) {
      setMcpTestRes((prev) => ({ ...prev, [srv.name]: { ok: false, detail: err?.message || '探测失败' } }));
    } finally {
      setMcpTesting('');
    }
  };

  const handleInvokeMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invokeServer || !invokeTool.trim()) return;
    setInvoking(true);
    setError('');
    setNotice('');
    setInvokeOutput(null);
    try {
      const parsedArgs = JSON.parse(invokeArgs || '{}');
      const res = await api.invokeMcpTool(invokeServer.name, {
        tool_name: invokeTool.trim(),
        arguments: parsedArgs,
        mode: invokeMode,
        reason: invokeReason.trim(),
        scope: invokeServer.scope || '',
      });
      if (res.requires_approval) {
        setNotice(`已提交写回审批单 ${res.approval?.id}，请在下方的 MCP 写回审批队列核对参数并批准执行`);
        await loadMcp();
        onApprovalsChanged?.();
      } else {
        setInvokeOutput(res.result);
        setNotice(`只读调用 ${invokeServer.name}.${invokeTool} 成功`);
      }
    } catch (err: any) {
      setError(err?.message || '调用 MCP 工具失败');
    } finally {
      setInvoking(false);
    }
  };

  const handleDecideMcpApproval = async (id: string, decision: 'approve' | 'reject') => {
    setError('');
    setNotice('');
    try {
      const res = await api.decideMcpWriteApproval(id, decision);
      setNotice(
        decision === 'approve'
          ? `已批准并执行外部 MCP 写回（${id}）`
          : `已拒绝外部 MCP 写回申请（${id}）`,
      );
      if (res.result) setInvokeOutput(res.result);
      await loadMcp();
      onApprovalsChanged?.();
    } catch (err: any) {
      setError(err?.message || '处理 MCP 写回审批失败');
    }
  };

  // ---------------- ERPNext Actions ----------------
  const handleSaveErpNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await api.saveErpNextConfig({
        enabled: enEnabled,
        url: enUrl.trim(),
        api_key: enApiKey.trim(),
        api_secret: enApiSecret.trim(),
        default_company: enCompany.trim(),
        allowed_doctypes: enAllowed,
        require_approval_for_write: true,
      });
      setEnCfg(res.config);
      setEnApiKey(res.config.api_key || '');
      setEnApiSecret(res.config.api_secret || '');
      setNotice('ERPNext / Frappe 外部连接器配置已保存（密钥已脱敏保存）');
    } catch (err: any) {
      setError(err?.message || '保存 ERPNext 配置失败');
    } finally {
      setEnSaving(false);
    }
  };

  const handleTestErpNext = async () => {
    setEnTesting(true);
    setEnTestRes(null);
    setError('');
    try {
      const r = await api.testErpNext({
        url: enUrl.trim(),
        api_key: enApiKey.trim(),
        api_secret: enApiSecret.trim(),
      });
      if (r.ok) {
        const verStr = r.versions ? Object.entries(r.versions).map(([k, v]) => `${k} ${v}`).join(' · ') : '';
        setEnTestRes({
          ok: true,
          detail: `连通成功 · 登录身份 ${r.logged_user || '已认证'} · ${r.ms}ms${verStr ? ` · ${verStr}` : ''}`,
        });
      } else {
        setEnTestRes({ ok: false, detail: `连接失败：${r.error || '请检查站点地址与 API Token'}` });
      }
    } catch (err: any) {
      setEnTestRes({ ok: false, detail: err?.message || '连通测试异常' });
    } finally {
      setEnTesting(false);
    }
  };

  const handleQueryErpNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnQuerying(true);
    setError('');
    setNotice('');
    try {
      const filters = JSON.parse(enQueryFilters || '[]');
      const fields = enQueryFields
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      const res = await api.queryErpNext({
        doctype: enQueryDt,
        fields,
        filters,
        limit: enQueryLimit,
      });
      setEnRows(res.records || []);
      setNotice(`已从 ERPNext 拉取 ${res.count} 条 ${res.doctype} 记录`);
    } catch (err: any) {
      setError(err?.message || 'ERPNext 查询失败');
    } finally {
      setEnQuerying(false);
    }
  };

  const handleMapPreview = async () => {
    if (!enRawTable.trim()) return;
    setEnMapping(true);
    setError('');
    setNotice('');
    try {
      const res = await api.mapPreviewErpNext({
        doctype: enMapDt,
        raw_text: enRawTable,
      });
      setEnPreview(res);
      setNotice(
        res.valid
          ? `已自动识别 ${res.row_count} 行数据并映射到 ${res.doctype} 标准单据结构，可直接提交审批或导出标准 CSV`
          : `解析完成，发现 ${res.errors.length} 项必填缺漏，请核对后提交`,
      );
    } catch (err: any) {
      setError(err?.message || '报表映射解析失败');
    } finally {
      setEnMapping(false);
    }
  };

  const handleDownloadMappedCsv = () => {
    if (!enPreview?.standard_csv) return;
    const blob = new Blob([enPreview.standard_csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `erpnext-${enPreview.doctype.toLowerCase().replace(/\s+/g, '-')}-import.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSubmitMappedApproval = async () => {
    if (!enPreview || !enPreview.records?.length) return;
    setEnSubmittingWrite(true);
    setError('');
    setNotice('');
    try {
      const res = await api.requestErpNextWrite({
        doctype: enPreview.doctype,
        action: 'batch_create',
        records: enPreview.records,
        reason: enWriteReason.trim() || `由外部报表自动映射生成 ${enPreview.row_count} 条 ${enPreview.doctype} 草稿单据`,
      });
      setNotice(`已提交 ERPNext 批量写回审批单 ${res.approval?.id}，批准后执行写回`);
      setEnWriteReason('');
      await loadErpNext();
      onApprovalsChanged?.();
    } catch (err: any) {
      setError(err?.message || '提交写回审批失败');
    } finally {
      setEnSubmittingWrite(false);
    }
  };

  const handleSubmitJsonWrite = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnSubmittingWrite(true);
    setError('');
    setNotice('');
    try {
      const values = JSON.parse(enJsonValues || '{}');
      const res = await api.requestErpNextWrite({
        doctype: enMapDt,
        action: enJsonAction,
        doc_name: enJsonAction === 'update' ? enDocName.trim() : '',
        values,
        reason: enWriteReason.trim() || `请求对 ${enMapDt} 执行 ${enJsonAction} 写回`,
      });
      setNotice(`已提交 ERPNext 写回审批单 ${res.approval?.id}，请核对后在下方审批执行`);
      setEnWriteReason('');
      await loadErpNext();
      onApprovalsChanged?.();
    } catch (err: any) {
      setError(err?.message || '提交 ERPNext 写回审批失败');
    } finally {
      setEnSubmittingWrite(false);
    }
  };

  const handleDecideErpNextApproval = async (id: string, decision: 'approve' | 'reject') => {
    setError('');
    setNotice('');
    try {
      const res = await api.decideErpNextWrite(id, decision);
      if (decision === 'approve') {
        const dry = res.result?.dry_run ? '（未绑定真实站点，已记录演练回执；绑定站点后将直写远端 ERPNext）' : '';
        setNotice(`已批准并执行 ERPNext 写回（${id}）${dry}`);
      } else {
        setNotice(`已拒绝 ERPNext 写回单（${id}）`);
      }
      await loadErpNext();
      onApprovalsChanged?.();
    } catch (err: any) {
      setError(err?.message || '处理 ERPNext 写回审批失败');
    }
  };

  const toggleDoctype = (dt: string) => {
    setEnAllowed((prev) => (prev.includes(dt) ? prev.filter((x) => x !== dt) : [...prev, dt]));
  };

  const filteredServers = mcpServers.filter(
    (s) => industryScope === 'all' || !s.industry_scope || s.industry_scope === 'all' || s.industry_scope === industryScope,
  );

  return (
    <div className="space-y-5">
      {!hideTabSwitcher && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-line">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSubTab('mcp')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                subTab === 'mcp'
                  ? 'bg-accent text-surface'
                  : 'text-muted hover:text-ink hover:bg-subtle'
              }`}
            >
              <Plug className="w-3.5 h-3.5" />
              外部行业 MCP（双向读写）
              <span className="opacity-75 tabular-nums">({filteredServers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('erpnext')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                subTab === 'erpnext'
                  ? 'bg-accent text-surface'
                  : 'text-muted hover:text-ink hover:bg-subtle'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              ERPNext / Frappe 连接器
              {enCfg?.configured && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              )}
            </button>
          </div>
          <span className="text-[11px] text-muted">
            松耦合可插拔：不绑死外部系统，只读直出，业务写回强制走人工确认门
          </span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg border border-red-500/25 bg-red-500/10 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="cursor-pointer shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg border border-brand/25 bg-brand-soft text-xs text-ink flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="cursor-pointer shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ==================== TAB 1: EXTERNAL INDUSTRY MCP ==================== */}
      {subTab === 'mcp' && (
        <div className="space-y-5">
          {canManageTenantMcp && (
            <form onSubmit={handleSaveMcp} className="rounded-lg border border-line bg-surface p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-ink">接入外部行业 MCP 服务</h3>
                  <p className="text-xs text-muted mt-0.5">
                    支持标准 Streamable HTTP / SSE 协议；接入后自动注入对话与行业项目群工具链，写回操作走人工审批门。
                  </p>
                </div>
                {mcpPresets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {mcpPresets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyMcpPreset(p)}
                        className="px-2 py-1 rounded-md border border-line bg-panel text-[11px] text-muted hover:text-ink hover:border-brand/40 cursor-pointer"
                      >
                        + {p.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-muted">服务名称 *</span>
                  <input
                    value={mcpName}
                    onChange={(e) => setMcpName(e.target.value)}
                    placeholder="如 erpnext-industry-mcp"
                    className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-lg text-ink"
                    required
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted">传输协议</span>
                  <select
                    value={mcpTransport}
                    onChange={(e) => setMcpTransport(e.target.value as 'http' | 'sse' | 'stdio')}
                    className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-lg text-ink"
                  >
                    <option value="http">Streamable HTTP（推荐）</option>
                    <option value="sse">HTTP SSE</option>
                    {canManagePlatformMcp && <option value="stdio">本地 stdio 进程（仅超管）</option>}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted">适用行业范围</span>
                  <select
                    value={mcpIndustryScope}
                    onChange={(e) => setMcpIndustryScope(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-lg text-ink"
                  >
                    <option value="all">全行业通用</option>
                    <option value="ai-hardware">电商经营</option>
                    <option value="engineering">工程管理</option>
                    <option value="custom">自定义业务</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-muted">读写安全模式</span>
                  <select
                    value={mcpAccessMode}
                    onChange={(e) => setMcpAccessMode(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-lg text-ink"
                  >
                    <option value="read_write_with_approval">双向读写（写回强制审批）</option>
                    <option value="read_only">严格只读（禁止写回）</option>
                  </select>
                </label>
              </div>

              {mcpTransport !== 'stdio' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-muted">服务端 URL *</span>
                    <input
                      value={mcpUrl}
                      onChange={(e) => setMcpUrl(e.target.value)}
                      placeholder="https://mcp.your-erp.com/mcp 或 http://127.0.0.1:8090/mcp"
                      className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                      required
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-muted">鉴权令牌（Authorization Header，保存后自动脱敏）</span>
                    <input
                      type="password"
                      value={mcpAuthHeader}
                      onChange={(e) => setMcpAuthHeader(e.target.value)}
                      placeholder="可选，填 Token 或 token key:secret"
                      className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                    />
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-muted">启动命令 *</span>
                    <input
                      value={mcpCmd}
                      onChange={(e) => setMcpCmd(e.target.value)}
                      placeholder="npx / python3"
                      className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                      required
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-muted">命令参数（空格分隔）</span>
                    <input
                      value={mcpArgs}
                      onChange={(e) => setMcpArgs(e.target.value)}
                      placeholder="-y @modelcontextprotocol/server-filesystem /workspace"
                      className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                    />
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  value={mcpDesc}
                  onChange={(e) => setMcpDesc(e.target.value)}
                  placeholder="用途备注（可选，例如：对接客户金蝶/用友/ERPNext 进销存工具）"
                  className="flex-1 min-w-[220px] px-3 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                />
                {canManagePlatformMcp && (
                  <select
                    value={mcpScope}
                    onChange={(e) => setMcpScope(e.target.value as 'tenant' | 'platform')}
                    className="px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                  >
                    <option value="tenant">当前租户隔离</option>
                    <option value="platform">平台全局共享</option>
                  </select>
                )}
                <button
                  type="submit"
                  disabled={mcpSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {mcpSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  保存外部 MCP
                </button>
              </div>
            </form>
          )}

          {/* Server List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink">已接入外部 MCP 服务（{filteredServers.length}）</h3>
              <button
                type="button"
                onClick={() => void loadMcp()}
                disabled={mcpLoading}
                className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${mcpLoading ? 'animate-spin' : ''}`} />
                刷新
              </button>
            </div>

            {filteredServers.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted border border-dashed border-line rounded-lg bg-surface">
                暂未接入外部行业 MCP 服务。支持租户管理员按需配置 ERP / 仓储 / 造价 / 审批工具端点，即配即用。
              </div>
            ) : (
              filteredServers.map((s) => {
                const test = mcpTestRes[s.name];
                const canEditThis = s.scope === 'platform' ? canManagePlatformMcp : canManageTenantMcp;
                const tools = s.cached_tools || [];
                const wlSet = new Set(s.allowed_tools && s.allowed_tools.length > 0 ? s.allowed_tools : tools.map((t) => t.name));

                return (
                  <div key={`${s.scope || 'platform'}:${s.name}`} className="p-4 rounded-lg bg-surface border border-line space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <McpSkillIcon name={`${s.name} ${s.url || s.command || ''}`} kind="mcp" size={18} />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-ink">{s.name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-panel border border-line text-[10px] font-mono text-muted">
                              {s.transport}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-panel border border-line text-[10px] text-muted">
                              {s.scope === 'tenant' ? '租户隔离' : '平台全局'}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-panel border border-line text-[10px] text-muted">
                              {INDUSTRY_LABELS[s.industry_scope || 'all'] || '通用'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                s.access_mode === 'read_only'
                                  ? 'bg-panel border border-line text-muted'
                                  : 'bg-brand-soft text-brand'
                              }`}
                            >
                              {s.access_mode === 'read_only' ? '严格只读' : '双向 · 审批写回'}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-muted truncate">
                            {s.transport === 'stdio' ? `${s.command} ${(s.args || []).join(' ')}` : s.url}
                          </div>
                          {s.description && <p className="text-xs text-muted">{s.description}</p>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={mcpTesting === s.name}
                          onClick={() => void handleTestMcp(s)}
                          className="px-2.5 py-1 rounded-md border border-line bg-panel text-xs text-ink hover:bg-subtle cursor-pointer"
                        >
                          {mcpTesting === s.name ? '探测中…' : '测通并拉工具'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInvokeServer(s);
                            setInvokeTool(tools[0]?.name || '');
                            setInvokeArgs('{}');
                            setInvokeOutput(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-line bg-panel text-xs text-brand hover:bg-subtle cursor-pointer"
                        >
                          <Play className="w-3 h-3" /> 调试调用
                        </button>
                        {canEditThis && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.toggleMcpServer(s.name, !s.enabled, s.scope || '');
                                await loadMcp();
                              }}
                              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                                s.enabled
                                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-subtle text-muted'
                              }`}
                            >
                              {s.enabled ? '已启用' : '已停用'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteMcpServer(s.name, s.scope || '');
                                await loadMcp();
                              }}
                              className="p-1.5 text-muted hover:text-red-500 cursor-pointer"
                              title="删除 MCP 服务"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {(test || s.last_test_detail) && (
                      <div
                        className={`text-xs flex items-center gap-1.5 ${
                          (test ? test.ok : s.last_test_ok) ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {(test ? test.ok : s.last_test_ok) ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        <span>{test ? test.detail : s.last_test_detail}</span>
                      </div>
                    )}

                    {/* Discovered Tools & Whitelist */}
                    {tools.length > 0 && (
                      <div className="pt-2 border-t border-line space-y-1.5">
                        <div className="text-[11px] text-muted">
                          已发现工具（{tools.length} 个，勾选控制允许调用白名单）：
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {tools.map((t) => {
                            const checked = wlSet.has(t.name);
                            return (
                              <label
                                key={t.name}
                                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-mono ${
                                  checked
                                    ? 'border-brand/35 bg-brand-soft/60 text-ink'
                                    : 'border-line bg-panel text-muted line-through'
                                } ${canEditThis ? 'cursor-pointer' : ''}`}
                                title={t.description || t.name}
                              >
                                {canEditThis && (
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => void handleToggleAllowedTool(s, t.name)}
                                    className="accent-brand"
                                  />
                                )}
                                <span>{t.name}</span>
                                {t.is_write && (
                                  <span className="px-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-sans text-[10px]">
                                    写·需审
                                  </span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Interactive Tool Invoke Drawer/Card */}
          {invokeServer && (
            <form onSubmit={handleInvokeMcp} className="rounded-lg border border-brand/35 bg-surface p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-ink">
                  双向工具调试 · <span className="font-mono text-brand">{invokeServer.name}</span>
                </div>
                <button type="button" onClick={() => setInvokeServer(null)} className="text-muted hover:text-ink cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={invokeTool}
                  onChange={(e) => setInvokeTool(e.target.value)}
                  placeholder="工具名称（如 list_orders / create_po）"
                  className="px-3 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                  required
                />
                <select
                  value={invokeMode}
                  onChange={(e) => setInvokeMode(e.target.value as any)}
                  className="px-3 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                >
                  <option value="auto">自动识别（读直出 / 写走审批）</option>
                  <option value="read">只读查询（直接返回）</option>
                  <option value="write">业务写回（强制人工审批）</option>
                </select>
                <input
                  value={invokeReason}
                  onChange={(e) => setInvokeReason(e.target.value)}
                  placeholder="业务说明（写回时进入审批单）"
                  className="px-3 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                />
              </div>
              <textarea
                rows={3}
                value={invokeArgs}
                onChange={(e) => setInvokeArgs(e.target.value)}
                placeholder='参数 JSON，例如 {"limit": 10}'
                className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={invoking}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {invoking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  执行调用
                </button>
              </div>
              {invokeOutput !== null && (
                <pre className="p-3 rounded-lg bg-panel border border-line text-[11px] font-mono text-ink max-h-56 overflow-auto whitespace-pre-wrap">
                  {typeof invokeOutput === 'string' ? invokeOutput : JSON.stringify(invokeOutput, null, 2)}
                </pre>
              )}
            </form>
          )}

          {/* MCP Write Approvals Queue */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-ink">外部 MCP 写回审批记录（{mcpApprovals.length}）</h3>
            {mcpApprovals.length === 0 ? (
              <div className="py-5 text-center text-xs text-muted border border-dashed border-line rounded-lg bg-surface">
                暂无外部 MCP 写回审批单
              </div>
            ) : (
              mcpApprovals.map((a) => (
                <div key={a.id} className="p-3.5 rounded-lg bg-surface border border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-ink">{a.title}</span>
                      <span className="font-mono text-[11px] text-muted">{a.id}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          a.status === 'PENDING'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : a.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-500/12 text-red-600 dark:text-red-400'
                        }`}
                      >
                        {a.status === 'PENDING' ? '待审批' : a.status === 'APPROVED' ? '已批准写回' : '已拒绝'}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted">{a.reason}</div>
                  </div>
                  {a.status === 'PENDING' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDecideMcpApproval(a.id, 'approve')}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-accent text-surface text-xs font-medium cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> 批准并写回
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDecideMcpApproval(a.id, 'reject')}
                        className="px-3 py-1 rounded-md border border-line text-xs text-muted hover:text-red-600 cursor-pointer"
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
      )}

      {/* ==================== TAB 2: ERPNEXT / FRAPPE CONNECTOR ==================== */}
      {subTab === 'erpnext' && (
        <div className="space-y-5">
          {/* Status Banner */}
          <div className="p-4 rounded-lg border border-line bg-surface flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-brand shrink-0" />
                <span className="text-sm font-semibold text-ink">ERPNext / Frappe 标准可插拔连接器</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                    enCfg?.configured
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'bg-panel border border-line text-muted'
                  }`}
                >
                  {enCfg?.configured ? '已配置站点与 Token' : '未绑定（原生轻表独立运行中）'}
                </span>
              </div>
              <p className="text-xs text-muted">
                松耦合集成，绝不侵入 ERPNext 底表：支持白名单 DocType 只读查数、外部非标 CSV 报表自动字段映射、无 API 老系统导出标准导入表，以及经人工确认门受控写回。
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadErpNext()}
              disabled={enLoading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-line bg-panel text-xs text-ink cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${enLoading ? 'animate-spin' : ''}`} /> 刷新
            </button>
          </div>

          {/* Connection Config Form */}
          <form onSubmit={handleSaveErpNext} className="p-4 sm:p-5 rounded-lg border border-line bg-surface space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-ink">站点认证配置（Frappe Token Auth · 租户隔离）</h3>
              <label className="inline-flex items-center gap-1.5 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={enEnabled}
                  disabled={!enCanManage}
                  onChange={(e) => setEnEnabled(e.target.checked)}
                  className="accent-brand"
                />
                <span>启用 ERPNext 外部连接器</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1 text-xs">
                <span className="text-muted">ERPNext 站点地址 (URL)</span>
                <input
                  value={enUrl}
                  disabled={!enCanManage}
                  onChange={(e) => setEnUrl(e.target.value)}
                  placeholder="https://erp.yourcompany.com"
                  className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink disabled:opacity-60"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted">API Key</span>
                <input
                  value={enApiKey}
                  disabled={!enCanManage}
                  onChange={(e) => setEnApiKey(e.target.value)}
                  placeholder="在 ERPNext 用户页生成"
                  className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink disabled:opacity-60"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted">API Secret</span>
                <input
                  type="password"
                  value={enApiSecret}
                  disabled={!enCanManage}
                  onChange={(e) => setEnApiSecret(e.target.value)}
                  placeholder="保存后自动掩码脱敏"
                  className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink disabled:opacity-60"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-muted">默认公司主体（可选）</span>
                <input
                  value={enCompany}
                  disabled={!enCanManage}
                  onChange={(e) => setEnCompany(e.target.value)}
                  placeholder="如 ArgiMow Hardware Ltd."
                  className="w-full px-3 py-2 text-xs bg-panel border border-line rounded-lg text-ink disabled:opacity-60"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-muted">允许访问的业务单据白名单（DocType）：</div>
              <div className="flex flex-wrap gap-1.5">
                {enDefaultDoctypes.map((dt) => {
                  const on = enAllowed.includes(dt);
                  return (
                    <button
                      key={dt}
                      type="button"
                      disabled={!enCanManage}
                      onClick={() => toggleDoctype(dt)}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition ${
                        on
                          ? 'border-brand/40 bg-brand-soft text-brand font-medium'
                          : 'border-line bg-panel text-muted'
                      } ${enCanManage ? 'cursor-pointer' : 'opacity-70'}`}
                      title={enSchemas[dt]?.label || dt}
                    >
                      {dt}
                    </button>
                  );
                })}
              </div>
            </div>

            {enCanManage && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="text-xs">
                  {enTestRes && (
                    <span className={enTestRes.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                      {enTestRes.detail}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={enTesting || !enUrl.trim()}
                    onClick={() => void handleTestErpNext()}
                    className="px-3 py-1.5 rounded-lg border border-line bg-panel text-xs text-ink hover:bg-subtle cursor-pointer disabled:opacity-45"
                  >
                    {enTesting ? '测试中…' : '测试连接'}
                  </button>
                  <button
                    type="submit"
                    disabled={enSaving}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    {enSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    保存连接配置
                  </button>
                </div>
              </div>
            )}
          </form>

          {/* Bidirectional Workspace: Readonly Query + Report Mapper / Approval Write */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Readonly Query */}
            <form onSubmit={handleQueryErpNext} className="p-4 rounded-lg border border-line bg-surface space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Search className="w-3.5 h-3.5 text-brand" />
                白名单只读查数（GET /api/resource）
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] text-muted">
                  <span>业务单据 DocType</span>
                  <select
                    value={enQueryDt}
                    onChange={(e) => setEnQueryDt(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                  >
                    {(enAllowed.length > 0 ? enAllowed : enDefaultDoctypes).map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-muted">
                  <span>条数上限</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={enQueryLimit}
                    onChange={(e) => setEnQueryLimit(Number(e.target.value) || 20)}
                    className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                  />
                </label>
              </div>
              <label className="block space-y-1 text-[11px] text-muted">
                <span>字段列表（留空自动取该单据默认核心字段）</span>
                <input
                  value={enQueryFields}
                  onChange={(e) => setEnQueryFields(e.target.value)}
                  placeholder={(enSchemas[enQueryDt]?.default_fields || ['name']).join(',')}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                />
              </label>
              <label className="block space-y-1 text-[11px] text-muted">
                <span>Frappe Filters（JSON 数组）</span>
                <input
                  value={enQueryFilters}
                  onChange={(e) => setEnQueryFilters(e.target.value)}
                  placeholder='[["status", "=", "Open"]]'
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                />
              </label>
              <button
                type="submit"
                disabled={enQuerying || !enCfg?.configured}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                {enQuerying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                {enCfg?.configured ? '执行只读查数' : '绑定站点后可查数'}
              </button>
              {enRows && (
                <pre className="p-2.5 rounded-lg bg-panel border border-line text-[11px] font-mono text-ink max-h-52 overflow-auto whitespace-pre-wrap">
                  {JSON.stringify(enRows, null, 2)}
                </pre>
              )}
            </form>

            {/* Right: Report Auto-Mapper & Controlled Writeback */}
            <div className="p-4 rounded-lg border border-line bg-surface space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-brand" />
                  外部报表整理入单 & 审批写回
                </div>
                <div className="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setEnWriteMode('tabular')}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      enWriteMode === 'tabular' ? 'bg-accent text-surface font-medium' : 'text-muted hover:text-ink'
                    }`}
                  >
                    报表自动映射
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnWriteMode('json')}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      enWriteMode === 'json' ? 'bg-accent text-surface font-medium' : 'text-muted hover:text-ink'
                    }`}
                  >
                    单据 JSON 写回
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={enMapDt}
                  onChange={(e) => {
                    const next = e.target.value;
                    setEnMapDt(next);
                    setEnPreview(null);
                    if (SAMPLE_CSV_BY_DOCTYPE[next]) setEnRawTable(SAMPLE_CSV_BY_DOCTYPE[next]);
                  }}
                  className="px-2.5 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                >
                  {(enAllowed.length > 0 ? enAllowed : enDefaultDoctypes)
                    .filter((dt) => dt !== 'Bin')
                    .map((dt) => (
                      <option key={dt} value={dt}>
                        {enSchemas[dt]?.label || dt}
                      </option>
                    ))}
                </select>
                {enWriteMode === 'tabular' && SAMPLE_CSV_BY_DOCTYPE[enMapDt] && (
                  <button
                    type="button"
                    onClick={() => {
                      setEnRawTable(SAMPLE_CSV_BY_DOCTYPE[enMapDt]);
                      setEnPreview(null);
                    }}
                    className="text-[11px] text-brand hover:underline cursor-pointer"
                  >
                    填入示例非标报表
                  </button>
                )}
              </div>

              {enWriteMode === 'tabular' ? (
                <div className="space-y-2.5">
                  <textarea
                    rows={4}
                    value={enRawTable}
                    onChange={(e) => setEnRawTable(e.target.value)}
                    placeholder="粘贴外部 CSV、Excel 表格（Tab 分隔）或 JSON 数组，自动映射到目标 DocType 标准字段…"
                    className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={enMapping || !enRawTable.trim()}
                      onClick={() => void handleMapPreview()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-surface text-xs font-medium cursor-pointer disabled:opacity-45"
                    >
                      {enMapping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                      自动识别并校验字段
                    </button>
                    {enPreview?.standard_csv && (
                      <button
                        type="button"
                        onClick={handleDownloadMappedCsv}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-line bg-panel text-xs text-ink hover:bg-subtle cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> 导出标准导入 CSV
                      </button>
                    )}
                  </div>

                  {enPreview && (
                    <div className="p-3 rounded-lg bg-panel border border-line space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-ink">
                          映射预览：{enPreview.doctype} · {enPreview.row_count} 条
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            enPreview.valid
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-500/12 text-red-600 dark:text-red-400'
                          }`}
                        >
                          {enPreview.valid ? '必填校验通过' : `${enPreview.errors.length} 项缺漏`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 text-[11px] font-mono text-muted">
                        {Object.entries(enPreview.resolved_mapping).map(([src, dst]) => (
                          <span key={src} className="px-1.5 py-0.5 rounded bg-surface border border-line">
                            {src} → <b className="text-ink">{dst}</b>
                          </span>
                        ))}
                      </div>
                      {enPreview.errors.length > 0 && (
                        <ul className="text-[11px] text-red-600 dark:text-red-400 space-y-0.5">
                          {enPreview.errors.map((er, i) => (
                            <li key={i}>• {er}</li>
                          ))}
                        </ul>
                      )}
                      <input
                        value={enWriteReason}
                        onChange={(e) => setEnWriteReason(e.target.value)}
                        placeholder="写回审批说明（可选，审计留痕）"
                        className="w-full px-2.5 py-1.5 text-xs bg-surface border border-line rounded-lg text-ink"
                      />
                      <button
                        type="button"
                        disabled={!enPreview.valid || enSubmittingWrite}
                        onClick={() => void handleSubmitMappedApproval()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium cursor-pointer disabled:opacity-45"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {enSubmittingWrite ? '提交中…' : `提交审批写回 ERPNext（${enPreview.row_count} 条）`}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitJsonWrite} className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={enJsonAction}
                      onChange={(e) => setEnJsonAction(e.target.value as 'create' | 'update')}
                      className="px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                    >
                      <option value="create">新增单据 (create)</option>
                      <option value="update">更新单据 (update)</option>
                    </select>
                    {enJsonAction === 'update' && (
                      <input
                        value={enDocName}
                        onChange={(e) => setEnDocName(e.target.value)}
                        placeholder="单据编号，如 MAT-MR-2026-0001"
                        className="px-2.5 py-1.5 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                        required
                      />
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={enJsonValues}
                    onChange={(e) => setEnJsonValues(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono bg-panel border border-line rounded-lg text-ink"
                    required
                  />
                  <input
                    value={enWriteReason}
                    onChange={(e) => setEnWriteReason(e.target.value)}
                    placeholder="业务原因说明（审计留痕）"
                    className="w-full px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink"
                  />
                  <button
                    type="submit"
                    disabled={enSubmittingWrite}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium cursor-pointer disabled:opacity-45"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    提交 ERPNext 写回审批单
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* ERPNext Write Approvals */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-ink">ERPNext 写回审批记录（{enApprovals.length}）</h3>
            {enApprovals.length === 0 ? (
              <div className="py-5 text-center text-xs text-muted border border-dashed border-line rounded-lg bg-surface">
                暂无 ERPNext 写回审批单（所有业务写入均须先经人工审批）
              </div>
            ) : (
              enApprovals.map((a) => (
                <div key={a.id} className="p-3.5 rounded-lg bg-surface border border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-ink">{a.title}</span>
                      <span className="font-mono text-[11px] text-muted">{a.id}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          a.status === 'PENDING'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : a.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-500/12 text-red-600 dark:text-red-400'
                        }`}
                      >
                        {a.status === 'PENDING' ? '待审批' : a.status === 'APPROVED' ? '已批准写回' : '已拒绝'}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted">{a.reason}</div>
                  </div>
                  {a.status === 'PENDING' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDecideErpNextApproval(a.id, 'approve')}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-accent text-surface text-xs font-medium cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> 批准并写回
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDecideErpNextApproval(a.id, 'reject')}
                        className="px-3 py-1 rounded-md border border-line text-xs text-muted hover:text-red-600 cursor-pointer"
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
      )}
    </div>
  );
};
