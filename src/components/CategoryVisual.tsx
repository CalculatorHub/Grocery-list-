import { useState } from 'react';
import { LanguageCode } from '../types/grocery';

export type PopularItemVisualId = 'sunflower-oil' | 'bread-loaf';

interface CategoryVisualProps {
  categoryId: string;
  imageUrl?: string;
  itemVisualId?: PopularItemVisualId;
  alt: string;
  lang: LanguageCode;
  className?: string;
}

/**
 * Renders either the generated 1:1 studio product photograph (with an automatic
 * fallback to bespoke studio SVG artwork if loading fails) or a bespoke multi-layered
 * studio vector illustration for individual items or secondary categories.
 */
export function CategoryVisual({
  categoryId,
  imageUrl,
  itemVisualId,
  alt,
  className = '',
}: CategoryVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative aspect-square w-full rounded-[18px] bg-white/70 dark:bg-white/[0.06] border border-white/80 dark:border-white/[0.12] shadow-[0_4px_14px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.08)] group-hover:border-[#16883B]/45 dark:group-hover:border-[#28C75E]/60 overflow-hidden flex items-center justify-center transition-colors duration-150 ${className}`}
    >
      {itemVisualId ? (
        <PopularItemVectorArtwork itemVisualId={itemVisualId} />
      ) : imageUrl && !imgFailed ? (
        <img
          src={imageUrl}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.04]"
        />
      ) : (
        <CategoryVectorArtwork categoryId={categoryId} />
      )}
    </div>
  );
}

function PopularItemVectorArtwork({ itemVisualId }: { itemVisualId: PopularItemVisualId }) {
  if (itemVisualId === 'sunflower-oil') {
    return (
      <svg viewBox="0 0 120 120" className="w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="oil-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEFDF7" />
            <stop offset="100%" stopColor="#F5F0DC" />
          </linearGradient>
          <linearGradient id="oil-fluid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FCD34D" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <rect width="120" height="120" fill="url(#oil-bg)" />
        <ellipse cx="60" cy="100" rx="28" ry="6" fill="#D6CEB2" opacity="0.55" />
        {/* Bottle Cap & Neck */}
        <rect x="52" y="16" width="16" height="9" rx="2.5" fill="#15803D" />
        <path d="M53 25 L67 25 L70 36 L50 36 Z" fill="#FDE68A" stroke="#D97706" strokeWidth="1.2" />
        {/* Bottle Handle */}
        <path d="M74 44 C85 44, 86 68, 76 70" fill="none" stroke="#FCD34D" strokeWidth="5" strokeLinecap="round" />
        {/* Bottle Body */}
        <rect x="40" y="35" width="38" height="63" rx="10" fill="url(#oil-fluid)" stroke="#D97706" strokeWidth="1.3" />
        {/* Specular Shine */}
        <rect x="44" y="42" width="5" height="46" rx="2.5" fill="#FFFBEB" opacity="0.5" />
        {/* Label */}
        <rect x="44" y="54" width="30" height="28" rx="4" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1" />
        {/* Sunflower Emblem */}
        <circle cx="59" cy="66" r="7" fill="#FBBF24" />
        <circle cx="59" cy="66" r="3.5" fill="#78350F" />
        <path d="M49 77 H69" stroke="#15803D" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  // Bread Loaf
  return (
    <svg viewBox="0 0 120 120" className="w-full h-full" aria-hidden="true">
      <defs>
        <linearGradient id="bread-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDFBF7" />
          <stop offset="100%" stopColor="#F3EBDD" />
        </linearGradient>
        <linearGradient id="bread-crust" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#bread-bg)" />
      <ellipse cx="60" cy="94" rx="38" ry="7" fill="#D5C8B4" opacity="0.6" />
      {/* Wooden board */}
      <rect x="20" y="84" width="80" height="8" rx="4" fill="#C29B6C" />
      {/* Main Loaf Back */}
      <path d="M28 52 C28 34, 48 30, 66 30 C84 30, 94 38, 94 52 L94 84 L28 84 Z" fill="url(#bread-crust)" />
      {/* Front Sliced Face */}
      <path d="M24 56 C24 40, 38 35, 50 35 C62 35, 76 40, 76 56 L74 84 L26 84 Z" fill="#D97706" />
      <path d="M28 57 C28 44, 40 39, 50 39 C60 39, 72 44, 72 57 L70 81 L30 81 Z" fill="#FEF3C7" />
      {/* Second leaning slice */}
      <path d="M46 60 C46 46, 56 42, 66 42 C76 42, 86 46, 86 60 L84 85 L48 85 Z" fill="#B45309" />
      <path d="M50 61 C50 49, 58 46, 66 46 C74 46, 82 49, 82 61 L80 82 L52 82 Z" fill="#FFFBEB" />
      {/* Soft crumb texture dots */}
      <circle cx="62" cy="60" r="1.4" fill="#E5C07B" />
      <circle cx="70" cy="66" r="1.6" fill="#E5C07B" />
      <circle cx="60" cy="72" r="1.3" fill="#E5C07B" />
    </svg>
  );
}

function CategoryVectorArtwork({ categoryId }: { categoryId: string }) {
  switch (categoryId) {
    case 'dry-fruits-cereals':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Ceramic bowl of oats */}
          <ellipse cx="60" cy="78" rx="34" ry="12" fill="#e5d5bc" />
          <path d="M26 76 C26 98, 94 98, 94 76 Z" fill="#d9cbb3" />
          <path d="M29 75 C42 66, 78 66, 91 75 C78 82, 42 82, 29 75 Z" fill="#f3e3c6" />
          {/* Oats texture dots */}
          <circle cx="48" cy="74" r="2.2" fill="#c89d66" />
          <circle cx="58" cy="72" r="2.5" fill="#b8844c" />
          <circle cx="70" cy="74" r="2.2" fill="#c89d66" />
          <circle cx="62" cy="76" r="2" fill="#d4a76a" />
          {/* Almonds */}
          <ellipse cx="38" cy="48" rx="7" ry="12" transform="rotate(-28 38 48)" fill="#9c5a25" />
          <ellipse cx="52" cy="40" rx="7" ry="12" transform="rotate(15 52 40)" fill="#b36b2e" />
          {/* Cashews */}
          <path d="M72 34 C84 32, 88 46, 76 52 C72 54, 70 48, 74 44 C77 41, 74 37, 72 34 Z" fill="#f5dfb3" stroke="#d8b878" strokeWidth="1" />
          <path d="M84 48 C95 46, 98 58, 86 64 C82 65, 81 60, 84 56 C87 53, 85 50, 84 48 Z" fill="#f5dfb3" stroke="#d8b878" strokeWidth="1" />
          {/* Raisins */}
          <circle cx="44" cy="61" r="4" fill="#5e2a40" />
          <circle cx="65" cy="54" r="3.8" fill="#4a1f31" />
          <circle cx="77" cy="62" r="3.5" fill="#5e2a40" />
        </svg>
      );

    case 'kitchen-must-haves':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Mixer grinder */}
          <rect x="24" y="64" width="32" height="32" rx="6" fill="#2f6f4e" />
          <rect x="28" y="74" width="24" height="12" rx="2" fill="#ffffff" opacity="0.9" />
          <circle cx="40" cy="80" r="4" fill="#1b4332" />
          <path d="M30 34 L50 34 L47 64 L33 64 Z" fill="#d1d5db" stroke="#9ca3af" strokeWidth="1.5" />
          <rect x="28" y="29" width="24" height="6" rx="2" fill="#1f2937" />
          {/* Insulated water bottle */}
          <rect x="64" y="38" width="16" height="58" rx="6" fill="#4b9c73" />
          <rect x="67" y="30" width="10" height="8" rx="2" fill="#1f2937" />
          {/* Steel canister */}
          <rect x="85" y="58" width="20" height="38" rx="3" fill="#e5e7eb" stroke="#9ca3af" strokeWidth="1.2" />
          <rect x="84" y="54" width="22" height="5" rx="2" fill="#6b7280" />
        </svg>
      );

    case 'beverages':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Mango juice bottle */}
          <path d="M30 42 L44 42 L47 52 L47 94 C47 96 45 98 42 98 L32 98 C29 98 27 96 27 94 L27 52 Z" fill="#f59e0b" />
          <rect x="33" y="34" width="8" height="8" rx="1.5" fill="#d97706" />
          <rect x="28" y="60" width="18" height="20" rx="2" fill="#fffbeb" opacity="0.92" />
          {/* Coffee jar */}
          <rect x="52" y="48" width="24" height="48" rx="4" fill="#5c3a21" />
          <rect x="54" y="41" width="20" height="7" rx="2" fill="#92400e" />
          <rect x="54" y="60" width="20" height="18" rx="2" fill="#fef3c7" />
          {/* Tea cup */}
          <path d="M80 72 L102 72 C102 88, 97 96, 91 96 C85 96, 80 88, 80 72 Z" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
          <path d="M102 76 C108 76, 108 86, 101 87" fill="none" stroke="#cbd5e1" strokeWidth="2.5" />
          <path d="M87 64 C85 59, 89 56, 87 51" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M94 64 C92 59, 96 56, 94 51" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'namkeen-chips':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Snack pouch */}
          <rect x="22" y="28" width="38" height="58" rx="5" fill="#dc2626" />
          <rect x="26" y="38" width="30" height="26" rx="3" fill="#fef08a" />
          <circle cx="41" cy="51" r="8" fill="#f59e0b" />
          {/* Ceramic bowl of chips & mixture */}
          <path d="M46 72 L102 72 C100 94, 88 98, 74 98 C60 98, 48 94, 46 72 Z" fill="#1e3a2f" />
          <ellipse cx="64" cy="68" rx="11" ry="6" transform="rotate(-18 64 68)" fill="#fbbf24" stroke="#d97706" strokeWidth="1" />
          <ellipse cx="80" cy="66" rx="11" ry="6" transform="rotate(14 80 66)" fill="#fcd34d" stroke="#d97706" strokeWidth="1" />
          <ellipse cx="74" cy="72" rx="12" ry="6" fill="#f59e0b" stroke="#b45309" strokeWidth="1" />
          <circle cx="58" cy="72" r="2.5" fill="#b45309" />
          <circle cx="88" cy="72" r="2.5" fill="#b91c1c" />
        </svg>
      );

    case 'biscuits-cookies':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Biscuit pack */}
          <rect x="20" y="34" width="44" height="56" rx="6" fill="#16A34A" />
          <rect x="25" y="42" width="34" height="28" rx="3" fill="#ECFDF5" />
          {/* Stacked cookies */}
          <circle cx="76" cy="74" r="20" fill="#d97706" />
          <circle cx="76" cy="74" r="17" fill="#f59e0b" />
          <circle cx="69" cy="68" r="2.5" fill="#5c2d16" />
          <circle cx="82" cy="71" r="2.5" fill="#5c2d16" />
          <circle cx="75" cy="81" r="2.5" fill="#5c2d16" />
          <circle cx="66" cy="79" r="2" fill="#5c2d16" />
          {/* Second cookie leaning */}
          <circle cx="56" cy="82" r="15" fill="#e09f3e" stroke="#b45309" strokeWidth="1.2" />
          <circle cx="52" cy="79" r="2" fill="#5c2d16" />
          <circle cx="60" cy="84" r="2" fill="#5c2d16" />
        </svg>
      );

    case 'instant-frozen-food':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Noodle cup */}
          <path d="M26 52 L64 52 L58 94 L32 94 Z" fill="#ef4444" />
          <rect x="24" y="47" width="42" height="6" rx="2" fill="#ffffff" stroke="#e5e7eb" strokeWidth="1" />
          <path d="M34 47 C38 36, 52 36, 56 47" fill="none" stroke="#fbbf24" strokeWidth="3" />
          {/* Fries carton */}
          <path d="M68 58 L98 58 L94 94 L72 94 Z" fill="#b91c1c" />
          <rect x="72" y="34" width="5" height="26" rx="2" fill="#fcd34d" />
          <rect x="79" y="29" width="5" height="31" rx="2" fill="#fbbf24" />
          <rect x="86" y="35" width="5" height="25" rx="2" fill="#fcd34d" />
          <rect x="91" y="40" width="4" height="20" rx="2" fill="#f59e0b" />
        </svg>
      );

    case 'sweets-chocolates':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Chocolate bar */}
          <rect x="24" y="32" width="42" height="58" rx="4" fill="#5c2d16" />
          <rect x="29" y="37" width="14" height="14" rx="2" fill="#7c3f23" />
          <rect x="47" y="37" width="14" height="14" rx="2" fill="#7c3f23" />
          <rect x="29" y="55" width="14" height="14" rx="2" fill="#7c3f23" />
          <rect x="47" y="55" width="14" height="14" rx="2" fill="#7c3f23" />
          <path d="M22 64 L68 64 L68 92 C68 94 66 96 64 96 L26 96 C24 96 22 94 22 92 Z" fill="#7e22ce" />
          {/* Laddoo plate */}
          <ellipse cx="82" cy="86" rx="22" ry="7" fill="#e5e7eb" />
          <circle cx="76" cy="77" r="9" fill="#f59e0b" />
          <circle cx="90" cy="77" r="9" fill="#f97316" />
          <circle cx="83" cy="66" r="9" fill="#fbbf24" />
        </svg>
      );

    case 'ice-creams':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Ice cream tub */}
          <path d="M24 58 L64 58 L60 94 L28 94 Z" fill="#fde68a" />
          <rect x="22" y="52" width="44" height="7" rx="3" fill="#d97706" />
          <rect x="30" y="67" width="28" height="16" rx="3" fill="#ffffff" opacity="0.85" />
          {/* Waffle cone */}
          <path d="M70 58 L98 58 L84 96 Z" fill="#d97706" />
          <line x1="74" y1="66" x2="94" y2="66" stroke="#b45309" strokeWidth="1.2" />
          <line x1="78" y1="76" x2="90" y2="76" stroke="#b45309" strokeWidth="1.2" />
          {/* Scoops */}
          <circle cx="84" cy="49" r="13" fill="#f472b6" />
          <circle cx="84" cy="37" r="10" fill="#fef3c7" />
          <circle cx="84" cy="26" r="3.5" fill="#dc2626" />
        </svg>
      );

    case 'sauces-spreads':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Ketchup bottle */}
          <path d="M30 42 L48 42 L51 54 L51 94 C51 96 49 98 46 98 L32 98 C29 98 27 96 27 94 L27 54 Z" fill="#dc2626" />
          <rect x="34" y="30" width="10" height="12" rx="2" fill="#ffffff" stroke="#d1d5db" strokeWidth="1" />
          <rect x="30" y="60" width="18" height="22" rx="2" fill="#ffffff" />
          <circle cx="39" cy="71" r="5" fill="#ef4444" />
          {/* Jam jar */}
          <rect x="60" y="52" width="34" height="44" rx="6" fill="#9d174d" />
          <rect x="63" y="45" width="28" height="8" rx="2" fill="#fbbf24" />
          <rect x="64" y="62" width="26" height="20" rx="2" fill="#fff1f2" />
        </svg>
      );

    case 'gourmet-world-food':
      return (
        <svg viewBox="0 0 120 120" className="w-4/5 h-4/5" aria-hidden="true">
          {/* Olive oil bottle */}
          <rect x="28" y="44" width="20" height="52" rx="4" fill="#3f6212" />
          <rect x="34" y="26" width="8" height="18" rx="1.5" fill="#65a30d" />
          <rect x="34" y="23" width="8" height="5" rx="1" fill="#a16207" />
          <rect x="30" y="58" width="16" height="22" rx="2" fill="#fefce8" />
          {/* Pasta box */}
          <rect x="56" y="40" width="36" height="56" rx="4" fill="#166534" />
          <rect x="62" y="52" width="24" height="26" rx="3" fill="#fef3c7" />
          <rect x="65" y="58" width="18" height="4" rx="2" fill="#f59e0b" transform="rotate(-18 74 60)" />
          <rect x="65" y="68" width="18" height="4" rx="2" fill="#f59e0b" transform="rotate(14 74 70)" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 120 120" className="w-3/4 h-3/4" aria-hidden="true">
          <rect x="26" y="34" width="68" height="58" rx="10" fill="#16A34A" opacity="0.16" />
          <rect x="36" y="44" width="48" height="38" rx="6" fill="#16A34A" opacity="0.35" />
        </svg>
      );
  }
}
