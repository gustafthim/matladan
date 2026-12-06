"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { reducedMotion } from "@/lib/motion/feedback";
import type { Step } from "@/lib/tour/steps";
import { TYPING_TIMING } from "@/lib/typing";
import styles from "./Tour.module.css";

/** Room between a caption and the top of its row's cards, which it lies over a little. */
const INSET = 12;
/** A caption is never wider than this, also over a wide list. */
const MAX_WIDTH = 420;
/** Time for the smooth scroll to the next row, before its caption starts typing. */
const SCROLL_MS = 700;

interface Row {
  top: number;
  left: number;
  width: number;
}

/**
 * The recipe step after the design lab's D3c: a caption on each of the list's first rows instead of a bubble,
 * lying over the top of the row's cards and scrolling with the list. Each types itself out in turn, and the guide
 * scrolls the list on to the next row like a film, then back; a scroll or a tap of the visitor's own stops that.
 * No tint and no ring: any card is the right one, and opening it completes the step. Under reduced motion the
 * captions show whole and nothing scrolls.
 */
export function TourCaptions({ step, onSkip }: { step: Step; onSkip: () => void }) {
  const captions = step.captions ?? [];
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [rows, setRows] = useState(0);
  const [typed, setTyped] = useState<readonly number[]>(() => captions.map(() => 0));
  const refs = useRef<Array<HTMLDivElement | null>>([]);
  const positions = useRef<Row[]>([]);

  // Each frame: where the list's rows are, and the captions put on them. Only a change of host or of the number of
  // rows renders; the position is written straight to the DOM.
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const list = listOf(step.targets);
      const found = list ? rowsOf(list).slice(0, captions.length) : [];
      positions.current = found;
      setHost(list?.parentElement ?? null);
      setRows(found.length);
      found.forEach((row, index) => {
        const caption = refs.current[index];
        if (caption) placeCaption(caption, row);
      });
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [step.targets, captions.length]);

  const ready = host !== null && rows > 0;
  useEffect(() => {
    if (ready) refs.current[0]?.focus({ preventScroll: true });
  }, [ready]);

  useEffect(() => {
    if (!ready || reducedMotion()) return;
    return playCaptions(captions, rows, setTyped, () => positions.current);
    // The film runs once, from the first rows found.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!host || rows === 0) return null;
  // Under reduced motion the captions show whole from the start.
  const whole = reducedMotion();
  const shown = (index: number) => (whole ? captions[index].length : typed[index]);

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    onSkip();
  };

  return createPortal(
    <>
      {captions.slice(0, rows).map((caption, index) => (
        <div
          key={caption}
          ref={(element) => {
            refs.current[index] = element;
          }}
          role="note"
          aria-label="Guide"
          tabIndex={-1}
          className={styles.caption}
          data-tour-caption=""
          onKeyDown={keyDown}
        >
          <span className={styles.captionArrow} aria-hidden="true" />
          <p className={styles.captionText}>
            <span aria-hidden="true">{caption.slice(0, shown(index))}</span>
            {/* The whole sentence for a screen reader at once, and the room it takes kept from the start. */}
            <span className={styles.captionGhost} aria-hidden="true">
              {caption.slice(shown(index))}
            </span>
            <span className={styles.visuallyHidden}>{caption}</span>
          </p>
          <button type="button" className={styles.skip} onClick={onSkip}>
            Hoppa över guiden
          </button>
        </div>
      ))}
    </>,
    host,
  );
}

/** The list of recipe cards the step's target is the first of. */
function listOf(targets: readonly string[]): HTMLElement | null {
  for (const name of targets) {
    const card = document.querySelector<HTMLElement>(`[data-tour~="${name}"]`);
    if (card?.parentElement && card.getBoundingClientRect().width > 0) return card.parentElement;
  }
  return null;
}

/** The list's rows of cards, top to bottom, each by its top and the list's width, in the page's coordinates. */
function rowsOf(list: HTMLElement): Row[] {
  const box = list.getBoundingClientRect();
  const tops = [...new Set([...list.children].map((card) => Math.round(card.getBoundingClientRect().top)))];
  return tops
    .sort((a, b) => a - b)
    .map((top) => ({ top: top + window.scrollY, left: box.left + window.scrollX, width: box.width }));
}

/** The caption over the top of its row, in its positioned parent's coordinates. */
function placeCaption(caption: HTMLElement, row: Row) {
  const parent = (caption.offsetParent as HTMLElement | null) ?? document.body;
  const origin = parent.getBoundingClientRect();
  const top = row.top - window.scrollY - origin.top + INSET;
  const left = row.left - window.scrollX - origin.left;
  Object.assign(caption.style, {
    top: `${top}px`,
    left: `${left}px`,
    width: `${Math.min(row.width, MAX_WIDTH)}px`,
  });
}

/**
 * Types the captions out one after the other, a letter at a time as the store search's placeholder types, and
 * between them scrolls the page on to the next row, then back to where it was at the end. Returns the stop.
 */
function playCaptions(
  captions: readonly string[],
  rows: number,
  setTyped: (typed: readonly number[]) => void,
  positions: () => Row[],
): () => void {
  const timers: Array<ReturnType<typeof setTimeout>> = [];
  let takenOver = false;
  const takeOver = () => {
    takenOver = true;
  };
  const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
  events.forEach((name) => window.addEventListener(name, takeOver, { passive: true }));
  const start = window.scrollY;
  const counts = captions.map(() => 0);

  const later = (wait: number, then: () => void) => timers.push(setTimeout(then, wait));
  const scrollTo = (top: number) => {
    if (!takenOver) window.scrollTo({ top, behavior: "smooth" });
  };
  const count = Math.min(rows, captions.length);
  const typeCaption = (index: number) => {
    if (index >= count) return later(TYPING_TIMING.hold, () => scrollTo(start));
    let letter = 0;
    const typeLetter = () => {
      letter++;
      counts[index] = letter;
      setTyped([...counts]);
      if (letter < captions[index].length) return later(TYPING_TIMING.type, typeLetter);
      later(TYPING_TIMING.hold, () => {
        const next = index + 1 < count ? positions()[index + 1] : undefined;
        if (!next) return typeCaption(index + 1);
        scrollTo(Math.max(0, next.top - window.innerHeight * 0.3));
        later(SCROLL_MS, () => typeCaption(index + 1));
      });
    };
    later(TYPING_TIMING.type, typeLetter);
  };
  typeCaption(0);

  return () => {
    timers.forEach(clearTimeout);
    events.forEach((name) => window.removeEventListener(name, takeOver));
  };
}
