"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { reducedMotion } from "@/lib/motion/feedback";
import { activeStep, advance, arrive, restart, skip, type Active } from "@/lib/tour/progress";
import { viewOf, type Step } from "@/lib/tour/steps";
import { updateProgress, useTour } from "@/lib/tour/useTour";
import { TourCaptions } from "./TourCaptions";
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
  const onSkip = () => updateProgress(skip);
  if (active.step.captions) return <TourCaptions key={active.step.id} step={active.step} onSkip={onSkip} />;
  return (
    <CoachMark
      key={active.step.id}
      active={active}
      onNext={() =>
        // Only from the step it was shown for: a timer or a missing target never moves on a later step.
        updateProgress((current) => (current.main === active.step.id ? advance(current) : current))
      }
      onSkip={onSkip}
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
 * A ring around the step's element, a tint over the rest (light, darker as a spotlight, or none, as the step
 * says) that leaves what the element has opened clear, and a bubble beside it with the step's sentence, "Klar" on
 * the last step and "Hoppa över guiden". Both are manual popovers, so they sit in the top layer; with the drawer
 * open they go inside it, opened after it, so they are above it and not inert. Nothing shows until the element is
 * on the page; a step whose element the view doesn't have (`skipWithout`) moves on at once.
 */
function CoachMark({ active, onNext, onSkip }: CoachMarkProps) {
  const { step, last } = active;
  const [found, setFound] = useState<Found | null>(null);
  const [counter, setCounter] = useState<string | null>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const textId = useId();
  const latest = useRef(onNext);
  useEffect(() => {
    latest.current = onNext;
  });

  // The element moves with every scroll, resize, view sliding in and drawer opening, and can come and go (a
  // drawer closing, a row swiped away): each frame finds it and keeps the coach mark on it. Only a change of
  // element or layer renders; the position is written straight to the DOM.
  useEffect(() => {
    let frame = 0;
    let current: Found | null = null;
    const tick = () => {
      const next = locate(step.targets);
      if (!next && step.skipWithout && locate([step.skipWithout])) {
        latest.current();
        return;
      }
      if (next?.target !== current?.target || next?.host !== current?.host) {
        current = next;
        setFound(next);
      }
      if (next) placeAll(next.target);
      if (step.counter) setCounter(rowCounter());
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

  const scrolled = useRef(false);
  useEffect(() => {
    if (!target || !step.scrollTop || scrolled.current) return;
    scrolled.current = true;
    scrollToTop(step.scrollTop);
  }, [target, step.scrollTop]);

  // The bubble takes the focus, so a screen reader reads the step; again after it moves into or out of the drawer.
  useEffect(() => {
    const bubble = bubbleRef.current;
    if (found && bubble && !bubble.contains(document.activeElement)) bubble.focus({ preventScroll: true });
  }, [found]);

  // The first row the step points at shows the swipe, once; the rows after it don't, or every mark would wait on it.
  const peeked = useRef(false);
  useEffect(() => {
    if (!target || !step.peek || peeked.current) return;
    peeked.current = true;
    target.setAttribute("data-tour-peek", "");
    return () => target.removeAttribute("data-tour-peek");
  }, [target, step.peek]);

  const held = useHeld();
  const shown = found !== null;
  // A step that moves on by itself: its time runs once it shows, and stands still while it is held.
  useEffect(() => {
    if (!shown || !step.after || held.on) return;
    const timer = setTimeout(() => latest.current(), step.after);
    return () => clearTimeout(timer);
  }, [shown, step.after, held.on]);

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
        data-tour-tint={step.tint === false ? "off" : step.tint === "dim" ? "dim" : ""}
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
        {...held.handlers}
      >
        <span className={styles.arrow} aria-hidden="true" />
        {step.film && <Film />}
        <div id={textId} className={step.film ? styles.afterFilm : undefined}>
          {step.counter && counter && <p className={styles.counter}>{counter}</p>}
          <p className={styles.text}>{step.text}</p>
          {step.hints && (
            <ul className={styles.hints}>
              {step.hints.map((hint) => (
                <li key={hint.way} className={styles.hint} data-way={hint.way}>
                  <span className={styles.hintLabel}>
                    {hint.way === "left" && <span aria-hidden="true">← </span>}
                    {hint.label}
                    {hint.way === "right" && <span aria-hidden="true"> →</span>}
                  </span>
                  {/* A screen reader hears "Hemma: det du redan har". */}
                  <span className={styles.visuallyHidden}>: </span>
                  <span className={styles.hintText}>{hint.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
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

/**
 * Whether the visitor holds the bubble: points at it, or has the focus on one of its buttons. A step that moves
 * on by itself waits meanwhile, as the undo bar does, so there is time to read it and reach for "Hoppa över
 * guiden". The bubble itself takes the focus when it shows, for a screen reader; that doesn't hold it.
 */
function useHeld() {
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  return {
    on: pointed || focused,
    handlers: {
      onPointerEnter: (event: PointerEvent<HTMLDivElement>) => event.pointerType === "mouse" && setPointed(true),
      onPointerLeave: () => setPointed(false),
      onFocus: (event: FocusEvent<HTMLDivElement>) => setFocused(event.target instanceof HTMLButtonElement),
      onBlur: () => setFocused(false),
    },
  };
}

/** "Vara 3 av 12": the first row still to mark, of all the list's, from its progress line ("2 av 12 klara"). */
function rowCounter(): string | null {
  const progress = document.querySelector<HTMLElement>('[data-tour~="progress"]');
  const done = Number(progress?.dataset.done);
  const total = Number(progress?.dataset.total);
  if (!total || !(done < total)) return null;
  return `Vara ${done + 1} av ${total}`;
}

/**
 * The film before "Dra en matlåda till en dag": a small lunchbox lifts off its stack and lands on a day, once.
 * Decoration; the sentence says it. Under reduced motion it shows where it ends.
 */
function Film() {
  return (
    <div className={styles.film} aria-hidden="true">
      <span className={styles.filmDay}>
        <span className={styles.filmDayName}>Mån</span>
        <span className={styles.filmSlot} />
        <span className={styles.filmSlot} />
      </span>
      <span className={styles.filmStack} />
      <span className={styles.filmCard} />
    </div>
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
  // Only what shows between the bars: a part under the toolbar or the tab bar is hidden, and so stays tinted.
  const top = Math.max(Math.min(...boxes.map((box) => box.top)) - RING, coverBottom(target));
  const right = Math.max(...boxes.map((box) => box.right));
  const bottom = Math.min(Math.max(...boxes.map((box) => box.bottom)) + RING, bottomOf(target));
  Object.assign(tint.style, {
    left: `${left - RING}px`,
    top: `${top}px`,
    width: `${right - left + RING * 2}px`,
    height: `${Math.max(0, bottom - top)}px`,
  });
}

/** Room for the ring's 3px outline, which is drawn outside its box. */
const OUTLINE = 4;

/**
 * The ring is in the top layer, above everything, so the part of it over a bar the element scrolls under (the
 * stuck toolbar above, the tab bar below) is cut away: it goes under the bar, as the element does.
 */
function clipBetween(top: number, bottom: number, ceiling: number, floor: number): string {
  const cutTop = ceiling - top;
  const cutBottom = bottom - floor;
  if (cutTop <= 0 && cutBottom <= 0) return "";
  return `inset(${cutTop > 0 ? cutTop : -OUTLINE}px ${-OUTLINE}px ${cutBottom > 0 ? cutBottom : -OUTLINE}px ${-OUTLINE}px)`;
}

/**
 * The bars at the top of the page that the element scrolls under (`data-tour-cover`: the list's sticky toolbar):
 * each one's bottom now if it is stuck, and its bottom once stuck, from its sticky `top` and its measured height.
 * None while the drawer is open, which is above them.
 */
function covers(target: HTMLElement): Array<{ now: number; stuck: number }> {
  if (openDrawer()) return [];
  return [...document.querySelectorAll<HTMLElement>("[data-tour-cover]")]
    .filter((cover) => !cover.contains(target))
    .map((cover) => {
      const stickyTop = parseFloat(getComputedStyle(cover).top) || 0;
      const box = cover.getBoundingClientRect();
      return { now: box.top <= stickyTop + 0.5 ? box.bottom : 0, stuck: stickyTop + cover.offsetHeight };
    });
}

/** Where the bars over the page end now: 0 when none is stuck. */
function coverBottom(target: HTMLElement): number {
  return Math.max(0, ...covers(target).map((cover) => cover.now));
}

/** Where they will end once stuck, as a scroll down to the element leaves them. */
function stuckCoverBottom(target: HTMLElement): number {
  return Math.max(0, ...covers(target).map((cover) => cover.stuck));
}

/**
 * The ring around the element, and the bubble beside it on the side the step prefers, or the other one when
 * it doesn't fit there, inside the screen; hidden instead when the step keeps to its side. The arrow points
 * at the element's middle.
 */
function place(target: HTMLElement, ring: HTMLElement, bubble: HTMLElement, step: Step) {
  const box = target.getBoundingClientRect();
  const ceiling = coverBottom(target);
  const screen = { width: document.documentElement.clientWidth, height: bottomOf(target) };
  Object.assign(ring.style, {
    left: `${box.left - RING}px`,
    top: `${box.top - RING}px`,
    width: `${box.width + RING * 2}px`,
    height: `${box.height + RING * 2}px`,
    clipPath: clipBetween(box.top - RING, box.bottom + RING, ceiling, screen.height),
  });

  const { offsetWidth: width, offsetHeight: height } = bubble;
  const room = { below: screen.height - box.bottom - GAP - EDGE, above: box.top - GAP - EDGE - ceiling };
  const prefer = step.side ?? "below";
  const other = prefer === "below" ? "above" : "below";
  const side =
    room[prefer] >= height ? prefer : room[other] >= height ? other : room.below >= room.above ? "below" : "above";
  const top = clamp(
    side === "below" ? box.bottom + GAP : box.top - GAP - height,
    ceiling + EDGE,
    screen.height - height - EDGE,
  );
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
 * The bubble's room and the bars the element would go under (the toolbar once stuck, the tab bar) count as part
 * of it, so all of it ends up on screen between them. When that is more than the screen, its top comes first: a
 * card's "på rea" tag stays in sight below the toolbar. Only up or down, never sideways (scrollIntoView would
 * also scroll the page by the scrollbar's gutter in WebKit).
 */
function reveal(target: HTMLElement, bubble: HTMLElement, step: Step) {
  if (target.closest("[data-tab-bar]")) return;
  const box = target.getBoundingClientRect();
  const top = coverBottom(target);
  const bottom = bottomOf(target);
  const room = GAP + bubble.offsetHeight + EDGE;
  const fitsAbove = box.top - room >= top;
  const fitsBelow = box.bottom + room <= bottom;
  if (box.top >= top && box.bottom <= bottom && (fitsAbove || fitsBelow)) return;
  const above = step.side === "above";
  const scroller = scrollerOf(target);
  const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
  const marginTop = stuckCoverBottom(target) + (above ? room : EDGE);
  const marginBottom = Math.max(0, view.bottom - bottom) + (above ? EDGE : room);
  const spare = view.bottom - view.top - marginTop - box.height - marginBottom;
  const want = view.top + marginTop + Math.max(0, spare / 2);
  (scroller ?? window).scrollBy({ top: box.top - want, behavior: reducedMotion() ? "auto" : "smooth" });
}

/** Scrolls the page so the element named in `data-tour` starts at the top of the screen. */
function scrollToTop(name: string) {
  const element = document.querySelector<HTMLElement>(`[data-tour~="${name}"]`);
  if (!element) return;
  const by = element.getBoundingClientRect().top - EDGE;
  if (Math.abs(by) < 1) return;
  window.scrollBy({ top: by, behavior: reducedMotion() ? "auto" : "smooth" });
}

/** The box the element scrolls in, such as the open drawer; null for the page. */
function scrollerOf(target: HTMLElement): HTMLElement | null {
  for (let at = target.parentElement; at && at !== document.body; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) return at;
  }
  return null;
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]';

/** Focuses the element, or the first control in it; false when there is none. */
function focusIn(element: HTMLElement): boolean {
  const control = element.matches(FOCUSABLE) ? element : element.querySelector<HTMLElement>(FOCUSABLE);
  control?.focus({ preventScroll: true });
  return control !== null;
}

