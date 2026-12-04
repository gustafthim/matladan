"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { bump, useBumpOnChange } from "@/lib/motion/feedback";
import { totalPortions, type Plan } from "@/lib/plan/plan";
import { useStorePlan } from "@/lib/plan/usePlan";
import { useSelectedStore } from "@/lib/stores/useSelectedStore";
import { tabMove, type ViewType } from "@/lib/viewMoves";
import styles from "./TabBar.module.css";

interface Tab {
  href: string;
  label: string;
  icon: ReactNode;
  /** A count on the tab: shown, and named after the label ("Handla, 4 matlådor"), when it is above 0. */
  badge?: (plan: Plan) => { count: number; text: string };
  /** The basket: a recipe put in it lands on this tab's icon (`basketIcon`). */
  basket?: true;
}

/**
 * The tabs, left to right. Switching tabs slides the views towards the tab's side (`tabMove`). A new view is
 * one more entry here.
 */
const TABS: readonly Tab[] = [
  {
    href: "/matlador/",
    label: "Matlådor",
    icon: (
      <>
        <rect x="3" y="5.5" width="18" height="14" rx="2.5" />
        <path d="M11 5.5v14M11 12.5h10" />
      </>
    ),
  },
  {
    href: "/matlador/vecka/",
    label: "Veckan",
    icon: (
      <>
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </>
    ),
  },
  {
    href: "/matlador/handla/",
    label: "Handla",
    icon: (
      <>
        <path d="M3 9h18l-1.6 9.1a2 2 0 0 1-2 1.65H6.6a2 2 0 0 1-2-1.65L3 9Z" />
        <path d="M8 9 11 4M16 9l-3-5" />
      </>
    ),
    badge: (plan) => {
      const count = totalPortions(plan);
      return { count, text: `${count} ${count === 1 ? "matlåda" : "matlådor"}` };
    },
    basket: true,
  },
  {
    href: "/matlador/laga/",
    label: "Laga",
    icon: (
      <>
        <path d="M5 10h14v6.5a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 5 16.5V10Z" />
        <path d="M3 10h18M2.5 13H5M19 13h2.5M9.5 3.5c-1 1.2 1 2.3 0 3.5M14.5 3.5c-1 1.2 1 2.3 0 3.5" />
      </>
    ),
  },
];

/** The views the tab bar is on: every view of a store's week, not the landing. */
const SECTION = "/matlador/";

/**
 * Apple's tab bar, fixed at the bottom of every /matlador/ view while a store is chosen: an icon and a label
 * per view, the current one marked. Views leave room for it at the bottom (shell.module.css), and the recipe
 * drawer is in the top layer above it.
 */
export function TabBar() {
  const pathname = withSlash(usePathname());
  const { selected } = useSelectedStore();
  const { plan } = useStorePlan(selected);

  if (!selected || !pathname.startsWith(SECTION)) return null;
  const current = TABS.findIndex((tab) => tab.href === pathname);
  return (
    <nav className={styles.bar} aria-label="Flikar" data-tab-bar="">
      <ul className={styles.tabs}>
        {TABS.map((tab, index) => (
          <li key={tab.href}>
            <TabLink tab={tab} plan={plan} current={index === current} move={tabMove(current, index)} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface TabLinkProps {
  tab: Tab;
  plan: Plan;
  current: boolean;
  move: ViewType;
}

function TabLink({ tab, plan, current, move }: TabLinkProps) {
  const badge = tab.badge?.(plan);
  const counted = badge && badge.count > 0 ? badge : null;
  return (
    <Link
      href={tab.href}
      className={styles.tab}
      aria-current={current ? "page" : undefined}
      aria-label={counted ? `${tab.label}, ${counted.text}` : undefined}
      transitionTypes={current ? undefined : [move]}
      data-tour={`tab-${tab.label.toLowerCase()}`}
    >
      <span className={styles.iconWrap} data-basket={tab.basket ? "" : undefined}>
        <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          {tab.icon}
        </svg>
        {counted && <Badge count={counted.count} />}
      </span>
      <span className={styles.label}>{tab.label}</span>
    </Link>
  );
}

/** The count on a tab: it lifts a moment each time it changes, so a tap elsewhere shows here too. */
function Badge({ count }: { count: number }) {
  const ref = useBumpOnChange<HTMLSpanElement>(count);
  return (
    <span ref={ref} className={styles.badge} aria-hidden="true">
      {count}
    </span>
  );
}

/** The basket's icon in the tab bar, for a recipe put in the basket to land on; null when the bar isn't shown. */
export function basketIcon(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-tab-bar] [data-basket]");
}

/** The basket takes the recipe in: a small lift and settle, and nothing under reduced motion. */
export function receiveInBasket() {
  bump(basketIcon(), 1.18);
}

function withSlash(pathname: string): string {
  return pathname.endsWith("/") ? pathname : `${pathname}/`;
}
