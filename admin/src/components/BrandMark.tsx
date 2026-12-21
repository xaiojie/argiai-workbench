import React from 'react';

export const BrandMark: React.FC<{ height?: number; showWordmark?: boolean }> = ({
  height = 22,
  showWordmark = true,
}) => (
  <span className="inline-flex items-center select-none" style={{ gap: Math.round(height * 0.34) }}>
    <img
      src="/img/brand/argi-icon.png"
      alt="Argi"
      style={{ height, width: 'auto' }}
      className="object-contain"
      draggable={false}
    />
    {showWordmark && (
      <img
        src="/img/brand/argi-wordmark.png"
        alt="ARGI"
        style={{ height: Math.round(height * 0.5), width: 'auto' }}
        className="object-contain dark:invert dark:brightness-200"
        draggable={false}
      />
    )}
  </span>
);
