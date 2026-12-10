import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Credits, DemoToggle } from "@/components/DemoToggle";
import { NotesPause } from "@/components/DishNotes";
import { HomeLink } from "@/components/HomeLink";
import { TabBar } from "@/components/TabBar";
import { Table } from "@/components/Table";
import { Tour, TourRestart } from "@/components/Tour";
import "./globals.css";
import styles from "./shell.module.css";

const grotesk = Geist({
  variable: "--font-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "Matlådan",
  description: "Veckans matlådor från din matbutiks erbjudanden.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sv" className={grotesk.variable}>
      <body>
        <Table />
        <div className={styles.page}>
          <header className={styles.header}>
            <HomeLink className={styles.logo} />
            <div className={styles.actions}>
              <NotesPause />
              <DemoToggle />
            </div>
          </header>
          {children}
          <footer className={styles.footer} data-page-footer="">
            <TourRestart />
            <Credits />
          </footer>
        </div>
        <TabBar />
        <Tour />
      </body>
    </html>
  );
}
