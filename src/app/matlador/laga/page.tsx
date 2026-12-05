import type { Metadata } from "next";
import { CookView } from "@/components/Cook";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "../page.module.css";

export const metadata: Metadata = {
  title: "Laga | Matlådan",
};

// No Suspense in the view, as on Veckans matlådor (matlador/page.tsx), or it slides in empty.
export default function CookPage() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        <CookView />
      </main>
    </ViewSlide>
  );
}
