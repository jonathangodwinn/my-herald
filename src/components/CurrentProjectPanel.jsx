import React from 'react';

function ActionIcon({ kind }) {
  const paths = {
    quill: <><path d="M19.5 3.5c-6.2.3-10.6 3.5-12.2 9.2-.7 2.4-.5 4.9.4 7.8 3-3.1 5.8-5.8 7.8-8.4 2.3-3 3.5-5.9 4-8.6Z"/><path d="M4 20c3.2-4.4 6.6-7.8 10.7-10.8"/></>,
    folder: <><path d="M3 7.5h7l2 2h9v9.8H3z"/><path d="M3 7.5V5.8h6.2l2 2"/></>,
    open: <><path d="M4 6.5h7l2 2h7.5v10H4z"/><path d="M12 13h7m-3-3 3 3-3 3"/></>,
    export: <><path d="M12 15V3m-4 4 4-4 4 4"/><path d="M4 13v6h16v-6"/></>,
    share: <><circle cx="18" cy="5" r="2.2"/><circle cx="6" cy="12" r="2.2"/><circle cx="18" cy="19" r="2.2"/><path d="m8 11 7.8-4.7M8 13l7.8 4.7"/></>,
    arrow: <><path d="M5 12h14m-6-6 6 6-6 6"/></>
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[kind] || paths.arrow}</svg>;
}

export default function CurrentProjectPanel({
  document,
  projectName = 'Independent Writing',
  pageCount = 1,
  wordCount = 0,
  onOpen,
  onOpenProject,
  onNewProject,
  onImport,
  onExport,
  onShare
}) {
  const hasDocument = Boolean(document);
  return (
    <aside className="current-project-card" aria-label="Current project and quick actions">
      <div className="current-project-card-top">
        <div className="current-project-kicker"><span className="living-dot" /> CURRENT PROJECT</div>
        <span className="current-project-sigil" aria-hidden="true">✧</span>
      </div>
      <div className="current-project-title-row">
        <div className="current-project-monogram" aria-hidden="true">{(projectName || 'M').trim().charAt(0).toUpperCase()}</div>
        <div className="current-project-heading">
          <h2>{projectName}</h2>
          <p>{hasDocument ? document.title || document.name : 'A new story is waiting to be begun'}</p>
        </div>
      </div>
      <div className="current-project-stats">
        <div><small>MANUSCRIPT PAGES</small><strong>{hasDocument ? Math.max(1, Number(pageCount) || 1) : '—'}</strong></div>
        <span className="current-project-divider" />
        <div><small>WORDS INSCRIBED</small><strong>{hasDocument ? Number(wordCount || 0).toLocaleString() : '—'}</strong></div>
        <span className="current-project-divider" />
        <div><small>IN THE ARCHIVE</small><strong>{hasDocument ? '●' : '✧'}</strong></div>
      </div>
      <div className="current-project-thread"><span /><i /><b /></div>
      <div className="current-project-actions-label">THE NEXT STEPS</div>
      <div className="current-project-actions">
        <button className="project-action-primary" onClick={hasDocument ? onOpen : onNewProject}>
          <ActionIcon kind="quill"/><span>{hasDocument ? 'Continue writing' : 'Begin a project'}</span><b>↗</b>
        </button>
        <div className="project-action-grid">
          <button onClick={onOpenProject}><ActionIcon kind="folder"/><span>Open project</span></button>
          <button onClick={onImport}><ActionIcon kind="open"/><span>Open file</span></button>
          <button onClick={onExport} disabled={!hasDocument}><ActionIcon kind="export"/><span>Export copy</span></button>
          <button onClick={onShare} disabled={!hasDocument}><ActionIcon kind="share"/><span>Show in Explorer</span></button>
        </div>
      </div>
      <div className="current-project-foot"><span>☿</span> Every story has a road. Every road has a beginning.</div>
    </aside>
  );
}
