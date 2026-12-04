import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ultron invite",
  description: "One-time invite gate for Ultron_MS",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
