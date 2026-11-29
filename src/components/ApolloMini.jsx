import React from 'react';

export default function ApolloMini({ playing = false }) {
  return (
    <span
      className={`apollo-mini-portrait ${playing ? 'is-playing' : 'is-resting'}`}
      role="img"
      aria-label={playing ? 'Apollo is plucking the lyre' : 'Apollo holds the lyre'}
    >
      <img className="apollo-mini-image" src="./apollo-medallion.webp" alt="" />
      <span className="apollo-mini-outer-halo" />
      <svg className="apollo-mini-gesture" viewBox="0 0 56 56" aria-hidden="true">
        <defs>
          <linearGradient id="apollo-gesture-gold" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#fff5cf" />
            <stop offset=".52" stopColor="#f0c76d" />
            <stop offset="1" stopColor="#a97735" />
          </linearGradient>
        </defs>
        <g className="apollo-mini-plucking-hand" fill="none" stroke="url(#apollo-gesture-gold)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M25 39c3.1-2.3 5-5 6.5-8.3l2.3-5.2c.55-1.25 2.15-.95 2.05.45l-.45 4.25 2.35-4.25c.7-1.2 2.2-.55 1.75.8l-1.4 4.55 2.2-2.9c.85-1.1 2.1-.2 1.35 1.05l-2.4 4.15c-1.55 2.75-3.8 5.1-6.7 6.8" strokeWidth="1.3" />
          <path d="M31 32.5l2-4.5M34.1 32l2-4.8M37 33l1.9-3.2" strokeWidth=".85" opacity=".9" />
        </g>
      </svg>
      <span className="apollo-mini-string-glint" />
      <span className="apollo-mini-strum" />
      <span className="apollo-mini-spark apollo-mini-spark-one">✦</span>
      <span className="apollo-mini-spark apollo-mini-spark-two">✧</span>
    </span>
  );
}
