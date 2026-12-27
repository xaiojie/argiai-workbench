import React, { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";

interface CommunityMarkdownProps {
  content: string;
  className?: string;
  streaming?: boolean;
  highlightMentions?: boolean;
}

interface ListItemNode {
  text: string;
  indent: number;
  checked?: boolean;
}

type Block =
  | { type: "code"; lang: string; code: string }
  | { type: "heading"; level: number; text: string }
  | { type: "quote"; lines: string[] }
  | { type: "ul"; items: ListItemNode[] }
  | { type: "ol"; start: number; items: ListItemNode[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "hr" }
  | { type: "paragraph"; text: string };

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
    <div className="argi-md-code">
      <div className="argi-md-code-head">
        <span>{lang || "code"}</span>
        <button type="button" onClick={handleCopy}>
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? "已复制" : "复制"}</span>
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
};

function sanitizeStreamingInline(text: string): string {
  let out = text;
  const boldCount = (out.match(/\*\*/g) || []).length;
  if (boldCount % 2 === 1) {
    const idx = out.lastIndexOf("**");
    if (idx >= 0) out = out.slice(0, idx) + out.slice(idx + 2);
  }
  const tickCount = (out.match(/`/g) || []).length;
  if (tickCount % 2 === 1 && out.endsWith("`")) out = out.slice(0, -1);
  return out;
}

function renderInline(
  text: string,
  opts: { highlightMentions?: boolean; streaming?: boolean } = {},
): React.ReactNode[] {
  const source = opts.streaming ? sanitizeStreamingInline(text) : text;
  const nodes: React.ReactNode[] = [];
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+?\*\*|__[^_\n]+?__|~~[^~\n]+?~~|\*[^*\n]+?\*|\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]+)\)|(https?:\/\/[^\s<>()]+)|(?:^|(?<=[\s(（[【]))@[a-zA-Z0-9_\u4e00-\u9fa5-]{2,24})/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(source)) !== null) {
    if (match.index > lastIndex) nodes.push(source.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key++} className="argi-md-inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      nodes.push(
        <strong key={key++}>
          {renderInline(token.slice(2, -2), { highlightMentions: opts.highlightMentions })}
        </strong>,
      );
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push(<del key={key++}>{token.slice(2, -2)}</del>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else if (match[2] && match[3]) {
      const isExternal = match[3].startsWith("http");
      nodes.push(
        <a
          key={key++}
          href={match[3]}
          target={isExternal ? "_blank" : undefined}
          rel={isExternal ? "noopener noreferrer" : undefined}
        >
          {match[2]}
        </a>,
      );
    } else if (match[4]) {
      const url = match[4].replace(/[.,;!?，。；！？）】]+$/, "");
      const trail = match[4].slice(url.length);
      nodes.push(
        <a key={key++} href={url} target="_blank" rel="noopener noreferrer">
          {url}
        </a>,
      );
      if (trail) nodes.push(trail);
    } else if (token.startsWith("@") && opts.highlightMentions) {
      nodes.push(
        <span key={key++} className="argi-md-mention">
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
  return nodes;
}

function parseListItem(line: string, kind: "ul" | "ol"): ListItemNode {
  const indentMatch = line.match(/^(\s*)/);
  const indent = Math.min(2, Math.floor((indentMatch ? indentMatch[1].replace(/\t/g, "  ").length : 0) / 2));
  const stripped =
    kind === "ul" ? line.replace(/^\s*[-*+]\s+/, "") : line.replace(/^\s*\d+[.)]\s+/, "");
  const taskMatch = stripped.match(/^\[([ xX])\]\s+(.*)$/);
  if (taskMatch) {
    return { indent, checked: taskMatch[1].toLowerCase() === "x", text: taskMatch[2] };
  }
  return { indent, text: stripped };
}

function parseBlocks(raw: string): Block[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    const fence = line.match(/^\s*```([\w.+-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || "";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].match(/^\s*```\s*$/)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (/^(\*{3,}|-{3,}|_{3,})\s*$/.test(line.trim())) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2].trim() });
      i += 1;
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const splitRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (line.startsWith(">")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        qLines.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "quote", lines: qLines });
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: ListItemNode[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(parseListItem(lines[i], "ul"));
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const firstNum = line.match(/^\s*(\d+)[.)]\s+/);
      const start = firstNum ? Math.max(1, parseInt(firstNum[1], 10)) : 1;
      const items: ListItemNode[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(parseListItem(lines[i], "ol"));
        i += 1;
      }
      blocks.push({ type: "ol", start, items });
      continue;
    }

    const pLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].match(/^\s*```/) &&
      !lines[i].match(/^#{1,4}\s+/) &&
      !lines[i].startsWith(">") &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !(lines[i].includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1]))
    ) {
      pLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: pLines.join("\n") });
  }

  return blocks;
}

export const CommunityMarkdown: React.FC<CommunityMarkdownProps> = React.memo(
  ({ content, className = "", streaming = false, highlightMentions = false }) => {
    const blocks = useMemo(() => parseBlocks(content || ""), [content]);
    const caret = streaming ? <span className="argi-stream-caret" aria-hidden="true" /> : null;
    const lastIdx = blocks.length - 1;
    const inlineOpts = { highlightMentions, streaming };

    return (
      <div className={`argi-md ${className}`.trim()}>
        {blocks.map((b, idx) => {
          const isLast = idx === lastIdx;
          if (b.type === "code") {
            return (
              <React.Fragment key={idx}>
                <CodeBlock lang={b.lang} code={b.code} />
                {isLast && caret}
              </React.Fragment>
            );
          }
          if (b.type === "hr") {
            return (
              <React.Fragment key={idx}>
                <hr />
                {isLast && caret}
              </React.Fragment>
            );
          }
          if (b.type === "heading") {
            return (
              <div key={idx} className={`argi-md-h argi-md-h${b.level}`}>
                {renderInline(b.text, inlineOpts)}
                {isLast && caret}
              </div>
            );
          }
          if (b.type === "quote") {
            return (
              <blockquote key={idx}>
                {b.lines.map((ln, i) => (
                  <div key={i}>
                    {renderInline(ln, inlineOpts)}
                    {isLast && i === b.lines.length - 1 && caret}
                  </div>
                ))}
              </blockquote>
            );
          }
          if (b.type === "ul") {
            return (
              <ul key={idx}>
                {b.items.map((it, i) => (
                  <li
                    key={i}
                    style={{ marginLeft: it.indent * 14 }}
                    className={typeof it.checked === "boolean" ? "argi-md-task" : undefined}
                  >
                    {typeof it.checked === "boolean" && (
                      <span className={`argi-md-check${it.checked ? " on" : ""}`}>✓</span>
                    )}
                    <span>
                      {renderInline(it.text, inlineOpts)}
                      {isLast && i === b.items.length - 1 && caret}
                    </span>
                  </li>
                ))}
              </ul>
            );
          }
          if (b.type === "ol") {
            return (
              <ol key={idx} start={b.start}>
                {b.items.map((it, i) => (
                  <li key={i} style={{ marginLeft: it.indent * 14 }}>
                    {renderInline(it.text, inlineOpts)}
                    {isLast && i === b.items.length - 1 && caret}
                  </li>
                ))}
              </ol>
            );
          }
          if (b.type === "table") {
            return (
              <React.Fragment key={idx}>
                <div className="argi-md-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {b.headers.map((h, i) => (
                          <th key={i}>{renderInline(h, inlineOpts)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {b.rows.map((row, rIdx) => (
                        <tr key={rIdx}>
                          {row.map((cell, cIdx) => (
                            <td key={cIdx}>{renderInline(cell, inlineOpts)}</td>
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
            <p key={idx}>
              {renderInline(b.text, inlineOpts)}
              {isLast && caret}
            </p>
          );
        })}
        {blocks.length === 0 && caret}
      </div>
    );
  },
);
