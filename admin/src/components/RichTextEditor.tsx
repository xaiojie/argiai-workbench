import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import CharacterCount from '@tiptap/extension-character-count';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  Code,
  Code2,
  Columns3,
  Eraser,
  FileCode2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Palette,
  Quote,
  Redo2,
  Rows3,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
} from 'lucide-react';
import { adminApi } from '../lib/adminApi';

const TEXT_COLORS = [
  { label: '默认正文', value: '' },
  { label: '深黑', value: '#0f172a' },
  { label: '炭灰', value: '#475569' },
  { label: '品牌紫', value: '#7c3aed' },
  { label: '靛蓝', value: '#2563eb' },
  { label: '翡翠绿', value: '#059669' },
  { label: '暖橙', value: '#ea580c' },
  { label: '朱红', value: '#dc2626' },
];

const HIGHLIGHT_COLORS = [
  { label: '无高亮', value: '' },
  { label: '柔黄', value: '#fef08a' },
  { label: '淡紫', value: '#ede9fe' },
  { label: '冰蓝', value: '#dbeafe' },
  { label: '薄荷绿', value: '#d1fae5' },
  { label: '珊瑚粉', value: '#fce7f3' },
  { label: '杏橙', value: '#ffedd5' },
];

/** 将遗留纯文本自动转换为规范 HTML 段落，保留原有换行 */
export function ensureHtmlContent(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '<p></p>';
  if (/<(p|h[1-6]|div|ul|ol|blockquote|pre|table|img|hr|br)\b/i.test(s)) {
    return s;
  }
  return s
    .split(/\n{2,}/)
    .map((para) => {
      const escaped = para
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');
      return `<p>${escaped}</p>`;
    })
    .join('\n');
}

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  onStatsChange?: (stats: { characters: number; words: number }) => void;
  onToast?: (msg: string, ok?: boolean) => void;
  placeholder?: string;
}

const ToolBtn: React.FC<{
  active?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ active, disabled, title, onClick, children }) => (
  <button
    type="button"
    title={title}
    disabled={disabled}
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
    className={`p-1.5 rounded-lg text-xs transition inline-flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
      active
        ? 'bg-brand-soft text-brand font-semibold ring-1 ring-brand/25'
        : 'text-muted hover:text-ink hover:bg-subtle'
    }`}
  >
    {children}
  </button>
);

const Divider = () => <span className="w-px h-5 bg-line mx-1 shrink-0" />;

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  onStatsChange,
  onToast,
  placeholder = '在这里开始撰写正文内容……支持标题、表格、任务清单、代码块、文字配色，以及直接拖拽或粘贴截图上传',
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [sourceMode, setSourceMode] = useState(false);
  const [sourceDraft, setSourceDraft] = useState(value);
  const [openPopover, setOpenPopover] = useState<'none' | 'color' | 'highlight' | 'link' | 'imageUrl'>('none');
  const [linkInput, setLinkInput] = useState('');
  const [imgUrlInput, setImgUrlInput] = useState('');

  const uploadAndInsert = async (file: File, targetEditor: any) => {
    if (!file || !file.type.startsWith('image/')) {
      onToast?.('请选择 PNG、JPG、WebP 或 GIF 图片文件', false);
      return;
    }
    setUploadingImg(true);
    try {
      const res = await adminApi.uploadCmsMedia(file);
      targetEditor?.chain().focus().setImage({ src: res.url, alt: file.name.replace(/\.[^.]+$/, '') }).run();
      onToast?.('图片已上传并插入正文');
    } catch (err: any) {
      onToast?.(err?.message || '图片上传失败', false);
    } finally {
      setUploadingImg(false);
    }
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
      }),
      Image.configure({
        allowBase64: false,
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
      CharacterCount,
    ],
    content: ensureHtmlContent(value),
    editorProps: {
      attributes: {
        class: 'argi-tiptap px-6 py-5 sm:px-9 sm:py-6',
      },
      handlePaste: (_view, event) => {
        const items = Array.from(event.clipboardData?.items || []);
        const imgItem = items.find((it) => it.type.startsWith('image/'));
        if (imgItem) {
          const file = imgItem.getAsFile();
          if (file) {
            event.preventDefault();
            void uploadAndInsert(file, editor);
            return true;
          }
        }
        return false;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files || []);
        const img = files.find((f) => f.type.startsWith('image/'));
        if (img) {
          event.preventDefault();
          void uploadAndInsert(img, editor);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      onChange(html);
      const chars = ed.storage.characterCount?.characters?.() ?? ed.getText().length;
      const words = ed.storage.characterCount?.words?.() ?? 0;
      onStatsChange?.({ characters: chars, words });
    },
  });

  // 外部切换不同文章时同步编辑器内容
  useEffect(() => {
    if (!editor) return;
    const normalized = ensureHtmlContent(value);
    if (editor.getHTML() !== normalized) {
      editor.commands.setContent(normalized, false);
    }
    const chars = editor.storage.characterCount?.characters?.() ?? editor.getText().length;
    const words = editor.storage.characterCount?.words?.() ?? 0;
    onStatsChange?.({ characters: chars, words });
  }, [editor, value]);

  if (!editor) {
    return (
      <div className="p-8 text-xs text-muted flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        正在初始化富文本编辑器...
      </div>
    );
  }

  const toggleSourceMode = () => {
    if (!sourceMode) {
      setSourceDraft(editor.getHTML());
      setSourceMode(true);
      setOpenPopover('none');
    } else {
      editor.commands.setContent(sourceDraft || '<p></p>', false);
      onChange(editor.getHTML());
      setSourceMode(false);
    }
  };

  const openLinkPopover = () => {
    const prev = editor.getAttributes('link')?.href || '';
    setLinkInput(prev);
    setOpenPopover(openPopover === 'link' ? 'none' : 'link');
  };

  const applyLink = () => {
    const url = linkInput.trim();
    if (!url) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else {
      const safe = /^(https?:\/\/|\/|mailto:)/i.test(url) ? url : `https://${url}`;
      editor.chain().focus().extendMarkRange('link').setLink({ href: safe }).run();
    }
    setOpenPopover('none');
  };

  const applyImageUrl = () => {
    const url = imgUrlInput.trim();
    if (url) {
      editor.chain().focus().setImage({ src: url }).run();
      setImgUrlInput('');
    }
    setOpenPopover('none');
  };

  const inTable = editor.isActive('table');

  return (
    <div className="flex flex-col">
      {/* Hidden file picker for image upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void uploadAndInsert(f, editor);
        }}
      />

      {/* Sticky WYSIWYG Formatting Toolbar */}
      <div className="sticky top-0 z-20 px-3 py-2 bg-panel/95 backdrop-blur border-y border-line flex flex-wrap items-center gap-0.5 select-none">
        {/* History */}
        <ToolBtn title="撤销 (Ctrl+Z)" disabled={sourceMode || !editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="重做 (Ctrl+Shift+Z)" disabled={sourceMode || !editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 className="w-3.5 h-3.5" />
        </ToolBtn>

        <Divider />

        {/* Headings */}
        <ToolBtn
          title="一级标题 (H1)"
          disabled={sourceMode}
          active={editor.isActive('heading', { level: 1 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          <Heading1 className="w-4 h-4" />
        </ToolBtn>
        <ToolBtn
          title="二级标题 (H2)"
          disabled={sourceMode}
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          <Heading2 className="w-4 h-4" />
        </ToolBtn>
        <ToolBtn
          title="三级标题 (H3)"
          disabled={sourceMode}
          active={editor.isActive('heading', { level: 3 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          <Heading3 className="w-4 h-4" />
        </ToolBtn>

        <Divider />

        {/* Inline Marks */}
        <ToolBtn title="加粗 (Ctrl+B)" disabled={sourceMode} active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="斜体 (Ctrl+I)" disabled={sourceMode} active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="下划线 (Ctrl+U)" disabled={sourceMode} active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <UnderlineIcon className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="删除线" disabled={sourceMode} active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <Strikethrough className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="行内代码" disabled={sourceMode} active={editor.isActive('code')} onClick={() => editor.chain().focus().toggleCode().run()}>
          <Code className="w-3.5 h-3.5" />
        </ToolBtn>

        {/* Text Color Popover */}
        <div className="relative">
          <ToolBtn
            title="文字颜色"
            disabled={sourceMode}
            active={openPopover === 'color'}
            onClick={() => setOpenPopover(openPopover === 'color' ? 'none' : 'color')}
          >
            <Palette className="w-3.5 h-3.5" />
          </ToolBtn>
          {openPopover === 'color' && (
            <div className="absolute left-0 top-full mt-1.5 p-2 rounded-xl bg-surface border border-line shadow-xl z-30 flex items-center gap-1.5">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={c.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (c.value) editor.chain().focus().setColor(c.value).run();
                    else editor.chain().focus().unsetColor().run();
                    setOpenPopover('none');
                  }}
                  className="w-5 h-5 rounded-full border border-line hover:scale-110 transition cursor-pointer flex items-center justify-center text-[9px]"
                  style={{ background: c.value || 'transparent' }}
                >
                  {!c.value && '×'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Highlight Popover */}
        <div className="relative">
          <ToolBtn
            title="背景高亮"
            disabled={sourceMode}
            active={openPopover === 'highlight' || editor.isActive('highlight')}
            onClick={() => setOpenPopover(openPopover === 'highlight' ? 'none' : 'highlight')}
          >
            <Highlighter className="w-3.5 h-3.5" />
          </ToolBtn>
          {openPopover === 'highlight' && (
            <div className="absolute left-0 top-full mt-1.5 p-2 rounded-xl bg-surface border border-line shadow-xl z-30 flex items-center gap-1.5">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={c.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (c.value) editor.chain().focus().toggleHighlight({ color: c.value }).run();
                    else editor.chain().focus().unsetHighlight().run();
                    setOpenPopover('none');
                  }}
                  className="w-5 h-5 rounded-md border border-line hover:scale-110 transition cursor-pointer flex items-center justify-center text-[9px] text-slate-700"
                  style={{ background: c.value || 'transparent' }}
                >
                  {!c.value && '×'}
                </button>
              ))}
            </div>
          )}
        </div>

        <Divider />

        {/* Alignment */}
        <ToolBtn title="左对齐" disabled={sourceMode} active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()}>
          <AlignLeft className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="居中对齐" disabled={sourceMode} active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()}>
          <AlignCenter className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="右对齐" disabled={sourceMode} active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()}>
          <AlignRight className="w-3.5 h-3.5" />
        </ToolBtn>

        <Divider />

        {/* Lists & Blocks */}
        <ToolBtn title="无序列表" disabled={sourceMode} active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="有序列表" disabled={sourceMode} active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="任务清单" disabled={sourceMode} active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()}>
          <CheckSquare className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="引用块" disabled={sourceMode} active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          <Quote className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="代码块" disabled={sourceMode} active={editor.isActive('codeBlock')} onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
          <Code2 className="w-3.5 h-3.5" />
        </ToolBtn>
        <ToolBtn title="分割线" disabled={sourceMode} onClick={() => editor.chain().focus().setHorizontalRule().run()}>
          <Minus className="w-3.5 h-3.5" />
        </ToolBtn>

        <Divider />

        {/* Link */}
        <div className="relative">
          <ToolBtn title="插入/编辑链接" disabled={sourceMode} active={editor.isActive('link') || openPopover === 'link'} onClick={openLinkPopover}>
            <Link2 className="w-3.5 h-3.5" />
          </ToolBtn>
          {openPopover === 'link' && (
            <div className="absolute left-0 top-full mt-1.5 p-2.5 rounded-xl bg-surface border border-line shadow-xl z-30 flex items-center gap-1.5 w-72">
              <input
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyLink();
                  }
                }}
                placeholder="https://... 或站内路由 /learning"
                className="flex-1 px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink focus:outline-none focus:border-brand"
                autoFocus
              />
              <button type="button" onClick={applyLink} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-brand text-white cursor-pointer">
                确定
              </button>
              {editor.isActive('link') && (
                <button
                  type="button"
                  title="移除链接"
                  onClick={() => {
                    editor.chain().focus().unsetLink().run();
                    setOpenPopover('none');
                  }}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Upload Image */}
        <ToolBtn
          title="上传本地图片插入正文（也可直接粘贴截图或拖拽图片到正文）"
          disabled={sourceMode || uploadingImg}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploadingImg ? <Loader2 className="w-3.5 h-3.5 animate-spin text-brand" /> : <ImagePlus className="w-3.5 h-3.5" />}
        </ToolBtn>

        {/* Insert Image by URL */}
        <div className="relative">
          <ToolBtn
            title="插入网络图片 URL"
            disabled={sourceMode}
            active={openPopover === 'imageUrl'}
            onClick={() => setOpenPopover(openPopover === 'imageUrl' ? 'none' : 'imageUrl')}
          >
            <span className="text-[10px] font-semibold px-0.5">图链</span>
          </ToolBtn>
          {openPopover === 'imageUrl' && (
            <div className="absolute right-0 top-full mt-1.5 p-2.5 rounded-xl bg-surface border border-line shadow-xl z-30 flex items-center gap-1.5 w-72">
              <input
                value={imgUrlInput}
                onChange={(e) => setImgUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyImageUrl();
                  }
                }}
                placeholder="输入图片地址 https://..."
                className="flex-1 px-2.5 py-1.5 text-xs bg-panel border border-line rounded-lg text-ink focus:outline-none focus:border-brand"
                autoFocus
              />
              <button type="button" onClick={applyImageUrl} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-brand text-white cursor-pointer">
                插入
              </button>
            </div>
          )}
        </div>

        {/* Table */}
        <ToolBtn
          title="插入 3×3 表格"
          disabled={sourceMode}
          active={inTable}
          onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          <TableIcon className="w-3.5 h-3.5" />
        </ToolBtn>

        <ToolBtn title="清除当前选中格式" disabled={sourceMode} onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}>
          <Eraser className="w-3.5 h-3.5" />
        </ToolBtn>

        <div className="flex-1" />

        {/* HTML Source Toggle */}
        <ToolBtn title={sourceMode ? '切回可视化富文本编辑' : '查看/编辑 HTML 源码'} active={sourceMode} onClick={toggleSourceMode}>
          <FileCode2 className="w-3.5 h-3.5 mr-1" />
          <span className="text-[11px]">{sourceMode ? '返回可视化' : 'HTML'}</span>
        </ToolBtn>
      </div>

      {/* Contextual Table Action Bar when cursor is inside a table */}
      {!sourceMode && inTable && (
        <div className="px-4 py-1.5 bg-brand-soft/60 border-b border-line flex flex-wrap items-center gap-2 text-[11px] text-ink">
          <span className="font-semibold text-brand inline-flex items-center gap-1">
            <TableIcon className="w-3 h-3" /> 表格操作：
          </span>
          <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="px-2 py-0.5 rounded bg-surface border border-line hover:border-brand cursor-pointer inline-flex items-center gap-1">
            <Rows3 className="w-3 h-3" /> +加一行
          </button>
          <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="px-2 py-0.5 rounded bg-surface border border-line hover:border-brand cursor-pointer inline-flex items-center gap-1">
            <Columns3 className="w-3 h-3" /> +加一列
          </button>
          <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="px-2 py-0.5 rounded bg-surface border border-line hover:text-red-600 cursor-pointer">
            删当前行
          </button>
          <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="px-2 py-0.5 rounded bg-surface border border-line hover:text-red-600 cursor-pointer">
            删当前列
          </button>
          <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="px-2 py-0.5 rounded bg-red-500/10 text-red-600 border border-red-500/20 cursor-pointer inline-flex items-center gap-1">
            <Trash2 className="w-3 h-3" /> 删除表格
          </button>
        </div>
      )}

      {/* Editor Surface or HTML Source Area */}
      {sourceMode ? (
        <textarea
          value={sourceDraft}
          onChange={(e) => {
            setSourceDraft(e.target.value);
            onChange(e.target.value);
          }}
          rows={22}
          spellCheck={false}
          className="w-full px-6 py-5 text-xs font-mono bg-panel text-ink focus:outline-none resize-y min-h-[460px] leading-relaxed"
          placeholder="<p>输入 HTML 源码...</p>"
        />
      ) : (
        <div
          className="cursor-text"
          onClick={() => {
            if (openPopover !== 'none') setOpenPopover('none');
          }}
        >
          <EditorContent editor={editor} />
        </div>
      )}
    </div>
  );
};
