import React from 'react';
import { Sparkles } from 'lucide-react';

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

const ICON_MAP: Record<string, { src: string; mono?: boolean; label: string }> = {
  deepseek: { src: deepseekSvg, label: 'DeepSeek' },
  openai: { src: openaiSvg, mono: true, label: 'OpenAI' },
  claude: { src: claudeSvg, label: 'Claude' },
  anthropic: { src: anthropicSvg, mono: true, label: 'Anthropic' },
  gemini: { src: geminiSvg, label: 'Gemini' },
  google: { src: googleSvg, label: 'Google' },
  qwen: { src: qwenSvg, label: 'Qwen' },
  alibabacloud: { src: alibabacloudSvg, label: 'Alibaba Cloud' },
  zhipu: { src: zhipuSvg, label: '智谱' },
  chatglm: { src: chatglmSvg, label: 'ChatGLM' },
  kimi: { src: kimiSvg, label: 'Kimi' },
  moonshot: { src: moonshotSvg, mono: true, label: 'Moonshot' },
  doubao: { src: doubaoSvg, label: 'Doubao' },
  volcengine: { src: volcengineSvg, label: 'Volcengine' },
  siliconcloud: { src: siliconcloudSvg, label: 'SiliconFlow' },
  openrouter: { src: openrouterSvg, label: 'OpenRouter' },
  minimax: { src: minimaxSvg, label: 'MiniMax' },
  grok: { src: grokSvg, mono: true, label: 'Grok' },
  xai: { src: xaiSvg, mono: true, label: 'xAI' },
  mistral: { src: mistralSvg, label: 'Mistral' },
  meta: { src: metaSvg, label: 'Meta' },
  groq: { src: groqSvg, mono: true, label: 'Groq' },
  ollama: { src: ollamaSvg, mono: true, label: 'Ollama' },
  vllm: { src: vllmSvg, label: 'vLLM' },
  lmstudio: { src: lmstudioSvg, mono: true, label: 'LM Studio' },
  newapi: { src: newapiSvg, label: 'NewAPI' },
  azureai: { src: azureaiSvg, label: 'Azure AI' },
  bedrock: { src: bedrockSvg, label: 'Bedrock' },
  vertexai: { src: vertexaiSvg, label: 'Vertex AI' },
  hunyuan: { src: hunyuanSvg, label: 'Hunyuan' },
  wenxin: { src: wenxinSvg, label: 'Wenxin' },
  spark: { src: sparkSvg, label: 'Spark' },
  stepfun: { src: stepfunSvg, label: 'StepFun' },
  baichuan: { src: baichuanSvg, label: 'Baichuan' },
  yi: { src: yiSvg, label: 'Yi' },
  internlm: { src: internlmSvg, label: 'InternLM' },
  cohere: { src: cohereSvg, label: 'Cohere' },
  perplexity: { src: perplexitySvg, label: 'Perplexity' },
  nvidia: { src: nvidiaSvg, label: 'NVIDIA' },
  together: { src: togetherSvg, label: 'Together' },
  fireworks: { src: fireworksSvg, label: 'Fireworks' },
  huggingface: { src: huggingfaceSvg, label: 'Hugging Face' },
  modelscope: { src: modelscopeSvg, label: 'ModelScope' },
  cloudflare: { src: cloudflareSvg, label: 'Cloudflare' },
};

function resolveKey(hint?: string, fallback = 'openai'): string {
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
}> = ({ icon, fallback = 'openai', size = 16, className = '' }) => {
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
  const entry = ICON_MAP[resolveKey(raw, fallback)];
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
