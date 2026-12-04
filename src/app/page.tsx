import { DishNotes } from "@/components/DishNotes";
import { StorePicker } from "@/components/StorePicker";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "./page.module.css";

export default function Home() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        <h1 className={styles.wordmark}>matlådan</h1>
        <StorePicker />
        <DishNotes />
      </main>
    </ViewSlide>
  );
}
