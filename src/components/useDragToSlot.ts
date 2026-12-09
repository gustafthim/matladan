"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { DragSource, DropTarget } from "@/lib/plan/placing";
import type { SlotId } from "@/lib/plan/plan";
import { tick } from "@/lib/motion/feedback";

/**
 * How long a finger holds a lunchbox before it lifts. A finger that moves first is scrolling the page, so the week
 * scrolls under a swipe as ever, and only a held lunchbox drags. A mouse drags as soon as it moves.
 */
export const HOLD_MS = 350;
/** How far a holding finger may wander and still lift the lunchbox, and how far a mouse moves before it drags. */
const TOUCH_SLOP = 8;
const MOUSE_SLOP = 4;
/** How near the top of the screen, or the top of the stacks, a drag scrolls the week, and how fast at most. */
const EDGE = 72;
const MAX_SCROLL = 14;

export interface Drag {
  source: DragSource;
  target: DropTarget;
}

interface Press {
  source: DragSource;
  pointerId: number;
  mouse: boolean;
  element: HTMLElement;
  startX: number;
  startY: number;
  timer: number | undefined;
}

/**
 * Dragging a lunchbox onto a slot, or one on a slot back onto the stacks, inside `area`: the elements a lunchbox
 * can land on carry `data-drop` (a slot's id, or "stacks"). `ghost` is the lifted card that follows the pointer,
 * drawn while `drag` is set.
 */
export function useDragToSlot(
  area: RefObject<HTMLElement | null>,
  ghost: RefObject<HTMLElement | null>,
  onDrop: (source: DragSource, target: DropTarget) => void,
) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const press = useRef<Press | null>(null);
  const dragging = useRef(false);
  const point = useRef({ x: 0, y: 0 });
  const target = useRef<DropTarget>(null);
  // The drag starts on the stacks, inside their edge: it scrolls there only once it has been up among the days.
  const leftStacks = useRef(false);
  // The click a browser sends after a drag ends on the lunchbox it started on is the drag's, not a tap.
  const justDragged = useRef(false);

  const moveGhost = useCallback(() => {
    const card = ghost.current;
    if (!card) return;
    const { x, y } = point.current;
    card.style.translate = `${x - card.offsetWidth / 2}px ${y - card.offsetHeight / 2}px`;
  }, [ghost]);

  const aim = useCallback(() => {
    const next = dropTargetAt(point.current.x, point.current.y);
    if (sameTarget(next, target.current)) return;
    target.current = next;
    setDrag((current) => current && { ...current, target: next });
  }, []);

  const end = useCallback(() => {
    const current = press.current;
    if (current) window.clearTimeout(current.timer);
    press.current = null;
    dragging.current = false;
    target.current = null;
    setDrag(null);
  }, []);

  const lift = useCallback(() => {
    const current = press.current;
    if (!current) return;
    dragging.current = true;
    justDragged.current = true;
    leftStacks.current = false;
    try {
      current.element.setPointerCapture(current.pointerId);
    } catch {
      // The pointer is already gone: the drag ends with the next pointerup or pointercancel anyway.
    }
    tick();
    target.current = null;
    setDrag({ source: current.source, target: null });
  }, []);

  // The ghost is drawn after the render that starts the drag: put it under the pointer before it paints.
  useLayoutEffect(() => {
    if (drag) moveGhost();
  }, [drag, moveGhost]);

  // A held lunchbox follows the finger instead of the page scrolling. The listener can't be passive, and it is
  // there before the touch starts, as WebKit wants.
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const hold = (event: TouchEvent) => {
      if (dragging.current) event.preventDefault();
    };
    element.addEventListener("touchmove", hold, { passive: false });
    return () => element.removeEventListener("touchmove", hold);
  }, [area]);

  // Near the top of the screen, or the top of the stacks, the week scrolls under the dragged lunchbox.
  useEffect(() => {
    if (!drag) return;
    let frame = requestAnimationFrame(function scroll() {
      const bottom = stacksTop(area.current);
      if (point.current.y < bottom - EDGE) leftStacks.current = true;
      const speed = scrollSpeed(point.current.y, bottom, leftStacks.current);
      if (speed !== 0) {
        window.scrollBy(0, speed);
        aim();
      }
      frame = requestAnimationFrame(scroll);
    });
    return () => cancelAnimationFrame(frame);
  }, [drag, area, aim]);

  useEffect(() => end, [end]);

  /** The pointer handlers for a lunchbox that can be dragged. */
  const handlers = (source: DragSource) => ({
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (event.button !== 0 || press.current) return;
      justDragged.current = false;
      const mouse = event.pointerType === "mouse";
      press.current = {
        source,
        pointerId: event.pointerId,
        mouse,
        element: event.currentTarget,
        startX: event.clientX,
        startY: event.clientY,
        timer: mouse ? undefined : window.setTimeout(lift, HOLD_MS),
      };
      point.current = { x: event.clientX, y: event.clientY };
    },
    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      const current = press.current;
      if (!current || current.pointerId !== event.pointerId) return;
      point.current = { x: event.clientX, y: event.clientY };
      if (dragging.current) {
        moveGhost();
        aim();
        return;
      }
      const moved = Math.hypot(event.clientX - current.startX, event.clientY - current.startY);
      if (current.mouse && moved > MOUSE_SLOP) lift();
      else if (!current.mouse && moved > TOUCH_SLOP) end();
    },
    onPointerUp(event: ReactPointerEvent<HTMLElement>) {
      const current = press.current;
      if (!current || current.pointerId !== event.pointerId) return;
      if (dragging.current) onDrop(current.source, dropTargetAt(event.clientX, event.clientY));
      end();
    },
    onPointerCancel: end,
    // A long press would open the phone's menu for the card, or select its text.
    onContextMenu(event: ReactMouseEvent<HTMLElement>) {
      event.preventDefault();
    },
  });

  /** True once for the click that ends a drag, which is not a tap. */
  const clickWasDrag = () => {
    const was = justDragged.current;
    justDragged.current = false;
    return was;
  };

  return { drag, handlers, clickWasDrag };
}

function dropTargetAt(x: number, y: number): DropTarget {
  const element = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]");
  const drop = element?.dataset.drop;
  if (!drop) return null;
  return drop === "stacks" ? "stacks" : { slot: drop as SlotId };
}

function sameTarget(a: DropTarget, b: DropTarget): boolean {
  if (a === null || b === null || a === "stacks" || b === "stacks") return a === b;
  return a.slot === b.slot;
}

function stacksTop(area: HTMLElement | null): number {
  const stacks = area?.querySelector<HTMLElement>('[data-drop="stacks"]');
  return stacks ? stacks.getBoundingClientRect().top : window.innerHeight;
}

/**
 * Up near the top of the screen, down near the top of the stacks once the drag has been up among the days, faster
 * the nearer; still elsewhere.
 */
export function scrollSpeed(y: number, bottom: number, leftStacks: boolean): number {
  if (y < EDGE) return -Math.round(MAX_SCROLL * (1 - Math.max(y, 0) / EDGE));
  if (leftStacks && y > bottom - EDGE && y < bottom) return Math.round(MAX_SCROLL * (1 - (bottom - y) / EDGE));
  return 0;
}
