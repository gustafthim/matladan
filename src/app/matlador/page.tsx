import type { Metadata } from "next";
import { Suspense } from "react";
import { LunchboxView } from "@/components/LunchboxView";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Veckans matlådor | Matlådan",
};

export default function Lunchboxes() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        {/* The open recipe is in the query string, which a static page only knows in the browser. */}
        <Suspense>
          <LunchboxView />
        </Suspense>
      </main>
    </ViewSlide>
  );
}
