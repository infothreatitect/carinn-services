import React from 'react';
import { BRAND_LOGO_PATH } from '../data/brandData';

interface BrandLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-28 w-28',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'light',
  size = 'md',
  showWordmark = true,
  className = '',
}) => {
  const isDark = variant === 'dark';
  const isSmall = size === 'sm';

  return (
    <div className={`inline-flex items-center ${isSmall ? 'gap-2' : 'gap-2 sm:gap-3'} select-none min-w-0 ${className}`}>
      <div
        className={`${SIZE_MAP[size]} shrink-0 rounded-full p-0.5 flex items-center justify-center overflow-hidden transition-transform duration-300 ${
          isDark
            ? 'bg-[#FAF6F0] ring-1 ring-[#C49A65]/60 shadow-[0_6px_20px_rgba(0,0,0,0.45)]'
            : 'bg-[#FAF6F0] ring-1 ring-[#C49A65]/40 shadow-[0_4px_14px_rgba(33,26,20,0.08)]'
        }`}
      >
        <img
          src={BRAND_LOGO_PATH}
          alt="CARINN SERVICES Official Logo"
          className="h-full w-full object-contain rounded-full"
        />
      </div>
      {showWordmark && (
        <div className="flex flex-col leading-none min-w-0">
          <span
            className={`font-display font-bold whitespace-nowrap ${
              isSmall
                ? 'text-xs tracking-[0.08em]'
                : 'tracking-[0.08em] min-[375px]:tracking-[0.12em] sm:tracking-[0.16em] text-[11px] min-[375px]:text-xs sm:text-base'
            } ${isDark ? 'text-[#FAF6F0]' : 'text-[#211A14]'}`}
          >
            CARINN SERVICES
          </span>
          <span
            className={`mt-1 font-medium uppercase whitespace-nowrap ${
              isSmall
                ? 'text-[8px] tracking-[0.12em]'
                : 'text-[7.5px] min-[375px]:text-[8px] sm:text-[10px] tracking-[0.14em] min-[375px]:tracking-[0.18em] sm:tracking-[0.24em]'
            } ${isDark ? 'text-[#E9D3B3]' : 'text-[#817466]'}`}
          >
            CARE FOR EVERY RIDE
          </span>
        </div>
      )}
    </div>
  );
};
