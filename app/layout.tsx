import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Noto_Sans } from "next/font/google";
import "./globals.css";

// One family for everything, picked for Mongolian: Ө/О and Ү/У are easy to tell apart at small sizes and it has ₮.
// cyrillic-ext holds Ө, Ү and ₮, so it must stay in the list.
const sans = Noto_Sans({ subsets: ["cyrillic", "cyrillic-ext", "latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "Агент Про",
  description: "Үл хөдлөх хөрөнгийн агентын ажлын орчин: зар, үйлчлүүлэгч, үзлэг, Facebook пост",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Light unless this person picked dark (ThemeToggle).
  const theme = (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";
  return (
    <html lang="mn" data-theme={theme} className={sans.variable} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
