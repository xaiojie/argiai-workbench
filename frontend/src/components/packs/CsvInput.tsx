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
  if (headers.some(h => !h || h.length > 100) || new Set(headers).size !== headers.length) {
    throw new Error('表头须唯一且长度为 1 至 100 个字符');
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
      const index = column ? rows[0].indexOf(column) : 0;
      if (index < 0) throw new Error('CSV 文件缺少已绑定的输入列');
      onChange({ rows, column: index, row: 1 });
    } catch (e) {
      setError(errorMessage(e));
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
          <select className={field} disabled={!!column} value={value.column} onChange={e => onChange({ ...value, column: +e.target.value })}>
            {value.rows[0].map((h, i) => <option key={h} value={i}>{h}</option>)}
          </select>
        </Field>
        <Field title="数据行">
          <select className={field} value={value.row} onChange={e => onChange({ ...value, row: +e.target.value })}>
            {value.rows.slice(1).map((_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </Field>
      </div>
      {input && input.length <= 12000
        ? <pre className="bg-panel border border-line p-3 rounded-lg text-xs whitespace-pre-wrap break-words max-h-36 overflow-auto">{input}</pre>
        : <Alert>请选择 1 至 12000 个字符的非空单元格</Alert>}
    </>}
  </div>;
}
