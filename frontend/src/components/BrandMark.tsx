import React from 'react';

interface BrandMarkProps {
  height?: number;
  showWordmark?: boolean;
}

/**
 * 官方 ARGI 组合商标（与阿吉社区同源素材）；
 * 深色模式下对字标做反白滤镜处理，确保清晰可读。
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ height = 24, showWordmark = true }) => {
  return (
    <span className="inline-flex items-center select-none" style={{ gap: Math.round(height * 0.36) }}>
      <img
        src={import.meta.env.BASE_URL + 'img/brand/argi-icon.png'}
        alt="Argi"
        style={{ height, width: 'auto' }}
        className="object-contain"
        draggable={false}
      />
      {showWordmark && (
        <img
          src={import.meta.env.BASE_URL + 'img/brand/argi-wordmark.png'}
          alt="ARGI"
          style={{ height: Math.round(height * 0.5), width: 'auto' }}
          className="object-contain dark:invert dark:brightness-200"
          draggable={false}
        />
      )}
    </span>
  );
};
