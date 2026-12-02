import type { Metadata } from "next";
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
        <LunchboxView />
      </main>
    </ViewSlide>
  );
}
