import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export function PWAInstallButton({ fullWidth = false }: { fullWidth?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  useBodyScrollLock(showIOSGuide);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`${fullWidth ? 'w-full' : ''} min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md hover:bg-[#2B2926] transition-colors whitespace-nowrap`}
      >
        <Download className="w-4 h-4 text-[#C6A969]" />
        Install Mobile App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${fullWidth ? 'w-full' : ''} min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#F2EDE4] border border-[#E7E0D3] text-[#1C1B19] text-sm font-medium rounded-md hover:bg-[#E7E0D3] transition-colors whitespace-nowrap`}
        >
          <Smartphone className="w-4 h-4 text-[#785D2A]" />
          Add to Home Screen
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1C1B19]/50 p-4 pb-safe overscroll-none"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm max-h-sheet overflow-y-auto overscroll-contain bg-white border border-[#E7E0D3] rounded-t-2xl sm:rounded-lg p-6 shadow-2xl animate-sheet-up">
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
                  Install on iPhone
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-2 -mr-2 text-[#6B655B]"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-[#6B655B] space-y-2.5 list-decimal list-inside leading-relaxed">
                <li>Tap the <strong>Share</strong> icon in Safari&apos;s bottom toolbar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch Well Stitch Tailor full-screen.</li>
              </ol>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] bg-[#1C1B19] text-[#FAF8F4] text-sm font-medium rounded-md"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
