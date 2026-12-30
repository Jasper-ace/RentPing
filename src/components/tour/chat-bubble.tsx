'use client';

import { useEffect, useRef } from 'react';
import { MessageCircle } from 'lucide-react';
import { useTypewriter } from './hooks';
import type { Size } from './model';

export function TypingIndicator() {
  return <span className="tour-typing-indicator" aria-hidden="true"><i/><i/><i/></span>;
}

export function TypewriterText({ text, typing }: { text: string; typing: boolean }) {
  return <span className="tour-typewriter" aria-hidden="true">{text}{typing && <span className="tour-caret"/>}</span>;
}

interface BubbleProps {
  message: string;
  reduced: boolean;
  forceComplete?: boolean;
  onComplete?: () => void;
  onResize?: (size: Size) => void;
  guideIdentity?: boolean;
  onAdvance?: () => void;
}

/** Intrinsic content sizes, with a FLIP resize animation (no reserved final text). */
export function AnimatedChatBubble({ message, reduced, forceComplete, onComplete, onResize, guideIdentity, onAdvance }: BubbleProps) {
  const { text, phase, complete } = useTypewriter(message, reduced, forceComplete);
  const node = useRef<HTMLDivElement>(null);
  const visual = useRef<HTMLButtonElement>(null);
  const notified = useRef<string | null>(null);

  useEffect(() => {
    if (phase === 'done' && notified.current !== message) {
      notified.current = message;
      onComplete?.();
    }
  }, [phase, message, onComplete]);

  useEffect(() => {
    const element = node.current, surface = visual.current;
    if (!element || !surface) return;
    let last: Size | undefined;
    let animation: Animation | undefined;
    const observer = new ResizeObserver(() => {
      // offsetWidth/Height are untransformed layout dimensions. Positioning uses
      // those, while the visual bubble animates from its prior actual size.
      const size = { width: element.offsetWidth, height: element.offsetHeight };
      onResize?.(size);
      if (!reduced && last && (last.width !== size.width || last.height !== size.height)) {
        const transform = getComputedStyle(surface).transform;
        const current = transform === 'none' ? { a: 1, d: 1 } : new DOMMatrixReadOnly(transform);
        animation?.cancel();
        // Bound visual scaling on line wraps or a user-requested instant reveal;
        // the complete text must remain legible even during a large size change.
        const scale = (value: number) => Math.min(1.10, Math.max(.82, value));
        animation = surface.animate([
          { transform: `scale(${scale(last.width * current.a / size.width)}, ${scale(last.height * current.d / size.height)})` },
          { transform: 'scale(1, 1)' },
        ], { duration: 180, easing: 'cubic-bezier(.2,.75,.25,1)' });
      }
      last = size;
    });
    observer.observe(element);
    return () => { observer.disconnect(); animation?.cancel(); };
  }, [reduced, onResize]);

  return <div className="tour-bubble-wrap" ref={node} data-tour-message data-phase={phase}>
    <button ref={visual} type="button" className="tour-bubble" onClick={phase === 'done' && onAdvance ? onAdvance : complete}
      aria-label={phase === 'done' ? (onAdvance ? 'Continue tour from message' : 'Message complete') : 'Reveal full message'} tabIndex={phase === 'done' ? -1 : 0}>
      {guideIdentity && phase !== 'indicator' && <span className="tour-bubble-identity" aria-hidden="true"><span className="tour-bubble-avatar"><MessageCircle size={12}/></span>RentPing guide</span>}
      {phase === 'indicator' ? <TypingIndicator/> : <TypewriterText text={text} typing={phase === 'typing'}/>}
    </button>
    <span className="tour-sr-only" role="status" aria-live="polite" aria-atomic="true">{phase === 'done' ? message : ''}</span>
  </div>;
}
