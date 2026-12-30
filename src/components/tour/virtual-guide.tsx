'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ArrowRight, Hand, MessageCircle, MousePointer2, X } from 'lucide-react';
import { AnimatedChatBubble } from './chat-bubble';
import { useAdaptiveBubblePosition, useReducedMotion, useTourAnimationQueue, type TourPhase } from './hooks';
import { tourSteps, welcomeMessages, type Point, type Rect, type Size, type TourRole } from './model';

export function TourGuideCursor({ point, phase }: { point: Point; phase: TourPhase }) {
  return <div className="tour-cursor" data-tour-cursor data-phase={phase} style={{ transform: `translate3d(${point.x}px,${point.y}px,0)` }} aria-hidden="true">
    {phase === 'click' && <span className="tour-ripple"/>}
    <MousePointer2 className="tour-pointer" size={27} fill="#2563eb" stroke="white" strokeWidth={2}/>
  </div>;
}

function Spotlight({ rect, phase }: { rect: Rect | null; phase: TourPhase }) {
  if (!rect) return <div key="shade" className="tour-shade"/>;
  return <div key="spotlight" className="tour-spotlight" data-tour-spotlight data-phase={phase} style={{
    left: rect.left - 5, top: rect.top - 5, width: rect.width + 10, height: rect.height + 10,
  }}/>;
}

function Welcome({ name, reduced, start, close }: { name: string; reduced: boolean; start: () => void; close: () => void }) {
  const messages = useMemo(() => welcomeMessages(name), [name]);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(-1);
  const messagesRef = useRef<HTMLDivElement>(null);
  const revealed = reduced ? messages.length - 1 : index;
  const ready = reduced || finished === messages.length - 1;
  useEffect(() => {
    // The introduction is its own screen; keep the hidden dashboard from
    // showing a scrollbar or scrolling underneath it. Restore for the tour.
    const root = document.documentElement;
    const previousOverflow = root.style.getPropertyValue('overflow');
    const previousPriority = root.style.getPropertyPriority('overflow');
    root.style.setProperty('overflow', 'hidden');
    return () => {
      if (previousOverflow) root.style.setProperty('overflow', previousOverflow, previousPriority);
      else root.style.removeProperty('overflow');
    };
  }, []);
  useEffect(() => {
    if (finished !== index || index >= messages.length - 1 || reduced) return;
    const timeout = window.setTimeout(() => setIndex(i => i + 1), 330);
    return () => window.clearTimeout(timeout);
  }, [finished, index, messages.length, reduced]);
  useEffect(() => {
    const element = messagesRef.current;
    if (!element) return;
    const update = () => { element.scrollTop = element.scrollHeight; };
    const observer = new ResizeObserver(update);
    for (const child of element.children) observer.observe(child);
    update();
    return () => observer.disconnect();
  }, [revealed]);
  return <div className="tour-welcome-screen">
    <button className="tour-icon-button tour-welcome-dismiss" data-guide-focus type="button" onClick={close} aria-label="Dismiss tour"><X size={20}/></button>
    <section className="tour-welcome" data-tour-welcome>
      <h2 className="tour-welcome-sender" id="rentping-guide-title"><strong>RentPing</strong><span> · Guide</span></h2>
      <div className="tour-welcome-messages" ref={messagesRef}>
        {messages.slice(0, revealed + 1).map((message, i) => <div className="tour-welcome-row" key={i}>
          <span className="tour-guide-avatar" data-current={i === revealed} aria-hidden="true"><MessageCircle size={19} strokeWidth={2}/></span>
          <AnimatedChatBubble message={message} reduced={reduced} forceComplete={i < revealed}
            onComplete={() => setFinished(old => Math.max(old, i))}/>
        </div>)}
      </div>
      {ready && <footer className="tour-welcome-actions">
        <button type="button" className="button button-outline" onClick={close}>No thanks</button>
        <button type="button" className="button button-primary" onClick={start}>Yes, show me <ArrowRight size={16}/></button>
      </footer>}
    </section>
  </div>;
}

function GuidedSteps({ role, reduced, close }: { role: TourRole; reduced: boolean; close: () => void }) {
  const steps = useMemo(() => tourSteps(role), [role]);
  const [index, setIndex] = useState(0);
  const [revision, setRevision] = useState(0);
  const [forced, setForced] = useState(false);
  const [done, setDone] = useState(false);
  const [size, setSize] = useState<Size>({ width: 64, height: 48 });
  const pathname = usePathname();
  const queue = useTourAnimationQueue(steps[index], `${index}:${revision}`, reduced);
  const controls = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const position = useAdaptiveBubblePosition(queue.cursor, queue.highlight, size, controls);
  const resize = useCallback((next: Size) => setSize(old => old.width === next.width && old.height === next.height ? old : next), []);
  const revealDone = useCallback(() => setDone(true), []);
  const explaining = (queue.phase === 'explain' && pathname === steps[index].route) || queue.phase === 'error';
  // If a previously started navigation settles after Previous was pressed,
  // recover the correct route instead of typing beside the wrong interface.
  useEffect(() => {
    if (queue.phase !== 'explain' || pathname === steps[index].route) return;
    const timeout = window.setTimeout(() => {
      setForced(false); setDone(false); setRevision(v => v + 1);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [queue.phase, pathname, steps, index]);
  useEffect(() => { skip.current?.focus(); }, []);
  const changeStep = (next: number) => {
    setForced(false);
    setDone(false);
    setSize({ width: 64, height: 48 });
    setIndex(next);
  };
  const advance = () => {
    if (!explaining) return;
    if (!done && queue.phase !== 'error' && !reduced) { setForced(true); return; }
    if (index === steps.length - 1) close();
    else changeStep(index + 1);
  };
  const message = queue.phase === 'error'
    ? "I couldn't find this part of the dashboard. You can continue to the next step or finish the tour."
    : steps[index].message;
  return <>
    <Spotlight rect={queue.highlight} phase={queue.phase}/>
    <button type="button" className="tour-tap-surface" tabIndex={-1} aria-hidden="true" disabled={!explaining} onClick={advance}/>
    <TourGuideCursor point={queue.cursor} phase={queue.phase}/>
    {explaining && <div className="tour-positioned-bubble" data-tour-position data-side={position.side}
      style={{
        '--tour-x': `${position.x}px`, '--tour-y': `${position.y}px`,
        '--tour-vw': `${position.available.width}px`, '--tour-vh': `${position.available.height}px`,
      } as CSSProperties}>
      <AnimatedChatBubble key={queue.key + ':' + queue.phase} message={message} reduced={reduced}
        forceComplete={forced || queue.phase === 'error'} onComplete={revealDone} onResize={resize} guideIdentity onAdvance={advance}/>
    </div>}
    <div className="tour-controls" ref={controls} data-tour-controls>
      <h2 className="tour-sr-only" id="rentping-guide-title">RentPing guide</h2>
      <span className="tour-sr-only" aria-live="polite">Step {index + 1} of {steps.length}</span>
      <button className="tour-back" type="button" aria-label="Previous" title="Previous step" disabled={index === 0} onClick={() => changeStep(index - 1)}><ChevronLeft size={16}/></button>
      <button className="tour-continue" type="button" disabled={!explaining} onClick={advance}
        aria-label={index === steps.length - 1 && (done || reduced) ? 'Finish tour' : 'Continue tour'}>
        <Hand size={17} strokeWidth={1.8}/><span>Tap anywhere to continue</span>
      </button>
      <div className="tour-progress-dots" aria-hidden="true">{steps.map((step, i) => <span key={step.id} data-current={i === index} data-past={i < index}/>)}</div>
      <button className="tour-skip" type="button" onClick={close} ref={skip}>Skip</button>
    </div>
  </>;
}

function GuideSession({ name, role, app, close }: { name: string; role: TourRole; app: RefObject<HTMLDivElement | null>; close: () => void }) {
  const reduced = useReducedMotion();
  const [started, setStarted] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = app.current;
    const oldInert = root?.inert ?? false;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root?.setAttribute('inert', '');
    dialog.current?.querySelector<HTMLElement>('[data-guide-focus]')?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); return; }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"])') ?? []);
      const first = focusable[0], last = focusable.at(-1);
      if (!first || !last) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !dialog.current?.contains(document.activeElement))) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.current?.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    const popstate = () => close();
    window.addEventListener('keydown', keydown);
    window.addEventListener('popstate', popstate);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('popstate', popstate);
      root?.toggleAttribute('inert', oldInert);
      if (previous?.isConnected && previous !== document.body) previous.focus({ preventScroll: true });
      else root?.querySelector<HTMLElement>('[data-tour-replay]')?.focus({ preventScroll: true });
    };
  }, [app, close]);
  return createPortal(<div className="tour-layer" role="dialog" aria-modal="true" aria-labelledby="rentping-guide-title"
    ref={dialog} data-tour-active data-reduced={reduced} data-dev={process.env.NODE_ENV !== 'production'}>
    {started ? <GuidedSteps role={role} reduced={reduced} close={close}/> : <Welcome name={name} reduced={reduced} start={() => setStarted(true)} close={close}/>}
  </div>, document.body);
}

export function VirtualGuide({ name, role, userId, manual, app, onClose }: {
  name: string; role: TourRole; userId?: string; manual: boolean; app: RefObject<HTMLDivElement | null>; onClose: () => void;
}) {
  const [open, setOpen] = useState(manual);
  const storageKey = `rentping:guide:v1:${role}:${userId ?? 'demo'}`;
  useEffect(() => {
    if (manual || role === 'demo' || !userId) return;
    let seen = false;
    try { seen = localStorage.getItem(storageKey) === 'seen'; } catch { /* storage may be disabled */ }
    if (seen) return;
    const timeout = window.setTimeout(() => setOpen(true), 550);
    return () => window.clearTimeout(timeout);
  }, [manual, role, userId, storageKey]);
  const close = useCallback(() => {
    try { localStorage.setItem(storageKey, 'seen'); } catch { /* remain functional without storage */ }
    setOpen(false);
    onClose();
  }, [storageKey, onClose]);
  return open ? <GuideSession name={name} role={role} app={app} close={close}/> : null;
}
