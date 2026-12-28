import { useRef, useState } from 'react';
import { Alert, Field, errorMessage, field } from './ui';

export interface CsvSelection {
  rows: string[][];
  column: number;
  row: number;
}

export function csvValue(selection?: CsvSelection) {
  return selection?.rows[selection.row]?.[selection.column]?.trim() || '';
}

export function csvHeader(selection?: CsvSelection) {
  return selection?.rows[0]?.[selection.column];
}

export function isSkuHeader(header?: string) {
  return /^(?:sku(?:id|code|编号|编码)?|商品(?:编号|编码|id)|货号)$/i.test(header?.replace(/[\s_-]/g, '') || '');
}

export function isWorkOrderHeader(header?: string) {
  return /^(?:workorder(?:id|code|no)|(?:施工)?工单(?:编号|编码|号|id))$/i.test(header?.replace(/[\s_-]/g, '') || '');
}

export function defaultCsvColumn(headers: string[], bound?: string) {
  const previous = bound ? headers.indexOf(bound) : -1;
  if (previous >= 0 && !isSkuHeader(bound) && !isWorkOrderHeader(bound)) return previous;
  const normalized = headers.map(h => h.toLowerCase());
  for (const field of ['input', '正文', '任务输入', '商品资料', '工单内容', '施工内容', '工单描述', 'content', 'description']) {
    const index = normalized.indexOf(field);
    if (index >= 0) return index;
  }
  // 表头发生变化且没有明确的正文列时，避免悄悄提交其他字段。
  return bound ? previous : 0;
}

// Read the header and up to 20 sample records locally. Never upload the file.
function readSample(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], value = '', quoted = false, closed = false;
  const data = text.replace(/^\uFEFF/, '');
  for (let i = 0; i <= data.length; i++) {
    const c = data[i] ?? '\n';
    if (quoted) {
      if (c !== '"') value += c;
      else if (data[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(value.trim());
      value = ''; closed = false;
      if (row.length > 150) throw new Error('请使用不超过 150 列的样例文件');
      if (c !== ',') {
        if (c === '\r' && data[i + 1] === '\n') i++;
        if (row.some(Boolean)) rows.push(row);
        if (rows.length >= 21) break;
        row = [];
      }
    } else if (c === '"' && !value && !closed) {
      quoted = true;
    } else if (c === '"' || (closed && c.trim())) {
      throw new Error('CSV 引号格式有误');
    } else {
      value += c;
    }
  }
  if (quoted || rows.length < 2 || rows.some(r => r.length !== rows[0].length)) {
    throw new Error('请检查表头、数据行和列数是否一致');
  }
  const headers = rows[0];
  if (headers.some(h => !h || h.length > 100 || /[\x00-\x1f]/.test(h)) || new Set(headers).size !== headers.length) {
    throw new Error('表头须唯一、无换行或控制字符，且长度为 1 至 100 个字符');
  }
  return rows;
}

export function CsvInput({ value, onChange, column, showFile = true, showMapping = true }: {
  value?: CsvSelection;
  onChange: (value?: CsvSelection) => void;
  column?: string;
  showFile?: boolean;
  showMapping?: boolean;
}) {
  const [error, setError] = useState('');
  const generation = useRef(0);
  const load = async (file: File) => {
    const seq = ++generation.current;
    onChange(undefined);
    setError('');
    try {
      if (file.size > 1024 * 1024) throw new Error('请使用 1 MB 以内的样例文件');
      const data = await file.arrayBuffer();
      if (seq !== generation.current) return;
      const rows = readSample(new TextDecoder('utf-8', { fatal: true }).decode(data));
      onChange({ rows, column: defaultCsvColumn(rows[0], column), row: 1 });
    } catch (e) {
      if (seq === generation.current) setError(errorMessage(e));
    }
  };
  const input = csvValue(value);
  return <div className="space-y-3 min-w-0">
    {showFile && <>
      <Field title="UTF-8 CSV">
        <input type="file" className={field} accept=".csv,text/csv" onChange={e => {
          const file = e.currentTarget.files?.[0];
          if (file) void load(file);
          e.currentTarget.value = '';
        }} />
      </Field>
      <p className="text-xs text-muted">本地预览前 20 行，提交时仅发送选中的单元格和字段名。</p>
      {value && <p className="text-xs text-brand">已读取样例文件</p>}
    </>}
    {error && <Alert>{error}</Alert>}
    {value && showMapping && <>
      <div className="grid grid-cols-2 gap-3">
        <Field title="输入列">
          <select className={field} value={value.column} onChange={e => onChange({ ...value, column: +e.target.value })}>
            {value.column < 0 && <option value={-1} disabled>请选择输入列</option>}
            {value.rows[0].map((h, i) => <option key={h} value={i}>{h}</option>)}
          </select>
        </Field>
        <Field title="数据行">
          <select className={field} value={value.row} onChange={e => onChange({ ...value, row: +e.target.value })}>
            {value.rows.slice(1).map((_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </Field>
      </div>
      {column && <p className="text-xs text-muted break-words">
        实例绑定列为「{column}」。{!value.rows[0].includes(column) && '当前文件中没有该列。'}本次选择仅用于当前任务，不修改实例配置。
      </p>}
      {isSkuHeader(csvHeader(value)) && <Alert>当前只会导入商品编号，商品正文和其他字段不会提交。需要商品资料时，请切换到正文列。</Alert>}
      {isWorkOrderHeader(csvHeader(value)) && <Alert>当前只会导入工单编号，需要施工内容时请切换到正文列。</Alert>}
      {input && input.length <= 12000
        ? <pre className="bg-panel border border-line p-3 rounded-lg text-xs whitespace-pre-wrap break-words max-h-36 overflow-auto">{input}</pre>
        : <Alert>请选择 1 至 12000 个字符的非空单元格</Alert>}
    </>}
  </div>;
}
