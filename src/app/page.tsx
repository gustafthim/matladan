import { DishNotes } from "@/components/DishNotes";
import { StorePicker } from "@/components/StorePicker";
import { ViewSlide } from "@/components/ViewSlide";
import { viewPart } from "@/lib/viewMoves";
import styles from "./page.module.css";

export default function Home() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        <h1 className={styles.wordmark} {...viewPart("start-heading")}>
          matlådan
        </h1>
        <StorePicker />
        <DishNotes />
      </main>
    </ViewSlide>
  );
}
