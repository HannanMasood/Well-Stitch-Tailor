import { useEffect } from 'react';

/**
 * Tracks the mobile virtual keyboard height via window.visualViewport,
 * exposes it as CSS variable `--kb-inset` (equivalent to viewInsets.bottom),
 * and smoothly scrolls focused form fields into view inside their scroll container
 * so the keyboard or sticky bars never hide active inputs.
 */
export function useViewportKeyboard(): void {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    let scrollTimer: number | null = null;

    const updateKeyboardInset = () => {
      if (!vv) {
        root.style.setProperty('--kb-inset', '0px');
        return;
      }
      const layoutHeight = window.innerHeight;
      const occluded = Math.max(0, Math.round(layoutHeight - vv.height - vv.offsetTop));
      // Ignore tiny browser toolbar shifts (< 80px); treat >= 80px as an open keyboard.
      const inset = occluded >= 80 ? occluded : 0;
      root.style.setProperty('--kb-inset', `${inset}px`);
      root.classList.toggle('keyboard-open', inset > 0);
    };

    const isFormField = (el: EventTarget | null): el is HTMLElement => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const type = (el as HTMLInputElement).type;
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'hidden'].includes(type);
      }
      return el.isContentEditable;
    };

    const scrollFocusedIntoView = (target: HTMLElement) => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      // Delay slightly so Android/iOS keyboard resize settles before centering field.
      scrollTimer = window.setTimeout(() => {
        if (document.activeElement !== target) return;
        try {
          target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        } catch {
          target.scrollIntoView();
        }
      }, 240);
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (!isFormField(e.target)) return;
      // Only auto-scroll aggressively on touch / narrow screens
      if (window.innerWidth <= 1024 || 'ontouchstart' in window) {
        scrollFocusedIntoView(e.target);
      }
    };

    const handleFocusOut = () => {
      if (scrollTimer !== null) {
        window.clearTimeout(scrollTimer);
        scrollTimer = null;
      }
      window.setTimeout(() => {
        if (!isFormField(document.activeElement)) {
          updateKeyboardInset();
        }
      }, 100);
    };

    updateKeyboardInset();
    if (vv) {
      vv.addEventListener('resize', updateKeyboardInset);
      vv.addEventListener('scroll', updateKeyboardInset);
    }
    window.addEventListener('orientationchange', updateKeyboardInset);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      if (vv) {
        vv.removeEventListener('resize', updateKeyboardInset);
        vv.removeEventListener('scroll', updateKeyboardInset);
      }
      window.removeEventListener('orientationchange', updateKeyboardInset);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      root.style.setProperty('--kb-inset', '0px');
      root.classList.remove('keyboard-open');
    };
  }, []);
}
