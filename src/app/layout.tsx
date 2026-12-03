import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { BasketButton } from "@/components/BasketButton";
import { Credits, DemoToggle } from "@/components/DemoToggle";
import { HomeLink } from "@/components/HomeLink";
import { Sky } from "@/components/Sky";
import "./globals.css";
import styles from "./shell.module.css";

const grotesk = Geist({
  variable: "--font-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Matlådan",
  description: "Veckans matlådor från din matbutiks erbjudanden.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sv" className={grotesk.variable}>
      <body>
        <Sky />
        <div className={styles.page}>
          <header className={styles.header}>
            <HomeLink className={styles.logo} />
            <DemoToggle />
          </header>
          {children}
          <footer className={styles.footer}>
            <Credits />
          </footer>
        </div>
        <BasketButton />
      </body>
    </html>
  );
}
