import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";

export const metadata: Metadata = {
  title: "OMPS — Salim Habib University ORIC Management & Performance System",
  description:
    "Centralized Office of Research, Innovation and Commercialization Management and Performance System for Salim Habib University, Karachi, Pakistan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
