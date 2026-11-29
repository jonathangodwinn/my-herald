import React from 'react';

export default function ApolloMini({ playing = false }) {
  return (
    <span
      className={`apollo-mini-portrait ${playing ? 'is-playing' : 'is-resting'}`}
      role="img"
      aria-label={playing ? 'Apollo is playing the lyre' : 'Apollo, keeper of the music hall'}
    >
      <img className="apollo-mini-image" src="./apollo-medallion.webp" alt="" />
      <span className="apollo-mini-outer-halo" />
      <span className="apollo-mini-string-glint" />
      <span className="apollo-mini-hand-light" />
      <span className="apollo-mini-spark apollo-mini-spark-one">✦</span>
      <span className="apollo-mini-spark apollo-mini-spark-two">✧</span>
    </span>
  );
}
