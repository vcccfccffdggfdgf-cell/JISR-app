import React, { useState } from 'react';
import { HeartHandshake } from 'lucide-react';

interface AppImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const AppImage: React.FC<AppImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackTitle,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className="w-full h-full bg-gradient-to-br from-[#EEF2F7] via-[#E2E8F0] to-[#FEF3C7]/60 flex flex-col items-center justify-center gap-2 p-6 text-center text-[#1B2A41]"
        role="img"
        aria-label={alt}
      >
        <HeartHandshake className="w-10 h-10 opacity-75" strokeWidth={1.6} />
        {fallbackTitle && (
          <span className="text-sm font-semibold max-w-[24ch] leading-snug">{fallbackTitle}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
