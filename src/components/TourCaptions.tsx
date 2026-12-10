"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { reducedMotion } from "@/lib/motion/feedback";
import type { Step } from "@/lib/tour/steps";
import { TYPING_TIMING } from "@/lib/typing";
import styles from "./Tour.module.css";

/** How far in from its card's top and sides a caption lies, matching the card's round corner (Tour.module.css). */
const INSET = 8;
/** A caption is never wider than this, also over a wide card. */
const MAX_WIDTH = 420;

interface Spot {
  top: number;
  left: number;
  width: number;
}

/**
 * The recipe step after the design lab's D3c: a caption over each of the list's first cards instead of a bubble,
 * lying over the top of its card and scrolling with the list. Each types itself out in turn; the guide never
 * scrolls the page. No tint and no ring: any card is the right one, and opening it completes the step, as "Nästa"
 * on the first caption does. Under reduced motion the captions show whole.
 */
export function TourCaptions({ step, onNext, onSkip }: { step: Step; onNext: () => void; onSkip: () => void }) {
  const captions = step.captions ?? [];
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [cards, setCards] = useState(0);
  const [typed, setTyped] = useState<readonly number[]>(() => captions.map(() => 0));
  const refs = useRef<Array<HTMLDivElement | null>>([]);

  // Each frame: where the list's first cards are, and the captions put on them. Only a change of host or of the
  // number of cards renders; the position is written straight to the DOM.
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const list = listOf(step.targets);
      const found = list ? cardsOf(list).slice(0, captions.length) : [];
      setHost(list?.parentElement ?? null);
      setCards(found.length);
      found.forEach((card, index) => {
        const caption = refs.current[index];
        if (caption) placeCaption(caption, card);
      });
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [step.targets, captions.length]);

  const ready = host !== null && cards > 0;
  useEffect(() => {
    if (ready) refs.current[0]?.focus({ preventScroll: true });
  }, [ready]);

  useEffect(() => {
    if (!ready || reducedMotion()) return;
    return playCaptions(captions, cards, setTyped);
    // The typing runs once, over the first cards found.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!host || cards === 0) return null;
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
      {captions.slice(0, cards).map((caption, index) => (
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
          <p className={styles.captionText}>
            <span aria-hidden="true">{caption.slice(0, shown(index))}</span>
            {/* The whole sentence for a screen reader at once, and the room it takes kept from the start. */}
            <span className={styles.captionGhost} aria-hidden="true">
              {caption.slice(shown(index))}
            </span>
            <span className={styles.visuallyHidden}>{caption}</span>
          </p>
          <div className={styles.actions}>
            <button type="button" className={styles.skip} onClick={onSkip}>
              Hoppa över guiden
            </button>
            {index === 0 && (
              <button type="button" className={styles.next} onClick={onNext}>
                Nästa
              </button>
            )}
          </div>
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

/** The list's cards in order, each by its box in the window's coordinates. */
function cardsOf(list: HTMLElement): Spot[] {
  return [...list.children].map((card) => {
    const box = card.getBoundingClientRect();
    return { top: box.top, left: box.left, width: box.width };
  });
}

/** The caption over the top of its card, in its positioned parent's coordinates. */
function placeCaption(caption: HTMLElement, card: Spot) {
  const parent = (caption.offsetParent as HTMLElement | null) ?? document.body;
  const origin = parent.getBoundingClientRect();
  Object.assign(caption.style, {
    top: `${card.top - origin.top + INSET}px`,
    left: `${card.left - origin.left + INSET}px`,
    width: `${Math.min(card.width - INSET * 2, MAX_WIDTH)}px`,
  });
}

/** Types the captions out one after the other, a letter at a time as the store search's placeholder does. */
function playCaptions(
  captions: readonly string[],
  cards: number,
  setTyped: (typed: readonly number[]) => void,
): () => void {
  const timers: Array<ReturnType<typeof setTimeout>> = [];
  const counts = captions.map(() => 0);
  const later = (wait: number, then: () => void) => timers.push(setTimeout(then, wait));
  const count = Math.min(cards, captions.length);
  const typeCaption = (index: number) => {
    if (index >= count) return;
    let letter = 0;
    const typeLetter = () => {
      letter++;
      counts[index] = letter;
      setTyped([...counts]);
      if (letter < captions[index].length) return later(TYPING_TIMING.type, typeLetter);
      later(TYPING_TIMING.hold, () => typeCaption(index + 1));
    };
    later(TYPING_TIMING.type, typeLetter);
  };
  typeCaption(0);
  return () => timers.forEach(clearTimeout);
}
