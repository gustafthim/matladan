import type { Metadata } from "next";
import { LunchboxView } from "@/components/LunchboxView";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Veckans matlådor | Matlådan",
};

// No Suspense in the view. A new boundary inside the view transition shows its fallback while the view's code or the
// cards' first icons load, so the view slid in empty and the cards popped in once the slide was over. Without one,
// the navigation waits for them and the view comes in whole. The query string (useDrawerAddress) needs no boundary
// either: on the server the view renders nothing, since the store is only known in the browser.
export default function Lunchboxes() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        <LunchboxView />
      </main>
    </ViewSlide>
  );
}
