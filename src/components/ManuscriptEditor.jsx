import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { Extension, Node } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyle, FontFamily } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { TableKit } from '@tiptap/extension-table';

const FontSize = Extension.create({
  name: 'fontSize',
  addGlobalAttributes() {
    return [{
      types: ['textStyle'],
      attributes: {
        fontSize: {
          default: null,
          parseHTML: element => element.style.fontSize || null,
          renderHTML: attributes => attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {}
        }
      }
    }];
  }
});

const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  parseHTML() { return [{ tag: 'div[data-herald-page-break]' }, { tag: 'div.page-break' }]; },
  renderHTML() {
    return ['div', {
      'data-herald-page-break': 'true',
      class: 'herald-page-break page-break',
      'aria-label': 'A new page begins here',
      style: 'page-break-after: always; break-after: page;'
    }];
  },
});

const FONT_OPTIONS = [
  ['Segoe Script', 'Segoe Script · flowing script'],
  ['Monotype Corsiva', 'Monotype Corsiva · classic cursive'],
  ['Allura', 'Allura · elegant script'],
  ['Caveat', 'Caveat · handwritten'],
  ['Alegreya', 'Alegreya · writerly'],
  ['Cormorant Garamond', 'Cormorant Garamond'],
  ['EB Garamond', 'EB Garamond'],
  ['Garamond', 'Garamond'],
  ['Palatino Linotype', 'Palatino Linotype'],
  ['Book Antiqua', 'Book Antiqua'],
  ['Georgia', 'Georgia'],
  ['Times New Roman', 'Times New Roman'],
  ['Arial', 'Arial'],
  ['Courier New', 'Courier New']
];
const COLOR_OPTIONS = ['#34271f', '#6d332c', '#53634b', '#304e69', '#8d6a32', '#78648f', '#222222'];

function ToolButton({ active, title, onClick, children, disabled = false }) {
  return (
    <button className={`ribbon-btn ${active ? 'is-active' : ''}`} title={title} onClick={onClick} disabled={disabled} type="button">
      {children}
    </button>
  );
}

export default function ManuscriptEditor({
  doc,
  preferences,
  onChange,
  onSaveNow,
  onRename,
  saveStatus,
  onExport,
  onSnapshots,
  onFontChange,
  starred = false,
  onToggleStar,
  onDelete
}) {
  const [titleValue, setTitleValue] = useState(doc.title || 'Untitled writing');
  const [findValue, setFindValue] = useState('');
  const [replaceValue, setReplaceValue] = useState('');
  const [showFind, setShowFind] = useState(false);
  const [showLayout, setShowLayout] = useState(false);
  const [font, setFont] = useState(doc.meta?.font || preferences.defaultFont || 'Segoe Script');
  const [fontSize, setFontSize] = useState(String(preferences.fontSize || 12));
  const [wordCount, setWordCount] = useState(doc.meta?.wordCount || 0);
  const [pageArrival, setPageArrival] = useState(false);
  const pageArrivalTimer = useRef(null);
  const lastFindIndex = useRef(-1);
  const updateRefs = useRef({ onChange, font, lineSpacing: preferences.lineSpacing || 1.55 });
  useEffect(() => { updateRefs.current = { onChange, font, lineSpacing: preferences.lineSpacing || 1.55 }; }, [onChange, font, preferences.lineSpacing]);
  const initialContent = useMemo(() => doc.tiptapJson || doc.html || '<p></p>', [doc.relativePath]);

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Image.configure({ inline: false, allowBase64: true }),
      TableKit.configure({ table: { resizable: true } }),
      Placeholder.configure({ placeholder: 'Send the first words on their way…' }),
      PageBreak
    ],
    content: initialContent,
    editorProps: {
      attributes: {
        class: 'tiptap-content',
        spellcheck: 'true',
        autocorrect: 'on',
        autocapitalize: 'sentences'
      }
    },
    onUpdate: ({ editor: instance }) => {
      const html = instance.getHTML();
      const json = instance.getJSON();
      const words = countWords(instance.getText());
      setWordCount(words);
      updateRefs.current.onChange({ html, tiptapJson: json, wordCount: words, font: updateRefs.current.font, lineSpacing: updateRefs.current.lineSpacing });
    }
  }, [doc.relativePath]);

  useEffect(() => {
    if (editor) setWordCount(countWords(editor.getText()));
  }, [editor, doc.relativePath]);

  useEffect(() => {
    setTitleValue(doc.title || 'Untitled writing');
    const nextFont = doc.meta?.font || preferences.defaultFont || 'Segoe Script';
    setFont(nextFont);
    updateRefs.current = { ...updateRefs.current, font: nextFont, lineSpacing: preferences.lineSpacing || 1.55 };
    setFontSize(String(preferences.fontSize || 13));
    if (editor) {
      const content = doc.tiptapJson || doc.html || '<p></p>';
      editor.commands.setContent(content, { emitUpdate: false });
      setWordCount(countWords(editor.getText()));
    } else {
      setWordCount(doc.meta?.wordCount || countWords(doc.html || ''));
    }
  }, [doc.relativePath, editor]);

  useEffect(() => () => { if (pageArrivalTimer.current) clearTimeout(pageArrivalTimer.current); }, []);

  useEffect(() => {
    if (!editor) return;
    const update = () => setWordCount(countWords(editor.getText()));
    editor.on('selectionUpdate', update);
    return () => editor.off('selectionUpdate', update);
  }, [editor]);

  useEffect(() => {
    const onKeyDown = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        onSaveNow?.();
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && editor?.view.dom.contains(event.target)) {
        event.preventDefault();
        event.stopPropagation();
        insertPageBreak();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onSaveNow, editor]);

  useEffect(() => {
    const styleId = 'my-herald-print-page-settings';
    let style = document.getElementById(styleId);
    if (!style) { style = document.createElement('style'); style.id = styleId; document.head.appendChild(style); }
    const size = ['A4', 'A5', 'Letter'].includes(preferences.pageSize) ? preferences.pageSize : 'A4';
    const margin = preferences.margins === 'wide' ? '35mm 30mm' : '25mm 20mm';
    style.textContent = `@media print { @page { size: ${size}; margin: ${margin}; } }`;
    return () => { if (style?.parentNode) style.parentNode.removeChild(style); };
  }, [preferences.pageSize, preferences.margins]);

  function countWords(text) {
    return (String(text || '').trim().match(/\S+/g) || []).length;
  }
  function runFind(direction = 1) {
    if (!editor || !findValue) return;
    const text = editor.getText();
    const from = direction > 0 ? Math.max(0, lastFindIndex.current + findValue.length) : Math.max(0, lastFindIndex.current - 1);
    let index = direction > 0 ? text.toLowerCase().indexOf(findValue.toLowerCase(), from) : text.toLowerCase().lastIndexOf(findValue.toLowerCase(), from);
    if (index < 0) index = direction > 0 ? text.toLowerCase().indexOf(findValue.toLowerCase()) : text.toLowerCase().lastIndexOf(findValue.toLowerCase());
    if (index < 0) return;
    // Tiptap positions include a small offset for the document and block boundaries.
    const docText = [];
    let pos = 0;
    editor.state.doc.descendants((node, position) => {
      if (node.isText) {
        docText.push({ text: node.text, from: position, to: position + node.nodeSize });
        pos += node.text.length;
      }
    });
    let remaining = index;
    let start = null;
    let end = null;
    for (const segment of docText) {
      if (remaining >= segment.text.length) { remaining -= segment.text.length; continue; }
      start = segment.from + remaining;
      let left = findValue.length;
      let cursor = start;
      for (const next of docText.slice(docText.indexOf(segment))) {
        const offset = next === segment ? remaining : 0;
        const available = next.text.length - offset;
        const take = Math.min(left, available);
        cursor += take;
        left -= take;
        if (!left) break;
        cursor += 1; // block boundary
      }
      end = cursor;
      break;
    }
    if (start != null && end != null) {
      editor.commands.setTextSelection({ from: start, to: end });
      editor.commands.scrollIntoView();
      lastFindIndex.current = index;
    }
  }
  function replaceCurrent() {
    if (!editor || !findValue) return;
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to, '\n');
    if (selected.toLowerCase() === findValue.toLowerCase()) {
      editor.chain().focus().insertContent(replaceValue).run();
      runFind(1);
    }
  }
  function replaceAll() {
    if (!editor || !findValue) return;
    const html = editor.getHTML();
    // Replacement is intentionally text-only and does not rewrite HTML tags or attributes.
    const container = document.createElement('div');
    container.innerHTML = html;
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      node.nodeValue = node.nodeValue.replace(new RegExp(escapeRegex(findValue), 'gi'), replaceValue);
    }
    editor.commands.setContent(container.innerHTML);
  }
  function escapeRegex(value) { return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  async function insertImage() {
    const dataUrl = await window.herald.chooseImage();
    if (dataUrl) editor?.chain().focus().setImage({ src: dataUrl, alt: 'Inserted image' }).run();
  }
  function insertLink() {
    const url = window.prompt('Enter the link address');
    if (!url || !editor) return;
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  }
  function insertPageBreak() {
    if (!editor) return;
    editor.chain().focus().insertContent({ type: 'pageBreak' }).run();
    setPageArrival(true);
    if (pageArrivalTimer.current) clearTimeout(pageArrivalTimer.current);
    pageArrivalTimer.current = setTimeout(() => setPageArrival(false), 1050);
  }
  function insertTable() {
    editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }
  function applyFont(nextFont) {
    setFont(nextFont);
    updateRefs.current = { ...updateRefs.current, font: nextFont };
    onFontChange?.(nextFont);
    editor?.chain().focus().setFontFamily(nextFont).run();
  }
  function applySize(nextSize) {
    setFontSize(nextSize);
    if (editor) editor.chain().focus().setMark('textStyle', { fontSize: `${nextSize}pt` }).run();
  }

  if (!editor) return <div className="editor-loading">Preparing the manuscript…</div>;

  return (
    <div className="document-workspace">
      <div className="document-toolbar-wrap">
        <div className="document-topline">
          <div className="doc-crumb">THE SCRIPTORIUM <span>☿</span> {doc.docType || 'MANUSCRIPT'}</div>
          <div className="doc-save-indicator"><span className={`save-led ${saveStatus === 'saving' ? 'saving' : saveStatus === 'error' ? 'error' : ''}`} />{saveStatus === 'saving' ? 'Inscribing your words…' : saveStatus === 'protected' ? 'A recovery copy is safe · Word file updating' : saveStatus === 'error' ? 'Save needs attention' : 'Inscribed safely on this device'}</div>
        </div>
        <div className="doc-title-row">
          <input className="document-title-input" value={titleValue} onChange={e => setTitleValue(e.target.value)} onBlur={() => onRename(titleValue)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} aria-label="Document title" />
          <div className="doc-actions">
            <button className="new-sheet-action" onClick={insertPageBreak} title="Start a new page in this manuscript (Ctrl+Enter)">＋ New page</button>
            <button className={`subtle-action star-action ${starred ? 'starred' : ''}`} onClick={onToggleStar} title={starred ? 'Remove from starred' : 'Star this writing'}>{starred ? '★ Starred' : '☆ Star'}</button>
            <button className="subtle-action" onClick={onSaveNow} title="Save now">↧ Save</button>
            <button className="subtle-action" onClick={onSnapshots} title="Version history">◷ History</button>
            <button className="subtle-action" onClick={onExport} title="Export a Word copy">⇧ Export copy</button>
            <button className="subtle-action danger-action" onClick={onDelete} title="Move this manuscript to the Lost & Found">♲ Remove</button>
          </div>
        </div>
        <div className="ribbon-tabs"><span className="ribbon-tab active">Home</span><span className="ribbon-tab" onClick={() => setShowLayout(v => !v)}>Layout</span><span className="ribbon-tab" onClick={() => setShowFind(v => !v)}>Find & replace</span></div>
        <div className="ribbon">
          <div className="ribbon-group font-group">
            <select className="ribbon-select font-select" value={font} onChange={e => applyFont(e.target.value)} aria-label="Font family">
              {FONT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className="ribbon-select size-select" value={fontSize} onChange={e => applySize(e.target.value)} aria-label="Font size">
              {['8','9','10','11','12','13','14','16','18','20','22','24','28','32','36','48','60'].map(value => <option key={value} value={value}>{value}</option>)}
            </select>
            <div className="ribbon-row">
              <ToolButton title="Bold (Ctrl+B)" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><b>B</b></ToolButton>
              <ToolButton title="Italic (Ctrl+I)" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><i>I</i></ToolButton>
              <ToolButton title="Underline (Ctrl+U)" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></ToolButton>
              <ToolButton title="Strike through" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}><s>S</s></ToolButton>
              <label className="color-control" title="Font colour"><span>A</span><input type="color" defaultValue="#34271f" onChange={e => editor.chain().focus().setColor(e.target.value).run()} /></label>
              <label className="color-control highlight-control" title="Highlight colour"><span>▰</span><input type="color" defaultValue="#f5dc93" onChange={e => editor.chain().focus().setHighlight({ color: e.target.value }).run()} /></label>
            </div>
          </div>
          <div className="ribbon-group paragraph-group">
            <select className="ribbon-select style-select" defaultValue="paragraph" onChange={e => { const value = e.target.value; if (value === 'paragraph') editor.chain().focus().setParagraph().run(); else editor.chain().focus().toggleHeading({ level: Number(value) }).run(); }} aria-label="Paragraph style">
              <option value="paragraph">Normal</option><option value="1">Heading 1</option><option value="2">Heading 2</option><option value="3">Heading 3</option>
            </select>
            <div className="ribbon-row">
              <ToolButton title="Align left" active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()}>☰</ToolButton>
              <ToolButton title="Center" active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()}>≡</ToolButton>
              <ToolButton title="Align right" active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()}>☷</ToolButton>
              <ToolButton title="Justify" active={editor.isActive({ textAlign: 'justify' })} onClick={() => editor.chain().focus().setTextAlign('justify').run()}>▤</ToolButton>
              <ToolButton title="Bullet list" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>•≡</ToolButton>
              <ToolButton title="Numbered list" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1≡</ToolButton>
              <ToolButton title="Block quote" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}>❝</ToolButton>
            </div>
          </div>
          <div className="ribbon-group insert-group">
            <div className="ribbon-row">
              <ToolButton title="Insert image" onClick={insertImage}>▧</ToolButton>
              <ToolButton title="Insert table" onClick={insertTable}>▦</ToolButton>
              <ToolButton title="Insert hyperlink" onClick={insertLink}>↗</ToolButton>
              <ToolButton title="New page (Ctrl+Enter)" onClick={insertPageBreak}>▤↵</ToolButton>
              <ToolButton title="Horizontal rule" onClick={() => editor.chain().focus().setHorizontalRule().run()}>―</ToolButton>
            </div>
          </div>
          <div className="ribbon-group history-group">
            <div className="ribbon-row">
              <ToolButton title="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>↶</ToolButton>
              <ToolButton title="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>↷</ToolButton>
              <ToolButton title="Clear formatting" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}>Tx</ToolButton>
            </div>
          </div>
        </div>
        {showFind && <div className="findbar">
          <input placeholder="Find words…" value={findValue} onChange={e => { setFindValue(e.target.value); lastFindIndex.current = -1; }} onKeyDown={e => e.key === 'Enter' && runFind(1)} />
          <input placeholder="Replace with…" value={replaceValue} onChange={e => setReplaceValue(e.target.value)} />
          <button onClick={() => runFind(1)}>Next</button><button onClick={() => runFind(-1)}>Previous</button><button onClick={replaceCurrent}>Replace</button><button onClick={replaceAll}>Replace all</button>
        </div>}
        {showLayout && <div className="findbar layoutbar">
          <span>Paper: {preferences.pageSize || 'A4'}</span><span>Margins: {preferences.margins || 'Standard'}</span><span>Print layout uses your page settings.</span>
          <button onClick={() => window.print()}>Print / PDF</button>
        </div>}
      </div>
      <div className="paper-stage">
        <div className={`paper-surface ${pageArrival ? 'page-arrival' : ''}`} style={{
          '--paper-font': `'${font}', 'Segoe Script', 'Monotype Corsiva', Georgia, cursive`,
          '--paper-size': `${fontSize}pt`,
          '--paper-line': preferences.lineSpacing || 1.55,
          '--paper-page-width': preferences.pageSize === 'Letter' ? '816px' : preferences.pageSize === 'A5' ? '559px' : '794px',
          '--paper-page-height': preferences.pageSize === 'Letter' ? '1056px' : preferences.pageSize === 'A5' ? '794px' : '1123px',
          '--paper-padding-x': preferences.margins === 'wide' ? '104px' : preferences.pageSize === 'A5' ? '54px' : '82px',
          '--paper-padding-top': preferences.margins === 'wide' ? '104px' : '88px',
          '--paper-padding-bottom': preferences.margins === 'wide' ? '94px' : '78px'
        }}>
          <div className="paper-watermark">✧</div>
          <EditorContent editor={editor} />
          <div className="paper-bottom-rule"><span>MY HERALD</span><span>✦</span><span>THE HERALD'S RECORD</span></div>
        </div>
      </div>
      <div className="editor-statusbar"><span>{wordCount.toLocaleString()} words</span><span>{(editor.getText() || '').length.toLocaleString()} characters</span><span>English · Spellcheck enabled</span><span>Page size: {preferences.pageSize || 'A4'}</span></div>
    </div>
  );
}
