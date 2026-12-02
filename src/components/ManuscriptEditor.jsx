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
import { PaginationPlus } from 'tiptap-pagination-plus';
import LittleScribe from './LittleScribe.jsx';
import { findScribeCat, nextScribeCat } from './littleScribeCats.js';
import { isScribeKeyInput } from './littleScribePlayer.js';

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
  addAttributes() {
    return {
      fill: {
        default: 30,
        parseHTML: element => Number(element.getAttribute('data-fill-height')) || 30,
        renderHTML: attributes => ({ 'data-fill-height': String(Math.max(30, Number(attributes.fill) || 30)) })
      }
    };
  },
  parseHTML() { return [{ tag: 'div[data-herald-page-break]' }, { tag: 'div.page-break' }]; },
  renderHTML({ HTMLAttributes }) {
    const fill = Math.max(30, Number(HTMLAttributes['data-fill-height']) || 30);
    return ['div', {
      ...HTMLAttributes,
      'data-herald-page-break': 'true',
      class: 'herald-page-break page-break',
      style: `height:${fill}px`,
      'aria-label': 'A new blank page begins here'
    }, ['span', { class: 'herald-page-break-label' }, '☿  A NEW PAGE BEGINS  ☿']];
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
    // Keep focus in the manuscript when a ribbon button is pressed, so the caret and selection survive the click.
    <button className={`ribbon-btn ${active ? 'is-active' : ''}`} title={title} onClick={onClick} onMouseDown={event => event.preventDefault()} disabled={disabled} type="button">
      {children}
    </button>
  );
}

function FolioConstellation() {
  const stars = useMemo(() => Array.from({ length: 18 }, (_, index) => ({
    id: index,
    left: 4 + Math.random() * 91,
    top: 8 + Math.random() * 78,
    size: 3 + Math.random() * 7,
    delay: Math.random() * 12,
    glyph: index % 4 === 0 ? '✦' : index % 3 === 0 ? '✧' : '·'
  })), []);
  return <div className="folio-sky-layer" aria-hidden="true">
    <svg className="folio-constellation-lines" viewBox="0 0 440 52" preserveAspectRatio="none">
      <path d="M22 35 L71 16 L108 31 L157 12 L196 28 L248 10 L292 31 L345 17 L402 34" />
      <path d="M108 31 L130 46 L157 12 L181 4" />
      <path d="M248 10 L267 43 L292 31 L318 45" />
      <circle cx="71" cy="16" r="2" /><circle cx="157" cy="12" r="2.3" /><circle cx="248" cy="10" r="2.2" /><circle cx="345" cy="17" r="2" />
    </svg>
    {stars.map(star => <span key={star.id} className="folio-sky-star" style={{ left: `${star.left}%`, top: `${star.top}%`, fontSize: `${star.size}px`, animationDelay: `${star.delay}s` }}>{star.glyph}</span>)}
    <span className="folio-shooting-star" />
  </div>;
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
  const [openMenu, setOpenMenu] = useState(null);
  const [findStatus, setFindStatus] = useState('');
  const [font, setFont] = useState(doc.meta?.font || preferences.defaultFont || 'Segoe Script');
  const [fontSize, setFontSize] = useState(String(preferences.fontSize || 12));
  const [wordCount, setWordCount] = useState(doc.meta?.wordCount || 0);
  const [pageCount, setPageCount] = useState(1);
  const [currentFolio, setCurrentFolio] = useState(1);
  const [focusMode, setFocusMode] = useState(false);
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [linkValue, setLinkValue] = useState('https://');
  const [pageArrival, setPageArrival] = useState(false);
  const [zoomValue, setZoomValue] = useState(Number(preferences.zoom || 100));
  const [paperContentHeight, setPaperContentHeight] = useState(1123);
  const [pageTurnDirection, setPageTurnDirection] = useState('forward');
  const [turnSequence, setTurnSequence] = useState(0);
  const pageArrivalTimer = useRef(null);
  const menuRootRef = useRef(null);
  const lastFindIndex = useRef(-1);
  const lastReportedPageCount = useRef(1);
  const zoomSaveTimer = useRef(null);
  const paperSurfaceRef = useRef(null);
  const lastScribePageCount = useRef(1);
  const zoomRef = useRef(Number(preferences.zoom || 100));
  const updateRefs = useRef({ onChange, font, lineSpacing: preferences.lineSpacing || 1.55 });
  useEffect(() => { updateRefs.current = { onChange, font, lineSpacing: preferences.lineSpacing || 1.55 }; }, [onChange, font, preferences.lineSpacing]);
  const paperDimensions = { A4: [794, 1123], Letter: [816, 1056], A5: [559, 794] }[preferences.pageSize] || [794, 1123];
  const paperWidth = preferences.orientation === 'landscape' ? paperDimensions[1] : paperDimensions[0];
  const paperHeight = preferences.orientation === 'landscape' ? paperDimensions[0] : paperDimensions[1];
  const paperMarginX = preferences.margins === 'wide' ? 104 : preferences.pageSize === 'A5' ? 54 : 82;
  const paperMarginTop = preferences.margins === 'wide' ? 104 : 88;
  const paperMarginBottom = preferences.margins === 'wide' ? 94 : 78;
  const zoomScale = Math.max(.3, Math.min(2, Number(zoomValue || 100) / 100));
  const initialContent = useMemo(() => doc.tiptapJson || doc.html || '<p></p>', [doc.relativePath]);
  const littleScribeOn = preferences.littleScribe !== false;
  const littleScribeCat = findScribeCat(preferences.littleScribeCat);
  const scribeRef = useRef(null);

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
      Placeholder.configure({ placeholder: 'Let your first words find their place upon the page…' }),
      PageBreak,
      PaginationPlus.configure({
        pageWidth: paperWidth,
        pageHeight: paperHeight,
        pageGap: 38,
        pageGapBorderSize: 1,
        pageGapBorderColor: 'var(--line)',
        pageBreakBackground: 'var(--frame2)',
        marginTop: paperMarginTop,
        marginBottom: paperMarginBottom,
        marginLeft: paperMarginX,
        marginRight: paperMarginX,
        contentMarginTop: 15,
        contentMarginBottom: 14,
        footerLeft: 'MY HERALD  ·  THE SCRIPTORIUM',
        footerRight: 'Folio {page}'
      })
    ],
    content: initialContent,
    onSelectionUpdate: ({ editor: instance }) => {
      const folio = folioAtPosition(instance, instance.state.selection.from);
      setCurrentFolio(previous => previous === folio ? previous : folio);
    },
    editorProps: {
      attributes: {
        class: 'tiptap-content',
        spellcheck: 'true',
        autocorrect: 'on',
        autocapitalize: 'sentences'
      }
    },
    onUpdate: ({ editor: instance, transaction }) => {
      const html = instance.getHTML();
      const json = instance.getJSON();
      const words = countWords(instance.getText());
      const folios = readPageCount(instance);
      const activePage = folioAtPosition(instance, instance.state.selection.from);
      if (folios > lastScribePageCount.current) {
        scribeRef.current?.newPage();
        lastScribePageCount.current = folios;
      } else if (folios < lastScribePageCount.current) {
        lastScribePageCount.current = folios;
      }
      setWordCount(words);
      setPageCount(previous => previous === folios ? previous : folios);
      setCurrentFolio(previous => previous === activePage ? previous : activePage);
      lastReportedPageCount.current = folios;
      updateRefs.current.onChange({ html, tiptapJson: json, wordCount: words, pageCount: folios, font: updateRefs.current.font, lineSpacing: updateRefs.current.lineSpacing });
    }
  }, [doc.relativePath]);

  useEffect(() => {
    if (!openMenu) return;
    const closeOutside = event => {
      if (!menuRootRef.current?.contains(event.target)) setOpenMenu(null);
    };
    const closeOnEscape = event => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', closeOutside, true);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [openMenu]);

  useEffect(() => {
    if (editor) setWordCount(countWords(editor.getText()));
  }, [editor, doc.relativePath]);

  useEffect(() => {
    setTitleValue(doc.title || 'Untitled writing');
    const nextFont = doc.meta?.font || preferences.defaultFont || 'Segoe Script';
    setFont(nextFont);
    updateRefs.current = { ...updateRefs.current, font: nextFont, lineSpacing: preferences.lineSpacing || 1.55 };
    setFontSize(String(preferences.fontSize || 12));
    if (editor) {
      const content = doc.tiptapJson || doc.html || '<p></p>';
      editor.commands.setContent(content, { emitUpdate: false });
      setWordCount(countWords(editor.getText()));
      setPageCount(readPageCount(editor));
      lastReportedPageCount.current = readPageCount(editor);
      lastScribePageCount.current = readPageCount(editor);
      setPaperContentHeight(paperHeight);
      setCurrentFolio(1);
    } else {
      setWordCount(doc.meta?.wordCount || countWords(doc.html || ''));
      setPageCount(1);
      lastReportedPageCount.current = 1;
      lastScribePageCount.current = 1;
      setPaperContentHeight(paperHeight);
    }
  }, [doc.relativePath, editor]);

  useEffect(() => {
    zoomRef.current = Number(preferences.zoom || 100);
    setZoomValue(Number(preferences.zoom || 100));
    const stage = document.querySelector('.paper-stage');
    if (!stage) return;
    const onWheel = event => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const delta = event.deltaY < 0 ? 10 : -10;
      const next = Math.max(30, Math.min(200, zoomRef.current + delta));
      if (next === zoomRef.current) return;
      zoomRef.current = next;
      setZoomValue(next);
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
  }, [onSaveNow, editor, zoomScale]);

  useEffect(() => {
    if (!editor || !littleScribeOn) return;
    const root = editor.view.dom;
    // Key-down is local to the manuscript; key-up is observed at window level only
    // to release keys pressed in the editor before focus moves elsewhere.
    const onKeyDown = event => {
      if (isScribeKeyInput(event)) scribeRef.current?.keyDown(event);
    };
    const onKeyUp = event => scribeRef.current?.keyUp(event);
    const onPaste = () => scribeRef.current?.pressKey();
    const onWindowBlur = () => scribeRef.current?.releaseAllKeys();
    const onVisibilityChange = () => {
      if (document.hidden) scribeRef.current?.releaseAllKeys();
    };
    root.addEventListener('keydown', onKeyDown, true);
    root.addEventListener('paste', onPaste, true);
    root.addEventListener('drop', onPaste, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      root.removeEventListener('keydown', onKeyDown, true);
      root.removeEventListener('paste', onPaste, true);
      root.removeEventListener('drop', onPaste, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      scribeRef.current?.releaseAllKeys();
    };
  }, [editor, littleScribeOn]);

  useEffect(() => {
    if (!editor) return;
    const root = editor.view.dom;
    let frame = 0;
    const measure = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        syncManualBreakHeights(editor);
        const surface = paperSurfaceRef.current;
        const naturalHeight = Math.max(paperHeight, surface?.scrollHeight || 0, root.scrollHeight || 0);
        setPaperContentHeight(previous => Math.abs(previous - naturalHeight) > 2 ? naturalHeight : previous);
        const count = readPageCount(editor);
        const active = folioAtPosition(editor, editor.state.selection.from);
        setPageCount(previous => previous === count ? previous : count);
        setCurrentFolio(previous => previous === active ? previous : active);
        if (count > lastScribePageCount.current) {
          scribeRef.current?.newPage();
          lastScribePageCount.current = count;
        } else if (count < lastScribePageCount.current) {
          lastScribePageCount.current = count;
        }
        if (lastReportedPageCount.current !== count) {
          lastReportedPageCount.current = count;
          updateRefs.current.onChange({
            html: editor.getHTML(),
            tiptapJson: editor.getJSON(),
            wordCount: countWords(editor.getText()),
            pageCount: count,
            font: updateRefs.current.font,
            lineSpacing: updateRefs.current.lineSpacing
          });
        }
      });
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(root);
    editor.on('transaction', measure);
    measure();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      editor.off('transaction', measure);
    };
  }, [editor, paperHeight, zoomScale]);

  useEffect(() => {
    if (!editor) return;
    editor.chain()
      .updatePageWidth(paperWidth)
      .updatePageHeight(paperHeight)
      .updateMargins({ top: paperMarginTop, bottom: paperMarginBottom, left: paperMarginX, right: paperMarginX })
      .updatePageBreakBackground('var(--frame2)')
      .run();
    editor.view.dom.style.setProperty('--rm-page-gap-border-color', 'var(--line)');
  }, [editor, paperWidth, paperHeight, paperMarginTop, paperMarginBottom, paperMarginX]);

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
  function getPageMarkers(instance) {
    return Array.from(instance?.view?.dom?.querySelectorAll('#pages > .rm-page-break') || []);
  }
  function readPageCount(instance) {
    const markers = getPageMarkers(instance);
    return Math.max(1, markers.length || 1);
  }
  function syncManualBreakHeights(instance) {
    if (!instance?.view?.dom) return;
    const markers = getPageMarkers(instance);
    if (!markers.length) return;
    const zoom = zoomScale;
    let transaction = instance.state.tr;
    let changed = false;
    instance.state.doc.descendants((node, position) => {
      if (node.type.name !== 'pageBreak') return true;
      const dom = instance.view.nodeDOM(position);
      if (!dom?.getBoundingClientRect) return true;
      const page = folioAtPosition(instance, position);
      const boundary = markers[page - 1]?.querySelector('.breaker')?.getBoundingClientRect().top;
      if (!Number.isFinite(boundary)) return true;
      const top = dom.getBoundingClientRect().top;
      const fill = Math.max(30, Math.min(paperHeight, Math.round((boundary - top - 6) / zoom)));
      if (Math.abs(fill - (Number(node.attrs.fill) || 30)) > 3) {
        transaction = transaction.setNodeMarkup(position, undefined, { ...node.attrs, fill });
        changed = true;
      }
      return true;
    });
    if (changed) instance.view.dispatch(transaction.setMeta('addToHistory', false));
  }
  function folioAtPosition(instance, position) {
    if (!instance?.view?.dom) return 1;
    const root = instance.view.dom;
    const boundaries = Array.from(root.querySelectorAll('#pages > .rm-page-break .breaker'))
      .map(element => element.getBoundingClientRect().top)
      .filter(Number.isFinite);
    let y = 0;
    try {
      const safePosition = Math.max(0, Math.min(position, instance.state.doc.content.size));
      const rect = instance.view.coordsAtPos(safePosition);
      y = (rect.top + rect.bottom) / 2;
    } catch (_) { return 1; }
    let page = 1;
    for (const boundary of boundaries) {
      if (y > boundary + 1) page += 1;
      else break;
    }
    return Math.max(1, Math.min(page, readPageCount(instance)));
  }
  function flashPageTurn(direction) {
    setPageTurnDirection(direction);
    setTurnSequence(sequence => sequence + 1);
    setPageArrival(true);
    if (pageArrivalTimer.current) clearTimeout(pageArrivalTimer.current);
    pageArrivalTimer.current = setTimeout(() => setPageArrival(false), 920);
  }
  function jumpToFolio(targetPage, animate = true) {
    if (!editor) return;
    const markers = getPageMarkers(editor);
    const page = Math.max(1, Math.min(Number(targetPage) || 1, readPageCount(editor)));
    const marker = markers[page - 1];
    const stage = document.querySelector('.paper-stage');
    if (animate) flashPageTurn(page >= currentFolio ? 'forward' : 'backward');

    const boundaries = Array.from(editor.view.dom.querySelectorAll('#pages > .rm-page-break .breaker'))
      .map(element => element.getBoundingClientRect().top);
    const startY = page === 1 ? -Infinity : (boundaries[page - 2] ?? -Infinity);
    const endY = boundaries[page - 1] ?? Infinity;
    let cursor = null;
    editor.state.doc.descendants((node, position) => {
      if (!node.isTextblock || cursor !== null) return cursor === null;
      try {
        const rect = editor.view.coordsAtPos(position + 1);
        if (rect.top >= startY && rect.top < endY) {
          cursor = position + 1;
          return false;
        }
      } catch (_) {}
      return true;
    });

    if (cursor !== null) editor.commands.setTextSelection(cursor);
    editor.view.dom.focus({ preventScroll: true });
    setCurrentFolio(page);
    if (stage) {
      const stageRect = stage.getBoundingClientRect();
      const zoom = zoomScale;
      let anchorY = null;
      try {
        const caretRect = editor.view.coordsAtPos(cursor ?? editor.state.selection.from);
        anchorY = caretRect.top;
      } catch (_) {}
      if (anchorY === null && marker) anchorY = marker.getBoundingClientRect().top;
      if (anchorY !== null) {
        const desiredCursorTop = stageRect.top + (paperMarginTop + 34) * zoom;
        const nextTop = stage.scrollTop + (anchorY - desiredCursorTop) / zoom;
        stage.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
      }
    }
  }
  // Wait until the pagination plugin has laid out the new sheet, then move the navigator and
  // the caret onto it in a single pass. The old fixed double-frame timer could read the page
  // count before the plugin had updated, which is why New page needed a second press.
  function settleNewFolio(targetFolio, expectedPages, attempt = 0) {
    if (!editor) return;
    syncManualBreakHeights(editor);
    const measured = readPageCount(editor);
    if (measured < expectedPages && attempt < 30) {
      requestAnimationFrame(() => settleNewFolio(targetFolio, expectedPages, attempt + 1));
      return;
    }
    const target = Math.max(1, Math.min(targetFolio, measured));
    setPageCount(measured);
    setCurrentFolio(target);
    jumpToFolio(target, false);
  }
  function fitPageToViewport() {
    if (!editor) return;
    const stage = document.querySelector('.paper-stage');
    if (!stage) return;
    const availableWidth = Math.max(180, stage.clientWidth - 52);
    const availableHeight = Math.max(180, stage.clientHeight - 44);
    const scale = Math.min(availableWidth / paperWidth, availableHeight / paperHeight);
    const nextZoom = Math.max(30, Math.min(130, Math.floor(scale * 100)));
    zoomRef.current = nextZoom;
    setZoomValue(nextZoom);
    void changeLayout({ zoom: nextZoom });
    requestAnimationFrame(() => jumpToFolio(currentFolio, false));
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
    if (Object.prototype.hasOwnProperty.call(update || {}, 'zoom')) {
      const nextZoom = Math.max(30, Math.min(200, Number(update.zoom) || 100));
      zoomRef.current = nextZoom;
      setZoomValue(nextZoom);
    }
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
  function insertPageBreak(toEnd = false) {
    if (!editor) return;
    if (toEnd) editor.commands.setTextSelection(Math.max(1, editor.state.doc.content.size - 1));
    const { from, to } = editor.state.selection;
    const oldPage = folioAtPosition(editor, from);
    const marker = getPageMarkers(editor)[oldPage - 1];
    const boundary = marker?.querySelector('.breaker')?.getBoundingClientRect().top;
    const zoom = zoomScale;
    let fill = Math.max(30, paperHeight - paperMarginTop - paperMarginBottom - 100);
    try {
      const caret = editor.view.coordsAtPos(from);
      if (Number.isFinite(boundary)) fill = Math.max(30, Math.min(paperHeight, Math.round((boundary - caret.bottom - 8) / zoom)));
    } catch (_) {}
    const pagesBefore = readPageCount(editor);
    flashPageTurn('forward');
    const inserted = editor.commands.insertContentAt({ from, to }, [
      { type: 'pageBreak', attrs: { fill } },
      { type: 'paragraph' }
    ], { updateSelection: false });
    if (!inserted) {
      setFindStatus('A page break could not be inserted here. Place the cursor inside the manuscript and try again.');
      return;
    }
    const nextCursor = Math.min(from + 2, Math.max(1, editor.state.doc.content.size - 1));
    try { editor.commands.setTextSelection(nextCursor); } catch (_) {}
    editor.view.dom.focus({ preventScroll: true });
    settleNewFolio(oldPage + 1, pagesBefore + 1);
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

  const performMenuAction = async action => {
    setOpenMenu(null);
    try {
      await action();
    } catch (error) {
      setFindStatus('The command could not be completed: ' + (error?.message || String(error)));
    }
  };
  const menuGroups = [
    { label: 'File', items: [
      { label: 'Save manuscript', shortcut: 'Ctrl+S', action: () => onSaveNow?.() },
      { label: 'Export Word copy…', action: () => onExport?.() },
      { label: 'Open Chronicle…', action: () => onSnapshots?.() },
      { label: 'Print / Save as PDF', action: () => window.print() }
    ]},
    { label: 'Edit', items: [
      { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !editor.can().undo(), action: () => editor.chain().focus().undo().run() },
      { label: 'Redo', shortcut: 'Ctrl+Shift+Z', disabled: !editor.can().redo(), action: () => editor.chain().focus().redo().run() },
      { label: 'Select all', shortcut: 'Ctrl+A', action: () => editor.chain().focus().selectAll().run() },
      { label: 'Seek & Rewrite…', action: () => activateTab('find') }
    ]},
    { label: 'View', items: [
      { label: focusMode ? 'Leave Focus Mode' : 'Enter Focus Mode', action: () => setFocusMode(value => !value) },
      { label: 'Zoom out', action: () => changeLayout({ zoom: Math.max(60, Number(zoomValue || 100) - 10) }) },
      { label: 'Zoom in', action: () => changeLayout({ zoom: Math.min(200, Number(zoomValue || 100) + 10) }) },
      { label: littleScribeOn ? 'Put the Little Scribe to sleep' : 'Wake the Little Scribe', action: () => changeLayout({ littleScribe: !littleScribeOn }) },
      { label: `Call another Little Scribe (now ${littleScribeCat.name})`, action: () => changeLayout({ littleScribe: true, littleScribeCat: nextScribeCat(littleScribeCat.id).id }) },
      { label: 'Parchment & Page settings…', action: () => activateTab('layout') }
    ]},
    { label: 'Insert', items: [
      { label: 'New page break', shortcut: 'Ctrl+Enter', action: () => insertPageBreak(false) },
      { label: 'Insert blank page at end', action: () => insertPageBreak(true) },
      { label: 'Image…', action: () => insertImage() },
      { label: 'Table', action: () => insertTable() },
      { label: 'Hyperlink…', action: () => insertLink() },
      { label: 'Horizontal rule', action: () => editor.chain().focus().setHorizontalRule().run() }
    ]},
    { label: 'Format', items: [
      { label: 'Bold', shortcut: 'Ctrl+B', action: () => editor.chain().focus().toggleBold().run() },
      { label: 'Italic', shortcut: 'Ctrl+I', action: () => editor.chain().focus().toggleItalic().run() },
      { label: 'Underline', shortcut: 'Ctrl+U', action: () => editor.chain().focus().toggleUnderline().run() },
      { label: 'Align left', action: () => editor.chain().focus().setTextAlign('left').run() },
      { label: 'Center', action: () => editor.chain().focus().setTextAlign('center').run() },
      { label: 'Align right', action: () => editor.chain().focus().setTextAlign('right').run() },
      { label: 'Justify', action: () => editor.chain().focus().setTextAlign('justify').run() }
    ]},
    { label: 'Tools', items: [
      { label: 'Seek & Rewrite…', action: () => activateTab('find') },
      { label: 'Page layout…', action: () => activateTab('layout') },
      { label: 'Clear formatting', action: () => editor.chain().focus().unsetAllMarks().clearNodes().run() },
      { label: wordCount.toLocaleString() + ' words · ' + pageCount + ' pages', disabled: true, action: () => {} }
    ]}
  ];

  return (
    <div className={`document-workspace ${focusMode ? 'focus-mode' : ''}`}>
      <div className="document-toolbar-wrap">
        <div className="document-topline">
          <div className="doc-crumb">THE SCRIPTORIUM <span>☿</span> {doc.docType || 'MANUSCRIPT'}</div>
          <div className="doc-save-indicator"><span className={`save-led ${saveStatus === 'saving' ? 'saving' : saveStatus === 'error' ? 'error' : ''}`} />{saveStatus === 'saving' ? 'Inscribing your words…' : saveStatus === 'protected' ? 'A recovery copy is safe · Word file updating' : saveStatus === 'error' ? 'Save needs attention' : 'Inscribed safely on this device'}</div>
        </div>
        <div className="editor-menubar" role="menubar" aria-label="Manuscript commands" ref={menuRootRef}>
          {menuGroups.map(group => (
            <div className="editor-menu-group" key={group.label}>
              <button
                type="button"
                className={`editor-menu-trigger ${openMenu === group.label ? 'active' : ''}`}
                aria-haspopup="menu"
                aria-expanded={openMenu === group.label}
                onClick={() => setOpenMenu(current => current === group.label ? null : group.label)}
              >
                {group.label}
              </button>
              {openMenu === group.label && (
                <div className="editor-menu-popover" role="menu" aria-label={group.label}>
                  {group.items.map((item, index) => (
                    <button
                      type="button"
                      role="menuitem"
                      className="editor-menu-item"
                      key={group.label + '-' + index}
                      disabled={Boolean(item.disabled)}
                      onClick={() => performMenuAction(item.action)}
                    >
                      <span>{item.label}</span>
                      {item.shortcut && <small>{item.shortcut}</small>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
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
        <div className="ribbon-tools-area">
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
        <div className="little-scribe-dock">
          <LittleScribe ref={scribeRef} enabled={littleScribeOn} catId={littleScribeCat.id} />
        </div>
        </div>
      </div>
      <div className="folio-navigator">
        <FolioConstellation />
        <div className="folio-navigator-main" onMouseDown={event => { if (event.target.closest('button')) event.preventDefault(); }}>
          <span className="folio-navigator-kicker"><span>✧</span> THE MANUSCRIPT</span>
          <button type="button" disabled={currentFolio <= 1} onClick={() => jumpToFolio(currentFolio - 1)} title="Go to the previous page">‹ Previous</button>
          <strong>Page {String(currentFolio).padStart(2, '0')} <small>of {String(pageCount).padStart(2, '0')}</small></strong>
          <button type="button" disabled={currentFolio >= pageCount} onClick={() => jumpToFolio(currentFolio + 1)} title="Go to the next page">Next ›</button>
          <button type="button" className="folio-new-button" onClick={() => insertPageBreak(false)} title="Insert a blank page at the cursor">＋ Insert blank page</button>
        </div>
        <div className="folio-navigator-tools">
          <button type="button" onClick={() => setFocusMode(value => !value)} title={focusMode ? 'Leave focus mode' : 'Enter focus mode'}>{focusMode ? '◉ Focus off' : '◌ Focus'}</button>
          <button type="button" className="folio-fit-button" onClick={fitPageToViewport} title="Fit the entire page into the writing viewport">⤢ Fit page</button>
          <button type="button" onClick={() => changeLayout({ zoom: Math.max(30, Number(zoomValue || 100) - 10) })} title="Zoom out">−</button>
          <span>{zoomValue}%</span>
          <button type="button" onClick={() => changeLayout({ zoom: Math.min(200, Number(zoomValue || 100) + 10) })} title="Zoom in">＋</button>
        </div>
      </div>
      <div className={`paper-stage ${pageArrival ? 'page-turning ' + pageTurnDirection : ''}`} style={{
        '--user-zoom': zoomScale,
        '--paper-page-width': `${paperWidth}px`,
        '--paper-page-height': `${paperHeight}px`
      }}>
        {pageArrival && <div className={"page-turn-overlay " + pageTurnDirection} key={turnSequence} aria-hidden="true"><div className="page-turn-sheet"><div className="page-turn-front" /><div className="page-turn-back" /></div></div>}
        <div className="paper-zoom-frame" style={{
          '--paper-page-width': `${paperWidth}px`,
          '--user-zoom': zoomScale,
          '--paper-content-height': `${paperContentHeight}px`,
          width: `${Math.ceil(paperWidth * zoomScale)}px`,
          height: `${Math.ceil(paperContentHeight * zoomScale)}px`
        }}>
          <div ref={paperSurfaceRef} className="paper-surface" style={{
            '--paper-font': `'${font}', 'Segoe Script', 'Monotype Corsiva', Georgia, cursive`,
            '--paper-size': `${fontSize}pt`,
            '--paper-line': preferences.lineSpacing || 1.55,
            '--paper-page-width': `${paperWidth}px`,
            '--paper-page-height': `${paperHeight}px`,
            '--paper-padding-x': `${paperMarginX}px`,
            '--paper-padding-top': `${paperMarginTop}px`,
            '--paper-padding-bottom': `${paperMarginBottom}px`,
            '--user-zoom': zoomScale
          }}>
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
      <div className="editor-statusbar"><span>{wordCount.toLocaleString()} words</span><span>{(editor.getText() || '').length.toLocaleString()} characters</span><span>Page {currentFolio} of {pageCount}</span><span>Zoom: {zoomValue}%</span><span>Page size: {preferences.pageSize || 'A4'}</span></div>
      {showLinkDialog && <div className="editor-tool-backdrop" onMouseDown={event => event.target === event.currentTarget && setShowLinkDialog(false)}><section className="editor-tool-dialog"><small>THE SCRIBAL EMBELLISHMENTS</small><h3>Bind a reference to these words</h3><label className="field-label">LINK ADDRESS<input autoFocus value={linkValue} onChange={event => setLinkValue(event.target.value)} onKeyDown={event => event.key === 'Enter' && applyLink()} placeholder="https://…" /></label><div className="editor-tool-actions"><button className="ghost-btn" onClick={() => setShowLinkDialog(false)}>Cancel</button><button className="primary-btn" onClick={applyLink}>Set link</button></div></section></div>}
    </div>
  );
}
