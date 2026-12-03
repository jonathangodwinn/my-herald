import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import heraldLogoUrl from '../assets/my-herald-logo.png';
import ManuscriptEditor from './components/ManuscriptEditor.jsx';
import ApolloStand from './components/ApolloStand.jsx';
import ApolloMini from './components/ApolloMini.jsx';
import CurrentProjectPanel from './components/CurrentProjectPanel.jsx';
import Auditorium from './components/Auditorium.jsx';
import { createSerialTaskQueue } from './utils/serialTaskQueue.js';

const TYPES = ['Manuscript', 'Poetry', 'Short Story', 'Scene', 'Worldbuilding', 'Character Notes', 'Journal', 'Fragment', 'Research', 'Essay'];
const THEMES = [
  { id: 'hearth', label: 'The Scriptorium', frame: '#0c1728', paper: '#f2e3c7', gold: '#d7aa5e', swatch: 'linear-gradient(135deg,#0c1728 48%,#f2e3c7 48%)' },
  { id: 'moonlit', label: 'Moonlit Athenaeum', frame: '#0c1729', paper: '#e8edf3', gold: '#c1d3e8', swatch: 'linear-gradient(135deg,#0c1729 48%,#e8edf3 48%)' },
  { id: 'burgundy', label: 'Burgundy', frame: '#1d111b', paper: '#f3e4dc', gold: '#e0b27c', swatch: 'linear-gradient(135deg,#1d111b 48%,#f3e4dc 48%)' },
  { id: 'forest', label: 'Forest', frame: '#0f211a', paper: '#e9e6d2', gold: '#c2b77a', swatch: 'linear-gradient(135deg,#0f211a 48%,#e9e6d2 48%)' },
  { id: 'ink', label: 'Obsidian & Copper', frame: '#11171e', paper: '#ece5d8', gold: '#c8a77b', swatch: 'linear-gradient(135deg,#11171e 48%,#ece5d8 48%)' },
  { id: 'amethyst', label: 'Arcane', frame: '#191225', paper: '#f0e8f4', gold: '#d1b1e5', swatch: 'linear-gradient(135deg,#191225 48%,#f0e8f4 48%)' },
  { id: 'sapphire', label: 'Aurora', frame: '#0d1d2e', paper: '#e6edf2', gold: '#d0b77c', swatch: 'linear-gradient(135deg,#0d1d2e 48%,#e6edf2 48%)' },
  { id: 'ivory', label: 'Ivory & Olive', frame: '#e2d6c1', paper: '#fffaf0', gold: '#91672f', swatch: 'linear-gradient(135deg,#e2d6c1 48%,#fffaf0 48%)' }
];

const THEME_META = {
  hearth: { sigil: '✦', description: 'Honeyed vellum · candlelit margins' },
  moonlit: { sigil: '☾', description: 'Frosted vellum · silver moonlight' },
  burgundy: { sigil: '❧', description: 'Rose parchment · oxblood velvet' },
  forest: { sigil: '❦', description: 'Sage paper · botanical engraving' },
  ink: { sigil: '✒', description: 'Ivory stock · graphite and copper' },
  amethyst: { sigil: '✧', description: 'Lilac vellum · violet constellations' },
  sapphire: { sigil: '✦', description: 'Glacier paper · aurora-lit margins' },
  ivory: { sigil: '❧', description: 'Sunlit cotton paper · olive engraving' }
};
const FONT_OPTIONS = ['Segoe Script', 'Monotype Corsiva', 'Allura', 'Caveat', 'Alegreya', 'Cormorant Garamond', 'EB Garamond', 'Garamond', 'Palatino Linotype', 'Book Antiqua', 'Georgia', 'Times New Roman', 'Arial', 'Courier New'];
const ICONS = { Projects: '✧', 'Independent Writing': '❧', 'Research & Notes': '⌕', 'Poetry': '❧', 'Short Stories': '✦', Fragments: '✒', Journal: '◷' };

function collectDocuments(nodes, output = []) {
  for (const item of nodes || []) {
    if (item.kind === 'document') output.push(item);
    if (item.kind === 'folder') collectDocuments(item.children, output);
  }
  return output;
}
function findNode(nodes, relativePath) {
  for (const item of nodes || []) {
    if (item.relativePath === relativePath) return item;
    if (item.kind === 'folder') {
      const found = findNode(item.children, relativePath);
      if (found) return found;
    }
  }
  return null;
}
function getParent(relativePath) {
  const parts = String(relativePath || '').split('/');
  parts.pop();
  return parts.join('/');
}
function getBaseName(relativePath) {
  const part = String(relativePath || '').split('/').pop() || '';
  return part.replace(/\.docx$/i, '');
}
function wordCount(text) { return (String(text || '').trim().match(/\S+/g) || []).length; }
function pageCountFromJson(json) {
  let breaks = 0;
  const visit = node => { if (!node) return; if (node.type === 'pageBreak') breaks += 1; (node.content || []).forEach(visit); };
  visit(json);
  return breaks + 1;
}
function formatClock(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
function formatDate(value) {
  if (!value) return 'Just now';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function getRelativeLabel(path) {
  return String(path || '').replaceAll('/', '  /  ').replace(/\.docx$/i, '');
}

function Icon({ children, className = '' }) { return <span className={`icon-glyph ${className}`} aria-hidden="true">{children}</span>; }
function BookGlyph({ className = '' }) {
  return <svg className={`book-glyph ${className}`} viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M2.5 3.5c3.7-1.6 7-1.1 9.5 1.1v12.1c-2.6-2.1-5.8-2.7-9.5-1.1z" />
    <path d="M21.5 3.5c-3.7-1.6-7-1.1-9.5 1.1v12.1c2.6-2.1 5.8-2.7 9.5-1.1z" />
    <path d="M12 4.6v12.2M4.8 6.4c2-.6 4-.2 5.4.7M19.2 6.4c-2-.6-4-.2-5.4.7" />
  </svg>;
}

function Starfield() {
  const stars = useMemo(() => Array.from({ length: 64 }, (_, i) => ({
    id: i, left: Math.random() * 100, top: Math.random() * 100,
    size: 5 + Math.random() * 11, delay: Math.random() * 14,
    opacity: 0.18 + Math.random() * 0.48,
    glyph: Math.random() > 0.8 ? '✦' : Math.random() > 0.46 ? '✧' : '·'
  })), []);
  return <div className="random-starfield" aria-hidden="true">
    <img className="crossroads-night-art" src="./crossroads-night.webp" alt="" />
    <div className="crossroads-night-shade" />
    <svg className="crossroads-constellations" viewBox="0 0 1200 800" preserveAspectRatio="none">
      <g><path d="M80 190 L154 130 L224 171 L304 85 L382 143 L466 94 L550 160"/><path d="M154 130 L179 252 L224 171 L267 283 L382 143"/><path d="M720 170 L796 112 L872 162 L951 76 L1041 142 L1120 98"/><path d="M796 112 L826 248 L872 162 L921 294 L1041 142"/></g>
      <g><circle cx="154" cy="130" r="3"/><circle cx="304" cy="85" r="3"/><circle cx="466" cy="94" r="3"/><circle cx="796" cy="112" r="3"/><circle cx="951" cy="76" r="3"/><circle cx="1120" cy="98" r="3"/></g>
    </svg>
    <span className="crossroads-meteor meteor-one" /><span className="crossroads-meteor meteor-two" />
    {stars.map(star => <span className="sky-star" key={star.id} style={{ left: star.left + '%', top: star.top + '%', fontSize: star.size + 'px', opacity: star.opacity, animationDelay: star.delay + 's' }}>{star.glyph}</span>)}
  </div>;
}

function TreeBranch({ node, depth = 0, activePath, expanded, onToggle, onOpen, onContext }) {
  const isActive = activePath === node.relativePath;
  const isExpanded = expanded.has(node.relativePath);
  return (
    <div className="tree-branch">
      <div className={`tree-row ${isActive ? 'active' : ''}`} style={{ '--depth': depth }}>
        {node.kind === 'folder' && <button className="tree-caret" onClick={() => onToggle(node.relativePath)} aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}>{isExpanded ? '⌄' : '›'}</button>}
        <button className="tree-name" onClick={() => onOpen(node)}>
          <Icon>{node.kind === 'folder' ? (node.folderType === 'project' ? '✧' : '▰') : '▤'}</Icon>
          <span>{node.name}</span>
          {node.kind === 'document' && node.starred && <span className="tree-star">✦</span>}
        </button>
        <button className="tree-more" onClick={() => onContext(node)} title="More actions">···</button>
      </div>
      {node.kind === 'folder' && isExpanded && node.children?.length > 0 && (
        <div className="tree-children">
          {node.children.map(child => <TreeBranch key={child.relativePath} node={child} depth={depth + 1} activePath={activePath} expanded={expanded} onToggle={onToggle} onOpen={onOpen} onContext={onContext} />)}
        </div>
      )}
    </div>
  );
}

function Modal({ title, subtitle, children, onClose, footer }) {
  return (
    <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <section className="modal-card">
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        <div className="modal-kicker">THE SCRIPTORIUM</div>
        <h2>{title}</h2>
        {subtitle && <p className="modal-subtitle">{subtitle}</p>}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </section>
    </div>
  );
}

class EditorErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('My Herald manuscript editor failed to render:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <section className="editor-error-state" role="alert" aria-live="assertive">
          <div className="editor-error-sigil">☿</div>
          <small>THE SCRIPTORIUM NEEDS ATTENTION</small>
          <h2>This manuscript could not be opened.</h2>
          <p>The editor stopped before this page could be displayed. Your local Word file has not been deleted. Unsaved changes may still need recovery.</p>
          <details>
            <summary>Technical details</summary>
            <pre>{this.state.error?.message || String(this.state.error)}</pre>
          </details>
          <button className="primary-btn" type="button" onClick={this.props.onReturn}>Return to the Scriptorium</button>
        </section>
      );
    }
    return this.props.children;
  }
}

function App() {
  const [tree, setTree] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [appVersion, setAppVersion] = useState('0.8.6');
  const [isClosing, setIsClosing] = useState(false);
  const [libraryRoot, setLibraryRoot] = useState('');
  const [preferences, setPreferences] = useState({ theme: 'hearth', defaultFont: 'Segoe Script', fontSize: 13, lineSpacing: 1.55, pageSize: 'A4', margins: 'standard', zoom: 100, discordClientId: '', discordAssetKey: 'herald', apolloTracks: [] });
  const [apolloTracks, setApolloTracks] = useState([]);
  const [apolloPlayback, setApolloPlayback] = useState({ playing: false, trackName: '', currentTime: 0, duration: 0 });
  const [apolloControls, setApolloControls] = useState(null);
  const exposeApolloControls = useCallback(controls => setApolloControls(() => controls), []);
  const updateApolloPlayback = useCallback(playback => setApolloPlayback(prev => ({ ...prev, ...playback })), []);
  const [readerFile, setReaderFile] = useState(null);
  const [readerSources, setReaderSources] = useState([]);
  const [activeFolder, setActiveFolder] = useState(null);
  const [activeDoc, setActiveDoc] = useState(null);
  const [view, setView] = useState('home');
  const [expanded, setExpanded] = useState(new Set(['Projects', 'Independent Writing']));
  const [saveStatus, setSaveStatus] = useState('saved');
  const [discordStatus, setDiscordStatus] = useState({ state: 'checking', message: 'Checking Discord connection…', configured: false });
  const [modal, setModal] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [moveDestination, setMoveDestination] = useState('');
  const [form, setForm] = useState({ name: '', description: '', type: 'Manuscript', parentRelative: '' });
  const [settingsDraft, setSettingsDraft] = useState(preferences);
  const [snapshotItems, setSnapshotItems] = useState([]);
  const [trashItems, setTrashItems] = useState([]);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const saveTimer = useRef(null);
  const draftTimer = useRef(null);
  const latestPayload = useRef(null);
  const saveInFlightRef = useRef(null);
  const savePayloadRef = useRef(null);
  const activeDocRef = useRef(null);
  const closeListenerRef = useRef(null);
  const toastTimer = useRef(null);
  const persistenceQueue = useMemo(() => createSerialTaskQueue(), []);

  const allDocs = useMemo(() => collectDocuments(tree), [tree]);
  const filteredDocs = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return allDocs;
    return allDocs.filter(item => `${item.name} ${item.relativePath} ${item.docType}`.toLowerCase().includes(needle));
  }, [allDocs, search]);

  const showToast = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2800);
  }, []);
  const askConfirmation = useCallback(dialog => setConfirmation(dialog), []);
  const resolveConfirmation = async accept => {
    const pending = confirmation;
    setConfirmation(null);
    const action = accept ? pending?.onConfirm : pending?.onCancel;
    if (action) await action();
  };

  const refreshTree = useCallback(async () => {
    const startup = await window.herald.getStartup();
    setTree(startup.tree || []);
    setLibraryRoot(startup.libraryRoot || '');
    setPreferences(prev => ({ ...prev, ...(startup.preferences || {}) }));
    setApolloTracks(startup.preferences?.apolloTracks || []);
    setReaderSources(startup.preferences?.auditoriumSources || []);
  }, []);

  useEffect(() => {
    let splashTimer;
    const removeFullscreenListener = window.herald.onFullscreenChanged(setIsFullscreen);
    window.herald.getFullscreen().then(setIsFullscreen).catch(() => {});
    window.herald.getAppVersion().then(setAppVersion).catch(() => {});
    refreshTree()
      .catch(error => showToast(`Could not load library: ${error.message}`))
      .finally(() => { splashTimer = window.setTimeout(() => setIsLoading(false), 520); });
    closeListenerRef.current = window.herald.onCloseRequested(async () => {
      setIsClosing(true);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (draftTimer.current) clearTimeout(draftTimer.current);
      saveTimer.current = null;
      draftTimer.current = null;

      try {
        // Save the newest renderer payload, not the version captured when this listener mounted.
        // If another edit lands while a save is in flight, make one more pass for that payload.
        let attempts = 0;
        while (latestPayload.current && attempts < 4) {
          const payload = latestPayload.current;
          const saveLatest = savePayloadRef.current;
          attempts += 1;
          const saved = saveLatest ? await saveLatest(payload, true) : false;
          if (!saved) break;
        }

        // If a Word save failed or edits kept arriving, leave the newest recovery copy on disk.
        if (latestPayload.current) {
          const recoveryPayload = latestPayload.current;
          await persistenceQueue.enqueue(() => window.herald.autosaveDraft(recoveryPayload));
        }
        if (saveInFlightRef.current) {
          await saveInFlightRef.current.promise.catch(() => false);
        }
      } catch (error) {
        console.error('Final Word save failed; preserving the recovery draft.', error);
        const recoveryPayload = latestPayload.current;
        if (recoveryPayload) {
          try {
            await persistenceQueue.enqueue(() => window.herald.autosaveDraft(recoveryPayload));
          } catch (recoveryError) {
            console.error('Final recovery draft failed.', recoveryError);
          }
        }
      } finally {
        try {
          // Do not release the Electron window while a draft or DOCX write is still queued.
          await persistenceQueue.whenIdle();
          await window.herald.confirmClose();
        } catch (error) {
          console.error('The writing room could not acknowledge shutdown:', error);
        }
      }
    });
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (draftTimer.current) clearTimeout(draftTimer.current);
      if (closeListenerRef.current) closeListenerRef.current();
      if (splashTimer) window.clearTimeout(splashTimer);
      removeFullscreenListener?.();
    };
  }, [refreshTree, showToast, persistenceQueue]);

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme || 'hearth';
    document.documentElement.style.setProperty('--user-font-size', `${preferences.fontSize || 12}pt`);
    document.documentElement.style.setProperty('--user-line-height', String(preferences.lineSpacing || 1.55));
    document.documentElement.style.setProperty('--user-zoom', String((preferences.zoom || 100) / 100));
  }, [preferences]);

  useEffect(() => {
    let mounted = true;
    const applyStatus = status => {
      if (mounted && status) setDiscordStatus(status);
    };
    window.herald.getDiscordStatus().then(applyStatus).catch(() => {
      applyStatus({ state: 'unknown', message: 'Discord connection status is unavailable.', configured: Boolean(preferences.discordClientId) });
    });
    const unsubscribe = window.herald.onDiscordStatusChanged(applyStatus);
    return () => { mounted = false; unsubscribe?.(); };
  }, []);

  useEffect(() => {
    if (activeDoc) {
      window.herald.discordUpdate({
        active: true,
        relativePath: activeDoc.relativePath,
        title: activeDoc.title,
        docType: activeDoc.docType || 'Manuscript',
        project: activeDoc.relativePath.split('/').slice(0, -1).join(' / '),
        wordCount: activeDoc.wordCount || 0,
        pages: activeDoc.pageCount || 1
      }).catch(() => {});
    } else {
      window.herald.discordUpdate({ active: false }).catch(() => {});
    }
  }, [activeDoc?.relativePath, activeDoc?.title, activeDoc?.docType, activeDoc?.wordCount, activeDoc?.pageCount]);

  const setOpenFolder = async (node) => {
    if (activeDoc && !(await flushPending())) {
      showToast('This page could not be saved. Keep it open and try again.');
      return;
    }
    setActiveFolder(node);
    setActiveDoc(null);
    setView('folder');
  };

  const openDocumentResult = (node, result, useExternal) => {
    const contentJson = useExternal ? result.tiptapJson : result.meta?.tiptapJson;
    const html = useExternal ? result.html : result.meta?.html;
    const doc = {
      relativePath: node.relativePath,
      title: result.title || node.name,
      docType: result.docType || node.docType,
      html: html || '<p></p>',
      tiptapJson: contentJson || null,
      meta: result.meta || {},
      starred: Boolean(result.meta?.starred),
      wordCount: result.meta?.wordCount || node.wordCount || 0,
      pageCount: Math.max(1, Number(result.meta?.pageCount || pageCountFromJson(contentJson)))
    };
    activeDocRef.current = doc;
    latestPayload.current = null;
    setActiveDoc(doc);
    setActiveFolder(findNode(tree, getParent(node.relativePath)));
    setView('editor');
    setSaveStatus('saved');
  };

  const openNode = async (node, force = false) => {
    if (!force && node.kind === 'document' && activeDoc?.relativePath === node.relativePath) return;
    if (activeDoc && activeDoc.relativePath !== node.relativePath && !(await flushPending())) {
      showToast('This page could not be saved. It is still open.');
      return;
    }
    if (node.kind === 'folder') {
      setActiveFolder(node);
      setActiveDoc(null);
      setView('folder');
      if (!expanded.has(node.relativePath)) setExpanded(prev => new Set([...prev, node.relativePath]));
      return;
    }
    try {
      const result = await window.herald.readDocument(node.relativePath);
      if (result.externalChange && result.meta?.tiptapJson) {
        askConfirmation({
          title: 'A newer copy has arrived',
          description: 'This Word file has changed outside My Herald. Choose which version should be opened. The other version will remain on your device.',
          confirmLabel: 'Load the newer Word copy',
          cancelLabel: 'Keep the My Herald version',
          onConfirm: () => openDocumentResult(node, result, true),
          onCancel: () => openDocumentResult(node, result, false)
        });
        return;
      }
      openDocumentResult(node, result, true);
    } catch (error) {
      showToast(`Could not open document: ${error.message}`);
    }
  };

  const savePayload = useCallback(async (payload, quiet = false) => {
    if (!payload?.relativePath) return true;

    // Reuse the same save when a close request arrives during an autosave.
    const current = saveInFlightRef.current;
    if (current) {
      if (current.payload === payload) return current.promise;
      await current.promise.catch(() => false);
      if (saveInFlightRef.current === current) saveInFlightRef.current = null;
      return savePayload(payload, quiet);
    }

    // A queued draft is already safe, but a timer that has not fired should not write
    // an older copy after this DOCX save completes.
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = null;

    const promise = persistenceQueue.enqueue(async () => {
      try {
        setSaveStatus('saving');
        const result = await window.herald.saveDocument(payload);
        if (latestPayload.current === payload) {
          latestPayload.current = null;
          setSaveStatus('saved');
        } else {
          setSaveStatus('saving');
        }
        if (result.tree) {
          setTree(result.tree);
          if (activeFolder) setActiveFolder(findNode(result.tree, activeFolder.relativePath));
        } else await refreshTree();
        if (!quiet) showToast('Saved to your My Herald library.');
        return true;
      } catch (error) {
        setSaveStatus('error');
        if (!quiet) showToast(`Save failed: ${error.message}. A recovery copy is being kept.`);
        return false;
      }
    });

    saveInFlightRef.current = { payload, promise };
    try {
      return await promise;
    } finally {
      if (saveInFlightRef.current?.promise === promise) saveInFlightRef.current = null;
    }
  }, [refreshTree, showToast, activeFolder, persistenceQueue]);

  savePayloadRef.current = savePayload;

  const flushPending = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (draftTimer.current) clearTimeout(draftTimer.current);
    let attempts = 0;
    while (latestPayload.current && attempts < 4) {
      const payload = latestPayload.current;
      const saved = await savePayload(payload, true);
      if (!saved) return false;
      attempts += 1;
      if (latestPayload.current === payload) latestPayload.current = null;
    }
    return !latestPayload.current;
  }, [savePayload]);

  const onEditorChange = useCallback((content) => {
    if (!activeDoc) return;
    const payload = {
      relativePath: activeDoc.relativePath,
      title: activeDoc.title,
      docType: activeDoc.docType,
      html: content.html,
      tiptapJson: content.tiptapJson,
      wordCount: content.wordCount,
      pageCount: Math.max(1, Number(content.pageCount || pageCountFromJson(content.tiptapJson))),
      font: content.font || activeDoc.meta?.font || preferences.defaultFont,
      lineSpacing: content.lineSpacing || preferences.lineSpacing,
      starred: activeDoc.starred
    };
    latestPayload.current = payload;
    setSaveStatus('saving');
    setActiveDoc(prev => prev ? ({ ...prev, wordCount: content.wordCount, pageCount: payload.pageCount, meta: { ...(prev.meta || {}), font: payload.font, pageCount: payload.pageCount } }) : prev);
    clearTimeout(draftTimer.current);
    clearTimeout(saveTimer.current);
    draftTimer.current = setTimeout(() => {
      draftTimer.current = null;
      persistenceQueue.enqueue(() => window.herald.autosaveDraft(payload))
        .then(() => {
          if (latestPayload.current === payload && !saveInFlightRef.current) setSaveStatus('protected');
        })
        .catch(error => {
          setSaveStatus('error');
          showToast(`Recovery save failed: ${error.message}`);
        });
    }, 650);
    saveTimer.current = setTimeout(() => savePayload(latestPayload.current || payload, true), 5000);
  }, [activeDoc, preferences.defaultFont, preferences.lineSpacing, savePayload, showToast, persistenceQueue]);

  const deleteActiveDocument = async () => {
    if (!activeDoc) return;
    const target = activeDoc;
    askConfirmation({
      title: 'Send this manuscript away?',
      description: `“${target.title || 'Untitled writing'}” will be placed in the Lost & Found. Its Word file and saved history travel with it, and you may restore it later.`,
      confirmLabel: 'Send to the Lost & Found',
      onConfirm: async () => {
        if (!(await flushPending())) { showToast('The latest words could not be saved, so nothing was removed.'); return; }
        try {
          const result = await window.herald.trashItem(target.relativePath);
          setTree(result.tree || []); setActiveDoc(null); activeDocRef.current = null; latestPayload.current = null;
          if (activeFolder) {
            const refreshedFolder = findNode(result.tree || [], activeFolder.relativePath);
            setActiveFolder(refreshedFolder); setView(refreshedFolder ? 'folder' : 'home');
          } else { setActiveFolder(null); setView('home'); }
          showToast('The manuscript has been entrusted to the Lost & Found.');
        } catch (error) { showToast(`Could not move this manuscript: ${error.message}`); }
      }
    });
  };

  const saveNow = async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (draftTimer.current) clearTimeout(draftTimer.current);
    if (!latestPayload.current) {
      showToast('Everything is already saved.');
      return;
    }
    await savePayload(latestPayload.current, false);
  };

  const renameActiveDocument = async (newTitle) => {
    if (!activeDoc) return;
    const clean = newTitle.trim();
    if (!clean || clean === activeDoc.title) return;
    if (!(await flushPending())) {
      showToast('Save failed. The document was not renamed.');
      return;
    }
    try {
      const result = await window.herald.renameItem({ relativePath: activeDoc.relativePath, newName: clean });
      const renamed = { ...activeDoc, relativePath: result.relativePath, title: clean };
      setActiveDoc(renamed);
      activeDocRef.current = renamed;
      if (latestPayload.current) latestPayload.current = { ...latestPayload.current, relativePath: result.relativePath, title: clean };
      await refreshTree();
      showToast('Document renamed.');
    } catch (error) { showToast(error.message); }
  };

  const newProject = () => {
    setForm({ name: '', description: '', type: 'Manuscript', parentRelative: 'Projects' });
    setModal('project');
  };
  const newFolder = (parentRelative = activeFolder?.relativePath || '') => {
    setForm({ name: '', description: '', type: 'Folder', parentRelative });
    setModal('folder');
  };
  const newDocument = (parentRelative = activeFolder?.relativePath || '') => {
    setForm({ name: '', description: '', type: 'Manuscript', parentRelative });
    setModal('document');
  };

  const submitCreate = async () => {
    if (activeDoc && !(await flushPending())) {
      showToast('Save failed. Your current manuscript remains open.');
      return;
    }
    const name = form.name.trim();
    if (!name) return showToast('Please give it a name.');
    try {
      if (modal === 'project' || modal === 'folder') {
        const result = await window.herald.createFolder({ parentRelative: form.parentRelative, name, description: form.description, folderType: modal === 'project' ? 'project' : 'folder' });
        setTree(result.tree || []);
        const node = findNode(result.tree, result.relativePath);
        setActiveFolder(node);
        setActiveDoc(null);
        setView('folder');
        setExpanded(prev => new Set([...prev, form.parentRelative, result.relativePath]));
        showToast(modal === 'project' ? 'Project created.' : 'Folder created.');
      } else {
        const result = await window.herald.createDocument({ parentRelative: form.parentRelative, title: name, docType: form.type, font: preferences.defaultFont });
        setTree(result.tree || []);
        await openNode({ kind: 'document', relativePath: result.relativePath, name, docType: form.type });
        showToast('A new writing is ready.');
      }
      setModal(null);
    } catch (error) { showToast(error.message); }
  };

  const doImport = async () => {
    try {
      const result = await window.herald.importDocx(activeFolder?.relativePath || '');
      if (result) {
        setTree(result.tree || []);
        await openNode({ kind: 'document', relativePath: result.relativePath, name: getBaseName(result.relativePath), docType: 'Manuscript' });
        showToast('Word document imported.');
      }
    } catch (error) { showToast(error.message); }
  };

  const exportCopy = async () => {
    if (!activeDoc) return;
    if (!(await flushPending())) {
      showToast('Save failed. Export was cancelled to protect the latest writing.');
      return;
    }
    const destination = await window.herald.exportCopy({ relativePath: activeDoc.relativePath });
    if (destination) showToast('Word copy exported.');
  };

  const showHistory = async () => {
    if (!activeDoc) return;
    const items = await window.herald.listSnapshots(activeDoc.relativePath);
    setSnapshotItems(items);
    setModal('history');
  };
  const restoreHistory = async (snapshotName) => {
    const target = activeDoc;
    askConfirmation({
      title: 'Return to an earlier chapter?',
      description: 'My Herald will preserve the current manuscript in the Chronicle before restoring the selected version.',
      confirmLabel: 'Restore this version',
      onConfirm: async () => {
        try {
          if (!(await flushPending())) { showToast('Save the current version before restoring an older one.'); return; }
          await window.herald.restoreSnapshot({ relativePath: target.relativePath, snapshotName });
          const node = findNode(tree, target.relativePath) || { ...target, kind: 'document' };
          await openNode(node, true); setModal(null); showToast('The earlier version has been restored.');
        } catch (error) { showToast(error.message); }
      }
    });
  };

  const handleContext = (node) => {
    setForm({ name: node.name, description: '', type: node.docType || 'Manuscript', parentRelative: node.relativePath });
    setModal('context');
    setContextNode(node);
  };
  const [contextNode, setContextNode] = useState(null);
  const contextAction = async (action) => {
    if (!contextNode) return;
    const node = contextNode;
    const pathContains = value => value === node.relativePath || value?.startsWith(`${node.relativePath}/`);
    if (['rename', 'move', 'delete'].includes(action) && activeDoc && pathContains(activeDoc.relativePath)) {
      if (!(await flushPending())) { showToast('The current manuscript could not be secured. The action was cancelled.'); return; }
    }
    if (action === 'rename') { setRenameValue(node.name); setModal('rename-item'); return; }
    if (action === 'move') { setMoveDestination(getParent(node.relativePath)); setModal('move-item'); return; }
    if (action === 'delete') {
      setModal(null);
      askConfirmation({
        title: 'Send this shelf away?',
        description: `“${node.name}” and everything kept inside it will be moved to the Lost & Found. You can call it back later.`,
        confirmLabel: 'Send to the Lost & Found',
        onConfirm: async () => {
          try {
            const result = await window.herald.trashItem(node.relativePath);
            if (activeDoc && pathContains(activeDoc.relativePath)) { setActiveDoc(null); activeDocRef.current = null; latestPayload.current = null; }
            if (activeFolder && pathContains(activeFolder.relativePath)) { setActiveFolder(null); setView('home'); }
            setTree(result.tree || []); showToast('The shelf has been entrusted to the Lost & Found.');
          } catch (error) { showToast(error.message); }
          setContextNode(null);
        }
      });
      return;
    }
    try {
      if (action === 'open') await window.herald.revealItem(node.relativePath);
      else if (action === 'new-subfolder') { setModal(null); setContextNode(null); newFolder(node.relativePath); return; }
      else if (action === 'new-chapter') { setModal(null); setContextNode(null); newDocument(node.relativePath); return; }
      setModal(null); setContextNode(null);
    } catch (error) { showToast(error.message); }
  };

  const performContextRename = async () => {
    if (!contextNode || !renameValue.trim()) return;
    const node = contextNode;
    const cleanName = renameValue.trim();
    try {
      const result = await window.herald.renameItem({ relativePath: node.relativePath, newName: cleanName });
      const remapPath = value => value === node.relativePath ? result.relativePath : value?.startsWith(`${node.relativePath}/`) ? `${result.relativePath}${value.slice(node.relativePath.length)}` : value;
      if (activeDoc && remapPath(activeDoc.relativePath) !== activeDoc.relativePath) {
        const nextPath = remapPath(activeDoc.relativePath);
        setActiveDoc(prev => ({ ...prev, relativePath: nextPath, ...(prev.relativePath === node.relativePath && prev.kind !== 'folder' ? { title: cleanName } : {}) }));
        activeDocRef.current = { ...activeDoc, relativePath: nextPath };
        if (latestPayload.current) latestPayload.current = { ...latestPayload.current, relativePath: remapPath(latestPayload.current.relativePath), ...(latestPayload.current.relativePath === node.relativePath ? { title: cleanName } : {}) };
      }
      if (activeFolder && remapPath(activeFolder.relativePath) !== activeFolder.relativePath) setActiveFolder(findNode(result.tree, remapPath(activeFolder.relativePath)));
      setTree(result.tree || []); setModal(null); setContextNode(null); showToast('The name has been inscribed.');
    } catch (error) { showToast(error.message); }
  };

  const performContextMove = async () => {
    if (!contextNode) return;
    const node = contextNode;
    const destination = moveDestination || '';
    if (node.kind === 'folder' && (destination === node.relativePath || destination.startsWith(`${node.relativePath}/`))) { showToast('A shelf cannot be placed inside itself or one of its descendants.'); return; }
    if (destination === getParent(node.relativePath)) { showToast('This writing already rests on that shelf.'); return; }
    if (activeDoc && (activeDoc.relativePath === node.relativePath || activeDoc.relativePath.startsWith(`${node.relativePath}/`))) {
      if (!(await flushPending())) { showToast('The manuscript could not be secured. Nothing was moved.'); return; }
    }
    try {
      const result = await window.herald.moveItem({ relativePath: node.relativePath, destinationRelative: destination });
      const remapPath = value => value === node.relativePath ? result.relativePath : value?.startsWith(`${node.relativePath}/`) ? `${result.relativePath}${value.slice(node.relativePath.length)}` : value;
      if (activeDoc && remapPath(activeDoc.relativePath) !== activeDoc.relativePath) {
        const nextPath = remapPath(activeDoc.relativePath);
        setActiveDoc(prev => ({ ...prev, relativePath: nextPath }));
        activeDocRef.current = { ...activeDoc, relativePath: nextPath };
        if (latestPayload.current) latestPayload.current = { ...latestPayload.current, relativePath: remapPath(latestPayload.current.relativePath) };
      }
      if (activeFolder && remapPath(activeFolder.relativePath) !== activeFolder.relativePath) setActiveFolder(findNode(result.tree, remapPath(activeFolder.relativePath)));
      setTree(result.tree || []); setModal(null); setContextNode(null); showToast('The writing has reached its new shelf.');
    } catch (error) { showToast('The move could not be completed: ' + error.message); }
  };

  const openSettings = () => { setSettingsDraft(preferences); setModal('settings'); };
  const saveSettings = async () => {
    const next = { ...settingsDraft, fontSize: Number(settingsDraft.fontSize), lineSpacing: Number(settingsDraft.lineSpacing), zoom: Number(settingsDraft.zoom) };
    const result = await window.herald.savePreferences(next);
    setPreferences(result);
    setModal(null);
    showToast('Your writing room has been updated.');
  };
  const updateLayoutPreferences = async (updates) => {
    // Send only the keys that changed. The main process merges them into the saved file, so a
    // stale copy of the whole preferences object can never write an old theme back.
    const result = await window.herald.savePreferences(updates);
    setPreferences(result);
    if (Object.keys(updates).some(key => !['zoom', 'littleScribe', 'littleScribeCat'].includes(key))) showToast('The parchment settings have been inscribed.');
    return result;
  };
  const addApolloTracks = async () => {
    try {
      const chosen = await window.herald.chooseAudioFiles();
      if (!chosen || !chosen.length) return;
      const next = [...apolloTracks, ...chosen.filter(track => !apolloTracks.some(old => old.path === track.path))];
      setApolloTracks(next);
      const result = await window.herald.savePreferences({ apolloTracks: next });
      setPreferences(result);
      showToast('The new melodies have taken their place at Apollo’s Stand.');
    } catch (error) { showToast('Apollo could not receive the music: ' + error.message); }
  };
  const removeApolloTrack = async track => {
    const next = apolloTracks.filter(item => item.path !== track.path);
    setApolloTracks(next);
    const result = await window.herald.savePreferences({ apolloTracks: next });
    setPreferences(result);
  };
  const enterAuditorium = async () => {
    if (activeDoc && !(await flushPending())) { showToast('Inscribe the open manuscript before entering the Auditorium.'); return; }
    setActiveDoc(null); setActiveFolder(null); setView('auditorium');
  };
  const chooseAuditoriumFile = async () => {
    try {
      const chosen = await window.herald.chooseReaderFile();
      if (!chosen || !chosen.length) return;
      const next = [...readerSources, ...chosen.filter(file => !readerSources.some(old => old.path === file.path))];
      setReaderSources(next);
      const result = await window.herald.savePreferences({ auditoriumSources: next });
      setPreferences(result);
      setReaderFile(chosen[0]); setView('auditorium'); setActiveDoc(null); setActiveFolder(null);
      showToast(chosen.length === 1 ? 'The book has found its place on the shelf.' : chosen.length + ' sources have been added to the Auditorium.');
    } catch (error) { showToast('The book could not be opened: ' + error.message); }
  };
  const openAuditoriumSource = async file => {
    try { await window.herald.authorizeReaderFile(file.path); setReaderFile(file); }
    catch (error) { showToast(error.message); }
  };
  const removeAuditoriumSource = async file => {
    const next = readerSources.filter(item => item.path !== file.path);
    setReaderSources(next);
    const result = await window.herald.savePreferences({ auditoriumSources: next });
    setPreferences(result);
    if (readerFile?.path === file.path) setReaderFile(next[0] || null);
  };
  const chooseLibrary = async () => {
    if (activeDoc && !(await flushPending())) { showToast('Save the open page before changing the library location.'); return; }
    const result = await window.herald.chooseLibrary();
    if (result) {
      setLibraryRoot(result.libraryRoot);
      setTree(result.tree || []);
      setActiveDoc(null); setActiveFolder(null); setView('home');
      showToast('Library location changed. Existing files were not moved.');
    }
  };
  const permanentlyDeleteTrash = async (item) => {
    askConfirmation({
      title: 'Banish this writing for good?',
      description: `“${item.name}” and its Chronicle history will be permanently removed from this device. This cannot be undone.`,
      confirmLabel: 'Delete forever',
      danger: true,
      onConfirm: async () => {
        try { await window.herald.purgeTrash({ id: item.id }); setTrashItems(await window.herald.listTrash()); showToast('The writing has been permanently removed.'); }
        catch (error) { showToast(error.message); }
      }
    });
  };
  const restoreTrash = async (item) => {
    try {
      await window.herald.restoreTrash({ id: item.id });
      setTrashItems(await window.herald.listTrash());
      await refreshTree();
      showToast('Called back from the Lost & Found.');
    } catch (error) { showToast(error.message); }
  };
  const openTrash = async () => { setTrashItems(await window.herald.listTrash()); setModal('trash'); };

  const openSearchResult = (node) => openNode(node);
  const onFontChange = (font) => {
    setActiveDoc(prev => prev ? ({ ...prev, meta: { ...(prev.meta || {}), font } }) : prev);
    if (latestPayload.current) latestPayload.current = { ...latestPayload.current, font };
  };
  const toggleDocumentStar = async () => {
    if (!activeDoc) return;
    const next = !activeDoc.starred;
    const updated = { ...activeDoc, starred: next };
    setActiveDoc(updated);
    const payload = latestPayload.current || { relativePath: activeDoc.relativePath, title: activeDoc.title, docType: activeDoc.docType, html: activeDoc.html || '<p></p>', tiptapJson: activeDoc.tiptapJson, wordCount: activeDoc.wordCount, pageCount: activeDoc.pageCount || 1, font: activeDoc.meta?.font || preferences.defaultFont, lineSpacing: preferences.lineSpacing };
    latestPayload.current = { ...payload, starred: next };
    if (saveTimer.current) clearTimeout(saveTimer.current);
    await savePayload(latestPayload.current, true);
    showToast(next ? 'Added to your starred pages.' : 'Removed from starred pages.');
  };
  const toggleExpand = (path) => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(path)) next.delete(path); else next.add(path);
    return next;
  });

  const folderCount = node => node?.itemCount || 0;
  const getRecentDocuments = () => [...allDocs].sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)).slice(0, 6);
  const renderMoveDestinations = (nodes, depth = 0, movingNode = null) => (nodes || []).filter(item => item.kind === 'folder').map(node => {
    const forbidden = movingNode?.kind === 'folder' && (node.relativePath === movingNode.relativePath || node.relativePath.startsWith(`${movingNode.relativePath}/`));
    const chosen = moveDestination === node.relativePath;
    return <React.Fragment key={node.relativePath}>
      <button type="button" disabled={forbidden} className={`move-destination ${chosen ? 'chosen' : ''}`} style={{ '--move-depth': depth }} onClick={() => setMoveDestination(node.relativePath)}>
        <span className="move-destination-icon">{node.folderType === 'project' ? '✧' : '▰'}</span>
        <span><strong>{node.name}</strong><small>{node.itemCount || 0} writings · {node.relativePath}</small></span>
        {chosen && <b>✓</b>}
        {forbidden && <small className="move-blocked-label">Cannot move inside itself</small>}
      </button>
      {node.children?.length > 0 && renderMoveDestinations(node.children, depth + 1, movingNode)}
    </React.Fragment>;
  });

  const renderFolderCard = node => (
    <button className={`library-card ${node.kind === 'folder' ? 'folder-card' : 'document-card'}`} key={node.relativePath} onClick={() => openNode(node)}>
      <div className="card-ornament">✦</div>
      <div className="card-icon">{node.kind === 'folder' ? (node.folderType === 'project' ? '✧' : '▰') : '▤'}</div>
      <div className="card-type">{node.kind === 'folder' ? (node.folderType === 'project' ? 'PROJECT' : 'FOLDER') : String(node.docType || 'MANUSCRIPT').toUpperCase()}</div>
      <div className="card-title">{node.name}</div>
      <div className="card-foot"><span>{node.kind === 'folder' ? `${folderCount(node)} writings` : `${(node.wordCount || 0).toLocaleString()} words`}</span><span>{node.kind === 'folder' ? 'Open ↗' : formatDate(node.updatedAt)}</span></div>
    </button>
  );

  const renderHome = () => {
    const recentDocuments = getRecentDocuments();
    const recentDocument = recentDocuments[0] || null;
    let currentProject = null;
    if (recentDocument) {
      const parts = recentDocument.relativePath.split('/');
      for (let length = parts.length - 1; length > 0; length -= 1) {
        const candidate = findNode(tree, parts.slice(0, length).join('/'));
        if (candidate && candidate.kind === 'folder' && candidate.folderType === 'project') {
          currentProject = candidate;
          break;
        }
      }
      if (!currentProject) currentProject = findNode(tree, getParent(recentDocument.relativePath));
    }
    if (!currentProject) currentProject = tree.find(item => item.name === 'Independent Writing') || tree.find(item => item.name === 'Projects');
    const openRecent = () => recentDocument && openNode(recentDocument);
    const openProject = () => currentProject ? openNode(currentProject) : newProject();
    const exportRecent = async () => {
      if (!recentDocument) return;
      if (activeDoc && activeDoc.relativePath === recentDocument.relativePath && !(await flushPending())) return;
      try {
        const result = await window.herald.exportCopy({ relativePath: recentDocument.relativePath, title: recentDocument.title });
        if (result && (result.success || result.path)) setToast('A Word copy has been prepared for the road.');
        else if (!result || !result.canceled) setToast('The export could not be completed.');
      } catch (_) { setToast('The export could not be completed.'); }
    };
    const shareRecent = async () => {
      if (!recentDocument) return;
      try { await window.herald.revealItem(getParent(recentDocument.relativePath)); }
      catch (_) { setToast('The manuscript location could not be opened.'); }
    };
    return (
      <div className="home-content crossroads-home">
        <div className="crossroads-hero-grid">
          <section className="welcome-banner">
            <img className="banner-emblem" src={heraldLogoUrl} alt="My Herald · Messenger of Words & Worlds" />
            <div className="banner-copy">
              <div className="eyebrow"><span>✦</span> A SCRIPTORIUM FOR DREAMERS <span>✦</span></div>
              <h1 className="banner-title"><span className="banner-title-opening">Welcome to</span><span className="banner-title-emphasis"><span className="banner-title-article">the</span><span className="banner-title-name">Scriptorium.</span></span></h1>
              <p>Let the words flow, and the stars guide your hand. Your stories, poems and worlds find a home here.</p>
              <div className="banner-actions">
                <button className="primary-btn" onClick={() => newDocument('Independent Writing')}><span>✒</span> New Writing</button>
                <button className="ghost-btn" onClick={() => { const projects = tree.find(item => item.name === "Projects"); if (projects) setOpenFolder(projects); else newProject(); }}><span>▰</span> Open Project</button>
              </div>
              <div className="banner-motto">WRITE · DREAM · INSPIRE</div>
            </div>
            <div className="banner-sky-ornament" aria-hidden="true"><span className="banner-orbit orbit-a"/><span className="banner-orbit orbit-b"/><span className="banner-star star-1">✦</span><span className="banner-star star-2">✧</span><span className="banner-star star-3">✦</span></div>
            <div className="banner-caption">✦ THE ROADS ARE OPEN · THE PAGE IS YOURS ✦</div>
          </section>
          <CurrentProjectPanel
            document={recentDocument}
            projectName={currentProject ? currentProject.name : 'Independent Writing'}
            pageCount={recentDocument ? (recentDocument.pageCount || pageCountFromJson(recentDocument.tiptapJson)) : 1}
            wordCount={recentDocument ? (recentDocument.wordCount || 0) : 0}
            onOpen={openRecent}
            onOpenProject={openProject}
            onNewProject={newProject}
            onImport={doImport}
            onExport={exportRecent}
            onShare={shareRecent}
          />
        </div>
        <div className="stats-row">
          <div className="stat"><span className="stat-glyph">✧</span><strong>{allDocs.length}</strong><small>WRITINGS</small></div>
          <div className="stat"><span className="stat-glyph">▰</span><strong>{tree.find(n => n.name === 'Projects')?.children?.length || 0}</strong><small>PROJECTS</small></div>
          <div className="stat"><span className="stat-glyph">✒</span><strong>{allDocs.reduce((sum, doc) => sum + (doc.wordCount || 0), 0).toLocaleString()}</strong><small>WORDS IN YOUR LIBRARY</small></div>
        </div>
        <div className="section-heading"><div><span className="eyebrow">PICK UP THE THREAD</span><h2>Recent Works</h2></div><span className="heading-flourish">✦ ───────── ✦</span></div>
        <div className="library-grid">
          {recentDocuments.length ? recentDocuments.map(renderFolderCard) : <div className="empty-library"><div className="empty-star">✧</div><h3>The first page is still blank.</h3><p>Create a project, open a chapter, and give it its first sentence.</p><button className="ghost-btn" onClick={newProject}>Create your first project</button></div>}
        </div>
        <div className="section-heading"><div><span className="eyebrow">YOUR COLLECTIONS</span><h2>Places to begin</h2></div></div>
        <div className="quick-collections">
          {['Projects', 'Independent Writing', 'Research & Notes'].map(name => {
            const node = tree.find(item => item.name === name);
            return node && <button className="collection-card" key={name} onClick={() => setOpenFolder(node)}><span>{ICONS[name] || '✦'}</span><div><strong>{name}</strong><small>{node.itemCount || 0} writings and folders</small></div><b>↗</b></button>;
          })}
        </div>
      </div>
    );
  };

  const renderFolder = () => (
    <div className="folder-view">
      <div className="folder-hero">
        <div className="eyebrow">{activeFolder?.folderType === 'project' ? 'YOUR PROJECT' : 'COLLECTION'}</div>
        <h1>{activeFolder?.name || 'Collection'}</h1>
        <p>{activeFolder?.description || 'A place for chapters, notes, subprojects and the many pieces that make a story whole.'}</p>
        <div className="folder-hero-actions">
          <button className="primary-btn" onClick={() => newDocument(activeFolder?.relativePath)}>＋ New chapter / writing</button>
          <button className="ghost-btn" onClick={() => newFolder(activeFolder?.relativePath)}>＋ New subproject</button>
          <button className="ghost-btn" onClick={doImport}>⇧ Import Word file</button>
        </div>
      </div>
      <div className="folder-toolbar"><div className="folder-path">⌂　{getRelativeLabel(activeFolder?.relativePath)}</div><span>{activeFolder?.itemCount || 0} documents inside</span></div>
      <div className="library-grid">
        {(activeFolder?.children || []).length ? activeFolder.children.map(renderFolderCard) : <div className="empty-library"><div className="empty-star">✧</div><h3>This room is waiting for its contents.</h3><p>Create a subproject or start a chapter here.</p></div>}
      </div>
    </div>
  );

  const renderStarred = () => {
    const starredDocs = allDocs.filter(item => item.starred);
    return <div className="search-view"><div className="section-heading"><div><span className="eyebrow">THE FAVOURITES</span><h2>Starred pages</h2></div></div><div className="library-grid">{starredDocs.map(renderFolderCard)}</div>{!starredDocs.length && <div className="empty-library"><div className="empty-star">✦</div><h3>No stars have been pinned yet.</h3><p>Star a chapter or poem to keep it close at hand.</p></div>}</div>;
  };

  const renderSearch = () => (
    <div className="search-view">
      <div className="section-heading"><div><span className="eyebrow">THE ARCHIVE</span><h2>Find a page</h2></div></div>
      <div className="search-large"><span>⌕</span><input autoFocus placeholder="Search titles, folders and writing types…" value={search} onChange={e => setSearch(e.target.value)} /></div>
      <div className="library-grid">{filteredDocs.map(renderFolderCard)}</div>
      {!filteredDocs.length && <div className="empty-library"><h3>No matching pages.</h3><p>Try a different title or keyword.</p></div>}
    </div>
  );

  return (
    <div className={`app-shell ${sidebarOpen ? '' : 'sidebar-closed'}`}>
      <Starfield />
      <aside className={`sidebar ${sidebarOpen ? '' : 'collapsed'}`}>
        <div className="brand-block">
          <div className="brand-mark brand-herald-mark"><img src={heraldLogoUrl} alt="My Herald" /></div>
          <div className="brand-text"><div>My Herald</div><small>MESSENGER OF WORDS &amp; WORLDS</small></div>
          <button className="sidebar-collapse" onClick={() => setSidebarOpen(v => !v)} title="Collapse sidebar">‹</button>
        </div>
        <div className="sidebar-scroll">
          <div className="nav-label">THE SCRIPTORIUM</div>
          <button className={`nav-item ${view === 'home' ? 'selected' : ''}`} onClick={async () => { if (activeDoc && !(await flushPending())) return; setView('home'); setActiveDoc(null); setActiveFolder(null); }}><span>⌂</span>The Crossroads</button>
          <button className={`nav-item ${view === 'search' ? 'selected' : ''}`} onClick={async () => { if (activeDoc && !(await flushPending())) return; setView('search'); setActiveDoc(null); }}><span>⌕</span>Consult the Archive</button>
          <button className={`nav-item ${view === 'starred' ? 'selected' : ''}`} onClick={async () => { if (activeDoc && !(await flushPending())) return; setView('starred'); setActiveDoc(null); setActiveFolder(null); }}><span>★</span>Waymarks</button>
          <button className={view === 'auditorium' ? 'nav-item selected' : 'nav-item'} onClick={enterAuditorium}><BookGlyph />The Auditorium</button>
          <button className="nav-item apollo-nav" onClick={() => setModal('apollo')}><img src="./lyre.svg" alt="" />Apollo's Stand</button>
          <div className="nav-label nav-label-action"><span>YOUR LIBRARY</span><button onClick={newProject} title="New project">＋</button></div>
          <div className="tree-root">
            {tree.map(node => <TreeBranch key={node.relativePath} node={node} activePath={activeDoc?.relativePath || activeFolder?.relativePath} expanded={expanded} onToggle={toggleExpand} onOpen={openNode} onContext={handleContext} />)}
          </div>
          <div className="nav-label nav-label-action"><span>YOUR REPERTOIRE</span></div>
          <button className="nav-item" onClick={async () => { if (activeDoc && !(await flushPending())) return; setSearch(''); setView('search'); setActiveDoc(null); }}><span>✧</span>All writings <small>{allDocs.length}</small></button>
          <button className="nav-item" onClick={() => { setTrashItems([]); openTrash(); }}><span>♲</span>The Lost &amp; Found</button>
        </div>
        <div className="sidebar-bottom">
          <div className="library-location"><span className="status-led" /><div><small>YOUR LIBRARY</small><span>{libraryRoot.split(/[\\/]/).slice(-2).join('/')}</span></div><button onClick={() => window.herald.openLibrary()} title="Open library folder">↗</button></div>
          <button className="nav-item settings-link" onClick={openSettings}><span>⚙</span>Settings & appearance</button>
          <div className={`discord-status discord-${discordStatus.state}`} title={discordStatus.message}>
            <span className="discord-led" /><span>Discord presence</span>
            <small>{discordStatus.state === 'connected' ? 'CONNECTED' : discordStatus.state === 'connecting' ? 'CONNECTING' : discordStatus.state === 'not-configured' ? 'NOT CONFIGURED' : discordStatus.state === 'connected-warning' ? 'CHECK ART KEY' : 'OFFLINE'}</small>
          </div>
          <div className="sidebar-version">MY HERALD <span>v{appVersion}</span> · THE HERALD'S EDITION</div>
        </div>
      </aside>
      {!sidebarOpen && <button className="reopen-sidebar" onClick={() => setSidebarOpen(true)}>☰</button>}
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">{activeDoc && <button className="back-to-library" onClick={async () => { if (!(await flushPending())) return; setActiveDoc(null); setView(activeFolder ? 'folder' : 'home'); }}>← Library</button>}<span>MY HERALD</span><b>☿</b><strong>{activeDoc ? activeDoc.title : activeFolder?.name || (view === 'search' ? 'The Archive' : view === 'starred' ? 'Waymarks' : 'The Crossroads')}</strong></div>
          <div className="topbar-right">
            <span className={`save-state ${saveStatus}`}><i />{saveStatus === 'saving' ? 'Saving…' : saveStatus === 'protected' ? 'Recovery copy saved' : saveStatus === 'error' ? 'Save issue' : 'All changes saved'}</span>
            <div className="apollo-topbar-player" title="Apollo’s Stand · Your local music">
              <button className="apollo-mini-button" onClick={() => setModal('apollo')} title="Open Apollo’s Stand"><ApolloMini playing={apolloPlayback.playing} /></button>
              <div className="apollo-mini-track">
                <div className="apollo-mini-caption"><small>APOLLO’S STAND</small><span title={apolloPlayback.trackName || 'No melody selected'}>{apolloPlayback.trackName || 'The hall awaits its first melody'}</span></div>
                <div className="apollo-seek-row"><time>{formatClock(apolloPlayback.currentTime)}</time><input aria-label="Seek through the current track" type="range" min="0" max={Math.max(1, apolloPlayback.duration || 1)} step="0.1" value={Math.min(apolloPlayback.currentTime || 0, apolloPlayback.duration || 1)} disabled={!apolloPlayback.duration || !apolloControls} onChange={event => apolloControls?.seek(Number(event.target.value))} /><time>{formatClock(apolloPlayback.duration)}</time></div>
              </div>
              <button className="apollo-mini-play" onClick={() => apolloControls?.toggle?.()} title={apolloPlayback.playing ? 'Pause Apollo’s music' : 'Play Apollo’s music'}>{apolloPlayback.playing ? 'Ⅱ' : '▶'}</button>
            </div>
            <button className="topbar-btn" onClick={() => window.herald.openLibrary()} title="Open the library in File Explorer">▱ <span>Files</span></button>
            <button className="topbar-btn fullscreen-btn" onClick={async () => setIsFullscreen(await window.herald.toggleFullscreen())} title={isFullscreen ? 'Leave full screen (F11 or Esc)' : 'Enter full screen (F11)'}>⛶ <span>{isFullscreen ? 'Window' : 'Full screen'}</span></button>
            <button className="topbar-btn" onClick={openSettings} title="Settings">⚙</button>
            {activeFolder && view === 'folder' && <button className="primary-btn compact" onClick={() => newDocument(activeFolder.relativePath)}>＋ New chapter</button>}
          </div>
        </header>
        <div className="main-scroll">
          {view === 'home' && renderHome()}
          {view === 'folder' && renderFolder()}
          {view === 'search' && renderSearch()}
          {view === 'starred' && renderStarred()}
          {view === 'auditorium' && <Auditorium currentFile={readerFile} sources={readerSources} onOpenSource={openAuditoriumSource} onRemoveSource={removeAuditoriumSource} onChooseFile={chooseAuditoriumFile} onClose={() => setView('home')} />}
          {view === 'editor' && activeDoc && <EditorErrorBoundary
            key={activeDoc.relativePath}
            onReturn={async () => {
              if (!(await flushPending())) {
                showToast('The manuscript could not be secured. Keep it open and try again.');
                return;
              }
              setActiveDoc(null);
              activeDocRef.current = null;
              setView(activeFolder ? 'folder' : 'home');
            }}
          >
            <ManuscriptEditor
            doc={activeDoc}
            preferences={preferences}
            onChange={onEditorChange}
            onSaveNow={saveNow}
            onRename={renameActiveDocument}
            saveStatus={saveStatus}
            onExport={exportCopy}
            onSnapshots={showHistory}
            onFontChange={onFontChange}
            starred={activeDoc.starred}
            onToggleStar={toggleDocumentStar}
            onDelete={deleteActiveDocument}
            onLayoutChange={updateLayoutPreferences}
            />
          </EditorErrorBoundary>}
        </div>
      </main>
      {isLoading && <div className="loading-screen" role="status" aria-live="polite">
        <div className="splash-orbit splash-orbit-one" />
        <div className="splash-orbit splash-orbit-two" />
        <div className="splash-mark"><img src={heraldLogoUrl} alt="" /></div>
        <div className="splash-overline">THE ROADS ARE OPEN</div>
        <h1>My Herald</h1>
        <p>Gathering your pages. Setting your words in order.</p>
        <div className="splash-progress"><span /></div>
        <small>☿ &nbsp; THE SCRIPTORIUM AWAITS &nbsp; ☿</small>
      </div>}
      {isClosing && <div className="closing-screen" role="status" aria-live="polite">
        <div className="closing-seal">☿</div>
        <div className="closing-title">Keeping your words safe</div>
        <p>Sealing the manuscript and gathering its loose pages…</p>
        <div className="closing-progress"><span /></div>
      </div>}
      {toast && <div className="toast-message"><span>☿</span>{toast}</div>}

      {modal === 'project' && <Modal title="Create a new project" subtitle="A world, a novel, a collection. Give this space a name." onClose={() => setModal(null)} footer={<><button className="ghost-btn" onClick={() => setModal(null)}>Cancel</button><button className="primary-btn" onClick={submitCreate}>Create project</button></>}>
        <label className="field-label">PROJECT NAME<input autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} onKeyDown={e => e.key === 'Enter' && submitCreate()} placeholder="e.g. The Mystique Crusade" /></label>
        <label className="field-label">DESCRIPTION<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="A short note about this project" /></label>
      </Modal>}
      {modal === 'folder' && <Modal title="Create a subproject" subtitle="Nest another book, archive or workspace inside this folder." onClose={() => setModal(null)} footer={<><button className="ghost-btn" onClick={() => setModal(null)}>Cancel</button><button className="primary-btn" onClick={submitCreate}>Create folder</button></>}>
        <label className="field-label">FOLDER NAME<input autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} onKeyDown={e => e.key === 'Enter' && submitCreate()} placeholder="e.g. Book I / Character Archive" /></label>
        <label className="field-label">DESCRIPTION<input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Optional" /></label>
      </Modal>}
      {modal === 'document' && <Modal title="Create a new writing" subtitle="A chapter, poem, scene or idea gets its own Word file. To continue an open manuscript, use New page in the editor." onClose={() => setModal(null)} footer={<><button className="ghost-btn" onClick={() => setModal(null)}>Cancel</button><button className="primary-btn" onClick={submitCreate}>Create writing</button></>}>
        <label className="field-label">TITLE<input autoFocus value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} onKeyDown={e => e.key === 'Enter' && submitCreate()} placeholder="e.g. Chapter One" /></label>
        <label className="field-label">WRITING TYPE<select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>{TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
        <div className="modal-note">Every manuscript is kept as a Word document on your own device, on the shelf you choose.</div>
      </Modal>}
      {modal === 'rename-item' && contextNode && <Modal title="Give this shelf a new name" subtitle="Choose a title that will help you find it again." onClose={() => setModal('context')} footer={<><button className="ghost-btn" onClick={() => setModal('context')}>Return</button><button className="primary-btn" onClick={performContextRename} disabled={!renameValue.trim()}>Inscribe name</button></>}><label className="field-label">NEW NAME<input autoFocus value={renameValue} onChange={event => setRenameValue(event.target.value)} onKeyDown={event => event.key === 'Enter' && performContextRename()} /></label></Modal>}
      {modal === 'move-item' && contextNode && <Modal title="Choose a new shelf" subtitle={`Where shall “${contextNode.name}” be kept? Choose a destination below.`} onClose={() => setModal('context')} footer={<><button className="ghost-btn" onClick={() => setModal('context')}>Return</button><button className="primary-btn" onClick={performContextMove}>Move to this shelf</button></>}><div className="move-picker"><button type="button" className={`move-destination ${moveDestination === '' ? 'chosen' : ''}`} onClick={() => setMoveDestination('')}><span className="move-destination-icon">⌂</span><span><strong>My Herald Library</strong><small>The root of your writing library</small></span>{moveDestination === '' && <b>✓</b>}</button>{renderMoveDestinations(tree, 0, contextNode)}</div><div className="move-selection-path">DESTINATION &nbsp; <strong>{moveDestination || 'My Herald Library'}</strong></div></Modal>}
      {confirmation && <Modal title={confirmation.title} subtitle={confirmation.description} onClose={() => resolveConfirmation(false)} footer={<><button className="ghost-btn" onClick={() => resolveConfirmation(false)}>{confirmation.cancelLabel || 'Keep it'}</button><button className={confirmation.danger ? 'danger-confirm-btn' : 'primary-btn'} onClick={() => resolveConfirmation(true)}>{confirmation.confirmLabel || 'Continue'}</button></>}><div className="confirmation-ornament"><span>☿</span><small>THE SCRIPTORIUM KEEPS A RECORD</small></div></Modal>}
      {modal === 'context' && contextNode && <Modal title={contextNode.name} subtitle={getRelativeLabel(contextNode.relativePath)} onClose={() => { setModal(null); setContextNode(null); }}>
        <div className="context-actions">
          {contextNode.kind === 'folder' && <button onClick={() => contextAction('new-chapter')}>＋ Create a chapter / writing</button>}
          {contextNode.kind === 'folder' && <button onClick={() => contextAction('new-subfolder')}>▰ Create a subproject</button>}
          <button onClick={() => contextAction('rename')}>✎ Rename</button>
          <button onClick={() => contextAction('move')}>⇢ Move to another folder</button>
          <button onClick={() => contextAction('open')}>▱ Show in File Explorer</button>
          <button className="danger-action" onClick={() => contextAction('delete')}>♲ Send to the Lost &amp; Found</button>
        </div>
      </Modal>}
      <div className={modal === 'apollo' ? 'apollo-overlay' : 'apollo-overlay is-hidden'} onMouseDown={e => e.target === e.currentTarget && setModal(null)}><ApolloStand tracks={apolloTracks} onAddTracks={addApolloTracks} onRemoveTrack={removeApolloTrack} onClose={() => setModal(null)} onExposeControls={exposeApolloControls} onPlaybackState={updateApolloPlayback} /></div>
      {modal === 'settings' && <Modal title="Shape your scriptorium" subtitle="Your library is yours. Choose where it lives and how its pages feel." onClose={() => setModal(null)} footer={<><button className="ghost-btn" onClick={() => setModal(null)}>Cancel</button><button className="primary-btn" onClick={saveSettings}>Save settings</button></>}>
        <div className="settings-section"><div className="settings-heading">THE ATMOSPHERE · EIGHT DISTINCT STUDIES</div><div className="theme-grid">{THEMES.map(theme => <button type="button" key={theme.id} aria-pressed={settingsDraft.theme === theme.id} className={`theme-option theme-${theme.id} ${settingsDraft.theme === theme.id ? 'chosen' : ''}`} onClick={() => setSettingsDraft({ ...settingsDraft, theme: theme.id })}><span className="theme-preview" style={{ background: theme.swatch }}><i>{THEME_META[theme.id]?.sigil || '✦'}</i></span><span className="theme-copy"><strong>{theme.label}</strong><small>{THEME_META[theme.id]?.description || 'A distinct writing atmosphere'}</small></span>{settingsDraft.theme === theme.id && <b className="theme-check">✓</b>}</button>)}</div></div>
        <div className="settings-grid">
          <label className="field-label">DEFAULT TYPEFACE<select value={settingsDraft.defaultFont} onChange={e => setSettingsDraft({ ...settingsDraft, defaultFont: e.target.value })}>{FONT_OPTIONS.map(font => <option key={font}>{font}</option>)}</select></label>
          <label className="field-label">DEFAULT TEXT SIZE<select value={settingsDraft.fontSize} onChange={e => setSettingsDraft({ ...settingsDraft, fontSize: Number(e.target.value) })}>{[10,11,12,13,14,15,16,18].map(size => <option key={size} value={size}>{size} pt</option>)}</select></label>
          <label className="field-label">LINE SPACING<select value={settingsDraft.lineSpacing} onChange={e => setSettingsDraft({ ...settingsDraft, lineSpacing: Number(e.target.value) })}>{[1.25,1.4,1.5,1.55,1.65,1.8,2].map(size => <option key={size} value={size}>{size}</option>)}</select></label>
          <label className="field-label">PAPER SIZE<select value={settingsDraft.pageSize} onChange={e => setSettingsDraft({ ...settingsDraft, pageSize: e.target.value })}><option>A4</option><option>Letter</option><option>A5</option></select></label>
          <label className="field-label">MARGINS<select value={settingsDraft.margins} onChange={e => setSettingsDraft({ ...settingsDraft, margins: e.target.value })}><option value="standard">Standard</option><option value="wide">Wide</option></select></label>
          <label className="field-label">EDITOR ZOOM<select value={settingsDraft.zoom} onChange={e => setSettingsDraft({ ...settingsDraft, zoom: Number(e.target.value) })}>{[80,90,100,110,125,150].map(size => <option key={size} value={size}>{size}%</option>)}</select></label>
        </div>
        <div className="settings-section"><div className="settings-heading">EDITION & BUILD</div><div className="build-version-row"><strong>My Herald</strong><span>Version {appVersion}</span><small>Messenger of words &amp; worlds · Windows desktop edition</small></div></div>
        <div className="settings-section"><div className="settings-heading">YOUR LIBRARY LOCATION</div><div className="path-setting"><span>▱</span><div><strong>{libraryRoot}</strong><small>Actual .docx files and project folders are stored here.</small></div><button onClick={chooseLibrary}>Change</button></div><div className="modal-note">For Google Drive backup, choose a folder inside a mirrored Google Drive location. Keep it available offline.</div></div>
        <div className="settings-section"><div className="settings-heading">DISCORD RICH PRESENCE</div>
          <label className="field-label">DISCORD APPLICATION ID<input value={settingsDraft.discordClientId || ''} onChange={e => setSettingsDraft({ ...settingsDraft, discordClientId: e.target.value })} placeholder="Paste your Discord Application ID" /></label>
          <label className="field-label">RICH PRESENCE ART ASSET KEY<input value={settingsDraft.discordAssetKey ?? 'herald'} onChange={e => setSettingsDraft({ ...settingsDraft, discordAssetKey: e.target.value })} placeholder="herald" /></label>
          <div className={`discord-settings-state discord-${discordStatus.state}`}><span className="discord-led" /><span>{discordStatus.message}</span><button type="button" onClick={() => window.herald.reconnectDiscord()}>Reconnect</button></div>
          <div className="modal-note">Discord uses your Developer Portal application name as the activity heading. My Herald supplies the current writing type and title as the main activity details, with project, word count and page count beneath it. The art key must match the name of your uploaded Rich Presence image asset; Discord normalizes asset keys to lowercase. The default is “herald”. Leave the key blank for text-only presence. Keep the Discord desktop app running on this computer.</div>
        </div>
      </Modal>}
      {modal === 'history' && <Modal title="Version history" subtitle="Earlier snapshots of this manuscript. Restore one without losing the current draft." onClose={() => setModal(null)} footer={<button className="ghost-btn" onClick={() => setModal(null)}>Close</button>}>
        {snapshotItems.length ? <div className="snapshot-list">{snapshotItems.map(item => <div className="snapshot-row" key={item.name}><div><strong>{item.name.replace(/^[0-9TZ-]+-/, '').replace(/\.docx$/, '')}</strong><small>{item.label}</small></div><button className="ghost-btn" onClick={() => restoreHistory(item.name)}>Restore</button></div>)}</div> : <div className="empty-modal">No previous versions yet. My Herald creates snapshots as you work.</div>}
      </Modal>}
      {modal === 'trash' && <Modal title="The Lost & Found" subtitle="Pages sent from the road are kept here until you call them home." onClose={() => setModal(null)} footer={<button className="ghost-btn" onClick={() => setModal(null)}>Close</button>}>
        {trashItems.length ? <div className="snapshot-list">{trashItems.map(item => <div className="snapshot-row" key={item.id}><div><strong>{item.name}</strong><small>Sent away {formatDate(item.deletedAt)} · last kept at: {item.originalRelative}</small></div><div className="snapshot-actions"><button className="ghost-btn" onClick={() => restoreTrash(item)}>Bring back</button><button className="ghost-btn danger-action" onClick={() => permanentlyDeleteTrash(item)}>Delete forever</button></div></div>)}</div> : <div className="empty-modal">The road is clear. Nothing is waiting to be reclaimed.</div>}
      </Modal>}
    </div>
  );
}

export default App;
