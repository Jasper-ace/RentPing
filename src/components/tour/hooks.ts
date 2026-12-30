'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type RefObject } from 'react';
import { chooseBubblePosition, rectAt, splitGraphemes, typingDelay, type Point, type Rect, type Side, type Size, type TourStep } from './model';

const motionQuery = '(prefers-reduced-motion: reduce)';
function subscribeMotion(notify: () => void) {
  const query = window.matchMedia(motionQuery);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}
export function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, () => window.matchMedia(motionQuery).matches, () => false);
}

export function useTypewriter(message: string, reduced: boolean, forceComplete = false) {
  const letters = useMemo(() => splitGraphemes(message), [message]);
  const [progress, setProgress] = useState({ message, indicator: true, count: 0 });
  const [revealed, setRevealed] = useState<string | null>(null);
  const indicator = progress.message !== message || progress.indicator;
  const count = progress.message === message ? progress.count : 0;
  const done = reduced || forceComplete || revealed === message || count >= letters.length;
  const phase = done ? 'done' : indicator ? 'indicator' : 'typing';
  useEffect(() => {
    if (done) return;
    const timeout = window.setTimeout(() => {
      setProgress({ message, indicator: false, count: count + 1 });
    }, indicator ? 400 + Math.random() * 300 : typingDelay(letters[count - 1] ?? ''));
    return () => window.clearTimeout(timeout);
  }, [done, message, indicator, count, letters]);
  return {
    text: done ? message : letters.slice(0, count).join(''),
    phase,
    complete: useCallback(() => setRevealed(message), [message]),
  } as const;
}

function subscribeViewport(notify: () => void) {
  window.addEventListener('resize', notify);
  const observer = new ResizeObserver(notify);
  observer.observe(document.documentElement);
  return () => { window.removeEventListener('resize', notify); observer.disconnect(); };
}
export function useViewport() {
  const width = useSyncExternalStore(subscribeViewport, () => document.documentElement.clientWidth || window.innerWidth, () => 1280);
  const height = useSyncExternalStore(subscribeViewport, () => document.documentElement.clientHeight || window.innerHeight, () => 720);
  return { width, height };
}

const toRect = (element: HTMLElement): Rect => {
  const r = element.getBoundingClientRect();
  return rectAt(r.left, r.top, r.width, r.height);
};
const sameRect = (a: Rect | null, b: Rect) => a && Math.abs(a.left - b.left) < .5 &&
  Math.abs(a.top - b.top) < .5 && Math.abs(a.width - b.width) < .5 && Math.abs(a.height - b.height) < .5;

export function useAdaptiveBubblePosition(cursor: Point, target: Rect | null, bubble: Size, controls: RefObject<HTMLDivElement | null>) {
  const viewport = useViewport();
  const [navigation, setNavigation] = useState<Rect | null>(null);
  const [previous, setPrevious] = useState<Side>('below');
  useEffect(() => {
    const update = () => {
      if (!controls.current) return;
      const rect = toRect(controls.current);
      setNavigation(old => sameRect(old, rect) ? old : rect);
    };
    const observer = new ResizeObserver(update);
    if (controls.current) observer.observe(controls.current);
    window.addEventListener('resize', update);
    const frame = requestAnimationFrame(update);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); window.removeEventListener('resize', update); };
  }, [controls]);
  const available = { width: viewport.width, height: navigation ? Math.max(120, navigation.top - 8) : viewport.height };
  const position = chooseBubblePosition(cursor, bubble, available, target, navigation, previous);
  useEffect(() => {
    if (position.side === previous) return;
    const frame = requestAnimationFrame(() => setPrevious(position.side));
    return () => cancelAnimationFrame(frame);
  }, [position.side, previous]);
  return { ...position, available };
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new DOMException('Cancelled', 'AbortError')); return; }
    const abort = () => { window.clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); };
    const timer = window.setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}
function findTarget(selector: string, inView = false): HTMLElement | null {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find(el => {
    const rect = toRect(el);
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' &&
      (!inView || (rect.right > 4 && rect.left >= -1 && rect.top >= -1 && rect.bottom <= window.innerHeight + 1));
  }) ?? null;
}
async function waitForTarget(selector: string, signal: AbortSignal, route?: string, inView = false) {
  const deadline = performance.now() + 12_000;
  while (performance.now() < deadline) {
    signal.throwIfAborted();
    const element = (!route || window.location.pathname === route) && findTarget(selector, inView);
    if (element) return element;
    await pause(70, signal);
  }
  throw new Error('The interface did not finish loading.');
}
async function waitForStable(element: HTMLElement, signal: AbortSignal, reduced: boolean) {
  if (reduced) { await pause(30, signal); return; }
  await pause(110, signal);
  let previous = toRect(element), stable = 0;
  for (let i = 0; i < 32; i++) {
    await pause(32, signal);
    const current = toRect(element);
    stable = sameRect(previous, current) ? stable + 1 : 0;
    if (stable >= 3) return;
    previous = current;
  }
}
async function bringIntoView(element: HTMLElement, signal: AbortSignal, reduced: boolean) {
  const rect = toRect(element);
  if (rect.top < 75 || rect.bottom > window.innerHeight * .75 || rect.left < 0 || rect.right > window.innerWidth) {
    // A fixed header and the tour controls need room on small screens.
    if (rect.top < 0 || rect.bottom > window.innerHeight * .75) {
      element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
    } else if (rect.top < 75 && !element.closest('.topbar, .sidebar')) {
      window.scrollBy({ top: rect.top - 100, behavior: reduced ? 'instant' : 'smooth' });
    }
  }
  await waitForStable(element, signal, reduced);
}
const pointAt = (r: Rect): Point => ({
  x: Math.max(8, Math.min(document.documentElement.clientWidth - 20, r.left + Math.min(r.width * .55, 42))),
  y: Math.max(8, Math.min(window.innerHeight - 24, r.top + Math.min(r.height * .55, 24))),
});

export type TourPhase = 'moving' | 'hover' | 'click' | 'loading' | 'explain' | 'error';
type QueueState = { key: string; phase: TourPhase; cursor: Point; highlight: Rect | null };
const initialState: QueueState = { key: '', phase: 'moving', cursor: { x: 40, y: 90 }, highlight: null };

/** One cancellable animation run per step. Route transitions do not restart it. */
export function useTourAnimationQueue(step: TourStep | undefined, runKey: string, reduced: boolean) {
  const [state, setState] = useState<QueueState>(initialState);
  const key = step ? runKey + ':' + step.id : '';
  useEffect(() => {
    if (!step) return;
    const controller = new AbortController(), signal = controller.signal;
    const duration = (ms: number) => pause(reduced ? 20 : ms, signal);
    let hovered: HTMLElement | null = null;
    let stopTracking: (() => void) | undefined;
    const update = (phase: TourPhase, cursor?: Point, highlight?: Rect | null) => {
      if (signal.aborted) return;
      setState(old => ({ key, phase, cursor: cursor ?? old.cursor, highlight: highlight === undefined ? old.highlight : highlight }));
    };
    async function moveAndClick(element: HTMLElement) {
      await bringIntoView(element, signal, reduced);
      update('moving', pointAt(toRect(element)), null);
      await duration(510);
      hovered = element;
      element.setAttribute('data-tour-hover', 'true');
      update('hover', undefined, toRect(element));
      await duration(180);
      update('click');
      await duration(210);
      signal.throwIfAborted();
      // Only explicit, non-mutating guide controls and navigation links are clicked.
      element.click();
      element.removeAttribute('data-tour-hover');
      hovered = null;
      update('loading', undefined, null);
    }
    async function run() {
      await pause(0, signal);
      update('moving', undefined, null);
      // Close a menu left open by a previous step before explaining underlying
      // controls. If we're navigating, the actual sidebar link will close it.
      if (!(step!.navigate && window.location.pathname !== step!.route)) {
        const overlay = findTarget('.overlay');
        if (overlay) { overlay.click(); await duration(240); }
      }
      if (step!.navigate && window.location.pathname !== step!.route) {
        const selector = `[data-tour-nav="${step!.route}"]`;
        if (!findTarget(selector, true)) {
          const menu = findTarget('[data-tour="sidebar-toggle"]', true);
          if (menu && window.innerWidth <= 760) {
            await moveAndClick(menu);
            await duration(250);
          }
        }
        const link = await waitForTarget(selector, signal, undefined, true);
        await moveAndClick(link);
      }
      let target = await waitForTarget(`[data-tour="${step!.target}"]`, signal, step!.route);
      if (step!.click) {
        await moveAndClick(target);
        await duration(230);
        // On phones the opened navigation covers its own toggle; point at the
        // actual visible menu instead of highlighting an obscured button.
        if (step!.target === 'sidebar-toggle' && window.innerWidth <= 760) {
          target = findTarget('.sidebar.mobile-open [data-tour-nav]', true) ?? target;
        }
      }
      await bringIntoView(target, signal, reduced);
      const rect = toRect(target);
      update('moving', pointAt(rect), null);
      await duration(510);
      signal.throwIfAborted();
      update('explain', pointAt(toRect(target)), toRect(target));
      const track = () => {
        if (signal.aborted || !target.isConnected) return;
        const nextRect = toRect(target);
        setState(old => sameRect(old.highlight, nextRect) ? old : { ...old, cursor: pointAt(nextRect), highlight: nextRect });
      };
      const observer = new ResizeObserver(track);
      observer.observe(target);
      window.addEventListener('resize', track);
      window.addEventListener('scroll', track, true);
      stopTracking = () => { observer.disconnect(); window.removeEventListener('resize', track); window.removeEventListener('scroll', track, true); };
    }
    void run().catch(error => {
      if (!signal.aborted && error?.name !== 'AbortError') update('error', undefined, null);
    });
    return () => {
      controller.abort();
      if (hovered) hovered.removeAttribute('data-tour-hover');
      stopTracking?.();
    };
  }, [step, key, reduced]);
  return state.key === key ? state : { ...state, key, phase: 'moving' as const, highlight: null };
}
