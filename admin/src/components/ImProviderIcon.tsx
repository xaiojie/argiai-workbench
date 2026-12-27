import React from 'react';
import { Webhook } from 'lucide-react';
import feishuSvg from '../assets/im/feishu.svg';
import wecomSvg from '../assets/im/wecom.svg';
import dingtalkSvg from '../assets/im/dingtalk.svg';
import telegramSvg from '../assets/im/telegram.svg';
import slackSvg from '../assets/im/slack.svg';
import discordSvg from '../assets/im/discord.svg';
import customSvg from '../assets/im/custom.svg';

const IM_ICONS: Record<string, { src: string; alt: string; bg: string }> = {
  feishu: { src: feishuSvg, alt: '飞书 / Lark', bg: 'bg-[#3370FF]/10' },
  wecom: { src: wecomSvg, alt: '企业微信', bg: 'bg-[#2B7EFF]/10' },
  dingtalk: { src: dingtalkSvg, alt: '钉钉', bg: 'bg-[#0089FF]/10' },
  telegram: { src: telegramSvg, alt: 'Telegram', bg: 'bg-[#26A5E4]/10' },
  slack: { src: slackSvg, alt: 'Slack', bg: 'bg-[#4A154B]/12 dark:bg-white/10' },
  discord: { src: discordSvg, alt: 'Discord', bg: 'bg-[#5865F2]/12' },
  weixin_bridge: { src: customSvg, alt: '微信 / Hermes 微信桥接', bg: 'bg-[#07C160]/15' },
  custom: { src: customSvg, alt: '微信桥接 / 自定义渠道', bg: 'bg-[#07C160]/12' },
};

export const ImProviderIcon: React.FC<{
  provider: string;
  size?: number;
  withBadge?: boolean;
  className?: string;
}> = ({ provider, size = 20, withBadge = false, className = '' }) => {
  const key = (provider || '').trim().toLowerCase();
  const meta = IM_ICONS[key];

  if (!meta) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl bg-brand-soft text-brand shrink-0 ${className}`}
        style={{ width: withBadge ? size + 12 : size, height: withBadge ? size + 12 : size }}
      >
        <Webhook style={{ width: size * 0.75, height: size * 0.75 }} />
      </span>
    );
  }

  if (withBadge) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-xl shrink-0 border border-line/70 ${meta.bg} ${className}`}
        style={{ width: size + 12, height: size + 12 }}
      >
        <img
          src={meta.src}
          alt={meta.alt}
          width={size}
          height={size}
          className="object-contain select-none"
          style={{ width: size, height: size }}
          draggable={false}
        />
      </span>
    );
  }

  return (
    <img
      src={meta.src}
      alt={meta.alt}
      width={size}
      height={size}
      className={`object-contain shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
};
