"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { readSelectedStore, useSelectedStore } from "@/lib/stores/useSelectedStore";
import { WeeklyLunchboxes } from "./WeeklyLunchboxes";

/** The lunchbox view for the remembered store; without one it sends the visitor to the store picker. */
export function LunchboxView() {
  const { selected } = useSelectedStore();
  const router = useRouter();

  // Reads storage directly: during hydration the hook still reports the server's "no store".
  useEffect(() => {
    if (!readSelectedStore()) router.replace("/");
  }, [router]);

  if (!selected) return null;
  return (
    <WeeklyLunchboxes
      store={selected}
      onChangeStore={() => router.push("/", { transitionTypes: ["nav-back"] })}
    />
  );
}
