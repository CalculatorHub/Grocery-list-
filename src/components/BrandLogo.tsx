import { useState } from 'react';
import manaGroceryLogo from '../assets/images/mana_grocery_logo_1797909382023.jpg';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-8 h-8 rounded-[10px]',
  md: 'w-10 h-10 rounded-[12px]',
  lg: 'w-11 h-11 rounded-[14px]',
  xl: 'w-16 h-16 rounded-[22px]',
};

/**
 * Mana Grocery iOS Liquid Glass brand icon with crisp SVG fallback.
 */
export function BrandLogo({ size = 'sm', className = '' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  return (
    <span
      className={`${SIZE_CLASSES[size]} relative inline-flex items-center justify-center shrink-0 overflow-hidden bg-gradient-to-br from-[#16A34A] via-[#28C75E] to-[#0D9488] shadow-[0_6px_16px_rgba(22,163,74,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] border border-white/35 dark:border-white/25 ${className}`}
    >
      {!failed ? (
        <img
          src={manaGroceryLogo}
          alt="Mana Grocery logo"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover scale-[1.08]"
          draggable={false}
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          className="w-[72%] h-[72%]"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M14 27h36l-4 21a4 4 0 0 1-4 3H22a4 4 0 0 1-4-3L14 27Z" />
          <path d="M23 27l6-12h6l6 12" />
          <path d="M24 35v9M32 35v9M40 35v9" strokeOpacity="0.85" />
        </svg>
      )}
    </span>
  );
}
