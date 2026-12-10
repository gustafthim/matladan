"use client";

import { useEffect, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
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
 * that is on screen (`origin`), it grows out of the card and shrinks back into it; otherwise it slides. It
 * leaves before it closes (`leave`), so it stays in sight on its way out in every browser.
 */
export function Drawer({ id, titleId, onClosed, children, origin }: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closingForAddress = useRef(false);
  const pressedOutside = useRef(false);
  const [shown, setShown] = useState(id);
  if (id && id !== shown) setShown(id);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Forward to a recipe while the drawer was on its way out: it stays.
    if (id && leaving(dialog)) stay(dialog);
    else if (id && !dialog.open) {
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
      leave(dialog, backInto(shown ? origin?.(shown) : null));
    }
  }, [id, titleId, origin, shown]);

  const close = () => {
    if (dialogRef.current) leave(dialogRef.current, backInto(shown ? origin?.(shown) : null));
  };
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
    const { count, landing } = closeAsked;
    if (count === 0 || !dialogRef.current) return;
    const target = onScreen(landing?.into());
    leave(dialogRef.current, target && { to: target, land: true }, landing?.landed);
  }, [closeAsked]);
  const handleClose = () => {
    const byVisitor = !closingForAddress.current;
    closingForAddress.current = false;
    const dialog = dialogRef.current;
    // Closed by the browser itself, not by `leave` (a back gesture): where the browser keeps a closing dialog
    // drawn, it slides out by CSS.
    if (dialog && !leaving(dialog)) dialog.removeAttribute("data-grow");
    dialog?.removeAttribute("data-leaving");
    if (shown) onClosed(shown, byVisitor);
  };
  // Escape takes the drawer out as ✕ does, rather than the browser closing it at once.
  const escaped = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    close();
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
      onKeyDown={escaped}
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

/** How long the drawer takes to shrink into its card, a little under its slide (`--drawer-time`). */
const SHRINK_MS = 360;
const GROW_MS = 460;

/** Where an element is on screen, such as the card an id was opened from; null without one, out of sight, or under reduced motion. */
function onScreen(element: HTMLElement | null | undefined): DOMRect | null {
  if (!element || reducedMotion()) return null;
  const box = element.getBoundingClientRect();
  if (!box || box.width === 0 || box.bottom <= 0 || box.top >= window.innerHeight) return null;
  return box;
}

/** Where the drawer goes as it leaves: into an element on screen, shrinking (`land` keeps it in sight longer). */
type Exit = { to: DOMRect; land: boolean } | null;

/** Back into the card the drawer was opened from, while that is on screen; null slides it out instead. */
function backInto(card: HTMLElement | null | undefined): Exit {
  const box = onScreen(card);
  return box && { to: box, land: false };
}

function leaving(dialog: HTMLDialogElement): boolean {
  return dialog.hasAttribute("data-leaving");
}

/**
 * Takes the drawer out while it is still open, then closes it and calls `landed`: into `exit`, or out to the side
 * (down, on a phone) by CSS (`data-leaving`), its backdrop fading as it goes. Closing first and animating after
 * would be simpler, but Safari has no `overlay` transition: it hides a dialog the moment it closes, so the slide,
 * the shrink into the card and the backdrop's fade all vanished at once.
 */
function leave(dialog: HTMLDialogElement, exit: Exit, landed?: () => void) {
  if (!dialog.open || leaving(dialog)) return;
  dialog.toggleAttribute("data-grow", Boolean(exit));
  dialog.setAttribute("data-leaving", "");
  const out = exit ? [(exit.land ? land : shrink)(dialog, exit.to)] : slideOut(dialog);
  // However the exit ends, it closes, unless the drawer stays (`stay` takes `data-leaving` off first): an exit
  // cancelled by something else, such as a view transition, must not leave an open dialog that can't close.
  const done = () => {
    if (!leaving(dialog)) return;
    landed?.();
    dialog.close();
  };
  Promise.all(out.map((animation) => animation.finished)).then(done, done);
}

/** The CSS transitions `data-leaving` starts: the slide, or the fade under reduced motion. */
function slideOut(dialog: HTMLDialogElement): Animation[] {
  // Reading the style applies `data-leaving`, so its transitions exist.
  void getComputedStyle(dialog).translate;
  return dialog.getAnimations().filter((animation) => animation instanceof CSSTransition);
}

/** Back in, from on its way out: what was taking it out stops, so it doesn't close. */
function stay(dialog: HTMLDialogElement) {
  dialog.removeAttribute("data-leaving");
  settle(dialog);
}

/** The drawer laid over the card: moved and stretched from its top left corner (`data-grow` in the CSS). */
function onCard(dialog: HTMLElement, card: DOMRect): string {
  const box = dialog.getBoundingClientRect();
  const scale = `scale(${card.width / box.width}, ${card.height / box.height})`;
  return `translate(${card.left - box.left}px, ${card.top - box.top}px) ${scale}`;
}

/** The card's round corners on the drawer laid over it, undoing the stretch, so it starts as the card's shape. */
function cardCorners(dialog: HTMLElement, card: DOMRect): string {
  const box = dialog.getBoundingClientRect();
  const corner = parseFloat(getComputedStyle(dialog).getPropertyValue("--radius-card")) || 0;
  return `${(corner * box.width) / card.width}px / ${(corner * box.height) / card.height}px`;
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
      { transform: onCard(dialog, card), borderRadius: cardCorners(dialog, card), opacity: 0 },
      { opacity: 1, offset: 0.15 },
      { transform: "none", borderRadius: getComputedStyle(dialog).borderRadius, opacity: 1 },
    ],
    { duration: GROW_MS, easing: drawerEase(dialog) },
  );
  dialog.firstElementChild?.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 240,
    delay: 90,
    easing: "ease-out",
    fill: "backwards",
  });
}

/** Back into the card: the content fades first, and the drawer melts into the card as it lands on it. */
function shrink(dialog: HTMLDialogElement, card: DOMRect): Animation {
  dialog.firstElementChild?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-in", fill: "forwards" });
  return dialog.animate(
    [
      { transform: "none", opacity: 1 },
      { opacity: 1, offset: 0.6 },
      { transform: onCard(dialog, card), opacity: 0 },
    ],
    { duration: SHRINK_MS, easing: drawerEase(dialog), fill: "forwards" },
  );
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
