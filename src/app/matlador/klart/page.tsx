import type { Metadata } from "next";
import { DoneView } from "@/components/Done";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "../page.module.css";

export const metadata: Metadata = {
  title: "Vad det kostade | Matlådan",
};

export default function DonePage() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        <DoneView />
      </main>
    </ViewSlide>
  );
}
