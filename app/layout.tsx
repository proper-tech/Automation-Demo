import type { Metadata } from "next";
import "./globals.css";
import TopNav from "./TopNav";

export const metadata: Metadata = {
  title: "Агентын самбар",
  description: "Үл хөдлөх хөрөнгийн агентуудад зориулсан зар удирдах, Facebook пост хийх хэрэгсэл",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn">
      <body>
        <TopNav />
        {children}
      </body>
    </html>
  );
}
