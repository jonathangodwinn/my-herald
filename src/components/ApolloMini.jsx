import React from 'react';

export default function ApolloMini({ playing = false }) {
  return (
    <svg className={`apollo-mini-portrait ${playing ? 'is-playing' : ''}`} viewBox="0 0 56 56" role="img" aria-label={playing ? 'Apollo plays the lyre' : 'Apollo holds the lyre'}>
      <defs>
        <radialGradient id="apollo-mini-disc" cx="50%" cy="35%" r="70%"><stop stopColor="#66502f"/><stop offset=".7" stopColor="#283329"/><stop offset="1" stopColor="#141b16"/></radialGradient>
        <linearGradient id="apollo-mini-gold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0bd"/><stop offset=".48" stopColor="#d4a653"/><stop offset="1" stopColor="#93652f"/></linearGradient>
      </defs>
      <circle cx="28" cy="28" r="25.5" fill="url(#apollo-mini-disc)" stroke="#c59b58" strokeWidth="1.15"/>
      <circle cx="28" cy="28" r="21.5" fill="none" stroke="#e7c77f" strokeOpacity=".28" strokeWidth=".55"/>
      <g className="apollo-mini-rays" stroke="#e3bd70" strokeOpacity=".65" strokeWidth=".8" strokeLinecap="round">
        <path d="M28 4v4M28 48v4M4 28h4M48 28h4M11 11l3 3M42 42l3 3M45 11l-3 3M14 42l-3 3"/>
      </g>
      <g fill="url(#apollo-mini-gold)" stroke="#896332" strokeWidth=".45">
        <path d="M17 27c-1-8 4-15 11-15 5 0 9 4 9 9 0 3-1 5-3 7l-1 6H20l-1-7z"/>
        <path d="M18 34c-3 3-4 8-3 13h26c0-6-3-11-8-13l-3-2h-8z"/>
      </g>
      <path d="M25 17c3-3 7-1 8 2l-2 5 4 4-6 2-4-3 1-5-3-3z" fill="#293329"/>
      <path d="M17 15c3-5 9-7 15-4l4 4-7-1-3 3-4-2-4 4z" fill="url(#apollo-mini-gold)"/>
      <g className="apollo-mini-lyre" fill="none" stroke="url(#apollo-mini-gold)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M37 18c-4 5-5 14-3 20 2 6 7 8 11 5 4-3 5-9 3-16"/>
        <path d="M37 18c3 3 6 4 9 2 2-1 3-3 4-5"/>
        <path d="M39 21l3 20M43 21l2 20M47 20l1 18"/>
      </g>
      <path className="apollo-mini-arm" d="M18 35l10 4 11-8" fill="none" stroke="url(#apollo-mini-gold)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"/>
      <path className="apollo-mini-pluck" d="M38 31l4-3" fill="none" stroke="#fff0bb" strokeWidth="1.5" strokeLinecap="round"/>
      <path className="apollo-mini-spark" d="M43 12l1.4 3 3 1.2-3 1.2-1.4 3-1.2-3-3-1.2 3-1.2z" fill="#f0d38d"/>
    </svg>
  );
}
