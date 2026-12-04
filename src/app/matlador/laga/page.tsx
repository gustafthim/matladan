import type { Metadata } from "next";
import { Suspense } from "react";
import { CookView } from "@/components/Cook";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "../page.module.css";

export const metadata: Metadata = {
  title: "Laga | Matlådan",
};

export default function CookPage() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        {/* The open recipe is in the query string, which a static page only knows in the browser. */}
        <Suspense>
          <CookView />
        </Suspense>
      </main>
    </ViewSlide>
  );
}
