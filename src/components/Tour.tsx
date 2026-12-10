"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { activeStep, advance, arrive, restart, skip, type Active } from "@/lib/tour/progress";
import { pathOf, stepAfter, viewOf, type Step } from "@/lib/tour/steps";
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
  const onSkip = () => updateProgress(skip);
  // Only from the step it was shown for: a missing target never moves on a later step.
  const onNext = () => updateProgress((current) => (current.main === active.step.id ? advance(current) : current));
  return <CoachMark key={active.step.id} active={active} onNext={onNext} onSkip={onSkip} />;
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
 * says) that leaves what the element has opened clear, and a bubble beside it with the step's sentence, "Nästa"
 * ("Klar" on the last step) and "Hoppa över guiden". Both are manual popovers, so they sit in the top layer; with
 * the drawer open they go inside it, opened after it, so they are above it and not inert. Nothing shows until the
 * element is on the page; a step whose element the view doesn't have (`skipWithout`) moves on at once.
 */
function CoachMark({ active, onNext, onSkip }: CoachMarkProps) {
  const { step, last } = active;
  const router = useRouter();
  // Found in the first render, so the step before's tint gives way to this one's in one paint, never a bright frame.
  const [found, setFound] = useState<Found | null>(() =>
    typeof document === "undefined" ? null : locate(step.targets),
  );
  const firstFound = useRef(found);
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
    let current: Found | null = firstFound.current;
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
      document.documentElement.toggleAttribute("data-tour-wait", drawerMoving());
      frame = requestAnimationFrame(tick);
    };
    const placeAll = (target: HTMLElement) => {
      if (tintRef.current) clear(target, tintRef.current);
      if (ringRef.current && bubbleRef.current) place(target, ringRef.current, bubbleRef.current, step);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      document.documentElement.removeAttribute("data-tour-wait");
    };
  }, [step]);

  // Placed before the first paint, so the bubble never shows where the browser put it.
  useLayoutEffect(() => {
    if (!found) return;
    if (tintRef.current) clear(found.target, tintRef.current);
    if (ringRef.current && bubbleRef.current) place(found.target, ringRef.current, bubbleRef.current, step);
  }, [found, step]);

  const target = found?.target ?? null;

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

  if (!found) return null;

  const next = () => {
    // A step that asks for a view ("Tryck här och se veckan") points at its link: Nästa opens it, which moves on.
    const link = step.until ? linkIn(found.target) : null;
    if (link) return link.click();
    focusIn(found.target);
    onNext();
    // The view's last step, when the link to the next view isn't there yet ("Se vad det kostade" before the
    // list is done): Nästa opens that view, as the link would.
    const ahead = stepAfter(step);
    if (ahead?.until && !onPage(ahead.targets)) router.push(pathOf(ahead.until), { transitionTypes: ["nav-forward"] });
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
        data-aside={step.asideWhilePlacing ? "" : undefined}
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
        data-aside={step.asideWhilePlacing ? "" : undefined}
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
        data-aside={step.asideWhilePlacing ? "" : undefined}
        data-tour-bubble=""
        data-tour-step={step.id}
        onKeyDown={keyDown}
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
          <button type="button" className={styles.next} onClick={next}>
            {last ? "Klar" : "Nästa"}
          </button>
        </div>
      </div>
    </>,
    found.host,
  );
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
/** Whether any of the elements is on the page and drawn, behind an open drawer too. */
function onPage(targets: readonly string[]): boolean {
  return targets.some((name) =>
    [...document.querySelectorAll<HTMLElement>(`[data-tour~="${name}"]`)].some(
      (target) => target.getClientRects().length > 0,
    ),
  );
}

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

/** Whether a drawer is still growing, shrinking or sliding: the guide waits until it stands. */
function drawerMoving(): boolean {
  return [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].some(
    (dialog) =>
      dialog.hasAttribute("data-leaving") ||
      [dialog, dialog.firstElementChild].some((part) =>
        part?.getAnimations().some((animation) => animation.playState === "running"),
      ),
  );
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
  const around = withParts(target);
  // Only what shows between the bars: a part under the toolbar or the tab bar is hidden, and so stays tinted.
  const top = Math.max(around.top - RING, coverBottom(target));
  const bottom = Math.min(around.bottom + RING, bottomOf(target));
  const [left, right] = acrossScreen(around.left - RING, around.right + RING);
  put(tint, left, top, staysPut(target));
  followCorners(tint, target);
  // A side cut off by a bar is straight, as the element runs on under the bar.
  tint.dataset.cut = [top > around.top - RING && "top", bottom < around.bottom + RING && "bottom"]
    .filter(Boolean)
    .join(" ");
  Object.assign(tint.style, {
    width: `${right - left}px`,
    height: `${Math.max(0, bottom - top)}px`,
  });
}

/** The box around the element and its drawn `data-tour-part`s, in the window's coordinates. */
function withParts(target: HTMLElement): Box {
  const boxes = [target, ...target.querySelectorAll<HTMLElement>("[data-tour-part]")]
    .map((element) => element.getBoundingClientRect())
    .filter((box) => box.width > 0 && box.height > 0);
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    top: Math.min(...boxes.map((box) => box.top)),
    right: Math.max(...boxes.map((box) => box.right)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  };
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Whether the element stays put while the page scrolls (it is in the tab bar): what points at it does too. */
function staysPut(target: HTMLElement): boolean {
  return target.closest("[data-tab-bar]") !== null;
}

/**
 * Puts a box of the coach mark at a point in the window. It is laid on the page, so it moves with the page as the
 * element does: with its keyboard up, Safari on an iPhone moves fixed boxes off the elements they were put on.
 * Fixed only beside an element that is fixed itself, or while it waits at the screen's edge.
 */
function put(element: HTMLElement, left: number, top: number, fixed: boolean) {
  element.dataset.anchor = fixed ? "fixed" : "page";
  element.style.left = `${left + (fixed ? 0 : window.scrollX)}px`;
  element.style.top = `${top + (fixed ? 0 : window.scrollY)}px`;
}

/**
 * A box of the coach mark from `left` to `right`, cut to the screen's width: laid on the page, a box past its edge
 * (the ring on a row swiped aside) widened the page, which then panned sideways under the next tap.
 */
function acrossScreen(left: number, right: number): [number, number] {
  const width = document.documentElement.clientWidth;
  return [clamp(left, 0, width), clamp(right, 0, width)];
}

/** Room for the ring's 3px outline, which is drawn outside its box. */
const OUTLINE = 4;

/**
 * The ring is in the top layer, above everything, so the part of it over a bar the element scrolls under (the
 * stuck toolbar above, the tab bar below) is cut away: it goes under the bar, as the element does.
 */
/**
 * Where the bars at the top of the page that the element scrolls under (`data-tour-cover`: the list's sticky
 * toolbar) end now: 0 when none is stuck, and none while the drawer is open, which is above them.
 */
function coverBottom(target: HTMLElement): number {
  if (openDrawer()) return 0;
  const bottoms = [...document.querySelectorAll<HTMLElement>("[data-tour-cover]")]
    .filter((cover) => !cover.contains(target))
    .map((cover) => {
      const stickyTop = parseFloat(getComputedStyle(cover).top) || 0;
      const box = cover.getBoundingClientRect();
      return box.top <= stickyTop + 0.5 ? box.bottom : 0;
    });
  return Math.max(0, ...bottoms);
}

/**
 * The part of the window the bubble keeps to: under the stuck bars, over the tab bar, and inside what the phone
 * shows, which its keyboard makes smaller than the window.
 */
function shownBand(target: HTMLElement): { top: number; bottom: number } {
  const viewport = window.visualViewport;
  const shownTop = viewport ? viewport.offsetTop : 0;
  const shownBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
  return { top: Math.max(coverBottom(target), shownTop), bottom: Math.min(bottomOf(target), shownBottom) };
}

type Side = "above" | "below" | "top";

interface Spot {
  side: Side;
  top: number;
  /** The element is out of sight, and the bubble waits at the edge it is beyond. */
  away: boolean;
}

/**
 * The bubble beside the element and what it has opened, on the side the step prefers, or the other one when it
 * doesn't fit there, inside the shown band. With the element out of sight above or below, the bubble waits at that
 * edge, pointing towards it: the guide never scrolls the page itself.
 */
function bubbleSpot(around: Box, height: number, band: { top: number; bottom: number }, prefer: Side): Spot {
  if (prefer === "top") return { side: "top", top: band.top + EDGE, away: false };
  if (around.bottom <= band.top) return { side: "below", top: band.top + EDGE, away: true };
  if (around.top >= band.bottom) return { side: "above", top: band.bottom - height - EDGE, away: true };
  const room = { below: band.bottom - around.bottom - GAP - EDGE, above: around.top - GAP - EDGE - band.top };
  const other = prefer === "below" ? "above" : "below";
  const side =
    room[prefer] >= height ? prefer : room[other] >= height ? other : room.below >= room.above ? "below" : "above";
  const top = clamp(
    side === "below" ? around.bottom + GAP : around.top - GAP - height,
    band.top + EDGE,
    band.bottom - height - EDGE,
  );
  return { side, top, away: false };
}

/** The ring around the element, and the bubble beside it (`bubbleSpot`). The arrow points at the element's middle. */
/** Corners concentric with a round element's (a recipe card, squircle where drawn so), RING out. */
function followCorners(box: HTMLElement, target: HTMLElement) {
  const style = getComputedStyle(target);
  const corner = parseFloat(style.borderTopLeftRadius) || 0;
  box.style.setProperty("--around-radius", corner > RING ? `${corner + RING}px` : "");
  box.style.setProperty("corner-shape", corner > RING ? style.getPropertyValue("corner-shape") : "");
}

/**
 * The content column a bubble keeps to: the open drawer's, or the view's (`main`'s own child, narrower than the
 * page on a wide screen), the one the element is in or, for a tab's step, the one shown.
 */
function contentEdges(target: HTMLElement): { left: number; right: number } {
  const screen = { left: EDGE, right: document.documentElement.clientWidth - EDGE };
  const drawer = openDrawer();
  const column = drawer?.contains(target)
    ? drawer.firstElementChild
    : (target.closest("main > *") ?? document.querySelector("main > *") ?? document.querySelector("main"));
  if (!column) return screen;
  const box = column.getBoundingClientRect();
  const style = getComputedStyle(column);
  return {
    left: Math.max(screen.left, box.left + parseFloat(style.paddingLeft)),
    right: Math.min(screen.right, box.right - parseFloat(style.paddingRight)),
  };
}

/** A bubble nearly as wide as the column takes the whole column, so no control sticks out beside it. */
const FILL_COLUMN = 0.75;

function place(target: HTMLElement, ring: HTMLElement, bubble: HTMLElement, step: Step) {
  const box = target.getBoundingClientRect();
  const fixed = staysPut(target);
  const [left, right] = acrossScreen(box.left - RING, box.right + RING);
  // Shortened to what the bars leave of it, so all four sides always show; a side a bar cuts is straight.
  const ceiling = coverBottom(target) + OUTLINE;
  const floor = bottomOf(target) - OUTLINE;
  const top = Math.max(box.top - RING, ceiling);
  const bottom = Math.min(box.bottom + RING, floor);
  put(ring, left, top, fixed);
  followCorners(ring, target);
  Object.assign(ring.style, {
    width: `${right - left}px`,
    height: `${Math.max(0, bottom - top)}px`,
    visibility: bottom > top ? "" : "hidden",
  });
  ring.toggleAttribute("data-cut-top", top > box.top - RING);
  ring.toggleAttribute("data-cut-bottom", bottom < box.bottom + RING);

  const column = contentEdges(target);
  const span = column.right - column.left;
  const band = shownBand(target);
  const around = withParts(target);
  const middle = box.left + box.width / 2;

  Object.assign(bubble.style, { width: "", maxWidth: "" });
  const fills = bubble.offsetWidth > span * FILL_COLUMN;
  if (fills) Object.assign(bubble.style, { width: `${span}px`, maxWidth: "none" });
  let { offsetWidth: width, offsetHeight: height } = bubble;
  let spot = bubbleSpot(around, height, band, step.side ?? "below");
  // Beside an element as wide as the column it keeps to the column's right, clear of the view's heading.
  const wideTarget = box.width > span * FILL_COLUMN;
  let bubbleLeft = fills
    ? column.left
    : wideTarget
      ? column.right - width
      : clamp(middle - width / 2, column.left, column.right - width);
  // Its left edge never splits a heading's word: it reaches back to where the word starts.
  const wordStart = wideTarget && !fills ? headingWordAt(bubbleLeft, spot.top, height) : null;
  if (wordStart !== null && wordStart >= column.left) {
    width = column.right - wordStart;
    Object.assign(bubble.style, { width: `${width}px`, maxWidth: "none" });
    bubbleLeft = wordStart;
    height = bubble.offsetHeight;
    spot = bubbleSpot(around, height, band, step.side ?? "below");
  }
  put(bubble, bubbleLeft, spot.top, fixed || spot.away);
  bubble.style.setProperty("--arrow-x", `${clamp(middle - bubbleLeft, ARROW_INSET, width - ARROW_INSET)}px`);
  bubble.dataset.side = spot.side;
}

/** Room a bubble leaves before a heading's word it covers. */
const WORD_GAP = 8;

/** Where the word of a view's heading starts that a bubble's left edge at x would cut, between top and its height. */
function headingWordAt(x: number, top: number, height: number): number | null {
  for (const heading of document.querySelectorAll<HTMLElement>("main h1, main h2")) {
    const box = heading.getBoundingClientRect();
    if (box.bottom <= top || box.top >= top + height || box.left >= x || box.right <= x) continue;
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? "";
      for (const word of text.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const rect = range.getBoundingClientRect();
        if (rect.left < x && rect.right > x && rect.bottom > top && rect.top < top + height) {
          return rect.left - WORD_GAP;
        }
      }
    }
  }
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

/**
 * The bottom of the screen for the coach mark: the tab bar's top, unless it points at the tab bar or the drawer is
 * open, and above a sheet that floats over the element (`data-tour-floor`, Veckan's stacks) unless it points into it.
 */
function bottomOf(target: HTMLElement): number {
  // The tabs themselves: on a wide screen the bar is a floating dock over a darkening strip the page shows through.
  const bar = document.querySelector("[data-tab-bar]");
  const tabs = bar?.querySelector("ul") ?? bar;
  const screen =
    bar && tabs && !bar.contains(target) && !openDrawer() ? tabs.getBoundingClientRect().top : window.innerHeight;
  const floors = [...document.querySelectorAll<HTMLElement>("[data-tour-floor]")].filter(
    (floor) => !floor.contains(target) && target.contains(floor),
  );
  return Math.min(screen, ...floors.map((floor) => floor.getBoundingClientRect().top));
}

/** The element itself when it is a link, or the first link in it. */
function linkIn(element: HTMLElement): HTMLAnchorElement | null {
  return element.matches("a[href]") ? (element as HTMLAnchorElement) : element.querySelector("a[href]");
}

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]';

/** Focuses the element, or the first control in it; false when there is none. */
function focusIn(element: HTMLElement): boolean {
  const control = element.matches(FOCUSABLE) ? element : element.querySelector<HTMLElement>(FOCUSABLE);
  control?.focus({ preventScroll: true });
  return control !== null;
}

