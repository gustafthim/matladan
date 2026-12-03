"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import {
  isArmed,
  isSettled,
  lockAxis,
  releaseVelocity,
  rubberband,
  shouldCommit,
  springStep,
  type Axis,
  type Motion,
  type Sample,
} from "@/lib/swipe";

/** "leaving": ticked or restored, on its way out. "entering": back from an undo or a restore. */
export type RowPhase = "idle" | "leaving" | "entering";

interface Options {
  /** 1: the action shows on the left and the row leaves to the right. -1: the other way. */
  direction: 1 | -1;
  phase: RowPhase;
  /** The row is its group's only one, so the whole group closes (and opens) with it. */
  alone: boolean;
  /** The swipe went past the threshold. The row is already on its way out. */
  onCommit: () => void;
  /** The row is out of sight and has closed. */
  onLeft: (row: HTMLLIElement) => void;
  onEntered: () => void;
}

interface Gesture {
  id: number;
  startX: number;
  startY: number;
  /** Where the row was when grabbed: a row caught mid-spring is picked up where it is. */
  origin: number;
  width: number;
  axis: Axis | null;
  samples: Sample[];
}

type Box = Record<"height" | "paddingTop" | "paddingBottom" | "marginTop" | "opacity", string>;

const CLOSE = { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
const FADE = { duration: 150, easing: "ease-out" };
/** A click right after a swipe is the swipe's own pointerup, not a tap on the checkbox. */
const CLICK_AFTER_SWIPE_MS = 400;
/** A thrown row travels a little past the edge, so it leaves at speed instead of easing into it. */
const PAST_EDGE = 1.15;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * An iOS-style swipe action on a list row: the row's surface follows the finger and reveals the action behind
 * it, then either springs back or slides out and the row closes, so the rows below move up. Driven by Pointer
 * Events and written straight to the DOM (a CSS variable), so a drag never re-renders. Under reduced motion
 * the row fades instead of sliding and closing.
 */
export function useSwipeRow({ direction, phase, alone, onCommit, onLeft, onEntered }: Options) {
  const rowRef = useRef<HTMLLIElement>(null);
  const motion = useRef<Motion>({ x: 0, v: 0 });
  const frame = useRef(0);
  const gesture = useRef<Gesture | null>(null);
  const closing = useRef<Animation | null>(null);
  const swipeEndedAt = useRef(-Infinity);
  const leaving = useRef(false);
  const mounted = useRef(false);
  const latest = useRef({ direction, phase, alone, onLeft, onEntered });

  useLayoutEffect(() => {
    latest.current = { direction, phase, alone, onLeft, onEntered };
  });

  const place = useCallback((x: number) => {
    const row = rowRef.current;
    if (!row) return;
    const width = row.getBoundingClientRect().width;
    const { direction } = latest.current;
    row.style.setProperty("--swipe-x", `${x}px`);
    row.toggleAttribute("data-moved", Math.abs(x) >= 0.5);
    const armed = isArmed(x * direction, width);
    if (armed && !row.hasAttribute("data-armed") && gesture.current) navigator.vibrate?.(8);
    row.toggleAttribute("data-armed", armed);
  }, []);

  const stopSpring = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  }, []);

  /** Springs the surface to the target from where it is now, carrying its velocity. */
  const springTo = useCallback(
    (target: number, until?: (motion: Motion) => boolean) =>
      new Promise<void>((resolve) => {
        stopSpring();
        let last = performance.now();
        const tick = (now: number) => {
          const dt = Math.min(0.064, (now - last) / 1000);
          last = now;
          motion.current = springStep(motion.current, target, dt);
          const settled = isSettled(motion.current, target);
          if (settled) motion.current = { x: target, v: 0 };
          place(motion.current.x);
          if (settled || until?.(motion.current)) {
            frame.current = 0;
            resolve();
            return;
          }
          frame.current = requestAnimationFrame(tick);
        };
        frame.current = requestAnimationFrame(tick);
      }),
    [place, stopSpring],
  );

  const snapBack = useCallback(() => {
    if (motion.current.x === 0) return;
    if (reducedMotion()) {
      stopSpring();
      motion.current = { x: 0, v: 0 };
      place(0);
      return;
    }
    void springTo(0);
  }, [place, springTo, stopSpring]);

  /** The element that closes: the row, or its whole group when it is the group's last row. */
  const closingElement = useCallback((): HTMLElement | null => {
    const row = rowRef.current;
    if (!row) return null;
    return latest.current.alone ? (row.closest<HTMLElement>("[data-group]") ?? row) : row;
  }, []);

  const leave = useCallback(() => {
    const row = rowRef.current;
    const element = closingElement();
    if (leaving.current || !row || !element) return;
    leaving.current = true;
    const finish = () => {
      if (leaving.current) latest.current.onLeft(row);
    };

    if (reducedMotion()) {
      stopSpring();
      closing.current = element.animate([{ opacity: 1 }, { opacity: 0 }], { ...FADE, fill: "forwards" });
      closing.current.finished.then(finish, finish);
      return;
    }
    const width = row.getBoundingClientRect().width;
    const { direction } = latest.current;
    void springTo(direction * width * PAST_EDGE, (now) => now.x * direction >= width).then(() => {
      if (!leaving.current) return;
      element.style.overflow = "hidden";
      closing.current = element.animate([boxOf(element), closedBox(element === row)], {
        ...CLOSE,
        fill: "forwards",
        id: "close",
      });
      // Cancelled when the row comes back mid-close, or its group gets another row: it leaves at once.
      closing.current.finished.then(finish, finish);
    });
  }, [closingElement, springTo, stopSpring]);

  const enter = useCallback(
    (fresh: boolean) => {
      const row = rowRef.current;
      const element = closingElement();
      if (!row || !element) return;
      leaving.current = false;
      // Opens from its height on screen, so an undo mid-close turns the row around without a jump.
      const from = fresh ? closedBox(element === row) : boxOf(element);
      const group = row.closest<HTMLElement>("[data-group]");
      // A group closing with its last row opens again for this one.
      group?.getAnimations().forEach((animation) => animation.id === "close" && animation.cancel());
      if (group) group.style.overflow = "";
      closing.current?.cancel();
      closing.current = null;

      const done = () => {
        if (latest.current.phase === "entering" && !leaving.current) latest.current.onEntered();
      };

      if (reducedMotion()) {
        stopSpring();
        motion.current = { x: 0, v: 0 };
        place(0);
        const fade = element.animate([{ opacity: fresh ? 0 : from.opacity }, { opacity: 1 }], FADE);
        fade.finished.then(done, done);
        return;
      }

      const width = row.getBoundingClientRect().width;
      const { direction } = latest.current;
      if (fresh) {
        motion.current = { x: direction * width * PAST_EDGE, v: 0 };
        place(motion.current.x);
      }
      element.style.overflow = "hidden";
      const opening = element.animate([from, boxOf(element)], CLOSE);
      const opened = opening.finished.then(
        () => (element.style.overflow = ""),
        () => undefined,
      );
      // The surface slides back over the action once the row has room; a row ticked again meanwhile stays out.
      const slid = new Promise<void>((resolve) => setTimeout(resolve, fresh ? CLOSE.duration / 2 : 0)).then(() =>
        leaving.current ? undefined : springTo(0),
      );
      void Promise.all([opened, slid]).then(done);
    },
    [closingElement, place, springTo, stopSpring],
  );

  useLayoutEffect(() => {
    const fresh = !mounted.current;
    mounted.current = true;
    if (phase === "leaving") leave();
    else if (phase === "entering") enter(fresh);
  }, [phase, leave, enter]);

  useEffect(() => stopSpring, [stopSpring]);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const row = rowRef.current;
    if (!row || latest.current.phase !== "idle" || !event.isPrimary) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    stopSpring();
    gesture.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: motion.current.x,
      width: row.getBoundingClientRect().width,
      axis: null,
      samples: [{ t: event.timeStamp, x: event.clientX }],
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    const dx = event.clientX - current.startX;
    if (current.axis === null) {
      current.axis = lockAxis(dx, event.clientY - current.startY);
      if (current.axis === null) return;
      if (current.axis === "y") {
        gesture.current = null;
        snapBack();
        return;
      }
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // A synthetic pointer can't be captured; the row still follows it.
      }
      rowRef.current?.setAttribute("data-dragging", "");
    }
    current.samples = [...current.samples.slice(-7), { t: event.timeStamp, x: event.clientX }];
    motion.current = { x: follow(current.origin + dx, current.width, latest.current.direction), v: 0 };
    place(motion.current.x);
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    gesture.current = null;
    if (current.axis !== "x") {
      snapBack();
      return;
    }
    rowRef.current?.removeAttribute("data-dragging");
    swipeEndedAt.current = performance.now();
    const { direction } = latest.current;
    const velocity = releaseVelocity([...current.samples, { t: event.timeStamp, x: event.clientX }]);
    motion.current = { ...motion.current, v: velocity };
    if (shouldCommit(motion.current.x * direction, velocity * direction, current.width)) {
      leave();
      onCommit();
    } else {
      snapBack();
    }
  };

  const onPointerCancel = () => {
    gesture.current = null;
    rowRef.current?.removeAttribute("data-dragging");
    snapBack();
  };

  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    if (performance.now() - swipeEndedAt.current > CLICK_AFTER_SWIPE_MS) return;
    event.preventDefault();
    event.stopPropagation();
  };

  return {
    rowRef,
    surfaceProps: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onClickCapture },
  };
}

/** 1:1 toward the action, resisting the other way and past the row's edge. */
function follow(offset: number, width: number, direction: 1 | -1): number {
  const toward = offset * direction;
  if (toward < 0) return rubberband(offset, width);
  if (toward > width) return direction * (width + rubberband(toward - width, width));
  return offset;
}

function boxOf(element: HTMLElement): Box {
  const style = getComputedStyle(element);
  return {
    height: `${element.getBoundingClientRect().height}px`,
    paddingTop: style.paddingTop,
    paddingBottom: style.paddingBottom,
    marginTop: style.marginTop,
    opacity: style.opacity,
  };
}

/** Closed: no height and no space around it. A group fades as it closes; a row is already out of sight. */
function closedBox(isRow: boolean): Box {
  return { height: "0px", paddingTop: "0px", paddingBottom: "0px", marginTop: "0px", opacity: isRow ? "1" : "0" };
}
