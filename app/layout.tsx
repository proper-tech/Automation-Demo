import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FB Page Poster",
  description: "Facebook Page руу пост болон хуваарьт пост хийх хэрэгсэл",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mn">
      <body>{children}</body>
    </html>
  );
}
