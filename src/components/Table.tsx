"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import styles from "./Table.module.css";

const IMAGES = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/images/table`;
const WIDTHS = [640, 1080, 1600, 2400];

/** The photo's widths for one orientation (scripts/images.mjs writes them). */
function srcSet(orientation: "portrait" | "landscape"): string {
  return WIDTHS.map((width) => `${IMAGES}-${orientation}-${width}.webp ${width}w`).join(", ");
}

/**
 * The page's background: a dining table seen from above, fixed behind every view. Decoration only. The landing
 * shows the photo itself; the other views a small blurred twin of it, darkened, as a warm surface under their
 * cards. The twin is also the placeholder while the photo loads. A phone held upright gets the portrait photo,
 * anything wider the same photo turned a quarter.
 */
export function Table() {
  const landing = usePathname() === "/";
  // The sharp photo is the landing's. Once shown it stays under the blur, so going back to the landing shows it
  // at once; a visit that starts on another view never downloads it.
  const [photo, setPhoto] = useState(landing);
  if (landing && !photo) setPhoto(true);

  return (
    <div className={styles.table} data-view={landing ? "landing" : "inner"} aria-hidden="true" data-testid="table">
      <picture>
        <source media="(orientation: portrait)" srcSet={`${IMAGES}-portrait-blur.webp`} />
        <img className={styles.blurred} src={`${IMAGES}-landscape-blur.webp`} alt="" decoding="async" />
      </picture>
      {photo && (
        <picture>
          <source media="(orientation: portrait)" srcSet={srcSet("portrait")} sizes="100vw" />
          <img
            className={styles.photo}
            src={`${IMAGES}-landscape-1600.webp`}
            srcSet={srcSet("landscape")}
            sizes="100vw"
            alt=""
            fetchPriority={landing ? "high" : "auto"}
            decoding="async"
          />
        </picture>
      )}
      <div className={styles.shade} />
    </div>
  );
}
