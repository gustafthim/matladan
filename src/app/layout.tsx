import type { Metadata } from "next";
import { Inter_Tight } from "next/font/google";
import Link from "next/link";
import { Credits, DemoToggle } from "@/components/DemoToggle";
import { Sky } from "@/components/Sky";
import "./globals.css";
import styles from "./shell.module.css";

const grotesk = Inter_Tight({
  variable: "--font-grotesk",
  subsets: ["latin"],
  weight: ["400", "500"],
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
            <Link href="/" className={styles.logo} transitionTypes={["nav-back"]}>
              matlådan
            </Link>
            <div className={styles.headerEnd}>
              <span className={styles.tagline}>Veckans fynd, färdiga matlådor</span>
              <DemoToggle />
            </div>
          </header>
          {children}
          <footer className={styles.footer}>
            <Credits />
          </footer>
        </div>
      </body>
    </html>
  );
}
