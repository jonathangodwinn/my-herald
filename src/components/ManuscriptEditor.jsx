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
      'aria-label': 'A new page begins here'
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
function countFolioBreaks(json) { let count = 0; const visit = node => { if (!node) return; if (node.type === 'pageBreak') count += 1; (node.content || []).forEach(visit); }; visit(json); return count + 1; }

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
  onDelete,
  onLayoutChange
}) {
  const [titleValue, setTitleValue] = useState(doc.title || 'Untitled writing');
  const [findValue, setFindValue] = useState('');
  const [replaceValue, setReplaceValue] = useState('');
  const [showFind, setShowFind] = useState(false);
  const [showLayout, setShowLayout] = useState(false);
  const [activeTab, setActiveTab] = useState('quill');
  const [findStatus, setFindStatus] = useState('');
  const [font, setFont] = useState(doc.meta?.font || preferences.defaultFont || 'Segoe Script');
  const [fontSize, setFontSize] = useState(String(preferences.fontSize || 12));
  const [wordCount, setWordCount] = useState(doc.meta?.wordCount || 0);
  const [pageCount, setPageCount] = useState(countFolioBreaks(doc.tiptapJson));
  const [currentFolio, setCurrentFolio] = useState(1);
  const [focusMode, setFocusMode] = useState(false);
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [linkValue, setLinkValue] = useState('https://');
  const [pageArrival, setPageArrival] = useState(false);
  const [pageTurnDirection, setPageTurnDirection] = useState('forward');
  const pageArrivalTimer = useRef(null);
  const lastFindIndex = useRef(-1);
  const zoomSaveTimer = useRef(null);
  const zoomRef = useRef(Number(preferences.zoom || 100));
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
    onSelectionUpdate: ({ editor: instance }) => {
      setCurrentFolio(folioAtPosition(instance.state.doc, instance.state.selection.from));
    },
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
      const folios = countFolioBreaks(json);
      setWordCount(words);
      setPageCount(folios);
      setCurrentFolio(folioAtPosition(instance.state.doc, instance.state.selection.from));
      updateRefs.current.onChange({ html, tiptapJson: json, wordCount: words, pageCount: folios, font: updateRefs.current.font, lineSpacing: updateRefs.current.lineSpacing });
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
      setPageCount(countFolioBreaks(editor.getJSON()));
      setCurrentFolio(1);
    } else {
      setWordCount(doc.meta?.wordCount || countWords(doc.html || ''));
      setPageCount(countFolioBreaks(doc.tiptapJson));
    }
  }, [doc.relativePath, editor]);

  useEffect(() => {
    zoomRef.current = Number(preferences.zoom || 100);
    const stage = document.querySelector('.paper-stage');
    if (!stage) return;
    const onWheel = event => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 10 : -10;
      const next = Math.max(60, Math.min(200, zoomRef.current + delta));
      if (next === zoomRef.current) return;
      zoomRef.current = next;
      document.documentElement.style.setProperty('--user-zoom', String(next / 100));
      if (zoomSaveTimer.current) clearTimeout(zoomSaveTimer.current);
      zoomSaveTimer.current = setTimeout(() => changeLayout({ zoom: next }), 260);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [preferences.zoom, doc.relativePath]);

  useEffect(() => () => { if (pageArrivalTimer.current) clearTimeout(pageArrivalTimer.current); if (zoomSaveTimer.current) clearTimeout(zoomSaveTimer.current); }, []);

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
        insertPageBreak(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onSaveNow, editor]);

  useEffect(() => {
    if (!editor) return;
    const root = editor.view.dom;
    const syncFolioSurface = () => {
      let folio = 1;
      Array.from(root.children).forEach(child => {
        if (child.matches?.('[data-herald-page-break]')) {
          child.style.display = 'none';
          folio += 1;
        } else {
          child.style.display = folio === currentFolio ? '' : 'none';
          child.dataset.heraldFolio = String(folio);
        }
      });
      root.dataset.heraldFolioView = 'single';
    };
    syncFolioSurface();
    editor.on('update', syncFolioSurface);
    editor.on('transaction', syncFolioSurface);
    return () => {
      editor.off('update', syncFolioSurface);
      editor.off('transaction', syncFolioSurface);
      root.removeAttribute('data-herald-folio-view');
      Array.from(root.children).forEach(child => { child.style.display = ''; delete child.dataset.heraldFolio; });
    };
  }, [editor, currentFolio]);

  useEffect(() => {
    const styleId = 'my-herald-print-page-settings';
    let style = document.getElementById(styleId);
    if (!style) { style = document.createElement('style'); style.id = styleId; document.head.appendChild(style); }
    const size = ['A4', 'A5', 'Letter'].includes(preferences.pageSize) ? preferences.pageSize : 'A4';
    const orientation = preferences.orientation === 'landscape' ? 'landscape' : 'portrait';
    const margin = preferences.margins === 'wide' ? '35mm 30mm' : '25mm 20mm';
    style.textContent = `@media print { @page { size: ${size} ${orientation}; margin: ${margin}; } }`;
    return () => { if (style?.parentNode) style.parentNode.removeChild(style); };
  }, [preferences.pageSize, preferences.margins]);

  function countWords(text) {
    return (String(text || '').trim().match(/\S+/g) || []).length;
  }
  function folioAtPosition(docState, position) {
    let page = 1;
    docState.descendants((node, nodePosition) => {
      if (node.type.name === 'pageBreak' && nodePosition < position) page += 1;
    });
    return page;
  }
  function jumpToFolio(targetPage) {
    if (!editor) return;
    const breaks = [];
    const document = editor.state.doc;
    document.descendants((node, position) => { if (node.type.name === 'pageBreak') breaks.push({ from: position, to: position + node.nodeSize }); });
    const page = Math.max(1, Math.min(Number(targetPage) || 1, breaks.length + 1));
    setPageTurnDirection(page >= currentFolio ? 'forward' : 'backward');
    const start = page === 1 ? 0 : breaks[page - 2].to;
    const end = page <= breaks.length ? breaks[page - 1].from : document.content.size;
    let cursor = null;
    document.nodesBetween(start, end, (node, position) => {
      if (cursor === null && node.isTextblock) { cursor = position + 1; return false; }
      return cursor === null;
    });
    if (cursor === null) cursor = Math.max(1, Math.min(start + 1, document.content.size - 1));
    setCurrentFolio(page);
    editor.chain().focus().setTextSelection(cursor).scrollIntoView().run();
    setPageArrival(true);
    if (pageArrivalTimer.current) clearTimeout(pageArrivalTimer.current);
    pageArrivalTimer.current = setTimeout(() => setPageArrival(false), 1250);
  }
  function collectFindMatches() {
    if (!editor || !findValue) return [];
    const needle = findValue.toLocaleLowerCase();
    const blocks = [];
    let globalOffset = 0;
    editor.state.doc.descendants((block, blockPosition) => {
      if (!block.isTextblock) return true;
      let text = '';
      const spans = [];
      block.descendants((child, childOffset) => {
        const from = blockPosition + 1 + childOffset;
        if (child.isText) {
          const start = text.length;
          text += child.text;
          spans.push({ start, end: text.length, from, to: from + child.nodeSize });
        } else if (child.type.name === 'hardBreak') {
          const start = text.length;
          text += '\\n';
          spans.push({ start, end: text.length, from, to: from + child.nodeSize });
        } else if (child.isInline && child.isAtom) {
          const start = text.length;
          text += '\\uFFFC';
          spans.push({ start, end: text.length, from, to: from + child.nodeSize });
        }
      });
      blocks.push({ text, spans, globalOffset });
      globalOffset += text.length + 1;
      return true;
    });
    const matches = [];
    for (const block of blocks) {
      const haystack = block.text.toLocaleLowerCase();
      let cursor = 0;
      while (cursor <= haystack.length - needle.length) {
        const index = haystack.indexOf(needle, cursor);
        if (index < 0) break;
        const endIndex = index + needle.length;
        const positionAt = (offset, isEnd) => {
          for (const span of block.spans) {
            if (isEnd && offset > span.start && offset <= span.end) return span.from + (offset - span.start);
            if (!isEnd && offset >= span.start && offset < span.end) return span.from + (offset - span.start);
          }
          return null;
        };
        const from = positionAt(index, false);
        const to = positionAt(endIndex, true);
        if (from !== null && to !== null && to > from) matches.push({ from, to, globalIndex: block.globalOffset + index });
        cursor = index + Math.max(needle.length, 1);
      }
    }
    return matches.sort((a, b) => a.globalIndex - b.globalIndex);
  }

  function runFind(direction = 1) {
    if (!editor || !findValue) { setFindStatus('Enter a word or phrase to search this manuscript.'); return; }
    const matches = collectFindMatches();
    if (!matches.length) { setFindStatus('No matches found in this manuscript.'); return; }
    const current = lastFindIndex.current;
    const match = direction > 0
      ? (matches.find(item => item.globalIndex > current) || matches[0])
      : ([...matches].reverse().find(item => item.globalIndex < current) || matches[matches.length - 1]);
    const matchNumber = matches.findIndex(item => item.globalIndex === match.globalIndex) + 1;
    editor.chain().focus().setTextSelection({ from: match.from, to: match.to }).scrollIntoView().run();
    lastFindIndex.current = match.globalIndex;
    setFindStatus('Occurrence ' + matchNumber + ' of ' + matches.length);
  }

  function replaceCurrent() {
    if (!editor || !findValue) { setFindStatus('Enter a word or phrase before replacing.'); return; }
    const selection = editor.state.selection;
    const selected = editor.state.doc.textBetween(selection.from, selection.to, '\\n');
    if (selected.toLocaleLowerCase() !== findValue.toLocaleLowerCase()) {
      setFindStatus('Choose a matching occurrence first, then Replace.');
      return;
    }
    editor.chain().focus().insertContent(replaceValue).run();
    setFindStatus('Occurrence replaced. Finding the next match…');
    runFind(1);
  }

  function replaceAll() {
    if (!editor || !findValue) { setFindStatus('Enter a word or phrase before replacing.'); return; }
    const matches = collectFindMatches();
    if (!matches.length) { setFindStatus('No matches found. Nothing was changed.'); return; }
    let transaction = editor.state.tr;
    [...matches].reverse().forEach(match => {
      transaction = transaction.insertText(replaceValue, match.from, match.to);
    });
    editor.view.dispatch(transaction);
    lastFindIndex.current = -1;
    setFindStatus(matches.length + ' occurrence' + (matches.length === 1 ? '' : 's') + ' replaced.');
  }

  function activateTab(tab) {
    const next = activeTab === tab && tab !== 'quill' ? 'quill' : tab;
    setActiveTab(next);
    setShowLayout(next === 'layout');
    setShowFind(next === 'find');
  }

  async function changeLayout(update) {
    try { await onLayoutChange?.(update); }
    catch (error) { setFindStatus('Page settings could not be saved: ' + error.message); }
  }

  async function insertImage() {
    const dataUrl = await window.herald.chooseImage();
    if (dataUrl) editor?.chain().focus().setImage({ src: dataUrl, alt: 'Inserted image' }).run();
  }
  function insertLink() {
    if (!editor) return;
    setLinkValue(editor.getAttributes('link').href || 'https://');
    setShowLinkDialog(true);
  }
  function applyLink() {
    const url = linkValue.trim();
    if (!editor || !url) return;
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    setShowLinkDialog(false);
  }
  function insertPageBreak(toEnd = true) {
    if (!editor) return;
    setPageTurnDirection('forward');
    const chain = editor.chain().focus();
    if (toEnd) chain.setTextSelection(editor.state.doc.content.size);
    chain.insertContent({ type: 'pageBreak' }).insertContent('<p></p>').scrollIntoView().run();
    const nextPage = toEnd ? countFolioBreaks(editor.getJSON()) : folioAtPosition(editor.state.doc, editor.state.selection.from);
    setCurrentFolio(nextPage);
    setPageArrival(true);
    if (pageArrivalTimer.current) clearTimeout(pageArrivalTimer.current);
    pageArrivalTimer.current = setTimeout(() => setPageArrival(false), 1250);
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

  const paperDimensions = { A4: [794, 1123], Letter: [816, 1056], A5: [559, 794] }[preferences.pageSize] || [794, 1123];
  const paperWidth = preferences.orientation === 'landscape' ? paperDimensions[1] : paperDimensions[0];
  const paperHeight = preferences.orientation === 'landscape' ? paperDimensions[0] : paperDimensions[1];

  if (!editor) return <div className="editor-loading">Preparing the manuscript…</div>;

  return (
    <div className={`document-workspace ${focusMode ? 'focus-mode' : ''}`}>
      <div className="document-toolbar-wrap">
        <div className="document-topline">
          <div className="doc-crumb">THE SCRIPTORIUM <span>☿</span> {doc.docType || 'MANUSCRIPT'}</div>
          <div className="doc-save-indicator"><span className={`save-led ${saveStatus === 'saving' ? 'saving' : saveStatus === 'error' ? 'error' : ''}`} />{saveStatus === 'saving' ? 'Inscribing your words…' : saveStatus === 'protected' ? 'A recovery copy is safe · Word file updating' : saveStatus === 'error' ? 'Save needs attention' : 'Inscribed safely on this device'}</div>
        </div>
        <div className="doc-title-row">
          <input className="document-title-input" value={titleValue} onChange={e => setTitleValue(e.target.value)} onBlur={() => onRename(titleValue)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} aria-label="Document title" />
          <div className="doc-actions">
            <button className={`subtle-action star-action ${starred ? 'starred' : ''}`} onClick={onToggleStar} title={starred ? 'Remove this waymark' : 'Mark this writing'}>{starred ? '★ Marked' : '☆ Mark'}</button>
            <button className="subtle-action" onClick={onSaveNow} title="Save this manuscript now">↧ Inscribe</button>
            <button className="subtle-action" onClick={onSnapshots} title="Open the chronicle of earlier versions">◷ Chronicle</button>
            <button className="subtle-action" onClick={onExport} title="Send a Word copy to another destination">⇧ Send to Word</button>
            <button className="subtle-action danger-action" onClick={onDelete} title="Move this manuscript to the Lost & Found">♲ Send away</button>
          </div>
        </div>
        <div className="ribbon-tabs" role="tablist" aria-label="Manuscript tools">
          <button type="button" role="tab" aria-selected={activeTab === 'quill'} className={`ribbon-tab ${activeTab === 'quill' ? 'active' : ''}`} onClick={() => activateTab('quill')}>The Quill</button>
          <button type="button" role="tab" aria-selected={activeTab === 'layout'} className={`ribbon-tab ${activeTab === 'layout' ? 'active' : ''}`} onClick={() => activateTab('layout')}>Parchment &amp; Page</button>
          <button type="button" role="tab" aria-selected={activeTab === 'find'} className={`ribbon-tab ${activeTab === 'find' ? 'active' : ''}`} onClick={() => activateTab('find')}>Seek &amp; Rewrite</button>
        </div>
        <div className={`ribbon ${activeTab === 'quill' ? '' : 'ribbon-hidden'}`}>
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
              <ToolButton title="New page (Ctrl+Enter)" onClick={() => insertPageBreak(false)}>▤↵</ToolButton>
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
        {showFind && <div className="findbar search-panel" role="tabpanel">
          <label className="panel-field search-term"><span>SEEK THE MANUSCRIPT</span><input autoComplete="off" placeholder="A word, a name, a phrase…" value={findValue} onChange={e => { setFindValue(e.target.value); lastFindIndex.current = -1; setFindStatus(''); }} onKeyDown={e => e.key === 'Enter' && runFind(1)} /></label>
          <label className="panel-field"><span>REWRITE AS</span><input placeholder="Replacement text…" value={replaceValue} onChange={e => setReplaceValue(e.target.value)} onKeyDown={e => e.key === 'Enter' && replaceCurrent()} /></label>
          <div className="search-actions"><button onClick={() => runFind(-1)}>Previous</button><button onClick={() => runFind(1)}>Next</button><button onClick={replaceCurrent}>Replace</button><button className="primary-btn compact" onClick={replaceAll}>Replace all</button></div>
          <span className="find-status" aria-live="polite">{findStatus || 'Search follows the manuscript paragraph by paragraph.'}</span>
        </div>}
        {showLayout && <div className="layout-panel" role="tabpanel">
          <label className="panel-field"><span>FOLIO SIZE</span><select value={preferences.pageSize || 'A4'} onChange={e => changeLayout({ pageSize: e.target.value })}><option value="A4">A4 · Standard manuscript</option><option value="Letter">US Letter</option><option value="A5">A5 · Pocket folio</option></select></label>
          <label className="panel-field"><span>ORIENTATION</span><select value={preferences.orientation || 'portrait'} onChange={e => changeLayout({ orientation: e.target.value })}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
          <label className="panel-field"><span>MARGINS</span><select value={preferences.margins || 'standard'} onChange={e => changeLayout({ margins: e.target.value })}><option value="standard">Standard margins</option><option value="wide">Wide margins</option></select></label>
          <label className="panel-field"><span>LINE SPACING</span><select value={preferences.lineSpacing || 1.55} onChange={e => changeLayout({ lineSpacing: Number(e.target.value) })}>{[1.25,1.4,1.5,1.55,1.65,1.8,2].map(value => <option key={value} value={value}>{value} ×</option>)}</select></label>
          <div className="layout-actions"><span>These settings follow the manuscript into Word export and print.</span><button onClick={() => window.print()}>Print / PDF</button></div>
        </div>}
      </div>
      <div className="folio-navigator">
        <div className="folio-navigator-main">
          <span className="folio-navigator-kicker"><span>☼</span> THE OPEN FOLIO</span>
          <button type="button" disabled={currentFolio <= 1} onClick={() => jumpToFolio(currentFolio - 1)} title="Turn to the previous folio">‹ Previous</button>
          <strong>Folio {String(currentFolio).padStart(2, '0')} <small>of {String(pageCount).padStart(2, '0')}</small></strong>
          <button type="button" disabled={currentFolio >= pageCount} onClick={() => jumpToFolio(currentFolio + 1)} title="Turn to the next folio">Next ›</button>
          <button type="button" className="folio-new-button" onClick={() => insertPageBreak(true)} title="Append a fresh, empty folio">＋ Turn to a blank folio</button>
        </div>
        <div className="folio-navigator-tools">
          <button type="button" onClick={() => setFocusMode(value => !value)} title={focusMode ? 'Leave focus mode' : 'Enter focus mode'}>{focusMode ? '◉ Leave focus' : '◌ Focus'}</button>
          <button type="button" onClick={() => changeLayout({ zoom: Math.max(60, Number(preferences.zoom || 100) - 10) })} title="Zoom out">−</button>
          <span>{preferences.zoom || 100}%</span>
          <button type="button" onClick={() => changeLayout({ zoom: Math.min(200, Number(preferences.zoom || 100) + 10) })} title="Zoom in">＋</button>
        </div>
      </div>
      <div className="paper-stage">
        <div className={`paper-surface ${pageArrival ? 'page-arrival' : ''} turn-${pageTurnDirection}`} style={{
          '--paper-font': `'${font}', 'Segoe Script', 'Monotype Corsiva', Georgia, cursive`,
          '--paper-size': `${fontSize}pt`,
          '--paper-line': preferences.lineSpacing || 1.55,
          '--paper-page-width': `${paperWidth}px`,
          '--paper-page-height': `${paperHeight}px`,
          '--paper-padding-x': preferences.margins === 'wide' ? '104px' : preferences.pageSize === 'A5' ? '54px' : '82px',
          '--paper-padding-top': preferences.margins === 'wide' ? '104px' : '88px',
          '--paper-padding-bottom': preferences.margins === 'wide' ? '94px' : '78px'
        }}>
          <div className="paper-watermark">☿</div>
          <EditorContent editor={editor} />
          <div className="paper-bottom-rule"><span>MY HERALD</span><span>☿</span><span>A LEAF OF THE SCRIPTORIUM</span></div>
        </div>
      </div>
      <div className="editor-statusbar"><span>{wordCount.toLocaleString()} words</span><span>{(editor.getText() || '').length.toLocaleString()} characters</span><span>Folio {currentFolio} of {pageCount}</span><span>Zoom: {preferences.zoom || 100}%</span><span>Page size: {preferences.pageSize || 'A4'}</span></div>
      {showLinkDialog && <div className="editor-tool-backdrop" onMouseDown={event => event.target === event.currentTarget && setShowLinkDialog(false)}><section className="editor-tool-dialog"><small>THE SCRIBAL EMBELLISHMENTS</small><h3>Bind a reference to these words</h3><label className="field-label">LINK ADDRESS<input autoFocus value={linkValue} onChange={event => setLinkValue(event.target.value)} onKeyDown={event => event.key === 'Enter' && applyLink()} placeholder="https://…" /></label><div className="editor-tool-actions"><button className="ghost-btn" onClick={() => setShowLinkDialog(false)}>Cancel</button><button className="primary-btn" onClick={applyLink}>Set link</button></div></section></div>}
    </div>
  );
}
