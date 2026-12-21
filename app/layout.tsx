import type { Metadata } from "next";
import { Geologica, Literata } from "next/font/google";
import "./globals.css";

// Both fonts need cyrillic-ext for the Mongolian letters Ө and Ү.
const sans = Geologica({ subsets: ["cyrillic", "cyrillic-ext", "latin"], variable: "--font-sans", display: "swap" });
const serif = Literata({ subsets: ["cyrillic", "cyrillic-ext", "latin"], variable: "--font-serif", display: "swap" });

export const metadata: Metadata = {
  title: "Агент Про",
  description: "Үл хөдлөх хөрөнгийн агентын ажлын орчин: зар, үйлчлүүлэгч, үзлэг, Facebook пост",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
