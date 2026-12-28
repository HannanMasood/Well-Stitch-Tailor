import { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';

interface SplashScreenProps {
  /** True once Firebase Auth and initial config/session check have completed */
  ready: boolean;
  /** Optional subtitle below the crest */
  subtitle?: string;
  /** Minimum visible time so the fade/scale entrance finishes smoothly (ms) */
  minDisplayMs?: number;
  /** Safety fallback timeout so slow/offline networks never hang (ms) */
  maxTimeoutMs?: number;
}

export function SplashScreen({
  ready,
  subtitle = 'Bespoke Atelier · Karachi',
  minDisplayMs = 680,
  maxTimeoutMs = 3200,
}: SplashScreenProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    const minTimer = window.setTimeout(() => setMinElapsed(true), minDisplayMs);
    const maxTimer = window.setTimeout(() => setTimedOut(true), maxTimeoutMs);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, [minDisplayMs, maxTimeoutMs]);

  useEffect(() => {
    if ((ready && minElapsed) || timedOut) {
      setExiting(true);
      const unmountTimer = window.setTimeout(() => setUnmounted(true), 420);
      return () => window.clearTimeout(unmountTimer);
    }
  }, [ready, minElapsed, timedOut]);

  if (unmounted) return null;

  return (
    <div
      className={`no-print fixed inset-0 z-[100] bg-[#FAF8F4] flex flex-col items-center justify-center pt-safe pb-safe px-safe transition-opacity duration-400 ease-out ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label="Loading Well Stitch Tailor"
    >
      <div className="flex flex-col items-center justify-center text-center px-8 max-w-sm w-full">
        <div className="animate-splash-logo">
          <BrandLogo
            hd
            eager
            alt="Well Stitch Tailor — Shalwar Kameez & National Suit Specialists, Est. 1998"
            className="w-44 h-44 sm:w-52 sm:h-52 md:w-56 md:h-56"
          />
        </div>

        <div className="mt-5 animate-splash-caption">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#785D2A] font-medium">
            {subtitle}
          </p>
        </div>

        <div
          className="mt-6 w-28 h-[2px] rounded-full bg-[#E7E0D3] overflow-hidden animate-splash-caption"
          aria-hidden="true"
        >
          <div className="h-full w-1/2 rounded-full bg-[#9A7B3E] animate-splash-line" />
        </div>
      </div>
    </div>
  );
}
