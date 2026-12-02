import type { Metadata } from "next";
import { Inter_Tight } from "next/font/google";
import { Sky } from "@/components/Sky";
import "./globals.css";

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
        {children}
      </body>
    </html>
  );
}
