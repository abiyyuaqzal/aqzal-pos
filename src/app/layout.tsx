import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/context/app-context";

export const metadata: Metadata = {
  title: "Aqzal POS & Inventory",
  description: "Kasir dan inventory untuk UMKM",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body><AppProvider>{children}</AppProvider></body>
    </html>
  );
}
