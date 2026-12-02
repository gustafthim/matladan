import { StorePicker } from "@/components/StorePicker";
import { WeeklyLunchboxes } from "@/components/WeeklyLunchboxes";
import styles from "./page.module.css";

export default function Home() {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.logo}>matlådan</span>
        <span className={styles.tagline}>Veckans fynd, färdiga matlådor</span>
      </header>

      <main className={styles.main}>
        <h1 className={styles.wordmark}>matlådan</h1>
        <div className={styles.stage}>
          <DecorCard className={styles.cardLeft} label="Steg 1" value="Butik" />
          <StorePicker />
          <DecorCard className={styles.cardRight} label="Steg 2" value="Matlådor" />
        </div>
        <WeeklyLunchboxes />
      </main>

      <footer className={styles.footer}>
        <p className={styles.pitch}>Välj din butik. Vi sätter ihop veckans matlådor från det som är på rea.</p>
        <p className={styles.credits}>
          Prisdata från <a href="https://primat.nu/">primat.nu</a> <span aria-hidden="true">|</span> Recept från{" "}
          <a href="https://www.tinyplates.dev/">Tiny Plates</a>
        </p>
      </footer>
    </div>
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
