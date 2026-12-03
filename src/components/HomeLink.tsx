"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The wordmark in the header, the way back to the store picker. The landing has its own big wordmark, so
 * there it isn't drawn; it keeps its place, so the header doesn't shift between views.
 */
export function HomeLink({ className }: { className: string }) {
  const onLanding = usePathname() === "/";
  return (
    <Link href="/" className={className} transitionTypes={["nav-back"]} data-hidden={onLanding || undefined}>
      matlådan
    </Link>
  );
}
