"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import styles from "./Drawer.module.css";

interface DrawerProps {
  /** What the address opens, such as a recipe's id; null closes the drawer. */
  id: string | null;
  /** The id of the title the content shows: it names the dialog, and takes the focus when it opens. */
  titleId: string;
  /** After the drawer closed: `byVisitor` when they closed it (Escape, ✕ or outside), not the address. */
  onClosed: (id: string, byVisitor: boolean) => void;
  /** The content for an id. The last one stays in the drawer while it slides out. */
  children: (id: string) => ReactNode;
}

/**
 * A modal drawer over a view: a side panel on a wide screen, a full-height sheet on a phone. The native
 * dialog moves focus in, keeps it there and closes on Escape. The address opens and closes it
 * (useDrawerAddress), so a reload, a shared link and Back and Forward all show the same.
 */
export function Drawer({ id, titleId, onClosed, children }: DrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closingForAddress = useRef(false);
  const pressedOutside = useRef(false);
  const [shown, setShown] = useState(id);
  if (id && id !== shown) setShown(id);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (id && !dialog.open) {
      dialog.showModal();
      // The title, not the close button: a tap shouldn't light up a focus ring, and a screen reader starts
      // with the content's name. The title is in the DOM already, because `shown` updates in render.
      dialog.querySelector<HTMLElement>(`#${CSS.escape(titleId)}`)?.focus();
    }
    if (!id && dialog.open) {
      closingForAddress.current = true;
      dialog.close();
    }
  }, [id, titleId]);

  const close = () => dialogRef.current?.close();
  const handleClose = () => {
    const byVisitor = !closingForAddress.current;
    closingForAddress.current = false;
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
        {shown && children(shown)}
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
