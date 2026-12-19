import React from 'react';
import { Language } from '../types/jisr';

interface JisrLogoProps {
  variant?: 'navy' | 'white';
  size?: 'sm' | 'md' | 'lg';
  lang?: Language;
}

export const JisrLogo: React.FC<JisrLogoProps> = ({
  variant = 'navy',
  size = 'md',
  lang = 'en',
}) => {
  const isWhite = variant === 'white';
  const strokeColor = isWhite ? '#FFFFFF' : '#0F213B';
  const accentColor = isWhite ? '#93C5FD' : '#1D4ED8';
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 36 36"
        className={`${iconSize} shrink-0`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="8"
          stroke={strokeColor}
          strokeOpacity={isWhite ? 0.3 : 0.16}
          strokeWidth="1.5"
        />
        <path
          d="M7 22.5H29"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M9.5 22.5C11.5 14.5 24.5 14.5 26.5 22.5"
          stroke={accentColor}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M18 16.5V22.5M12.5 18.6V22.5M23.5 18.6V22.5"
          stroke={strokeColor}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`${textSize} font-bold tracking-tight ${isWhite ? 'text-white' : 'text-[#0F213B]'}`}
      >
        {lang === 'ar' ? 'جسر' : 'Jisr'}
      </span>
    </span>
  );
};
