import type { CSSProperties } from "react";
import styles from "./Sky.module.css";

interface Cloud {
  /** Distance from the top of the window, in percent. */
  top: number;
  /** Width in px at desktop size. */
  size: number;
  /** Seconds to cross the window: big (near) clouds move faster than small (far) ones. */
  duration: number;
  /** A negative start offset in seconds, so the clouds are spread out from the first frame. */
  delay: number;
  opacity: number;
  flip?: boolean;
}

const CLOUDS: Cloud[] = [
  { top: 4, size: 280, duration: 85, delay: -10, opacity: 0.95 },
  { top: 16, size: 150, duration: 150, delay: -70, opacity: 0.65, flip: true },
  { top: 30, size: 360, duration: 75, delay: -45, opacity: 0.9 },
  { top: 44, size: 120, duration: 170, delay: -130, opacity: 0.55 },
  { top: 52, size: 210, duration: 120, delay: -100, opacity: 0.75, flip: true },
  { top: 66, size: 320, duration: 90, delay: -25, opacity: 0.85 },
  { top: 78, size: 170, duration: 140, delay: -60, opacity: 0.7, flip: true },
  { top: 88, size: 300, duration: 95, delay: -80, opacity: 0.9 },
];

/** The page background: a sky with white clouds drifting across it. Decoration only. */
export function Sky() {
  return (
    <div className={styles.sky} aria-hidden="true" data-testid="sky">
      {CLOUDS.map((cloud, index) => (
        <div key={index} className={styles.cloud} style={cloudStyle(cloud)}>
          <CloudShape flip={cloud.flip} />
        </div>
      ))}
    </div>
  );
}

function cloudStyle({ top, size, duration, delay, opacity }: Cloud): CSSProperties {
  return {
    "--top": `${top}%`,
    "--size": size,
    "--duration": `${duration}s`,
    "--delay": `${delay}s`,
    "--opacity": opacity,
  } as CSSProperties;
}

function CloudShape({ flip = false }: { flip?: boolean }) {
  return (
    <svg className={`${styles.shape} ${flip ? styles.flip : ""}`} viewBox="0 0 220 110">
      <rect x="20" y="62" width="180" height="40" rx="20" />
      <circle cx="70" cy="64" r="34" />
      <circle cx="118" cy="48" r="42" />
      <circle cx="166" cy="68" r="28" />
    </svg>
  );
}
