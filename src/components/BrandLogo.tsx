import { useState } from 'react';

export const BRAND_LOGO_SRC = '/brand/well-stitch-logo.png';
export const BRAND_LOGO_HD_SRC = '/brand/well-stitch-logo-1024.png';

interface BrandLogoProps {
  /** Pixel box size or responsive Tailwind sizing class */
  className?: string;
  /** Wrap inside a subtle warm ivory circle so bronze details stay crisp on dark surfaces */
  onDark?: boolean;
  /** Optional alt text */
  alt?: string;
  /** Use the 1024px high-resolution crest (ideal for splash screen & print slips) */
  hd?: boolean;
  /** Eager load above-the-fold marks */
  eager?: boolean;
}

export function BrandLogo({
  className = 'w-10 h-10',
  onDark = false,
  alt = 'Well Stitch Tailor logo',
  hd = false,
  eager = true,
}: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} shrink-0 rounded-full flex items-center justify-center font-display font-semibold tracking-tight select-none ${
          onDark
            ? 'bg-[#FAF8F4] text-[#785D2A] border border-[#E7E0D3]'
            : 'bg-[#F2EDE4] text-[#785D2A] border border-[#E7E0D3]'
        }`}
        aria-label={alt}
      >
        WS
      </div>
    );
  }

  if (onDark) {
    return (
      <div
        className={`${className} shrink-0 rounded-full bg-[#FAF8F4] p-[2px] flex items-center justify-center shadow-xs overflow-hidden`}
      >
        <img
          src={hd ? BRAND_LOGO_HD_SRC : BRAND_LOGO_SRC}
          alt={alt}
          width={hd ? 1024 : 512}
          height={hd ? 1024 : 512}
          loading={eager ? 'eager' : 'lazy'}
          decoding={eager ? 'sync' : 'async'}
          onError={() => setFailed(true)}
          className="w-full h-full object-contain object-center select-none pointer-events-none"
          draggable={false}
        />
      </div>
    );
  }

  return (
    <img
      src={hd ? BRAND_LOGO_HD_SRC : BRAND_LOGO_SRC}
      alt={alt}
      width={hd ? 1024 : 512}
      height={hd ? 1024 : 512}
      loading={eager ? 'eager' : 'lazy'}
      decoding={eager ? 'sync' : 'async'}
      onError={() => setFailed(true)}
      className={`${className} shrink-0 object-contain object-center select-none pointer-events-none`}
      draggable={false}
    />
  );
}
