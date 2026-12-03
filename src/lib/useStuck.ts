"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Whether a sticky element has stuck to the top of the window: true once the sentinel placed right before it
 * has scrolled out above the top. Put the returned ref on that sentinel.
 */
export function useStuck<T extends HTMLElement>() {
  const sentinelRef = useRef<T>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(([entry]) =>
      setStuck(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  return { sentinelRef, stuck };
}
