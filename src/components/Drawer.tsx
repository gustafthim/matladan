"use client";

import { useEffect, useReducer, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { reducedMotion } from "@/lib/motion/feedback";
import styles from "./Drawer.module.css";

/** Where content that closes the drawer sends it: shrunk into `into`, such as the basket's tab, then `landed`. */
export interface DrawerLanding {
  into: () => HTMLElement | null;
  landed?: () => void;
}

interface DrawerProps {
  /** What the address opens, such as a recipe's id; null closes the drawer. */
  id: string | null;
  /** The id of the title the content shows: it names the dialog, and takes the focus when it opens. */
  titleId: string;
  /** After the drawer closed: `byVisitor` when they closed it (Escape, ✕ or outside), not the address. */
  onClosed: (id: string, byVisitor: boolean) => void;
  /**
   * The content for an id. The last one stays in the drawer while it slides out. `close` closes the drawer as
   * the visitor's ✕ does, for content that is done once its job is, and can send it somewhere to land.
   */
  children: (id: string, close: (landing?: DrawerLanding) => void) => ReactNode;
  /** The element an id was opened from, such as its card in the list: the drawer grows out of it while it is on screen. */
  origin?: (id: string) => HTMLElement | null;
}

/**
 * A modal drawer over a view: a side panel on a wide screen, a full-height sheet on a phone. The native
 * dialog moves focus in, keeps it there and closes on Escape. The address opens and closes it
 * (useDrawerAddress), so a reload, a shared link and Back and Forward all show the same. Opened from a card
 * that is on screen (`origin`), it grows out of the card and shrinks back into it; otherwise it slides.
 */
export function Drawer({ id, titleId, onClosed, children, origin }: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closingForAddress = useRef(false);
  const landing = useRef<DrawerLanding | undefined>(undefined);
  const pressedOutside = useRef(false);
  const [shown, setShown] = useState(id);
  if (id && id !== shown) setShown(id);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (id && !dialog.open) {
      const card = onScreen(origin?.(id));
      settle(dialog);
      dialog.toggleAttribute("data-grow", Boolean(card));
      dialog.showModal();
      if (card) grow(dialog, card);
      // The title, not the close button: a tap shouldn't light up a focus ring, and a screen reader starts
      // with the content's name. The title is in the DOM already, because `shown` updates in render.
      dialog.querySelector<HTMLElement>(`#${CSS.escape(titleId)}`)?.focus();
    }
    if (!id && dialog.open) {
      closingForAddress.current = true;
      dialog.close();
    }
  }, [id, titleId, origin]);

  const close = () => dialogRef.current?.close();
  // The content asks, and an effect closes: the content is drawn in render, where the dialog's ref is off limits.
  const [closeAsked, ask] = useReducer(
    (asked: { count: number; landing?: DrawerLanding }, landing: DrawerLanding | undefined) => ({
      count: asked.count + 1,
      landing,
    }),
    { count: 0 },
  );
  const askToClose = (into?: DrawerLanding) => ask(into);
  useEffect(() => {
    if (closeAsked.count === 0) return;
    landing.current = closeAsked.landing;
    dialogRef.current?.close();
  }, [closeAsked]);
  const handleClose = () => {
    const byVisitor = !closingForAddress.current;
    closingForAddress.current = false;
    const landed = landing.current;
    landing.current = undefined;
    // Still drawn while it leaves (Drawer.module.css): into where the content sent it, back into its card, or
    // out to the side.
    const dialog = dialogRef.current;
    const target = landed ? onScreen(landed.into()) : shown ? onScreen(origin?.(shown)) : null;
    if (dialog) dialog.toggleAttribute("data-grow", Boolean(target));
    if (dialog && target && landed) land(dialog, target).finished.then(landed.landed, () => {});
    else if (dialog && target) shrink(dialog, target);
    else landed?.landed?.();
    if (shown) onClosed(shown, byVisitor);
  };
  // A tap on the backdrop lands on the dialog itself; the drawer's content fills it everywhere else.
  const pressed = (event: PointerEvent<HTMLDialogElement>) => {
    pressedOutside.current = event.target === event.currentTarget;
  };
  const released = (event: PointerEvent<HTMLDialogElement>) => {
    if (pressedOutside.current && event.target === event.currentTarget) close();
    pressedOutside.current = false;
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.drawer}
      aria-labelledby={titleId}
      onClose={handleClose}
      onPointerDown={pressed}
      onPointerUp={released}
    >
      <div className={styles.content}>
        <div className={styles.bar}>
          <button type="button" className={styles.close} aria-label="Stäng" onClick={close}>
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
        {shown && children(shown, askToClose)}
      </div>
    </dialog>
  );
}

/** What the drawer shows when the address names something that isn't there; it is the dialog's title. */
export function DrawerMessage({ titleId, children }: { titleId: string; children: ReactNode }) {
  return (
    <p id={titleId} className={styles.missing}>
      {children}
    </p>
  );
}

/** How long the drawer takes to shrink into its card: within the 380ms it stays drawn as it closes (`--drawer-time`). */
const SHRINK_MS = 360;
const GROW_MS = 460;

/** Where an element is on screen, such as the card an id was opened from; null without one, out of sight, or under reduced motion. */
function onScreen(element: HTMLElement | null | undefined): DOMRect | null {
  if (!element || reducedMotion()) return null;
  const box = element.getBoundingClientRect();
  if (!box || box.width === 0 || box.bottom <= 0 || box.top >= window.innerHeight) return null;
  return box;
}

/** The drawer laid over the card: moved and stretched from its top left corner (`data-grow` in the CSS). */
function onCard(dialog: HTMLElement, card: DOMRect): string {
  const box = dialog.getBoundingClientRect();
  const scale = `scale(${card.width / box.width}, ${card.height / box.height})`;
  return `translate(${card.left - box.left}px, ${card.top - box.top}px) ${scale}`;
}

/** Ends the last shrink, which holds the drawer, and its content's fade, on the card. */
function settle(dialog: HTMLDialogElement) {
  for (const element of [dialog, dialog.firstElementChild]) {
    for (const animation of element?.getAnimations() ?? []) {
      if (!(animation instanceof CSSTransition)) animation.cancel();
    }
  }
}

/**
 * The drawer's own curve (`--drawer-ease` in Drawer.module.css): it answers the tap at once and lands softly. A
 * curve that starts slowly kept the drawer sitting on the card before it moved.
 */
function drawerEase(dialog: HTMLElement): string {
  return getComputedStyle(dialog).getPropertyValue("--drawer-ease").trim() || "ease-out";
}

/**
 * Out of the card to the drawer's place (the owner's reference video): it takes over from the card in the first
 * moment, and its content fades in once it has room.
 */
function grow(dialog: HTMLDialogElement, card: DOMRect) {
  dialog.animate(
    [
      { transform: onCard(dialog, card), opacity: 0 },
      { opacity: 1, offset: 0.15 },
      { transform: "none", opacity: 1 },
    ],
    { duration: GROW_MS, easing: drawerEase(dialog) },
  );
  dialog.firstElementChild?.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 240,
    delay: 200,
    easing: "ease-out",
    fill: "backwards",
  });
}

/** Back into the card: the content fades first, and the drawer melts into the card as it lands on it. */
function shrink(dialog: HTMLDialogElement, card: DOMRect) {
  dialog.animate(
    [
      { transform: "none", opacity: 1 },
      { opacity: 1, offset: 0.6 },
      { transform: onCard(dialog, card), opacity: 0 },
    ],
    { duration: SHRINK_MS, easing: drawerEase(dialog), fill: "forwards" },
  );
  dialog.firstElementChild?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" });
}

/**
 * Down into a small target, such as the basket's tab: like `shrink`, but it stays in sight until it is nearly
 * there, so the eye follows it in.
 */
function land(dialog: HTMLDialogElement, target: DOMRect): Animation {
  dialog.firstElementChild?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" });
  return dialog.animate(
    [
      { transform: "none", opacity: 1 },
      { opacity: 1, offset: 0.8 },
      { transform: onCard(dialog, target), opacity: 0 },
    ],
    { duration: SHRINK_MS, easing: drawerEase(dialog), fill: "forwards" },
  );
}
