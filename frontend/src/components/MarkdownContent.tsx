import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownContentProps {
  content: string;
  className?: string;
  streaming?: boolean;
}

type Block =
  | { type: 'code'; lang: string; code: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'quote'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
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
      // fallback ignored
    }
  };

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-line bg-[#111318] text-[#e5e7eb]">
      <div className="px-3.5 py-1.5 bg-[#191c24] border-b border-white/10 flex items-center justify-between text-[11px] text-zinc-400">
        <span className="font-mono uppercase tracking-wide">{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-white/10 text-zinc-300 transition cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? '已复制' : '复制'}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[12px] font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches inline code, bold, strikethrough, italic, or markdown links
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*\n]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 mx-0.5 rounded-md bg-brand-soft text-brand font-mono text-[12px]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-ink">
          {token.slice(2, -2)}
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
      nodes.push(
        <a
          key={key++}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand underline underline-offset-2 hover:opacity-80"
        >
          {match[2]}
        </a>,
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block (supports unclosed streaming fence gracefully)
    const fence = line.match(/^```([\w.+-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].match(/^```\s*$/)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume closing ```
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

    // Markdown table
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

    // Blockquote
    if (line.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        qLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'quote', lines: qLines });
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (accumulate until blank line or block starter)
    const pLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].match(/^```/) &&
      !lines[i].match(/^#{1,4}\s+/) &&
      !lines[i].startsWith('>') &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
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
  ({ content, className = '', streaming = false }) => {
    const blocks = useMemo(() => parseBlocks(content || ''), [content]);
    const caret = streaming ? <span className="argi-stream-caret" aria-hidden="true" /> : null;
    const lastIdx = blocks.length - 1;

    return (
      <div className={`space-y-2 text-sm text-ink leading-relaxed break-words ${className}`}>
        {blocks.map((b, idx) => {
          const isLast = idx === lastIdx;
          if (b.type === 'code') {
            return (
              <React.Fragment key={idx}>
                <CodeBlock lang={b.lang} code={b.code} />
                {isLast && caret}
              </React.Fragment>
            );
          }
          if (b.type === 'hr') {
            return (
              <React.Fragment key={idx}>
                <hr className="border-line my-3" />
                {isLast && caret}
              </React.Fragment>
            );
          }
          if (b.type === 'heading') {
            const sizes: Record<number, string> = {
              1: 'text-base font-bold pt-1',
              2: 'text-[15px] font-semibold pt-1 flex items-center gap-1.5 before:content-[""] before:w-1 before:h-3.5 before:rounded-full before:bg-brand',
              3: 'text-sm font-semibold pt-0.5',
              4: 'text-xs font-semibold uppercase tracking-wide text-muted',
            };
            return (
              <div key={idx} className={sizes[b.level] || sizes[3]}>
                {renderInline(b.text)}
                {isLast && caret}
              </div>
            );
          }
          if (b.type === 'quote') {
            return (
              <blockquote
                key={idx}
                className="border-l-2 border-brand/60 bg-brand-soft/40 pl-3 pr-2 py-1.5 rounded-r-lg text-xs text-muted space-y-1"
              >
                {b.lines.map((ln, i) => (
                  <div key={i}>
                    {renderInline(ln)}
                    {isLast && i === b.lines.length - 1 && caret}
                  </div>
                ))}
              </blockquote>
            );
          }
          if (b.type === 'ul') {
            return (
              <ul key={idx} className="list-disc pl-5 space-y-1">
                {b.items.map((it, i) => (
                  <li key={i}>
                    {renderInline(it)}
                    {isLast && i === b.items.length - 1 && caret}
                  </li>
                ))}
              </ul>
            );
          }
          if (b.type === 'ol') {
            return (
              <ol key={idx} className="list-decimal pl-5 space-y-1">
                {b.items.map((it, i) => (
                  <li key={i}>
                    {renderInline(it)}
                    {isLast && i === b.items.length - 1 && caret}
                  </li>
                ))}
              </ol>
            );
          }
          if (b.type === 'table') {
            return (
              <React.Fragment key={idx}>
                <div className="overflow-x-auto my-2 rounded-xl border border-line">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-panel text-left">
                      <tr>
                        {b.headers.map((h, i) => (
                          <th key={i} className="px-3 py-2 font-semibold text-ink border-b border-line">
                            {renderInline(h)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {b.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="border-b last:border-b-0 border-line">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-2 text-ink/90">
                              {renderInline(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {isLast && caret}
              </React.Fragment>
            );
          }
          return (
            <p key={idx} className="whitespace-pre-wrap">
              {renderInline(b.text)}
              {isLast && caret}
            </p>
          );
        })}
        {blocks.length === 0 && caret}
      </div>
    );
  },
);
