import type { Metadata } from "next";
import { ViewSlide } from "@/components/ViewSlide";
import { WeekPlanView } from "@/components/WeekPlan";
import styles from "../page.module.css";

export const metadata: Metadata = {
  title: "Veckan | Matlådan",
};

export default function WeekPage() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        <WeekPlanView />
      </main>
    </ViewSlide>
  );
}
