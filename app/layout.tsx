import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Агент Про",
  description: "Үл хөдлөх хөрөнгийн агентын ажлын орчин: зар, үйлчлүүлэгч, үзлэг, Facebook пост",
};

// Applies the saved "large text" choice before the page paints, so it doesn't flash.
const bigTextScript = `try{if(localStorage.getItem("ui.bigText")==="1")document.documentElement.classList.add("big")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bigTextScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
