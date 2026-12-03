"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { SelectedStore } from "@/lib/stores/selection";
import { readSelectedStore, useSelectedStore } from "@/lib/stores/useSelectedStore";

/** A view of the remembered store's week; without a store it sends the visitor to the store picker. */
export function StoreRequired({ children }: { children: (store: SelectedStore) => ReactNode }) {
  const { selected } = useSelectedStore();
  const router = useRouter();

  // Reads storage directly: during hydration the hook still reports the server's "no store".
  useEffect(() => {
    if (!readSelectedStore()) router.replace("/");
  }, [router]);

  return selected ? children(selected) : null;
}
