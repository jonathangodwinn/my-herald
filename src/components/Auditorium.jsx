import React, { useEffect, useRef, useState } from 'react';
import ePub from 'epubjs';

export default function Auditorium({ onChooseFile, currentFile, onClose }) {
  const epubHost = useRef(null);
  const bookRef = useRef(null);
  const renditionRef = useRef(null);
  const [contents, setContents] = useState('');
  const [status, setStatus] = useState('');
  const ext = (currentFile?.extension || '').toLowerCase();

  useEffect(() => {
    setContents('');
    setStatus('');
    if (!currentFile) return;
    if (ext === '.txt' || ext === '.md') {
      window.herald.readSourceText(currentFile.path).then(setContents).catch(e => setStatus(e.message));
    }
    if (ext === '.epub' && epubHost.current) {
      try {
        const book = ePub(currentFile.url);
        bookRef.current = book;
        const rendition = book.renderTo(epubHost.current, { width: '100%', height: '100%', flow: 'paginated', spread: 'none' });
        renditionRef.current = rendition;
        rendition.display().catch(e => setStatus('This EPUB could not be opened: ' + e.message));
        return () => { try { rendition.destroy(); book.destroy(); } catch (_) {} };
      } catch (e) { setStatus('This EPUB could not be opened: ' + e.message); }
    }
    return () => { try { renditionRef.current?.destroy(); bookRef.current?.destroy(); } catch (_) {} };
  }, [currentFile?.path]);

  const turn = direction => {
    const rendition = renditionRef.current;
    if (!rendition) return;
    (direction < 0 ? rendition.prev() : rendition.next()).catch(() => {});
  };

  return <section className="auditorium">
    <header className="auditorium-header">
      <div className="auditorium-mark" aria-hidden="true">⌑</div>
      <div><small>THE HALL OF READERS</small><h2>The Auditorium</h2><p>Bring a book to the light, and read at your own pace.</p></div>
      <div className="auditorium-actions"><button className="primary-btn compact" onClick={onChooseFile}>＋ Bring a book</button><button className="ghost-btn" onClick={onClose}>Return</button></div>
    </header>
    {!currentFile ? <div className="auditorium-empty"><div className="auditorium-open-symbol">⌑</div><h3>The lectern is empty.</h3><p>Open a PDF, EPUB, text, or Markdown source from your device.</p><button className="primary-btn" onClick={onChooseFile}>Choose a book or source</button><small>Files remain where you keep them. My Herald does not upload them anywhere.</small></div> :
      <div className="auditorium-reading">
        <div className="reader-toolbar"><strong>{currentFile.name}</strong><span>{ext.replace('.','').toUpperCase()} · LOCAL READING</span>{ext === '.epub' && <div><button onClick={() => turn(-1)}>‹ Previous</button><button onClick={() => turn(1)}>Next ›</button></div>}</div>
        {ext === '.pdf' ? <iframe className="reader-pdf" title={currentFile.name} src={currentFile.url} /> :
         ext === '.epub' ? <div className="reader-epub" ref={epubHost} /> :
         (ext === '.txt' || ext === '.md') ? <article className="reader-text">{contents || (status ? status : 'Opening the source…')}</article> :
         <div className="reader-unsupported"><h3>This format is not yet supported in the Auditorium.</h3><p>Try PDF, EPUB, TXT, or Markdown.</p></div>}
        {status && <p className="reader-status" role="alert">{status}</p>}
      </div>}
  </section>;
}
