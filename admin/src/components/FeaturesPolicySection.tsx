import React, { useEffect, useState } from 'react';
import { RotateCcw, Save, Shield, Sliders } from 'lucide-react';
import { adminApi, type AuthMe, type FeatureDef, type TenantItem } from '../lib/adminApi';
import { Badge, Card, SectionHeader, ToggleSwitch } from './UiKit';

export const FeaturesPolicySection: React.FC<{
  me: AuthMe;
  scopeTenant: string;
  tenants: TenantItem[];
  onToast: (msg: string, ok?: boolean) => void;
}> = ({ me, scopeTenant, tenants, onToast }) => {
  const [targetTenant, setTargetTenant] = useState(scopeTenant !== '*' ? scopeTenant : me.tenant_id);
  const [catalog, setCatalog] = useState<FeatureDef[]>([]);
  const [globalFeat, setGlobalFeat] = useState<Record<string, boolean>>({});
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [effective, setEffective] = useState<Record<string, boolean>>({});
  const [tenantName, setTenantName] = useState('');

  // Security Policy state
  const [overwriteApr, setOverwriteApr] = useState(true);
  const [hrTools, setHrTools] = useState('');
  const [shellPatterns, setShellPatterns] = useState('');
  const [mcpKeywords, setMcpKeywords] = useState('');
  const [savingPolicy, setSavingPolicy] = useState(false);

  useEffect(() => {
    setTargetTenant(scopeTenant !== '*' ? scopeTenant : me.tenant_id);
  }, [scopeTenant, me.tenant_id]);

  const load = async (tid = targetTenant) => {
    try {
      const res = await adminApi.getFeatures(tid);
      setCatalog(res.catalog);
      setGlobalFeat(res.global_features);
      setOverrides(res.tenant_overrides || {});
      setEffective(res.effective_features);
      setTenantName(res.tenant_name);
      const pol = res.security_policy || {};
      setOverwriteApr(pol.require_approval_on_overwrite !== false);
      setHrTools((pol.tools || []).join(', '));
      setShellPatterns((pol.dangerous_shell_patterns || []).join('\n'));
      setMcpKeywords((pol.require_approval_on_mcp_write_keywords || []).join(', '));
    } catch (err: any) {
      onToast(err?.message || '加载能力开关与安全规则失败', false);
    }
  };

  useEffect(() => {
    load(targetTenant);
  }, [targetTenant]);

  const toggleGlobal = async (key: string, next: boolean) => {
    try {
      await adminApi.updateGlobalFeatures({ [key]: next });
      onToast(`平台默认能力「${key}」已${next ? '开启' : '关闭'}`);
      await load(targetTenant);
    } catch (err: any) {
      onToast(err?.message || '修改全局开关失败', false);
    }
  };

  const toggleTenant = async (key: string, next: boolean) => {
    try {
      await adminApi.updateTenantFeatures(targetTenant, { features: { [key]: next } });
      onToast(`租户「${tenantName}」能力「${key}」已${next ? '开启' : '关闭'}（实时拦截生效）`);
      await load(targetTenant);
    } catch (err: any) {
      onToast(err?.message || '修改租户开关失败', false);
    }
  };

  const resetTenantOverrides = async () => {
    if (!window.confirm(`确认清除租户「${tenantName}」的独立开关覆盖，全部恢复继承平台全局默认？`)) return;
    try {
      await adminApi.updateTenantFeatures(targetTenant, { reset: true });
      onToast('已重置为继承平台默认开关');
      await load(targetTenant);
    } catch (err: any) {
      onToast(err?.message || '重置失败', false);
    }
  };

  const savePolicy = async () => {
    setSavingPolicy(true);
    try {
      await adminApi.updatePolicy({
        require_approval_on_overwrite: overwriteApr,
        tools: hrTools.split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
        dangerous_shell_patterns: shellPatterns.split('\n').map((s) => s.trim()).filter(Boolean),
        require_approval_on_mcp_write_keywords: mcpKeywords.split(/[,\n]/).map((s) => s.trim()).filter(Boolean),
      });
      onToast('高危安全确认门拦截策略已保存并热加载生效');
      await load(targetTenant);
    } catch (err: any) {
      onToast(err?.message || '保存策略失败', false);
    } finally {
      setSavingPolicy(false);
    }
  };

  const canManageGlobal = me.is_super_admin || me.permissions.includes('capability.manage');
  const canManageTenant = me.is_super_admin || me.permissions.includes('tenant.settings');

  return (
    <div className="space-y-5">
      <SectionHeader
        title="全链路能力开关与安全确认门策略"
        subtitle="支持平台全局默认 + 单租户精细覆写；关闭任一能力后对应前台接口即时返回 FEATURE_DISABLED 阻断"
      />

      <Card
        title={`${catalog.length || 20} 项全链路能力开关矩阵`}
        subtitle={`当前配置租户：${tenantName}（${targetTenant}） · 含核心工作台、P1 基础设施、二期 IM/定时、三期行业/进化`}
        right={
          <div className="flex items-center gap-2 flex-wrap">
            {me.is_super_admin && (
              <select
                value={targetTenant}
                onChange={(e) => setTargetTenant(e.target.value)}
                className="px-3 py-1.5 text-xs bg-panel border border-line rounded-xl text-ink"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>租户：{t.name} ({t.slug})</option>
                ))}
              </select>
            )}
            {canManageTenant && Object.keys(overrides).length > 0 && (
              <button
                type="button"
                onClick={resetTenantOverrides}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs border border-line text-muted hover:text-ink cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重置继承默认
              </button>
            )}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] text-muted border-b border-line">
                <th className="pb-2.5 font-medium">能力模块</th>
                <th className="pb-2.5 font-medium">说明</th>
                <th className="pb-2.5 font-medium text-center">平台全局默认</th>
                <th className="pb-2.5 font-medium text-center">租户实际生效</th>
                <th className="pb-2.5 font-medium text-right">来源状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {catalog.map((f) => {
                const isOverridden = Object.prototype.hasOwnProperty.call(overrides, f.key);
                const effVal = effective[f.key] ?? f.default;
                const globVal = globalFeat[f.key] ?? f.default;
                return (
                  <tr key={f.key} className="hover:bg-panel/60">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <Sliders className="w-3.5 h-3.5 text-brand shrink-0" />
                        <div>
                          <div className="font-semibold text-ink">{f.label}</div>
                          <div className="text-[10px] text-muted font-mono">{f.category} · {f.key}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-muted max-w-md">{f.description}</td>
                    <td className="py-3 text-center">
                      <ToggleSwitch
                        checked={Boolean(globVal)}
                        disabled={!canManageGlobal}
                        onChange={(v) => toggleGlobal(f.key, v)}
                      />
                    </td>
                    <td className="py-3 text-center">
                      <ToggleSwitch
                        checked={Boolean(effVal)}
                        disabled={!canManageTenant}
                        onChange={(v) => toggleTenant(f.key, v)}
                      />
                    </td>
                    <td className="py-3 text-right">
                      {isOverridden ? (
                        <Badge tone="brand">租户独立覆写</Badge>
                      ) : (
                        <Badge tone="default">继承全局默认</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ThinPolicy High-Risk Confirmation Gate Rules */}
      <Card
        title="高危安全确认门（ThinPolicy）实时拦截规则"
        subtitle="命中下列任一规则的 Agent 工具调用都会强制挂起等待人工审批，修改后热加载立即生效"
        right={
          canManageGlobal && (
            <button
              type="button"
              disabled={savingPolicy}
              onClick={savePolicy}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold bg-brand text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingPolicy ? '保存并热加载...' : '保存安全策略'}
            </button>
          )
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-panel border border-line">
            <div className="flex items-center gap-2.5">
              <Shield className="w-4 h-4 text-brand" />
              <div>
                <div className="text-xs font-semibold text-ink">覆写已有文件必须人工确认</div>
                <div className="text-[11px] text-muted">当 Agent 修改/覆盖工作区内已存在文件时强制弹出安全确认门</div>
              </div>
            </div>
            <ToggleSwitch checked={overwriteApr} disabled={!canManageGlobal} onChange={setOverwriteApr} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">强制审批高危工具名（逗号分隔）</label>
              <input
                value={hrTools}
                disabled={!canManageGlobal}
                onChange={(e) => setHrTools(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">MCP 外发/写回触发审批关键词（逗号分隔）</label>
              <input
                value={mcpKeywords}
                disabled={!canManageGlobal}
                onChange={(e) => setMcpKeywords(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">高危终端 Shell 命令拦截特征（每行一条）</label>
            <textarea
              rows={5}
              value={shellPatterns}
              disabled={!canManageGlobal}
              onChange={(e) => setShellPatterns(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink disabled:opacity-60"
            />
          </div>
        </div>
      </Card>
    </div>
  );
};
