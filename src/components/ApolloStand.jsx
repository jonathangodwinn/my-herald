import React, { useEffect, useRef, useState } from 'react';

export default function ApolloStand({ tracks = [], onAddTracks, onRemoveTrack, onClose, onExposeControls, onPlaybackState }) {
  const audio = useRef(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const track = tracks[index];

  useEffect(() => {
    if (!audio.current || !track) return;
    audio.current.src = track.url;
    audio.current.load();
    if (playing) audio.current.play().catch(() => { setPlaying(false); setError('The music could not be opened. Please re-add the track.'); });
  }, [track?.url]);

  const toggle = async () => {
    if (!track) { onAddTracks?.(); return; }
    setError('');
    if (playing) { audio.current?.pause(); setPlaying(false); }
    else {
      try { await audio.current?.play(); setPlaying(true); }
      catch (_) { setError('This track could not be played. Try adding it again.'); }
    }
  };
  useEffect(() => { onExposeControls?.(toggle); }, [onExposeControls, playing, track?.url]);
  useEffect(() => { onPlaybackState?.(playing, track?.name || ''); }, [playing, track?.name, onPlaybackState]);
  const next = () => { if (tracks.length) { setIndex(i => (i + 1) % tracks.length); setPlaying(true); } };
  const previous = () => { if (tracks.length) { setIndex(i => (i - 1 + tracks.length) % tracks.length); setPlaying(true); } };

  return <section className="apollo-panel" aria-label="Apollo's Stand music station">
    <header className="apollo-heading">
      <div className="apollo-emblem" aria-hidden="true"><img src="./apollo-stand.svg" alt="" /></div>
      <div><small>THE MUSICIAN'S WAYSTATION</small><h2>Apollo's Stand</h2><p>Let the strings carry the silence.</p></div>
      <button className="modal-close" onClick={onClose} aria-label="Close Apollo's Stand">×</button>
    </header>
    <div className="apollo-now">
      <div className="apollo-vinyl" aria-hidden="true"><span>☼</span></div>
      <div className="apollo-track-info"><small>NOW PLAYING</small><strong>{track?.name || 'The hall awaits its first melody'}</strong><span>{track ? 'Your own music, kept on your device' : 'Add piano, harp, or any music you love'}</span></div>
    </div>
    <div className="apollo-controls">
      <button onClick={previous} disabled={!tracks.length} title="Previous track">⏮</button>
      <button className="apollo-play" onClick={toggle} title={playing ? 'Pause' : 'Play'}>{playing ? 'Ⅱ' : '▶'}</button>
      <button onClick={next} disabled={!tracks.length} title="Next track">⏭</button>
      <button className="apollo-add" onClick={onAddTracks}>＋ Add music</button>
    </div>
    {error && <p className="apollo-error" role="alert">{error}</p>}
    <div className="apollo-library"><small>YOUR REPERTOIRE · {tracks.length} TRACK{tracks.length === 1 ? '' : 'S'}</small>
      {tracks.length ? tracks.map((item, i) => <div className={i === index ? 'apollo-list-row active' : 'apollo-list-row'} key={item.id || item.url}>
        <button className="apollo-track-select" onClick={() => { setIndex(i); setPlaying(true); }}>{i === index && playing ? '♫' : '♬'} <span>{item.name}</span></button>
        <button className="apollo-remove" onClick={() => { if (i === index) { audio.current?.pause(); setPlaying(false); } onRemoveTrack?.(item); setIndex(v => Math.max(0, Math.min(v, tracks.length - 2))); }} title="Remove from Apollo's repertoire">×</button>
      </div>) : <p className="apollo-empty">No music has yet been brought to the stand.</p>}
    </div>
    <audio ref={audio} onEnded={next} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
    <footer>☿ &nbsp; Your music stays in its original folder. My Herald remembers its place, not a copy of the sound.</footer>
  </section>;
}
