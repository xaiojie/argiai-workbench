import { useEffect, useState } from 'react';
import { BookOpen, Plus, Search } from 'lucide-react';
import { packs, type Article, type Instance } from './api';
import { Alert, Dialog, Field, card, errorMessage, field, primary, scopes, secondary } from './ui';

export function Knowledge({ instance, onQuote }: { instance: Instance; onQuote?: (text: string) => void }) {
  const writable = instance.manifest.knowledge_scopes.filter(s => s !== 'site');
  const [scope, setScope] = useState(writable.includes('instance') ? 'instance' : writable[0]);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState({ q: '' });
  const [items, setItems] = useState<Article[]>([]);
  const [canAdd, setCanAdd] = useState(false);
  const [add, setAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    setItems([]);
    packs.knowledge(instance.id, search.q).then(res => {
      if (live) {
        setItems(res.items);
        setCanAdd(res.can_manage);
      }
    }).catch(e => { if (live) setError(errorMessage(e)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [instance.id, search]);

  const save = async () => {
    if (!title.trim() || !text.trim() || busy) return;
    setBusy(true);
    try {
      await packs.addArticle(instance.id, { scope, title: title.trim(), text: text.trim() });
      setText(''); setTitle(''); setAdd(false);
      setQuery(''); setSearch({ q: '' });
    } catch (e) {
      setSaveError(errorMessage(e));
    } finally { setBusy(false); }
  };

  return <section className="space-y-4">
    <form className="flex items-center flex-wrap gap-2" onSubmit={e => { e.preventDefault(); setSearch({ q: query.trim() }); }}>
      <input type="search" className={field + ' flex-1 min-w-32'} value={query} placeholder="搜索授权范围内的资料" maxLength={80} onChange={e => setQuery(e.target.value)}/>
      <button className={secondary} aria-label="搜索"><Search size={15}/></button>
      {canAdd && writable.length > 0 && <button type="button" className={primary} onClick={() => { setSaveError(''); setAdd(true); }}>
        <Plus size={15}/>录入资料</button>}
    </form>
    <p className="text-xs text-muted">仅检索当前授权范围，个人记忆不会进入行业包。</p>
    {error && <Alert>{error}</Alert>}
    {!error && items.length === 0 && <p className="text-sm text-muted">{loading ? '正在加载…' : '未找到资料'}</p>}
    {items.map((a, i) => <article className={card + ' p-4 space-y-3'} key={i}>
      <div className="flex items-center gap-2 flex-wrap">
        <BookOpen className="text-brand" size={16}/><h3 className="text-sm font-medium break-all">{a.title}</h3>
        <span className="text-xs text-muted mr-auto">{scopes[a.scope]}</span>
        {onQuote && <button className={secondary} onClick={() => onQuote(a.text)}>引用至任务</button>}
      </div>
      <p data-no-i18n="true" className="whitespace-pre-wrap break-words text-sm text-muted max-h-52 overflow-auto">{a.text}</p>
    </article>)}
    {add && <Dialog title="录入资料" onClose={() => setAdd(false)} busy={busy}
      footer={<button className={primary} disabled={busy || !title.trim() || !text.trim()} onClick={save}>保存</button>}>
      <Field title="共享范围">
        <select className={field} value={scope} onChange={e => setScope(e.target.value as typeof scope)}>
          {writable.map(s => <option key={s} value={s}>{scopes[s]}</option>)}
        </select>
      </Field>
      {scope === 'workspace' && <p className="text-xs text-muted">当前空间的其他获授权行业包也可检索该资料。</p>}
      <Field title="标题"><input className={field} value={title} onChange={e => setTitle(e.target.value)} maxLength={80}/></Field>
      <Field title="内容"><textarea className={field} rows={6} value={text} onChange={e => setText(e.target.value)} maxLength={4000}/></Field>
      {saveError && <Alert>{saveError}</Alert>}
    </Dialog>}
  </section>;
}
