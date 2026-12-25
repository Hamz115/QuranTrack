import { useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react';

interface Drag {
  id: number;
  x: number;
  y: number;
  width: number;
  offset: number;
  horizontal: boolean;
}

interface PageDragOptions {
  enabled: boolean;
  page: number;
  portion?: string;
  previous: boolean;
  next: boolean;
  hold: RefObject<number | undefined>;
  turn: (step: 1 | -1) => void;
}

const translate = (x: number) => `translate3d(${x}px, 0, 0)`;

// Only the track moves during a drag. Leave all three fitted sheets mounted
// and avoid a React render or line measurement on every pointer move.
export function usePageDrag({ enabled, page, portion, previous, next, hold, turn }: PageDragOptions) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const settling = useRef<Animation | null>(null);
  const suppressWord = useRef(false);

  useLayoutEffect(() => {
    const element = track.current;
    const reset = () => {
      window.clearTimeout(hold.current);
      drag.current = null;
      settling.current?.cancel();
      settling.current = null;
      if (element) element.style.transform = '';
    };
    window.addEventListener('resize', reset);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('resize', reset);
      window.removeEventListener('blur', reset);
      reset();
    };
  }, [enabled, page, portion, hold]);

  function settle(commit: boolean) {
    const gesture = drag.current;
    drag.current = null;
    const element = track.current;
    if (!gesture?.offset || !element) return;
    const { offset, width } = gesture;
    const step = offset > 0 ? 1 : -1;
    const end = commit ? step * width : 0;
    const distance = Math.abs(end - offset) / width;
    const animation = element.animate(
      [{ transform: translate(offset) }, { transform: translate(end) }],
      {
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 110 + distance * 160,
        easing: 'cubic-bezier(.2,.7,.25,1)',
        fill: 'forwards',
      },
    );
    settling.current = animation;
    animation.onfinish = () => {
      if (settling.current !== animation) return;
      if (commit) {
        // Keep the final frame until React promotes the already painted sheet.
        turn(step);
      } else {
        element.style.transform = '';
        animation.cancel();
        settling.current = null;
      }
    };
  }

  function cancel() {
    window.clearTimeout(hold.current);
    suppressWord.current = true;
    settle(false);
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (settling.current || !event.isPrimary || (window.visualViewport?.scale ?? 1) > 1) {
      cancel();
      return;
    }
    suppressWord.current = false;
    if (event.pointerType !== 'touch') return;
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      width: event.currentTarget.clientWidth, offset: 0, horizontal: false,
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId || !track.current) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.horizontal) {
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dx) < 1.6 * Math.abs(dy)) return cancel();
      window.clearTimeout(hold.current);
      suppressWord.current = true;
      gesture.horizontal = true;
    }
    // RTL: the following page starts one width to the left. Clamp at both
    // portion edges, including a neighbour whose QPC font is still loading.
    gesture.offset = Math.max(previous ? -gesture.width : 0, Math.min(next ? gesture.width : 0, dx));
    track.current.style.transform = translate(gesture.offset);
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    move(event);
    const gesture = drag.current;
    if (gesture) settle(Math.abs(gesture.offset) >= Math.max(48, gesture.width * .2));
  }

  return {
    track,
    suppressWord,
    stopTracking: () => { drag.current = null; },
    handlers: enabled ? {
      onPointerDown: start,
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: cancel,
    } : {},
  };
}
