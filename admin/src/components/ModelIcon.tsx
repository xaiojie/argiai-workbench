import React, { useMemo, useState } from 'react';
import { Sparkles, Search } from 'lucide-react';

// 开源模型品牌图标库：@lobehub/icons-static-svg (MIT, https://github.com/lobehub/lobe-icons)
import deepseekSvg from '@lobehub/icons-static-svg/icons/deepseek-color.svg';
import openaiSvg from '@lobehub/icons-static-svg/icons/openai.svg';
import claudeSvg from '@lobehub/icons-static-svg/icons/claude-color.svg';
import anthropicSvg from '@lobehub/icons-static-svg/icons/anthropic.svg';
import geminiSvg from '@lobehub/icons-static-svg/icons/gemini-color.svg';
import googleSvg from '@lobehub/icons-static-svg/icons/google-color.svg';
import qwenSvg from '@lobehub/icons-static-svg/icons/qwen-color.svg';
import alibabacloudSvg from '@lobehub/icons-static-svg/icons/alibabacloud-color.svg';
import zhipuSvg from '@lobehub/icons-static-svg/icons/zhipu-color.svg';
import chatglmSvg from '@lobehub/icons-static-svg/icons/chatglm-color.svg';
import kimiSvg from '@lobehub/icons-static-svg/icons/kimi-color.svg';
import moonshotSvg from '@lobehub/icons-static-svg/icons/moonshot.svg';
import doubaoSvg from '@lobehub/icons-static-svg/icons/doubao-color.svg';
import volcengineSvg from '@lobehub/icons-static-svg/icons/volcengine-color.svg';
import siliconcloudSvg from '@lobehub/icons-static-svg/icons/siliconcloud-color.svg';
import openrouterSvg from '@lobehub/icons-static-svg/icons/openrouter-color.svg';
import minimaxSvg from '@lobehub/icons-static-svg/icons/minimax-color.svg';
import grokSvg from '@lobehub/icons-static-svg/icons/grok.svg';
import xaiSvg from '@lobehub/icons-static-svg/icons/xai.svg';
import mistralSvg from '@lobehub/icons-static-svg/icons/mistral-color.svg';
import metaSvg from '@lobehub/icons-static-svg/icons/meta-color.svg';
import groqSvg from '@lobehub/icons-static-svg/icons/groq.svg';
import ollamaSvg from '@lobehub/icons-static-svg/icons/ollama.svg';
import vllmSvg from '@lobehub/icons-static-svg/icons/vllm-color.svg';
import lmstudioSvg from '@lobehub/icons-static-svg/icons/lmstudio.svg';
import newapiSvg from '@lobehub/icons-static-svg/icons/newapi-color.svg';
import azureaiSvg from '@lobehub/icons-static-svg/icons/azureai-color.svg';
import bedrockSvg from '@lobehub/icons-static-svg/icons/bedrock-color.svg';
import vertexaiSvg from '@lobehub/icons-static-svg/icons/vertexai-color.svg';
import hunyuanSvg from '@lobehub/icons-static-svg/icons/hunyuan-color.svg';
import wenxinSvg from '@lobehub/icons-static-svg/icons/wenxin-color.svg';
import sparkSvg from '@lobehub/icons-static-svg/icons/spark-color.svg';
import stepfunSvg from '@lobehub/icons-static-svg/icons/stepfun-color.svg';
import baichuanSvg from '@lobehub/icons-static-svg/icons/baichuan-color.svg';
import yiSvg from '@lobehub/icons-static-svg/icons/yi-color.svg';
import internlmSvg from '@lobehub/icons-static-svg/icons/internlm-color.svg';
import cohereSvg from '@lobehub/icons-static-svg/icons/cohere-color.svg';
import perplexitySvg from '@lobehub/icons-static-svg/icons/perplexity-color.svg';
import nvidiaSvg from '@lobehub/icons-static-svg/icons/nvidia-color.svg';
import togetherSvg from '@lobehub/icons-static-svg/icons/together-color.svg';
import fireworksSvg from '@lobehub/icons-static-svg/icons/fireworks-color.svg';
import huggingfaceSvg from '@lobehub/icons-static-svg/icons/huggingface-color.svg';
import modelscopeSvg from '@lobehub/icons-static-svg/icons/modelscope-color.svg';
import cloudflareSvg from '@lobehub/icons-static-svg/icons/cloudflare-color.svg';

export interface ModelIconEntry {
  id: string;
  label: string;
  src: string;
  mono?: boolean;
}

export const MODEL_ICONS: ModelIconEntry[] = [
  { id: 'deepseek', label: 'DeepSeek', src: deepseekSvg },
  { id: 'openai', label: 'OpenAI / GPT', src: openaiSvg, mono: true },
  { id: 'claude', label: 'Claude', src: claudeSvg },
  { id: 'anthropic', label: 'Anthropic', src: anthropicSvg, mono: true },
  { id: 'gemini', label: 'Google Gemini', src: geminiSvg },
  { id: 'google', label: 'Google', src: googleSvg },
  { id: 'qwen', label: '通义千问 Qwen', src: qwenSvg },
  { id: 'alibabacloud', label: '阿里云百炼', src: alibabacloudSvg },
  { id: 'zhipu', label: '智谱 AI', src: zhipuSvg },
  { id: 'chatglm', label: 'ChatGLM', src: chatglmSvg },
  { id: 'kimi', label: 'Kimi', src: kimiSvg },
  { id: 'moonshot', label: 'Moonshot', src: moonshotSvg, mono: true },
  { id: 'doubao', label: '豆包 Doubao', src: doubaoSvg },
  { id: 'volcengine', label: '火山方舟', src: volcengineSvg },
  { id: 'siliconcloud', label: '硅基流动', src: siliconcloudSvg },
  { id: 'openrouter', label: 'OpenRouter', src: openrouterSvg },
  { id: 'minimax', label: 'MiniMax', src: minimaxSvg },
  { id: 'grok', label: 'Grok', src: grokSvg, mono: true },
  { id: 'xai', label: 'xAI', src: xaiSvg, mono: true },
  { id: 'mistral', label: 'Mistral', src: mistralSvg },
  { id: 'meta', label: 'Meta Llama', src: metaSvg },
  { id: 'groq', label: 'Groq', src: groqSvg, mono: true },
  { id: 'ollama', label: 'Ollama 本地', src: ollamaSvg, mono: true },
  { id: 'vllm', label: 'vLLM', src: vllmSvg },
  { id: 'lmstudio', label: 'LM Studio', src: lmstudioSvg, mono: true },
  { id: 'newapi', label: 'NewAPI / 中转', src: newapiSvg },
  { id: 'azureai', label: 'Azure AI', src: azureaiSvg },
  { id: 'bedrock', label: 'AWS Bedrock', src: bedrockSvg },
  { id: 'vertexai', label: 'Vertex AI', src: vertexaiSvg },
  { id: 'hunyuan', label: '腾讯混元', src: hunyuanSvg },
  { id: 'wenxin', label: '百度文心', src: wenxinSvg },
  { id: 'spark', label: '讯飞星火', src: sparkSvg },
  { id: 'stepfun', label: '阶跃星辰', src: stepfunSvg },
  { id: 'baichuan', label: '百川智能', src: baichuanSvg },
  { id: 'yi', label: '零一万物 Yi', src: yiSvg },
  { id: 'internlm', label: '书生浦语', src: internlmSvg },
  { id: 'cohere', label: 'Cohere', src: cohereSvg },
  { id: 'perplexity', label: 'Perplexity', src: perplexitySvg },
  { id: 'nvidia', label: 'NVIDIA NIM', src: nvidiaSvg },
  { id: 'together', label: 'Together AI', src: togetherSvg },
  { id: 'fireworks', label: 'Fireworks AI', src: fireworksSvg },
  { id: 'huggingface', label: 'Hugging Face', src: huggingfaceSvg },
  { id: 'modelscope', label: '魔搭 ModelScope', src: modelscopeSvg },
  { id: 'cloudflare', label: 'Cloudflare AI', src: cloudflareSvg },
];

const ICON_MAP: Record<string, ModelIconEntry> = Object.fromEntries(MODEL_ICONS.map((i) => [i.id, i]));

export function inferIconKey(hint?: string, fallback = 'openai'): string {
  const low = (hint || '').trim().toLowerCase();
  if (!low) return fallback;
  if (ICON_MAP[low]) return low;
  if (low.includes('deepseek')) return 'deepseek';
  if (low.includes('claude')) return 'claude';
  if (low.includes('anthropic')) return 'anthropic';
  if (low.includes('gemini') || low.includes('gemma')) return 'gemini';
  if (low.includes('qwen') || low.includes('qwq')) return 'qwen';
  if (low.includes('glm') || low.includes('zhipu')) return 'chatglm';
  if (low.includes('kimi')) return 'kimi';
  if (low.includes('moonshot')) return 'moonshot';
  if (low.includes('doubao') || low.includes('volc')) return 'doubao';
  if (low.includes('silicon')) return 'siliconcloud';
  if (low.includes('openrouter')) return 'openrouter';
  if (low.includes('minimax') || low.includes('abab')) return 'minimax';
  if (low.includes('grok')) return 'grok';
  if (low.includes('mistral') || low.includes('mixtral')) return 'mistral';
  if (low.includes('llama') || low.includes('meta')) return 'meta';
  if (low.includes('ollama')) return 'ollama';
  if (low.includes('gpt') || /^o[134](-|$)/.test(low) || low.includes('openai')) return 'openai';
  return fallback;
}

export const ModelIcon: React.FC<{
  icon?: string;
  fallback?: string;
  size?: number;
  className?: string;
}> = ({ icon, fallback = 'openai', size = 18, className = '' }) => {
  const raw = (icon || '').trim();
  if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')) {
    return (
      <img
        src={raw}
        alt=""
        width={size}
        height={size}
        className={`inline-block shrink-0 rounded object-contain ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const key = inferIconKey(raw, fallback);
  const entry = ICON_MAP[key];
  if (!entry) {
    return <Sparkles style={{ width: size, height: size }} className={`shrink-0 text-brand ${className}`} />;
  }
  return (
    <img
      src={entry.src}
      alt={entry.label}
      width={size}
      height={size}
      className={`inline-block shrink-0 object-contain ${entry.mono ? 'dark:invert' : ''} ${className}`}
      style={{ width: size, height: size }}
    />
  );
};

export const ModelIconPicker: React.FC<{
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}> = ({ value, onChange, disabled }) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    if (!kw) return MODEL_ICONS;
    return MODEL_ICONS.filter((i) => i.id.includes(kw) || i.label.toLowerCase().includes(kw));
  }, [q]);

  const current = ICON_MAP[value];

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs bg-panel border border-line rounded-xl text-ink hover:border-brand/50 transition cursor-pointer disabled:opacity-50 shrink-0"
        >
          <ModelIcon icon={value} size={16} />
          <span>{current?.label || (value.startsWith('http') ? '自定义图标 URL' : value || '选择图标')}</span>
        </button>
        <input
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder="图标标识（如 deepseek）或 https:// 自定义 SVG URL"
          className="flex-1 min-w-0 px-3 py-2 text-xs font-mono bg-panel border border-line rounded-xl text-ink"
        />
      </div>

      {open && !disabled && (
        <div className="absolute left-0 right-0 mt-1.5 z-40 bg-surface border border-line rounded-2xl shadow-xl p-3 space-y-2.5">
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-panel border border-line">
            <Search className="w-3.5 h-3.5 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索开源模型品牌图标（@lobehub/icons）..."
              className="flex-1 bg-transparent text-xs text-ink focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[11px] text-muted hover:text-ink cursor-pointer"
            >
              收起
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-56 overflow-y-auto pr-1">
            {filtered.map((item) => {
              const selected = value === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onChange(item.id);
                    setOpen(false);
                  }}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[11px] text-left border transition cursor-pointer ${
                    selected
                      ? 'bg-brand-soft border-brand text-brand font-semibold'
                      : 'bg-panel/60 border-transparent hover:border-line text-ink'
                  }`}
                >
                  <ModelIcon icon={item.id} size={16} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
