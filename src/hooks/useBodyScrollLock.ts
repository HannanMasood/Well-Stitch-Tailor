import { useEffect } from 'react';

let lockCount = 0;
let previousBodyOverflow = '';
let previousBodyOverscroll = '';
let previousHtmlOverflow = '';

/**
 * Reference-counted body scroll lock for modals, drawers, and bottom sheets.
 * Safe when multiple dialogs stack (e.g., ConfirmDialog over a form modal).
 */
export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;

    if (lockCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      previousBodyOverscroll = document.body.style.overscrollBehavior;
      previousHtmlOverflow = document.documentElement.style.overflow;

      document.body.style.overflow = 'hidden';
      document.body.style.overscrollBehavior = 'none';
      document.documentElement.style.overflow = 'hidden';
      document.body.classList.add('modal-scroll-locked');
    }
    lockCount += 1;

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
        document.body.style.overscrollBehavior = previousBodyOverscroll;
        document.documentElement.style.overflow = previousHtmlOverflow;
        document.body.classList.remove('modal-scroll-locked');
      }
    };
  }, [active]);
}
