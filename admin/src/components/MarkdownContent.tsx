import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownContentProps {
  content: string;
  className?: string;
  highlightMentions?: boolean;
}

interface ListItemNode {
  text: string;
  indent: number;
  checked?: boolean;
}

type Block =
  | { type: 'code'; lang: string; code: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'quote'; lines: string[] }
  | { type: 'ul'; items: ListItemNode[] }
  | { type: 'ol'; items: ListItemNode[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string };

const CodeBlock: React.FC<{ lang: string; code: string }> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-line bg-[#111318] text-[#e5e7eb]">
      <div className="px-3 py-1 bg-[#191c24] border-b border-white/10 flex items-center justify-between text-[10px] text-zinc-400">
        <span className="font-mono uppercase tracking-wide">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-white/10 text-zinc-300 transition cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? '已复制' : '复制'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[11px] font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInline(text: string, highlightMentions = false): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+?\*\*|__[^_\n]+?__|~~[^~\n]+?~~|\*[^*\n]+?\*|\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)|(https?:\/\/[^\s<>()]+)|(?:^|(?<=[\s(（[【]))@[a-zA-Z0-9_\u4e00-\u9fa5-]{2,24})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="px-1 py-0.5 mx-0.5 rounded bg-slate-100 dark:bg-slate-800 text-blue-700 dark:text-blue-300 font-mono text-[11px] break-all"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key++} className="font-semibold text-ink">
          {renderInline(token.slice(2, -2), highlightMentions)}
        </strong>,
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key++} className="opacity-70">
          {token.slice(2, -2)}
        </del>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (match[2] && match[3]) {
      const isExternal = match[3].startsWith('http');
      nodes.push(
        <a
          key={key++}
          href={match[3]}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="text-brand underline underline-offset-2 hover:opacity-80"
        >
          {match[2]}
        </a>,
      );
    } else if (match[4]) {
      const url = match[4].replace(/[.,;!?，。；！？）】]+$/, '');
      const trail = match[4].slice(url.length);
      nodes.push(
        <a
          key={key++}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand underline underline-offset-2 hover:opacity-80 break-all"
        >
          {url}
        </a>,
      );
      if (trail) nodes.push(trail);
    } else if (token.startsWith('@') && highlightMentions) {
      nodes.push(
        <span
          key={key++}
          className="inline-flex items-center px-1 py-0.2 mx-0.5 rounded bg-brand-soft text-brand font-medium"
        >
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }
    lastIndex = pattern.lastIndex;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function parseListItem(line: string, kind: 'ul' | 'ol'): ListItemNode {
  const indentMatch = line.match(/^(\s*)/);
  const indent = Math.min(2, Math.floor((indentMatch ? indentMatch[1].replace(/\t/g, '  ').length : 0) / 2));
  const stripped =
    kind === 'ul' ? line.replace(/^\s*[-*+]\s+/, '') : line.replace(/^\s*\d+[.)]\s+/, '');
  const taskMatch = stripped.match(/^\[([ xX])\]\s+(.*)$/);
  if (taskMatch) return { indent, checked: taskMatch[1].toLowerCase() === 'x', text: taskMatch[2] };
  return { indent, text: stripped };
}

function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^\s*```([\w.+-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].match(/^\s*```\s*$/)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (/^(\*{3,}|-{3,}|_{3,})\s*$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2].trim() });
      i += 1;
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const splitRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }
    if (line.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        qLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'quote', lines: qLines });
      continue;
    }
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: ListItemNode[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(parseListItem(lines[i], 'ul'));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: ListItemNode[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(parseListItem(lines[i], 'ol'));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }
    const pLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].match(/^\s*```/) &&
      !lines[i].match(/^#{1,4}\s+/) &&
      !lines[i].startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1]))
    ) {
      pLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: pLines.join('\n') });
  }
  return blocks;
}

export const MarkdownContent: React.FC<MarkdownContentProps> = React.memo(
  ({ content, className = '', highlightMentions = false }) => {
    const blocks = useMemo(() => parseBlocks(content || ''), [content]);
    return (
      <div className={`space-y-1.5 text-xs text-ink leading-relaxed break-words ${className}`}>
        {blocks.map((b, idx) => {
          if (b.type === 'code') return <CodeBlock key={idx} lang={b.lang} code={b.code} />;
          if (b.type === 'hr') return <hr key={idx} className="border-line my-2" />;
          if (b.type === 'heading') {
            const cls: Record<number, string> = {
              1: 'text-sm font-bold pt-1',
              2: 'text-[13px] font-semibold pt-1',
              3: 'text-xs font-semibold pt-0.5',
              4: 'text-[11px] font-semibold text-muted',
            };
            return (
              <div key={idx} className={cls[b.level] || cls[3]}>
                {renderInline(b.text, highlightMentions)}
              </div>
            );
          }
          if (b.type === 'quote') {
            return (
              <blockquote
                key={idx}
                className="border-l-2 border-brand/60 bg-brand-soft/40 pl-2.5 pr-2 py-1 rounded-r-lg text-[11px] text-muted space-y-0.5"
              >
                {b.lines.map((ln, i) => (
                  <div key={i}>{renderInline(ln, highlightMentions)}</div>
                ))}
              </blockquote>
            );
          }
          if (b.type === 'ul') {
            return (
              <ul key={idx} className="space-y-0.5">
                {b.items.map((it, i) => (
                  <li
                    key={i}
                    style={{ marginLeft: it.indent * 14 }}
                    className={typeof it.checked === 'boolean' ? 'flex items-start gap-1.5 list-none' : 'list-disc ml-4'}
                  >
                    {typeof it.checked === 'boolean' && (
                      <span
                        className={`mt-0.5 inline-flex items-center justify-center w-3 h-3 rounded border shrink-0 text-[9px] ${
                          it.checked ? 'bg-brand border-brand text-white' : 'border-line bg-surface text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                    )}
                    <span className="flex-1 min-w-0">{renderInline(it.text, highlightMentions)}</span>
                  </li>
                ))}
              </ul>
            );
          }
          if (b.type === 'ol') {
            return (
              <ol key={idx} className="list-decimal pl-4 space-y-0.5">
                {b.items.map((it, i) => (
                  <li key={i} style={{ marginLeft: it.indent * 14 }}>
                    {renderInline(it.text, highlightMentions)}
                  </li>
                ))}
              </ol>
            );
          }
          if (b.type === 'table') {
            return (
              <div key={idx} className="w-full max-w-full overflow-x-auto my-1.5 rounded-lg border border-line">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="bg-panel text-left">
                    <tr>
                      {b.headers.map((h, i) => (
                        <th key={i} className="px-2 py-1.5 font-semibold text-ink border-b border-line whitespace-nowrap">
                          {renderInline(h, highlightMentions)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="border-b last:border-b-0 border-line">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-2 py-1.5 text-ink/90 break-words align-top">
                            {renderInline(cell, highlightMentions)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          return (
            <p key={idx} className="whitespace-pre-wrap">
              {renderInline(b.text, highlightMentions)}
            </p>
          );
        })}
      </div>
    );
  },
);
