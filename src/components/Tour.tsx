"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { activeStep, advance, arrive, restart, skip, type Active } from "@/lib/tour/progress";
import { viewOf, type Step } from "@/lib/tour/steps";
import { updateProgress, useTour } from "@/lib/tour/useTour";
import styles from "./Tour.module.css";

/**
 * The guided tour (src/lib/tour/steps.ts): on each view, the step that belongs there, as a coach mark on the
 * real element. Where the visitor is carries across views and visits, in localStorage.
 */
export function Tour() {
  const view = viewOf(usePathname());
  const progress = useTour();
  // Opening a view completes a step that waited for it ("Tryck Handla"), before the paint, so the next step
  // shows at once. Only on arrival: "Visa guiden" restarts the tour on a view its first step is already past.
  useLayoutEffect(() => {
    if (view) updateProgress((current) => arrive(current, view));
  }, [view]);

  const active = progress && view ? activeStep(progress, view) : null;
  if (!active) return null;
  return (
    <CoachMark
      key={`${active.track}:${active.step.id}`}
      active={active}
      onNext={() => updateProgress((current) => advance(current, active.track))}
      onSkip={() => updateProgress((current) => skip(current, active.track))}
    />
  );
}

/** "Visa guiden", in the footer: the tour from its first step, on the landing. */
export function TourRestart() {
  const router = useRouter();
  const start = () => {
    updateProgress(restart);
    router.push("/", { transitionTypes: ["nav-back"] });
  };
  return (
    <button type="button" className={styles.restart} onClick={start}>
      Visa guiden
    </button>
  );
}

/** The target on the page, and the layer the coach mark goes in: the open drawer, or the page. */
interface Found {
  target: HTMLElement;
  host: HTMLElement;
}

interface CoachMarkProps {
  active: Active;
  onNext: () => void;
  onSkip: () => void;
}

/**
 * A ring around the step's element, a light tint over the rest (unless the step says not) that leaves what the
 * element has opened clear, and a bubble
 * beside it with the step's sentence, "Nästa" where the step needs it and "Hoppa över guiden". Both are manual
 * popovers, so they sit in the top layer; with the drawer open they go inside it, opened after it, so they
 * are above it and not inert. Nothing shows until the element is on the page.
 */
function CoachMark({ active, onNext, onSkip }: CoachMarkProps) {
  const { step, last } = active;
  const [found, setFound] = useState<Found | null>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const textId = useId();

  // The element moves with every scroll, resize, view sliding in and drawer opening, and can come and go (a
  // drawer closing, a row swiped away): each frame finds it and keeps the coach mark on it. Only a change of
  // element or layer renders; the position is written straight to the DOM.
  useEffect(() => {
    let frame = 0;
    let current: Found | null = null;
    const tick = () => {
      const next = locate(step.targets);
      if (next?.target !== current?.target || next?.host !== current?.host) {
        current = next;
        setFound(next);
      }
      if (next) placeAll(next.target);
      frame = requestAnimationFrame(tick);
    };
    const placeAll = (target: HTMLElement) => {
      if (tintRef.current) clear(target, tintRef.current);
      if (ringRef.current && bubbleRef.current) place(target, ringRef.current, bubbleRef.current, step);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [step]);

  // Placed before the first paint, so the bubble never shows where the browser put it.
  useLayoutEffect(() => {
    if (!found) return;
    if (tintRef.current) clear(found.target, tintRef.current);
    if (ringRef.current && bubbleRef.current) place(found.target, ringRef.current, bubbleRef.current, step);
  }, [found, step]);

  const target = found?.target ?? null;
  useEffect(() => {
    if (target && bubbleRef.current) reveal(target, bubbleRef.current, step);
  }, [target, step]);

  // The bubble takes the focus, so a screen reader reads the step; again after it moves into or out of the drawer.
  useEffect(() => {
    const bubble = bubbleRef.current;
    if (found && bubble && !bubble.contains(document.activeElement)) bubble.focus({ preventScroll: true });
  }, [found]);

  useEffect(() => {
    if (!target || !step.peek) return;
    target.setAttribute("data-tour-peek", step.peek);
    return () => target.removeAttribute("data-tour-peek");
  }, [target, step.peek]);

  if (!found) return null;

  const next = () => {
    focusIn(found.target);
    onNext();
  };
  const end = () => {
    focusIn(found.target);
    onSkip();
  };
  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      // Not the drawer's Escape too: only the tour closes.
      event.preventDefault();
      event.stopPropagation();
      end();
      return;
    }
    // Tab out of the bubble goes on to the element it points at.
    const buttons = event.currentTarget.querySelectorAll("button");
    if (event.key === "Tab" && !event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
      if (focusIn(found.target)) event.preventDefault();
    }
  };

  return createPortal(
    <>
      {/* Always there, below the ring and the bubble: opened later, it would tint the bubble. */}
      <div
        ref={(element) => {
          tintRef.current = element;
          showPopover(element);
        }}
        popover="manual"
        className={styles.tint}
        data-tour-tint={step.tint === false ? "off" : ""}
        aria-hidden="true"
      />
      <div
        ref={(element) => {
          ringRef.current = element;
          showPopover(element);
        }}
        popover="manual"
        className={styles.ring}
        data-tour-ring=""
        aria-hidden="true"
      />
      <div
        ref={(element) => {
          bubbleRef.current = element;
          showPopover(element);
        }}
        popover="manual"
        role="dialog"
        aria-label="Guide"
        aria-describedby={textId}
        tabIndex={-1}
        className={styles.bubble}
        data-tour-bubble=""
        onKeyDown={keyDown}
      >
        <span className={styles.arrow} aria-hidden="true" />
        <p id={textId} className={styles.text}>
          {step.text}
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.skip} onClick={end}>
            Hoppa över guiden
          </button>
          {step.next && (
            <button type="button" className={styles.next} onClick={next}>
              {last ? "Klar" : "Nästa"}
            </button>
          )}
        </div>
      </div>
    </>,
    found.host,
  );
}

/** Puts a manual popover in the top layer, above whatever is there already (the drawer). */
function showPopover(element: HTMLElement | null) {
  if (element && !element.matches(":popover-open")) element.showPopover();
}

/**
 * The first target on the page that is drawn and can be used: inside the drawer while it is open (the page
 * under it is inert), on the page otherwise.
 */
function locate(targets: readonly string[]): Found | null {
  const host = openDrawer() ?? document.body;
  for (const name of targets) {
    for (const target of document.querySelectorAll<HTMLElement>(`[data-tour~="${name}"]`)) {
      const box = target.getBoundingClientRect();
      if (host.contains(target) && box.width > 0 && box.height > 0) return { target, host };
    }
  }
  return null;
}

function openDrawer(): HTMLElement | null {
  const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")];
  return open.reverse().find((dialog) => dialog.matches(":modal")) ?? null;
}

/** Room between the element and the bubble, and between the bubble and the screen's edge. */
const GAP = 14;
const EDGE = 12;
/** The ring stands this far out from the element. */
const RING = 6;
/** The arrow keeps this far from the bubble's corners. */
const ARROW_INSET = 22;

/**
 * The hole in the tint: the element and what it has opened (its drawn `data-tour-part`s, such as the store
 * search's results), so a list the visitor is picking from is never tinted as if it were off.
 */
function clear(target: HTMLElement, tint: HTMLElement) {
  const boxes = [target, ...target.querySelectorAll<HTMLElement>("[data-tour-part]")]
    .map((element) => element.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0);
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  const right = Math.max(...boxes.map((box) => box.right));
  const bottom = Math.max(...boxes.map((box) => box.bottom));
  Object.assign(tint.style, {
    left: `${left - RING}px`,
    top: `${top - RING}px`,
    width: `${right - left + RING * 2}px`,
    height: `${bottom - top + RING * 2}px`,
  });
}

/**
 * The ring around the element, and the bubble beside it on the side the step prefers, or the other one when
 * it doesn't fit there, inside the screen; hidden instead when the step keeps to its side. The arrow points
 * at the element's middle.
 */
function place(target: HTMLElement, ring: HTMLElement, bubble: HTMLElement, step: Step) {
  const box = target.getBoundingClientRect();
  const screen = { width: document.documentElement.clientWidth, height: bottomOf(target) };
  Object.assign(ring.style, {
    left: `${box.left - RING}px`,
    top: `${box.top - RING}px`,
    width: `${box.width + RING * 2}px`,
    height: `${box.height + RING * 2}px`,
  });

  const { offsetWidth: width, offsetHeight: height } = bubble;
  const room = { below: screen.height - box.bottom - GAP - EDGE, above: box.top - GAP - EDGE };
  const prefer = step.side ?? "below";
  const other = prefer === "below" ? "above" : "below";
  bubble.toggleAttribute("data-away", Boolean(step.sideOnly) && room[prefer] < height);
  const side =
    room[prefer] >= height ? prefer : room[other] >= height ? other : room.below >= room.above ? "below" : "above";
  const top = clamp(side === "below" ? box.bottom + GAP : box.top - GAP - height, EDGE, screen.height - height - EDGE);
  const middle = box.left + box.width / 2;
  const left = clamp(middle - width / 2, EDGE, screen.width - width - EDGE);
  bubble.style.left = `${left}px`;
  bubble.style.top = `${top}px`;
  bubble.style.setProperty("--arrow-x", `${clamp(middle - left, ARROW_INSET, width - ARROW_INSET)}px`);
  bubble.dataset.side = side;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

/** The bottom of the screen for the coach mark: the tab bar's top, unless it points at the tab bar or the drawer is open. */
function bottomOf(target: HTMLElement): number {
  const bar = document.querySelector("[data-tab-bar]");
  return bar && !bar.contains(target) && !openDrawer() ? bar.getBoundingClientRect().top : window.innerHeight;
}

/**
 * Scrolls the element into the middle of the screen when it, or the bubble beside it, doesn't fit where it is.
 * The bubble's room counts as part of the element (a scroll margin), so both end up on screen.
 */
function reveal(target: HTMLElement, bubble: HTMLElement, step: Step) {
  if (target.closest("[data-tab-bar]")) return;
  const box = target.getBoundingClientRect();
  const bottom = bottomOf(target);
  const room = GAP + bubble.offsetHeight + EDGE;
  const fitsAbove = box.top - room >= 0;
  const fitsBelow = box.bottom + room <= bottom;
  const fits = step.sideOnly ? (step.side === "above" ? fitsAbove : fitsBelow) : fitsAbove || fitsBelow;
  if (box.top >= 0 && box.bottom <= bottom && fits) return;
  const above = step.side === "above";
  const tabBar = window.innerHeight - bottom;
  target.style.setProperty("scroll-margin-top", `${above ? room : EDGE}px`);
  target.style.setProperty("scroll-margin-bottom", `${tabBar + (above ? EDGE : room)}px`);
  target.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
  target.style.removeProperty("scroll-margin-top");
  target.style.removeProperty("scroll-margin-bottom");
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]';

/** Focuses the element, or the first control in it; false when there is none. */
function focusIn(element: HTMLElement): boolean {
  const control = element.matches(FOCUSABLE) ? element : element.querySelector<HTMLElement>(FOCUSABLE);
  control?.focus({ preventScroll: true });
  return control !== null;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
