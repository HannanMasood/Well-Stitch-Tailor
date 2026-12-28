import { useRef, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  children: ReactNode;
}

const THRESHOLD = 68;
const LOCK_DISTANCE = 8;

function shouldIgnoreTouchTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  // Never hijack drags starting inside modals, dialogs, form controls, or horizontal scrollers.
  if (
    target.closest(
      '[role="dialog"], input, textarea, select, [data-no-pull], .scroll-x-strip, .overflow-x-auto',
    )
  ) {
    return true;
  }
  // If any scrollable ancestor inside the page is scrolled down, let that container scroll back up first.
  let el: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight + 2 &&
      el.scrollTop > 1
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const directionRef = useRef<'vertical' | 'horizontal' | null>(null);
  const pullDistRef = useRef(0);
  const [pullDist, setPullDist] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const resetGesture = () => {
    startYRef.current = null;
    startXRef.current = null;
    directionRef.current = null;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing || e.touches.length !== 1) return;
    if (document.body.classList.contains('modal-scroll-locked')) return;
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    if (scrollTop > 1 || shouldIgnoreTouchTarget(e.target)) {
      resetGesture();
      return;
    }
    startYRef.current = e.touches[0].clientY;
    startXRef.current = e.touches[0].clientX;
    directionRef.current = null;
    pullDistRef.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null || startXRef.current === null || refreshing) return;
    if (e.touches.length !== 1) {
      resetGesture();
      setPullDist(0);
      pullDistRef.current = 0;
      return;
    }
    const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
    if (scrollTop > 1) {
      resetGesture();
      if (pullDistRef.current !== 0) {
        pullDistRef.current = 0;
        setPullDist(0);
      }
      return;
    }

    const deltaY = e.touches[0].clientY - startYRef.current;
    const deltaX = e.touches[0].clientX - startXRef.current;

    if (directionRef.current === null) {
      if (Math.abs(deltaX) < LOCK_DISTANCE && Math.abs(deltaY) < LOCK_DISTANCE) {
        return;
      }
      // Lock gesture axis once user drags meaningfully; horizontal drags abort pull-to-refresh.
      if (Math.abs(deltaX) >= Math.abs(deltaY)) {
        directionRef.current = 'horizontal';
        resetGesture();
        return;
      }
      directionRef.current = 'vertical';
    }

    if (directionRef.current === 'vertical' && deltaY > 6) {
      const damped = Math.min(96, deltaY * 0.46);
      pullDistRef.current = damped;
      setPullDist(damped);
    } else if (pullDistRef.current !== 0) {
      pullDistRef.current = 0;
      setPullDist(0);
    }
  };

  const handleTouchEnd = async () => {
    const finalDist = pullDistRef.current;
    if (startYRef.current === null && finalDist === 0) return;
    resetGesture();

    if (finalDist >= THRESHOLD * 0.72 && !refreshing) {
      setRefreshing(true);
      pullDistRef.current = 46;
      setPullDist(46);
      try {
        await onRefresh();
      } finally {
        setTimeout(() => {
          setRefreshing(false);
          pullDistRef.current = 0;
          setPullDist(0);
        }, 320);
      }
    } else {
      pullDistRef.current = 0;
      setPullDist(0);
    }
  };

  const showIndicator = pullDist > 12 || refreshing;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative flex-1 flex flex-col min-w-0 touch-pan-y"
    >
      <div
        className="lg:hidden overflow-hidden flex items-center justify-center transition-[height] duration-150 shrink-0"
        style={{ height: showIndicator ? `${Math.min(54, pullDist)}px` : '0px' }}
        aria-hidden={!showIndicator}
      >
        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#785D2A]">
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`}
            style={{
              transform: refreshing ? undefined : `rotate(${Math.min(270, pullDist * 3.5)}deg)`,
            }}
          />
          <span>
            {refreshing
              ? 'Syncing workshop...'
              : pullDist >= THRESHOLD * 0.72
              ? 'Release to sync'
              : 'Pull to sync'}
          </span>
        </div>
      </div>
      {children}
    </div>
  );
}
