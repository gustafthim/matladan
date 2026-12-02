import { StorePicker } from "@/components/StorePicker";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "./page.module.css";

export default function Home() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        <h1 className={styles.wordmark}>matlådan</h1>
        <div className={styles.stage}>
          <DecorCard className={styles.cardLeft} label="Steg 1" value="Butik" />
          <StorePicker />
          <DecorCard className={styles.cardRight} label="Steg 2" value="Matlådor" />
        </div>
      </main>
    </ViewSlide>
  );
}

function DecorCard({ className, label, value }: { className: string; label: string; value: string }) {
  return (
    <div className={`${styles.card} ${className}`} aria-hidden="true">
      <span className={styles.cardLabel}>{label}</span>
      <span className={styles.cardValue}>{value}</span>
    </div>
  );
}
