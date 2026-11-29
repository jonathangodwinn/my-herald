import React from 'react';

export default function ApolloMini({ playing = false, className = '' }) {
  return (
    <span className={`apollo-medallion ${playing ? 'is-playing' : 'is-resting'} ${className}`} role="img" aria-label="Apollo playing his golden lyre">
      <img src="./apollo-lyre.gif" alt="" draggable="false" />
      <span className="apollo-medallion-ring" aria-hidden="true" />
      <span className="apollo-medallion-glint" aria-hidden="true" />
    </span>
  );
}
