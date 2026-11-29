import React, { useCallback, useEffect, useRef, useState } from 'react';
import ApolloMini from './ApolloMini.jsx';

function clock(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function ApolloStand({ tracks = [], onAddTracks, onRemoveTrack, onClose, onExposeControls, onPlaybackState }) {
  const audio = useRef(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [error, setError] = useState('');
  const track = tracks[index];

  useEffect(() => {
    const player = audio.current;
    setCurrentTime(0);
    setDuration(0);
    if (!player || !track) {
      if (player) { player.pause(); player.removeAttribute('src'); player.load(); }
      setPlaying(false);
      return;
    }
    player.src = track.url;
    player.load();
    if (playing) player.play().catch(() => { setPlaying(false); setError('The melody could not be opened. Please add the file again.'); });
  }, [track?.url]);

  const seek = useCallback(seconds => {
    const player = audio.current;
    if (!player || !Number.isFinite(seconds)) return;
    const next = Math.max(0, Math.min(Number(seconds), duration || Number(seconds)));
    player.currentTime = next;
    setCurrentTime(next);
  }, [duration]);

  const toggle = useCallback(async () => {
    if (!track) { onAddTracks?.(); return; }
    setError('');
    if (playing) { audio.current?.pause(); setPlaying(false); }
    else {
      try { await audio.current?.play(); setPlaying(true); }
      catch (_) { setError('This melody could not be played. Please re-add it from your device.'); }
    }
  }, [track, playing, onAddTracks]);

  const next = useCallback(() => {
    if (!tracks.length) return;
    if (tracks.length === 1) {
      if (audio.current) { audio.current.currentTime = 0; audio.current.play().catch(() => setPlaying(false)); }
      return;
    }
    const nextIndex = shuffle ? Math.floor(Math.random() * tracks.length) : (index + 1) % tracks.length;
    setIndex(nextIndex);
    setPlaying(true);
  }, [tracks.length, index, shuffle]);

  const previous = useCallback(() => {
    if (!tracks.length) return;
    if (audio.current && audio.current.currentTime > 3) { audio.current.currentTime = 0; return; }
    if (tracks.length === 1) { if (audio.current) audio.current.currentTime = 0; return; }
    setIndex(i => (shuffle ? Math.floor(Math.random() * tracks.length) : (i - 1 + tracks.length) % tracks.length));
    setPlaying(true);
  }, [tracks.length, shuffle]);

  useEffect(() => {
    onExposeControls?.({ toggle, seek, next, previous });
  }, [onExposeControls, toggle, seek, next, previous]);

  useEffect(() => {
    onPlaybackState?.({ playing, trackName: track?.name || '', currentTime, duration, trackIndex: index, trackCount: tracks.length });
  }, [playing, track?.name, currentTime, duration, index, tracks.length, onPlaybackState]);

  const handleEnded = () => {
    if (repeat && audio.current) {
      audio.current.currentTime = 0;
      audio.current.play().catch(() => setPlaying(false));
    } else if (tracks.length > 1) next();
    else setPlaying(false);
  };

  const chooseTrack = async selectedIndex => {
    setIndex(selectedIndex);
    setError('');
    setPlaying(true);
  };

  const removeTrack = item => {
    if (item.path === track?.path) { audio.current?.pause(); setPlaying(false); setCurrentTime(0); }
    onRemoveTrack?.(item);
    setIndex(current => Math.max(0, Math.min(current, tracks.length - 2)));
  };

  return <section className="apollo-panel apollo-hall" aria-label="Apollo's Stand music station">
    <div className="apollo-cosmos" aria-hidden="true">
      <img src="./crossroads-night.webp" alt="" />
      <svg viewBox="0 0 600 220" className="apollo-cosmos-lyre">
        <defs><linearGradient id="hall-gold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0c2"/><stop offset=".5" stopColor="#d4a24f"/><stop offset="1" stopColor="#8f5f2e"/></linearGradient></defs>
        <g fill="none" stroke="url(#hall-gold)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M258 178 C235 132 242 60 280 30 C316 3 350 27 341 64 C336 84 310 85 304 66 C300 51 313 42 326 49" strokeWidth="6"/>
          <path d="M342 64 C350 112 371 160 405 179 C434 196 455 176 450 150 C444 119 419 97 392 89" strokeWidth="6"/>
          <path d="M281 30 C306 49 321 68 341 64" strokeWidth="3"/>
          <path d="M278 175 Q351 199 432 178" strokeWidth="6"/>
          <path d="M289 56 L303 170 M306 50 L318 176 M324 58 L334 180 M342 69 L350 181 M360 80 L367 181 M379 86 L385 181 M398 93 L401 181 M417 106 L417 180" strokeWidth="1.5" opacity=".8"/>
        </g>
        <circle cx="355" cy="191" r="7" fill="#f0c56d"/><path d="M355 174v34M338 191h34M343 179l24 24M367 179l-24 24" stroke="#e0b45d" strokeWidth="1.5" opacity=".7"/>
      </svg>
      <span className="apollo-cosmos-star star-a">✦</span><span className="apollo-cosmos-star star-b">✧</span><span className="apollo-cosmos-star star-c">✦</span>
      <span className="apollo-cosmos-meteor" />
    </div>
    <header className="apollo-heading">
      <div className="apollo-emblem" aria-hidden="true"><ApolloMini playing={playing} /></div>
      <div><small>THE SUNLIT MUSIC HALL</small><h2>Apollo's Stand</h2><p>Let the strings carry the silence.</p></div>
      <button className="modal-close" onClick={onClose} aria-label="Close Apollo's Stand">×</button>
    </header>
    <div className="apollo-now">
      <div className={playing ? 'apollo-lyre-stage is-playing' : 'apollo-lyre-stage'} aria-hidden="true">
        <span className="apollo-lyre-orbit orbit-one"/><span className="apollo-lyre-orbit orbit-two"/>
        <span className="apollo-lyre-symbol">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <defs><linearGradient id="apollo-stage-gold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0c2"/><stop offset=".55" stopColor="var(--gold)"/><stop offset="1" stopColor="#8c6034"/></linearGradient></defs>
            <g fill="none" stroke="url(#apollo-stage-gold)" strokeLinecap="round" strokeLinejoin="round">
              <path d="M29 77 C16 54 17 25 36 15 C54 5 69 15 66 32 C64 44 49 44 47 33 C46 27 53 22 59 26" strokeWidth="5"/>
              <path d="M66 32 C69 55 81 74 70 82 C58 91 40 85 29 77" strokeWidth="5"/>
              <path d="M29 77 Q51 88 70 82" strokeWidth="4"/>
              <path d="M37 28 L42 78 M45 23 L49 81 M53 23 L56 83 M61 30 L63 83" strokeWidth="1.5"/>
            </g>
            <circle cx="51" cy="85" r="3.5" fill="var(--gold-bright)"/>
          </svg>
        </span>
      </div>
      <div className="apollo-track-info"><small>NOW PLAYING</small><strong>{track?.name || 'The hall awaits its first melody'}</strong><span>{track ? 'Your own music, kept on your device' : 'Bring piano, harp, or any music you love'}</span></div>
    </div>
    <div className="apollo-timeline">
      <div className="apollo-time-labels"><span>{clock(currentTime)}</span><span>{clock(duration)}</span></div>
      <input aria-label="Seek through the current melody" type="range" min="0" max={Math.max(1, duration || 1)} step="0.1" value={Math.min(currentTime, duration || 1)} disabled={!duration} onChange={event => seek(Number(event.target.value))} />
    </div>
    <div className="apollo-controls">
      <button onClick={previous} disabled={!tracks.length} title="Previous track">⏮</button>
      <button className={shuffle ? 'apollo-mode active' : 'apollo-mode'} onClick={() => setShuffle(value => !value)} title={shuffle ? 'Shuffle is on' : 'Turn shuffle on'}>⤨</button>
      <button className="apollo-play" onClick={toggle} title={playing ? 'Pause' : 'Play'}>{playing ? 'Ⅱ' : '▶'}</button>
      <button onClick={next} disabled={!tracks.length} title="Next track">⏭</button>
      <button className={repeat ? 'apollo-mode active' : 'apollo-mode'} onClick={() => setRepeat(value => !value)} title={repeat ? 'Repeat is on' : 'Turn repeat on'}>↻</button>
      <button className="apollo-add" onClick={onAddTracks}>＋ Add music</button>
    </div>
    {error && <p className="apollo-error" role="alert">{error}</p>}
    <div className="apollo-library"><small>YOUR REPERTOIRE · {tracks.length} TRACK{tracks.length === 1 ? '' : 'S'}</small>
      {tracks.length ? tracks.map((item, i) => <div className={i === index ? 'apollo-list-row active' : 'apollo-list-row'} key={item.id || item.url}>
        <button className="apollo-track-select" onClick={() => chooseTrack(i)}>{i === index && playing ? '♫' : '♬'} <span>{item.name}</span></button>
        <button className="apollo-remove" onClick={() => removeTrack(item)} title="Remove from Apollo's repertoire">×</button>
      </div>) : <p className="apollo-empty">No music has yet been brought to the stand.</p>}
    </div>
    <audio ref={audio} onLoadedMetadata={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)} onDurationChange={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)} onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime || 0)} onEnded={handleEnded} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
    <footer>☼ &nbsp; Your music stays in its original folder. My Herald remembers its place, not a copy of the sound.</footer>
  </section>;
}
