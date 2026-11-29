import React, { useEffect, useRef, useState } from 'react';
import ePub from 'epubjs';

function BookGlyph({ className = '' }) {
  return <svg className={`auditorium-book-glyph ${className}`} viewBox="0 0 52 44" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 7c8-4 16-3 22 2v29c-6-5-14-6-22-2z" />
    <path d="M48 7c-8-4-16-3-22 2v29c6-5 14-6 22-2z" />
    <path d="M26 9v29M10 14c5-1 9 0 12 2M42 14c-5-1-9 0-12 2" />
  </svg>;
}

export default function Auditorium({ onChooseFile, currentFile, sources = [], onOpenSource, onRemoveSource, onClose }) {
  const epubHost = useRef(null);
  const bookRef = useRef(null);
  const renditionRef = useRef(null);
  const [contents, setContents] = useState('');
  const [readerUrl, setReaderUrl] = useState('');
  const [status, setStatus] = useState('');
  const ext = (currentFile?.extension || '').toLowerCase();

  useEffect(() => {
    let objectUrl = '';
    setReaderUrl('');
    setStatus('');
    if (!currentFile || !['.pdf', '.epub'].includes(ext)) return undefined;
    window.herald.readSourceBytes(currentFile.path).then(bytes => {
      const mime = ext === '.pdf' ? 'application/pdf' : 'application/epub+zip';
      objectUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
      setReaderUrl(objectUrl);
    }).catch(error => setStatus('This book could not be loaded: ' + error.message));
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [currentFile?.path]);

  useEffect(() => {
    setContents('');
    if (!currentFile) return undefined;
    if (ext === '.txt' || ext === '.md') {
      window.herald.readSourceText(currentFile.path).then(setContents).catch(error => setStatus(error.message));
    }
    if (ext === '.epub' && readerUrl && epubHost.current) {
      try {
        const book = ePub(readerUrl);
        bookRef.current = book;
        const rendition = book.renderTo(epubHost.current, { width: '100%', height: '100%', flow: 'paginated', spread: 'none' });
        renditionRef.current = rendition;
        rendition.display().catch(error => setStatus('This EPUB could not be opened: ' + error.message));
      } catch (error) { setStatus('This EPUB could not be opened: ' + error.message); }
    }
    return () => { try { renditionRef.current?.destroy(); bookRef.current?.destroy(); } catch (_) {} };
  }, [currentFile?.path, readerUrl]);

  const turn = direction => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    (direction < 0 ? rendition.prev() : rendition.next()).catch(() => {});
  };

  return <section className="auditorium">
    <header className="auditorium-header">
      <div className="auditorium-mark" aria-hidden="true"><BookGlyph /></div>
      <div><small>THE HALL OF READERS</small><h2>The Auditorium</h2><p>Bring a book to the light, and read at your own pace.</p></div>
      <div className="auditorium-actions"><button className="primary-btn compact" onClick={onChooseFile}>＋ Bring a book</button><button className="ghost-btn" onClick={onClose}>Return</button></div>
    </header>
    {sources.length > 0 && <div className="auditorium-shelf"><small>YOUR SHELF · {sources.length} SOURCE{sources.length === 1 ? '' : 'S'}</small><div className="auditorium-shelf-list">{sources.map(source => <div className={currentFile?.path === source.path ? 'auditorium-source active' : 'auditorium-source'} key={source.path}><button onClick={() => onOpenSource?.(source)} title={'Read ' + source.name}><span>▤</span><span>{source.name}</span></button><button className="source-remove" onClick={() => onRemoveSource?.(source)} title="Remove from the Auditorium shelf, not from disk">×</button></div>)}</div></div>}
    {!currentFile ? <div className="auditorium-empty"><div className="auditorium-open-symbol"><BookGlyph /></div><h3>The lectern is empty.</h3><p>Open a PDF, EPUB, text, or Markdown source from your device.</p><button className="primary-btn" onClick={onChooseFile}>Choose a book or source</button><small>Files remain where you keep them. My Herald does not upload them anywhere.</small></div> :
      <div className="auditorium-reading">
        <div className="reader-toolbar"><strong>{currentFile.name}</strong><span>{ext.replace('.','').toUpperCase()} · LOCAL READING</span>{ext === '.epub' && <div><button onClick={() => turn(-1)}>‹ Previous</button><button onClick={() => turn(1)}>Next ›</button></div>}</div>
        {ext === '.pdf' ? <iframe className="reader-pdf" title={currentFile.name} src={readerUrl} /> :
         ext === '.epub' ? <div className="reader-epub" ref={epubHost} /> :
         (ext === '.txt' || ext === '.md') ? <article className="reader-text">{contents || (status ? status : 'Opening the source…')}</article> :
         <div className="reader-unsupported"><h3>This format is not yet supported in the Auditorium.</h3><p>Try PDF, EPUB, TXT, or Markdown.</p></div>}
        {status && <p className="reader-status" role="alert">{status}</p>}
      </div>}
  </section>;
}
